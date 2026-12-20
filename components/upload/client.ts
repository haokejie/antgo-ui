import {
  type JSONValue,
  parseExpression,
  parseUploadConfig,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import {
  domSnapshot,
  mountDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { evaluateExpression, validateExpression } from "../../internal/browser/shared/expression";
import { fieldChange, fieldValidate } from "../../internal/browser/shared/fields";
import { equalJSON } from "../../internal/browser/shared/json";
import { logicalContains } from "../../internal/browser/shared/logical-tree";
import { isRecord } from "../../internal/browser/shared/schema";
import { prepareSemanticStyle } from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import links from "../../internal/schema/sharedlinkstyles/rules.json";
import styles from "../../internal/schema/uploadstyles/rules.json";
import { createUploadContents, uploadContentOwner } from "./content-client";
import { registerUpload } from "./control";
import { createCustomRequest } from "./custom-request";
import { type FileMetadata, fileList, projectFile, projectSelectedFile } from "./metadata";
import {
  type Context,
  type FileLike,
  LIST_IGNORE,
  nativeAbort,
  nativeActionClick,
  nativeBatch,
  nativeBeforeUpload,
  nativeError,
  nativePaste,
  nativePost,
  nativePrepare,
  nativeProcessFiles,
  nativeProgress,
  nativeRemove,
  nativeSelectFiles,
  nativeSuccess,
  nativeTransferFiles,
  type RawConfig,
  type RequestTable,
  type Result,
} from "./native_gen.mjs";
import { createPresentation } from "./presentation";
import { createUploadProcessing } from "./processing";
import { createUploadProgress } from "./progress";
import { applyUploadResult, createUploadRef } from "./ref-client";
import { createThumbnails } from "./thumbnails";
import { transformFile } from "./transform-file";

function read(root: HTMLElement, context: ComponentContext) {
  const c = parseUploadConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  const props = readComputed(c.props),
    frame = readComputed(c.context);
  if (
    !isRecord(props) ||
    !isRecord(frame) ||
    typeof props.id !== "string" ||
    root.id !== `${props.id}-root`
  )
    throw Error("upload: invalid prepared identity");
  const owned = <T extends HTMLElement>(selector: string) =>
    [...root.querySelectorAll<T>(selector)].find(
      (node) => node.closest('[data-antgo-component="upload"]') === root,
    );
  const input = owned<HTMLInputElement>("input[data-antgo-upload-input]");
  const trigger = owned<HTMLElement>("[data-antgo-upload-trigger]");
  if (input?.type !== "file" || !trigger || !root.hasAttribute("data-antgo-upload-style"))
    throw Error("upload: missing prepared file input or trigger");
  if (c.binding && !equalJSON(context.models.source(c.binding).codec, c.valueCodec))
    throw Error("upload: binding codec mismatch");
  for (const expression of [
    c.beforeUpload,
    c.remove,
    c.acceptFilter,
    c.actionResolve,
    c.dataResolve,
    c.showRemoveIconResolve,
    c.showPreviewIconResolve,
    c.showDownloadIconResolve,
  ])
    if (expression) validateExpression(expression, false);
  if (props.isImageUrlResolve !== undefined)
    validateExpression(parseExpression(props.isImageUrlResolve), false);
  validateDOMEvents(c.events);
  fileList(readComputed(c.fileList));
  if (c.processor) {
    if (
      !c.processor.version ||
      c.processor.binding.kind !== "query" ||
      (!c.processor.before &&
        !c.processor.remove &&
        !c.processor.action &&
        !c.processor.data &&
        !c.processor.transform &&
        !c.processor.request) ||
      (c.processor.before && c.beforeUpload) ||
      (c.processor.remove && c.remove)
    )
      throw Error("upload: invalid or conflicting Processor declaration");
    if (
      (c.processor.action &&
        (c.actionResolve || (props.action !== undefined && props.action !== ""))) ||
      (c.processor.data && (c.dataResolve || Object.hasOwn(props, "data")))
    )
      throw Error("upload: Processor request config conflicts with static or expression config");
  }
  if (
    c.requestProcessor &&
    (!c.requestProcessor.version ||
      c.requestProcessor.binding.kind !== "query" ||
      !c.requestProcessor.request)
  )
    throw Error("upload: invalid request Processor declaration");
  if (c.disabledWhen) context.models.condition(c.disabledWhen);
  if (
    c.semantics.length !== 2 ||
    !c.semantics.some((s) => s.key === "static") ||
    !c.semantics.some((s) => s.key === "disabled")
  )
    throw Error("upload: missing prepared semantic states");
  return { c, props, frame: frame as Context, input, trigger, prefix: componentPrefix(root) };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};

export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, props, frame, input, trigger, prefix } = read(root, context);
    const semanticParts = [
      ...new Set([
        ...c.initialStyles.map((style) => style.part),
        "root",
        "list",
        "item",
        "trigger",
      ]),
    ];
    const semanticStates = c.semantics.map((state) => {
      const declared = new Map(
        c.initialStyles.map((style) => [
          style.part,
          {
            ...style,
            properties: { ...style.properties },
            ...(style.order ? { order: [...style.order] } : {}),
          },
        ]),
      );
      for (const style of state.styles)
        declared.set(style.part, {
          ...style,
          properties: { ...style.properties },
          ...(style.order ? { order: [...style.order] } : {}),
        });
      if (frame.dragger && typeof props.height === "number") {
        const triggerStyle = declared.get("trigger");
        if (!triggerStyle) throw Error("upload: missing trigger style");
        triggerStyle.properties.height = props.height === 0 ? "0" : `${props.height}px`;
        if (triggerStyle.order && !triggerStyle.order.includes("height"))
          triggerStyle.order.push("height");
      }
      return { ...state, styles: [...declared.values()] };
    });
    const initialState = root.dataset.antgoSemanticState;
    if (initialState !== "static" && initialState !== "disabled")
      throw Error("upload: invalid initial style state");
    const semantic = prepareSemanticStyle(
      root.id,
      [{ key: initialState, classNames: {}, styles: c.initialStyles }],
      semanticParts,
      { ownedParts: true, ownerWeight: 8 },
    ).own(root);
    owner.cleanup(semantic.dispose);
    semantic.write(
      prepareSemanticStyle(root.id, semanticStates, semanticParts, {
        ownedParts: true,
        ownerWeight: 8,
      }),
    );
    let inner = fileList(readComputed(c.fileList));
    let disposed = false,
      busy = false,
      ready = false,
      dirty = false,
      dragState = "drop",
      hash = c.hashClass,
      themeStamp = "",
      rendered = "";
    const requests: RequestTable = Object.create(null);
    const xhrs = new Map<string, XMLHttpRequest>();
    const scope = () => context.themes.graph.require(root.dataset.antgoTheme ?? "");
    const current = (): FileMetadata[] => {
      if (!c.binding) return c.controlled ? fileList(readComputed(c.fileList)) : inner;
      const value = logicalValue(c.valueCodec, context.models.source(c.binding).value);
      // The original Upload normalizes an absent/null merged list with `|| []`.
      return value === undefined || value === null ? [] : fileList(value);
    };
    const disabled = () => {
      const base =
        props.disabled === undefined || props.disabled === null
          ? frame.disabled === true
          : props.disabled === true;
      return (
        base ||
        (c.disabledWhen !== undefined && context.models.condition(c.disabledWhen)) ||
        root.hasAttribute("data-antgo-form-pending")
      );
    };
    const processing = createUploadProcessing({
      root,
      publicID: props.id as string,
      config: c,
      context,
      signal: owner.signal,
    });
    const customRequest = createCustomRequest({
      owner: root.id,
      signal: owner.signal,
      processing,
      report: context.report,
    });
    function abort(uid: string | undefined) {
      nativeAbort(requests, uid);
    }
    function report(action: () => void) {
      try {
        transaction(action);
      } catch (error) {
        context.report(error);
      }
    }
    function reportUploadFailure(error: unknown) {
      if (
        error instanceof DOMException &&
        error.name === "AbortError" &&
        (disposed || owner.signal.aborted)
      )
        return;
      context.report(error);
    }
    function preview(uid: string, event?: MouseEvent | KeyboardEvent) {
      const file = current().find((file) => file.uid === uid);
      if (!file || !c.onPreview) return;
      event?.preventDefault();
      context.events.emit(root, "upload.preview", c.onPreview, { file: computedValue(file) });
    }
    function download(uid: string) {
      const file = current().find((file) => file.uid === uid);
      if (!file) return;
      if (c.onDownload)
        context.events.emit(root, "upload.download", c.onDownload, { file: computedValue(file) });
      else if (typeof file.url === "string" && file.url)
        window.open(file.url, "_blank", "noopener");
    }
    function remove(uid: string) {
      const file = current().find((file) => file.uid === uid);
      if (!file) return;
      let resolved: unknown;
      if (c.processor?.remove) resolved = processing.remove(file);
      else if (c.remove) resolved = evaluateExpression(c.remove, { value: file });
      void Promise.resolve(resolved)
        .then((result) => {
          if (!disposed && root.isConnected)
            transaction(() => apply(nativeRemove(current(), file, result, maximum())));
        })
        .catch(reportUploadFailure);
    }
    const contents = createUploadContents({
      root,
      publicID: props.id as string,
      config: c,
      context,
      signal: owner.signal,
      files: current,
      disabled,
      listType: () => nativePrepare(props, frame).listType,
      commit: transaction,
      repaint: paint,
      progress: () => progress,
    });
    const progress = createUploadProgress({
      root,
      config: c,
      context,
      contents: () => contents,
      repaint: paint,
    });
    const presentation = createPresentation({
      root,
      publicID: props.id as string,
      prefix,
      rootPrefix: c.rootPrefix,
      context,
      signal: owner.signal,
      motion: () => scope().result.token.motion !== false,
      commit: report,
      remove,
      preview,
      download,
      contents,
      progress,
      action(uid, role, event, button, customIcon) {
        const file = current().find((file) => file.uid === uid);
        if (!file) return;
        const description = contents.description(uid, `${role}Icon`);
        let icon = customIcon;
        if (description?.onClick && isRecord(icon) && isRecord(icon.props)) {
          const binding = description.onClick;
          icon = {
            ...icon,
            props: {
              ...icon.props,
              onClick: () => {
                context.events.emit(root, "upload.iconClick", binding, {
                  file: computedValue(file),
                  event: domSnapshot(button, event),
                });
              },
            },
          };
        }
        nativeActionClick(icon, event, () => {
          if (role === "remove") remove(uid);
          else download(uid);
        });
      },
    });
    owner.cleanup(presentation.destroy);
    const thumbnails = createThumbnails({
      root,
      signal: owner.signal,
      ...(c.previewFile ? { previewFile: c.previewFile } : {}),
      report: context.report,
      files: current,
      commit: report,
      write(files) {
        if (c.binding) context.models.write(c.binding, storedValue(c.valueCodec, files));
        else if (c.controlled) c.fileList = computedValue(files);
        else inner = files;
      },
    });
    owner.cleanup(thumbnails.dispose);
    const maximum = () => (typeof props.maxCount === "number" ? props.maxCount : undefined);
    function prepare() {
      const state = c.semantics.find((state) => state.key === (disabled() ? "disabled" : "static"));
      if (!state) throw Error("upload: semantic state is unavailable");
      return nativePrepare(
        {
          ...props,
          disabled: disabled(),
          classNames: state.classNames,
          ...(c.showRemoveIconResolve ? { showRemoveIconResolve: c.showRemoveIconResolve } : {}),
          ...(c.showPreviewIconResolve ? { showPreviewIconResolve: c.showPreviewIconResolve } : {}),
          ...(c.showDownloadIconResolve
            ? { showDownloadIconResolve: c.showDownloadIconResolve }
            : {}),
        },
        {
          ...frame,
          fileList: current(),
          hashClass: hash,
          dragState,
          showProgress: presentation.gates(),
          contents: contents.values(),
        },
      );
    }
    const signature = () =>
      JSON.stringify({
        list: computedValue(current()),
        disabled: disabled(),
        dragState,
        hash,
        themeStamp,
        contents: contents.signature(),
        gates: presentation.gates(),
      });
    function paint() {
      if (disposed) return;
      // afterCommit may run after mount has already marked the component ready.
      const initialFiles = ready ? undefined : inner;
      const painting = signature();
      const plan = prepare();
      root.className = plan.root.className ?? "";
      root.dataset.antgoSemanticState = disabled() ? "disabled" : "static";
      trigger.className = plan.trigger.className ?? "";
      trigger.dataset.antgoSemanticOwner = root.id;
      trigger.dataset.antgoSemanticState = root.dataset.antgoSemanticState;
      trigger.dataset.antgoSemanticPart = "trigger";
      const fileTrigger = input.parentElement;
      if (!fileTrigger) throw Error("upload: detached native input");
      fileTrigger.className = String(plan.rc.className ?? "");
      input.disabled = plan.disabled;
      for (const name of [
        "id",
        "name",
        "accept",
        "role",
        "tabIndex",
        "directory",
        "webkitdirectory",
      ])
        if (plan.inputProps[name] === undefined || plan.inputProps[name] === null)
          input.removeAttribute(name);
        else input.setAttribute(name, String(plan.inputProps[name]));
      input.multiple = plan.inputProps.multiple === true;
      const capture = plan.inputProps.capture;
      if (capture === true) input.setAttribute("capture", "");
      else if (capture === false || capture === undefined || capture === null)
        input.removeAttribute("capture");
      else input.setAttribute("capture", String(capture));
      for (const name of ["role", "tabIndex"])
        if (plan.rc[name] === undefined || plan.rc[name] === null)
          fileTrigger.removeAttribute(name);
        else fileTrigger.setAttribute(name, String(plan.rc[name]));
      presentation.paint(plan);
      rendered = painting;
      context.events.afterCommit(() => {
        const live = new Set(current().map((file) => file.uid));
        for (const uid of xhrs.keys()) if (!live.has(uid)) xhrs.delete(uid);
        thumbnails.sync(plan.listType, plan.list.enabled === true);
        contents.sync(plan, themeStamp, initialFiles === inner);
      });
    }
    function snapshot(): JSONValue {
      return {
        version: 1,
        inner: computedValue(inner),
        dragState,
        rows: presentation.snapshot(),
        contents: contents.snapshot(),
      };
    }
    function restore(raw: JSONValue) {
      if (
        !isRecord(raw) ||
        raw.version !== 1 ||
        typeof raw.dragState !== "string" ||
        !Array.isArray(raw.rows)
      )
        throw Error("upload: invalid snapshot");
      if (raw.contents === undefined) throw Error("upload: missing content snapshot");
      inner = fileList(readComputed(raw.inner));
      dragState = raw.dragState;
      presentation.restore(raw.rows);
      contents.restore(raw.contents);
      paint();
    }
    function transaction(action: () => void) {
      if (disposed) return;
      if (busy) {
        action();
        dirty = true;
        return;
      }
      const saved = snapshot(),
        declaredList = c.fileList,
        restoreThumbnails = thumbnails.checkpoint(),
        restoreContents = contents.checkpoint(),
        models = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      try {
        action();
        paint();
        models.commit();
      } catch (error) {
        const errors = [error];
        c.fileList = declaredList;
        for (const undo of [
          restoreThumbnails,
          () => models.rollback(),
          () => restore(saved),
          restoreContents,
          () => publication.rollback(),
        ])
          try {
            undo();
          } catch (failure) {
            errors.push(failure);
          }
        throw errors.length === 1
          ? error
          : new AggregateError(errors, "upload: update and rollback failed");
      } finally {
        busy = false;
      }
      publication.commit();
      if (dirty) {
        dirty = false;
        paint();
      }
    }
    function checkpointResources() {
      const declaredList = c.fileList,
        savedXHRs = new Map(xhrs),
        restoreThumbnails = thumbnails.checkpoint(),
        restoreContents = contents.checkpoint();
      return () => {
        c.fileList = declaredList;
        xhrs.clear();
        for (const [uid, xhr] of savedXHRs) xhrs.set(uid, xhr);
        restoreThumbnails();
        restoreContents();
      };
    }
    function apply(result: Result) {
      applyUploadResult(result, {
        root,
        config: c,
        context,
        write: (files) => {
          inner = files;
        },
        abort: (uid) => context.events.afterCommit(() => abort(uid)),
        change(info, proposed, changed) {
          const origin = info.file.originFileObj;
          if (origin instanceof File) context.events.afterCommit(() => thumbnails.adopt([origin]));
          fieldChange(root, "change", changed);
          if (c.onChange) {
            const data: Record<string, JSONValue> = {
              file: computedValue(projectFile(info.file, root.id)),
              fileList: proposed.map((file) => computedValue(file)),
            };
            if (info.event !== undefined) {
              if (!isRecord(info.event) && !(info.event instanceof ProgressEvent))
                throw Error("upload: invalid progress event");
              const percent: unknown = Reflect.get(info.event, "percent");
              data.event = Object.hasOwn(info.event, "percent")
                ? { percent: computedValue(percent) }
                : {};
            }
            context.events.emit(root, "upload.change", c.onChange, data);
          }
          fieldValidate(root);
        },
      });
    }
    function sourceProps(): RawConfig {
      const native = prepare().rc;
      if (c.acceptFilter) {
        if (!isRecord(native.accept)) throw Error("upload: Accept filter requires object config");
        const expression = c.acceptFilter;
        native.accept = {
          ...native.accept,
          filter: (file: File) =>
            evaluateExpression(expression, { value: projectSelectedFile(file, root.id) }),
        };
      }
      if (c.processor?.action) {
        native.action = (file: File) => processing.action(projectFile(file, root.id));
      } else if (c.actionResolve) {
        const expression = c.actionResolve;
        native.action = (file: File) => {
          const action = evaluateExpression(expression, { value: projectFile(file, root.id) });
          if (typeof action !== "string")
            throw Error("upload: ActionResolve must resolve to a string");
          return action;
        };
      }
      if (c.processor?.data) {
        native.data = (file: File) => processing.data(projectFile(file, root.id));
      } else if (c.dataResolve) {
        const expression = c.dataResolve;
        native.data = (file: File) => {
          const data = evaluateExpression(expression, { value: projectFile(file, root.id) });
          if (!isRecord(data)) throw Error("upload: DataResolve must resolve to an object");
          return data;
        };
      }
      return native;
    }
    async function upload(files: File[], fromPaste = false) {
      if (disposed || (!fromPaste && disabled()) || !files.length) return;
      const originals = files as unknown as FileLike[];
      const native = sourceProps();
      const processed = await nativeProcessFiles(
        {
          ...native,
          beforeUpload(file: FileLike, list: FileLike[]) {
            if (!c.processor?.before && !c.processor?.transform && !c.beforeUpload)
              return nativeBeforeUpload(file, list);
            return nativeBeforeUpload(file, list, async () => {
              const metadata = projectFile(file, root.id);
              const batch = list.map((entry) =>
                projectSelectedFile(entry as unknown as File, root.id),
              );
              let decision: unknown = "upload";
              if (c.processor?.before) decision = await processing.before(metadata, batch);
              else if (c.beforeUpload)
                decision = evaluateExpression(c.beforeUpload, {
                  value: { file: metadata, fileList: batch },
                });
              if (
                typeof decision !== "string" ||
                !["upload", "keep", "ignore"].includes(decision)
              ) {
                const error = Error("upload: BeforeUpload must resolve to upload, keep or ignore");
                context.report(error);
                throw error;
              }
              if (decision === "keep") return false;
              if (decision === "ignore") return LIST_IGNORE;
              if (c.processor?.transform) {
                const batch = list.map((entry) =>
                  projectSelectedFile(entry as unknown as File, root.id),
                );
                const source = await processing.transform(metadata, batch);
                if (source)
                  return transformFile(
                    source,
                    file as unknown as File,
                    metadata,
                    batch,
                    owner.signal,
                  );
              }
              return file;
            });
          },
        },
        originals,
      );
      if (disposed) return;
      transaction(() => {
        apply(
          nativeBatch(
            current(),
            processed.map((file) => ({ file: file.origin, parsedFile: file.parsedFile })),
            maximum(),
          ),
        );
        context.events.afterCommit(() => thumbnails.adopt(files));
        for (const file of processed) {
          if (!file.parsedFile) continue;
          context.events.afterCommit(() => {
            if (disposed || !root.isConnected) return;
            const uid = file.origin.uid;
            if (typeof uid !== "string") throw Error("upload: request has no file identity");
            const parsed = file.parsedFile;
            if (
              !(parsed instanceof File) ||
              typeof file.action !== "string" ||
              typeof native.name !== "string" ||
              typeof native.method !== "string"
            )
              throw Error("upload: invalid native request declaration");
            if (file.data != null && !isRecord(file.data))
              throw Error("upload: request Data must be an object");
            nativePost(
              {
                method: native.method,
                name: native.name,
                ...(native.headers == null
                  ? {}
                  : { headers: native.headers as Record<string, string | null> }),
                ...(Object.hasOwn(native, "withCredentials")
                  ? { withCredentials: native.withCredentials }
                  : {}),
                ...(c.requestProcessor ? { customRequest } : {}),
                onProgress: (event: { percent?: number }) =>
                  report(() =>
                    apply(nativeProgress(current(), event, file.parsedFile as FileLike, maximum())),
                  ),
                onSuccess: (response: unknown, _file: FileLike, xhr?: XMLHttpRequest) => {
                  report(() => {
                    if (xhr instanceof XMLHttpRequest)
                      context.events.afterCommit(() => {
                        if (!disposed && current().some((item) => item.uid === uid))
                          xhrs.set(uid, xhr);
                      });
                    apply(
                      nativeSuccess(
                        current(),
                        response,
                        file.parsedFile as FileLike,
                        xhr,
                        maximum(),
                      ),
                    );
                  });
                },
                onError: (error: unknown, response: unknown) => {
                  report(() =>
                    apply(
                      nativeError(
                        current(),
                        error,
                        response,
                        file.parsedFile as FileLike,
                        maximum(),
                      ),
                    ),
                  );
                },
              },
              file,
              requests,
              !disposed,
            );
          });
        }
      });
    }
    function launch(files: File[]) {
      void upload(files).catch(reportUploadFailure);
    }
    const fileTrigger = input.parentElement;
    if (!fileTrigger) throw Error("upload: missing native trigger");
    const choose = (event: Event) => {
      if (disabled() || props.openFileDialogOnClick === false || event.target === input) return;
      if (event.target instanceof HTMLElement && event.target.tagName === "BUTTON") {
        fileTrigger.focus();
        event.target.blur();
      }
      input.click();
    };
    input.addEventListener("click", (event) => event.stopPropagation(), { signal: owner.signal });
    fileTrigger.addEventListener("click", choose, { signal: owner.signal });
    fileTrigger.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Enter") choose(event);
      },
      { signal: owner.signal },
    );
    input.addEventListener(
      "change",
      () => {
        if (disabled()) return;
        const selected = nativeSelectFiles(sourceProps(), [
          ...(input.files ?? []),
        ] as unknown as FileLike[]);
        launch(selected.files as unknown as File[]);
        // Reset the native control so picking the same path again emits change.
        if (selected.reset) input.value = "";
      },
      { signal: owner.signal },
    );
    for (const type of ["dragover", "dragleave", "drop"])
      fileTrigger.addEventListener(
        type,
        (event) => {
          if (disabled() || !(event instanceof DragEvent)) return;
          event.preventDefault();
          report(() => {
            dragState = event.type;
          });
          if (event.type !== "drop" || !event.dataTransfer) return;
          if (c.onDrop)
            context.events.emit(root, "upload.drop", c.onDrop, {
              event: domSnapshot(fileTrigger, event),
            });
          void nativeTransferFiles(sourceProps(), event.dataTransfer as unknown as RawConfig)
            .then((files) => upload(files as unknown as File[]))
            .catch(reportUploadFailure);
        },
        { signal: owner.signal },
      );
    if (props.pastable === true)
      document.addEventListener(
        "paste",
        (event) => {
          void nativePaste(sourceProps(), {
            type: event.type,
            clipboardData: event.clipboardData as unknown as RawConfig | null,
            preventDefault: () => event.preventDefault(),
          })
            .then((files) => upload(files as unknown as File[], true))
            .catch(reportUploadFailure);
        },
        { signal: owner.signal },
      );
    mountDOMEvents(root, c.events, context, owner.signal);
    owner.cleanup(
      registerUpload(root, {
        abort,
        preview,
        download,
        remove,
        contents: {
          ...contents,
          owner: (uid, role) => uploadContentOwner(props.id as string, uid, role),
        },
        processing,
        refs: createUploadRef({
          root,
          publicID: props.id as string,
          config: c,
          context,
          files: current,
          maximum,
          file: (uid) => thumbnails.resolve(uid),
          xhr(uid) {
            const xhr = xhrs.get(uid);
            if (!xhr) throw Error("upload: XHRRef has no completed XMLHttpRequest capability");
            return xhr;
          },
          valid: () => !disposed && !owner.signal.aborted,
          commit: (result) => transaction(() => apply(result)),
          checkpoint() {
            const saved = snapshot(),
              restoreResources = checkpointResources();
            return () => {
              restoreResources();
              restore(saved);
            };
          },
        }),
      }),
    );
    owner.cleanup(() => {
      disposed = true;
      xhrs.clear();
      abort(undefined);
    });
    const refresh = () => {
      if (!ready || disposed || signature() === rendered) return;
      if (busy) {
        dirty = true;
        return;
      }
      report(() => {});
    };
    owner.cleanup(context.models.subscribe(refresh, [c.binding, c.disabledWhen]));
    const theme = () => {
      const active = scope();
      hash = styleHashClass(
        active.namespace.prefix,
        active.result.effective.hashed ?? true,
        context.themes.development,
      );
      themeStamp = JSON.stringify({
        effective: active.result.effective,
        namespace: active.namespace,
      });
      if (!active.result.effective.zeroRuntime) {
        activateStructuralStyle(
          "upload",
          links.component + styles.component,
          prefix,
          hash,
          active.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
        );
      }
      refresh();
    };
    context.themes.observe(root, theme, { signal: owner.signal, tokens: ["motion"] });
    theme();
    paint();
    ready = true;
    return {
      update: refresh,
      snapshot,
      restore,
      restoreOwned(saved) {
        contents.restoreOwned(saved);
        const list = [...root.querySelectorAll<HTMLElement>("[data-antgo-upload-list]")].find(
          (node) => node.closest('[data-antgo-component="upload"]') === root,
        );
        if (list) context.restoreTree(list, saved);
      },
      native: { snapshot, restore, checkpoint: checkpointResources },
      prepareRemoval(change) {
        const candidates = change.added.flatMap((tree) => [
          ...(tree instanceof HTMLElement ? [tree] : []),
          ...tree.querySelectorAll<HTMLElement>('[data-antgo-component="upload"]'),
        ]);
        const next = candidates.find(
          (candidate) =>
            candidate.id === root.id &&
            candidate.dataset.antgoComponent === "upload" &&
            !!root.dataset.antgoStateKey &&
            candidate.dataset.antgoStateKey === root.dataset.antgoStateKey &&
            !change.reset?.some((tree) => tree === candidate || logicalContains(tree, candidate)),
        );
        let previous = false;
        return {
          commit() {
            previous = contents.setTransferring(!!next);
          },
          rollback() {
            contents.setTransferring(previous);
          },
        };
      },
    };
  });
