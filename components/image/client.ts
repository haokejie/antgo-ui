import { checkpointEscapes } from "../../internal/browser/floating/escape";
import {
  type ImageConfig,
  type ImageItem,
  type JSONValue,
  parseImageConfig,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  domSnapshot,
  mountElementDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { imageURL } from "../../internal/browser/shared/image-url";
import { equalJSON } from "../../internal/browser/shared/json";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import { ownMutableStyle } from "../../internal/browser/shared/semantic-styles";
import { logicalValue, storedValue } from "../../internal/browser/shared/sparse";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/imagestyles/rules.json";
import sharedLinks from "../../internal/schema/sharedlinkstyles/rules.json";
import { registerGroup, registerImage } from "./group";
import { prepareSSR, selected } from "./logic";
import { createPreview, scaleStep } from "./preview";

function read(root: HTMLElement, context: ComponentContext) {
  const c = parseImageConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root);
  let bank: HTMLTemplateElement, actual: HTMLElement;
  if (c.kind === "image") {
    const node = root.nextElementSibling;
    if (
      !(root instanceof HTMLDivElement) ||
      !(node instanceof HTMLTemplateElement) ||
      node.dataset.antgoImageBank !== root.id
    )
      throw Error("image: invalid source bank");
    bank = node;
    actual = root;
  } else {
    if (!(root instanceof HTMLTemplateElement) || root.dataset.antgoImageSource !== root.id)
      throw Error("image: invalid source");
    bank = root;
    if (c.kind === "progress") {
      const node = root.previousElementSibling;
      if (
        !(node instanceof HTMLDivElement) ||
        node.dataset.antgoImageProgress !== root.id ||
        node.id
      )
        throw Error("image: invalid progress owner");
      actual = node;
    } else actual = root;
  }
  for (const [binding, codec] of [
    [c.binding, c.valueCodec],
    [c.currentBinding, c.currentCodec],
  ] as const)
    if (binding && (!codec || !equalJSON(codec, context.models.source(binding).codec)))
      throw Error("image: inconsistent model codec");
  for (const value of [c.src, c.fallback, c.previewSrc])
    if (value !== undefined) imageURL(value, true);
  for (const item of c.items) imageURL(item.src, true);
  scaleStep(c, context);
  validatePreparedContent(bank.content);
  validateDOMEvents(c.events);
  prepareSSR({ id: root.id, config: c });
  return { c, prefix, bank, actual };
}
export const validate = (root: HTMLElement, context: ComponentContext) => {
  read(root, context);
};
function json(raw: unknown, depth = 0): JSONValue {
  if (depth > 32) throw Error("image: snapshot nesting limit");
  if (raw === null || typeof raw === "string" || typeof raw === "boolean") return raw;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (Array.isArray(raw)) return raw.map((v) => json(v, depth + 1));
  if (isRecord(raw))
    return Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, json(v, depth + 1)]));
  throw Error("image: invalid snapshot value");
}
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { c, prefix, bank, actual } = read(root, context),
      img =
        c.kind === "image"
          ? root.querySelector<HTMLImageElement>(
              `:scope>img[data-antgo-image-img="${CSS.escape(root.id)}"]`,
            )
          : null;
    if (c.kind === "image" && !img) throw Error("image: missing actual image");
    let desired = c.open,
      current = c.current,
      keepOpenIndex = false,
      ready = false,
      busy = false,
      disposed = false,
      hash = c.hashClass,
      status = c.customPlaceholder ? "loading" : "normal",
      probeGeneration = 0,
      lastObservedOpen = false;
    let preview: ReturnType<typeof createPreview> | undefined,
      group: ReturnType<typeof registerGroup> | undefined,
      child: ReturnType<typeof registerImage> | undefined;
    const readModel = (binding: NonNullable<ImageConfig["binding"]>) => {
      const source = context.models.source(binding);
      return logicalValue(source.codec, source.value);
    };
    const open = () => {
      if (c.binding) {
        const value = readModel(c.binding);
        if (typeof value !== "boolean" && value !== null && value !== undefined)
          throw Error("image: open binding requires boolean");
        return Boolean(value);
      }
      return c.openControlled ? c.open : desired;
    };
    const index = () => {
      if (c.currentBinding) {
        const value = readModel(c.currentBinding);
        if (typeof value !== "number" || !Number.isFinite(value))
          throw Error("image: current binding requires finite number");
        return value;
      }
      return c.currentControlled ? c.current : current;
    };
    const items = (): ImageItem[] => {
      if (c.kind === "group")
        return c.itemsDeclared ? c.items : (group?.images().map((item) => item.item()) ?? []);
      return [{ src: c.previewSrc ?? c.src, attrs: c.imageAttrs }];
    };
    const emit = (name: string, binding: ImageConfig["onOpenChange"], data: JSONValue) => {
      if (binding) context.events.emit(root, `image.${name}`, binding, data);
    };
    const setCurrent = (next: number) => {
      if (c.currentBinding) {
        const source = context.models.source(c.currentBinding);
        context.models.write(c.currentBinding, storedValue(source.codec, next));
      } else if (!c.currentControlled) current = next;
    };
    function setOpen(next: boolean, callbackCurrent = index()) {
      const old = open();
      if (c.binding) {
        const source = context.models.source(c.binding);
        context.models.write(c.binding, storedValue(source.codec, next));
      } else if (!c.openControlled) desired = next;
      if (c.kind !== "group" || next !== old) {
        if (c.onOpenChange)
          emit(
            "openChange",
            c.onOpenChange,
            c.kind === "group" ? { open: next, current: callbackCurrent } : next,
          );
        else if (c.onVisibleChange)
          emit(
            "visibleChange",
            c.onVisibleChange,
            c.kind === "group"
              ? { visible: next, previous: !next, current: callbackCurrent }
              : { visible: next, previous: !next },
          );
      }
    }
    const write =
      c.kind !== "group"
        ? ownMutableStyle(root, "", prepareSSR({ id: root.id, config: c }).css, "component")
        : undefined;
    owner.cleanup(() => write?.dispose());
    function theme() {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      hash = styleHashClass(
        scope.namespace.prefix,
        scope.result.effective.hashed ?? true,
        context.themes.development,
      );
      if (!scope.result.effective.zeroRuntime)
        activateStructuralStyle(
          "image",
          sharedLinks.component + rules.component,
          prefix,
          hash,
          scope.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
        );
      if (c.kind !== "group") context.themes.apply(actual);
    }
    function paint() {
      if (disposed) return;
      theme();
      const visible = open(),
        state = selected(c.semantics, visible);
      if (c.kind !== "group") {
        actual.dataset.antgoSemanticState = state.key;
        actual.className = [
          actual.dataset.antgoImageBaseclass,
          hash,
          root.dataset.antgoCssVar,
          c.kind === "progress" ? "" : state.classNames.root,
          c.kind === "image" && status === "error" ? `${prefix}-error` : "",
        ]
          .filter(Boolean)
          .join(" ");
        if (img) {
          img.className = [img.dataset.antgoImageBaseclass, state.classNames.image]
            .filter(Boolean)
            .join(" ");
          const placeholder = root.querySelector<HTMLElement>(
            ":scope>[data-antgo-image-placeholder]",
          );
          if (placeholder && status !== "loading") {
            context.destroyOwned(placeholder);
            placeholder.remove();
          }
          const cover = root.querySelector<HTMLElement>(":scope>[data-antgo-semantic-part=cover]");
          if (cover)
            cover.className = [
              `${prefix}-cover`,
              state.classNames.cover,
              `${prefix}-cover-${c.coverPlacement}`,
            ]
              .filter(Boolean)
              .join(" ");
          const src = status === "error" && c.fallback ? c.fallback : c.src;
          if (img.getAttribute("src") !== src) {
            if (src) img.src = src;
            else img.removeAttribute("src");
          }
        }
      }
      if (
        c.kind === "group" &&
        visible &&
        !lastObservedOpen &&
        !keepOpenIndex &&
        !c.currentControlled &&
        !c.currentBinding
      )
        current = 0;
      if (c.kind === "group" && !visible) keepOpenIndex = false;
      lastObservedOpen = visible;
      preview?.paint();
    }
    function propose(position: { x: number; y: number }) {
      if (!c.preview) return;
      if (child) {
        child.open(position);
        return;
      }
      preview?.position(position);
      setOpen(true);
    }
    const nativePosition = (event: MouseEvent | KeyboardEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) throw Error("image: invalid preview target");
      const rect = target.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    };
    function snapshot(): JSONValue {
      return json({
        version: 1,
        src: c.src,
        desired,
        current,
        keepOpenIndex,
        status,
        preview: preview?.snapshot() ?? null,
      });
    }
    function load(raw: unknown) {
      if (
        !isRecord(raw) ||
        raw.version !== 1 ||
        typeof raw.src !== "string" ||
        typeof raw.desired !== "boolean" ||
        typeof raw.current !== "number" ||
        !Number.isFinite(raw.current) ||
        typeof raw.keepOpenIndex !== "boolean" ||
        !["normal", "loading", "error"].includes(String(raw.status))
      )
        throw Error("image: invalid snapshot");
      if (!c.openControlled && !c.binding) desired = raw.desired;
      if (!c.currentControlled && !c.currentBinding) current = raw.current;
      keepOpenIndex = raw.keepOpenIndex;
      if (raw.src === c.src) status = String(raw.status);
      if (raw.preview !== null && preview) preview.restore(raw.preview);
      paint();
    }
    function transact(action: () => void) {
      if (disposed || owner.signal.aborted) return;
      if (busy) {
        action();
        return;
      }
      const saved = snapshot(),
        models = context.models.snapshot(),
        focus = captureFocus(),
        native = context.checkpointNative(),
        escapes = checkpointEscapes(root),
        undoActual = checkpointDOM(actual),
        owned = context.captureTree(actual),
        regions = context.checkpointRegions(actual),
        undoBank = checkpointDOM(bank.content),
        undoPreview = preview?.checkpoint(),
        sheetCSS = write?.read(),
        order = context.themes.styleOrder(),
        batch = context.models.batch(),
        publication = context.events.publication();
      owned.delete(root.id);
      busy = true;
      try {
        action();
        paint();
        batch.commit();
      } catch (error) {
        const errors = [error],
          attempt = (run: () => void) => {
            try {
              run();
            } catch (cause) {
              errors.push(cause);
            }
          };
        attempt(() => context.models.restore(models));
        attempt(undoActual);
        attempt(regions);
        attempt(() => context.restoreTree(actual, owned));
        attempt(undoBank);
        if (undoPreview) attempt(undoPreview);
        attempt(() => load(saved));
        if (write && sheetCSS !== undefined) attempt(() => write.write(sheetCSS));
        attempt(() => batch.rollback());
        attempt(() => context.models.refresh());
        attempt(() => publication.rollback());
        attempt(() => context.themes.restoreStyleOrder(order));
        attempt(escapes);
        attempt(() => restoreFocus(focus));
        attempt(native);
        if (errors.length > 1) throw new AggregateError(errors, "image: rollback failed");
        throw error;
      } finally {
        busy = false;
      }
      publication.commit();
    }
    function run(action: () => void) {
      try {
        transact(action);
      } catch (error) {
        context.report(error);
      }
    }
    if (c.kind === "group") {
      if (!(root instanceof HTMLTemplateElement)) throw Error("image: invalid group controller");
      group = registerGroup(
        root,
        () => {
          if (ready) transact(paint);
        },
        (image, position) =>
          transact(() => {
            const old = index();
            const all = group?.images() ?? [];
            const next = c.itemsDeclared
              ? c.items.findIndex(
                  (item) => item.src === all.find((item) => item.root === image)?.item().src,
                )
              : all.findIndex((item) => item.root === image);
            setCurrent(Math.max(next, 0));
            keepOpenIndex = true;
            preview?.position(position);
            setOpen(true, old);
          }),
      );
      owner.cleanup(group.dispose);
    }
    if (c.kind === "image" && c.groupId !== undefined) {
      const parent = document.getElementById(c.groupId);
      if (!(parent instanceof HTMLTemplateElement) || parent.dataset.antgoImageSource !== c.groupId)
        throw Error("image: missing PreviewGroup source");
      child = registerImage(parent, {
        root,
        item: () => ({ src: c.previewSrc ?? c.src, attrs: c.imageAttrs }),
        canPreview: () => c.preview,
      });
      owner.cleanup(child.dispose);
    }
    if (c.kind !== "progress" && !child) {
      preview = createPreview({
        root,
        bank,
        config: c,
        context,
        signal: owner.signal,
        open,
        items,
        current: index,
        close: () => setOpen(false),
        navigate: (next, previous) => {
          setCurrent(next);
          emit("change", c.onChange, { current: next, previous });
        },
        commit: (action) => {
          if (busy) action();
          else run(action);
        },
        hash: () => hash,
      });
      owner.cleanup(preview.dispose);
    }
    if (c.kind === "image") {
      let imagePending = !!c.src && !!img && !img.complete;
      root.addEventListener(
        "click",
        (event) =>
          run(() => {
            if (c.preview) propose(nativePosition(event));
            emit("click", c.onClick, domSnapshot(root, event));
          }),
        { signal: owner.signal },
      );
      root.addEventListener(
        "keydown",
        (event) =>
          run(() => {
            emit("keyDown", c.onKeyDown, domSnapshot(root, event));
            if (c.preview && (event.key === "Enter" || event.key === " ")) {
              event.preventDefault();
              propose(nativePosition(event));
            }
          }),
        { signal: owner.signal },
      );
      img?.addEventListener(
        "error",
        (event) =>
          run(() => {
            imagePending = false;
            status = "error";
            emit("error", c.onError, domSnapshot(img, event));
          }),
        { signal: owner.signal },
      );
      img?.addEventListener(
        "load",
        (event) =>
          run(() => {
            imagePending = false;
            if (!(status === "error" && c.fallback)) status = "normal";
            emit("load", c.onLoad, domSnapshot(root, event));
          }),
        { signal: owner.signal },
      );
      mountElementDOMEvents(root, root, c.events, context, owner.signal);
      const generation = ++probeGeneration,
        probe = new Image();
      probe.onload = () => {};
      probe.onerror = () => {
        // 先让仍在加载的实际图片结算；提前切换 fallback 会取消其原生 error 任务。
        if (!disposed && generation === probeGeneration && !imagePending)
          run(() => {
            status = "error";
          });
      };
      if (!c.src) status = "error";
      else probe.src = c.src;
      if (img?.complete && (img.naturalWidth || img.naturalHeight) && status === "loading")
        status = "normal";
    }
    owner.cleanup(() => {
      disposed = true;
      probeGeneration++;
    });
    owner.cleanup(
      context.models.subscribe(() => {
        if (ready && !busy) transact(paint);
      }, [c.binding, c.currentBinding, c.scaleStepBinding]),
    );
    return {
      update: () => {
        if (ready) transact(paint);
      },
      beforeMount: () => {
        theme();
      },
      afterMount: () => {
        if (ready) return;
        ready = true;
        transact(paint);
      },
      snapshot,
      restore: (value) => transact(() => load(value)),
    };
  });
