// Presentation state from @rc-component/trigger 3.10.1 UniqueProvider/useTargetState.
// Trigger/model state stays in the existing component and Models store.
import { parseTooltipConfig, type TooltipConfig } from "../../internal/browser/generated/protocol";
import { isRecord } from "../../internal/browser/shared/schema";

export type UniqueParticipant<T> = {
  id: string;
  readonly instance: string;
  root: HTMLElement;
  live: () => boolean;
  active: () => boolean;
  capture: () => UniqueRequest;
  dispose: () => void;
  discard: () => void;
  reparent: () => void;
  resume: () => void;
  restoreOwned: (
    saved: Map<string, import("../../internal/browser/runtime/lifecycle").InstanceSnapshot>,
  ) => void;
  take: () => T | undefined;
  show: (transfer: T | undefined, enter: boolean, title: UniqueRequest) => void;
  hide: () => void;
  checkpoint: () => () => void;
  run: (action: () => void) => void;
};
export type UniqueRequest = {
  html: string;
  text: string | null;
  props: TooltipConfig;
  semanticKey: "open" | "closed";
  theme: string;
  cssVar: string;
  cssPrefix: string;
  motion: boolean;
  arrow: number;
  radius: number;
  margin: number;
};
export function validRequest(value: unknown): value is UniqueRequest {
  const valid =
    isRecord(value) &&
    typeof value.html === "string" &&
    (value.text === null || typeof value.text === "string") &&
    isRecord(value.props) &&
    (value.semanticKey === "open" || value.semanticKey === "closed") &&
    typeof value.theme === "string" &&
    typeof value.cssVar === "string" &&
    typeof value.cssPrefix === "string" &&
    typeof value.motion === "boolean" &&
    [value.arrow, value.radius, value.margin].every(
      (n) => typeof n === "number" && Number.isFinite(n),
    );
  if (!valid || !isRecord(value)) return false;
  parseTooltipConfig(value.props);
  return true;
}
type PendingOptions = { id: string; instance: string; title: UniqueRequest };
function validOptions(value: unknown): value is PendingOptions {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.instance === "string" &&
    !!value.instance &&
    validRequest(value.title)
  );
}
export type UniqueState = {
  owner: string;
  ownerInstance: string;
  pending: PendingOptions | null;
  latest: string;
  latestInstance: string;
  latestOpen: boolean;
  open: boolean;
  animating: boolean;
  delay: {
    id: string;
    instance: string;
    show: boolean;
    remaining: number;
    options: PendingOptions | null;
  } | null;
};
export class UniqueGroup<T> {
  constructor(
    private readonly retire: (dispose: () => void) => void,
    private readonly rollback: (undo: () => void) => void,
  ) {}
  private provider: { root: HTMLElement; live: () => boolean } | undefined;
  get providerRoot(): HTMLElement | undefined {
    return this.provider?.root;
  }
  bindProvider(root: HTMLElement, live: () => boolean): () => void {
    if (this.provider?.live()) throw Error("tooltip: duplicate Unique Provider");
    const provider = { root, live };
    const previous = this.provider;
    this.provider = provider;
    this.rollback(() => {
      // Recovery may already have mounted a fresh controller for the old node.
      if (this.provider === provider && !provider.live()) {
        this.provider = previous;
        this.current?.reparent();
      }
    });
    try {
      this.current?.reparent();
    } catch (error) {
      this.provider = previous;
      this.current?.reparent();
      throw error;
    }
    return () => {
      this.retire(() => {
        if (this.provider !== provider) return;
        this.provider = undefined;
        this.reset();
      });
    };
  }
  resume(): void {
    this.current?.resume();
  }
  restoreOwned(
    saved: Map<string, import("../../internal/browser/runtime/lifecycle").InstanceSnapshot>,
  ): void {
    this.current?.restoreOwned(saved);
  }
  reset(): void {
    this.cancelDelay();
    const participants = new Set([this.current, ...this.retained.values()]);
    this.pending = null;
    this.retained.clear();
    this.current = undefined;
    this.owner = "";
    this.latest = "";
    this.latestValue = false;
    this.latestSource = undefined;
    this.open = false;
    this.animating = false;
    const errors: unknown[] = [];
    for (const member of participants) {
      if (!member) continue;
      for (const action of [member.discard, () => this.retire(member.dispose)]) {
        try {
          action();
        } catch (error) {
          errors.push(error);
        }
      }
    }
    if (errors.length)
      throw new AggregateError(errors, "tooltip: Provider presentation cleanup failed");
  }
  readonly members = new Map<string, UniqueParticipant<T>>();
  private readonly retained = new Map<string, UniqueParticipant<T>>();
  private owner = "";
  private pending: PendingOptions | null = null;
  private current: UniqueParticipant<T> | undefined;
  private latest = "";
  private latestValue = false;
  private latestSource: UniqueParticipant<T> | undefined;
  private open = false;
  private animating = false;
  private delayed:
    | {
        id: string;
        instance: string;
        show: boolean;
        deadline: number;
        options: PendingOptions | null;
      }
    | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  owns(root: HTMLElement): boolean {
    return this.current?.root === root;
  }
  keeps(root: HTMLElement): boolean {
    return (
      this.owns(root) ||
      this.pending?.instance === root.dataset.antgoInstance ||
      this.delayed?.options?.instance === root.dataset.antgoInstance
    );
  }
  private participant(id: string, instance: string): UniqueParticipant<T> | undefined {
    const live = this.members.get(id);
    if (live?.instance === instance) return live;
    return this.retained.get(instance);
  }
  private latestIsOpen(): boolean {
    return this.latestSource ? this.latestSource.active() : this.latestValue;
  }
  private sweep(): void {
    const referenced = new Set([
      this.current?.instance,
      this.pending?.instance,
      this.delayed?.options?.instance,
    ]);
    for (const [instance, participant] of this.retained) {
      if (referenced.has(instance)) continue;
      if (this.latestSource === participant) {
        this.latestValue = participant.active();
        this.latestSource = undefined;
      }
      this.retained.delete(instance);
      this.retire(participant.dispose);
    }
  }

  register(member: UniqueParticipant<T>): (retain?: boolean) => void {
    if (this.members.has(member.id)) throw Error("tooltip: duplicate Unique participant");
    const previous = this.retained.get(member.instance);
    if (previous && previous !== this.current) {
      this.retained.delete(member.instance);
      this.retire(previous.dispose);
    }
    this.members.set(member.id, member);
    if (this.latestSource?.instance === member.instance) this.latestSource = member;
    return (retain = false) => {
      if (this.members.get(member.id) !== member) return;
      this.members.delete(member.id);
      if (retain) this.retained.set(member.instance, member);
      if (!retain && this.delayed?.show && this.delayed.instance === member.instance)
        this.cancelDelay();
      if (!retain && this.pending?.instance === member.instance) this.pending = null;
      if (!retain && this.latestSource === member) {
        this.latestValue = member.active();
        this.latestSource = undefined;
      }
      if (this.current === member && !retain) {
        this.owner = "";
        this.current = undefined;
        this.open = false;
        this.animating = false;
      }
    };
  }
  private cancelDelay(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.delayed = undefined;
  }
  request(
    id: string,
    show: boolean,
    delay: number,
    defer = false,
    cached?: PendingOptions | null,
  ): void {
    if (!this.provider) throw Error("tooltip: missing Unique Provider");
    this.cancelDelay();
    const participant = cached
        ? this.participant(cached.id, cached.instance)
        : this.members.get(id),
      options =
        cached ??
        (show && participant
          ? { id, instance: participant.instance, title: participant.capture() }
          : null);
    if (show) {
      this.latest = id;
      this.latestSource = participant;
      this.latestValue = participant ? participant.active() : false;
    }
    const apply = () => {
      this.timer = undefined;
      this.delayed = undefined;
      if (show && options) this.show(options);
      else if (!this.latestIsOpen()) {
        this.pending = null;
        this.open = false;
        this.current?.hide();
      }
      this.sweep();
    };
    if (delay === 0 && !defer) apply();
    else {
      this.delayed = {
        id,
        instance: participant?.instance ?? "",
        show,
        deadline: performance.now() + delay,
        options,
      };
      this.timer = setTimeout(() => {
        // This request has fired. Consume it before the presentation transaction
        // captures rollback state; a failed admission must not replay an expired
        // timer indefinitely.
        this.timer = undefined;
        this.delayed = undefined;
        const runner =
          this.current ?? (options ? this.participant(options.id, options.instance) : undefined);
        if (runner) runner.run(apply);
        else if (!options && !this.open)
          apply(); // Empty-group hide updates metadata only.
        else throw Error("tooltip: delayed presentation has no owner");
      }, delay);
    }
    this.sweep();
  }
  private show(options: PendingOptions): void {
    const { id } = options;
    const next = this.participant(id, options.instance);
    if (!next) return;
    if (this.animating && this.open) {
      this.pending = options;
      this.sweep();
      return;
    }
    const enter = !this.open,
      previous = this.current,
      transfer = previous && previous !== next ? previous.take() : undefined;
    this.owner = id;
    this.current = next;
    if (previous && previous !== next) this.retained.delete(previous.instance);
    this.pending = null;
    this.open = true;
    if (enter) this.animating = true;
    next.show(transfer, enter, options.title);
    this.sweep();
  }
  complete(id: string, instance: string, visible: boolean): void {
    if (id !== this.owner || instance !== this.current?.instance) return;
    this.animating = false;
    const pending = this.pending;
    this.pending = null;
    if (visible && pending) this.show(pending);
    this.sweep();
  }
  snapshot(): UniqueState {
    return {
      owner: this.owner,
      ownerInstance: this.current?.instance ?? "",
      pending: this.pending,
      latest: this.latest,
      latestInstance: this.latestSource?.instance ?? "",
      latestOpen: this.latestIsOpen(),
      open: this.open,
      animating: this.animating,
      delay: this.delayed
        ? {
            id: this.delayed.id,
            instance: this.delayed.instance,
            show: this.delayed.show,
            remaining: Math.max(0, this.delayed.deadline - performance.now()),
            options: this.delayed.options,
          }
        : null,
    };
  }
  restore(value: unknown): void {
    if (
      !isRecord(value) ||
      ![value.owner, value.ownerInstance, value.latest, value.latestInstance].every(
        (id) => typeof id === "string",
      ) ||
      typeof value.latestOpen !== "boolean" ||
      (value.pending !== null && !validOptions(value.pending)) ||
      typeof value.open !== "boolean" ||
      typeof value.animating !== "boolean" ||
      (value.delay !== null &&
        (!isRecord(value.delay) ||
          typeof value.delay.id !== "string" ||
          typeof value.delay.instance !== "string" ||
          typeof value.delay.show !== "boolean" ||
          (value.delay.options !== null && !validOptions(value.delay.options)) ||
          typeof value.delay.remaining !== "number" ||
          !Number.isFinite(value.delay.remaining) ||
          value.delay.remaining < 0))
    )
      throw Error("tooltip: invalid Unique snapshot");
    const saved = value as UniqueState;
    this.cancelDelay();
    this.owner = saved.owner;
    this.current =
      this.participant(saved.owner, saved.ownerInstance) ??
      (this.current?.instance === saved.ownerInstance ? this.current : undefined);
    this.pending = saved.pending;
    this.latest = saved.latest;
    this.latestSource = saved.latestInstance
      ? this.participant(saved.latest, saved.latestInstance)
      : undefined;
    this.latestValue = saved.latestOpen;
    this.open = saved.open;
    this.animating = saved.animating;
    if (saved.delay)
      this.request(
        saved.delay.id,
        saved.delay.show,
        saved.delay.remaining,
        true,
        saved.delay.options,
      );
  }
  checkpoint(exclude = ""): () => void {
    const saved = this.snapshot(),
      current = this.current,
      retained = new Map(this.retained),
      sources = [
        this.current,
        this.pending ? this.participant(this.pending.id, this.pending.instance) : undefined,
        this.latestSource,
      ],
      undos = [...new Set(sources)]
        .filter((member): member is UniqueParticipant<T> => !!member && member.instance !== exclude)
        .map((member) => member.checkpoint());
    return () => {
      const errors: unknown[] = [];
      for (const undo of undos.reverse()) {
        try {
          undo();
        } catch (error) {
          errors.push(error);
        }
      }
      this.retained.clear();
      for (const [id, participant] of retained) this.retained.set(id, participant);
      this.restore(saved);
      this.current = this.participant(saved.owner, saved.ownerInstance) ?? current;
      if (errors.length) throw new AggregateError(errors, "tooltip: Unique restoration failed");
    };
  }
}
