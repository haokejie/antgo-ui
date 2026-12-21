// Only the generator needs the complete token catalog, including optional component defaults.
import {compute, builtin, seed, componentDefaults} from "./entry";
import componentRules from "../components.json";
import cssRules from "../css.json";

const kinds = Object.fromEntries(
  Object.entries(compute({}, ["default"])).map(([name, value]) => [name, typeof value]),
);
const mapKinds = Object.fromEntries(
  Object.entries(builtin("default", seed)).map(([name, value]) => [name, typeof value]),
);
const defaults = Object.fromEntries(
  Object.entries(componentDefaults).map(([name, prepare]) => [
    name,
    prepare(compute({}, ["default"])),
  ]),
);
const componentKinds = Object.fromEntries(
  Object.entries(defaults).map(([name, values]) => [
    name,
    Object.fromEntries(
      [...new Set([...Object.keys(values), ...Object.keys(componentRules[name].kinds ?? {})])].map(
        (key) => [
          key,
          componentRules[name].kinds?.[key] ??
            (componentRules[name].union.includes(key)
              ? ["number", "string"]
              : [typeof values[key]]),
        ],
      ),
    ),
  ]),
);
const componentOptionalDefaults = Object.fromEntries(
  Object.entries(componentRules)
    .filter(([, rule]) => rule.optionalDefaults?.length)
    .map(([name, rule]) => [name, rule.optionalDefaults]),
);
const cssName = (name, prefix = "ant") =>
  `--${prefix}-${name}`
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z0-9]+)/g, "$1-$2")
    .replace(/([a-z])([A-Z0-9])/g, "$1-$2")
    .toLowerCase();
const variables = Object.keys(kinds)
  .filter(
    (name) =>
      kinds[name] !== "boolean" &&
      !cssRules.ignore.includes(name) &&
      !cssRules.preserve.includes(name),
  )
  .map((name) => ({ name, css: cssName(name), unitless: cssRules.unitless.includes(name) }));
const cssMetadata = {
  global: variables,
  components: Object.fromEntries(
    Object.entries(componentKinds).map(([name, values]) => [
      name,
      {
        selectors: componentRules[name].selectors,
        resource: componentRules[name].resource,
        variables: Object.keys(values)
          .filter((key) => values[key].some((kind) => kind === "number" || kind === "string"))
          .map((key) => ({
            name: key,
            css: cssName(key, `ant-${name}`),
            unitless: componentRules[name].unitless.includes(key),
          })),
      },
    ]),
  ),
};

export {kinds, mapKinds, componentKinds, componentOptionalDefaults, cssMetadata};
