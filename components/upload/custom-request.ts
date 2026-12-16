import {
  parseUploadRequestFrame,
  type UploadRequestFrame,
} from "../../internal/browser/generated/protocol";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { projectFile } from "./metadata";
import type { nativeRequest, RequestHandle, RequestOptions } from "./native_gen.mjs";
import type { createUploadProcessing } from "./processing";
import { defaultRequestOptions } from "./request-options";

type Options = {
  owner: string;
  signal: AbortSignal;
  processing: Pick<ReturnType<typeof createUploadProcessing>, "request">;
  report: (error: unknown) => void;
};
type Active = { abort: () => void };

export function createCustomRequest(config: Options) {
  const active = new Set<Active>();
  const abortAll = () => {
    for (const request of active) request.abort();
  };
  if (!config.signal.aborted) config.signal.addEventListener("abort", abortAll, { once: true });
  return (
    options: RequestOptions,
    info: { defaultRequest: typeof nativeRequest },
  ): RequestHandle => {
    const controller = new AbortController();
    let delegate: RequestHandle | undefined,
      reader: ReadableStreamDefaultReader<Uint8Array> | undefined,
      aborted = false,
      delegated = false,
      defaultComplete = false;
    const request: Active = {
      abort() {
        if (aborted) return;
        aborted = true;
        active.delete(request);
        controller.abort();
        delegate?.abort?.();
        if (reader)
          void reader.cancel().catch((error: unknown) => {
            if (!(error instanceof DOMException && error.name === "AbortError"))
              config.report(error);
          });
      },
    };
    const invoke = (run: () => void) => {
      try {
        run();
      } catch (error) {
        config.report(error);
      }
    };
    const frame = (line: string) => {
      if (aborted) return;
      const value = parseUploadRequestFrame(JSON.parse(line)),
        allowed = {
          progress: ["type", "percent"],
          success: ["type", "body"],
          error: ["type", "error", "body"],
        }[value.type];
      if (Object.keys(value).some((key) => !allowed.includes(key)))
        throw Error(`upload: invalid ${value.type} request frame fields`);
      const decode = (field: keyof UploadRequestFrame) =>
        Object.hasOwn(value, field) ? readComputed(value[field]) : undefined;
      if (value.type === "progress") {
        const event = Object.hasOwn(value, "percent") ? { percent: decode("percent") } : {};
        invoke(() => options.onProgress?.(event as ProgressEvent & { percent?: number }));
      } else if (value.type === "success") {
        const body = decode("body");
        invoke(() => options.onSuccess(body, undefined));
      } else {
        const error = decode("error"),
          body = decode("body");
        invoke(() => options.onError(error, body));
      }
    };
    if (config.signal.aborted) {
      request.abort();
      return request;
    }
    active.add(request);
    void (async () => {
      if (!(options.file instanceof File))
        throw Error("upload: custom request requires a parsed File");
      const file = projectFile(options.file, config.owner),
        requestOptions = {
          action: options.action,
          filename: options.filename,
          data: options.data,
          headers: options.headers,
          withCredentials: options.withCredentials,
          method: options.method,
        },
        plan = await config.processing.request(file, requestOptions, controller.signal);
      if (aborted) return;
      if (plan.mode === "default") {
        const complete = () => {
          defaultComplete = true;
          active.delete(request);
        };
        delegate = info.defaultRequest({
          ...defaultRequestOptions(options, plan.defaultOptions),
          onSuccess(body, xhr) {
            if (aborted) return;
            complete();
            options.onSuccess(body, xhr);
          },
          onError(error, body) {
            if (aborted) return;
            complete();
            options.onError(error, body);
          },
        });
        if (aborted && !defaultComplete) delegate.abort?.();
        else delegated = !defaultComplete;
        return;
      }
      if (Object.hasOwn(plan, "defaultOptions"))
        throw Error("upload: stream request cannot declare default request options");
      const source = plan.source;
      if (!source) throw Error("upload: stream request requires a source");
      const body = new FormData();
      body.append("file", options.file);
      body.append(
        "metadata",
        JSON.stringify({ file: computedValue(file), options: computedValue(requestOptions) }),
      );
      const response = await fetch(source.url, {
        method: "POST",
        headers: source.headers,
        credentials: source.withCredentials ? "include" : "same-origin",
        body,
        signal: controller.signal,
      });
      if (!response.ok) throw Error(`upload: stream request failed (${response.status})`);
      if (!response.body) return;
      reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8", { fatal: true });
      let buffer = "";
      const consume = () => {
        let end = buffer.indexOf("\n");
        while (end >= 0 && !aborted) {
          const line = buffer.slice(0, end);
          buffer = buffer.slice(end + 1);
          if (line.trim()) frame(line);
          end = buffer.indexOf("\n");
        }
      };
      while (!aborted) {
        const next = await reader.read();
        if (aborted) return;
        if (next.done) break;
        buffer += decoder.decode(next.value, { stream: true });
        consume();
      }
      if (aborted) return;
      buffer += decoder.decode();
      consume();
      if (buffer.trim()) frame(buffer);
    })()
      .catch(async (error: unknown) => {
        if (!aborted && !controller.signal.aborted) {
          invoke(() => options.onError(error, undefined));
          controller.abort();
          try {
            await reader?.cancel();
          } catch (cleanupError) {
            config.report(cleanupError);
          }
        }
      })
      .finally(() => {
        try {
          reader?.releaseLock();
        } catch (error) {
          config.report(error);
        }
        reader = undefined;
        if (!delegated) active.delete(request);
      });
    return request;
  };
}
