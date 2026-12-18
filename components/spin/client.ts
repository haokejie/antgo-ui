import { type JSONValue, parseSpinConfig } from "../../internal/browser/generated/protocol";
import type {
  ComponentContext,
  InstanceSnapshot,
  Mount,
} from "../../internal/browser/runtime/lifecycle";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { mountDOMEvents, validateDOMEvents } from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { projectOwnedStyle, styledLifecycle } from "../../internal/browser/shared/owned-styles";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import { semanticCSS } from "../../internal/browser/shared/semantic-styles";
import rules from "../../internal/schema/spinstyles/rules.json";
import { ownSpinStyle, syncPercentIndicator } from "./percent";

const retiredVisuals = new WeakMap<HTMLElement, Node[]>();
const parts = ["root", "section", "indicator", "description", "container", "tip", "mask"];
function numeric(
  context: ComponentContext,
  binding: NonNullable<ReturnType<typeof parseSpinConfig>["percentBinding"]>,
): number {
  const source = context.models.source(binding);
  if (
    source.codec.kind !== "number" ||
    source.codec.nullable === true ||
    typeof source.value !== "number" ||
    !Number.isFinite(source.value) ||
    Math.abs(source.value) > Number.MAX_SAFE_INTEGER
  )
    throw Error("spin: invalid percent binding");
  return source.value;
}
function read(root: HTMLElement, context: ComponentContext) {
  const config = parseSpinConfig(JSON.parse(root.dataset.antgoProps ?? "")),
    prefix = componentPrefix(root);
  const source = root.querySelector<HTMLTemplateElement>(
    ":scope > template[data-antgo-spin-source]",
  );
  if (
    !(root instanceof HTMLDivElement) ||
    !source ||
    source.dataset.antgoSpinSource !== root.id ||
    root.dataset.antgoSemanticOwner !== root.id ||
    !["idle", "spinning"].includes(root.dataset.antgoSemanticState ?? "") ||
    (config.emptyIndicator && !config.customIndicator) ||
    !Number.isSafeInteger(config.delay) ||
    Math.abs(config.percent) > Number.MAX_SAFE_INTEGER ||
    config.semantics.length !== 2 ||
    config.semantics[0]?.key !== "idle" ||
    config.semantics[1]?.key !== "spinning" ||
    (config.auto && config.percentBinding) ||
    (config.auto && !config.hasPercent) ||
    (config.percentBinding && !config.hasPercent)
  )
    throw Error("spin: invalid root or descriptor");
  validatePreparedContent(source.content);
  const customRoots = [...source.content.querySelectorAll("[data-antgo-spin-custom]")].filter(
    (node) => node.getAttribute("data-antgo-spin-custom") === root.id,
  );
  if (
    config.customIndicator &&
    !config.emptyIndicator &&
    (customRoots.length !== 1 || customRoots[0]?.parentNode !== source.content)
  )
    throw Error("spin: indicator needs one forwarded native root");
  if (config.binding) context.models.read(config.binding, "boolean");
  if (config.percentBinding) numeric(context, config.percentBinding);
  validateDOMEvents(config.events);
  const ant = root.dataset.antgoSpinRootPrefix;
  if (!ant) throw Error("spin: missing root prefix");
  return {
    config,
    prefix,
    source,
    ant,
    css: semanticCSS(root.id, config.semantics, parts, { ownedParts: true }),
  };
}
export const validate = (root: HTMLElement, context: ComponentContext): void => {
  read(root, context);
};
export const mount: Mount = (root, context) =>
  styledLifecycle(root, context, (owner, register) => {
    const { config: c, prefix, source, css, ant } = read(root, context);
    register({ component: "spin", rules: rules.component, rootPrefix: ant });
    const styles = ownSpinStyle(root, css, c.hasPercent, c.percent);
    owner.cleanup(styles.dispose);
    mountDOMEvents(root, c.events, context, owner.signal);
    context.events.devWarning(root, c.warnings);
    const ariaBusy = c.ariaBusyOverride ? root.getAttribute("aria-busy") : undefined;
    const nested = c.hasChildren || c.fullscreen,
      container = root.querySelector<HTMLElement>(":scope > [data-antgo-spin-container]");
    if (Boolean(container) !== c.hasChildren) throw Error("spin: invalid children container");
    const initialVisible = root.dataset.antgoSemanticState === "spinning";
    let live: Node[] = [...root.childNodes].filter((n) => n !== source && n !== container);
    let visible = initialVisible,
      desired = c.spinning,
      mock = 0,
      rendered = false,
      ready = false,
      queued = false,
      busy = false;
    let timer: ReturnType<typeof setTimeout> | undefined,
      autoTimer: ReturnType<typeof setTimeout> | undefined,
      autoInterval: ReturnType<typeof setInterval> | undefined,
      deadline = 0,
      autoDeadline = 0;
    let needsOwnedRestore = false;
    const stopDelay = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      deadline = 0;
    };
    const stopAuto = () => {
      if (autoTimer !== undefined) clearTimeout(autoTimer);
      if (autoInterval !== undefined) clearInterval(autoInterval);
      autoInterval = undefined;
      autoTimer = undefined;
      autoDeadline = 0;
    };
    owner.cleanup(() => {
      stopDelay();
      stopAuto();
    });
    const wanted = () =>
      c.binding ? (context.models.read(c.binding, "boolean") as boolean) : c.spinning;
    const percent = () => {
      if (c.auto) return mock;
      if (c.percentBinding) return numeric(context, c.percentBinding);
      return c.percent;
    };
    const state = () => {
      const selected = c.semantics[visible ? 1 : 0];
      if (!selected) throw Error("spin: missing semantic state");
      return selected;
    };
    const managed = (part: string) =>
      [...root.querySelectorAll<HTMLElement>(`[data-antgo-semantic-part="${part}"]`)].filter(
        (n) => n.dataset.antgoSemanticPartOwner === root.id,
      );
    const renderProgress = () => {
      const value = percent();
      styles.update?.(value);
      if (!visible || c.emptyIndicator) return;
      const holder = managed("indicator")[0];
      if (!holder) throw Error("spin: missing indicator");
      if (c.customIndicator) {
        syncPercentIndicator(holder, c.hasPercent ? value : undefined, c.auto);
        return;
      }
      holder.classList.toggle(`${prefix}-dot-holder-hidden`, value > 0);
      if (value !== 0) rendered = true;
      if (!rendered) return;
      let progress = root.querySelector<HTMLElement>(
        `[data-antgo-spin-progress="${CSS.escape(root.id)}"]`,
      );
      if (!progress) {
        progress = document.createElement("span");
        progress.dataset.antgoSpinProgress = root.id;
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 100 100");
        svg.setAttribute("role", "progressbar");
        svg.setAttribute("aria-valuemin", "0");
        svg.setAttribute("aria-valuemax", "100");
        for (let i = 0; i < 2; i++) {
          const circle = document.createElementNS(svg.namespaceURI, "circle");
          circle.setAttribute(
            "class",
            `${prefix}-dot-circle${i === 0 ? ` ${prefix}-dot-circle-bg` : ""}`,
          );
          circle.setAttribute("r", "40");
          circle.setAttribute("cx", "50");
          circle.setAttribute("cy", "50");
          circle.setAttribute("stroke-width", "20");
          svg.append(circle);
        }
        progress.append(svg);
        holder.after(progress);
        if (!nested) live = [...root.childNodes].filter((n) => n !== source && n !== container);
      }
      const safe = Math.max(Math.min(value, 100), 0),
        circumference = 80 * Math.PI,
        svg = progress.querySelector("svg"),
        circle = svg?.lastElementChild;
      if (!svg || !circle) throw Error("spin: invalid progress");
      progress.className = `${prefix}-dot-holder ${prefix}-dot-progress${safe <= 0 ? ` ${prefix}-dot-holder-hidden` : ""}`;
      svg.setAttribute("aria-valuenow", String(safe));
      circle.setAttribute("stroke-dashoffset", String(circumference / 4));
      circle.setAttribute(
        "stroke-dasharray",
        `${(circumference * safe) / 100} ${(circumference * (100 - safe)) / 100}`,
      );
    };
    const originalClasses = new WeakMap<HTMLElement, string>();
    const paint = () => {
      const s = state(),
        classes = [
          root.dataset.antgoSpinBase ?? "",
          s.classNames.root ?? "",
          root.dataset.antgoStructuralHash ?? "",
        ];
      // Base retains caller and Provider ordinary classes, but spinning is always current.
      const base = classes
        .join(" ")
        .split(/\s+/)
        .filter((v) => v && v !== `${prefix}-spinning`);
      if (visible) base.push(`${prefix}-spinning`);
      if (!nested) base.push(`${prefix}-section`, s.classNames.section ?? "");
      else base.push(root.dataset.antgoSpinWrapper ?? "");
      if (c.fullscreen) base.push(s.classNames.mask ?? "");
      root.dataset.antgoSemanticState = s.key;
      root.dataset.antgoCssVarUser = base.join(" ").trim();
      root.className = `${root.dataset.antgoCssVarUser} ${root.dataset.antgoCssVar ?? ""}`.trim();
      if (ariaBusy === null) root.removeAttribute("aria-busy");
      else root.setAttribute("aria-busy", ariaBusy ?? String(visible));
      for (const part of ["section", "indicator", "description", "container"]) {
        for (const node of managed(part)) {
          if (part === "indicator" && c.customIndicator) {
            let old = originalClasses.get(node);
            if (old === undefined) {
              const reserved = new Set(
                c.semantics.flatMap((s) => (s.classNames.indicator ?? "").split(/\s+/)),
              );
              old = [...node.classList].filter((v) => !reserved.has(v)).join(" ");
              originalClasses.set(node, old);
            }
            node.setAttribute("class", `${old} ${s.classNames.indicator ?? ""}`.trim());
          } else {
            const suffix = part === "indicator" ? "dot-holder" : part;
            node.className =
              `${prefix}-${suffix} ${part === "description" ? (s.classNames.tip ?? "") : ""} ${s.classNames[part] ?? ""}`.trim();
          }
        }
      }
      renderProgress();
    };
    const elementNodes = (nodes: Node[]) =>
      nodes.filter((n): n is HTMLElement => n instanceof HTMLElement);
    const makeLive = () => {
      const fragment = source.content.cloneNode(true) as DocumentFragment;
      for (const id of validatePreparedContent(fragment).keys())
        if (document.getElementById(id))
          throw Error(`spin: prepared ID conflicts with document: ${id}`);
      if (!nested) return [...fragment.childNodes];
      const section = document.createElement("div");
      section.dataset.antgoSpinSection = root.id;
      section.dataset.antgoSemanticPart = "section";
      section.dataset.antgoSemanticPartOwner = root.id;
      section.append(fragment);
      return [section];
    };
    const change = (next: boolean, restoring = false) => {
      if (next === visible) {
        paint();
        return;
      }
      if (busy) throw Error("spin: reentrant visibility transition");
      const old = live,
        wasVisible = visible,
        wasRendered = rendered,
        saved = new Map<string, InstanceSnapshot>(),
        undos: (() => void)[] = [],
        model = context.models.snapshot(),
        focus = captureFocus(),
        order = context.themes.styleOrder(),
        native = context.checkpointNative();
      for (const node of elementNodes(old)) {
        for (const [id, s] of context.captureTree(node)) saved.set(id, s);
        undos.push(context.checkpointRegions(node));
      }
      const batch = context.models.batch(),
        publication = context.events.publication();
      let added: Node[] = [];
      busy = true;
      try {
        if (next) {
          added = (restoring ? retiredVisuals.get(root) : undefined) ?? makeLive();
          live = added;
          visible = true;
          rendered = false;
          for (const n of added) root.insertBefore(n, source);
          paint();
          for (const n of elementNodes(added)) context.mountOwned(n);
        } else {
          for (const n of elementNodes(old)) context.destroyOwned(n);
          for (const n of old) n.parentNode?.removeChild(n);
          live = [];
          visible = false;
          rendered = false;
          paint();
        }
        batch.commit();
        if (next) retiredVisuals.delete(root);
        else retiredVisuals.set(root, old);
      } catch (error) {
        const errors: unknown[] = [error],
          attempt = (f: () => void) => {
            try {
              f();
            } catch (e) {
              errors.push(e);
            }
          };
        for (const n of elementNodes(added)) attempt(() => context.destroyOwned(n));
        for (const n of added) attempt(() => n.parentNode?.removeChild(n));
        attempt(() => context.models.restore(model));
        for (const undo of undos) attempt(undo);
        live = old;
        visible = wasVisible;
        rendered = wasRendered;
        for (const n of old)
          attempt(() => {
            if (n.parentNode !== root) root.insertBefore(n, source);
          });
        for (const n of elementNodes(old)) {
          attempt(() => context.mountOwned(n));
          attempt(() => context.restoreTree(n, saved));
        }
        attempt(paint);
        attempt(() => batch.rollback());
        attempt(() => context.models.refresh());
        attempt(() => restoreFocus(focus));
        attempt(() => publication.rollback());
        attempt(() => context.themes.restoreStyleOrder(order));
        attempt(native);
        if (errors.length > 1)
          throw new AggregateError(errors, "spin: visibility and rollback failed");
        throw error;
      } finally {
        busy = false;
      }
      publication.commit();
    };
    const autoTick = () => {
      if (owner.signal.aborted) return;
      autoDeadline = performance.now() + 200;
      const old = mock;
      for (const [limit, rate] of [
        [30, 0.05],
        [70, 0.03],
        [96, 0.01],
      ] as const) {
        if (mock <= limit) {
          mock += (100 - mock) * rate;
          break;
        }
      }
      try {
        paint();
      } catch (error) {
        mock = old;
        stopAuto();
        context.report(error);
      }
    };
    const scheduleAuto = (wait = 200) => {
      stopAuto();
      if (!c.auto || !visible) return;
      autoDeadline = performance.now() + wait;
      autoTimer = setTimeout(() => {
        autoTimer = undefined;
        autoInterval = setInterval(autoTick, 200);
        autoTick();
      }, wait);
    };
    const reveal = () => {
      stopDelay();
      change(true);
      if (c.auto) {
        mock = 0;
        paint();
        scheduleAuto();
      }
    };
    const scheduleDelay = (wait: number) => {
      stopDelay();
      deadline = performance.now() + wait;
      timer = setTimeout(
        () => {
          timer = undefined;
          if (owner.signal.aborted) return;
          try {
            reveal();
          } catch (e) {
            context.report(e);
          }
        },
        Math.max(0, wait),
      );
    };
    const updateNow = () => {
      if (!ready || owner.signal.aborted || busy) return;
      const next = wanted();
      if (next !== desired) {
        desired = next;
        stopDelay();
        if (!next) {
          stopAuto();
          change(false);
        } else if (!visible) {
          scheduleDelay(c.delay);
        }
      }
      paint();
    };
    const update = () => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        try {
          updateNow();
        } catch (e) {
          context.report(e);
        }
      });
    };
    owner.cleanup(context.models.subscribe(updateNow, [c.binding, c.percentBinding]));
    paint();
    return {
      update,
      afterMount: () => {
        if (ready) return;
        ready = true;
        updateNow();
        if (desired && !visible && timer === undefined) scheduleDelay(c.delay);
        if (visible && c.auto) scheduleAuto();
        update();
      },
      snapshot: () => ({
        desired,
        visible,
        mock,
        rendered,
        delay: c.delay,
        auto: c.auto,
        remaining: timer === undefined ? null : Math.max(0, deadline - performance.now()),
        autoRemaining:
          autoTimer === undefined && autoInterval === undefined
            ? null
            : Math.max(0, autoDeadline - performance.now()),
      }),
      restore: (saved: JSONValue) => {
        if (
          !isRecord(saved) ||
          typeof saved.desired !== "boolean" ||
          typeof saved.visible !== "boolean" ||
          typeof saved.mock !== "number" ||
          !Number.isFinite(saved.mock) ||
          typeof saved.rendered !== "boolean" ||
          typeof saved.delay !== "number" ||
          typeof saved.auto !== "boolean" ||
          (saved.remaining !== null && typeof saved.remaining !== "number") ||
          (saved.autoRemaining !== null && typeof saved.autoRemaining !== "number")
        )
          throw Error("spin: invalid snapshot");
        needsOwnedRestore = false;
        stopDelay();
        stopAuto();
        desired = wanted();
        if (desired === saved.desired) {
          needsOwnedRestore = saved.visible && !visible;
          change(saved.visible, true);
          rendered = saved.rendered;
          if (c.auto && saved.auto) {
            mock = saved.mock;
          }
          paint();
          if (desired && !visible)
            scheduleDelay(
              c.delay === saved.delay && typeof saved.remaining === "number"
                ? saved.remaining
                : c.delay,
            );
          if (c.auto && visible)
            scheduleAuto(typeof saved.autoRemaining === "number" ? saved.autoRemaining : 200);
        } else {
          change(false);
          if (desired) scheduleDelay(c.delay);
        }
      },
      restoreOwned: (tree) => {
        if (needsOwnedRestore) {
          needsOwnedRestore = false;
          for (const node of elementNodes(live)) context.restoreTree(node, tree);
        }
      },
    };
  });

export const project = projectOwnedStyle;
