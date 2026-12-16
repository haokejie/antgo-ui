// Generated interface for @rc-component/tour 2.4.0 / antd 6.6.7.
export type Rect = { left: number; top: number; width: number; height: number };
export type Position = Rect & { radius: number };
export type ViewRect = { left: number; top: number; right: number; bottom: number };
export type Viewport = { innerWidth: number; innerHeight: number; clientWidth: number; clientHeight: number };
export type Gap = { offset?: number | [number | null | undefined, number | null | undefined] | null; radius?: number | null };
export type TargetState = "unresolved" | "none" | "element";
export type ClosableConfig = { closeIcon?: unknown; [name: string]: unknown };
export type Closable = boolean | ClosableConfig | null;
export type Arrow = boolean | { pointAtCenter?: boolean };
export type Mask = boolean | { color?: string; style?: Record<string, string | number> } | null;
export type Scroll = boolean | { block?: string; inline?: string; behavior?: string } | null;
export type Step = { placement?: string | null; arrow?: Arrow; mask?: Mask; scrollIntoViewOptions?: Scroll; closeIcon?: unknown; closable?: Closable; [name: string]: unknown };
export type Props = { steps?: Step[]; defaultCurrent?: number; current?: number; defaultOpen?: boolean; open?: boolean; keyboard?: boolean; mask?: Mask; arrow?: Arrow; placement?: string | null; gap?: Gap; scrollIntoViewOptions?: Scroll; closeIcon?: unknown; closable?: Closable; getPopupContainer?: unknown; [name: string]: unknown };
export type Resolved = {
  mergedOpen: boolean;
  mergedClosable: ClosableConfig | null;
  mergedMask: Mask;
  mergedScrollIntoViewOptions: Scroll;
  mergedPlacement: string;
  mergedArrow: Arrow;
  arrowPointAtCenter: boolean | undefined;
  mergedShowMask: boolean;
  mergedMaskStyle: Exclude<Mask, boolean> | undefined;
  inlineMode: boolean;
};
export type ReopenState = { wasOpen: boolean; hasOpened: boolean };
export type ReopenResult = { state: ReopenState; resetCurrent?: number };
export type EditableTarget = { isHTMLElement: boolean; tagName: string; isContentEditable?: boolean };
export type KeyEvent = { key: string; target: EditableTarget };
export type StepAction = "onPrev" | "onNext" | "onClose" | "onFinish";
export type Event =
  | { type: "setCurrent"; value: number }
  | { type: "setOpen"; value: false }
  | { type: "change"; current: number }
  | { type: "close"; current: number }
  | { type: "finish" }
  | { type: "step"; name: StepAction }
  | { type: "button"; name: "prev" | "next" };
export type EventResult = { events: Event[]; preventDefault: boolean };
export type EventInput = { current: number; total: number; keyboard?: boolean; closable?: ClosableConfig | null; callbacks?: { change?: boolean; close?: boolean; finish?: boolean }; overrides?: Partial<Record<StepAction, true>>; prevButtonClick?: boolean; nextButtonClick?: boolean };
export function initialCurrent(defaultCurrent?: number): number;
// Core owns the two controlled values. This helper only derives the source view.
export function resolve(props: Props, current: number, internalOpen: boolean | undefined, target: TargetState): Resolved;
export function reopen(state: ReopenState, mergedOpen: boolean): ReopenResult;
export function shouldRender(target: TargetState, hasOpened: boolean): boolean;
export function closable(stepClosable?: Closable, stepCloseIcon?: unknown, rootClosable?: Closable, rootCloseIcon?: unknown): ClosableConfig | null;
export function panelIcon(config: ClosableConfig | null, fallback: unknown): unknown;
export function position(rect: Rect | null, parentRect?: Rect | null, inline?: boolean): Position | null;
export function gap(position: Position | null, gap?: Gap): Position | null;
export function inViewport(rect: ViewRect, viewport: Viewport): boolean;
// This receives raw open, independently of resolve().mergedOpen.
export function shouldScroll(inline: boolean, inView: boolean, rawOpen: boolean | undefined): boolean | undefined;
export function getPlacement(target: TargetState, placement?: string | null, stepPlacement?: string | null): string;
export function eventPlan(action: "prev" | "next" | "close" | "escape", input: EventInput): EventResult;
export function keyboard(current: number, total: number, enabled: boolean, event: KeyEvent, onChange?: boolean): EventResult;
export function maskCovers(position: Position): { fill: string; pointerEvents: string; x: string | number; y: string | number; width: string | number; height: string | number }[];
