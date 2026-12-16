export type RawConfig = Record<string, unknown>;
export interface AppConfig {
  message?: RawConfig;
  notification?: RawConfig;
}
export interface AppContext {
  prefixCls?: string;
  direction?: string;
  className?: string;
  style?: RawConfig;
  hashClass?: string;
  cssVarClass?: string;
  appConfig?: AppConfig;
  hasRef?: boolean;
}
export interface AppPlan {
  prefixCls: string;
  component: unknown;
  hasWrapper: boolean;
  rootProps: RawConfig;
  styleOrder: string[];
  mergedConfig: { message: RawConfig; notification: RawConfig };
  hasRootProps: boolean;
  warnings: string[];
  holderOrder: ["modal", "message", "notification"];
}
export declare function nativePrepare(props?: RawConfig, context?: AppContext): AppPlan;
