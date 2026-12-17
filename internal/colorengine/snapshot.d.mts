import type { ColorSnapshot } from "./native_gen.mjs";

export declare const cacheFields: Readonly<Record<string, string>>;
export declare const channels: readonly string[];
export declare function plain(value: unknown): boolean;
export declare function readColor(value: unknown): ColorSnapshot;
export declare function decodeColor(value: unknown): ColorSnapshot | null | undefined;
