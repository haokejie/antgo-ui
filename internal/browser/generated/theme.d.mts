// Generated. DO NOT EDIT.
import type {ThemeSpec} from './protocol';
export type Token = Record<string, string | number | boolean>;
export type Resolved = {effective:ThemeSpec;token:Token;components:Record<string,Token>};
export const seed: Token;
export function tokenWarningCatalog(): Record<string, string[]>;
export const componentDefaults: Record<string, (token: Token) => Token>;
export function genRadius(value:number):Token;
export function resolveComponent(name: string, token: Token, effective: ThemeSpec): { token: Token; warnings: string[] };
export function generateColorPalettes(color: string): Record<number, string>;
export const darkPalettes: typeof generateColorPalettes;
export function primaryMap(colors: Record<number, string>): Token;
export function darkPrimaryBackground(colors: Token): Token;
export function primaryAliases(colors: Token): Token;
export function compute(override: Token, algorithms: ("default" | "dark" | "compact")[]): Token;
export function builtin(name:"default"|"dark"|"compact",seed:Token,previous?:Token):Token;
export function derive(seed:Token,override:Token,algorithms:string[],component?:string):Token;
export function resolve(parent:ThemeSpec|undefined,local:ThemeSpec):Resolved;
export function merge(parent:ThemeSpec|undefined,local:ThemeSpec):ThemeSpec;
