import type { UploadPreviewFileSource } from "../../internal/browser/generated/protocol";
import { computedValue } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownMutableStyle, quote } from "../../internal/browser/shared/semantic-styles";
import { sha256 } from "../../internal/browser/shared/sha256";
import { type FileMetadata, projectFile } from "./metadata";
import {
  type FileLike,
  nativePreviewImage,
  nativePreviewThumbnails,
  type PreviewHost,
} from "./native_gen.mjs";
import { previewFile } from "./preview-file";

type Options = {
  root: HTMLElement;
  signal: AbortSignal;
  files: () => FileMetadata[];
  commit: (action: () => void) => void;
  write: (files: FileMetadata[]) => void;
  previewFile?: UploadPreviewFileSource;
  report: (error: unknown) => void;
};

// This map owns browser capabilities only. File metadata and thumbUrl remain in
// the existing controlled, uncontrolled or bound fileList owner.
export function createThumbnails(options: Options) {
  const origins = new Map<string, File>();
  const pending = new Set<{ uid: string; file: Blob; dispose: () => void }>();
  const latest = new Map<string, symbol>();
  const records = new Map<string, string>();
  const canceled = new WeakSet<FileLike>();
  let serial = 0,
    disposed = false;
  const identity = (file: FileMetadata) =>
    sha256(new TextEncoder().encode(JSON.stringify(computedValue(file))));
  const remember = (files: FileMetadata[]) => {
    for (const file of files) records.set(file.uid, identity(file));
  };

  function preview(file: Blob, item: FileLike): Promise<string> {
    const uid = item.uid;
    if (typeof uid !== "string" || origins.get(uid) !== file)
      throw Error("upload: invalid thumbnail capability owner");
    const canvases = new Set<HTMLCanvasElement>(),
      images = new Set<HTMLImageElement>(),
      readers = new Set<FileReader>(),
      urls = new Set<string>(),
      styles: ReturnType<typeof ownMutableStyle>[] = [],
      controller = new AbortController();
    const token = {
      uid,
      file,
      dispose(cancel = true) {
        if (!pending.delete(token)) return;
        if (cancel) {
          canceled.add(item);
        }
        controller.abort();
        for (const image of images) {
          image.onload = null;
          image.onerror = null;
          image.removeAttribute("src");
        }
        for (const reader of readers) {
          reader.onload = null;
          reader.onerror = null;
          reader.onabort = null;
          if (reader.readyState === FileReader.LOADING) reader.abort();
        }
        for (const url of urls) URL.revokeObjectURL(url);
        for (const canvas of canvases) canvas.remove();
        for (const style of styles) style.dispose();
      },
    };
    pending.add(token);
    if (options.previewFile) {
      try {
        const metadata =
          file instanceof File
            ? projectFile(file, options.root.id)
            : options.files().find((row) => row.uid === uid);
        if (!metadata) throw Error("upload: preview Blob is missing its row metadata");
        return previewFile(options.previewFile, file, metadata, controller.signal).finally(() =>
          token.dispose(false),
        );
      } catch (error) {
        token.dispose(false);
        return Promise.reject(error);
      }
    }
    const host: PreviewHost = {
      createCanvas() {
        const canvas = document.createElement("canvas");
        canvases.add(canvas);
        return canvas;
      },
      createImage() {
        const image = new Image();
        images.add(image);
        return image;
      },
      createReader() {
        const reader = new FileReader();
        readers.add(reader);
        return reader;
      },
      createObjectURL(blob) {
        const url = URL.createObjectURL(blob);
        urls.add(url);
        return url;
      },
      revokeObjectURL(url) {
        urls.delete(url);
        URL.revokeObjectURL(url);
      },
    };
    return nativePreviewImage(
      file,
      (canvas, cssText) => {
        if (!canvases.has(canvas)) throw Error("upload: unowned thumbnail canvas");
        const identity = `${options.root.id}-preview-${++serial}`;
        canvas.id = identity;
        styles.push(
          ownMutableStyle(
            options.root,
            `upload-preview-${serial}`,
            `[id="${quote(identity)}"]{${cssText}}`,
          ),
        );
      },
      host,
    ).finally(() => token.dispose(false));
  }

  function publish(items: FileLike[], epochs: Map<string, symbol>) {
    if (disposed) return;
    const proposed = new Map(items.map((item) => [item.uid, item]));
    let changed = false;
    const next = options.files().map((file) => {
      const item = proposed.get(file.uid);
      if (epochs.has(file.uid) && records.get(file.uid) !== identity(file)) latest.delete(file.uid);
      if (
        !item ||
        !epochs.has(file.uid) ||
        latest.get(file.uid) !== epochs.get(file.uid) ||
        origins.get(file.uid) !== item.originFileObj ||
        !Object.hasOwn(item, "thumbUrl") ||
        (file.thumbUrl !== undefined && file.thumbUrl !== "") ||
        (Object.hasOwn(file, "thumbUrl") && file.thumbUrl === item.thumbUrl)
      )
        return file;
      changed = true;
      return { ...file, thumbUrl: item.thumbUrl };
    });
    if (changed)
      options.commit(() => {
        options.write(next);
        remember(next);
      });
  }

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const request of [...pending.values()]) request.dispose();
    origins.clear();
    latest.clear();
    records.clear();
    options.signal.removeEventListener("abort", dispose);
  };
  options.signal.addEventListener("abort", dispose, { once: true });

  return {
    resolve(uid: string): File {
      const file = origins.get(uid);
      if (!file || !options.files().some((row) => row.uid === uid))
        throw Error("upload: FileRef has no current browser File capability");
      return file;
    },
    checkpoint() {
      const savedLatest = new Map(latest),
        savedRecords = new Map(records);
      return () => {
        latest.clear();
        records.clear();
        for (const [uid, epoch] of savedLatest) latest.set(uid, epoch);
        for (const [uid, record] of savedRecords) records.set(uid, record);
      };
    },
    adopt(files: File[]) {
      if (disposed) return;
      for (const file of files) {
        const uid: unknown = Reflect.get(file, "uid");
        if (typeof uid !== "string") throw Error("upload: original File requires uid");
        if (origins.get(uid) !== file) {
          for (const request of [...pending]) if (request.uid === uid) request.dispose();
          latest.delete(uid);
        }
        origins.set(uid, file);
      }
    },
    sync(listType: string, enabled: boolean) {
      if (disposed) return;
      const files = options.files(),
        live = new Set(files.map((file) => file.uid));
      for (const file of files) {
        const current = identity(file);
        if (records.has(file.uid) && records.get(file.uid) !== current) latest.delete(file.uid);
        records.set(file.uid, current);
      }
      for (const uid of origins.keys())
        if (!live.has(uid)) {
          for (const request of [...pending]) if (request.uid === uid) request.dispose();
          origins.delete(uid);
          latest.delete(uid);
          records.delete(uid);
        }
      if (!enabled) return;
      const items: FileLike[] = files.map((file) => {
        const origin = file.originFileObj,
          owned =
            isRecord(origin) &&
            origin.kind === "file" &&
            origin.owner === options.root.id &&
            origin.uid === file.uid;
        return { ...file, originFileObj: owned ? (origins.get(file.uid) ?? origin) : origin };
      });
      const epochs = new Map<string, symbol>();
      nativePreviewThumbnails(
        listType,
        items,
        (file, item) => {
          const uid = item.uid;
          if (typeof uid !== "string") throw Error("upload: thumbnail File requires uid");
          const epoch = Symbol();
          epochs.set(uid, epoch);
          latest.set(uid, epoch);
          return preview(file, item);
        },
        () => publish(items, epochs),
        (error, item) => {
          if (
            error instanceof DOMException &&
            error.name === "AbortError" &&
            (disposed || canceled.has(item))
          )
            return;
          options.report(error);
        },
      );
      publish(items, epochs);
    },
    dispose,
  };
}
