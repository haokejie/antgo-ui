import { variable } from "../theme/namespace";
import { quote } from "./semantic-styles";
import { sha256 } from "./sha256";

// Repeated instances share expansion during a synchronous mount. Keep one
// variant per component and release the cache before the next task.
const expanded = new Map<
  string,
  { key: string; rules: string; sheet: { id: string; css: string } }
>();
export function structuralRules(
  component: string,
  rules: string,
  prefix: string,
  hash: string,
  variablePrefix: string,
  rootPrefix?: string,
  iconPrefix?: string,
  scopeID?: string,
): { id: string; css: string } {
  const key = JSON.stringify([prefix, hash, variablePrefix, rootPrefix, iconPrefix, scopeID]);
  const previous = expanded.get(component);
  if (previous?.key === key && previous.rules === rules) return previous.sheet;
  let identity = `${prefix}\0${hash}\0${variablePrefix}`;
  if (rootPrefix !== undefined) identity += `\0${rootPrefix}`;
  if (iconPrefix !== undefined) {
    if (rootPrefix === undefined) throw Error(`${component}: missing structural root prefix`);
    identity += `\0${iconPrefix}`;
  }
  if (scopeID !== undefined) identity += `\0${scopeID}`;
  const id = `antgo-${component}-style-${sha256(new TextEncoder().encode(identity))}`;
  const identifier = (name: string) => CSS.escape(name).replaceAll("\\<", "\\3c ");
  const scope = hash ? `:where(.${identifier(hash)})` : "";
  const css = rules.replace(
    /\[class~="__(?:PREFIX|ROOT_PREFIX|ICON_PREFIX)__[-a-zA-Z0-9_]*"\]|__PREFIX__|__COMPONENT_PREFIX__|__HASH__|__MEDIA_SCOPE__|__ROOT_VARIABLE_PREFIX__|__ROOT_PREFIX__|__ICON_PREFIX__|__KEYFRAME_PREFIX__|--ant-/g,
    (key) => {
      if (key.startsWith('[class~="')) {
        const name = key.slice('[class~="'.length, -2);
        if (name.startsWith("__ROOT_PREFIX__")) {
          if (rootPrefix === undefined) throw Error(`${component}: missing structural root prefix`);
          return `.${identifier(rootPrefix + name.slice("__ROOT_PREFIX__".length))}`;
        }
        if (name.startsWith("__ICON_PREFIX__")) {
          if (iconPrefix === undefined) throw Error(`${component}: missing structural icon prefix`);
          return `.${identifier(iconPrefix + name.slice("__ICON_PREFIX__".length))}`;
        }
        return `.${identifier(prefix + name.slice("__PREFIX__".length))}`;
      }
      if (key === "__PREFIX__") return quote(prefix);
      if (key === "__COMPONENT_PREFIX__") return identifier(prefix);
      if (key === "__HASH__") return scope;
      if (key === "__MEDIA_SCOPE__") {
        if (!scopeID) throw Error(`${component}: missing structural media scope`);
        return `:where([data-antgo-theme="${quote(scopeID)}"])`;
      }
      if (key === "__KEYFRAME_PREFIX__") return hash ? identifier(`${hash}-`) : "";
      if (key === "__ROOT_VARIABLE_PREFIX__") {
        if (rootPrefix === undefined)
          throw Error(`${component}: missing structural root variable prefix`);
        return identifier(rootPrefix.replaceAll(".", ""));
      }
      if (key === "__ROOT_PREFIX__") {
        if (rootPrefix === undefined) throw Error(`${component}: missing structural root prefix`);
        return identifier(rootPrefix);
      }
      if (key === "__ICON_PREFIX__") {
        if (iconPrefix === undefined) throw Error(`${component}: missing structural icon prefix`);
        return quote(iconPrefix);
      }
      return identifier(variable(variablePrefix, ""));
    },
  );
  const sheet = { id, css };
  if (!expanded.size) queueMicrotask(() => expanded.clear());
  expanded.set(component, { key, rules, sheet });
  return sheet;
}
