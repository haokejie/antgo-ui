import {
  type JSONValue,
  type ProgressParameters,
  parseUploadProgressPlan,
  type UploadConfig,
  type UploadProgressPlan,
} from "../../internal/browser/generated/protocol";
import type { ComponentContext } from "../../internal/browser/runtime/lifecycle";
import { signature } from "../../internal/browser/shared/json";
import { isRecord } from "../../internal/browser/shared/schema";
import type { ProgressParentFrame } from "../progress/parent";
import type { createUploadContents } from "./content-client";
import { type ContentCall, node } from "./native_gen.mjs";
import { sourceNode } from "./nodes";

type Input = { uid: string; parameters: ProgressParameters };
type Observed = Input & { root: HTMLElement; key: string };
type Derived = { input: string; plan: UploadProgressPlan };
type Options = {
  root: HTMLElement;
  config: UploadConfig;
  context: ComponentContext;
  contents: () => ReturnType<typeof createUploadContents>;
  repaint: () => void;
};

// Inputs come from each real Progress controller after its own bindings. This
// table only correlates renderer results; fileList and Progress keep their state.
export function createUploadProgress(options: Options) {
  const observed = new Map<string, Observed>(),
    derived = new Map<string, Derived>();
  for (const plan of options.config.progress ?? []) {
    parseUploadProgressPlan(plan);
    if (derived.has(plan.uid)) throw Error("upload: duplicate initial Progress plan");
    derived.set(plan.uid, { input: signature(plan.parameters), plan });
  }
  const enabled = () => options.config.renderer?.progress === true;
  const inputs = (): Input[] =>
    enabled()
      ? [...observed.values()]
          .filter((value) => value.root.isConnected)
          .map(({ uid, parameters }) => ({ uid, parameters }))
      : [];
  return {
    inputs,
    calls(): ContentCall[] {
      if (!options.config.renderer?.roles.includes("progressFormat")) return [];
      return inputs()
        .filter(({ parameters }) => parameters.showInfo)
        .map(({ uid }) => ({ uid, role: "progressFormat" }));
    },
    frame(uid: string, root: HTMLElement, parameters: ProgressParameters): ProgressParentFrame {
      if (!enabled()) return { pending: false };
      const key = signature(parameters),
        previous = observed.get(uid);
      if (previous?.root !== root || previous.key !== key) {
        observed.set(uid, { uid, root, key, parameters: structuredClone(parameters) });
        options.context.events.afterCommit(options.repaint);
      }
      const saved = derived.get(uid),
        current = saved?.input === key ? saved.plan : undefined,
        contents = options.contents(),
        description = contents.description(uid, "progressFormat");
      let format: ProgressParentFrame["format"];
      if (parameters.showInfo && options.config.renderer?.roles.includes("progressFormat")) {
        const values = contents.values()[uid],
          value = description
            ? values?.progressFormat
            : node("AntgoUploadPending", { uid, role: "progressFormat" });
        format = {
          node: sourceNode(options.root, value, (role, source) => contents.node(uid, role, source)),
        };
        if (typeof value === "string" || typeof value === "number") format.title = String(value);
      }
      return {
        pending: !current,
        ...(current
          ? {
              parameters: current.parameters,
              semantics: current.semantics,
              baseClass: current.baseClass,
            }
          : {}),
        ...(format ? { format } : {}),
        key: contents.signature(),
      };
    },
    release(uid: string, root: HTMLElement) {
      if (observed.get(uid)?.root !== root) return;
      observed.delete(uid);
      derived.delete(uid);
      options.context.events.afterCommit(options.repaint);
    },
    prepare(plans: UploadProgressPlan[] | undefined) {
      const actual = inputs(),
        next = new Map<string, Derived>();
      if (enabled() && plans === undefined) throw Error("upload: Renderer omitted Progress plans");
      for (const plan of plans ?? []) {
        parseUploadProgressPlan(plan);
        const input = actual.find((value) => value.uid === plan.uid);
        if (!input || next.has(plan.uid)) throw Error("upload: unexpected Renderer Progress plan");
        if (
          plan.parameters.type !== input.parameters.type ||
          plan.parameters.percent !== input.parameters.percent ||
          plan.parameters.successPercent !== input.parameters.successPercent ||
          plan.parameters.hasSuccess !== input.parameters.hasSuccess
        )
          throw Error("upload: Progress plan does not match its actual input");
        next.set(plan.uid, { input: signature(input.parameters), plan });
      }
      if (next.size !== actual.length) throw Error("upload: Renderer omitted a mounted Progress");
      return () => {
        derived.clear();
        for (const [uid, value] of next) derived.set(uid, value);
      };
    },
    checkpoint() {
      const saved = new Map(derived),
        savedInputs = new Map(observed);
      return () => {
        derived.clear();
        observed.clear();
        for (const [uid, value] of saved) derived.set(uid, value);
        for (const [uid, value] of savedInputs) observed.set(uid, value);
      };
    },
    snapshot(): JSONValue {
      return [...derived].map(([uid, value]) => ({
        uid,
        input: value.input,
        plan: value.plan,
      })) as unknown as JSONValue;
    },
    restore(raw: unknown) {
      if (!Array.isArray(raw)) throw Error("upload: invalid Progress snapshot");
      derived.clear();
      for (const plan of options.config.progress ?? [])
        derived.set(plan.uid, { input: signature(plan.parameters), plan });
      for (const value of raw) {
        if (!isRecord(value) || typeof value.uid !== "string" || typeof value.input !== "string")
          throw Error("upload: invalid Progress snapshot entry");
        const plan = parseUploadProgressPlan(value.plan);
        if (plan.uid !== value.uid) throw Error("upload: Progress snapshot identity mismatch");
        if (!(options.config.progress ?? []).some((initial) => initial.uid === value.uid))
          derived.set(value.uid, { input: value.input, plan });
      }
    },
  };
}
