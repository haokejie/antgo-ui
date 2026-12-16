import {
  parseUploadFileTransform,
  type UploadFileTransform,
} from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import type { FileMetadata } from "./metadata";

export async function transformFile(
  source: UploadFileTransform,
  file: File,
  metadata: FileMetadata,
  batch: Record<string, unknown>[],
  signal: AbortSignal,
): Promise<File | Blob> {
  parseUploadFileTransform(source);
  const lastModified =
    source.file?.lastModified === undefined ? undefined : readComputed(source.file.lastModified);
  if (lastModified !== undefined && lastModified !== null && typeof lastModified !== "number")
    throw Error("upload: transformed file lastModified requires a number or null");
  const body = new FormData();
  body.append("file", file);
  body.append(
    "metadata",
    JSON.stringify({
      file: computedValue(metadata),
      fileList: batch.map((item) => computedValue(item)),
    }),
  );
  const response = await fetch(source.url, {
    method: "POST",
    headers: source.headers,
    credentials: source.withCredentials ? "include" : "same-origin",
    signal,
    body,
  });
  if (!response.ok) throw Error(`upload: file transform request failed (${response.status})`);
  const blob = await response.blob();
  if (!source.file) return blob;
  return new File([blob], source.file.name, {
    type: source.file.type,
    // Preserve the File constructor's WebIDL conversion, including null to zero.
    ...(lastModified === undefined ? {} : { lastModified: lastModified as number }),
  });
}
