export type RawConfig = Record<string, unknown>;
export interface FileLike {
  uid?: string;
  name?: string;
  status?: string;
  percent?: number;
  size?: number;
  type?: string;
  lastModified?: number;
  lastModifiedDate?: unknown;
  originFileObj?: unknown;
  response?: unknown;
  error?: unknown;
  xhr?: unknown;
  url?: string;
  thumbUrl?: string;
  linkProps?: unknown;
  crossOrigin?: string;
}
export interface BatchItem {
  file: FileLike;
  parsedFile: unknown;
}
export interface Change {
  file: FileLike;
  fileList: FileLike[];
  event?: unknown;
}
export type Effect = { type: "change"; info: Change } | { type: "abort"; file: FileLike };
export interface Result {
  fileList: FileLike[];
  changes: Change[];
  effects: Effect[];
}
export interface NodePlan {
  __uploadNode: true;
  type: string;
  props: RawConfig;
}
export type ContentRole =
  | "extra"
  | "icon"
  | "previewIcon"
  | "removeIcon"
  | "downloadIcon"
  | "item"
  | "progressFormat";
export interface ContentCall {
  uid: string;
  role: ContentRole;
}
export interface Context {
  component?: RawConfig;
  disabled?: boolean;
  direction?: string;
  prefixCls?: string;
  rootPrefixCls?: string;
  hashClass?: string;
  cssVarClass?: string;
  locale?: RawConfig;
  fileList?: FileLike[];
  dragState?: string;
  dragger?: boolean;
  showProgress?: boolean | Record<string, boolean>;
  itemStatus?: Record<string, string | undefined>;
  contents?: Record<string, Partial<Record<ContentRole, unknown>>>;
}
export interface ElementProps extends RawConfig {
  tag: string;
  className?: string;
  style?: RawConfig;
  styleOrder: string[];
}
export interface ItemPlan {
  file: FileLike;
  uid: string;
  status: string | undefined;
  icon: NodePlan;
  iconName: string | undefined;
  displayName: string;
  nameProps: ElementProps;
  extra: unknown;
  itemContent?: unknown;
  linkAttrs: ElementProps | undefined;
  actions: ElementProps | null;
  actionOrder: ("preview" | "download" | "remove")[];
  previewLink: ElementProps | null;
  rootClass: string;
  rootStyle: unknown;
  className: string;
  style: RawConfig | undefined;
  styleOrder: string[];
  tooltipTitle: unknown;
  removeButtonProps: RawConfig | null;
  downloadButtonProps: RawConfig | null;
  progressProps: RawConfig | null;
  showProgress: boolean;
  structure: NodePlan;
}
export interface Plan {
  fileList: FileLike[];
  disabled: boolean;
  listType: string;
  semanticProps: RawConfig;
  root: ElementProps;
  trigger: ElementProps;
  triggerPlacement: "root" | "list";
  rc: RawConfig;
  inputProps: RawConfig;
  list: RawConfig;
  items: ItemPlan[];
  renderCalls: ContentCall[];
  pendingContents: ContentCall[];
  prototypeRemoveButtonProps: RawConfig | null;
  prototypeDownloadButtonProps: RawConfig | null;
  prototypeProgressProps: RawConfig | null;
  dragContainer: unknown;
}
export interface PreviewHost {
  createCanvas(): HTMLCanvasElement;
  createImage(): HTMLImageElement;
  createReader(): FileReader;
  createObjectURL(file: Blob): string;
  revokeObjectURL(url: string): void;
}
export interface RequestOptions {
  action: string;
  method: string;
  filename: string;
  file: Blob | FileLike | string;
  data?: RawConfig;
  headers?: Record<string, string | null>;
  withCredentials?: boolean;
  onProgress?: (event: ProgressEvent & { percent?: number }) => void;
  onSuccess: (body: unknown, xhr?: XMLHttpRequest) => void;
  onError: (error: unknown, body?: unknown) => void;
}
export interface RequestHandle {
  abort?(): void;
}
export type RequestTable = Record<string, RequestHandle | undefined>;
export interface ProcessedFile {
  origin: FileLike;
  parsedFile: FileLike | null;
  action: unknown;
  data: unknown;
}
export type NativePostProps = RawConfig & {
  customRequest?: (
    options: RequestOptions,
    info: { defaultRequest: typeof nativeRequest },
  ) => RequestHandle | void;
  onStart?: (file: FileLike) => void;
  onProgress?: (event: ProgressEvent & { percent?: number }, file: FileLike) => void;
  onSuccess?: (body: unknown, file: FileLike, xhr?: XMLHttpRequest) => void;
  onError?: (error: unknown, body: unknown, file: FileLike) => void;
};
export declare const LIST_IGNORE: string;
export declare const DEFAULT_LOCALE: RawConfig;
export declare function node(
  type: string,
  props?: RawConfig | null,
  ...children: unknown[]
): NodePlan;
export declare function nativePrepare(props?: RawConfig, context?: Context): Plan;
export declare function nativeActionClick(
  customIcon: unknown,
  event: unknown,
  callback: () => void,
): void;
export declare function nativeRcProps(props?: RawConfig): RawConfig;
export declare function file2Obj(file: FileLike): FileLike;
export declare function updateFileList(file: FileLike, fileList: FileLike[]): FileLike[];
export declare function getFileItem(file: FileLike, fileList: FileLike[]): FileLike | undefined;
export declare function removeFileItem(file: FileLike, fileList: FileLike[]): FileLike[] | null;
export declare function isImageUrl(file: FileLike): boolean;
export declare function nativePreviewImage(
  file: Blob,
  styleCanvas: (canvas: HTMLCanvasElement, cssText: string) => void,
  host: PreviewHost,
): Promise<string>;
export declare function nativePreviewThumbnails(
  listType: string,
  items: FileLike[],
  previewFile: ((file: Blob, item: FileLike) => Promise<string>) | undefined,
  onUpdate: () => void,
  onError?: (error: unknown, item: FileLike) => void,
): void;
export declare function nativeChange(
  file: FileLike,
  changedFileList: FileLike[],
  maxCount?: number,
  event?: unknown,
): Result;
export declare function nativeBatch(
  current: FileLike[],
  batch: BatchItem[],
  maxCount?: number,
): Result;
export declare function nativeSuccess(
  current: FileLike[],
  response: unknown,
  file: FileLike,
  xhr?: unknown,
  maxCount?: number,
): Result;
export declare function nativeProgress(
  current: FileLike[],
  event: { percent?: number },
  file: FileLike,
  maxCount?: number,
): Result;
export declare function nativeError(
  current: FileLike[],
  error: unknown,
  response: unknown,
  file: FileLike,
  maxCount?: number,
): Result;
export declare function nativeRemove(
  current: FileLike[],
  file: FileLike,
  resolved?: unknown,
  maxCount?: number,
): Result;
export declare function nativeBeforeUpload(
  file: FileLike,
  fileList: FileLike[],
  beforeUpload?: (file: FileLike, fileList: FileLike[]) => unknown,
): Promise<unknown>;
export declare function nativeProcessFile(
  props: RawConfig,
  file: FileLike,
  fileList: FileLike[],
): Promise<{ origin: FileLike; parsedFile: FileLike | null; action: unknown; data: unknown }>;
export declare function nativeProcessFiles(
  props: RawConfig,
  files: FileLike[],
): Promise<{ origin: FileLike; parsedFile: FileLike | null; action: unknown; data: unknown }[]>;
export declare function nativePost(
  props: NativePostProps,
  processed: ProcessedFile,
  reqs: RequestTable,
  mounted?: boolean,
): void;
export declare function nativeAbort(reqs: RequestTable, uid?: string | FileLike): void;
export declare function nativeUid(): string;
export declare function nativeAccept(
  file: FileLike,
  acceptedFiles: unknown,
  onWarning?: (message: string) => void,
): boolean;
export declare function nativeFilterFile(
  props: RawConfig,
  file: FileLike,
  force?: boolean,
  onWarning?: (message: string) => void,
): boolean;
export declare function nativeSelectFiles(
  props: RawConfig,
  files: FileLike[],
): { files: FileLike[]; reset: boolean };
export declare function nativeTransferFiles(
  props: RawConfig,
  dataTransfer: RawConfig,
  existFileCallback?: () => void,
): Promise<FileLike[]>;
export declare function nativePaste(
  props: RawConfig,
  event: { type: string; clipboardData: RawConfig | null; preventDefault(): void },
): Promise<FileLike[]>;
export declare function nativeRequest(options: RequestOptions): { abort(): void };
export declare function nativeProgressProps(
  file: FileLike,
  progressProps?: RawConfig,
): RawConfig | null;
export declare function nativeItemStatus(
  previous: string | undefined,
  status: string | undefined,
): string | undefined;
