// Generated. DO NOT EDIT.
import type {ThemeSpec} from './protocol';
export type Token = Record<string, string | number | boolean>;
export type Resolved = {effective:ThemeSpec;token:Token;components:Record<string,Token>};
export const seed: Token;
export function compute(override: Token, algorithms: ("default" | "dark" | "compact")[]): Token;
export function builtin(name:"default"|"dark"|"compact",seed:Token,previous?:Token):Token;
export function derive(seed:Token,override:Token,algorithms:string[],component?:string):Token;
export function resolve(parent:ThemeSpec|undefined,local:ThemeSpec):Resolved;
export function merge(parent:ThemeSpec|undefined,local:ThemeSpec):ThemeSpec;
