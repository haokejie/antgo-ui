import { variable } from "../theme/namespace";
import { quote } from "./semantic-styles";
import { sha256 } from "./sha256";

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
  let identity = `${prefix}\0${hash}\0${variablePrefix}`;
  if (rootPrefix !== undefined) identity += `\0${rootPrefix}`;
  if (iconPrefix !== undefined) {
    if (rootPrefix === undefined) throw Error(`${component}: missing structural root prefix`);
    identity += `\0${iconPrefix}`;
  }
  if (scopeID !== undefined) identity += `\0${scopeID}`;
  const id = `antgo-${component}-style-${sha256(new TextEncoder().encode(identity))}`;
  const scope = hash ? `:where([class~="${quote(hash)}"])` : "";
  const css = rules.replace(
    /__PREFIX__|__COMPONENT_PREFIX__|__HASH__|__MEDIA_SCOPE__|__ROOT_VARIABLE_PREFIX__|__ROOT_PREFIX__|__ICON_PREFIX__|__KEYFRAME_PREFIX__|--ant-/g,
    (key) => {
      if (key === "__PREFIX__") return quote(prefix);
      if (key === "__COMPONENT_PREFIX__") return CSS.escape(prefix).replaceAll("\\<", "\\3c ");
      if (key === "__HASH__") return scope;
      if (key === "__MEDIA_SCOPE__") {
        if (!scopeID) throw Error(`${component}: missing structural media scope`);
        return `:where([data-antgo-theme="${quote(scopeID)}"])`;
      }
      if (key === "__KEYFRAME_PREFIX__")
        return hash ? CSS.escape(`${hash}-`).replaceAll("\\<", "\\3c ") : "";
      if (key === "__ROOT_VARIABLE_PREFIX__") {
        if (rootPrefix === undefined)
          throw Error(`${component}: missing structural root variable prefix`);
        return CSS.escape(rootPrefix.replaceAll(".", "")).replaceAll("\\<", "\\3c ");
      }
      if (key === "__ROOT_PREFIX__") {
        if (rootPrefix === undefined) throw Error(`${component}: missing structural root prefix`);
        return CSS.escape(rootPrefix).replaceAll("\\<", "\\3c ");
      }
      if (key === "__ICON_PREFIX__") {
        if (iconPrefix === undefined) throw Error(`${component}: missing structural icon prefix`);
        return quote(iconPrefix);
      }
      return CSS.escape(variable(variablePrefix, "")).replaceAll("\\<", "\\3c ");
    },
  );
  return { id, css };
}
