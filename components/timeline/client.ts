import { parseStepsConfig } from "../../internal/browser/generated/protocol";
import type { ComponentContext, Mount } from "../../internal/browser/runtime/lifecycle";
import { activateStructuralStyle } from "../../internal/browser/shared/structural-style";
import rules from "../../internal/schema/timelinestyles/rules.json";
import {
  mountWithStyle,
  project as projectSteps,
  validate as validateSteps,
} from "../steps/client";

function prefix(root: HTMLElement): string {
  const config = parseStepsConfig(JSON.parse(root.dataset.antgoProps ?? ""));
  if (config.component !== "timeline" || !config.componentPrefix)
    throw Error("timeline: missing component prefix");
  return config.componentPrefix;
}

export function validate(root: HTMLElement, context: ComponentContext): void {
  prefix(root);
  validateSteps(root, context);
}

export const project: typeof projectSteps = (...args) => {
  prefix(args[0]);
  projectSteps(...args);
};

export const mount: Mount = (root, context) => {
  const ownPrefix = prefix(root);
  return mountWithStyle(root, context, (hash, variablePrefix, rootPrefix) =>
    activateStructuralStyle(
      "timeline",
      rules.component,
      ownPrefix,
      hash,
      variablePrefix,
      context,
      rootPrefix,
    ),
  );
};
