import {
  parseUploadControl,
  type UploadConfig,
  type UploadControl,
  type UploadFileRef,
  type UploadQuery,
  type UploadXHRRef,
} from "../../internal/browser/generated/protocol";
import type { ComponentContext, PreparedChange } from "../../internal/browser/runtime/lifecycle";
import type { Models } from "../../internal/browser/runtime/models";
import { readComputed } from "../../internal/browser/shared/computed";
import { normalize } from "../../internal/browser/shared/fields";
import { logicalValue } from "../../internal/browser/shared/sparse";
import { type FileMetadata, fileList, projectFile } from "./metadata";
import {
  type Change,
  getFileItem,
  nativeBatch,
  nativeError,
  nativeProgress,
  nativeSuccess,
  type Result,
} from "./native_gen.mjs";

type ResultOptions = {
  root: HTMLElement;
  config: UploadConfig;
  context: ComponentContext;
  write: (files: FileMetadata[]) => void;
  change?: (info: Change, proposed: FileMetadata[], changed: boolean) => void;
  abort?: (uid: string) => void;
};

// Both the live controller and its transaction projection use this path. Only
// the live controller publishes effects; native rules own all file transitions.
export function applyUploadResult(result: Result, options: ResultOptions): void {
  const { root, config, context } = options;
  for (const effect of result.effects) {
    if (effect.type === "abort") {
      const uid = effect.file.uid;
      if (typeof uid !== "string") throw Error("upload: abort effect has no file identity");
      options.abort?.(uid);
      continue;
    }
    const proposed = effect.info.fileList.map((file) => projectFile(file, root.id));
    if (!config.controlled) options.write(proposed);
    let changed = false;
    if (config.binding) {
      const next = normalize(root, context, config.binding, proposed);
      changed = next.changed;
      context.models.write(config.binding, next.value);
    }
    options.change?.(effect.info, proposed, changed);
  }
  if (!config.controlled) options.write(result.fileList.map((file) => projectFile(file, root.id)));
}

export function isUploadMutation(data: UploadControl): boolean {
  return ["batch-start", "success", "progress", "error"].includes(data.action);
}

export type UploadProjection = ReturnType<ReturnType<typeof createUploadRef>["project"]>;
type Options = {
  root: HTMLElement;
  publicID: string;
  config: UploadConfig;
  context: ComponentContext;
  files: () => FileMetadata[];
  maximum: () => number | undefined;
  file: (uid: string) => File;
  xhr: (uid: string) => XMLHttpRequest;
  valid: () => boolean;
  commit: (result: Result) => void;
  checkpoint: () => () => void;
};

export function createUploadRef(options: Options) {
  const { root, config, context } = options;
  const assertCurrent = () => {
    if (!root.isConnected || !options.valid())
      throw Error("upload: Ref owner is no longer mounted");
  };
  const resolveFile = (selector: UploadFileRef): File => {
    if (selector.owner !== options.publicID) throw Error("upload: FileRef owner mismatch");
    const file = options.file(selector.uid);
    if (!(file instanceof File) || Reflect.get(file, "uid") !== selector.uid)
      throw Error("upload: FileRef requires a current browser File");
    return file;
  };
  const resolveXHR = (selector: UploadXHRRef): XMLHttpRequest => {
    if (selector.owner !== options.publicID) throw Error("upload: XHRRef owner mismatch");
    const xhr = options.xhr(selector.uid);
    if (!(xhr instanceof XMLHttpRequest))
      throw Error("upload: XHRRef requires a completed XMLHttpRequest");
    return xhr;
  };
  return {
    project() {
      assertCurrent();
      let inner = structuredClone(options.files());
      const current = (models: Models): FileMetadata[] => {
        if (!config.binding)
          return config.controlled ? fileList(readComputed(config.fileList)) : inner;
        const value = logicalValue(config.valueCodec, models.source(config.binding).value);
        return value === null || value === undefined ? [] : fileList(value);
      };
      return {
        binding: config.binding,
        assertCurrent,
        read(query: UploadQuery, models: Models): unknown {
          assertCurrent();
          if (query.kind === "file-list") return current(models);
          return { id: root.id, root: root.id, component: root.dataset.antgoComponent };
        },
        prepare(raw: UploadControl, models: Models): PreparedChange {
          assertCurrent();
          const data = parseUploadControl(raw),
            allowed: Record<string, string[]> = {
              "batch-start": ["batch"],
              success: ["file", "response", "xhr"],
              progress: ["file", "event"],
              error: ["file", "error", "response"],
            },
            fields = allowed[data.action];
          if (!fields || Object.keys(data).some((key) => key !== "action" && !fields.includes(key)))
            throw Error("upload: invalid state callback fields");
          const files = current(models),
            maximum = options.maximum();
          let result: Result;
          if (data.action === "batch-start") {
            if (!data.batch) throw Error("upload: batch-start requires an explicit batch");
            result = nativeBatch(
              files,
              data.batch.map((item) => ({
                file: resolveFile(item.file),
                parsedFile: item.parsedFile === undefined ? null : resolveFile(item.parsedFile),
              })),
              maximum,
            );
          } else {
            if (!data.file) throw Error("upload: state callback requires a FileRef");
            if (data.file.owner !== options.publicID) throw Error("upload: FileRef owner mismatch");
            // Original callbacks ignore a file that has already left the list.
            // Its released capabilities need not be resurrected to do nothing.
            if (!getFileItem({ uid: data.file.uid }, files))
              return { commit: assertCurrent, rollback() {} };
            const file = resolveFile(data.file),
              response = data.response === undefined ? undefined : readComputed(data.response);
            if (data.action === "success")
              result = nativeSuccess(
                files,
                response,
                file,
                data.xhr === undefined ? undefined : resolveXHR(data.xhr),
                maximum,
              );
            else if (data.action === "error")
              result = nativeError(
                files,
                data.error === undefined ? undefined : readComputed(data.error),
                response,
                file,
                maximum,
              );
            else {
              if (!data.event) throw Error("upload: progress requires an event");
              const event = Object.hasOwn(data.event, "percent")
                ? { percent: readComputed(data.event.percent) }
                : {};
              result = nativeProgress(files, event as { percent?: number }, file, maximum);
            }
          }
          applyUploadResult(result, {
            root,
            config,
            context: { ...context, models },
            write: (files) => {
              inner = files;
            },
          });
          let undo: (() => void) | undefined;
          return {
            commit() {
              assertCurrent();
              undo = options.checkpoint();
              options.commit(result);
            },
            rollback() {
              undo?.();
              undo = undefined;
            },
          };
        },
      };
    },
  };
}
