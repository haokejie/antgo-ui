// MurmurHash2 primitive from @emotion/hash 0.8.0 (MIT). The Go primitive lives
// in internal/themestyle; fixed native fixtures cover ASCII and UTF-16 prefixes.
export function styleHash(text: string): string {
  let h = 0;
  let i = 0;
  for (; i + 4 <= text.length; i += 4) {
    let k =
      (text.charCodeAt(i) & 255) |
      ((text.charCodeAt(i + 1) & 255) << 8) |
      ((text.charCodeAt(i + 2) & 255) << 16) |
      ((text.charCodeAt(i + 3) & 255) << 24);
    k = Math.imul(k, 0x5bd1e995);
    k ^= k >>> 24;
    h = Math.imul(k, 0x5bd1e995) ^ Math.imul(h, 0x5bd1e995);
  }
  if (text.length - i >= 3) h ^= (text.charCodeAt(i + 2) & 255) << 16;
  if (text.length - i >= 2) h ^= (text.charCodeAt(i + 1) & 255) << 8;
  if (text.length - i >= 1) {
    h ^= text.charCodeAt(i) & 255;
    h = Math.imul(h, 0x5bd1e995);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0).toString(36);
}
export function styleHashClass(prefix: string, enabled: boolean, development: boolean): string {
  if (!enabled) return "";
  return `${development ? "css-dev-only-do-not-override-" : "css-"}${styleHash(`6.6.7-true_${prefix}`)}`;
}
