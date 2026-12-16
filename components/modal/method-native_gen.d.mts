export type MethodType = "info" | "success" | "error" | "warning" | "confirm";
export type RawConfig = Record<string, unknown>;
export type MethodMode = "hook" | "static";
export interface MethodContext {
  mode?: MethodMode;
  open?: boolean;
  prefixCls?: string;
  rootPrefixCls?: string;
  staticRootPrefixCls?: string;
  iconPrefixCls?: string;
  theme?: RawConfig;
  direction?: string;
  locale?: RawConfig;
  component?: RawConfig;
  zIndexPopupBase?: number;
  classNames?: Record<string, string>;
  styles?: RawConfig;
}
export interface ElementPlan {
  type: string;
  props: RawConfig;
}
export interface MethodPlan {
  modal: RawConfig;
  content: {
    icon: unknown;
    hasIcon: boolean;
    hasTitle: boolean;
    title: unknown;
    content: unknown;
    footer: unknown;
    defaultFooter: boolean;
    wrapperClassName: string;
    bodyClassName: string;
    paragraphClassName: string;
    contentClassName: string;
    contentStyle: unknown;
    okCancel: unknown;
    autoFocusButton: unknown;
    okText: unknown;
    cancelText: unknown;
    context: RawConfig;
    element: ElementPlan;
  };
  buttons: { ok: RawConfig; cancel: RawConfig | null };
}
export interface ActionState {
  clicked: boolean;
  loading: boolean;
}
export interface ActionProps extends RawConfig {
  actionFn?: ((...args: any[]) => unknown) | undefined;
  close?: ((...args: any[]) => void) | undefined;
  onLoading?: ((loading: boolean) => void) | undefined;
  isSilent?: (() => boolean) | undefined;
}
export declare const DEFAULT_LOCALE: RawConfig;
export declare function nativePrepare(config: RawConfig, context?: MethodContext): MethodPlan;
export declare function nativeHookProps(config: RawConfig, context?: MethodContext): RawConfig;
export declare function nativeStaticProps(config: RawConfig, context?: MethodContext): RawConfig;
export declare function nativeTypeConfig(type: MethodType, props: RawConfig): RawConfig;
export declare function nativeUpdate(
  current: RawConfig,
  patch: RawConfig | ((current: RawConfig) => RawConfig),
  mode?: MethodMode,
): RawConfig;
export declare function nativeDestroy(args?: unknown[]): {
  open: boolean;
  cancelArgs: unknown[] | undefined;
};
export declare function nativeConfirmButton(
  kind: "ok" | "cancel",
  context: RawConfig,
): ElementPlan | null;
export declare function nativeActionButton(state: ActionState, props: ActionProps): ElementPlan;
export declare function nativeActionClick(
  state: ActionState,
  props: ActionProps,
  event?: unknown,
): void;
