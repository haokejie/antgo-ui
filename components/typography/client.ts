import { type JSONValue, parseTypographyConfig } from "../../internal/browser/generated/protocol";
import {
  type ComponentContext,
  lifecycle,
  type Mount,
} from "../../internal/browser/runtime/lifecycle";
import { readNumberBinding } from "../../internal/browser/shared/binding";
import { computedValue, readComputed } from "../../internal/browser/shared/computed";
import { componentPrefix } from "../../internal/browser/shared/configuration";
import { checkpointDOM } from "../../internal/browser/shared/dom-checkpoint";
import {
  domSnapshot,
  mountElementDOMEvents,
  validateDOMEvents,
} from "../../internal/browser/shared/dom-events";
import { captureFocus, restoreFocus } from "../../internal/browser/shared/focus";
import { inputElement } from "../../internal/browser/shared/input-control";
import { registerInputParent } from "../../internal/browser/shared/input-parent";
import { linkPortal } from "../../internal/browser/shared/logical-tree";
import { finishStoppedNativeEvent } from "../../internal/browser/shared/native-event";
import { validatePreparedContent } from "../../internal/browser/shared/prepared-content";
import { isRecord } from "../../internal/browser/shared/schema";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import { createTargetResize } from "../../internal/browser/shared/target-resize";
import {
  refreshTooltipGate,
  registerTooltipGate,
} from "../../internal/browser/shared/tooltip-gate";
import { registerTooltipParent } from "../../internal/browser/shared/tooltip-parent";
import { styleHashClass } from "../../internal/browser/theme/style-mode";
import sharedLinks from "../../internal/schema/sharedlinkstyles/rules.json";
import rules from "../../internal/schema/typographystyles/rules.json";
import { copyTextSource, validateCopySource } from "./copy-source";
import { createEllipsisMeasure } from "./ellipsis";
import {
  ariaText,
  canUseCSS,
  copiedText,
  cutValues,
  flags,
  present,
  type State,
  values,
} from "./logic";
import { createNativeCopy, isEleEllipsis } from "./native_gen.mjs";

function read(source: HTMLElement) {
  const c = parseTypographyConfig(JSON.parse(source.dataset.antgoProps ?? ""));
  if (
    !(source instanceof HTMLTemplateElement) ||
    source.id !== `${c.rootId}-source` ||
    source.dataset.antgoTypographyBaseclass === undefined ||
    source.dataset.antgoTypographyEditclass === undefined
  )
    throw Error("typography: invalid controller source");
  validateDOMEvents(c.events);
  validateCopySource(c.copy);
  validatePreparedContent(source.content);
  const bank = new Map<string, HTMLTemplateElement>();
  for (const node of source.content.children) {
    if (
      !(node instanceof HTMLTemplateElement) ||
      node.dataset.antgoTypographyOwner !== source.id ||
      !node.dataset.antgoTypographySource ||
      bank.has(node.dataset.antgoTypographySource)
    )
      throw Error("typography: invalid role source");
    bank.set(node.dataset.antgoTypographySource, node);
  }
  const normalBank = bank.get("normal"),
    editorBank = bank.get("editor");
  if (!normalBank || !editorBank) throw Error("typography: missing root caches");
  const tree = source.getRootNode();
  let declared: Element | null = null;
  if (tree instanceof Document || tree instanceof DocumentFragment)
    declared = tree.getElementById(c.rootId);
  else if (tree instanceof Element) {
    if (tree.id === c.rootId) declared = tree;
    else declared = tree.querySelector(`#${CSS.escape(c.rootId)}`);
  }
  const normal = declared ?? normalBank.content.firstElementChild;
  if (
    !(normal instanceof HTMLElement) ||
    normal.id !== c.rootId ||
    normal.tagName.toLowerCase() !== c.tag ||
    normal.dataset.antgoTypographyOwner !== source.id
  )
    throw Error("typography: invalid normal root");
  const editor = c.edit
    ? (editorBank.content.firstElementChild ?? source.previousElementSibling)
    : undefined;
  if (
    c.edit &&
    (!(editor instanceof HTMLDivElement) ||
      editor.dataset.antgoTypographyOwner !== source.id ||
      editor.querySelectorAll('[data-antgo-component="input"]').length !== 1)
  )
    throw Error("typography: invalid editor root");
  const inputRoot =
    editor instanceof HTMLElement
      ? editor.querySelector<HTMLElement>('[data-antgo-component="input"]')
      : undefined;
  if (c.edit && (!inputRoot || inputElement(inputRoot).id !== c.edit.inputId))
    throw Error("typography: invalid editor input");
  const ellipsisTooltip = c.ellipsis?.tooltip
    ? normal.nextElementSibling instanceof HTMLTemplateElement &&
      normal.nextElementSibling.id === `${source.id}-ellipsis-tooltip`
      ? normal.nextElementSibling
      : normalBank.content.querySelector<HTMLTemplateElement>(
          `[id="${source.id}-ellipsis-tooltip"]`,
        )
    : null;
  if (c.ellipsis?.tooltip && !ellipsisTooltip) throw Error("typography: missing ellipsis Tooltip");
  const normalUnit: HTMLElement[] = [normal];
  if (ellipsisTooltip) normalUnit.push(ellipsisTooltip);
  const copyButton = normal.querySelector<HTMLButtonElement>(`[id="${source.id}-copy"]`),
    editButton = normal.querySelector<HTMLButtonElement>(`[id="${source.id}-edit"]`);
  const copyTooltip = c.copy
    ? normal.querySelector<HTMLTemplateElement>(`[id="${source.id}-copy-tooltip"]`)
    : null;
  if (c.copy && (!(copyButton instanceof HTMLButtonElement) || !copyTooltip))
    throw Error("typography: missing copy action");
  return {
    c,
    bank,
    normal,
    normalUnit,
    normalBank,
    editor: editor instanceof HTMLElement ? editor : undefined,
    editorBank,
    inputRoot,
    ellipsisTooltip,
    copyButton,
    editButton,
    copyTooltip,
    prefix: componentPrefix(source),
  };
}
export const validate = (source: HTMLElement, context: ComponentContext) => {
  const { c } = read(source);
  if (c.ellipsis?.rowsBinding) readNumberBinding(context.models, c.ellipsis.rowsBinding);
};
export const mount: Mount = (source, context) =>
  lifecycle((owner) => {
    if (!(source instanceof HTMLTemplateElement)) throw Error("typography: invalid source element");
    const {
      c,
      bank,
      normal,
      normalUnit,
      normalBank,
      editor,
      editorBank,
      inputRoot,
      ellipsisTooltip,
      copyButton,
      editButton,
      copyTooltip,
      prefix,
    } = read(source);
    let state: State = {
      editing: c.edit?.editing ?? false,
      expanded: c.ellipsis?.expanded ?? false,
      css: !!c.ellipsis && (!c.ellipsis.expanded || c.ellipsis.expandable === "collapsible"),
      textOverflow: false,
      lineClamp: false,
      canEllipsis: false,
      cut: null,
      nativeEllipsis: false,
    };
    let current = c.edit?.text ?? "",
      copied = false,
      loading = false,
      composing = false,
      lastKey: number | null = null;
    let ready = false,
      busy = false,
      dirty = false,
      mountedRoot: HTMLElement | undefined,
      unlinks: (() => void)[] = [],
      listeners: AbortController | undefined,
      frame = 0,
      measureKey = "",
      hash = c.hashClass,
      copyTimer = 0,
      copyDue = 0,
      hoverTimer = 0,
      hoverDue = 0,
      hoverOperations = false,
      hoverText = false;
    const copiedIcons = bank.get("copy-copied-icon"),
      loadingIcons = bank.get("copy-loading-icon");
    const icons = new Map<string, Node[]>();
    if (copyButton) icons.set("ready", [...copyButton.childNodes]);
    if (copiedIcons) icons.set("copied", [...copiedIcons.content.childNodes]);
    if (loadingIcons) icons.set("loading", [...loadingIcons.content.childNodes]);
    const symbols = [0, 1].map((index) => [
      ...(bank.get(`symbol-${index}`)?.content.childNodes ?? []),
    ]);
    const rich = new Map(
      [...normal.querySelectorAll<HTMLElement>("[data-antgo-typography-content]")]
        .filter((node) => node.dataset.antgoTypographyOwner === source.id)
        .map((node) => [Number(node.dataset.antgoTypographyContent), node]),
    );
    const richIndex = (value: unknown) =>
      isRecord(value) && value.kind === "element" && typeof value.index === "number"
        ? value.index
        : undefined;
    const editTooltip = normal.querySelector<HTMLTemplateElement>(
      `[id="${source.id}-edit-tooltip"]`,
    );
    let operations = normal.querySelector<HTMLElement>(
      `[data-antgo-typography-actions="${source.id}"]`,
    );
    const normalBaseline = checkpointDOM(normal),
      editorBaseline = editor ? checkpointDOM(editor) : () => {};
    const declaredAria = normal.getAttribute("aria-label");
    const bankContainer = source.content;
    const sheet = present(source.id, c, state).prepared.own(source);
    owner.cleanup(sheet.dispose);
    const scope = () => context.themes.graph.require(source.dataset.antgoTheme ?? "");
    const copy = createNativeCopy((_valid, message) => context.report(Error(message)));
    let inputParent: ReturnType<typeof registerInputParent> | undefined;
    let copyParent: ReturnType<typeof registerTooltipParent> | undefined;
    const theme = () => {
      const theme = scope(),
        next = styleHashClass(
          theme.namespace.prefix,
          theme.result.effective.hashed ?? true,
          context.themes.development,
        );
      hash = next;
      if (!theme.result.effective.zeroRuntime)
        activateStructuralStyle(
          "typography",
          sharedLinks.component + rules.component,
          prefix,
          hash,
          theme.namespace.prefix,
          context,
          c.rootPrefix,
          c.iconPrefix,
        );
    };
    const ownedClasses = new WeakMap<HTMLElement, Set<string>>();
    const updateClasses = (node: HTMLElement, base: string, extra: string[]) => {
      const semantic = c.semantics[0];
      if (!semantic) throw Error("typography: missing semantic state");
      const next = new Set(
        [base, semantic.classNames.root ?? "", hash, source.dataset.antgoCssVar ?? "", ...extra]
          .flatMap((s) => s.split(/\s+/))
          .filter(Boolean),
      );
      const previous =
        ownedClasses.get(node) ??
        new Set(
          [
            base,
            semantic.classNames.root ?? "",
            c.hashClass,
            source.dataset.antgoCssVar ?? "",
            `${prefix}-ellipsis`,
            `${prefix}-ellipsis-single-line`,
            `${prefix}-ellipsis-multiple-line`,
          ]
            .flatMap((s) => s.split(/\s+/))
            .filter(Boolean),
        );
      for (const name of previous) if (!next.has(name)) node.classList.remove(name);
      for (const name of next) node.classList.add(name);
      ownedClasses.set(node, next);
    };
    const actualState = () => {
      if (c.ellipsis?.rowsBinding)
        c.ellipsis.rows = readNumberBinding(context.models, c.ellipsis.rowsBinding);
      if (c.edit?.binding) {
        const value = context.models.read(c.edit.binding, "boolean");
        if (typeof value !== "boolean") throw Error("typography: editing binding must be boolean");
        state.editing = value;
      }
      if (c.ellipsis?.binding) {
        const value = context.models.read(c.ellipsis.binding, "boolean");
        if (typeof value !== "boolean") throw Error("typography: expanded binding must be boolean");
        state.expanded = value;
      }
    };
    const leaves = (root: HTMLElement) => {
      let leaf = root;
      for (const tag of c.decorations) {
        const child = leaf.firstElementChild;
        if (!(child instanceof HTMLElement) || child.tagName.toLowerCase() !== tag)
          throw Error("typography: invalid decoration tree");
        leaf = child;
      }
      return leaf;
    };
    leaves(normal);
    let bodySignature = "";
    let restoring = false;
    const scalar = () => !c.nodes.some((node) => node.element);
    function probeNode(node: Node): Node {
      const clone = node.cloneNode(true);
      if (clone instanceof Element) {
        for (const item of [clone, ...clone.querySelectorAll("*")])
          for (const attr of ["id", "name", "form", "for", "autofocus", "tabindex"])
            item.removeAttribute(attr);
      }
      return clone;
    }
    const wrapDecorations = (nodes: Node[]) => {
      let result = nodes;
      for (let i = c.decorations.length - 1; i >= 0; i--) {
        const tag = c.decorations[i];
        if (!tag) throw Error("typography: missing decoration");
        const element = document.createElement(tag);
        element.append(...result);
        result = [element];
      }
      return result;
    };
    let expandButton: HTMLButtonElement | undefined;
    const copyTasks = new Set<object>();
    const operationNodes = (canEllipsis: boolean, probe: boolean): Node[] => {
      const children: Node[] = [];
      if (canEllipsis && c.ellipsis?.expandable !== "false") {
        const fresh = probe || !expandButton;
        const button = probe
          ? document.createElement("button")
          : (expandButton ?? document.createElement("button"));
        if (!probe) expandButton = button;
        button.type = "button";
        button.className = [
          `${prefix}-${state.expanded ? "collapse" : "expand"}`,
          c.semantics[0]?.classNames.action ?? "",
        ]
          .filter(Boolean)
          .join(" ");
        button.dataset.antgoTypographyPart = "action";
        button.dataset.antgoTypographyPartOwner = source.id;
        button.dataset.antgoTypographyOwner = source.id;
        button.dataset.antgoTypographyAction = state.expanded ? "collapse" : "expand";
        const symbol = state.expanded ? 1 : 0;
        const symbolNodes = probe
          ? (symbols[symbol]?.map(probeNode) ?? [])
          : (symbols[symbol] ?? []);
        reconcile(button, symbolNodes);
        const label =
          symbol === 1
            ? source.dataset.antgoTypographyCollapseLabel
            : source.dataset.antgoTypographyExpandLabel;
        if (label === undefined) throw Error("typography: missing expand label");
        button.setAttribute("aria-label", label);
        if (!probe && fresh)
          button.addEventListener("click", (event) =>
            report(() => {
              const expanded = !state.expanded;
              setExpanded(expanded);
              if (c.ellipsis?.onExpand)
                context.events.emit(source, "typography.expand", c.ellipsis.onExpand, {
                  event: domSnapshot(button, event),
                  expanded,
                });
            }),
          );
        children.push(button);
      }
      for (const button of [editButton, copyButton])
        if (button) {
          if (probe) {
            const clone = probeNode(button);
            if (!(clone instanceof HTMLButtonElement))
              throw Error("typography: invalid action clone");
            children.push(clone);
          } else {
            children.push(button);
            const tooltip = button === copyButton ? copyTooltip : editTooltip;
            if (tooltip) children.push(tooltip);
          }
        }
      if (!children.length) return [];
      if (!probe && operations) {
        reconcile(operations, children);
        bindOperations();
        return [operations];
      }
      const span = document.createElement("span");
      span.className = [
        `${prefix}-actions`,
        c.placement === "start" ? `${prefix}-actions-start` : "",
        c.semantics[0]?.classNames.actions ?? "",
      ]
        .filter(Boolean)
        .join(" ");
      span.dataset.antgoTypographyPart = "actions";
      span.dataset.antgoTypographyPartOwner = source.id;
      span.append(...children);
      if (!probe) {
        operations = span;
        bindOperations();
      }
      return [span];
    };
    const compose = (nodes: unknown[], canEllipsis: boolean, probe: boolean): Node[] => {
      const visible = nodes.flatMap((value) => {
        const index = richIndex(value);
        if (index === undefined) return [document.createTextNode(String(value)) as Node];
        const actual = rich.get(index);
        if (!actual) throw Error("typography: missing rich content");
        if (!probe) return [actual];
        const alternate = bank.get(`measurement-${index}`);
        return alternate ? [...alternate.content.childNodes].map(probeNode) : [probeNode(actual)];
      });
      const aria = ariaText(c, state);
      let content: Node[] = visible;
      if (nodes.length > 0 && canEllipsis && !state.expanded && aria) {
        const span = document.createElement("span");
        span.setAttribute("aria-hidden", "true");
        span.append(...visible);
        content = [span];
      }
      const tail: Node[] = [];
      if (canEllipsis && !state.expanded) {
        const span = document.createElement("span");
        span.setAttribute("aria-hidden", "true");
        span.textContent = "...";
        tail.push(span);
      }
      if (c.ellipsis?.suffix) tail.push(document.createTextNode(c.ellipsis.suffix));
      const actions = operationNodes(canEllipsis, probe);
      return wrapDecorations(
        c.placement === "start"
          ? [...actions, ...content, ...tail]
          : [...content, ...tail, ...actions],
      );
    };
    const measure = createEllipsisMeasure(
      source,
      normal,
      (nodes, can) => compose(nodes, can, true),
      owner.signal,
    );
    owner.cleanup(measure.dispose);
    const resize = createTargetResize(normal, owner.signal, () => {
      const next = normal.offsetWidth;
      if (next !== width) {
        width = next;
        schedule();
      }
    });
    owner.cleanup(resize.dispose);
    let width = 0;
    let lastGate = flags(c, state).merged && !hoverOperations;
    const gate = ellipsisTooltip
      ? registerTooltipGate(ellipsisTooltip, {
          enabled: () => flags(c, state).merged && !hoverOperations,
        })
      : undefined;
    if (gate) owner.cleanup(gate);
    if (copyTooltip) {
      copyParent = registerTooltipParent(copyTooltip, {
        title: () => {
          const index = copied ? 1 : 0;
          const value = readComputed(c.copy?.titles[index] ?? computedValue(undefined));
          if (
            isRecord(value) &&
            value.kind === "element" &&
            value.part === "copy-tooltip" &&
            value.owner === normal.id &&
            value.index === index
          ) {
            const content = copied ? bank.get("copy-copied-tooltip") : copyTooltip;
            if (!content) throw Error("typography: missing copy tooltip template");
            return content;
          }
          if (
            value !== null &&
            value !== undefined &&
            typeof value !== "string" &&
            typeof value !== "number" &&
            typeof value !== "boolean"
          )
            throw Error("typography: invalid copy tooltip source");
          return value;
        },
      });
      owner.cleanup(copyParent.dispose);
    }
    if (inputRoot) {
      inputParent = registerInputParent(inputRoot, {
        value: () => current,
        change: (next) =>
          transact(() => {
            current = next.replace(/[\n\r]/g, "");
          }),
      });
      owner.cleanup(inputParent.dispose);
    }
    function reconcile(target: HTMLElement, nodes: Node[]) {
      for (const child of [...target.childNodes])
        if (!nodes.includes(child)) target.removeChild(child);
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        if (node && target.childNodes[i] !== node)
          target.insertBefore(node, target.childNodes[i] ?? null);
      }
    }
    function setEditing(value: boolean) {
      if (value && c.edit?.onStart)
        context.events.emit(source, "typography.editStart", c.edit.onStart, {});
      if (c.edit?.binding) context.models.write(c.edit.binding, value);
      else if (c.edit && !c.edit.controlled) state.editing = value;
    }
    function setExpanded(value: boolean) {
      if (c.ellipsis?.binding) context.models.write(c.ellipsis.binding, value);
      else if (c.ellipsis && !c.ellipsis.controlled) state.expanded = value;
    }
    function save(end: boolean) {
      if (!state.editing) return;
      const value = current.trim();
      transact(() => {
        if (c.edit?.onChange)
          context.events.emit(source, "typography.editChange", c.edit.onChange, value);
        setEditing(false);
        if (end && c.edit?.onEnd)
          context.events.emit(source, "typography.editEnd", c.edit.onEnd, {});
      });
    }
    function cancel() {
      if (!state.editing) return;
      transact(() => {
        if (c.edit?.onCancel)
          context.events.emit(source, "typography.editCancel", c.edit.onCancel, {});
        setEditing(false);
      });
    }
    const syncRoot = () => {
      const target = state.editing ? editor : normal;
      if (!target) throw Error("typography: missing active root");
      if (mountedRoot === target && target.parentNode === source.parentNode) return;
      const previous = mountedRoot;
      if (target === editor && previous === normal && !restoring) current = c.edit?.text ?? "";
      if (target === normal && previous) {
        bodySignature = "";
        measureKey = "";
        state.cut = null;
      }
      listeners?.abort();
      listeners = new AbortController();
      if (previous) {
        for (const node of previous === normal ? normalUnit : [previous])
          context.destroyOwned(node);
        for (const unlink of unlinks) unlink();
        unlinks = [];
        if (previous === normal) {
          normalBank.content.append(...normalUnit);
        } else editorBank.content.append(previous);
      }
      if (target === normal) {
        if (previous) normalBaseline();
        let anchor: Node = source;
        for (let i = normalUnit.length - 1; i >= 0; i--) {
          const node = normalUnit[i];
          if (node) {
            if (node.nextSibling !== anchor || node.parentNode !== source.parentNode)
              source.parentNode?.insertBefore(node, anchor);
            anchor = node;
          }
        }
      } else {
        if (previous) editorBaseline();
        if (target.nextSibling !== source) source.before(target);
      }
      unlinks.push(linkPortal(target, source));
      if (target === normal && ellipsisTooltip) unlinks.push(linkPortal(ellipsisTooltip, source));
      mountedRoot = target;
      if (ready) {
        for (const node of target === normal ? normalUnit : [target]) context.mountOwned(node);
      }
      bindRoot(listeners.signal);
      if (ready) {
        if (state.editing && inputRoot) {
          inputParent?.sync();
          const input = inputElement(inputRoot);
          input.focus();
          input.setSelectionRange(input.value.length, input.value.length);
        } else if (previous && editButton) editButton.focus();
      }
    };
    function bindRoot(signal: AbortSignal) {
      if (state.editing) {
        if (!inputRoot) return;
        const input = inputElement(inputRoot);
        input.addEventListener(
          "compositionstart",
          () => {
            composing = true;
          },
          { signal },
        );
        input.addEventListener(
          "compositionend",
          () => {
            composing = false;
          },
          { signal },
        );
        input.addEventListener(
          "keydown",
          (event) => {
            if (!composing && event instanceof KeyboardEvent) lastKey = event.keyCode;
          },
          { signal },
        );
        input.addEventListener(
          "keyup",
          (event) => {
            if (
              !(event instanceof KeyboardEvent) ||
              lastKey !== event.keyCode ||
              composing ||
              event.ctrlKey ||
              event.altKey ||
              event.metaKey ||
              event.shiftKey
            )
              return;
            if (event.keyCode === 13) save(true);
            else if (event.keyCode === 27) cancel();
          },
          { signal },
        );
        input.addEventListener("blur", () => save(false), { signal });
        return;
      }
      normal.addEventListener(
        "click",
        (event) => {
          report(() => {
            const iconClick = !!editButton && event.composedPath().includes(editButton);
            if (
              c.edit &&
              ((iconClick && c.edit.triggers.includes("icon")) || c.edit.triggers.includes("text"))
            ) {
              event.preventDefault();
              setEditing(true);
            }
            for (const listener of c.events)
              if (listener.type === "click" && !listener.capture) {
                if (listener.preventDefault) event.preventDefault();
                if (listener.stopPropagation) event.stopPropagation();
                context.events.emit(
                  source,
                  "dom.click.bubble",
                  listener.binding,
                  domSnapshot(normal, event),
                );
                finishStoppedNativeEvent(event);
              }
          });
        },
        { signal },
      );
      normal.addEventListener(
        "mouseenter",
        () => {
          hoverText = true;
          measureNative();
        },
        { signal },
      );
      normal.addEventListener(
        "mouseleave",
        () => {
          hoverText = false;
        },
        { signal },
      );
      mountElementDOMEvents(
        normal,
        source,
        c.events.filter((listener) => listener.type !== "click" || listener.capture),
        context,
        signal,
      );
      copyButton?.addEventListener(
        "click",
        (event) => {
          event.preventDefault();
          event.stopPropagation();
          finishStoppedNativeEvent(event);
          const task = {};
          copyTasks.add(task);
          report(() => {
            loading = true;
          });
          void (async () => {
            try {
              let text: string;
              if (c.copy?.source) {
                const resolved = await copyTextSource(c.copy.source, owner.signal);
                if (owner.signal.aborted) return;
                text = copiedText(c, resolved);
              } else text = copiedText(c);
              await copy(text, { format: c.copy?.format ?? "text/plain" });
              if (owner.signal.aborted) return;
              transact(() => {
                loading = false;
                copied = true;
                startCopyTimer(3000);
                if (c.copy?.onCopy)
                  context.events.emit(
                    source,
                    "typography.copy",
                    c.copy.onCopy,
                    domSnapshot(copyButton, event),
                  );
              });
            } catch (error) {
              if (!owner.signal.aborted) {
                report(() => {
                  loading = false;
                });
                context.report(error);
              }
            } finally {
              copyTasks.delete(task);
            }
          })();
        },
        { signal },
      );
      bindOperations();
    }
    const boundOperations = new WeakMap<HTMLElement, AbortSignal>();
    function bindOperations() {
      const signal = listeners?.signal;
      if (!operations || !signal || boundOperations.get(operations) === signal) return;
      boundOperations.set(operations, signal);
      operations.addEventListener(
        "mouseenter",
        () =>
          report(() => {
            hoverOperations = true;
            if (hoverTimer) clearTimeout(hoverTimer);
            hoverTimer = 0;
            hoverDue = 0;
          }),
        { signal },
      );
      operations.addEventListener("mouseleave", () => startHoverTimer(500), { signal });
    }
    function startHoverTimer(ms: number) {
      if (hoverTimer) clearTimeout(hoverTimer);
      hoverDue = performance.now() + ms;
      hoverTimer = window.setTimeout(() => {
        hoverTimer = 0;
        hoverDue = 0;
        report(() => {
          hoverOperations = false;
        });
      }, ms);
    }
    const paint = () => {
      actualState();
      theme();
      const previous = mountedRoot;
      syncRoot();
      const result = present(source.id, c, state);
      sheet.write(result.prepared);
      if (state.editing && editor) {
        updateClasses(editor, source.dataset.antgoTypographyEditclass ?? "", []);
        if (previous !== editor) inputParent?.sync();
      } else {
        const f = result.flags;
        updateClasses(normal, source.dataset.antgoTypographyBaseclass ?? "", [
          ...(c.ellipsis ? [`${prefix}-ellipsis`] : []),
          ...(f.single ? [`${prefix}-ellipsis-single-line`] : []),
          ...(f.multiple ? [`${prefix}-ellipsis-multiple-line`] : []),
        ]);
        if (declaredAria !== null) normal.setAttribute("aria-label", declaredAria);
        else if (result.aria !== undefined) normal.setAttribute("aria-label", result.aria);
        else normal.removeAttribute("aria-label");
        if (copyButton) {
          let mode = "ready";
          if (copied) mode = "copied";
          else if (loading && !source.hasAttribute("data-antgo-typography-custom-copy-icon"))
            mode = "loading";
          reconcile(copyButton, icons.get(mode) ?? []);
          copyButton.classList.toggle(`${prefix}-copy-success`, copied);
          const title = readComputed(c.copy?.titles[copied ? 1 : 0] ?? computedValue(undefined));
          let aria = copied
            ? source.dataset.antgoTypographyCopiedLabel
            : source.dataset.antgoTypographyCopyLabel;
          if (typeof title === "string") aria = title;
          if (aria === undefined) throw Error("typography: missing copy label");
          copyButton.setAttribute("aria-label", aria);
          copyParent?.sync();
        }
        if (scalar() || (rich.size && (!state.css || bodySignature))) {
          const f = flags(c, state),
            can = f.enabled && !state.css && state.cut !== null && state.canEllipsis,
            nodes = can && !state.expanded ? cutValues(c, state.cut ?? 0) : values(c);
          const signature = JSON.stringify([nodes, can, state.expanded, Boolean(result.aria)]);
          if (signature !== bodySignature) {
            const shown = new Set(nodes.map(richIndex));
            const activated: HTMLElement[] = [];
            for (const [index, node] of rich) {
              if (shown.has(index)) {
                if (!normal.contains(node)) activated.push(node);
              } else if (normal.contains(node)) context.destroyOwned(node);
            }
            const composed = compose(nodes, can, false);
            reconcile(normal, composed);
            if (ready) for (const node of activated) context.mountOwned(node);
            bodySignature = signature;
          }
        }
        const enabled = flags(c, state).merged && !hoverOperations;
        if (ellipsisTooltip && enabled !== lastGate) {
          lastGate = enabled;
          refreshTooltipGate(ellipsisTooltip);
        }
      }
      resize.sync(!!c.ellipsis && !state.editing);
    };
    function measureNative() {
      if (!state.editing && c.ellipsis?.tooltip && state.css) {
        const next = isEleEllipsis(normal);
        if (state.nativeEllipsis !== next)
          report(() => {
            state.nativeEllipsis = next;
          });
      }
    }
    function schedule() {
      if (!ready || owner.signal.aborted || state.editing) return;
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        report(() => {
          const css = canUseCSS(c, state) && flags(c, state).enabled;
          if (css !== state.css) {
            state.css = css;
            paint();
          }
          const f = flags(c, state),
            key = JSON.stringify([width, f.enabled, f.measure, f.rows, c.placement]);
          if (key !== measureKey) {
            measureKey = key;
            if (f.enabled && !state.css) {
              const result = measure.measure(values(c), width, f.rows);
              if (result) {
                const changed = state.canEllipsis !== result.canEllipsis;
                state.canEllipsis = result.canEllipsis;
                state.cut = result.cut;
                if (changed && c.ellipsis?.onEllipsis)
                  context.events.emit(
                    source,
                    "typography.ellipsis",
                    c.ellipsis.onEllipsis,
                    state.canEllipsis,
                  );
              } else state.cut = null;
            } else state.cut = null;
          }
          if (hoverText) measureNative();
        });
      });
    }
    function startCopyTimer(ms: number) {
      if (copyTimer) clearTimeout(copyTimer);
      copyDue = performance.now() + ms;
      copyTimer = window.setTimeout(() => {
        copyTimer = 0;
        copyDue = 0;
        report(() => {
          copied = false;
        });
      }, ms);
    }
    const snapshot = (): JSONValue => ({
      version: 1,
      state: { ...state },
      current,
      seed: c.edit?.text ?? "",
      copied,
      loading,
      copyRemaining: copyTimer ? Math.max(0, copyDue - performance.now()) : null,
      hoverOperations,
      hoverRemaining: hoverTimer ? Math.max(0, hoverDue - performance.now()) : null,
      width,
      measureKey,
      capturedAt: performance.now(),
      contentSignature: JSON.stringify([c.children, c.ellipsis ?? null, c.placement]),
      hoverText,
    });
    const restore = (raw: unknown) => {
      if (
        !isRecord(raw) ||
        raw.version !== 1 ||
        !isRecord(raw.state) ||
        typeof raw.current !== "string" ||
        typeof raw.seed !== "string" ||
        typeof raw.copied !== "boolean" ||
        typeof raw.loading !== "boolean" ||
        typeof raw.width !== "number" ||
        !Number.isFinite(raw.width) ||
        typeof raw.measureKey !== "string" ||
        typeof raw.capturedAt !== "number" ||
        !Number.isFinite(raw.capturedAt) ||
        typeof raw.contentSignature !== "string" ||
        typeof raw.hoverOperations !== "boolean" ||
        typeof raw.hoverText !== "boolean"
      )
        throw Error("typography: invalid snapshot");
      const saved = raw.state;
      for (const key of [
        "editing",
        "expanded",
        "css",
        "lineClamp",
        "textOverflow",
        "canEllipsis",
        "nativeEllipsis",
      ])
        if (typeof saved[key] !== "boolean") throw Error("typography: invalid state snapshot");
      if (
        saved.cut !== null &&
        (typeof saved.cut !== "number" || !Number.isSafeInteger(saved.cut) || saved.cut < 0)
      )
        throw Error("typography: invalid cut snapshot");
      state = {
        editing: saved.editing as boolean,
        expanded: saved.expanded as boolean,
        css: saved.css as boolean,
        lineClamp: saved.lineClamp as boolean,
        textOverflow: saved.textOverflow as boolean,
        canEllipsis: saved.canEllipsis as boolean,
        nativeEllipsis: saved.nativeEllipsis as boolean,
        cut: saved.cut as number | null,
      };
      if (!c.edit) state.editing = false;
      else if (c.edit.controlled) state.editing = c.edit.editing;
      if (!c.ellipsis) {
        state.expanded = false;
        state.css = false;
        state.canEllipsis = false;
        state.cut = null;
      } else if (c.ellipsis.controlled) state.expanded = c.ellipsis.expanded;
      current = raw.seed === (c.edit?.text ?? "") ? raw.current : (c.edit?.text ?? "");
      copied = raw.copied;
      loading = raw.loading && copyTasks.size > 0;
      hoverOperations = raw.hoverOperations;
      hoverText = raw.hoverText;
      width = raw.width;
      const same =
        raw.contentSignature === JSON.stringify([c.children, c.ellipsis ?? null, c.placement]);
      measureKey = same ? raw.measureKey : "";
      if (!same) state.cut = null;
      const elapsed = Math.max(0, performance.now() - raw.capturedAt);
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = 0;
      copyDue = 0;
      if (raw.copyRemaining !== null) {
        if (
          typeof raw.copyRemaining !== "number" ||
          !Number.isFinite(raw.copyRemaining) ||
          raw.copyRemaining < 0
        )
          throw Error("typography: invalid copy timer");
        startCopyTimer(Math.max(0, raw.copyRemaining - elapsed));
      }
      if (hoverTimer) clearTimeout(hoverTimer);
      hoverTimer = 0;
      hoverDue = 0;
      if (raw.hoverRemaining !== null) {
        if (
          typeof raw.hoverRemaining !== "number" ||
          !Number.isFinite(raw.hoverRemaining) ||
          raw.hoverRemaining < 0
        )
          throw Error("typography: invalid hover timer");
        startHoverTimer(Math.max(0, raw.hoverRemaining - elapsed));
      }
      restoring = true;
      try {
        paint();
        inputParent?.sync();
      } finally {
        restoring = false;
      }
      schedule();
    };
    function transact(action: () => void) {
      if (owner.signal.aborted) return;
      if (busy) {
        action();
        dirty = true;
        return;
      }
      const beforeRows = c.ellipsis?.rows,
        beforeEditing = state.editing,
        beforeExpanded = state.expanded;
      const saved = snapshot(),
        dom = checkpointDOM(bankContainer),
        normalDOM = checkpointDOM(normal),
        editorDOM = editor ? checkpointDOM(editor) : () => {},
        children = context.captureTree(source),
        regions = context.checkpointRegions(source),
        models = context.models.snapshot(),
        focus = captureFocus(),
        native = context.checkpointNative(),
        batch = context.models.batch(),
        publication = context.events.publication();
      busy = true;
      let undone = false;
      const undo = () => {
        if (undone) return;
        undone = true;
        const errors: unknown[] = [];
        for (const restoreState of [
          () => context.models.restore(models),
          normalDOM,
          editorDOM,
          dom,
          () => restore(saved),
          () => context.mountOwned(source),
          () => context.restoreTree(source, children),
          regions,
          () => context.models.refresh(),
          () => restoreFocus(focus),
          native,
        ])
          try {
            restoreState();
          } catch (error) {
            errors.push(error);
          }
        if (errors.length) throw new AggregateError(errors, "typography: rollback failed");
      };
      context.events.onRollback(undo);
      try {
        action();
        paint();
        batch.commit();
      } catch (error) {
        const errors: unknown[] = [error];
        for (const rollback of [() => batch.rollback(), undo, () => publication.rollback()])
          try {
            rollback();
          } catch (error) {
            errors.push(error);
          }
        dirty = false;
        throw errors.length === 1
          ? error
          : new AggregateError(errors, "typography: rollback failed");
      } finally {
        busy = false;
      }
      publication.commit();
      if (dirty) {
        dirty = false;
        paint();
      }
      if (
        beforeRows !== c.ellipsis?.rows ||
        beforeEditing !== state.editing ||
        beforeExpanded !== state.expanded
      )
        schedule();
    }
    const report = (action: () => void) => {
      try {
        transact(action);
      } catch (error) {
        context.report(error);
      }
    };
    owner.cleanup(() => {
      if (frame) cancelAnimationFrame(frame);
      if (copyTimer) clearTimeout(copyTimer);
      if (hoverTimer) clearTimeout(hoverTimer);
      listeners?.abort();
      copyTasks.clear();
      for (const unlink of unlinks) unlink();
    });
    context.themes.observe(
      source,
      () => {
        if (ready)
          report(() => {
            paint();
          });
      },
      {
        signal: owner.signal,
        tokens: ["fontSize", "lineHeight", "fontFamily", "fontWeightStrong"],
      },
    );
    if (c.edit?.binding || c.ellipsis?.binding || c.ellipsis?.rowsBinding)
      owner.cleanup(
        context.models.subscribe(() => {
          if (ready)
            report(() => {
              paint();
            });
        }, [c.edit?.binding, c.ellipsis?.binding, c.ellipsis?.rowsBinding]),
      );
    return {
      beforeMount() {
        paint();
      },
      afterMount() {
        if (ready) return;
        ready = true;
        state.lineClamp = "webkitLineClamp" in document.documentElement.style;
        state.textOverflow = "textOverflow" in document.documentElement.style;
        paint();
        if (state.editing && inputRoot) {
          inputParent?.sync();
          const input = inputElement(inputRoot);
          input.focus();
          input.setSelectionRange(input.value.length, input.value.length);
        } else {
          width = normal.offsetWidth;
          schedule();
        }
      },
      update() {
        if (ready)
          report(() => {
            paint();
          });
      },
      snapshot,
      restore,
      native: { snapshot, restore },
    };
  });
