import {
  parseUploadProcess,
  type UploadConfig,
  type UploadFileTransform,
  type UploadProcess,
  type UploadRequestPlan,
} from "../../internal/browser/generated/protocol";
import type { ComponentContext, PreparedChange } from "../../internal/browser/runtime/lifecycle";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { isRecord } from "../../internal/browser/shared/schema";
import type { FileMetadata } from "./metadata";

export type BeforeDecision = "upload" | "keep" | "ignore";
type Kind = UploadProcess["kind"];
type Options = {
  root: HTMLElement;
  publicID: string;
  config: UploadConfig;
  context: ComponentContext;
  signal: AbortSignal;
};
type Pending = {
  request: string;
  uid: string;
  version: string;
  cleanup?: () => void;
  reject: (error: unknown) => void;
} & (
  | { kind: "before"; resolve: (decision: BeforeDecision) => void }
  | { kind: "remove"; resolve: (allow: boolean) => void }
  | { kind: "action"; resolve: (action: string) => void }
  | { kind: "data"; resolve: (data: Record<string, unknown>) => void }
  | { kind: "transform"; resolve: (source: UploadFileTransform | undefined) => void }
  | { kind: "request"; resolve: (plan: UploadRequestPlan) => void }
);
let requestSerial = 0;

export function createUploadProcessing(options: Options) {
  const { root, publicID, config, context, signal } = options,
    pending = new Map<string, Pending>();
  let disposed = signal.aborted;
  const current = (entry: Pending) =>
    !disposed && !signal.aborted && root.isConnected && pending.get(entry.request) === entry;
  function reject(entry: Pending, error: unknown) {
    if (pending.get(entry.request) !== entry) return;
    pending.delete(entry.request);
    entry.cleanup?.();
    entry.reject(error);
  }
  function request(
    kind: "before",
    file: FileMetadata,
    files: Record<string, unknown>[],
  ): Promise<BeforeDecision>;
  function request(kind: "remove", file: FileMetadata): Promise<boolean>;
  function request(kind: "action", file: FileMetadata): Promise<string>;
  function request(kind: "data", file: FileMetadata): Promise<Record<string, unknown>>;
  function request(
    kind: "transform",
    file: FileMetadata,
    files: Record<string, unknown>[],
  ): Promise<UploadFileTransform | undefined>;
  function request(
    kind: "request",
    file: FileMetadata,
    files: undefined,
    requestOptions: Record<string, unknown>,
    requestSignal: AbortSignal,
  ): Promise<UploadRequestPlan>;
  function request(
    kind: Kind,
    file: FileMetadata,
    files?: Record<string, unknown>[],
    requestOptions?: Record<string, unknown>,
    requestSignal?: AbortSignal,
  ): Promise<
    string | boolean | Record<string, unknown> | UploadFileTransform | UploadRequestPlan | undefined
  > {
    const processor = kind === "request" ? config.requestProcessor : config.processor;
    if (!processor?.[kind]) throw Error(`upload: no processor configured for ${kind}`);
    if (disposed || signal.aborted || requestSignal?.aborted || !root.isConnected)
      throw new DOMException("Upload processor owner is unavailable", "AbortError");
    const token = `upload-process-${++requestSerial}`,
      data = {
        version: processor.version,
        request: token,
        owner: publicID,
        kind,
        file: computedValue(file),
        ...(files === undefined ? {} : { fileList: files.map((item) => computedValue(item)) }),
        ...(requestOptions === undefined ? {} : { options: computedValue(requestOptions) }),
      };
    return new Promise<
      | string
      | boolean
      | Record<string, unknown>
      | UploadFileTransform
      | UploadRequestPlan
      | undefined
    >((resolve, rejectPromise) => {
      const entry: Pending = {
        request: token,
        uid: file.uid,
        version: processor.version,
        kind,
        resolve,
        reject: rejectPromise,
      };
      pending.set(token, entry);
      if (requestSignal) {
        const cancel = () => {
          context.events.cancel(root, "upload.process", token);
          reject(entry, new DOMException("Upload request plan was aborted", "AbortError"));
        };
        entry.cleanup = () => requestSignal.removeEventListener("abort", cancel);
        requestSignal.addEventListener("abort", cancel, { once: true });
      }
      void context.events
        .request(root, "upload.process", processor.binding, data, () => current(entry), token)
        .then(
          () => {
            if (pending.get(token) !== entry) return;
            reject(
              entry,
              current(entry)
                ? Error("upload: processor response omitted its decision")
                : new DOMException("Obsolete Upload processor response", "AbortError"),
            );
          },
          (error: unknown) => reject(entry, error),
        );
    });
  }
  function prepare(data: UploadProcess, publish: (action: () => void) => void): PreparedChange {
    parseUploadProcess(data);
    const entry = pending.get(data.request);
    if (!entry || !current(entry)) return { commit() {}, rollback() {} };
    if (data.version !== entry.version || data.uid !== entry.uid || data.kind !== entry.kind)
      throw Error("upload: processor response identity mismatch");
    const fields = [
      "decision",
      "allow",
      "action",
      "data",
      "skip",
      "transform",
      "requestPlan",
    ].filter((key) => Object.hasOwn(data, key));
    let required: string[], label: string;
    if (entry.kind === "transform") {
      required = data.skip === true ? ["skip"] : ["skip", "transform"];
      label = "skip and its transform descriptor";
    } else {
      const field = {
        before: "decision",
        remove: "allow",
        action: "action",
        data: "data",
        request: "requestPlan",
      }[entry.kind];
      required = [field];
      label = entry.kind === "before" ? "a decision" : field;
    }
    if (fields.length !== required.length || fields.some((key, index) => key !== required[index]))
      throw Error(`upload: ${entry.kind} processor requires only ${label}`);
    let deliver: () => void;
    if (entry.kind === "before") {
      const decision = data.decision;
      if (!decision || !["upload", "keep", "ignore"].includes(decision))
        throw Error("upload: invalid before processor decision");
      deliver = () => entry.resolve(decision);
    } else if (entry.kind === "remove") {
      const allow = data.allow;
      if (typeof allow !== "boolean") throw Error("upload: invalid remove processor allow");
      deliver = () => entry.resolve(allow);
    } else if (entry.kind === "action") {
      const action = data.action;
      if (typeof action !== "string") throw Error("upload: action processor requires a string");
      deliver = () => entry.resolve(action);
    } else if (entry.kind === "data") {
      const result = readComputed(data.data);
      if (!isRecord(result)) throw Error("upload: data processor requires an object");
      deliver = () => entry.resolve(result);
    } else if (entry.kind === "transform") {
      if (typeof data.skip !== "boolean" || (!data.skip && !data.transform))
        throw Error("upload: invalid transform processor decision");
      const source = data.skip ? undefined : data.transform;
      deliver = () => entry.resolve(source);
    } else {
      const plan = data.requestPlan;
      if (
        !plan ||
        (plan.mode === "default" && Object.hasOwn(plan, "source")) ||
        (plan.mode === "stream" && !plan.source)
      )
        throw Error("upload: invalid custom request plan");
      deliver = () => entry.resolve(plan);
    }
    let committed = false;
    return {
      commit() {
        if (committed || !current(entry)) return;
        committed = true;
        publish(() => {
          if (!committed || !current(entry)) return;
          pending.delete(entry.request);
          entry.cleanup?.();
          deliver();
        });
      },
      rollback() {
        committed = false;
      },
    };
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    signal.removeEventListener("abort", dispose);
    for (const entry of pending.values())
      reject(entry, new DOMException("Upload processor owner was disposed", "AbortError"));
  }
  if (!disposed) signal.addEventListener("abort", dispose, { once: true });
  return {
    async before(file: FileMetadata, files: Record<string, unknown>[]): Promise<BeforeDecision> {
      return request("before", file, files);
    },
    async remove(file: FileMetadata): Promise<boolean> {
      return request("remove", file);
    },
    async action(file: FileMetadata): Promise<string> {
      return request("action", file);
    },
    async data(file: FileMetadata): Promise<Record<string, unknown>> {
      return request("data", file);
    },
    async transform(
      file: FileMetadata,
      files: Record<string, unknown>[],
    ): Promise<UploadFileTransform | undefined> {
      return request("transform", file, files);
    },
    async request(
      file: FileMetadata,
      requestOptions: Record<string, unknown>,
      requestSignal: AbortSignal,
    ): Promise<UploadRequestPlan> {
      return request("request", file, undefined, requestOptions, requestSignal);
    },
    prepare,
    dispose,
  };
}
