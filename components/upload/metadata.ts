import { isRecord } from "../../internal/browser/shared/schema";

export type FileMetadata = Record<string, unknown> & { uid: string; name: string };

function fileMetadata(file: File, owner: string, uid: string | undefined) {
  return {
    kind: "file",
    owner,
    ...(uid === undefined ? {} : { uid }),
    name: file.name,
    size: file.size,
    type: file.type,
    lastModified: file.lastModified,
    webkitRelativePath: file.webkitRelativePath,
  };
}
function project(value: unknown, owner: string, uid: string | undefined, depth = 0): unknown {
  if (depth > 16) throw Error("upload: metadata nesting limit");
  if (
    value === undefined ||
    value === null ||
    ["string", "boolean", "number"].includes(typeof value)
  )
    return value;
  if (value instanceof File) return fileMetadata(value, owner, uid);
  if (value instanceof XMLHttpRequest)
    return {
      kind: "xml-http-request",
      readyState: value.readyState,
      status: value.status,
      statusText: value.statusText,
      responseURL: value.responseURL,
    };
  if (value instanceof Date)
    return { kind: "date", timestamp: value.getTime(), iso: value.toISOString() };
  if (value instanceof Error)
    return {
      name: value.name,
      message: value.message,
      ...Object.fromEntries(
        Object.entries(value).map(([key, child]) => [key, project(child, owner, uid, depth + 1)]),
      ),
    };
  if (value instanceof Event)
    return {
      kind: "event",
      type: value.type,
      timeStamp: value.timeStamp,
      isTrusted: value.isTrusted,
    };
  if (Array.isArray(value)) return value.map((child) => project(child, owner, uid, depth + 1));
  if (
    isRecord(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value) as object | null)
  )
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, project(child, owner, uid, depth + 1)]),
    );
  throw Error("upload: unsupported browser value in metadata");
}

// Files and XHR remain owned browser capabilities. Only this explicit metadata
// projection enters model values, callbacks, Region snapshots or HTTP events.
// Accept filtering runs before rc-upload assigns uid or directory relative paths.
export function projectSelectedFile(file: File, owner: string): Record<string, unknown> {
  const uid: unknown = Reflect.get(file, "uid");
  return {
    ...fileMetadata(file, owner, typeof uid === "string" ? uid : undefined),
    ...(uid === undefined ? {} : { uid: project(uid, owner, undefined) }),
    ...Object.fromEntries(
      Object.entries(file).map(([key, child]) => [key, project(child, owner, undefined)]),
    ),
  };
}
export function projectFile(value: unknown, owner: string): FileMetadata {
  if (value instanceof File) {
    const uid: unknown = Reflect.get(value, "uid");
    if (typeof uid !== "string") throw Error("upload: browser File requires a string uid");
    return {
      ...fileMetadata(value, owner, uid),
      uid,
      ...Object.fromEntries(
        Object.entries(value).map(([key, child]) => [key, project(child, owner, uid)]),
      ),
    };
  }
  if (!isRecord(value) || typeof value.uid !== "string" || typeof value.name !== "string")
    throw Error("upload: file requires string uid and name");
  const result = project(value, owner, value.uid);
  if (!isRecord(result) || typeof result.uid !== "string" || typeof result.name !== "string")
    throw Error("upload: invalid projected file metadata");
  return result as FileMetadata;
}
export function fileList(value: unknown): FileMetadata[] {
  if (!Array.isArray(value)) throw Error("upload: fileList must be an array");
  for (const file of value)
    if (!isRecord(file) || typeof file.uid !== "string" || typeof file.name !== "string")
      throw Error("upload: invalid fileList metadata");
  return value as FileMetadata[];
}
