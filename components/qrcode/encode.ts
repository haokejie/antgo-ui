// A value array preserves segment boundaries. The same encoder runs in the
// browser and in AntGo's server-side evaluator.
import { blockLayout } from "./blocks";
import { drawMatrix } from "./matrix";

type Level = keyof typeof blockLayout;
const levels: Level[] = ["L", "M", "Q", "H"];
const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
const numeric = { id: 1, group: 3, widths: [10, 12, 14] };
const alphanumeric = { id: 2, group: 2, widths: [9, 11, 13] };
const bytes = { id: 4, group: 1, widths: [8, 16, 16] };

function segment(text: string) {
  if (/^[0-9]+$/.test(text)) return { mode: numeric, payload: text };
  if (/^[0-9A-Z $%*+./:-]+$/.test(text)) return { mode: alphanumeric, payload: text };
  // encodeURI is also available in the server VM, which has no TextEncoder.
  const payload = encodeURI(text).replace(/%([0-9a-f]{2})/gi, (_, hex: string) =>
    String.fromCharCode(Number.parseInt(hex, 16)),
  );
  return { mode: bytes, payload };
}

type Segment = ReturnType<typeof segment>;
function countBits(part: Segment, version: number) {
  const band = Number(version >= 10) + Number(version >= 27);
  return part.mode.widths[band] as number;
}

function bitLength(parts: Segment[], version: number) {
  let count = 0;
  for (const part of parts) {
    const size = part.payload.length;
    const width = countBits(part, version);
    if (size >= 2 ** width) return Infinity;
    count += 4 + width;
    if (part.mode === numeric) count += Math.ceil((size * 10) / 3);
    else if (part.mode === alphanumeric) count += Math.ceil((size * 11) / 2);
    else count += size * 8;
  }
  return count;
}

function layout(version: number, level: Level) {
  const size = version * 4 + 17;
  // Remove finders, timing, format, alignment and version information.
  const anchors = Math.floor(version / 7) + 2;
  // The three 8×8 corners, 31 format cells and two timing strips
  // (each size - 16) consume 2 * size + 191 cells in total.
  let free = size * size - 191 - 2 * size;
  if (version > 1) free -= 25 * anchors * anchors - 10 * anchors - 55;
  if (version >= 7) free -= 36;
  const total = Math.floor(free / 8);
  const params = blockLayout[level][version - 1];
  if (!params) throw Error("qrcode: invalid block layout");
  const [blocks, parity] = params;
  return { version, level, blocks, parity, total, capacity: total - blocks * parity };
}

function chooseVersion(parts: Segment[], level: Level, boost: boolean) {
  if (!Object.hasOwn(blockLayout, level)) throw Error("qrcode: invalid error level");
  for (let version = 1; version <= 40; version++) {
    const used = bitLength(parts, version);
    let choice = layout(version, level);
    if (used > 8 * choice.capacity) continue;
    if (boost) {
      for (const higher of levels.slice(levels.indexOf(level) + 1)) {
        const candidate = layout(version, higher);
        if (candidate.capacity * 8 < used) break;
        choice = candidate;
      }
    }
    return choice;
  }
  throw new RangeError("Data too long");
}

function dataWords(parts: Segment[], version: number, capacity: number) {
  const out: number[] = [];
  let word = 0,
    used = 0;
  function append(value: number, width: number) {
    for (let shift = width - 1; shift >= 0; shift--) {
      word = word * 2 + ((value >>> shift) & 1);
      if (++used === 8) {
        out.push(word);
        word = 0;
        used = 0;
      }
    }
  }
  for (const part of parts) {
    const { payload, mode } = part;
    append(mode.id, 4);
    append(payload.length, countBits(part, version));
    for (let offset = 0; offset < payload.length; offset += mode.group) {
      const group = payload.slice(offset, offset + mode.group);
      if (mode === numeric) append(Number(group), 1 + 3 * group.length);
      else if (mode === alphanumeric) {
        let code = 0;
        for (const ch of group) code = code * 45 + alphabet.indexOf(ch);
        append(code, group.length * 5 + 1);
      } else append(group.charCodeAt(0), 8);
    }
  }
  append(0, Math.min(4, (capacity - out.length) * 8 - used));
  if (used) append(0, 8 - used);
  for (let i = 0; out.length < capacity; i++) out.push(i % 2 === 0 ? 0xec : 0x11);
  return out;
}

// Reed–Solomon parity over GF(256), with primitive polynomial x^8+x^4+x^3+x^2+1.
function product(a: number, b: number) {
  let result = 0;
  for (; b; b >>>= 1) {
    if (b & 1) result ^= a;
    a <<= 1;
    if (a & 256) a ^= 0x11d;
  }
  return result;
}
function generator(degree: number) {
  let poly = [1],
    power = 1;
  for (let i = 0; i < degree; i++) {
    const next = Array<number>(poly.length + 1).fill(0);
    poly.forEach((value, index) => {
      next[index] = (next[index] as number) ^ value;
      next[index + 1] = (next[index + 1] as number) ^ product(value, power);
    });
    poly = next;
    power = product(power, 2);
  }
  return poly.slice(1);
}
function interleave(data: number[], spec: ReturnType<typeof layout>) {
  const { blocks, parity, capacity } = spec;
  const width = Math.floor(capacity / blocks);
  const firstLong = blocks - (capacity % blocks);
  const divisor = generator(parity);
  const result = Array<number>(spec.total);
  let offset = 0;
  for (let block = 0; block < blocks; block++) {
    const length = width + Number(block >= firstLong);
    const remainder = Array<number>(parity).fill(0);
    for (let j = 0; j < length; j++) {
      const byte = data[offset++] as number;
      const position = j * blocks + block;
      result[j === width ? position - firstLong : position] = byte;
      const factor = byte ^ (remainder.shift() as number);
      remainder.push(0);
      for (let k = 0; k < parity; k++)
        remainder[k] = (remainder[k] as number) ^ product(factor, divisor[k] as number);
    }
    remainder.forEach((byte, index) => {
      result[capacity + index * blocks + block] = byte;
    });
  }
  return result;
}

export function encode(values: string[], level: Level, boost = true) {
  const parts = values.filter((value) => value.length > 0).map(segment);
  const spec = chooseVersion(parts, level, boost);
  const data = dataWords(parts, spec.version, spec.capacity);
  return drawMatrix(spec.version, spec.level, interleave(data, spec));
}
