import {
  type JSONValue,
  parseWatermarkConfig,
  type ValueBinding,
  type WatermarkBindings,
} from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { imageURL } from "../../internal/browser/shared/image-url";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownMutableStyle,
  prepareSemanticStyle,
  quote,
  semanticStyleID,
} from "../../internal/browser/shared/semantic-styles";
import { decodeColor } from "../../internal/colorengine/snapshot.mjs";
import { clips } from "./clips";
import { provide } from "./context";
import { loadImage, nativePaint, patternSources, validatePaint } from "./paint";
import {
  type ContentLine,
  cacheKey,
  canvasFont,
  type Font,
  type FontInput,
  type Paint,
} from "./types";

type Info = [url: string, width: number, height: number];
type Mark = { zIndex: number; gapX: number; gapY: number; offsetLeft: number; offsetTop: number };
type Cache = { key: string; info: Info };
type Saved = {
  info: Info | null;
  mark: Mark | null;
  cache: Cache | null;
  deps: string | null;
  locked: boolean;
};

function fontInput(raw: unknown): FontInput {
  if (!isRecord(raw)) throw Error("watermark: invalid font");
  for (const name of ["fontSize", "fontWeight"])
    if (
      raw[name] !== undefined &&
      !(
        typeof raw[name] === "string" ||
        (typeof raw[name] === "number" &&
          Number.isFinite(raw[name]) &&
          Math.abs(raw[name]) <= Number.MAX_SAFE_INTEGER)
      )
    )
      throw Error("watermark: font scalar requires a string or finite safe number");
  if (
    typeof raw.fontWeight === "string" &&
    !["normal", "lighter", "bold", "bolder"].includes(raw.fontWeight)
  )
    throw Error("watermark: invalid font weight");
  if (raw.fontFamily !== undefined && typeof raw.fontFamily !== "string")
    throw Error("watermark: invalid font family");
  if (
    raw.fontStyle !== undefined &&
    !["none", "normal", "italic", "oblique"].includes(String(raw.fontStyle))
  )
    throw Error("watermark: invalid font style");
  if (
    raw.textAlign !== undefined &&
    !["left", "right", "center", "start", "end"].includes(String(raw.textAlign))
  )
    throw Error("watermark: invalid text alignment");
  if (raw.color !== undefined) {
    if (!isRecord(raw.color)) throw Error("watermark: invalid color");
    validatePaint(raw.color as Paint);
    const paint = raw.color as Paint;
    if (paint.sourceURL) imageURL(paint.sourceURL, true);
  }
  return raw as FontInput;
}
function boundValues(bindings: WatermarkBindings, context: ComponentContext) {
  const number = (binding: ValueBinding | undefined, optional = false) => {
    if (!binding) return;
    const { value, codec } = context.models.source(binding);
    if (codec.kind !== "number" || (!optional && codec.nullable))
      throw Error("watermark: invalid number binding");
    if (optional && value == null) return;
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      Math.abs(value) > Number.MAX_SAFE_INTEGER
    )
      throw Error("watermark: expected a finite safe number");
    return value;
  };
  let content: string | undefined;
  if (bindings.content) {
    const { value, codec } = context.models.source(bindings.content);
    if (codec.kind !== "string" || codec.nullable || typeof value !== "string")
      throw Error("watermark: invalid content binding");
    content = value;
  }
  let color: string | undefined;
  if (bindings.color) {
    const { value, codec } = context.models.source(bindings.color);
    if (codec.kind !== "value") throw Error("watermark: invalid color binding");
    const snapshot = decodeColor(value);
    if (!snapshot) throw Error("watermark: missing bound color");
    const { r, g, b, a } = snapshot.meta;
    color = a === 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
  }
  return {
    content,
    color,
    rotate: number(bindings.rotate),
    zIndex: number(bindings.zIndex),
    fontSize: number(bindings.fontSize),
    gapX: number(bindings.gapX, true),
    gapY: number(bindings.gapY, true),
    offsetLeft: number(bindings.offsetLeft, true),
    offsetTop: number(bindings.offsetTop, true),
  };
}

function read(root: HTMLElement, context: ComponentContext) {
  const config = parseWatermarkConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (
    !(root instanceof HTMLDivElement) ||
    root.dataset.antgoSemanticOwner !== root.id ||
    root.dataset.antgoSemanticState !== "static" ||
    root.dataset.antgoReset !== "false" ||
    config.semantics.length !== 1 ||
    config.semantics[0]?.key !== "static" ||
    Object.keys(config.semantics[0].classNames).length ||
    config.semantics[0].styles.length !== 1 ||
    config.semantics[0].styles[0]?.part !== "root"
  )
    throw Error("watermark: invalid root");
  if (config.bindings) boundValues(config.bindings, context);
  const font = fontInput(config.font);
  const lines = config.content.map((line) => ({ text: line.text, font: fontInput(line.font) }));
  for (const pair of [config.gap, config.offset])
    if (
      pair !== undefined &&
      (pair.length > 2 ||
        pair.some((n) => !Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER))
    )
      throw Error("watermark: invalid gap/offset");
  for (const n of [config.width, config.height, config.rotate, config.zIndex])
    if (n !== undefined && (!Number.isFinite(n) || Math.abs(n) > Number.MAX_SAFE_INTEGER))
      throw Error("watermark: invalid dimension");
  if (config.image) imageURL(config.image, true);
  validateDOMEvents(config.events);
  return { config, font, lines, styles: prepareSemanticStyle(root.id, config.semantics, ["root"]) };
}

function pack(info: Info | null): JSONValue {
  return info === null
    ? null
    : { url: info[0], width: computedValue(info[1]), height: computedValue(info[2]) };
}
function unpack(raw: unknown): Info | null {
  if (raw === null) return null;
  if (
    !isRecord(raw) ||
    Object.keys(raw).sort().join() !== "height,url,width" ||
    typeof raw.url !== "string" ||
    !(raw.url === "data:," || /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(raw.url))
  )
    throw Error("watermark: invalid saved canvas");
  const width = readComputed(raw.width),
    height = readComputed(raw.height);
  if (typeof width !== "number" || typeof height !== "number")
    throw Error("watermark: invalid saved canvas size");
  return [raw.url, width, height];
}
function saved(value: JSONValue): Saved {
  if (
    !isRecord(value) ||
    Object.keys(value).sort().join() !== "cache,deps,info,locked,mark" ||
    typeof value.locked !== "boolean" ||
    !(value.deps === null || typeof value.deps === "string")
  )
    throw Error("watermark: invalid snapshot");
  const info = unpack(value.info);
  let mark: Mark | null = null,
    cache: Cache | null = null;
  if (value.mark !== null) {
    if (
      !isRecord(value.mark) ||
      Object.keys(value.mark).sort().join() !== "gapX,gapY,offsetLeft,offsetTop,zIndex" ||
      Object.values(value.mark).some((n) => typeof n !== "number" || !Number.isFinite(n))
    )
      throw Error("watermark: invalid saved placement");
    mark = value.mark as Mark;
  }
  if (value.cache !== null) {
    if (
      !isRecord(value.cache) ||
      Object.keys(value.cache).sort().join() !== "info,key" ||
      typeof value.cache.key !== "string"
    )
      throw Error("watermark: invalid saved cache");
    const result = unpack(value.cache.info);
    if (!result) throw Error("watermark: missing saved cache bitmap");
    cache = { key: value.cache.key, info: result };
  }
  return { info, mark, cache, deps: value.deps, locked: value.locked };
}

export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const c = read(root, context),
      { config } = c;
    owner.cleanup(c.styles.mount(root));
    const preview = root.querySelector(":scope>svg[data-antgo-watermark-preview]");
    const releasePreview = () => {
      if (!preview) return;
      const sheet = document.getElementById(`${semanticStyleID(root.id)}-preview`);
      if (
        sheet instanceof HTMLStyleElement &&
        sheet.dataset.antgoComponentStyle === `${root.id}:preview`
      )
        sheet.remove();
      preview.remove();
    };
    if (preview) owner.cleanup(releasePreview);
    mountDOMEvents(root, config.events, context, owner.signal);
    const sheet = ownMutableStyle(root, "watermark", "/* watermark overlays */");
    owner.cleanup(sheet.dispose);
    const targets = new Set<HTMLElement>([root]);
    const marks = new Map<HTMLElement, { node: HTMLDivElement; slot: number }>();
    let serial = 0,
      info: Info | null = null,
      mark: Mark | null = null,
      cache: Cache | null = null;
    let deps: string | null = null,
      locked = false,
      frame = 0;
    const desired = () => {
      const token = context.themes.graph.require(root.dataset.antgoTheme ?? "").result.token;
      if (
        typeof token.colorFill !== "string" ||
        typeof token.fontSizeLG !== "number" ||
        typeof token.zIndexPopupBase !== "number"
      )
        throw Error("watermark: missing theme defaults");
      const bound = config.bindings && boundValues(config.bindings, context);
      const font: Font = {
        color: token.colorFill,
        fontSize: token.fontSizeLG,
        fontWeight: 400,
        fontStyle: "normal",
        fontFamily: "sans-serif",
        textAlign: "center",
        ...c.font,
      };
      if (bound?.fontSize !== undefined) font.fontSize = bound.fontSize;
      if (bound?.color !== undefined) font.color = bound.color;
      const lines: ContentLine[] =
        bound?.content !== undefined
          ? [{ text: bound.content, font }]
          : c.lines.map((line) => ({
              text: line.text,
              font: { ...font, ...line.font },
            }));
      const gapX = bound?.gapX ?? config.gap?.[0] ?? 100;
      const gapY = bound?.gapY ?? config.gap?.[1] ?? 100;
      const placement: Mark = {
        zIndex: bound?.zIndex ?? config.zIndex ?? token.zIndexPopupBase - 1,
        gapX,
        gapY,
        offsetLeft: bound?.offsetLeft ?? config.offset?.[0] ?? gapX / 2,
        offsetTop: bound?.offsetTop ?? config.offset?.[1] ?? gapY / 2,
      };
      return {
        lines,
        placement,
        rotate: bound?.rotate ?? config.rotate ?? -22,
        width: config.width,
        height: config.height,
        image: config.image ?? "",
      };
    };
    const css = () => {
      if (!info || !mark) return "/* watermark overlays */";
      let left = mark.offsetLeft - mark.gapX / 2,
        top = mark.offsetTop - mark.gapY / 2;
      const x = Math.max(left, 0),
        y = Math.max(top, 0);
      if (left > 0) left = 0;
      if (top > 0) top = 0;
      const properties = `z-index:${mark.zIndex};position:absolute;left:${x}px;top:${y}px;width:${x ? `calc(100% - ${x}px)` : "100%"};height:${y ? `calc(100% - ${y}px)` : "100%"};pointer-events:none;background-repeat:repeat;background-position:${left}px ${top}px;background-image:url('${info[0]}');background-size:${Math.floor(info[1])}px;visibility:visible!important;`;
      return (
        [...marks.values()]
          .map(
            ({ slot }) =>
              `[data-antgo-watermark-owner="${quote(root.id)}"][data-antgo-watermark-slot="${slot}"]{${properties}}`,
          )
          .join("") || "/* watermark overlays */"
      );
    };
    const observer = new MutationObserver((mutations) => {
      if (owner.signal.aborted) return;
      try {
        for (const mutation of mutations) {
          const known = (node: Node) => [...marks.values()].some((entry) => entry.node === node);
          if (
            [...mutation.removedNodes].some(known) ||
            (mutation.type === "attributes" && known(mutation.target))
          )
            sync();
          else if (mutation.target === root && mutation.attributeName === "style") {
            const style = config.semantics[0]?.styles[0]?.properties;
            for (const name of ["position", "overflow"]) {
              const original = style?.[name];
              if (original && root.style.getPropertyValue(name) !== original)
                root.style.removeProperty(name);
            }
            if (root.style.length === 0) root.removeAttribute("style");
          }
        }
      } catch (error) {
        context.report(error);
      }
    });
    const connect = () => {
      observer.takeRecords();
      observer.disconnect();
      for (const target of targets)
        observer.observe(target, {
          subtree: true,
          childList: true,
          attributeFilter: [
            "style",
            "class",
            "data-antgo-watermark-owner",
            "data-antgo-watermark-slot",
          ],
        });
    };
    const append = () => {
      if (!info || !mark || owner.signal.aborted) return;
      for (const target of targets) {
        const existing = marks.get(target);
        const record = existing ?? { node: document.createElement("div"), slot: serial++ };
        record.node.dataset.antgoReset = "false";
        marks.set(target, record);
        record.node.dataset.antgoWatermarkOwner = root.id;
        record.node.dataset.antgoWatermarkSlot = String(record.slot);
        record.node.removeAttribute("class");
        record.node.removeAttribute("hidden");
        record.node.removeAttribute("style");
        if (record.node.parentElement !== target) {
          if (existing && config.onRemove)
            context.events.emit(root, "watermark.remove", config.onRemove, {});
          if (owner.signal.aborted) return;
          target.append(record.node);
        }
      }
      sheet.write(css());
      if (preview?.isConnected) releasePreview();
      observer.takeRecords();
    };
    const patterns = new Map<Paint, CanvasImageSource>();
    let patternsReady: Promise<void> | undefined;
    const ensurePatterns = (lines: ContentLine[]) => {
      const paints = [
        ...new Set(
          lines
            .map((line) => line.font.color)
            .filter(
              (color): color is Paint =>
                typeof color === "object" && "kind" in color && color.kind === "pattern",
            ),
        ),
      ];
      if (!paints.length) return undefined;
      patternsReady ??= patternSources(paints, owner.signal).then((sources) => {
        for (const [paint, source] of sources) patterns.set(paint, source);
      });
      return patternsReady;
    };
    let image: Promise<HTMLImageElement> | undefined;
    let drawVersion = 0;
    const render = (wanted = desired()) => {
      const version = ++drawVersion;
      const canvas = document.createElement("canvas"),
        ctx = canvas.getContext("2d");
      if (!ctx) return;
      let width = 120,
        height = 64;
      if (!wanted.image && ctx.measureText) {
        if (wanted.lines.length) {
          const sizes = wanted.lines.map((line) => {
            ctx.font = canvasFont(line.font);
            const metrics = ctx.measureText(line.text);
            return [
              metrics.width,
              metrics.fontBoundingBoxAscent + metrics.fontBoundingBoxDescent,
            ] as const;
          });
          width = Math.ceil(Math.max(...sizes.map((size) => size[0])));
          height =
            Math.ceil(sizes.reduce((total, size) => total + size[1], 0)) +
            (wanted.lines.length - 1) * 3;
        } else {
          width = 0;
          height = 0;
        }
      }
      width = wanted.width ?? width;
      height = wanted.height ?? height;
      const ratio = window.devicePixelRatio || 1;
      const draw = (content: ContentLine[] | HTMLImageElement) => {
        if (owner.signal.aborted || version !== drawVersion) return;
        const key = cacheKey(
          content,
          wanted.rotate,
          ratio,
          width,
          height,
          wanted.placement.gapX,
          wanted.placement.gapY,
        );
        if (cache?.key !== key)
          cache = {
            key,
            info: clips(
              content,
              wanted.rotate,
              ratio,
              width,
              height,
              wanted.placement.gapX,
              wanted.placement.gapY,
              (context, color) => nativePaint(context, color, patterns),
            ),
          };
        info = cache.info;
        mark = wanted.placement;
        append();
      };
      const text = () => {
        const pending = ensurePatterns(wanted.lines);
        if (pending)
          pending
            .then(() => draw(wanted.lines))
            .catch((error: unknown) => {
              if (!owner.signal.aborted) context.report(error);
            });
        else draw(wanted.lines);
      };
      if (wanted.image) {
        image ??= loadImage(wanted.image, owner.signal);
        image
          .then(draw, () => {
            if (owner.signal.aborted || version !== drawVersion) return;
            image = undefined;
            text();
          })
          .catch((error: unknown) => {
            if (!owner.signal.aborted) context.report(error);
          });
      } else text();
    };
    let pending = false;
    const lock = () => {
      locked = true;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        locked = false;
        if (!pending || owner.signal.aborted) return;
        pending = false;
        try {
          update();
        } catch (error) {
          context.report(error);
        }
      });
    };
    function sync() {
      if (owner.signal.aborted || locked) return;
      lock();
      render();
    }
    function update() {
      if (owner.signal.aborted) return;
      const next = desired();
      const key = JSON.stringify(next);
      if (key === deps) return;
      // A second model write in one frame must still paint the final value.
      if (locked) {
        pending = true;
        return;
      }
      deps = key;
      lock();
      render(next);
    }
    if (config.bindings) {
      owner.cleanup(context.models.subscribe(() => update(), Object.values(config.bindings)));
    }
    connect();
    if (config.inherit)
      owner.cleanup(
        provide(root, {
          add(panel) {
            if (owner.signal.aborted || targets.has(panel)) return;
            targets.add(panel);
            connect();
            append();
          },
          remove(panel) {
            if (owner.signal.aborted || !targets.has(panel)) return;
            const entry = marks.get(panel);
            if (entry) panel.removeChild(entry.node);
            marks.delete(panel);
            targets.delete(panel);
            connect();
            sheet.write(css());
          },
        }),
      );
    owner.cleanup(() => {
      observer.takeRecords();
      observer.disconnect();
      cancelAnimationFrame(frame);
      for (const { node } of marks.values()) node.remove();
      marks.clear();
      targets.clear();
    });
    context.themes.observe(
      root,
      () => {
        try {
          update();
        } catch (error) {
          context.report(error);
        }
      },
      { signal: owner.signal, tokens: ["colorFill", "zIndexPopupBase", "fontSizeLG"] },
    );
    context.events.afterCommit(() =>
      queueMicrotask(() => {
        if (!owner.signal.aborted) {
          try {
            update();
          } catch (error) {
            context.report(error);
          }
        }
      }),
    );
    return {
      update,
      snapshot: () => ({
        info: pack(info),
        mark,
        cache: cache ? { key: cache.key, info: pack(cache.info) } : null,
        deps,
        locked,
      }),
      restore(value: JSONValue) {
        const restored = saved(value);
        drawVersion++;
        pending = false;
        ({ info, mark, cache, deps, locked } = restored);
        // A pending image or pattern had no bitmap to transfer to this owner.
        if (!info) deps = null;
        cancelAnimationFrame(frame);
        frame = 0;
        if (locked) lock();
        append();
        context.events.afterCommit(() =>
          queueMicrotask(() => {
            if (!owner.signal.aborted) {
              try {
                update();
              } catch (error) {
                context.report(error);
              }
            }
          }),
        );
      },
    };
  });
