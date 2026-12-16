import policy from "../../schema/imagepolicy/policy.json";

const control = new RegExp(policy.control);
const schemePattern = new RegExp(policy.scheme);
const escapePattern = new RegExp(policy.escape);
const authorityEnd = new RegExp(policy.authorityEnd);
const vectorData = new RegExp(policy.vectorData, "i");
const raster = new RegExp(policy.rasterData, "i");
// The Go and browser image gate use one lexical safety profile, not competing
// URL parsers. Loading/decoding an image remains the browser's native behavior.
export function imageURL(value: string, vector = false): void {
  if (
    control.test(value) ||
    Array.from(value).some((c) => {
      const code = c.codePointAt(0);
      return code !== undefined && code >= 0xd800 && code <= 0xdfff;
    })
  )
    throw Error("content: invalid image URL control or Unicode");
  for (let index = 0; index < value.length; index++)
    if (value[index] === "%") {
      if (!escapePattern.test(value.slice(index + 1, index + 3)))
        throw Error("content: invalid image URL escape");
      index += 2;
    }
  const match = schemePattern.exec(value);
  const scheme = match?.[1]?.toLowerCase() ?? "";
  const rest = match ? value.slice(match[0].length) : value;
  const authority = (tail: string): boolean =>
    tail.startsWith("//") && tail.slice(2).split(authorityEnd)[0] !== "";
  switch (scheme) {
    case "http":
    case "https":
      if (!authority(rest)) throw Error("content: HTTP image URL requires an authority");
      break;
    case "":
      if (rest.startsWith("//") && !authority(rest))
        throw Error("content: image URL requires an authority");
      break;
    case "blob":
      break;
    case "data":
      if (!raster.test(value) && !(vector && vectorData.test(value)))
        throw Error("content: unsafe data image type");
      break;
    default:
      throw Error("content: unsafe image URL scheme");
  }
}
