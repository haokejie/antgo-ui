export type NoticeType = "info" | "success" | "error" | "warning" | "loading";
export type RawConfig = Record<string, unknown>;
export type SemanticInput = RawConfig | ((info: { props: RawConfig }) => RawConfig);
export interface MessageContext {
  prefixCls?: string;
  direction?: string;
  keyIndex?: number;
  props?: RawConfig;
  message?: RawConfig;
  messageConfig?: RawConfig;
  rootClass?: string;
  hashClass?: string;
  cssVarClass?: string;
}
export interface HolderPlan {
  prefixCls: string;
  duration: unknown;
  pauseOnHover: unknown;
  maxCount: unknown;
  style: Record<string, unknown>;
  className: string;
  motion: { motionName: unknown };
  closable: false;
  classNames: Record<string, string>;
  styles: Record<string, RawConfig>;
  stack: false | { threshold?: number };
  stackEnabled: boolean;
  stackSettings: { offset: number; threshold: number };
  threshold: number;
}
export interface ElementPlan {
  type: string;
  props: RawConfig;
}
export declare const TypeIcon: Record<NoticeType, ElementPlan>;
export declare function nativePrepare(context?: MessageContext): HolderPlan;
export declare function nativeTypeOpen(
  type: NoticeType,
  jointContent: unknown,
  duration?: unknown,
  onClose?: unknown,
): RawConfig;
export declare function nativePrepareOpen(
  config: RawConfig,
  context?: MessageContext,
): { config: RawConfig; keyIndex: number };
export declare function nativeGetMessageIcon(type: unknown, icon: unknown): unknown;
export declare function nativePurePanel(props: RawConfig, context?: MessageContext): ElementPlan;
export declare function mergeClassNames(
  schema: undefined | RawConfig,
  ...values: (RawConfig | undefined | null)[]
): Record<string, string>;
export declare function mergeStyles(
  ...values: (RawConfig | undefined | null)[]
): Record<string, RawConfig>;
export declare function resolveStyleOrClass(
  value: SemanticInput | undefined,
  info: { props: RawConfig },
): RawConfig | undefined;
export {
  nativeOpen,
  nativePositions,
  nativeIndex,
  mergeConfig,
  nativeStack,
  nativeDurationMs,
  nativeSyncPassTime,
  nativePause,
  nativeResume,
  nativeStep,
  nativeReset,
} from "../notification/native_gen.mjs";
