// Resolve the static channel controls once for the Go renderer.
import { initial, presentation } from "./model.mjs";

const banks = [];
for (const disabledAlpha of [false, true]) {
  const formats = {};
  let panel;
  for (const format of ["hex", "rgb", "hsb"]) {
    const spec = {
      mode: ["single"],
      disabled: false,
      disabledAlpha,
      destroyOnHidden: false,
      disabledFormat: false,
      allowClear: false,
      showText: false,
      prefixCls: "ant-color-picker",
      background: "#fff",
      locale: { singleColor: "", gradientColor: "", transparent: "", presetEmpty: "" },
      callbacks: {},
      format,
    };
    panel = presentation(initial(spec), spec).panel;
    formats[format] = panel.input;
  }
  banks.push({ formats, hue: panel.hue, alpha: panel.alpha });
}

export { banks };
