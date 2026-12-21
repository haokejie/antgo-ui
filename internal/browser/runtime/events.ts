import { prepareCommand as prepareCalendarCommand } from "../../../components/calendar/control";
import { prepareCommand as prepareCarouselCommand } from "../../../components/carousel/control";
import { prepareCommand as prepareDatePickerCommand } from "../../../components/datepicker/control";
import { prepareListyScroll } from "../../../components/listy/control";
import { prepareCommand as prepareMessageCommand } from "../../../components/message/control";
import { prepareCommand as prepareModalServiceCommand } from "../../../components/modal/service-control";
import { prepareCommand as prepareNotificationCommand } from "../../../components/notification/control";
import { prepareSelectControl } from "../../../components/selectbox/control";
import {
  prepareCommand as prepareTableCommand,
  prepareFilterCommand as prepareTableFilterCommand,
  nativeElement as tableNativeElement,
} from "../../../components/table/control";
import { prepareTransferControl } from "../../../components/transfer/control";
import { prepareTreeScroll } from "../../../components/tree/control";
import {
  prepareUploadControl,
  prepareUploadProcess,
  prepareUploadRender,
  uploadProjection,
} from "../../../components/upload/control";
import { isUploadMutation, type UploadProjection } from "../../../components/upload/ref-client";
import {
  type Binding,
  type Command,
  type DelayedActions,
  type DevWarning,
  type Envelope,
  type FormFieldData,
  type FormHandle,
  type FormRead,
  type FormScrollOptions,
  type FormValidate,
  type JSONValue,
  type PageConfig,
  parseBinding,
  parseDelayedActions,
  parseExpression,
  parseFormCapture,
  parseFormConfig,
  parseFormFieldScroll,
  parseFormFields,
  parseFormInstanceAction,
  parseFormListOperation,
  parseFormNames,
  parseFormSync,
  parseFormValidate,
  parseModelPatch,
  parseResponse,
  parseTableRead,
  parseUploadControl,
  parseUploadRead,
  parseVariantChange,
  parseWaveConfig,
  type Response,
  type ThemeContext,
  VERSION,
} from "../generated/protocol";
import { at, type NamePath, namePath } from "../shared/binding";
import { readLayout } from "../shared/compact";
import { DevWarnings } from "../shared/dev-warning";
import { evaluateExpression, validateExpression } from "../shared/expression";
import { invokeFocusControl } from "../shared/focus-control";
import { fieldControl, fieldsValue } from "../shared/form-actions";
import { isFormRoot } from "../shared/form-boundaries";
import { formInitialFields, resetStore } from "../shared/form-initial";
import { synchronizedForm } from "../shared/form-list-render";
import {
  type QueryContext,
  queryContextFromDOM,
  queryMetadata,
  queryReset,
  queryValues,
  readQuery,
  validateQuery,
} from "../shared/form-query";
import { resetKeys } from "../shared/form-reset";
import { prepareInputControl } from "../shared/input-control";
import { prepareOTPControl } from "../shared/input-otp-cell";
import { equalJSON } from "../shared/json";
import { closestLogical, logicalContains } from "../shared/logical-tree";
import { preparePaginationResize } from "../shared/pagination-parent";
import { findDOMID } from "../shared/roots";
import { storedValue } from "../shared/sparse";
import { validateWave } from "../shared/wave-config";
import type { Resolved } from "../theme/index";
import type { PreparedThemes, ThemeGraph, Themes } from "../theme/scopes";
import { focusMounted } from "./lifecycle";
import { type Models, type ModelVersions, validateValue } from "./models";

type Channel = { sequence: number; abort?: AbortController };
export type FormActions = {
  change: (name: NamePath) => () => void;
  reset: (names?: NamePath[]) => { commit: () => void; rollback: () => void };
  resetState: (names?: NamePath[]) => { commit: () => void; rollback: () => void };
  validate: (request: FormValidate) => () => void;
  context: () => QueryContext;
  read: (query: FormRead, watch?: boolean, preserve?: boolean) => JSONValue;
  subscribe: (listener: () => void) => () => void;
  fields: (data: FormFieldData[]) => () => void;
  scroll: (name: JSONValue[], options: FormScrollOptions) => void;
  focus: (name: JSONValue[]) => void;
};
export type ResponseCommit = (
  response: Response,
  envelope: Envelope,
  versions: ModelVersions,
  current: () => boolean,
  allowed: readonly string[],
  themeVersions: Map<string, number>,
  signal: AbortSignal,
  source: ResponseSource,
) => Promise<boolean>;
export type ResponseSource = {
  root: HTMLElement;
  origin: HTMLElement | null;
  rendererRegion: string | undefined;
  waitForMutations?: boolean;
};
type DeferredDispatch = { run: () => void; cancel: () => void };
// 来源描述只用于同一次控件事件；浮层卸载不改变事件发生时的Region和Provider。
export type EventSource = Readonly<{
  owner: HTMLElement;
  generation: number;
  instance: string;
  region: string;
  revision: number;
  regions: Readonly<Record<string, number>>;
  context: ThemeContext;
}>;
type OwnedDispatch = EventSource;
type Publication = {
  jobs: DeferredDispatch[];
  autoFocus: HTMLElement[];
  explicitFocus: boolean;
  undos: (() => void)[];
};
export class Events {
  private readonly publications: Publication[] = [];
  private readonly warnings: DevWarnings;
  devWarning(
    root: Node,
    warnings: readonly DevWarning[] | undefined,
    active: () => boolean = () => true,
  ): void {
    if (!warnings?.length) return;
    const generation = this.generations.get(root) ?? 0;
    const publish = () => {
      if (active() && root.isConnected && (this.generations.get(root) ?? 0) === generation)
        this.warnings.publish(warnings);
    };
    const publication = this.publications.at(-1);
    if (publication) publication.jobs.push({ run: publish, cancel: () => {} });
    else publish();
  }
  private readonly generations = new WeakMap<Node, number>();
  // Lifecycle metadata is immediately available for rollback remounts, while
  // its previous ownership remains part of the enclosing transaction.
  onRollback(undo: () => void): void {
    this.publications.at(-1)?.undos.push(undo);
  }
  afterCommit(action: () => void): void {
    const publication = this.publications.at(-1);
    if (publication) publication.jobs.push({ run: action, cancel: () => {} });
    else action();
  }
  // Browser-generated callbacks cannot escape a transaction that later rolls back.
  publication(): { commit: () => void; rollback: () => void } {
    const entry: Publication = { jobs: [], autoFocus: [], explicitFocus: false, undos: [] };
    this.publications.push(entry);
    const close = () => {
      if (this.publications.at(-1) !== entry) throw Error("antgo: publication order mismatch");
      this.publications.pop();
    };
    return {
      commit: () => {
        close();
        const parent = this.publications.at(-1);
        if (parent) {
          parent.jobs.push(...entry.jobs);
          parent.undos.push(...entry.undos);
          parent.autoFocus.push(...entry.autoFocus);
          parent.explicitFocus ||= entry.explicitFocus;
          return;
        }
        entry.undos.length = 0;
        for (const job of entry.jobs) job.run();
        if (!entry.explicitFocus) {
          try {
            focusMounted(entry.autoFocus);
          } catch (error) {
            this.report(error);
          }
        }
      },
      rollback: () => {
        close();
        const errors: unknown[] = [];
        for (const action of [...entry.jobs.map((job) => job.cancel), ...entry.undos.reverse()]) {
          try {
            action();
          } catch (error) {
            errors.push(error);
          }
        }
        if (errors.length) throw new AggregateError(errors, "antgo: publication rollback failed");
      },
    };
  }
  autoFocus(targets: HTMLElement[]): void {
    const publication = this.publications.at(-1);
    if (publication) publication.autoFocus.push(...targets);
    else focusMounted(targets);
  }
  private explicitFocus(): void {
    const publication = this.publications.at(-1);
    if (publication) publication.explicitFocus = true;
  }

  private readonly forms = new Map<HTMLElement, FormActions>();
  private formSerial = 0;
  private readonly formMountObservers = new Set<
    (root: HTMLElement, mounted: boolean) => () => void
  >();
  mountedForms(): HTMLElement[] {
    return [...this.forms.keys()];
  }
  observeFormMounts(listener: (root: HTMLElement, mounted: boolean) => () => void): void {
    this.formMountObservers.add(listener);
  }
  formHandle(root: HTMLElement): FormHandle {
    if (!this.forms.has(root)) throw Error("form: instance is no longer mounted");
    const config = parseFormConfig(JSON.parse(root.dataset.antgoProps ?? ""));
    const token = root.dataset.antgoInstance;
    if (!token) throw Error("form: missing instance identity");
    return { form: root.id, model: config.model, token, codec: JSON.stringify(config.codec) };
  }
  private readonly formObservers = new Map<string, Set<(form: FormActions | undefined) => void>>();
  observeForm(id: string, listener: (form: FormActions | undefined) => void): () => void {
    const observers = this.formObservers.get(id) ?? new Set();
    observers.add(listener);
    this.formObservers.set(id, observers);
    listener([...this.forms].find(([root]) => root.id === id)?.[1]);
    return () => {
      observers.delete(listener);
      if (!observers.size) this.formObservers.delete(id);
    };
  }
  private readonly affixPositioners = new Map<HTMLElement, () => () => void>();
  registerAffix(root: HTMLElement, position: () => () => void): () => void {
    if (this.affixPositioners.has(root)) throw Error("affix: duplicate position owner");
    this.affixPositioners.set(root, position);
    return () => {
      this.affixPositioners.delete(root);
    };
  }
  private readonly tooltipAligners = new Map<HTMLElement, () => () => void>();
  registerTooltip(root: HTMLElement, align: () => () => void): () => void {
    if (this.tooltipAligners.has(root)) throw Error("tooltip: duplicate align owner");
    this.tooltipAligners.set(root, align);
    return () => {
      this.tooltipAligners.delete(root);
    };
  }
  registerForm(root: HTMLElement, actions: FormActions): () => void {
    if (this.forms.has(root)) throw new Error("form: duplicate mounted instance");
    const undos: (() => void)[] = [];
    root.dataset.antgoInstance ??= `${this.config.scope}-form-${++this.formSerial}`;
    try {
      for (const observer of this.formMountObservers) undos.push(observer(root, true));
      this.forms.set(root, actions);
      for (const observer of this.formObservers.get(root.id) ?? []) observer(actions);
    } catch (error) {
      this.forms.delete(root);
      delete root.dataset.antgoInstance;
      for (const undo of undos.reverse()) undo();
      throw error;
    }
    return () => {
      for (const observer of this.formMountObservers) observer(root, false);
      this.forms.delete(root);
      delete root.dataset.antgoInstance;
      for (const observer of this.formObservers.get(root.id) ?? []) observer(undefined);
    };
  }
  private form(root: HTMLElement): FormActions {
    const actions = this.forms.get(root);
    if (!actions) throw new Error("form: target is not mounted");
    return actions;
  }
  private readonly channels = new Map<string, Channel>();
  private readonly owners = new Map<HTMLElement, Set<AbortController>>();
  private readonly mutations = new Map<AbortController, HTMLElement>();
  private readonly mutationWaiters = new Set<() => void>();
  private commitResponse: ResponseCommit | undefined;
  private requestCounter = 0;
  private readonly themeIntents = new Map<string, symbol>();
  constructor(
    private readonly config: PageConfig,
    private readonly models: Models,
    private readonly report: (error: unknown) => void,
    private readonly themes: Themes,
    private readonly checkpointNative: (owners?: ReadonlySet<HTMLElement>) => () => void,
  ) {
    this.warnings = new DevWarnings(config.development ?? false);
  }
  setCommit(commit: ResponseCommit): void {
    this.commitResponse = commit;
  }
  // Renderer queries may overlap callbacks from children mounted in a portal.
  // Wake on settlement or cancellation and recheck the current logical subtree.
  pendingMutation(targets: HTMLElement[], signal: AbortSignal): Promise<void> | undefined {
    if (
      signal.aborted ||
      ![...this.mutations.values()].some((owner) =>
        targets.some((tree) => logicalContains(tree, owner)),
      )
    )
      return;
    return new Promise<void>((resolve) => {
      const wake = () => {
        this.mutationWaiters.delete(wake);
        signal.removeEventListener("abort", wake);
        resolve();
      };
      this.mutationWaiters.add(wake);
      signal.addEventListener("abort", wake, { once: true });
    });
  }
  emit(
    root: HTMLElement,
    name: string,
    binding: Binding,
    data: JSONValue,
    options?: { waitForMutations: boolean },
  ): void {
    this.dispatch(root, name, binding, data, undefined, undefined, undefined, options).catch(
      (error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) this.report(error);
      },
    );
  }
  captureSource(
    owner: HTMLElement,
    source: HTMLElement,
    targets: readonly string[] = [],
  ): EventSource {
    if (!owner.isConnected || !source.isConnected || !logicalContains(owner, source))
      throw Error("event: source must belong to its connected owner");
    const region = closestLogical<HTMLElement>(source, "[data-antgo-region]");
    const revision = region ? this.sourceRevision(region.id) : 0;
    const regions: Record<string, number> = Object.create(null);
    if (region) regions[region.id] = revision;
    // 未发生的回调可以声明当前尚未挂载的目标；只在该回调实际发布时拒绝缺失目标。
    for (const id of targets) if (findDOMID(id)) regions[id] = this.sourceRevision(id);
    return {
      owner,
      generation: this.generations.get(owner) ?? 0,
      instance: source.id,
      region: region?.id ?? "",
      revision,
      regions,
      context: structuredClone(this.themes.context(source, Object.keys(regions))),
    };
  }
  emitOwned(
    owner: HTMLElement,
    source: EventSource,
    name: string,
    rawBinding: Binding,
    data: JSONValue,
  ): void {
    if (source.owner !== owner) throw Error("event: callback owner mismatch");
    const binding = parseBinding(rawBinding),
      captured = source.context,
      regions: Record<string, number> = Object.create(null);
    if (source.region) regions[source.region] = source.revision;
    for (const id of binding.targets ?? []) {
      const revision = source.regions[id];
      if (revision === undefined) throw Error(`antgo: invalid Region ${id}`);
      regions[id] = revision;
    }
    const definitions = new Map(captured.scopes.map((scope) => [scope.id, scope])),
      included = new Set<string>(),
      context: ThemeContext = {
        scopes: [],
        revisions: Object.create(null),
        regions: Object.create(null),
        layouts: Object.create(null),
        origin: captured.origin,
        registry: captured.registry,
        ...(captured.originLayout ? { originLayout: structuredClone(captured.originLayout) } : {}),
      };
    const visit = (id: string) => {
      if (included.has(id)) return;
      const scope = definitions.get(id),
        revision = captured.revisions[id];
      if (!scope || revision === undefined) throw Error("event: incomplete source theme context");
      if (scope.parent) visit(scope.parent);
      included.add(id);
      context.scopes.push(structuredClone(scope));
      context.revisions[id] = revision;
    };
    visit(captured.origin);
    if (captured.originLayout?.tooltipProvider) visit(captured.originLayout.tooltipProvider.theme);
    for (const id of Object.keys(regions)) {
      const theme = captured.regions[id],
        layout = captured.layouts[id];
      if (!theme || !layout) throw Error("event: incomplete source Region context");
      context.regions[id] = theme;
      context.layouts[id] = structuredClone(layout);
      visit(theme);
      if (layout.tooltipProvider) visit(layout.tooltipProvider.theme);
    }
    const owned: OwnedDispatch = { ...source, context, regions };
    this.dispatch(owner, name, binding, data, undefined, () => true, owned).catch(
      (error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) this.report(error);
      },
    );
  }
  private sourceRevision(id: string): number {
    const node = findDOMID(id),
      revision = Number(node?.dataset.antgoRevision);
    if (!node || node.dataset.antgoRegion !== id || !Number.isSafeInteger(revision) || revision < 1)
      throw Error(`antgo: invalid Region ${id}`);
    return revision;
  }
  async request(
    root: HTMLElement,
    name: string,
    binding: Binding,
    data: JSONValue,
    current: () => boolean,
    requestChannel?: string,
    rendererRegion?: string,
    afterCommit?: () => void,
  ): Promise<void> {
    if (requestChannel !== undefined && (!requestChannel || requestChannel.includes("\0")))
      throw Error("event: invalid independent request channel");
    await this.dispatch(root, name, binding, data, undefined, current, undefined, {
      requestChannel,
      rendererRegion,
      afterCommit,
    });
  }
  async validate(
    root: HTMLElement,
    name: string,
    binding: Binding,
    data: JSONValue,
    signal: AbortSignal,
  ): Promise<string[]> {
    const messages = await this.dispatch(root, name, binding, data, signal);
    if (messages === undefined) throw new DOMException("Obsolete validation", "AbortError");
    return messages;
  }
  private readonly timers = new Map<HTMLElement, Map<string, Set<number>>>();
  private schedule(root: HTMLElement, name: string, steps: DelayedActions[], data: JSONValue) {
    const byEvent = this.timers.get(root) ?? new Map<string, Set<number>>();
    const active = byEvent.get(name) ?? new Set<number>();
    for (const id of active) window.clearTimeout(id);
    active.clear();
    this.timers.set(root, byEvent);
    byEvent.set(name, active);
    for (const step of steps) {
      const id = window.setTimeout(() => {
        active.delete(id);
        if (!active.size) byEvent.delete(name);
        if (!byEvent.size) this.timers.delete(root);
        if (root.isConnected)
          this.emit(root, name, { kind: "local", commands: step.commands }, data);
      }, step.delay);
      active.add(id);
    }
  }
  abort(root: HTMLElement): void {
    for (const timers of this.timers.get(root)?.values() ?? [])
      for (const id of timers) window.clearTimeout(id);
    this.timers.delete(root);
    this.generations.set(root, (this.generations.get(root) ?? 0) + 1);
    for (const controller of this.owners.get(root) ?? []) controller.abort();
    this.owners.delete(root);
    for (const key of this.channels.keys())
      if (key.startsWith(`${root.id}\0`)) this.channels.delete(key);
  }
  // An owned renderer can revoke its query without cancelling unrelated
  // business callbacks emitted by the same component.
  cancel(root: HTMLElement, name: string, requestChannel?: string): void {
    if (requestChannel !== undefined && (!requestChannel || requestChannel.includes("\0")))
      throw Error("event: invalid independent request channel");
    const baseKey = `${root.id}\0${name}`;
    const key = requestChannel === undefined ? baseKey : `${baseKey}\0${requestChannel}`;
    this.channels.get(key)?.abort?.abort();
    this.channels.delete(key);
  }
  dispose(): void {
    // Detached owners and in-flight queries may outlive their DOM until cleanup.
    this.channels.clear();
    for (const root of new Set([...this.owners.keys(), ...this.timers.keys()])) this.abort(root);
  }
  destroyTree(tree: ParentNode, retained?: ReadonlySet<HTMLElement>): void {
    for (const owner of new Set([...this.owners.keys(), ...this.timers.keys()]))
      if (!retained?.has(owner) && logicalContains(tree, owner)) this.abort(owner);
  }
  operations(
    commands: Command[],
    models: Models,
    lookup: (id: string) => HTMLElement | null,
    versions?: ModelVersions,
    baseTheme: ThemeGraph = this.themes.graph,
    themeResources: ReadonlySet<string> = this.themes.resources,
    themeVersions?: Map<string, number>,
    answers: Resolved[] = [],
    removedTrees: readonly ParentNode[] = [],
    eventData?: JSONValue,
  ): {
    theme: PreparedThemes;
    values: ReadonlyMap<string, JSONValue>;
    commit: () => void;
    rollback: () => void;
  } {
    const preview = new Map<string, JSONValue>();
    // Upload's native callbacks are projected once while commands are planned.
    // These objects exist only for this operations call, like Form queryContexts.
    const uploadPreviews = new Map<HTMLElement, UploadProjection>();
    const uploadPreview = (target: HTMLElement): UploadProjection => {
      let state = uploadPreviews.get(target);
      if (!state) {
        state = uploadProjection(target);
        uploadPreviews.set(target, state);
      }
      return state;
    };
    const projectedModels = (): Models => {
      const projected = models.preview([]);
      for (const [name, value] of preview) projected.set(name, value);
      return projected;
    };
    const uploadGuard = (state: UploadProjection, projected: Models): (() => void) => {
      const binding = state.binding,
        before = binding ? projected.get(binding.model) : undefined;
      return () => {
        state.assertCurrent();
        if (binding && !equalJSON(this.models.get(binding.model), before))
          throw Error("upload: Ref model changed during transaction planning");
      };
    };
    const queryContexts = new Map<HTMLElement, QueryContext>();
    const queryContext = (target: HTMLElement): QueryContext => {
      const config = parseFormConfig(JSON.parse(target.dataset.antgoProps ?? ""));
      let saved = queryContexts.get(target);
      if (!saved) {
        const mounted = this.forms.get(target);
        const previous = [...this.forms].find(([root]) => root.id === target.id)?.[1].context();
        if (mounted) saved = mounted.context();
        else if (target.isConnected)
          saved = { codec: config.codec, values: models.get(config.model), fields: [] };
        else saved = queryContextFromDOM(target, models.get(config.model), previous);
      }
      const current = preview.has(config.model)
        ? (preview.get(config.model) as JSONValue)
        : models.get(config.model);
      const result = queryValues(saved, current);
      queryContexts.set(target, result);
      return result;
    };
    let theme = baseTheme;
    const commits: (() => void)[] = [];
    const undos: (() => void)[] = [];
    const expand = (batch: Command[], depth = 0): Command[] => {
      if (depth > 16) throw Error("form: instance action nesting limit");
      return batch.flatMap((command) => {
        if (command.type !== "form.instance") return [command];
        const target = lookup(command.target),
          guarded = parseFormInstanceAction(command.data);
        if (
          !target ||
          target.dataset.antgoInstance !== guarded.token ||
          ![...this.forms.keys()].some(
            (node) => node.id === target.id && node.dataset.antgoInstance === guarded.token,
          )
        )
          throw Error("form: instance is no longer mounted");
        return expand(guarded.operations, depth + 1);
      });
    };
    for (const command of expand(commands)) {
      if (command.type === "form.variant") {
        const change = parseVariantChange(command.data),
          target = lookup(command.target);
        if (!target || !isFormRoot(target)) throw Error("form: invalid variant target");
        parseFormConfig(JSON.parse(target.dataset.antgoProps ?? ""));
        // Validate every affected Region before publishing any mutation.
        const frames = [...document.querySelectorAll<HTMLElement>("[data-antgo-layout]")].filter(
          (node) => {
            const frame = JSON.parse(node.dataset.antgoLayout ?? "");
            return (
              frame.formVariant?.owner === target.id ||
              frame.tooltipProvider?.formVariant?.owner === target.id
            );
          },
        );
        for (const node of frames) readLayout(node, true);
        commits.push(() => {
          const before = target.dataset.antgoProps;
          const layouts = frames.map((node) => [node, node.dataset.antgoLayout ?? ""] as const);
          undos.push(() => {
            target.dataset.antgoProps = before;
            for (const [node, value] of layouts) node.dataset.antgoLayout = value;
            this.models.refresh();
          });
          // Read again so earlier commands in the same transaction are preserved.
          const live = parseFormConfig(JSON.parse(target.dataset.antgoProps ?? ""));
          target.dataset.antgoProps = JSON.stringify({ ...live, variant: change.variant });
          for (const node of frames)
            node.dataset.antgoLayout = JSON.stringify(readLayout(node, true));
          this.models.refresh();
        });
        continue;
      }
      if (command.type === "config.variant") {
        const change = parseVariantChange(command.data);
        if (
          themeVersions?.has(command.target) &&
          themeVersions.get(command.target) !==
            this.themes.graph.records.get(command.target)?.revision
        )
          continue;
        const config = structuredClone(theme.require(command.target).definition.config);
        if (change.variant === "") delete config.variant;
        else config.variant = change.variant;
        theme = theme.configure(command.target, config);
        commits.push(() => this.models.refresh());
        continue;
      }
      if (command.type === "form.validate") {
        const request = parseFormValidate(command.data),
          target = lookup(command.target);
        if (!target || !isFormRoot(target) || target.id !== request.read.form)
          throw Error("form: invalid validation target");
        validateQuery(request.read, target);
        if (
          request.read.query.kind !== "values" ||
          request.read.query.all ||
          request.read.query.filter ||
          request.read.selectors?.length
        )
          throw Error("form: invalid validation selection");
        for (const callback of [request.onSuccess, request.onFailure])
          if (callback?.kind === "validation")
            throw Error("form: result callback cannot be a validation endpoint");
        commits.push(() => undos.push(this.form(target).validate(request)));
        continue;
      }
      if (command.type === "form.read") {
        const data = parseFormCapture(command.data),
          target = lookup(command.target);
        if (!target || !isFormRoot(target) || data.read.form !== command.target)
          throw Error("form: invalid read target");
        validateQuery(data.read, target);
        const destination = models.source({ model: data.destination, path: [] });
        if (!equalJSON(destination.codec, data.read.result))
          throw Error("form: capture result codec mismatch");
        const apply = this.models.current(data.destination, versions);
        const result = readQuery(data.read, queryContext(target));
        models.validate(data.destination, result);
        preview.set(data.destination, apply ? result : models.get(data.destination));
        commits.push(() => {
          if (apply) this.models.set(data.destination, result);
        });
        continue;
      }
      if (command.type === "affix.position") {
        const target = lookup(command.target);
        if (target?.dataset.antgoComponent !== "affix" || command.data !== null)
          throw Error("affix: invalid position target/data");
        commits.push(() => {
          const position = this.affixPositioners.get(target);
          if (!position) throw Error("affix: position owner is not mounted");
          undos.push(position());
        });
        continue;
      }
      if (command.type === "tooltip.align") {
        const target = lookup(command.target);
        if (
          !target ||
          !["tooltip", "popover"].includes(target.dataset.antgoComponent ?? "") ||
          command.data !== null
        )
          throw Error("tooltip: invalid align target/data");
        commits.push(() => {
          const align = this.tooltipAligners.get(target);
          if (!align) throw Error("tooltip: align owner is not mounted");
          undos.push(align());
        });
        continue;
      }

      if (
        command.type === "form.fields" ||
        command.type === "form.scroll" ||
        command.type === "form.focus"
      ) {
        const target = lookup(command.target);
        if (!target || !isFormRoot(target)) throw new Error("form: invalid command target");
        const config = parseFormConfig(JSON.parse(target.dataset.antgoProps ?? ""));
        if (command.type === "form.fields") {
          const data = parseFormFields(command.data).fields;
          for (const field of data) at(config.codec, undefined, namePath(field.name));
          const current = preview.has(config.model)
            ? (preview.get(config.model) as JSONValue)
            : models.get(config.model);
          const next = fieldsValue(config, current, data);
          models.validate(config.model, next);
          const apply = this.models.current(config.model, versions);
          const before = queryContext(target);
          preview.set(config.model, apply ? next : models.get(config.model));
          if (apply)
            queryContexts.set(target, queryMetadata(queryValues(before, next, true), data));
          commits.push(() => {
            if (!apply) return;
            if (data.some((field) => field.value !== undefined))
              this.models.set(config.model, next);
            undos.push(this.form(target).fields(data));
          });
        } else {
          const data =
            command.type === "form.scroll"
              ? parseFormFieldScroll(command.data)
              : { name: command.data };
          if (!Array.isArray(data.name) || !namePath(data.name).length)
            throw new Error("form: invalid focus path");
          at(config.codec, undefined, namePath(data.name));
          fieldControl(target, data.name);
          if ("options" in data && data.options.boundary && !lookup(data.options.boundary))
            throw new Error("form: scroll boundary missing");
          const name = data.name;
          commits.push(() => {
            if (command.type === "form.focus" || ("options" in data && data.options.focus))
              this.explicitFocus();
            if ("options" in data) this.form(target).scroll(name, data.options);
            else this.form(target).focus(name);
          });
        }
        continue;
      }
      if (
        command.type === "model.set" ||
        command.type === "model.update" ||
        command.type === "model.toggle" ||
        command.type === "model.patch"
      ) {
        let value: unknown = command.data;
        const previous = models.get(command.target);
        const current = preview.has(command.target)
          ? (preview.get(command.target) as JSONValue)
          : previous;
        if (command.type === "model.update") {
          const expression = parseExpression(command.data);
          validateExpression(expression, true);
          value = evaluateExpression(expression, { value: current, previous, values: eventData });
        }
        if (command.type === "model.toggle") {
          if (typeof current !== "boolean" || value !== null)
            throw new Error("antgo: invalid toggle command");
          value = !current;
        }
        if (command.type === "model.patch") {
          value = models.patched(command.target, current, parseModelPatch(command.data));
        }
        models.validate(command.target, value);
        const next = value;
        const apply = this.models.current(command.target, versions);
        const targets = [...this.forms.keys()].flatMap((root) => {
          const target = lookup(root.id);
          if (!target) return [];
          const config = parseFormConfig(JSON.parse(target.dataset.antgoProps ?? ""));
          return config.model === command.target ? [target] : [];
        });
        const patch = command.type === "model.patch" ? parseModelPatch(command.data) : undefined;
        const fields = patch?.path.length
          ? [
              {
                name: patch.path,
                value: patch.value,
                errors: { messages: [] },
                warnings: { messages: [] },
                touched: true,
              },
            ]
          : undefined;
        const before = targets.map((target) => ({ target, state: queryContext(target) }));
        preview.set(command.target, apply ? next : models.get(command.target));
        if (apply)
          for (const { target, state } of before) {
            const current = queryValues(state, next, !!fields);
            queryContexts.set(target, fields ? queryMetadata(current, fields) : current);
          }
        commits.push(() => {
          if (!apply) return;
          this.models.set(command.target, next);
          if (fields) for (const target of targets) undos.push(this.form(target).fields(fields));
        });
        continue;
      }
      if (command.type === "form.sync") {
        const target = lookup(command.target);
        if (!target || !isFormRoot(target))
          throw new Error("form: invalid synchronized render target");
        let form = parseFormConfig(JSON.parse(target.dataset.antgoProps ?? ""));
        if (command.data !== null) {
          const marker = lookup(parseFormSync(command.data).marker);
          if (!marker) throw Error("form: synchronized field marker missing");
          form = synchronizedForm(marker, target);
        }
        if (!form.onList || form.values === undefined)
          throw new Error("form: synchronized render requires a List renderer snapshot");
        models.validate(form.model, form.values);
        if (!this.models.current(form.model, versions))
          throw new DOMException("Obsolete Form render", "AbortError");
        const value = form.values;
        preview.set(form.model, value);
        commits.push(() => this.models.set(form.model, value));
        continue;
      }
      if (command.type === "form.change") {
        const target = lookup(command.target);
        if (!target || !isFormRoot(target)) throw Error("form: invalid List change target");
        const config = parseFormConfig(JSON.parse(target.dataset.antgoProps ?? ""));
        const path = namePath(command.data);
        if (!config.onList || !config.lists?.some((list) => equalJSON(list.name, path)))
          throw Error("form: unknown List change path");
        commits.push(() => {
          undos.push(this.form(target).change(path));
        });
        continue;
      }
      if (command.type === "form.list") {
        const target = lookup(command.target);
        if (!target || !isFormRoot(target)) throw new Error("form: invalid List command target");
        const config = parseFormConfig(JSON.parse(target.dataset.antgoProps ?? ""));
        if (!config.onList) throw new Error("form: List command requires a Go renderer");
        const operation = parseFormListOperation(command.data);
        if (operation.resetNames || operation.resetLists)
          throw Error("form: reset scope on non-reset List command");
        if (operation.kind === "reset") throw new Error("form: use form.reset to reset Lists");
        if (
          operation.kind !== "refresh" &&
          !(config.lists ?? []).some((list) => equalJSON(list.name, operation.name))
        )
          throw new Error("form: operation targets an unregistered List");
        if (operation.kind === "add") {
          const source = models.source({ model: config.model, path: operation.name });
          if (
            source.codec.kind !== "array" ||
            source.codec.format === "sparse" ||
            !source.codec.items ||
            operation.indexes.length > 1
          )
            throw new Error("form: invalid List add");
          validateValue(source.codec.items, operation.value);
        } else if (
          operation.value !== null ||
          (operation.kind === "move" && operation.indexes.length !== 2) ||
          (operation.kind === "refresh" && operation.indexes.length !== 0)
        )
          throw new Error("form: invalid List operation arguments");
        if (operation.kind === "remove" && operation.indexes.length === 0) continue;
        if (operation.kind === "move") {
          const [from, to] = operation.indexes;
          if (from === undefined || to === undefined) throw Error("form: invalid List move");
          const source = models.source({ model: config.model, path: operation.name });
          const length = Array.isArray(source.value) ? source.value.length : 0;
          if (from === to || from < 0 || to < 0 || from >= length || to >= length) continue;
        }
        commits.push(() =>
          target.dispatchEvent(new CustomEvent("antgo:form-list", { detail: operation })),
        );
        continue;
      }
      if (
        command.type === "form.reset" ||
        command.type === "form.reset-state" ||
        command.type === "form.submit"
      ) {
        const target = lookup(command.target);
        if (!target || !isFormRoot(target)) throw Error("form: invalid command target");
        if (command.type === "form.submit") {
          if (command.data !== null) throw Error("form: invalid submit command");
          commits.push(() => target.dispatchEvent(new Event("antgo:form-submit")));
          continue;
        }
        if (
          command.type === "form.reset-state" &&
          command.data === null &&
          !parseFormConfig(JSON.parse(target.dataset.antgoProps ?? "")).fieldRegion
        )
          throw Error("form: reset-state requires names");
        const names =
          command.data === null ? undefined : parseFormNames(command.data).paths.map(namePath);
        if (names?.length === 0) continue;
        const config = parseFormConfig(JSON.parse(target.dataset.antgoProps ?? ""));
        if (names)
          for (const path of names) {
            if (!path.length) throw Error("form: empty reset path");
            at(config.codec, undefined, path);
          }
        const current = preview.has(config.model)
          ? (preview.get(config.model) as JSONValue)
          : models.get(config.model);
        const stateOnly = command.type === "form.reset-state";
        const next = stateOnly
          ? current
          : resetStore(models, config, formInitialFields(target, config), names, current);
        models.validate(config.model, next);
        const apply = this.models.current(config.model, versions);
        // List structure resets remain asynchronous until the Go response commits.
        if (config.onList && !stateOnly) {
          commits.push(() => {
            if (!apply) return;
            const action = this.form(target).reset(names);
            undos.push(action.rollback);
            action.commit();
          });
          continue;
        }
        const before = queryContext(target),
          keys = resetKeys(target, before.fields, names);
        if (apply) {
          preview.set(config.model, next);
          queryContexts.set(target, queryReset(before, next, keys));
        }
        commits.push(() => {
          if (!apply) return;
          if (!stateOnly) this.models.set(config.model, next);
          const action = this.form(target).resetState(names);
          undos.push(action.rollback);
          action.commit();
        });
        continue;
      }
      if (command.type === "input.otp-control") {
        const target = lookup(command.target);
        if (!target) throw Error("OTP: Ref target is missing");
        const control = prepareOTPControl(target, command.data, () => this.explicitFocus());
        commits.push(() => {
          undos.push(control.rollback);
          control.commit();
        });
        continue;
      }
      if (command.type === "pagination.resize") {
        const target = lookup(command.target);
        if (!target) throw Error("pagination: missing size changer owner");
        commits.push(preparePaginationResize(target, command.data));
        continue;
      }
      if (command.type === "select.control") {
        const target = lookup(command.target);
        if (!target) throw Error("selectbox: Ref target is missing");
        const control = prepareSelectControl(target, command.data, () => this.explicitFocus());
        commits.push(() => {
          undos.push(control.rollback);
          control.commit();
        });
        continue;
      }
      if (command.type === "listy.scroll") {
        const target = lookup(command.target);
        if (!target) throw Error("listy: Ref target is missing");
        const control = prepareListyScroll(target, command.data);
        commits.push(() => {
          undos.push(control.rollback);
          control.commit();
        });
        continue;
      }
      if (command.type === "table.control") {
        const target = lookup(command.target);
        if (!target) throw Error("table: Ref target is missing");
        const control = prepareTableCommand(target, command.data);
        commits.push(() => {
          undos.push(control.rollback);
          control.commit();
        });
        continue;
      }
      if (command.type === "table.filter") {
        const target = lookup(command.target);
        if (!target) throw Error("table: filter target is missing");
        const control = prepareTableFilterCommand(target, command.data);
        commits.push(() => {
          undos.push(control.rollback);
          control.commit();
        });
        continue;
      }
      if (command.type === "table.read") {
        const target = lookup(command.target),
          data = parseTableRead(command.data);
        if (!target) throw Error("table: read target is missing");
        const destination = models.source({ model: data.destination, path: [] });
        if (!equalJSON(destination.codec, data.result))
          throw Error("table: capture result codec mismatch");
        const result = storedValue(data.result, tableNativeElement(target));
        models.validate(data.destination, result);
        const apply = this.models.current(data.destination, versions);
        preview.set(data.destination, apply ? result : models.get(data.destination));
        commits.push(() => {
          if (lookup(command.target) !== target)
            throw Error("table: read target changed before commit");
          tableNativeElement(target);
          if (apply) this.models.set(data.destination, result);
        });
        continue;
      }
      if (command.type === "tree.scroll") {
        const target = lookup(command.target);
        if (!target) throw Error("tree: Ref target is missing");
        const control = prepareTreeScroll(target, command.data);
        commits.push(() => {
          undos.push(control.rollback);
          control.commit();
        });
        continue;
      }
      if (command.type === "input.control") {
        const target = lookup(command.target);
        if (!target) throw Error("input: Ref target is missing");
        const control = prepareInputControl(target, command.data, () => this.explicitFocus());
        commits.push(() => {
          undos.push(control.rollback);
          control.commit();
        });
        continue;
      }
      if (command.type === "upload.control") {
        const target = lookup(command.target);
        if (!target) throw Error("upload: Ref target is missing");
        const data = parseUploadControl(command.data);
        if (isUploadMutation(data)) {
          const state = uploadPreview(target),
            binding = state.binding;
          if (binding && !this.models.current(binding.model, versions)) continue;
          const projected = projectedModels(),
            guard = uploadGuard(state, projected),
            change = state.prepare(data, projected);
          if (binding) preview.set(binding.model, projected.get(binding.model));
          commits.push(() => {
            guard();
            undos.push(change.rollback);
            change.commit();
          });
          continue;
        }
        const change = prepareUploadControl(target, command.data, (action) =>
          this.afterCommit(action),
        );
        commits.push(() => {
          undos.push(change.rollback);
          change.commit();
        });
        continue;
      }
      if (command.type === "upload.read") {
        const target = lookup(command.target),
          data = parseUploadRead(command.data);
        if (!target) throw Error("upload: read target is missing");
        const state = uploadPreview(target),
          projected = projectedModels(),
          guard = uploadGuard(state, projected),
          destination = models.source({ model: data.destination, path: [] });
        if (!equalJSON(destination.codec, data.result))
          throw Error("upload: capture result codec mismatch");
        const result = storedValue(data.result, state.read(data.query, projected));
        models.validate(data.destination, result);
        const apply = this.models.current(data.destination, versions);
        preview.set(data.destination, apply ? result : models.get(data.destination));
        commits.push(() => {
          guard();
          if (apply) this.models.set(data.destination, result);
        });
        continue;
      }
      if (command.type === "upload.process") {
        const target = lookup(command.target);
        if (!target) throw Error("upload: Processor target is missing");
        const change = prepareUploadProcess(target, command.data, (action) =>
          this.afterCommit(action),
        );
        commits.push(() => {
          undos.push(change.rollback);
          change.commit();
        });
        continue;
      }
      if (command.type === "upload.render") {
        const target = lookup(command.target);
        if (!target) throw Error("upload: Renderer target is missing");
        const change = prepareUploadRender(target, command.data);
        commits.push(() => {
          undos.push(change.rollback);
          change.commit();
        });
        continue;
      }
      if (command.type === "component.focus" || command.type === "component.blur") {
        const target = lookup(command.target);
        if (!target || command.data !== null) throw new Error("antgo: invalid focus command");
        commits.push(() => {
          this.explicitFocus();
          const action = command.type === "component.blur" ? "blur" : "focus";
          if (!invokeFocusControl(target, action)) target[action]();
        });
        continue;
      }
      if (command.type === "transfer.control") {
        const target = lookup(command.target);
        if (target?.dataset.antgoComponent !== "transfer")
          throw Error("transfer: Ref target is missing");
        const change = prepareTransferControl(target, command.data);
        commits.push(() => {
          undos.push(change.rollback);
          change.commit();
        });
        continue;
      }
      if (command.type === "datepicker.control") {
        const target = lookup(command.target);
        if (target?.dataset.antgoComponent !== "datepicker")
          throw Error("datepicker: control target is missing");
        const change = prepareDatePickerCommand(target, command.data);
        commits.push(() => {
          if (
            command.data &&
            typeof command.data === "object" &&
            !Array.isArray(command.data) &&
            (command.data.action === "focus" || command.data.action === "blur")
          )
            this.explicitFocus();
          undos.push(change.rollback);
          change.commit();
        });
        continue;
      }
      if (command.type === "calendar.control") {
        const target = lookup(command.target);
        if (target?.dataset.antgoComponent !== "calendar")
          throw Error("calendar: control target is missing");
        const change = prepareCalendarCommand(target, command.data);
        commits.push(() => {
          undos.push(change.rollback);
          change.commit();
        });
        continue;
      }
      if (command.type === "carousel.control") {
        const target = lookup(command.target);
        if (target?.dataset.antgoComponent !== "carousel")
          throw Error("carousel: Ref target is missing");
        const change = prepareCarouselCommand(target, command.data);
        commits.push(() => {
          undos.push(change.rollback);
          change.commit();
        });
        continue;
      }
      if (command.type.startsWith("notification.")) {
        const target = lookup(command.target);
        if (target?.dataset.antgoComponent !== "notification")
          throw Error("notification: Holder target is missing");
        const change = prepareNotificationCommand(target, command.type, command.data);
        commits.push(() => {
          undos.push(change.rollback);
          change.commit();
        });
        continue;
      }
      if (command.type.startsWith("modal.service.")) {
        const target = lookup(command.target);
        if (target?.dataset.antgoComponent !== "modal-service")
          throw Error("modal: service Holder target is missing");
        const change = prepareModalServiceCommand(target, command.type, command.data);
        commits.push(() => {
          undos.push(change.rollback);
          change.commit();
        });
        continue;
      }
      if (command.type.startsWith("message.")) {
        const target = lookup(command.target);
        if (target?.dataset.antgoComponent !== "message")
          throw Error("message: Holder target is missing");
        const change = prepareMessageCommand(target, command.type, command.data);
        commits.push(() => {
          undos.push(change.rollback);
          change.commit();
        });
        continue;
      }
      if (command.type === "wave.set") {
        const wave = parseWaveConfig(command.data);
        validateWave(wave);
        if (
          themeVersions?.has(command.target) &&
          themeVersions.get(command.target) !==
            this.themes.graph.records.get(command.target)?.revision
        )
          continue;
        theme = theme.wave(command.target, wave);
        continue;
      }
      if (
        command.type === "theme.set" ||
        command.type === "theme.token" ||
        command.type === "theme.apply"
      ) {
        theme = this.themes.command(
          theme,
          command,
          (name) => (preview.has(name) ? (preview.get(name) as JSONValue) : models.get(name)),
          themeVersions,
          answers,
        );
        continue;
      }
      throw new Error("antgo: unknown command");
    }
    if (
      theme !== this.themes.graph &&
      [...theme.records.values()].some((record) => record.bindings)
    ) {
      theme = theme.withBindings(preview.size ? projectedModels() : models);
    }
    return {
      theme: this.themes.prepare(theme, themeResources, removedTrees),
      values: preview,
      commit: () => {
        this.models.withResponse(versions, () => {
          for (const commit of commits) commit();
        });
      },
      rollback: () => {
        for (const undo of undos.reverse()) undo();
      },
    };
  }
  private async dispatch(
    root: HTMLElement,
    name: string,
    rawBinding: Binding,
    data: JSONValue,
    validationSignal?: AbortSignal,
    guard: () => boolean = () => true,
    ownedSource?: OwnedDispatch,
    options?: {
      requestChannel?: string | undefined;
      rendererRegion?: string | undefined;
      afterCommit?: (() => void) | undefined;
      waitForMutations?: boolean;
    },
  ): Promise<string[] | undefined> {
    if (
      ownedSource &&
      (!root.isConnected || (this.generations.get(root) ?? 0) !== ownedSource.generation)
    )
      throw new DOMException("Obsolete callback owner", "AbortError");
    const publication = this.publications.at(-1);
    if (publication) {
      const generation = ownedSource?.generation ?? this.generations.get(root) ?? 0;
      const payload = structuredClone(data);
      return new Promise((resolve, reject) => {
        const cancel = () => reject(new DOMException("Rolled back callback", "AbortError"));
        publication.jobs.push({
          cancel,
          run: () => {
            if (
              !root.isConnected ||
              (this.generations.get(root) ?? 0) !== generation ||
              validationSignal?.aborted ||
              !guard()
            ) {
              cancel();
              return;
            }
            this.dispatch(
              root,
              name,
              rawBinding,
              payload,
              validationSignal,
              guard,
              ownedSource,
              options,
            ).then(resolve, reject);
          },
        });
      });
    }
    const binding = parseBinding(rawBinding);
    if (validationSignal && (binding.kind !== "validation" || binding.targets?.length))
      throw new Error("form: expected a validation endpoint without Region targets");
    if (binding.kind === "local") {
      if (
        binding.path !== undefined ||
        binding.schema !== undefined ||
        binding.targets !== undefined ||
        !binding.commands.length
      )
        throw new Error("antgo: malformed local binding");
      const steps: DelayedActions[] = [];
      const immediate = binding.commands.filter((command) => {
        if (command.type !== "event.after") return true;
        const step = parseDelayedActions(command.data);
        if (
          command.target !== "" ||
          step.delay < 1 ||
          step.delay > 2147483647 ||
          !step.commands.length ||
          step.commands.some((c) => c.type === "event.after")
        )
          throw Error("event: invalid delayed action");
        steps.push(step);
        return false;
      });
      const ticket = Symbol("theme intent");
      const targets = new Map(
        binding.commands
          .filter(
            (command) =>
              command.type.startsWith("theme.") ||
              command.type === "wave.set" ||
              command.type === "config.variant",
          )
          .map((command) => [command.target, this.themes.lifetime(command.target)]),
      );
      for (const id of targets.keys()) this.themeIntents.set(id, ticket);
      const controller = new AbortController();
      const versions = this.models.snapshotVersions();
      const owned = this.owners.get(root) ?? new Set<AbortController>();
      this.owners.set(root, owned);
      owned.add(controller);
      const current = () =>
        root.isConnected &&
        !controller.signal.aborted &&
        (ownedSource === undefined ||
          ((this.generations.get(root) ?? 0) === ownedSource.generation && guard())) &&
        [...targets].every(
          ([id, lifetime]) =>
            this.themeIntents.get(id) === ticket && this.themes.lifetime(id) === lifetime,
        );
      try {
        await this.themes.computer.settle(
          (answers) => {
            const plan = this.operations(
              immediate,
              this.models,
              (id) => findDOMID(id),
              versions,
              this.themes.graph,
              this.themes.resources,
              undefined,
              answers,
              [],
              data,
            );
            const previousModels = this.models.snapshot();
            const previousTheme = this.themes.snapshot();
            const modelOnly = immediate.every(
              ({ type }) =>
                type === "model.set" || type === "model.update" || type === "model.toggle",
            );
            const owners = modelOnly ? this.models.nativeOwners(plan.values.keys()) : undefined;
            const restoreNative = owners?.size === 0 ? undefined : this.checkpointNative(owners);
            const batch = this.models.batch();
            const publication = this.publication();
            try {
              this.themes.install(plan.theme);
              plan.commit();
              batch.commit();
              // Model-only updates already refresh subscribers. Reapplying every
              // theme in the document on each input or drag is unnecessary.
              if (
                plan.theme.graph !== previousTheme.graph ||
                immediate.some((command) => !command.type.startsWith("model."))
              )
                this.themes.publish(previousTheme.graph);
            } catch (error) {
              const errors: unknown[] = [error];
              try {
                this.themes.restore(previousTheme);
                this.models.restore(previousModels);
                batch.rollback();
                this.models.refresh();
                plan.rollback();
              } catch (rollback) {
                errors.push(rollback);
              } finally {
                for (const restore of [
                  () => publication.rollback(),
                  () => this.themes.restoreStyleOrder(previousTheme.order),
                  () => restoreNative?.(),
                ]) {
                  try {
                    restore();
                  } catch (rollback) {
                    errors.push(rollback);
                  }
                }
              }
              if (errors.length > 1)
                throw new AggregateError(errors, "antgo: local action and rollback failed");
              throw error;
            }
            publication.commit();
            if (steps.length && current()) this.schedule(root, name, steps, data);
          },
          current,
          controller.signal,
        );
      } finally {
        owned.delete(controller);
        if (!owned.size) this.owners.delete(root);
        for (const id of targets.keys())
          if (this.themeIntents.get(id) === ticket) this.themeIntents.delete(id);
      }
      return;
    }
    if (!binding.path || !binding.schema || binding.commands.length)
      throw new Error("antgo: malformed endpoint binding");
    const url = new URL(binding.path, location.href);
    if (
      url.origin !== location.origin ||
      !binding.path.startsWith("/") ||
      binding.path.startsWith("//")
    )
      throw new Error("antgo: cross-origin event endpoint");
    const origin =
      ownedSource === undefined ? closestLogical<HTMLElement>(root, "[data-antgo-region]") : null;
    const regions: Record<string, number> = Object.assign(
      Object.create(null),
      ownedSource?.regions,
    );
    const readRegion = (id: string): number => {
      const node = findDOMID(id);
      const revision = Number(node?.dataset.antgoRevision);
      if (
        !node ||
        node.dataset.antgoRegion !== id ||
        !Number.isSafeInteger(revision) ||
        revision < 1
      )
        throw new Error(`antgo: invalid Region ${id}`);
      return revision;
    };
    if (ownedSource === undefined) {
      if (origin) regions[origin.id] = readRegion(origin.id);
      for (const target of binding.targets ?? []) regions[target] = readRegion(target);
    }
    const baseKey =
      ownedSource === undefined
        ? `${root.id}\0${name}`
        : `${root.id}\0${ownedSource.instance}\0${name}`;
    const requestChannel = options?.requestChannel;
    const key = requestChannel === undefined ? baseKey : `${baseKey}\0${requestChannel}`;
    // Validation attempts own their cancellation signal. Parallel validateOnly
    // must not replace a visible validator sharing the same field/rule channel.
    const channel: Channel = validationSignal
      ? { sequence: 0 }
      : (this.channels.get(key) ?? { sequence: 0 });
    channel.sequence++;
    if (binding.kind !== "mutation") channel.abort?.abort();
    const controller = new AbortController();
    channel.abort = controller;
    if (!validationSignal) this.channels.set(key, channel);
    const cancel = () => controller.abort();
    validationSignal?.addEventListener("abort", cancel, { once: true });
    if (validationSignal?.aborted) controller.abort();
    let owned = this.owners.get(root);
    if (!owned) {
      owned = new Set();
      this.owners.set(root, owned);
    }
    owned.add(controller);
    this.requestCounter++;
    const versions = this.models.snapshotVersions(this.requestCounter);
    const themeVersions = this.themes.versions();
    const envelope: Envelope = {
      protocol: VERSION,
      build: this.config.build,
      scope: this.config.scope,
      request: `${this.config.scope}-request-${this.requestCounter}`,
      instance: ownedSource?.instance ?? root.id,
      event: name,
      region: ownedSource?.region ?? origin?.id ?? "",
      revision: ownedSource?.revision ?? (origin ? (regions[origin.id] as number) : 0),
      regions,
      sequence: channel.sequence,
      schema: binding.schema,
      data,
      context: ownedSource?.context ?? this.themes.context(root, Object.keys(regions)),
    };
    try {
      if (binding.kind === "mutation") this.mutations.set(controller, root);
      const response = await fetch(url, {
        method: "POST",
        credentials: this.config.transport.credentials,
        headers: { ...this.config.transport.headers, "Content-Type": "application/json" },
        body: JSON.stringify(envelope),
        signal: controller.signal,
      });
      if (!response.ok)
        throw new Error(
          `antgo: event request failed (${response.status}): ${await response.text()}`,
        );
      const result = parseResponse(await response.json());
      if (
        result.protocol !== VERSION ||
        result.build !== envelope.build ||
        result.scope !== envelope.scope ||
        result.request !== envelope.request ||
        result.region !== envelope.region ||
        result.revision !== envelope.revision ||
        result.sequence !== envelope.sequence
      )
        throw new Error("antgo: event response identity mismatch");
      if (result.outcome !== "ok")
        throw new Error(result.error ?? `antgo: event ${result.outcome}`);
      const current = () =>
        root.isConnected &&
        !controller.signal.aborted &&
        (ownedSource === undefined ||
          (this.generations.get(root) ?? 0) === ownedSource.generation) &&
        channel.sequence === envelope.sequence &&
        guard();
      if (!current()) return;
      if (validationSignal) {
        if (
          !result.validation ||
          result.operations.length ||
          result.fragments.length ||
          result.resources.length
        )
          throw new Error("form: validation response must contain only messages");
        return result.validation.errors;
      }
      if (result.validation)
        throw new Error("antgo: validation result requires a validation caller");
      if (!this.commitResponse) throw new Error("antgo: response transaction is not configured");
      // 响应沿存活 owner 提交；反馈实例使用各自 Holder 的配置上下文。
      const committed = await this.commitResponse(
        result,
        envelope,
        versions,
        current,
        binding.targets ?? [],
        themeVersions,
        controller.signal,
        {
          root,
          origin,
          rendererRegion: options?.rendererRegion,
          waitForMutations: binding.kind === "query" && options?.waitForMutations === true,
        },
      );
      if (!committed) return;
      options?.afterCommit?.();
      document.dispatchEvent(
        new CustomEvent("antgo:event-complete", {
          detail: { request: envelope.request, sequence: envelope.sequence },
        }),
      );
    } finally {
      if (this.mutations.delete(controller)) for (const wake of this.mutationWaiters) wake();
      validationSignal?.removeEventListener("abort", cancel);
      owned.delete(controller);
      if (owned.size === 0) this.owners.delete(root);
      if (channel.abort === controller) delete channel.abort;
      if (
        requestChannel !== undefined &&
        this.channels.get(key) === channel &&
        channel.abort === undefined
      )
        this.channels.delete(key);
    }
  }
}
