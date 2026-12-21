// QR Model 2 places the data in alternating two-column stripes. Keep the
// reserved cells separate so that no data mask can alter a function pattern.
const formatLevels = { L: 1, M: 0, Q: 3, H: 2 };
const masks = [
  (x: number, y: number) => (x + y) % 2,
  (_x: number, y: number) => y % 2,
  (x: number) => x % 3,
  (x: number, y: number) => (x + y) % 3,
  (x: number, y: number) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2,
  (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3),
  (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2,
  (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2,
];

function protectedBits(value: number, degree: number, polynomial: number) {
  let remainder = value;
  for (let i = 0; i < degree; i++) {
    remainder <<= 1;
    if (remainder & (1 << degree)) remainder ^= polynomial;
  }
  return (value << degree) | remainder;
}

function drawFormat(
  size: number,
  level: keyof typeof formatLevels,
  mask: number,
  put: (x: number, y: number, dark: number) => void,
) {
  const bits = protectedBits(formatLevels[level] * 8 + mask, 10, 0x537) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const dark = (bits >>> i) & 1;
    if (i < 8) put(8, i + Number(i >= 6), dark);
    else put(14 - i + Number(i === 8), 8, dark);
    if (i < 8) put(size - i - 1, 8, dark);
    else put(8, size - 15 + i, dark);
  }
  put(8, size - 8, 1);
}

function fixedCells(version: number, size: number, level: keyof typeof formatLevels) {
  const cells = Array<number>(size * size).fill(-1);
  function put(x: number, y: number, dark: number) {
    cells[y * size + x] = dark;
  }
  function square(x: number, y: number, radius: number) {
    for (let i = Math.max(0, y - radius); i <= Math.min(size - 1, y + radius); i++) {
      for (let j = Math.max(0, x - radius); j <= Math.min(size - 1, x + radius); j++) {
        const distance = Math.max(Math.abs(y - i), Math.abs(x - j));
        const dark = radius === 4 ? distance !== 2 && distance !== 4 : distance !== 1;
        put(j, i, Number(dark));
      }
    }
  }
  for (let i = 0; i < size; i++) {
    put(i, 6, 1 - (i % 2));
    put(6, i, 1 - (i % 2));
  }
  square(3, 3, 4);
  square(size - 4, 3, 4);
  square(3, size - 4, 4);
  if (version > 1) {
    const count = 2 + Math.floor(version / 7);
    const step = version === 32 ? 26 : 2 * Math.ceil((2 * version + 2) / (count - 1));
    const anchors = [6];
    for (let i = count - 2; i >= 0; i--) anchors.push(size - 7 - i * step);
    for (const y of anchors)
      for (const x of anchors) {
        if ((y === 6 && (x === 6 || x === size - 7)) || (x === 6 && y === size - 7)) continue;
        square(x, y, 2);
      }
  }
  if (version >= 7) {
    const bits = protectedBits(version, 12, 0x1f25);
    for (let i = 0; i < 18; i++) {
      const x = size - 11 + (i % 3),
        y = Math.floor(i / 3);
      put(x, y, (bits >>> i) & 1);
      put(y, x, (bits >>> i) & 1);
    }
  }
  drawFormat(size, level, 0, put);
  return cells;
}

// Check both orientations of the finder ratio 1:1:3:1:1, counting the
// outside quiet zone as light. The quiet zone does not count as a long run.
function linePenalty(matrix: number[], start: number, stride: number, size: number) {
  const runs = [size];
  let color = 0,
    length = 0,
    score = 0;
  for (let i = 0; i < size; i++) {
    const next = matrix[start + stride * i] as number;
    if (next !== color) {
      runs.push(0);
      color = next;
      length = 0;
    }
    length++;
    runs[runs.length - 1] = (runs[runs.length - 1] as number) + 1;
    if (length === 5) score += 3;
    if (length > 5) score++;
  }
  if (color === 1) runs.push(0);
  runs[runs.length - 1] = (runs[runs.length - 1] as number) + size;
  for (let i = 1; i + 5 < runs.length; i += 2) {
    const width = runs[i] as number;
    if (
      runs[i + 1] !== width ||
      runs[i + 2] !== 3 * width ||
      runs[i + 3] !== width ||
      runs[i + 4] !== width
    )
      continue;
    const left = runs[i - 1] as number,
      right = runs[i + 5] as number;
    if (left >= 4 * width && right >= width) score += 40;
    if (right >= 4 * width && left >= width) score += 40;
  }
  return score;
}

function penalty(matrix: number[], size: number) {
  let score = 0,
    dark = 0;
  for (let i = 0; i < size; i++) {
    score += linePenalty(matrix, i * size, 1, size) + linePenalty(matrix, i, size, size);
    for (let j = 0; j < size; j++) {
      const index = i * size + j;
      const value = matrix[index] as number;
      dark += value;
      if (
        i &&
        j &&
        matrix[index - 1] === value &&
        matrix[index - size] === value &&
        matrix[index - size - 1] === value
      )
        score += 3;
    }
  }
  return score + 10 * Math.floor(Math.abs(20 * dark - 10 * matrix.length) / matrix.length);
}

export function drawMatrix(version: number, level: keyof typeof formatLevels, words: number[]) {
  const size = 17 + version * 4;
  const base = fixedCells(version, size, level);
  const points: number[] = [];
  let goingUp = true;
  for (let right = size - 1; right > 0; right -= 2) {
    if (right === 6) right--;
    for (let row = 0; row < size; row++) {
      const y: number = goingUp ? size - row - 1 : row;
      for (let x = right; x >= right - 1; x--) {
        const pos = y * size + x;
        if (base[pos] !== -1) continue;
        const bit = points.length;
        // The last stripe can end with zero-valued remainder bits.
        const word = words[Math.floor(bit / 8)] ?? 0;
        base[pos] = (word >>> (7 - (bit % 8))) & 1;
        points.push(pos);
      }
    }
    goingUp = !goingUp;
  }
  if (Math.floor(points.length / 8) !== words.length)
    throw Error("qrcode: inconsistent matrix capacity");
  let lowest = Infinity,
    best: number[] = [];
  masks.forEach((mask, index) => {
    const candidate = base.slice();
    drawFormat(size, level, index, (x, y, value) => {
      candidate[y * size + x] = value;
    });
    for (const pos of points) {
      if (mask(pos % size, Math.floor(pos / size)) === 0)
        candidate[pos] = 1 - (candidate[pos] as number);
    }
    const score = penalty(candidate, size);
    if (score < lowest) {
      lowest = score;
      best = candidate;
    }
  });
  return Array.from({ length: size }, (_, i) => best.slice(i * size, (i + 1) * size).map(Boolean));
}
