import { type JSONValue, parseBorderBeamConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import {
  animationTimeValue,
  captureAnimationTime,
  restoreAnimationTime,
} from "../../internal/browser/shared/animation-clock";
import { linkPortal } from "../../internal/browser/shared/logical-tree";
import { isRecord } from "../../internal/browser/shared/schema";
import {
  ownMutableStyle,
  prepareSemanticStyle,
  quote,
} from "../../internal/browser/shared/semantic-styles";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { cssValue } from "../../internal/browser/theme/css";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import rules from "../../internal/schema/borderbeamstyles/rules.json";
import { borderInset, childHost, hostIdentity } from "./host";

function read(root: HTMLElement) {
  if (!(root instanceof HTMLTemplateElement) || root.content.childNodes.length !== 0)
    throw Error("borderbeam: invalid metadata root");
  const config = parseBorderBeamConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (root.dataset.antgoPrefix !== config.prefix)
    throw Error("borderbeam: invalid component declaration");
  for (const [index, state] of config.semantics.entries())
    if (
      state.key !== `beam-${index}` ||
      Object.keys(state.classNames).length !== 0 ||
      state.styles.length !== 1 ||
      state.styles[0]?.part !== "root"
    )
      throw Error("borderbeam: invalid effect style declaration");
  const fixedInsets = new Set(config.fixedInsets);
  if (
    fixedInsets.size !== (config.fixedInsets?.length ?? 0) ||
    [...fixedInsets].some((index) => index < 0 || index >= config.semantics.length)
  )
    throw Error("borderbeam: invalid fixed inset indices");
  childHost(root, config.singleChild);
  const styles = prepareSemanticStyle(root.id, config.semantics, ["root"], { ownerWeight: 4 });
  return { config, styles, fixedInsets };
}

export function validate(root: HTMLElement, _context: ComponentContext): void {
  read(root);
}

export function project(
  root: HTMLElement,
  raw: JSONValue | undefined,
  _context: ComponentContext,
  preserve: boolean,
): void {
  if (!preserve) return;
  if (!isRecord(raw) || typeof raw.zeroRuntime !== "boolean")
    throw Error("borderbeam: invalid preserved style mode");
  root.dataset.antgoBorderbeamZeroPreserved = String(raw.zeroRuntime);
}

export const mount: Mount = (root, context) =>
  lifecycle((owner) => {
    const { config, styles, fixedInsets } = read(root);
    context.events.devWarning(root, config.warnings);
    owner.cleanup(styles.mount(root));
    const preserved = root.dataset.antgoBorderbeamZeroPreserved;
    if (preserved !== undefined && preserved !== "true" && preserved !== "false")
      throw Error("borderbeam: invalid style mode");
    let zero =
      preserved === undefined
        ? (context.themes.graph.require(root.dataset.antgoTheme ?? "").result.effective
            .zeroRuntime ?? false)
        : preserved === "true";
    delete root.dataset.antgoBorderbeamZeroPreserved;
    let hash = config.hashClass,
      host: HTMLElement | null = null,
      measured = false,
      widths = [0, 0, 0, 0];
    const nodes: HTMLElement[] = [],
      releases: (() => void)[] = [];
    let pendingRestore: ReturnType<typeof snapshot> | undefined;
    const clear = () => {
      for (const release of releases.splice(0).reverse()) release();
      for (const node of nodes.splice(0)) node.remove();
    };
    owner.cleanup(clear);
    const insetStyle = ownMutableStyle(root, "inset", "/* borderbeam initial border */");
    owner.cleanup(() => insetStyle.dispose());
    const writeInset = () => {
      const inset = config.inset ?? borderInset(widths);
      const selector = `[data-antgo-semantic-owner="${quote(root.id)}"]`.repeat(5);
      insetStyle.write(
        `${selector}:not([data-antgo-borderbeam-fixed-inset]){--${CSS.escape(config.rootPrefix)}-border-beam-inset-offset:${cssValue(inset)};}`,
      );
    };
    const theme = () => {
      const scope = context.themes.graph.require(root.dataset.antgoTheme ?? "");
      const next = styleHashClass(
        scope.namespace.prefix,
        scope.result.effective.hashed ?? true,
        context.themes.development,
      );
      for (const node of nodes) {
        const authored = config.callerClass.split(/[\t\n\r\f ]+/);
        if (hash && hash !== next && !authored.includes(hash)) node.classList.remove(hash);
        if (next) node.classList.add(next);
        node.dataset.antgoCssVarUser = [config.prefix, config.callerClass, next].join(" ");
      }
      hash = next;
      if (!zero)
        activateStructuralStyle(
          "borderbeam",
          rules.component,
          config.prefix,
          hash,
          scope.namespace.prefix,
          context,
          config.rootPrefix,
        );
      for (const node of nodes) context.themes.apply(node);
    };
    const refresh = () => {
      const next = childHost(root, config.singleChild);
      if (next === host) {
        if (host) for (const node of nodes) if (node.parentNode !== host) host.append(node);
        return;
      }
      clear();
      host = next;
      measured = false;
      widths = [0, 0, 0, 0];
      if (host)
        for (const [index, state] of config.semantics.entries()) {
          const node = root.ownerDocument.createElement("div");
          node.setAttribute("aria-hidden", "true");
          node.className = [config.prefix, config.callerClass, hash].join(" ");
          node.dataset.antgoTheme = root.dataset.antgoTheme ?? "";
          node.dataset.antgoReset = "false";
          node.dataset.antgoBorderbeamEffect = "true";
          if (fixedInsets.has(index)) node.dataset.antgoBorderbeamFixedInset = "true";
          node.dataset.antgoCssVarUser = node.className;
          node.dataset.antgoSemanticOwner = root.id;
          node.dataset.antgoSemanticState = state.key;
          host.append(node);
          nodes.push(node);
          releases.push(linkPortal(node, root));
        }
      writeInset();
      theme();
    };
    const afterMount = () => {
      refresh();
      if (host && !measured) {
        const style = getComputedStyle(host);
        widths = [
          style.borderTopWidth,
          style.borderRightWidth,
          style.borderBottomWidth,
          style.borderLeftWidth,
        ].map((value) => {
          const width = Number.parseFloat(value);
          if (!Number.isFinite(width)) throw Error("borderbeam: invalid computed border width");
          return width;
        });
        measured = true;
        writeInset();
      }
      if (pendingRestore) {
        const saved = pendingRestore;
        pendingRestore = undefined;
        restore(saved);
      }
    };
    const animations = () =>
      nodes.flatMap((node, index) => {
        const counts = new Map<string, number>();
        return node
          .getAnimations({ subtree: true })
          .filter(
            (animation): animation is CSSAnimation =>
              animation instanceof CSSAnimation &&
              animation.effect instanceof KeyframeEffect &&
              animation.effect.target === node,
          )
          .map((animation) => {
            const pseudo = (animation.effect as KeyframeEffect).pseudoElement;
            const identity = JSON.stringify([animation.animationName, pseudo]);
            const occurrence = counts.get(identity) ?? 0;
            counts.set(identity, occurrence + 1);
            return { index, name: animation.animationName, pseudo, occurrence, animation };
          });
      });
    const snapshot = () => ({
      zeroRuntime: zero,
      host: hostIdentity(host),
      count: config.semantics.length,
      widths,
      effects: animations().map(({ animation, ...identity }) => ({
        ...identity,
        ...captureAnimationTime(animation),
      })),
    });
    const restore = (raw: unknown) => {
      if (
        !isRecord(raw) ||
        typeof raw.zeroRuntime !== "boolean" ||
        !(raw.host === null || typeof raw.host === "string") ||
        !Number.isSafeInteger(raw.count) ||
        (raw.count as number) < 0 ||
        !Array.isArray(raw.widths) ||
        raw.widths.length !== 4 ||
        raw.widths.some((width) => typeof width !== "number" || !Number.isFinite(width)) ||
        !Array.isArray(raw.effects)
      )
        throw Error("borderbeam: invalid snapshot");
      const effects = raw.effects.map((effect) => {
        if (
          !isRecord(effect) ||
          !Number.isSafeInteger(effect.index) ||
          (effect.index as number) < 0 ||
          typeof effect.name !== "string" ||
          !(effect.pseudo === null || typeof effect.pseudo === "string") ||
          !Number.isSafeInteger(effect.occurrence) ||
          (effect.occurrence as number) < 0
        )
          throw Error("borderbeam: invalid effect snapshot");
        return {
          index: effect.index,
          name: effect.name,
          pseudo: effect.pseudo,
          occurrence: effect.occurrence,
          time: animationTimeValue(effect),
        };
      });
      zero = raw.zeroRuntime;
      theme();
      if (raw.host !== hostIdentity(host)) return;
      widths = raw.widths as number[];
      measured = host !== null;
      writeInset();
      // React keys include the beam count and phase. A new count restarts
      // every animation but preserves the measurement of the same host.
      if (raw.count !== config.semantics.length) return;
      for (const effect of effects) {
        const live = animations().find(
          (entry) =>
            entry.index === effect.index &&
            entry.name === effect.name &&
            entry.pseudo === effect.pseudo &&
            entry.occurrence === effect.occurrence,
        );
        if (live) restoreAnimationTime(live.animation, effect.time);
      }
    };
    theme();
    document.addEventListener("antgo:theme-change", theme, { signal: owner.signal });
    return {
      update: theme,
      beforeMount: refresh,
      afterMount,
      snapshot,
      restore,
      native: { snapshot, restore },
      prepareChange: (change) => {
        const previous = pendingRestore;
        const affected = change.removed.some(
          (tree) =>
            tree instanceof Node && (tree === host || nodes.some((node) => tree.contains(node))),
        );
        const saved = affected ? snapshot() : undefined;
        return {
          commit: () => {
            if (saved) pendingRestore = saved;
          },
          rollback: () => {
            pendingRestore = previous;
          },
        };
      },
    };
  });
