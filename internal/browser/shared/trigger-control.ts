type TriggerControl = { click: (event: Event) => boolean };
const controls = new WeakMap<HTMLElement, TriggerControl>();

// 触发器在克隆事件之前读取真实子控件的接受条件，不另存禁用或加载状态。
export function registerTriggerControl(root: HTMLElement, control: TriggerControl): () => void {
  if (controls.has(root)) throw Error("trigger: duplicate child control");
  controls.set(root, control);
  return () => {
    if (controls.get(root) === control) controls.delete(root);
  };
}

export function acceptsTriggerClick(root: HTMLElement, event: Event): boolean {
  const control = controls.get(root);
  if (control) return control.click(event);
  if (root.dataset.antgoComponent === "button") throw Error("trigger: missing Button control");
  return true;
}
