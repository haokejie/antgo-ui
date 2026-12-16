import {
  parseUploadPreviewFileSource,
  type UploadPreviewFileSource,
} from "../../internal/browser/generated/protocol";
import { computedValue } from "../../internal/browser/shared/computed";
import type { FileMetadata } from "./metadata";

export async function previewFile(
  source: UploadPreviewFileSource,
  file: File | Blob,
  metadata: FileMetadata,
  signal: AbortSignal,
): Promise<string> {
  parseUploadPreviewFileSource(source);
  const body = new FormData();
  body.append("file", file);
  body.append("metadata", JSON.stringify({ file: computedValue(metadata) }));
  const response = await fetch(source.url, {
    method: "POST",
    headers: source.headers,
    credentials: source.withCredentials ? "include" : "same-origin",
    signal,
    body,
  });
  if (!response.ok) {
    const failure = Error(`upload: preview request failed (${response.status})`);
    try {
      await response.body?.cancel();
    } catch (cleanupError) {
      throw new AggregateError([failure, cleanupError], failure.message);
    }
    throw failure;
  }
  const result: unknown = await response.json();
  if (typeof result !== "string") throw Error("upload: preview response must be a JSON string");
  return result;
}
