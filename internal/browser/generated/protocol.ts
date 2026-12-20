// Code generated from internal/schema/protocol.json; DO NOT EDIT.
import { validate } from '../shared/schema';
export const VERSION = 155;
export type JSONValue = null | boolean | number | string | JSONValue[] | { [key: string]: JSONValue };
export const definitions = {
  "version": 155,
  "types": {
    "DelayedActions": {
      "delay": {
        "type": "integer"
      },
      "commands": {
        "type": "[]Command"
      }
    },
    "StateViewConfig": {
      "show": {
        "type": "Condition",
        "optional": true
      },
      "text": {
        "type": "ValueBinding",
        "optional": true
      }
    },
    "Transport": {
      "headers": {
        "type": "map:string"
      },
      "credentials": {
        "type": "string",
        "enum": ["same-origin", "include", "omit"]
      }
    },
    "Codec": {
      "kind": {
        "type": "string",
        "enum": ["boolean", "string", "number", "null", "array", "object", "path", "value", "date", "bigint", "decimal"]
      },
      "items": {
        "type": "Codec",
        "optional": true
      },
      "properties": {
        "type": "map:Codec",
        "optional": true
      },
      "required": {
        "type": "[]string",
        "optional": true
      },
      "nullable": {
        "type": "boolean",
        "optional": true
      },
      "format": {
        "type": "string",
        "optional": true,
        "enum": ["integer", "float", "sparse"]
      },
      "additional": {
        "type": "Codec",
        "optional": true
      },
      "length": {
        "type": "integer",
        "optional": true
      }
    },
    "ExactNumber": {
      "kind": {
        "type": "string",
        "enum": ["bigint", "decimal"]
      },
      "text": {
        "type": "string"
      }
    },
    "Model": {
      "name": {
        "type": "string"
      },
      "codec": {
        "type": "Codec"
      },
      "initial": {
        "type": "json"
      }
    },
    "PageConfig": {
      "protocol": {
        "type": "integer"
      },
      "build": {
        "type": "string"
      },
      "scope": {
        "type": "string"
      },
      "resources": {
        "type": "[]string"
      },
      "models": {
        "type": "[]Model"
      },
      "transport": {
        "type": "Transport"
      },
      "assetPrefix": {
        "type": "string"
      },
      "themes": {
        "type": "[]ThemeScope"
      },
      "themeRuntime": {
        "type": "ThemeRuntime"
      },
      "semanticRuntime": {
        "type": "SemanticRuntime",
        "optional": true
      },
      "development": {
        "type": "boolean",
        "optional": true
      },
      "contentRuntime": {
        "type": "ContentRuntime",
        "optional": true
      }
    },
    "Condition": {
      "op": {
        "type": "string",
        "enum": ["ref", "not", "eq", "and", "or"]
      },
      "model": {
        "type": "string",
        "optional": true
      },
      "value": {
        "type": "json",
        "optional": true
      },
      "args": {
        "type": "[]Condition",
        "optional": true
      }
    },
    "Command": {
      "type": {
        "type": "string",
        "enum": [
          "model.set",
          "model.update",
          "event.after",
          "model.toggle",
          "component.focus",
          "theme.set",
          "theme.token",
          "theme.apply",
          "model.patch",
          "form.reset",
          "form.submit",
          "form.list",
          "form.sync",
          "form.fields",
          "form.scroll",
          "form.focus",
          "form.read",
          "form.validate",
          "form.reset-state",
          "form.change",
          "form.instance",
          "component.blur",
          "wave.set",
          "tooltip.align",
          "config.variant",
          "form.variant",
          "input.control",
          "input.otp-control",
          "affix.position",
          "pagination.resize",
          "select.control",
          "tree.scroll",
          "notification.open",
          "notification.destroy",
          "notification.config",
          "notification.render",
          "transfer.control",
          "carousel.control",
          "calendar.control",
          "datepicker.control",
          "listy.scroll",
          "message.open",
          "message.destroy",
          "message.config",
          "message.render",
          "modal.service.open",
          "modal.service.destroy",
          "modal.service.render",
          "upload.control",
          "upload.read",
          "upload.render",
          "upload.process",
          "table.control",
          "table.filter",
          "table.read"
        ]
      },
      "target": {
        "type": "string"
      },
      "data": {
        "type": "json"
      }
    },
    "Binding": {
      "kind": {
        "type": "string",
        "enum": ["local", "mutation", "query", "validation"]
      },
      "path": {
        "type": "string",
        "optional": true
      },
      "schema": {
        "type": "string",
        "optional": true
      },
      "commands": {
        "type": "[]Command"
      },
      "targets": {
        "type": "[]string",
        "optional": true
      }
    },
    "ButtonConfig": {
      "loadingWhen": {
        "type": "Condition",
        "optional": true
      },
      "searchVariants": {
        "type": "[]string",
        "optional": true
      },
      "href": {
        "type": "string",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      },
      "disabled": {
        "type": "boolean"
      },
      "loading": {
        "type": "boolean"
      },
      "delay": {
        "type": "integer"
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "compactStyle": {
        "type": "boolean",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState",
        "optional": true
      },
      "searchAppearances": {
        "type": "[]ButtonSearchAppearance",
        "optional": true
      },
      "transientLoading": {
        "type": "boolean"
      },
      "transientDisabled": {
        "type": "boolean",
        "optional": true
      }
    },
    "CheckboxConfig": {
      "indeterminateWhen": {
        "type": "Condition",
        "optional": true
      },
      "events": { "type": "[]DOMListener", "optional": true },
      "semantics": { "type": "[]SemanticState", "optional": true },
      "disabled": {
        "type": "boolean"
      },
      "checked": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "indeterminate": {
        "type": "boolean"
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      }
    },
    "InputConfig": {
      "disabled": {
        "type": "boolean"
      },
      "value": {
        "type": "string"
      },
      "controlled": {
        "type": "boolean"
      },
      "readOnly": {
        "type": "boolean"
      },
      "allowClear": {
        "type": "boolean"
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "variant": {
        "type": "string",
        "enum": ["outlined", "borderless", "filled", "underlined"]
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "status": {
        "type": "string",
        "enum": ["", "error", "warning"]
      },
      "variantSource": {
        "type": "VariantSource"
      },
      "affix": {
        "type": "boolean"
      },
      "hasPrefix": {
        "type": "boolean"
      },
      "hasSuffix": {
        "type": "boolean"
      },
      "showCount": {
        "type": "boolean"
      },
      "maxLength": {
        "type": "integer",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "onClear": {
        "type": "Binding",
        "optional": true
      },
      "callerClass": {
        "type": "string"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "onPressEnter": {
        "type": "Binding",
        "optional": true
      },
      "pressEnterPreventDefault": {
        "type": "boolean"
      },
      "pressEnterStopPropagation": {
        "type": "boolean"
      },
      "count": {
        "type": "InputCount"
      },
      "search": {
        "type": "InputSearch",
        "optional": true
      },
      "password": {
        "type": "InputPassword",
        "optional": true
      },
      "textArea": {
        "type": "InputTextArea",
        "optional": true
      },
      "otpCell": {
        "type": "InputOTPCell",
        "optional": true
      },
      "transientDisabled": {
        "type": "boolean",
        "optional": true
      }
    },
    "InputNumberConfig": {
      "allowClear": {
        "type": "boolean",
        "optional": true
      },
      "clearTabIndex": {
        "type": "integer",
        "optional": true
      },
      "clearLabel": {
        "type": "string",
        "optional": true
      },
      "onClear": {
        "type": "Binding",
        "optional": true
      },
      "valueCodec": {
        "type": "Codec"
      },
      "changeCodec": {
        "type": "Codec"
      },
      "controlled": {
        "type": "boolean"
      },
      "stringMode": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      },
      "readOnly": {
        "type": "boolean"
      },
      "keyboard": {
        "type": "boolean"
      },
      "changeOnBlur": {
        "type": "boolean"
      },
      "changeOnWheel": {
        "type": "boolean"
      },
      "controls": {
        "type": "boolean"
      },
      "hasFeedback": {
        "type": "boolean"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "autoFocus": {
        "type": "boolean"
      },
      "mode": {
        "type": "string",
        "enum": ["input", "spinner"]
      },
      "min": {
        "type": "ComputedValue"
      },
      "max": {
        "type": "ComputedValue"
      },
      "step": {
        "type": "ComputedValue"
      },
      "variant": {
        "type": "string",
        "enum": ["outlined", "borderless", "filled", "underlined"]
      },
      "variantSource": {
        "type": "VariantSource"
      },
      "status": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "rootEvents": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "value": {
        "type": "json",
        "optional": true
      },
      "defaultValue": {
        "type": "json",
        "optional": true
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "precision": {
        "type": "number",
        "optional": true
      },
      "decimalSeparator": {
        "type": "string",
        "optional": true
      },
      "formatter": {
        "type": "Expression",
        "optional": true
      },
      "parser": {
        "type": "Expression",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onInput": {
        "type": "Binding",
        "optional": true
      },
      "onStep": {
        "type": "Binding",
        "optional": true
      },
      "onPressEnter": {
        "type": "Binding",
        "optional": true
      }
    },
    "Envelope": {
      "protocol": {
        "type": "integer"
      },
      "build": {
        "type": "string"
      },
      "scope": {
        "type": "string"
      },
      "request": {
        "type": "string"
      },
      "region": {
        "type": "string"
      },
      "revision": {
        "type": "integer"
      },
      "instance": {
        "type": "string"
      },
      "event": {
        "type": "string"
      },
      "schema": {
        "type": "string"
      },
      "sequence": {
        "type": "integer"
      },
      "data": {
        "type": "json"
      },
      "regions": {
        "type": "map:integer"
      },
      "context": {
        "type": "ThemeContext",
        "optional": true
      }
    },
    "Response": {
      "protocol": {
        "type": "integer"
      },
      "build": {
        "type": "string"
      },
      "scope": {
        "type": "string"
      },
      "request": {
        "type": "string"
      },
      "region": {
        "type": "string"
      },
      "revision": {
        "type": "integer"
      },
      "sequence": {
        "type": "integer"
      },
      "outcome": {
        "type": "string",
        "enum": ["ok", "invalid", "error"]
      },
      "operations": {
        "type": "[]Command"
      },
      "error": {
        "type": "string",
        "optional": true
      },
      "fragments": {
        "type": "[]Fragment"
      },
      "resources": {
        "type": "[]Resource"
      },
      "validation": {
        "type": "ValidationResult",
        "optional": true
      }
    },
    "Asset": {
      "url": {
        "type": "string"
      },
      "sha256": {
        "type": "string"
      }
    },
    "Resource": {
      "id": {
        "type": "string"
      },
      "build": {
        "type": "string"
      },
      "js": {
        "type": "[]Asset"
      },
      "css": {
        "type": "[]Asset"
      },
      "imports": {
        "type": "[]string"
      }
    },
    "Fragment": {
      "region": {
        "type": "string"
      },
      "previous": {
        "type": "integer"
      },
      "revision": {
        "type": "integer"
      },
      "html": {
        "type": "string"
      },
      "models": {
        "type": "[]Model"
      },
      "reset": {
        "type": "boolean"
      },
      "themes": {
        "type": "[]ThemeScope"
      }
    },
    "ComponentAlgorithm": {
      "mode": {
        "type": "string",
        "enum": ["off", "inherit", "custom"]
      },
      "names": {
        "type": "[]string"
      }
    },
    "ComponentThemeSpec": {
      "token": {
        "type": "map:json",
        "optional": true
      },
      "algorithm": {
        "type": "ComponentAlgorithm",
        "optional": true
      }
    },
    "ThemeSpec": {
      "algorithm": {
        "type": "[]string",
        "optional": true
      },
      "token": {
        "type": "map:json",
        "optional": true
      },
      "components": {
        "type": "map:ComponentThemeSpec",
        "optional": true
      },
      "inherit": {
        "type": "boolean",
        "optional": true
      },
      "cssVar": {
        "type": "CSSVarConfig",
        "optional": true
      },
      "hashed": {
        "type": "boolean",
        "optional": true
      },
      "zeroRuntime": {
        "type": "boolean",
        "optional": true
      }
    },
    "ThemeResolved": {
      "effective": {
        "type": "ThemeSpec"
      },
      "token": {
        "type": "map:json"
      },
      "components": {
        "type": "map:map:json"
      },
      "tokenWarnings": {
        "type": "map:[]string",
        "optional": true
      }
    },
    "ThemeDefinition": {
      "id": {
        "type": "string"
      },
      "parent": {
        "type": "string"
      },
      "owner": {
        "type": "string"
      },
      "spec": {
        "type": "ThemeSpec"
      },
      "config": {
        "type": "ConfigSpec"
      },
      "explicitTheme": {
        "type": "boolean",
        "optional": true
      }
    },
    "ThemeScope": {
      "bindings": {
        "type": "map:ValueBinding",
        "optional": true
      },
      "definition": {
        "type": "ThemeDefinition"
      },
      "result": {
        "type": "ThemeResolved",
        "optional": true
      },
      "resultFrom": {
        "type": "string",
        "optional": true
      }
    },
    "ThemeContext": {
      "scopes": {
        "type": "[]ThemeDefinition"
      },
      "regions": {
        "type": "map:string"
      },
      "revisions": {
        "type": "map:integer"
      },
      "origin": {
        "type": "string"
      },
      "registry": {
        "type": "string"
      },
      "layouts": {
        "type": "map:LayoutContext"
      },
      "originLayout": {
        "type": "LayoutContext",
        "optional": true
      }
    },
    "TokenChange": {
      "name": {
        "type": "string"
      },
      "component": {
        "type": "string",
        "optional": true
      },
      "value": {
        "type": "json",
        "optional": true
      },
      "model": {
        "type": "string",
        "optional": true
      }
    },
    "ThemeRuntime": {
      "algorithms": {
        "type": "[]string"
      },
      "stamp": {
        "type": "string"
      },
      "endpoint": {
        "type": "string",
        "optional": true
      }
    },
    "ThemeRequest": {
      "protocol": {
        "type": "integer"
      },
      "build": {
        "type": "string"
      },
      "registry": {
        "type": "string"
      },
      "effective": {
        "type": "ThemeSpec"
      }
    },
    "ThemeResponse": {
      "protocol": {
        "type": "integer"
      },
      "build": {
        "type": "string"
      },
      "registry": {
        "type": "string"
      },
      "result": {
        "type": "ThemeResolved"
      }
    },
    "ThemeChange": {
      "spec": {
        "type": "ThemeSpec"
      },
      "result": {
        "type": "ThemeResolved"
      }
    },
    "LocaleSpec": {
      "name": {
        "type": "string"
      },
      "data": {
        "type": "map:json"
      }
    },
    "ConfigEmptyContent": {
      "component": { "type": "string" },
      "content": { "type": "ContentNode" }
    },
    "FormPresentationDefaults": {
      "semantic": { "type": "SemanticDefaults" },
      "colon": { "type": "boolean", "optional": true },
      "labelWrap": { "type": "boolean", "optional": true },
      "labelAlign": { "type": "string", "enum": ["left", "right", "start", "end"], "optional": true },
      "requiredMark": { "type": "string", "enum": ["required", "hidden", "optional"], "optional": true },
      "tooltipTitle": { "type": "ContentNode", "optional": true },
      "tooltipIcon": { "type": "ContentNode", "optional": true },
      "tooltipPlacement": { "type": "string", "optional": true },
      "tooltipOptions": { "type": "TooltipDefaults", "optional": true }
    },
    "FormUpdate": {
      "region": { "type": "string" },
      "dependencies": { "type": "[][]json" },
      "initial": { "type": "json" },
      "binding": { "type": "Binding" }
    },
    "ConfigSpec": {
      "renderMode": {
        "type": "string",
        "enum": ["auto", "browser", "server"],
        "optional": true
      },
      "dividerVariant": {
        "type": "string",
        "enum": ["solid", "dashed", "dotted"],
        "optional": true
      },
      "stepsVariant": {
        "type": "string",
        "enum": ["filled", "outlined"],
        "optional": true
      },
      "timelineVariant": {
        "type": "string",
        "enum": ["filled", "outlined"],
        "optional": true
      },
      "checkbox": { "type": "SemanticDefaults", "optional": true },
      "formPresentation": { "type": "FormPresentationDefaults", "optional": true },
      "popupOverflow": { "type": "string", "enum": ["viewport", "scroll"], "optional": true },
      "renderEmpty": { "type": "[]ConfigEmptyContent", "optional": true, "preserveEmpty": true },
      "prefixCls": {
        "type": "string",
        "optional": true
      },
      "size": {
        "type": "string",
        "enum": ["small", "medium", "middle", "large"],
        "optional": true
      },
      "disabled": {
        "type": "boolean",
        "optional": true
      },
      "direction": {
        "type": "string",
        "enum": ["ltr", "rtl"],
        "optional": true
      },
      "locale": {
        "type": "LocaleSpec",
        "optional": true
      },
      "formMessages": {
        "type": "FormMessages",
        "optional": true
      },
      "formScroll": {
        "type": "FormScroll",
        "optional": true
      },
      "formProvider": {
        "type": "string",
        "optional": true
      },
      "switch": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "wave": {
        "type": "WaveConfig",
        "optional": true
      },
      "iconPrefixCls": {
        "type": "string",
        "optional": true
      },
      "warning": {
        "type": "WarningConfig",
        "optional": true
      },
      "divider": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "flex": {
        "type": "FlexDefaults",
        "optional": true
      },
      "empty": {
        "type": "EmptyDefaults",
        "optional": true
      },
      "space": {
        "type": "SpaceDefaults",
        "optional": true
      },
      "skeleton": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "layout": {
        "type": "LayoutDefaults",
        "optional": true
      },
      "tag": {
        "type": "TagDefaults",
        "optional": true
      },
      "alert": {
        "type": "AlertDefaults",
        "optional": true
      },
      "result": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "radio": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "spin": {
        "type": "SpinDefaults",
        "optional": true
      },
      "badge": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "ribbon": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "tooltip": {
        "type": "TooltipDefaults",
        "optional": true
      },
      "popupContainer": {
        "type": "string",
        "optional": true
      },
      "progress": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "popover": {
        "type": "PopoverDefaults",
        "optional": true
      },
      "avatar": {
        "type": "LayoutDefaults",
        "optional": true
      },
      "card": {
        "type": "CardDefaults",
        "optional": true
      },
      "cardMeta": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "tabs": {
        "type": "TabsDefaults",
        "optional": true
      },
      "variant": {
        "type": "string",
        "enum": ["outlined", "borderless", "filled", "underlined"],
        "optional": true
      },
      "input": {
        "type": "InputDefaults",
        "optional": true
      },
      "inputNumber": {
        "type": "InputNumberDefaults",
        "optional": true
      },
      "inputSearch": {
        "type": "InputSearchDefaults",
        "optional": true
      },
      "button": {
        "type": "ButtonDefaults",
        "optional": true
      },
      "inputPassword": {
        "type": "InputPasswordDefaults",
        "optional": true
      },
      "textArea": {
        "type": "InputDefaults",
        "optional": true
      },
      "otp": {
        "type": "OTPDefaults",
        "optional": true
      },
      "affix": {
        "type": "LayoutDefaults",
        "optional": true
      },
      "targetContainer": {
        "type": "ContainerTarget",
        "optional": true
      },
      "autoComplete": {
        "type": "AutoCompleteDefaults",
        "optional": true
      },
      "select": {
        "type": "SelectDefaults",
        "optional": true
      },
      "virtual": {
        "type": "boolean",
        "optional": true
      },
      "popupMatchSelectWidth": {
        "type": "json",
        "optional": true
      },
      "descriptions": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "segmented": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "slider": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "steps": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "timeline": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "statistic": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "watermark": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "floatButton": {
        "type": "FloatButtonDefaults",
        "optional": true
      },
      "floatButtonGroup": {
        "type": "FloatButtonGroupDefaults",
        "optional": true
      },
      "qrcode": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "borderBeam": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "collapse": {
        "type": "CollapseDefaults",
        "optional": true
      },
      "anchor": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "rate": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "menu": {
        "type": "MenuDefaults",
        "optional": true
      },
      "dropdown": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "breadcrumb": {
        "type": "BreadcrumbDefaults",
        "optional": true
      },
      "popconfirm": {
        "type": "PopconfirmDefaults",
        "optional": true
      },
      "splitter": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "drawer": {
        "type": "DrawerDefaults",
        "optional": true
      },
      "pagination": {
        "type": "PaginationDefaults",
        "optional": true
      },
      "modal": {
        "type": "ModalDefaults",
        "optional": true
      },
      "tree": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "list": {
        "type": "ListDefaults",
        "optional": true
      },
      "masonry": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "typography": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "image": {
        "type": "ImageDefaults",
        "optional": true
      },
      "notification": {
        "type": "NotificationDefaults",
        "optional": true
      },
      "transfer": {
        "type": "TransferDefaults",
        "optional": true
      },
      "mentions": {
        "type": "MentionsDefaults",
        "optional": true
      },
      "carousel": {
        "type": "LayoutDefaults",
        "optional": true
      },
      "tour": {
        "type": "TourDefaults",
        "optional": true
      },
      "calendar": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "datePicker": {
        "type": "DatePickerDefaults",
        "optional": true
      },
      "timePicker": {
        "type": "DatePickerDefaults",
        "optional": true
      },
      "rangePicker": {
        "type": "RangePickerDefaults",
        "optional": true
      },
      "table": {
        "type": "TableDefaults",
        "optional": true
      },
      "colorPicker": {
        "type": "ColorPickerDefaults",
        "optional": true
      },
      "listy": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "cascader": {
        "type": "CascaderDefaults",
        "optional": true
      },
      "treeSelect": {
        "type": "TreeSelectDefaults",
        "optional": true
      },
      "message": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "app": {
        "type": "AppDefaults",
        "optional": true
      },
      "upload": {
        "type": "UploadDefaults",
        "optional": true
      }
    },
    "ConfigResolved": {
      "renderMode": {
        "type": "string",
        "enum": ["auto", "browser", "server"],
        "optional": true
      },
      "dividerVariant": {
        "type": "string",
        "enum": ["solid", "dashed", "dotted"],
        "optional": true
      },
      "stepsVariant": {
        "type": "string",
        "enum": ["filled", "outlined"],
        "optional": true
      },
      "timelineVariant": {
        "type": "string",
        "enum": ["filled", "outlined"],
        "optional": true
      },
      "checkbox": { "type": "SemanticDefaults", "optional": true },
      "formPresentation": { "type": "FormPresentationDefaults", "optional": true },
      "popupOverflow": { "type": "string", "enum": ["viewport", "scroll"], "optional": true },
      "renderEmpty": { "type": "[]ConfigEmptyContent", "optional": true, "preserveEmpty": true },
      "prefixCls": {
        "type": "string"
      },
      "size": {
        "type": "string",
        "enum": ["small", "medium", "middle", "large"]
      },
      "disabled": {
        "type": "boolean"
      },
      "direction": {
        "type": "string",
        "enum": ["ltr", "rtl"]
      },
      "locale": {
        "type": "LocaleSpec"
      },
      "formMessages": {
        "type": "FormMessages",
        "optional": true
      },
      "formScroll": {
        "type": "FormScroll",
        "optional": true
      },
      "formProvider": {
        "type": "string",
        "optional": true
      },
      "switch": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "wave": {
        "type": "WaveConfig",
        "optional": true
      },
      "iconPrefixCls": {
        "type": "string"
      },
      "warning": {
        "type": "WarningConfig",
        "optional": true
      },
      "divider": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "flex": {
        "type": "FlexDefaults",
        "optional": true
      },
      "empty": {
        "type": "EmptyDefaults",
        "optional": true
      },
      "space": {
        "type": "SpaceDefaults",
        "optional": true
      },
      "skeleton": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "layout": {
        "type": "LayoutDefaults",
        "optional": true
      },
      "tag": {
        "type": "TagDefaults",
        "optional": true
      },
      "alert": {
        "type": "AlertDefaults",
        "optional": true
      },
      "result": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "radio": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "spin": {
        "type": "SpinDefaults",
        "optional": true
      },
      "badge": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "ribbon": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "tooltip": {
        "type": "TooltipDefaults",
        "optional": true
      },
      "popupContainer": {
        "type": "string",
        "optional": true
      },
      "progress": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "popover": {
        "type": "PopoverDefaults",
        "optional": true
      },
      "avatar": {
        "type": "LayoutDefaults",
        "optional": true
      },
      "card": {
        "type": "CardDefaults",
        "optional": true
      },
      "cardMeta": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "tabs": {
        "type": "TabsDefaults",
        "optional": true
      },
      "variant": {
        "type": "string",
        "enum": ["outlined", "borderless", "filled", "underlined"],
        "optional": true
      },
      "input": {
        "type": "InputDefaults",
        "optional": true
      },
      "inputNumber": {
        "type": "InputNumberDefaults",
        "optional": true
      },
      "inputSearch": {
        "type": "InputSearchDefaults",
        "optional": true
      },
      "button": {
        "type": "ButtonDefaults",
        "optional": true
      },
      "inputPassword": {
        "type": "InputPasswordDefaults",
        "optional": true
      },
      "textArea": {
        "type": "InputDefaults",
        "optional": true
      },
      "otp": {
        "type": "OTPDefaults",
        "optional": true
      },
      "affix": {
        "type": "LayoutDefaults",
        "optional": true
      },
      "targetContainer": {
        "type": "ContainerTarget",
        "optional": true
      },
      "autoComplete": {
        "type": "AutoCompleteDefaults",
        "optional": true
      },
      "select": {
        "type": "SelectDefaults",
        "optional": true
      },
      "virtual": {
        "type": "boolean",
        "optional": true
      },
      "popupMatchSelectWidth": {
        "type": "json",
        "optional": true
      },
      "descriptions": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "segmented": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "slider": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "steps": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "timeline": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "statistic": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "watermark": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "floatButton": {
        "type": "FloatButtonDefaults",
        "optional": true
      },
      "floatButtonGroup": {
        "type": "FloatButtonGroupDefaults",
        "optional": true
      },
      "qrcode": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "borderBeam": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "collapse": {
        "type": "CollapseDefaults",
        "optional": true
      },
      "anchor": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "rate": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "menu": {
        "type": "MenuDefaults",
        "optional": true
      },
      "dropdown": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "breadcrumb": {
        "type": "BreadcrumbDefaults",
        "optional": true
      },
      "popconfirm": {
        "type": "PopconfirmDefaults",
        "optional": true
      },
      "splitter": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "drawer": {
        "type": "DrawerDefaults",
        "optional": true
      },
      "pagination": {
        "type": "PaginationDefaults",
        "optional": true
      },
      "modal": {
        "type": "ModalDefaults",
        "optional": true
      },
      "tree": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "list": {
        "type": "ListDefaults",
        "optional": true
      },
      "masonry": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "typography": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "image": {
        "type": "ImageDefaults",
        "optional": true
      },
      "notification": {
        "type": "NotificationDefaults",
        "optional": true
      },
      "transfer": {
        "type": "TransferDefaults",
        "optional": true
      },
      "mentions": {
        "type": "MentionsDefaults",
        "optional": true
      },
      "carousel": {
        "type": "LayoutDefaults",
        "optional": true
      },
      "tour": {
        "type": "TourDefaults",
        "optional": true
      },
      "calendar": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "datePicker": {
        "type": "DatePickerDefaults",
        "optional": true
      },
      "timePicker": {
        "type": "DatePickerDefaults",
        "optional": true
      },
      "rangePicker": {
        "type": "RangePickerDefaults",
        "optional": true
      },
      "table": {
        "type": "TableDefaults",
        "optional": true
      },
      "colorPicker": {
        "type": "ColorPickerDefaults",
        "optional": true
      },
      "listy": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "cascader": {
        "type": "CascaderDefaults",
        "optional": true
      },
      "treeSelect": {
        "type": "TreeSelectDefaults",
        "optional": true
      },
      "message": {
        "type": "SemanticDefaults",
        "optional": true
      },
      "app": {
        "type": "AppDefaults",
        "optional": true
      },
      "upload": {
        "type": "UploadDefaults",
        "optional": true
      }
    },
    "ValueBinding": {
      "model": {
        "type": "string"
      },
      "path": {
        "type": "[]json"
      }
    },
    "ModelPatch": {
      "path": {
        "type": "[]json"
      },
      "value": {
        "type": "json"
      },
      "merge": {
        "type": "boolean"
      }
    },
    "FormRule": {
      "type": {
        "type": "string",
        "optional": true,
        "enum": [
          "string",
          "number",
          "integer",
          "float",
          "boolean",
          "array",
          "object",
          "enum",
          "email",
          "tel",
          "url",
          "hex",
          "pattern",
          "any",
          "date",
          "method",
          "regexp"
        ]
      },
      "required": {
        "type": "boolean",
        "optional": true
      },
      "min": {
        "type": "number",
        "optional": true
      },
      "max": {
        "type": "number",
        "optional": true
      },
      "len": {
        "type": "number",
        "optional": true
      },
      "pattern": {
        "type": "string",
        "optional": true
      },
      "enum": {
        "type": "[]json",
        "optional": true
      },
      "message": {
        "type": "string",
        "optional": true
      },
      "whitespace": {
        "type": "boolean",
        "optional": true
      },
      "warningOnly": {
        "type": "boolean",
        "optional": true
      },
      "equalTo": {
        "type": "[]json",
        "optional": true
      },
      "validator": {
        "type": "FormValidator",
        "optional": true
      },
      "triggers": {
        "type": "FormTriggers",
        "optional": true
      },
      "fields": {
        "type": "map:FormRule",
        "optional": true
      },
      "defaultField": {
        "type": "FormRule",
        "optional": true
      },
      "transform": {
        "type": "Expression",
        "optional": true
      }
    },
    "FormField": {
      "form": {
        "type": "string"
      },
      "name": {
        "type": "[]json"
      },
      "binding": {
        "type": "ValueBinding"
      },
      "label": {
        "type": "string"
      },
      "rules": {
        "type": "[]FormRule"
      },
      "dependencies": {
        "type": "[][]json"
      },
      "normalize": {
        "type": "Expression",
        "optional": true
      },
      "control": {
        "type": "string"
      },
      "preserve": {
        "type": "boolean"
      },
      "preserveInherited": {
        "type": "boolean"
      },
      "noStyle": {
        "type": "boolean"
      },
      "parent": {
        "type": "string"
      },
      "notifyParent": {
        "type": "boolean"
      },
      "initialValue": {
        "type": "json",
        "optional": true
      },
      "triggers": {
        "type": "FormTriggers"
      },
      "validationOrder": {
        "type": "string",
        "enum": ["all", "first", "parallel"]
      },
      "debounce": {
        "type": "integer"
      },
      "messageVariables": {
        "type": "map:string",
        "optional": true
      }
    },
    "FormControlAdapter": {
      "tag": { "type": "string", "enum": ["input", "textarea", "select"], "optional": true },
      "multiple": { "type": "boolean", "optional": true },
      "valueProp": { "type": "string", "enum": ["value", "checked"] },
      "trigger": { "type": "string", "enum": ["input", "change"] },
      "valueProps": { "type": "Expression", "optional": true },
      "fromEvent": { "type": "Expression", "optional": true }
    },
    "FormConfig": {
      "fields": {
        "type": "FormFields",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      },
      "hashClass": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "preserve": {
        "type": "boolean"
      },
      "clearOnDestroy": {
        "type": "boolean"
      },
      "model": {
        "type": "string"
      },
      "codec": {
        "type": "Codec"
      },
      "initial": {
        "type": "json"
      },
      "onFinish": {
        "type": "Binding",
        "optional": true
      },
      "onFailed": {
        "type": "Binding",
        "optional": true
      },
      "layout": {
        "type": "string",
        "enum": ["horizontal", "vertical", "inline"]
      },
      "lists": {
        "type": "[]FormList",
        "optional": true
      },
      "onList": {
        "type": "Binding",
        "optional": true
      },
      "values": {
        "type": "json",
        "optional": true
      },
      "triggers": {
        "type": "FormTriggers"
      },
      "messages": {
        "type": "FormMessages",
        "optional": true
      },
      "scrollToFirstError": {
        "type": "FormScroll",
        "optional": true
      },
      "onValuesChange": {
        "type": "Binding",
        "optional": true
      },
      "onFieldsChange": {
        "type": "Binding",
        "optional": true
      },
      "name": {
        "type": "string",
        "optional": true
      },
      "provider": {
        "type": "string",
        "optional": true
      },
      "fieldRegion": {
        "type": "string",
        "optional": true
      },
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      },
      "rootPrefix": {
        "type": "string"
      }
    },
    "ValidationResult": {
      "errors": {
        "type": "[]string"
      }
    },
    "FormValidator": {
      "binding": {
        "type": "Binding"
      },
      "values": {
        "type": "Codec"
      }
    },
    "FormList": {
      "id": {
        "type": "string"
      },
      "name": {
        "type": "[]json"
      },
      "keys": {
        "type": "[]integer"
      },
      "next": {
        "type": "integer"
      },
      "rules": {
        "type": "[]FormRule",
        "optional": true
      },
      "initialValue": {
        "type": "json",
        "optional": true
      },
      "triggers": {
        "type": "FormTriggers"
      }
    },
    "FormListOperation": {
      "kind": {
        "type": "string",
        "enum": ["add", "remove", "move", "reset", "refresh"]
      },
      "name": {
        "type": "[]json"
      },
      "indexes": {
        "type": "[]integer"
      },
      "value": {
        "type": "json"
      },
      "resetNames": {
        "type": "FormNames",
        "optional": true
      },
      "resetLists": {
        "type": "FormNames",
        "optional": true
      }
    },
    "FormTriggers": {
      "events": {
        "type": "[]string"
      }
    },
    "FormMessages": {
      "default": {
        "type": "string",
        "optional": true
      },
      "required": {
        "type": "string",
        "optional": true
      },
      "enum": {
        "type": "string",
        "optional": true
      },
      "whitespace": {
        "type": "string",
        "optional": true
      },
      "date": {
        "type": "FormDateMessages",
        "optional": true
      },
      "types": {
        "type": "FormTypeMessages",
        "optional": true
      },
      "string": {
        "type": "FormRangeMessages",
        "optional": true
      },
      "number": {
        "type": "FormRangeMessages",
        "optional": true
      },
      "array": {
        "type": "FormRangeMessages",
        "optional": true
      },
      "pattern": {
        "type": "FormPatternMessages",
        "optional": true
      }
    },
    "FormDateMessages": {
      "format": {
        "type": "string",
        "optional": true
      },
      "parse": {
        "type": "string",
        "optional": true
      },
      "invalid": {
        "type": "string",
        "optional": true
      }
    },
    "FormTypeMessages": {
      "string": {
        "type": "string",
        "optional": true
      },
      "method": {
        "type": "string",
        "optional": true
      },
      "array": {
        "type": "string",
        "optional": true
      },
      "object": {
        "type": "string",
        "optional": true
      },
      "number": {
        "type": "string",
        "optional": true
      },
      "date": {
        "type": "string",
        "optional": true
      },
      "boolean": {
        "type": "string",
        "optional": true
      },
      "integer": {
        "type": "string",
        "optional": true
      },
      "float": {
        "type": "string",
        "optional": true
      },
      "regexp": {
        "type": "string",
        "optional": true
      },
      "email": {
        "type": "string",
        "optional": true
      },
      "tel": {
        "type": "string",
        "optional": true
      },
      "url": {
        "type": "string",
        "optional": true
      },
      "hex": {
        "type": "string",
        "optional": true
      }
    },
    "FormRangeMessages": {
      "len": {
        "type": "string",
        "optional": true
      },
      "min": {
        "type": "string",
        "optional": true
      },
      "max": {
        "type": "string",
        "optional": true
      },
      "range": {
        "type": "string",
        "optional": true
      }
    },
    "FormPatternMessages": {
      "mismatch": {
        "type": "string",
        "optional": true
      }
    },
    "FormFieldData": {
      "name": {
        "type": "[]json"
      },
      "value": {
        "type": "json",
        "optional": true
      },
      "errors": {
        "type": "FormFieldMessages",
        "optional": true
      },
      "warnings": {
        "type": "FormFieldMessages",
        "optional": true
      },
      "touched": {
        "type": "boolean",
        "optional": true
      },
      "validating": {
        "type": "boolean",
        "optional": true
      }
    },
    "FormFields": {
      "fields": {
        "type": "[]FormFieldData"
      }
    },
    "FormScrollOptions": {
      "behavior": {
        "type": "string",
        "enum": ["auto", "smooth", "instant"]
      },
      "block": {
        "type": "string",
        "enum": ["start", "center", "end", "nearest"]
      },
      "inline": {
        "type": "string",
        "enum": ["start", "center", "end", "nearest"]
      },
      "scrollMode": {
        "type": "string",
        "enum": ["always", "if-needed"]
      },
      "focus": {
        "type": "boolean"
      },
      "boundary": {
        "type": "string"
      },
      "skipOverflowHiddenElements": {
        "type": "boolean"
      }
    },
    "FormScroll": {
      "enabled": {
        "type": "boolean"
      },
      "options": {
        "type": "FormScrollOptions"
      }
    },
    "FormFieldScroll": {
      "name": {
        "type": "[]json"
      },
      "options": {
        "type": "FormScrollOptions"
      }
    },
    "FormFieldMessages": {
      "messages": {
        "type": "[]string"
      }
    },
    "CheckboxGroupConfig": {
      "semantics": {
        "type": "[]SemanticState",
        "optional": true
      },
      "value": {
        "type": "[]json"
      },
      "controlled": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      },
      "item": {
        "type": "Codec"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      }
    },
    "CheckboxGroupOption": {
      "events": { "type": "[]DOMListener", "optional": true },
      "semantics": { "type": "[]SemanticState", "optional": true },
      "value": {
        "type": "json"
      },
      "disabled": {
        "type": "boolean"
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "indeterminate": {
        "type": "boolean"
      }
    },
    "ComputedArray": {
      "length": {
        "type": "integer"
      },
      "items": {
        "type": "map:ComputedValue"
      }
    },
    "ComputedObject": {
      "fields": {
        "type": "map:ComputedValue"
      }
    },
    "ComputedValue": {
      "kind": {
        "type": "string",
        "enum": ["undefined", "null", "boolean", "string", "number", "array", "object"]
      },
      "scalar": {
        "type": "json",
        "optional": true
      },
      "number": {
        "type": "string",
        "optional": true
      },
      "array": {
        "type": "ComputedArray",
        "optional": true
      },
      "object": {
        "type": "ComputedObject",
        "optional": true
      }
    },
    "ExpressionObject": {
      "fields": {
        "type": "map:Expression"
      }
    },
    "Expression": {
      "op": {
        "type": "string"
      },
      "args": {
        "type": "[]Expression",
        "optional": true
      },
      "value": {
        "type": "json",
        "optional": true
      },
      "object": {
        "type": "ExpressionObject",
        "optional": true
      }
    },
    "FormItemStatus": {
      "form": {
        "type": "string"
      },
      "parent": {
        "type": "string"
      },
      "noStyle": {
        "type": "boolean"
      },
      "feedback": {
        "type": "boolean",
        "optional": true
      },
      "status": {
        "type": "string",
        "enum": ["", "success", "warning", "error", "validating"],
        "optional": true
      }
    },
    "FormNames": {
      "paths": {
        "type": "[][]json"
      }
    },
    "FormQuery": {
      "kind": {
        "type": "string",
        "enum": [
          "value",
          "values",
          "errors",
          "warnings",
          "fields-errors",
          "touched",
          "fields-touched",
          "validating",
          "fields-validating",
          "instance"
        ]
      },
      "name": {
        "type": "[]json",
        "optional": true
      },
      "names": {
        "type": "FormNames",
        "optional": true
      },
      "all": {
        "type": "boolean"
      },
      "allTouched": {
        "type": "boolean"
      },
      "filter": {
        "type": "Expression",
        "optional": true
      }
    },
    "FormRead": {
      "form": {
        "type": "string"
      },
      "model": {
        "type": "string"
      },
      "query": {
        "type": "FormQuery"
      },
      "result": {
        "type": "Codec"
      },
      "selectors": {
        "type": "[]Expression",
        "optional": true
      },
      "instance": {
        "type": "string",
        "optional": true
      }
    },
    "FormCapture": {
      "read": {
        "type": "FormRead"
      },
      "destination": {
        "type": "string"
      }
    },
    "FormWatch": {
      "read": {
        "type": "FormRead"
      },
      "preserve": {
        "type": "boolean"
      },
      "format": {
        "type": "string",
        "enum": ["text", "json"]
      },
      "placeholder": {
        "type": "string"
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      }
    },
    "FormValidate": {
      "read": {
        "type": "FormRead"
      },
      "recursive": {
        "type": "boolean"
      },
      "dirty": {
        "type": "boolean"
      },
      "validateOnly": {
        "type": "boolean"
      },
      "onSuccess": {
        "type": "Binding",
        "optional": true
      },
      "onFailure": {
        "type": "Binding",
        "optional": true
      }
    },
    "FormHandle": {
      "form": {
        "type": "string"
      },
      "model": {
        "type": "string"
      },
      "token": {
        "type": "string"
      },
      "codec": {
        "type": "string"
      }
    },
    "FormInstanceAction": {
      "token": {
        "type": "string"
      },
      "operations": {
        "type": "[]Command"
      }
    },
    "FormProviderConfig": {
      "parent": {
        "type": "string"
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onFinish": {
        "type": "Binding",
        "optional": true
      }
    },
    "FormItemPresentation": {
      "layout": {
        "type": "string",
        "enum": ["horizontal", "vertical", "inline"]
      },
      "rootClass": {
        "type": "string"
      },
      "class": {
        "type": "string"
      },
      "label": {
        "type": "string"
      },
      "help": {
        "type": "string"
      },
      "helpSet": {
        "type": "boolean"
      },
      "hideHelp": {
        "type": "boolean"
      },
      "extra": {
        "type": "string"
      },
      "hidden": {
        "type": "boolean"
      },
      "required": {
        "type": "boolean"
      },
      "noStyle": {
        "type": "boolean"
      }
    },
    "FormItemContext": {
      "owner": {
        "type": "string"
      },
      "presentation": {
        "type": "FormItemPresentation"
      },
      "status": {
        "type": "FormItemStatus"
      },
      "field": {
        "type": "FormField",
        "optional": true
      }
    },
    "FormSync": {
      "marker": {
        "type": "string"
      }
    },
    "SemanticStyle": {
      "part": {
        "type": "string"
      },
      "properties": {
        "type": "map:string"
      },
      "order": {
        "type": "[]string",
        "optional": true
      },
      "numberProperties": {
        "type": "[]string",
        "optional": true
      }
    },
    "SemanticDefaults": {
      "class": {
        "type": "string"
      },
      "style": {
        "type": "map:string"
      },
      "classNames": {
        "type": "map:string"
      },
      "styles": {
        "type": "[]SemanticStyle"
      },
      "resolve": {
        "type": "SemanticResolverRef",
        "optional": true
      }
    },
    "SemanticState": {
      "key": {
        "type": "string"
      },
      "classNames": {
        "type": "map:string"
      },
      "styles": {
        "type": "[]SemanticStyle"
      }
    },
    "SwitchConfig": {
      "checked": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      },
      "loading": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      },
      "autoFocus": {
        "type": "boolean"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      }
    },
    "SemanticResolverRef": {
      "name": {
        "type": "string"
      },
      "component": {
        "type": "string"
      },
      "registry": {
        "type": "string"
      }
    },
    "SemanticResolverDefinition": {
      "name": {
        "type": "string"
      },
      "component": {
        "type": "string"
      }
    },
    "SemanticRuntime": {
      "definitions": {
        "type": "[]SemanticResolverDefinition"
      },
      "stamp": {
        "type": "string"
      }
    },
    "DOMListener": {
      "type": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      },
      "capture": {
        "type": "boolean"
      },
      "passive": {
        "type": "boolean"
      },
      "preventDefault": {
        "type": "boolean"
      },
      "stopPropagation": {
        "type": "boolean"
      }
    },
    "WaveKeyframe": {
      "offset": {
        "type": "number"
      },
      "style": {
        "type": "map:string"
      },
      "styles": {
        "type": "map:Expression"
      }
    },
    "WaveLayer": {
      "class": {
        "type": "string"
      },
      "text": {
        "type": "string"
      },
      "style": {
        "type": "map:string"
      },
      "styles": {
        "type": "map:Expression"
      },
      "keyframes": {
        "type": "[]WaveKeyframe"
      },
      "duration": {
        "type": "Expression"
      },
      "delay": {
        "type": "Expression"
      },
      "easing": {
        "type": "Expression"
      },
      "iterations": {
        "type": "integer"
      },
      "loop": {
        "type": "boolean"
      },
      "when": {
        "type": "Expression",
        "optional": true
      }
    },
    "WaveEffect": {
      "layers": {
        "type": "[]WaveLayer"
      }
    },
    "WaveConfig": {
      "disabled": {
        "type": "boolean"
      },
      "triggerType": {
        "type": "string",
        "enum": ["click", "mousedown", "mouseup", "pointerdown", "pointerup"]
      },
      "showEffect": {
        "type": "WaveEffect",
        "optional": true
      }
    },
    "WarningConfig": {
      "strict": {
        "type": "boolean",
        "optional": true
      }
    },
    "DevWarning": {
      "component": {
        "type": "string"
      },
      "kind": {
        "type": "string",
        "enum": ["deprecated", "usage", "breaking", "token"]
      },
      "message": {
        "type": "string"
      },
      "strict": {
        "type": "boolean"
      }
    },
    "CSSVarConfig": {
      "prefix": {
        "type": "string",
        "optional": true
      },
      "key": {
        "type": "string",
        "optional": true
      }
    },
    "DividerConfig": {
      "semantics": {
        "type": "[]SemanticState"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "hashClass": {
        "type": "string"
      }
    },
    "FlexDefaults": {
      "vertical": {
        "type": "boolean",
        "optional": true
      },
      "class": {
        "type": "string"
      },
      "style": {
        "type": "map:string"
      }
    },
    "FlexConfig": {
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "autoFocus": {
        "type": "boolean"
      }
    },
    "ContentRef": {
      "name": {
        "type": "string"
      },
      "registry": {
        "type": "string"
      }
    },
    "ContentNode": {
      "kind": {
        "type": "string",
        "enum": ["undefined", "null", "bool", "text", "number", "ref", "builtin"]
      },
      "text": {
        "type": "string",
        "optional": true
      },
      "number": {
        "type": "number",
        "optional": true
      },
      "boolean": {
        "type": "boolean",
        "optional": true
      },
      "ref": {
        "type": "ContentRef",
        "optional": true
      }
    },
    "ContentRuntime": {
      "names": {
        "type": "[]string"
      },
      "stamp": {
        "type": "string"
      },
      "roots": {
        "type": "[]string",
        "optional": true
      }
    },
    "EmptyDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "image": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "EmptyConfig": {
      "semantics": {
        "type": "[]SemanticState"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      }
    },
    "CompactContext": {
      "size": {
        "type": "string",
        "enum": ["small", "medium", "middle", "large"]
      },
      "orientation": {
        "type": "string",
        "enum": ["horizontal", "vertical"]
      },
      "first": {
        "type": "boolean"
      },
      "last": {
        "type": "boolean"
      }
    },
    "LayoutContext": {
      "tooltipProvider": {
        "type": "TooltipProviderContext",
        "optional": true
      },
      "tooltipUnique": {
        "type": "string"
      },
      "compact": {
        "type": "CompactContext",
        "optional": true
      },
      "grid": {
        "type": "GridRowContext",
        "optional": true
      },
      "layout": {
        "type": "LayoutOwner",
        "optional": true
      },
      "sider": {
        "type": "SiderOwner",
        "optional": true
      },
      "radio": {
        "type": "RadioContext",
        "optional": true
      },
      "avatar": {
        "type": "AvatarContext",
        "optional": true
      },
      "formVariant": {
        "type": "FormVariantContext",
        "optional": true
      },
      "floatGroup": {
        "type": "FloatGroupContext",
        "optional": true
      },
      "anchor": {
        "type": "AnchorContext",
        "optional": true
      },
      "app": {
        "type": "AppContext",
        "optional": true
      }
    },
    "SpaceSize": {
      "horizontal": {
        "type": "SpaceGap"
      },
      "vertical": {
        "type": "SpaceGap"
      },
      "pair": {
        "type": "boolean"
      }
    },
    "SpaceDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "size": {
        "type": "SpaceSize",
        "optional": true
      }
    },
    "SpaceConfig": {
      "kind": {
        "type": "string",
        "enum": ["space", "compact", "addon"]
      },
      "events": {
        "type": "[]DOMListener"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      }
    },
    "SpaceGap": {
      "preset": {
        "type": "string",
        "enum": ["small", "medium", "middle", "large"],
        "optional": true
      },
      "number": {
        "type": "number",
        "optional": true
      }
    },
    "SkeletonConfig": {
      "kind": {
        "type": "string",
        "enum": ["main", "avatar", "button", "input", "image", "node"]
      },
      "rows": {
        "type": "integer"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "active": {
        "type": "boolean"
      }
    },
    "GridGap": {
      "number": {
        "type": "number",
        "optional": true
      },
      "text": {
        "type": "string",
        "optional": true
      },
      "empty": {
        "type": "boolean",
        "optional": true
      }
    },
    "GridGutter": {
      "scalar": {
        "type": "GridGap",
        "optional": true
      },
      "responsive": {
        "type": "GridResponsiveGutter",
        "optional": true
      }
    },
    "GridRowContext": {
      "owner": {
        "type": "string"
      },
      "horizontal": {
        "type": "GridGutter",
        "optional": true
      },
      "vertical": {
        "type": "GridGutter",
        "optional": true
      },
      "wrap": {
        "type": "boolean",
        "optional": true
      },
      "point": {
        "type": "string",
        "enum": [
          "ssr",
          "none",
          "xs",
          "sm",
          "sm-xs",
          "md",
          "md-xs",
          "lg",
          "lg-xs",
          "xl",
          "xl-xs",
          "xxl",
          "xxl-xs",
          "xxxl",
          "xxxl-xs"
        ]
      }
    },
    "GridConfig": {
      "kind": {
        "type": "string",
        "enum": ["row", "col", "observer"]
      },
      "baseClass": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "row": {
        "type": "GridRowContext",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "rules": {
        "type": "[]GridRule"
      },
      "variables": {
        "type": "map:string"
      },
      "media": {
        "type": "map:number"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      },
      "queries": {
        "type": "map:string"
      }
    },
    "GridResponsiveGutter": {
      "values": {
        "type": "map:GridGap"
      }
    },
    "GridRule": {
      "point": {
        "type": "string",
        "enum": [
          "base",
          "ssr",
          "none",
          "xs",
          "sm",
          "sm-xs",
          "md",
          "md-xs",
          "lg",
          "lg-xs",
          "xl",
          "xl-xs",
          "xxl",
          "xxl-xs",
          "xxxl",
          "xxxl-xs"
        ]
      },
      "properties": {
        "type": "map:string"
      }
    },
    "LayoutDefaults": {
      "class": {
        "type": "string"
      },
      "style": {
        "type": "map:string"
      }
    },
    "LayoutOwner": {
      "owner": {
        "type": "string"
      }
    },
    "SiderOwner": {
      "owner": {
        "type": "string"
      },
      "collapsed": {
        "type": "boolean"
      }
    },
    "SiderOptions": {
      "collapsed": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "collapsible": {
        "type": "boolean"
      },
      "zero": {
        "type": "boolean"
      },
      "trigger": {
        "type": "string",
        "enum": ["hidden", "default", "custom"]
      },
      "reverse": {
        "type": "boolean"
      },
      "breakpoint": {
        "type": "string"
      },
      "onCollapse": {
        "type": "Binding",
        "optional": true
      },
      "onBreakpoint": {
        "type": "Binding",
        "optional": true
      },
      "iconPrefix": {
        "type": "string"
      },
      "prepared": {
        "type": "boolean"
      }
    },
    "LayoutConfig": {
      "kind": {
        "type": "string",
        "enum": ["layout", "header", "footer", "content", "sider"]
      },
      "baseClass": {
        "type": "string"
      },
      "layout": {
        "type": "LayoutOwner",
        "optional": true
      },
      "sider": {
        "type": "SiderOwner",
        "optional": true
      },
      "hasSider": {
        "type": "boolean",
        "optional": true
      },
      "declaredSider": {
        "type": "boolean"
      },
      "states": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "options": {
        "type": "SiderOptions",
        "optional": true
      },
      "rtl": {
        "type": "boolean"
      }
    },
    "ThemeTokenConsumer": {
      "component": {
        "type": "string"
      },
      "theme": {
        "type": "string"
      }
    },
    "TagDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "variant": {
        "type": "string"
      },
      "closable": {
        "type": "boolean",
        "optional": true
      },
      "closeIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "closeRenderer": {
        "type": "ContentRef",
        "optional": true
      },
      "closeAttrs": {
        "type": "map:string"
      }
    },
    "TagConfig": {
      "kind": {
        "type": "string",
        "enum": ["tag", "checkable", "group-item"]
      },
      "disabled": {
        "type": "boolean"
      },
      "checked": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "href": {
        "type": "boolean"
      },
      "wave": {
        "type": "boolean"
      },
      "cancelClose": {
        "type": "boolean"
      },
      "cancelCloseWhen": {
        "type": "Condition",
        "optional": true
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "onClose": {
        "type": "Binding",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      },
      "closeEvents": {
        "type": "[]DOMListener"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "group": {
        "type": "string",
        "optional": true
      },
      "iconPrefix": {
        "type": "string"
      }
    },
    "TagGroupConfig": {
      "multiple": {
        "type": "boolean"
      },
      "value": {
        "type": "json"
      },
      "controlled": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      },
      "item": {
        "type": "Codec"
      },
      "options": {
        "type": "[]json"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      }
    },
    "AlertCloseDefaults": {
      "icon": {
        "type": "ContentNode",
        "optional": true
      },
      "attrs": {
        "type": "map:string"
      }
    },
    "AlertDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "variant": {
        "type": "string"
      },
      "closable": {
        "type": "boolean",
        "optional": true
      },
      "close": {
        "type": "AlertCloseDefaults",
        "optional": true
      },
      "closeIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "successIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "infoIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "warningIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "errorIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "AlertConfig": {
      "closable": {
        "type": "boolean"
      },
      "closeDisabled": {
        "type": "boolean"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "closeEvents": {
        "type": "[]DOMListener"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "onClose": {
        "type": "Binding",
        "optional": true
      },
      "afterClose": {
        "type": "Binding",
        "optional": true
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "iconPrefix": {
        "type": "string"
      }
    },
    "ResultConfig": {
      "semantics": {
        "type": "[]SemanticState"
      },
      "iconPrefix": {
        "type": "string"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      }
    },
    "RadioConfig": {
      "checked": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "wrapperChecked": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "value": {
        "type": "ComputedValue"
      },
      "group": {
        "type": "RadioContext",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "click": {
        "type": "Binding",
        "optional": true
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "button": {
        "type": "boolean"
      },
      "antPrefix": {
        "type": "string"
      },
      "eventValue": {
        "type": "json"
      },
      "stored": {
        "type": "json",
        "optional": true
      }
    },
    "RadioGroupConfig": {
      "controlled": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      },
      "antPrefix": {
        "type": "string"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "context": {
        "type": "RadioContext"
      }
    },
    "RadioContext": {
      "itemSemantics": {
        "type": "SemanticState",
        "optional": true
      },
      "owner": {
        "type": "string"
      },
      "prefix": {
        "type": "string"
      },
      "name": {
        "type": "string",
        "optional": true
      },
      "disabled": {
        "type": "boolean"
      },
      "block": {
        "type": "boolean"
      },
      "inForm": {
        "type": "boolean"
      },
      "optionType": {
        "type": "string",
        "enum": ["", "default", "button"]
      },
      "item": {
        "type": "Codec"
      },
      "value": {
        "type": "ComputedValue"
      }
    },
    "SpinDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "indicatorNode": {
        "type": "ContentNode",
        "optional": true
      },
      "emptyIndicator": {
        "type": "boolean",
        "optional": true
      },
      "indicator": {
        "type": "ContentRef",
        "optional": true
      }
    },
    "SpinConfig": {
      "spinning": {
        "type": "boolean"
      },
      "delay": {
        "type": "number"
      },
      "percent": {
        "type": "number"
      },
      "hasPercent": {
        "type": "boolean"
      },
      "auto": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "percentBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "hasChildren": {
        "type": "boolean"
      },
      "fullscreen": {
        "type": "boolean"
      },
      "customIndicator": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "emptyIndicator": {
        "type": "boolean"
      },
      "ariaBusyOverride": {
        "type": "boolean"
      }
    },
    "BadgeValue": {
      "kind": {
        "type": "string",
        "enum": ["undefined", "null", "bool", "number", "text", "content"]
      },
      "text": {
        "type": "string",
        "optional": true
      },
      "number": {
        "type": "number",
        "optional": true
      },
      "boolean": {
        "type": "boolean",
        "optional": true
      }
    },
    "BadgeConfig": {
      "kind": {
        "type": "string",
        "enum": ["badge", "ribbon"]
      },
      "count": {
        "type": "BadgeValue"
      },
      "text": {
        "type": "BadgeValue"
      },
      "title": {
        "type": "BadgeValue"
      },
      "size": {
        "type": "string"
      },
      "overflowCount": {
        "type": "number"
      },
      "dot": {
        "type": "boolean"
      },
      "showZero": {
        "type": "boolean"
      },
      "hasChildren": {
        "type": "boolean"
      },
      "customRoot": {
        "type": "boolean"
      },
      "status": {
        "type": "string",
        "optional": true
      },
      "color": {
        "type": "string",
        "optional": true
      },
      "placement": {
        "type": "string"
      },
      "scrollPrefix": {
        "type": "string"
      },
      "antPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "textBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "dotBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "zeroBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "customStyle": {
        "type": "map:string"
      }
    },
    "TooltipDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "arrow": {
        "type": "boolean",
        "optional": true
      },
      "pointAtCenter": {
        "type": "boolean",
        "optional": true
      },
      "trigger": {
        "type": "[]string",
        "optional": true
      },
      "enterDelay": {
        "type": "number",
        "optional": true
      },
      "leaveDelay": {
        "type": "number",
        "optional": true
      },
      "unique": {
        "type": "boolean",
        "optional": true
      }
    },
    "TooltipAlign": {
      "points": {
        "type": "[]string",
        "optional": true
      },
      "offset": {
        "type": "[]json",
        "optional": true
      },
      "targetOffset": {
        "type": "[]json",
        "optional": true
      },
      "adjustX": {
        "type": "json",
        "optional": true
      },
      "adjustY": {
        "type": "json",
        "optional": true
      },
      "shiftX": {
        "type": "json",
        "optional": true
      },
      "shiftY": {
        "type": "json",
        "optional": true
      },
      "dynamicInset": {
        "type": "boolean",
        "optional": true
      },
      "autoArrow": {
        "type": "boolean",
        "optional": true
      },
      "htmlRegion": {
        "type": "string",
        "optional": true
      },
      "resetOverflow": {
        "type": "boolean",
        "optional": true
      }
    },
    "TooltipProviderContext": {
      "theme": {
        "type": "string"
      },
      "grid": {
        "type": "GridRowContext",
        "optional": true
      },
      "layout": {
        "type": "LayoutOwner",
        "optional": true
      },
      "sider": {
        "type": "SiderOwner",
        "optional": true
      },
      "radio": {
        "type": "RadioContext",
        "optional": true
      },
      "avatar": {
        "type": "AvatarContext",
        "optional": true
      },
      "formVariant": {
        "type": "FormVariantContext",
        "optional": true
      },
      "floatGroup": {
        "type": "FloatGroupContext",
        "optional": true
      },
      "anchor": {
        "type": "AnchorContext",
        "optional": true
      },
      "app": {
        "type": "AppContext",
        "optional": true
      }
    },
    "TooltipUniqueProviderConfig": {
      "group": {
        "type": "string"
      }
    },
    "AsyncContent": {
      "slot": { "type": "string" },
      "binding": { "type": "Binding" }
    },
    "TooltipConfig": {
      "arrowWhen": {
        "type": "Condition",
        "optional": true
      },
      "pointAtCenterWhen": {
        "type": "Condition",
        "optional": true
      },
      "contentSource": { "type": "AsyncContent", "optional": true },
      "triggerId": {
        "type": "string"
      },
      "popupId": {
        "type": "string"
      },
      "open": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      },
      "hasTitle": {
        "type": "boolean"
      },
      "title": {
        "type": "ContentNode"
      },
      "titleBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "placement": {
        "type": "string"
      },
      "triggers": {
        "type": "[]string"
      },
      "showArrow": {
        "type": "boolean"
      },
      "pointAtCenter": {
        "type": "boolean"
      },
      "enterDelay": {
        "type": "number"
      },
      "leaveDelay": {
        "type": "number"
      },
      "destroy": {
        "type": "boolean"
      },
      "fresh": {
        "type": "boolean"
      },
      "forceRender": {
        "type": "boolean"
      },
      "openClass": {
        "type": "string"
      },
      "rootClass": {
        "type": "string"
      },
      "rtl": {
        "type": "boolean"
      },
      "prefix": {
        "type": "string"
      },
      "antPrefix": {
        "type": "string"
      },
      "container": {
        "type": "string"
      },
      "unique": {
        "type": "string"
      },
      "color": {
        "type": "string"
      },
      "adjust": {
        "type": "boolean"
      },
      "align": {
        "type": "TooltipAlign"
      },
      "placements": {
        "type": "map:TooltipAlign"
      },
      "zIndex": {
        "type": "number",
        "optional": true
      },
      "motionName": {
        "type": "string"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "afterChange": {
        "type": "Binding",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "contentId": {
        "type": "string"
      },
      "overflow": {
        "type": "TooltipAlign",
        "optional": true
      },
      "keepOpenClasses": {
        "type": "[]string"
      },
      "kind": {
        "type": "string",
        "enum": ["tooltip", "popover"],
        "optional": true
      },
      "overlay": {
        "type": "PopoverOverlay",
        "optional": true
      },
      "popconfirm": {
        "type": "PopconfirmConfig",
        "optional": true
      }
    },
    "ProgressStop": {
      "key": {
        "type": "string"
      },
      "color": {
        "type": "string"
      },
      "position": {
        "type": "number"
      },
      "valid": {
        "type": "boolean"
      }
    },
    "ProgressParameters": {
      "type": {
        "type": "string",
        "enum": ["line", "circle", "dashboard"]
      },
      "status": {
        "type": "string",
        "enum": ["", "normal", "active", "exception", "success"]
      },
      "linecap": {
        "type": "string",
        "enum": ["round", "butt", "square"]
      },
      "sizeKind": {
        "type": "string",
        "enum": ["undefined", "preset", "number", "pair", "object"]
      },
      "sizePreset": {
        "type": "string",
        "enum": ["", "small", "medium", "default"]
      },
      "sizeWidthText": {
        "type": "string"
      },
      "stepsKind": {
        "type": "string",
        "enum": ["undefined", "number", "object"]
      },
      "rounding": {
        "type": "string",
        "enum": ["", "round", "floor", "ceil", "custom"]
      },
      "railColor": {
        "type": "string"
      },
      "colorKind": {
        "type": "string",
        "enum": ["", "solid", "list", "gradient"]
      },
      "color": {
        "type": "string"
      },
      "successColor": {
        "type": "string"
      },
      "gradientFrom": {
        "type": "string"
      },
      "gradientTo": {
        "type": "string"
      },
      "gradientDirection": {
        "type": "string"
      },
      "gapPlacement": {
        "type": "string",
        "enum": ["", "top", "bottom", "left", "right", "start", "end"]
      },
      "infoAlign": {
        "type": "string",
        "enum": ["start", "center", "end"]
      },
      "infoPosition": {
        "type": "string",
        "enum": ["inner", "outer"]
      },
      "percent": {
        "type": "number"
      },
      "successPercent": {
        "type": "number"
      },
      "sizeWidth": {
        "type": "number"
      },
      "sizeHeight": {
        "type": "number"
      },
      "legacyWidth": {
        "type": "number"
      },
      "stepsCount": {
        "type": "number"
      },
      "stepsGap": {
        "type": "number"
      },
      "strokeWidth": {
        "type": "number"
      },
      "gapDegree": {
        "type": "number"
      },
      "customRounded": {
        "type": "number"
      },
      "hasSuccess": {
        "type": "boolean"
      },
      "showInfo": {
        "type": "boolean"
      },
      "hasSizeWidth": {
        "type": "boolean"
      },
      "hasSizeHeight": {
        "type": "boolean"
      },
      "hasStrokeWidth": {
        "type": "boolean"
      },
      "hasGradientDirection": {
        "type": "boolean"
      },
      "hasGap": {
        "type": "boolean"
      },
      "customFormat": {
        "type": "boolean"
      },
      "bright": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "colors": {
        "type": "[]string"
      },
      "stops": {
        "type": "[]ProgressStop"
      },
      "sizeWidthIsString": {
        "type": "boolean"
      }
    },
    "ProgressConfig": {
      "stepCountBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "stepGapBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "gapDegreeBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "gapPlacementBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "parameters": {
        "type": "ProgressParameters"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "successBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "formatHTML": {
        "type": "string"
      },
      "formatTitle": {
        "type": "string",
        "optional": true
      },
      "iconPrefix": {
        "type": "string"
      },
      "icons": {
        "type": "map:string"
      },
      "formatTemplate": {
        "type": "string",
        "optional": true
      },
      "gradientId": {
        "type": "string"
      },
      "ariaNowOverride": {
        "type": "boolean"
      }
    },
    "ProgressIndicatorConfig": {
      "semantics": {
        "type": "[]SemanticState"
      }
    },
    "PopoverDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "arrow": {
        "type": "boolean",
        "optional": true
      },
      "pointAtCenter": {
        "type": "boolean",
        "optional": true
      },
      "trigger": {
        "type": "[]string",
        "optional": true
      },
      "enterDelay": {
        "type": "number",
        "optional": true
      },
      "leaveDelay": {
        "type": "number",
        "optional": true
      }
    },
    "PopoverOverlay": {
      "titleRenderable": {
        "type": "boolean"
      },
      "contentRenderable": {
        "type": "boolean"
      },
      "titleBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "contentBinding": {
        "type": "ValueBinding",
        "optional": true
      }
    },
    "PopoverPanelConfig": {
      "semantics": {
        "type": "[]SemanticState"
      },
      "antPrefix": {
        "type": "string"
      }
    },
    "AvatarSize": {
      "kind": {
        "type": "string",
        "enum": ["preset", "number", "responsive"]
      },
      "preset": {
        "type": "string",
        "optional": true
      },
      "number": {
        "type": "number",
        "optional": true
      },
      "values": {
        "type": "map:number",
        "optional": true
      }
    },
    "AvatarContext": {
      "owner": {
        "type": "string"
      },
      "size": {
        "type": "AvatarSize",
        "optional": true
      },
      "shape": {
        "type": "string"
      }
    },
    "AvatarConfig": {
      "gapBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "kind": {
        "type": "string",
        "enum": ["avatar", "group"]
      },
      "rootPrefix": {
        "type": "string"
      },
      "baseClass": {
        "type": "string"
      },
      "size": {
        "type": "AvatarSize",
        "optional": true
      },
      "shape": {
        "type": "string"
      },
      "gap": {
        "type": "number"
      },
      "srcKind": {
        "type": "string",
        "enum": ["absent", "url", "element", "other"]
      },
      "src": {
        "type": "string"
      },
      "srcSet": {
        "type": "string"
      },
      "srcTruthy": {
        "type": "boolean"
      },
      "hasIcon": {
        "type": "boolean"
      },
      "hasChildren": {
        "type": "boolean"
      },
      "preserveImage": {
        "type": "boolean"
      },
      "preserveImageWhen": {
        "type": "Condition",
        "optional": true
      },
      "srcBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "srcSetBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "textBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onError": {
        "type": "Binding",
        "optional": true
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      },
      "styles": {
        "type": "[]SemanticStyle"
      },
      "context": {
        "type": "AvatarContext",
        "optional": true
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "iconPrefix": {
        "type": "string"
      },
      "srcIdentity": {
        "type": "string"
      },
      "srcSetPresent": {
        "type": "boolean"
      }
    },
    "CardDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless"]
      }
    },
    "CardConfig": {
      "kind": {
        "type": "string",
        "enum": ["card", "grid", "meta"]
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "iconPrefix": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "actionCount": {
        "type": "integer"
      },
      "variantSource": {
        "type": "VariantSource",
        "optional": true
      },
      "variant": {
        "type": "string",
        "enum": ["outlined", "borderless", "filled", "underlined"],
        "optional": true
      }
    },
    "TabsDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "addIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "removeIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "moreIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "more": {
        "type": "TabsMoreDefaults",
        "optional": true
      },
      "indicator": {
        "type": "TabsIndicatorDefaults",
        "optional": true
      }
    },
    "TabsIndicator": {
      "align": {
        "type": "string",
        "enum": ["start", "center", "end"]
      },
      "size": {
        "type": "number",
        "optional": true
      },
      "scale": {
        "type": "TabsIndicatorScale",
        "optional": true
      }
    },
    "TabsIndicatorScale": {
      "factor": {
        "type": "number"
      },
      "offset": {
        "type": "number"
      },
      "min": {
        "type": "number",
        "optional": true
      },
      "max": {
        "type": "number",
        "optional": true
      }
    },
    "TabsItem": {
      "contentSource": { "type": "AsyncContent", "optional": true },
      "key": {
        "type": "string"
      },
      "disabled": {
        "type": "boolean"
      },
      "forceRender": {
        "type": "boolean"
      },
      "destroy": {
        "type": "boolean"
      },
      "removable": {
        "type": "boolean"
      },
      "hasBody": {
        "type": "boolean"
      },
      "className": {
        "type": "string"
      },
      "style": {
        "type": "map:string"
      },
      "hasIcon": {
        "type": "boolean"
      },
      "textLabel": {
        "type": "boolean"
      }
    },
    "TabsMore": {
      "onOpenChange": {
        "type": "Binding",
        "optional": true
      },
      "prefix": {
        "type": "string"
      },
      "className": {
        "type": "string"
      },
      "openClass": {
        "type": "string"
      },
      "container": {
        "type": "string"
      },
      "placement": {
        "type": "string",
        "enum": ["topLeft", "top", "topRight", "bottomLeft", "bottom", "bottomRight"]
      },
      "trigger": {
        "type": "[]string"
      },
      "showAction": {
        "type": "[]string"
      },
      "hideAction": {
        "type": "[]string"
      },
      "visible": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "enterDelay": {
        "type": "number"
      },
      "leaveDelay": {
        "type": "number"
      },
      "destroy": {
        "type": "boolean"
      },
      "autoFocus": {
        "type": "boolean"
      },
      "arrow": {
        "type": "boolean"
      },
      "matchWidth": {
        "type": "boolean"
      },
      "style": {
        "type": "map:string"
      },
      "motion": {
        "type": "string"
      },
      "customOverlay": {
        "type": "boolean"
      },
      "stylePresent": {
        "type": "boolean"
      }
    },
    "TabsConfig": {
      "cardTabChange": {
        "type": "Binding",
        "optional": true
      },
      "kind": {
        "type": "string",
        "enum": ["line", "card", "editable-card"]
      },
      "placement": {
        "type": "string",
        "enum": ["top", "bottom", "left", "right"]
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "rtl": {
        "type": "boolean"
      },
      "items": {
        "type": "[]TabsItem"
      },
      "activeKey": {
        "type": "string"
      },
      "activePresent": {
        "type": "boolean"
      },
      "initialKey": {
        "type": "string"
      },
      "initialPresent": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onEdit": {
        "type": "Binding",
        "optional": true
      },
      "onTabClick": {
        "type": "Binding",
        "optional": true
      },
      "onTabScroll": {
        "type": "Binding",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      },
      "inkAnimated": {
        "type": "boolean"
      },
      "paneAnimated": {
        "type": "boolean"
      },
      "showAdd": {
        "type": "boolean"
      },
      "gutter": {
        "type": "number",
        "optional": true
      },
      "indicator": {
        "type": "TabsIndicator"
      },
      "more": {
        "type": "TabsMore"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "warnings": {
        "type": "[]DevWarning"
      }
    },
    "TabsMoreDefaults": {
      "icon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "TabsIndicatorDefaults": {
      "align": {
        "type": "string",
        "enum": ["start", "center", "end"]
      },
      "size": {
        "type": "number",
        "optional": true
      }
    },
    "InputDefaults": {
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      },
      "semantic": {
        "type": "SemanticDefaults"
      },
      "autoComplete": {
        "type": "string",
        "optional": true
      },
      "allowClear": {
        "type": "InputClearSpec",
        "optional": true
      }
    },
    "InputNumberDefaults": {
      "allowClear": {
        "type": "InputClearSpec",
        "optional": true
      },
      "semantic": {
        "type": "SemanticDefaults"
      },
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      }
    },
    "FormVariantContext": {
      "owner": {
        "type": "string"
      },
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      }
    },
    "VariantChange": {
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      }
    },
    "VariantSource": {
      "explicit": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      },
      "borderless": {
        "type": "boolean"
      },
      "formOwner": {
        "type": "string",
        "optional": true
      }
    },
    "InputClearSpec": {
      "tabIndex": {
        "type": "integer",
        "optional": true
      },
      "label": {
        "type": "string",
        "optional": true
      },
      "enabled": {
        "type": "boolean"
      },
      "object": {
        "type": "boolean"
      },
      "icon": {
        "type": "ContentNode",
        "optional": true
      },
      "disabled": {
        "type": "boolean",
        "optional": true
      }
    },
    "InputFocusOptions": {
      "cursor": {
        "type": "string",
        "enum": ["", "start", "end", "all"]
      },
      "preventScroll": {
        "type": "boolean"
      }
    },
    "InputSelection": {
      "start": {
        "type": "integer"
      },
      "end": {
        "type": "integer"
      },
      "direction": {
        "type": "string",
        "enum": ["forward", "backward", "none"],
        "optional": true
      }
    },
    "InputControl": {
      "action": {
        "type": "string",
        "enum": ["focus", "blur", "select", "selection"]
      },
      "focus": {
        "type": "InputFocusOptions",
        "optional": true
      },
      "selection": {
        "type": "InputSelection",
        "optional": true
      }
    },
    "InputCountNode": {
      "kind": {
        "type": "string",
        "enum": ["expression", "element", "fragment"]
      },
      "expression": {
        "type": "Expression",
        "optional": true
      },
      "tag": {
        "type": "string",
        "optional": true
      },
      "attributes": {
        "type": "map:Expression",
        "optional": true
      },
      "children": {
        "type": "[]InputCountNode",
        "optional": true
      }
    },
    "InputCount": {
      "max": {
        "type": "number",
        "optional": true
      },
      "strategy": {
        "type": "Expression",
        "optional": true
      },
      "formatter": {
        "type": "InputCountNode",
        "optional": true
      },
      "exceedFormatter": {
        "type": "Expression",
        "optional": true
      }
    },
    "InputSearch": {
      "kind": {
        "type": "string",
        "enum": ["standard", "native", "antd"]
      },
      "rootID": {
        "type": "string"
      },
      "buttonID": {
        "type": "string"
      },
      "prefix": {
        "type": "string"
      },
      "loading": {
        "type": "boolean"
      },
      "withButton": {
        "type": "boolean"
      },
      "onSearch": {
        "type": "Binding",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      }
    },
    "ElementConfig": {
      "tag": {
        "type": "string"
      },
      "disabled": {
        "type": "boolean"
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      },
      "semantics": {
        "type": "[]SemanticState"
      }
    },
    "InputSearchDefaults": {
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      },
      "semantic": {
        "type": "SemanticDefaults"
      },
      "searchIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "InputPasswordDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      },
      "icons": {
        "type": "InputPasswordIcons",
        "optional": true
      }
    },
    "InputPasswordIcons": {
      "hidden": {
        "type": "ContentNode",
        "optional": true
      },
      "visible": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "InputPassword": {
      "prefix": {
        "type": "string"
      },
      "enabled": {
        "type": "boolean"
      },
      "visible": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "action": {
        "type": "string",
        "enum": ["click", "hover"]
      },
      "tabIndex": {
        "type": "integer"
      },
      "showLabel": {
        "type": "string"
      },
      "hideLabel": {
        "type": "string"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onVisibleChange": {
        "type": "Binding",
        "optional": true
      }
    },
    "InputTextArea": {
      "autoSize": {
        "type": "boolean"
      },
      "legacyShowCount": {
        "type": "boolean"
      },
      "countClass": {
        "type": "boolean"
      },
      "minRows": {
        "type": "number",
        "optional": true
      },
      "maxRows": {
        "type": "number",
        "optional": true
      },
      "onResize": {
        "type": "Binding",
        "optional": true
      }
    },
    "OTPDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      }
    },
    "InputOTPCell": {
      "owner": {
        "type": "string"
      },
      "index": {
        "type": "integer"
      }
    },
    "InputOTP": {
      "length": {
        "type": "number"
      },
      "value": {
        "type": "string"
      },
      "defaultValue": {
        "type": "string"
      },
      "controlled": {
        "type": "boolean"
      },
      "mask": {
        "type": "boolean"
      },
      "maskText": {
        "type": "string"
      },
      "innerPrefix": {
        "type": "string"
      },
      "variant": {
        "type": "string"
      },
      "variantSource": {
        "type": "VariantSource"
      },
      "callerClass": {
        "type": "string"
      },
      "cellIDs": {
        "type": "[]string"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "formatter": {
        "type": "Expression",
        "optional": true
      },
      "onInput": {
        "type": "Binding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "status": {
        "type": "string",
        "enum": ["", "error", "warning"]
      },
      "valueNull": {
        "type": "boolean"
      }
    },
    "InputOTPControl": {
      "action": {
        "type": "string",
        "enum": ["focus", "blur"]
      }
    },
    "ButtonDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "color": {
        "type": "string",
        "enum": [
          "",
          "default",
          "primary",
          "danger",
          "blue",
          "purple",
          "cyan",
          "green",
          "magenta",
          "pink",
          "red",
          "orange",
          "yellow",
          "volcano",
          "geekblue",
          "gold",
          "lime"
        ]
      },
      "variant": {
        "type": "string",
        "enum": ["", "solid", "outlined", "dashed", "filled", "text", "link"]
      },
      "shape": {
        "type": "string",
        "enum": ["", "default", "square", "circle", "round"]
      },
      "autoInsertSpace": {
        "type": "boolean",
        "optional": true
      },
      "loadingIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "ButtonSearchAppearance": {
      "searchVariant": {
        "type": "string"
      },
      "color": {
        "type": "string"
      },
      "variant": {
        "type": "string",
        "enum": ["solid", "outlined", "dashed", "filled", "text", "link"]
      }
    },
    "ContainerTarget": {
      "kind": {
        "type": "string",
        "enum": ["window", "element", "null", "frame-document"]
      },
      "id": {
        "type": "string",
        "optional": true
      }
    },
    "AffixConfig": {
      "offsetTopBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "offsetBottomBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "target": {
        "type": "ContainerTarget",
        "optional": true
      },
      "offsetTop": {
        "type": "number",
        "optional": true
      },
      "offsetBottom": {
        "type": "number",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      },
      "hashClass": {
        "type": "string"
      },
      "rootClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      }
    },
    "SelectOptionsSource": {
      "model": { "type": "string" },
      "binding": { "type": "Binding" }
    },
    "SelectBoxConfig": {
      "sizeBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "placementBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "hideSelected": {
        "type": "boolean",
        "optional": true
      },
      "optionsExpr": {
        "type": "Expression",
        "optional": true
      },
      "suffixConditions": {
        "type": "[]Expression",
        "optional": true
      },
      "providerSuffixConditions": {
        "type": "[]Expression",
        "optional": true
      },
      "forceArrow": {
        "type": "boolean",
        "optional": true
      },
      "autoComplete": {
        "type": "string",
        "optional": true
      },
      "clearTabIndex": {
        "type": "integer",
        "optional": true
      },
      "popupTemplate": { "type": "string", "enum": ["wrap", "replace"], "optional": true },
      "popupOverflow": { "type": "string", "enum": ["viewport", "scroll"], "optional": true },
      "optionsSource": { "type": "SelectOptionsSource", "optional": true },
      "value": {
        "type": "json",
        "optional": true
      },
      "options": {
        "type": "json"
      },
      "controlled": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      },
      "allowClear": {
        "type": "boolean"
      },
      "searchEnabled": {
        "type": "boolean"
      },
      "searchValue": {
        "type": "string"
      },
      "searchControlled": {
        "type": "boolean"
      },
      "filterOption": {
        "type": "boolean"
      },
      "optionFilterProp": {
        "type": "[]string"
      },
      "optionLabelProp": {
        "type": "string"
      },
      "labelInValue": {
        "type": "boolean"
      },
      "open": {
        "type": "boolean"
      },
      "openControlled": {
        "type": "boolean"
      },
      "defaultActiveFirstOption": {
        "type": "boolean"
      },
      "virtual": {
        "type": "boolean"
      },
      "listHeight": {
        "type": "number"
      },
      "listItemHeight": {
        "type": "number"
      },
      "popupMatchSelectWidth": {
        "type": "json"
      },
      "autoClearSearchValue": {
        "type": "boolean"
      },
      "animation": {
        "type": "string",
        "optional": true
      },
      "transitionName": {
        "type": "string",
        "optional": true
      },
      "openOnFocus": {
        "type": "boolean",
        "optional": true
      },
      "showScrollBar": {
        "type": "boolean",
        "optional": true
      },
      "popupAlign": {
        "type": "TooltipAlign",
        "optional": true
      },
      "builtinPlacements": {
        "type": "map:TooltipAlign",
        "optional": true
      },
      "tokenSeparators": {
        "type": "[]string"
      },
      "tokenSeparatorExpr": {
        "type": "Expression",
        "optional": true
      },
      "autoFocus": {
        "type": "boolean"
      },
      "hashClass": {
        "type": "string"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "mode": {
        "type": "string",
        "enum": ["", "multiple", "tags", "combobox"]
      },
      "placement": {
        "type": "string"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onSearch": {
        "type": "Binding",
        "optional": true
      },
      "onOpenChange": {
        "type": "Binding",
        "optional": true
      },
      "maxCount": {
        "type": "integer",
        "optional": true
      },
      "popupContainer": {
        "type": "string"
      },
      "preparedContent": {
        "type": "boolean"
      },
      "onSelect": {
        "type": "Binding",
        "optional": true
      },
      "onDeselect": {
        "type": "Binding",
        "optional": true
      },
      "onClear": {
        "type": "Binding",
        "optional": true
      },
      "loading": {
        "type": "boolean"
      },
      "showArrow": {
        "type": "boolean"
      },
      "clearLabel": {
        "type": "string"
      },
      "popupClassName": {
        "type": "string"
      },
      "popupStyle": {
        "type": "map:string"
      },
      "presentation": {
        "type": "map:SelectSlot"
      },
      "ownsPresentationContent": {
        "type": "boolean"
      },
      "maxTagCount": {
        "type": "json",
        "optional": true
      },
      "maxTagTextLength": {
        "type": "number",
        "optional": true
      },
      "variant": {
        "type": "string",
        "enum": ["outlined", "borderless", "filled", "underlined"]
      },
      "variantSource": {
        "type": "VariantSource"
      },
      "status": {
        "type": "string",
        "enum": ["", "error", "warning", "success", "validating"]
      },
      "hasFeedback": {
        "type": "boolean"
      },
      "callerClass": {
        "type": "string"
      },
      "rootClass": {
        "type": "string"
      },
      "compactClass": {
        "type": "string"
      },
      "filterExpr": {
        "type": "Expression",
        "optional": true
      },
      "filterSort": {
        "type": "Expression",
        "optional": true
      },
      "fieldNames": {
        "type": "SelectFieldNames"
      },
      "optionMetadata": {
        "type": "[]SelectOptionMetadata"
      },
      "valueCodec": {
        "type": "Codec"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "onFocus": {
        "type": "Binding",
        "optional": true
      },
      "onBlur": {
        "type": "Binding",
        "optional": true
      },
      "onInputKeyDown": {
        "type": "Binding",
        "optional": true
      },
      "onPopupScroll": {
        "type": "Binding",
        "optional": true
      },
      "onActive": {
        "type": "Binding",
        "optional": true
      },
      "renderer": {
        "type": "SelectRendererConfig",
        "optional": true
      },
      "changeCodec": {
        "type": "Codec"
      },
      "backfill": {
        "type": "boolean",
        "optional": true
      },
      "customInput": {
        "type": "SelectCustomInput",
        "optional": true
      },
      "baseSelect": {
        "type": "ComputedValue",
        "optional": true
      },
      "baseSelectTag": {
        "type": "boolean",
        "optional": true
      },
      "baseSelectComponent": {
        "type": "string",
        "enum": ["cascader", "treeSelect"],
        "optional": true
      },
      "baseSelectParts": {
        "type": "[]string",
        "optional": true
      }
    },
    "SelectSlot": {
      "kind": {
        "type": "string",
        "enum": ["undefined", "null", "bool", "text", "number", "element"]
      },
      "text": {
        "type": "string",
        "optional": true
      },
      "number": {
        "type": "number",
        "optional": true
      },
      "boolean": {
        "type": "boolean",
        "optional": true
      },
      "content": {
        "type": "string",
        "optional": true
      }
    },
    "AutoCompleteDefaults": {
      "allowClear": {
        "type": "SelectClearSpec",
        "optional": true
      }
    },
    "SelectSuffixRule": {
      "when": {
        "type": "Expression"
      },
      "content": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "SelectDefaults": {
      "suffixRender": {
        "type": "[]SelectSuffixRule",
        "optional": true
      },
      "autoComplete": {
        "type": "string",
        "optional": true
      },
      "semantic": {
        "type": "SemanticDefaults"
      },
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      },
      "showSearch": {
        "type": "SelectSearchSpec",
        "optional": true
      },
      "allowClear": {
        "type": "SelectClearSpec",
        "optional": true
      },
      "clearIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "loadingIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "menuItemSelectedIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "removeIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "suffixIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "searchIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "SelectClearSpec": {
      "tabIndex": {
        "type": "integer",
        "optional": true
      },
      "disabled": {
        "type": "boolean",
        "optional": true
      },
      "enabled": {
        "type": "boolean"
      },
      "object": {
        "type": "boolean"
      },
      "icon": {
        "type": "ContentNode",
        "optional": true
      },
      "label": {
        "type": "json",
        "optional": true
      }
    },
    "SelectFocusOptions": {
      "preventScroll": {
        "type": "boolean"
      },
      "focusVisible": {
        "type": "boolean",
        "optional": true
      }
    },
    "SelectControl": {
      "action": {
        "type": "string",
        "enum": ["focus", "blur", "scroll", "remove", "refresh"]
      },
      "focus": {
        "type": "SelectFocusOptions",
        "optional": true
      },
      "scroll": {
        "type": "json",
        "optional": true
      },
      "value": {
        "type": "ComputedValue",
        "optional": true
      }
    },
    "SelectSearchSpec": {
      "object": {
        "type": "boolean"
      },
      "enabled": {
        "type": "boolean"
      },
      "searchValue": {
        "type": "string",
        "optional": true
      },
      "filterOption": {
        "type": "boolean",
        "optional": true
      },
      "filterExpr": {
        "type": "Expression",
        "optional": true
      },
      "filterSort": {
        "type": "Expression",
        "optional": true
      },
      "optionFilterProp": {
        "type": "SelectSearchProperties",
        "optional": true
      },
      "autoClearSearchValue": {
        "type": "boolean",
        "optional": true
      },
      "onSearch": {
        "type": "Binding",
        "optional": true
      },
      "searchIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "SelectSearchProperties": {
      "names": {
        "type": "[]string"
      }
    },
    "SelectFieldNames": {
      "value": {
        "type": "string"
      },
      "label": {
        "type": "string"
      },
      "options": {
        "type": "string"
      },
      "groupLabel": {
        "type": "string"
      }
    },
    "SelectOptionMetadata": {
      "path": {
        "type": "[]integer"
      },
      "labels": {
        "type": "json",
        "optional": true
      },
      "styleKey": {
        "type": "string",
        "optional": true
      }
    },
    "SelectRendererConfig": {
      "version": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      },
      "banks": {
        "type": "map:string"
      },
      "option": {
        "type": "boolean"
      },
      "label": {
        "type": "boolean"
      },
      "tag": {
        "type": "boolean"
      },
      "popup": {
        "type": "boolean"
      },
      "rest": {
        "type": "boolean"
      }
    },
    "DescriptionsCell": {
      "index": {
        "type": "number"
      },
      "span": {
        "type": "number"
      }
    },
    "DescriptionsRow": {
      "items": {
        "type": "[]DescriptionsCell"
      }
    },
    "DescriptionsProfile": {
      "key": {
        "type": "string"
      },
      "column": {
        "type": "number"
      },
      "rows": {
        "type": "[]DescriptionsRow"
      },
      "exceed": {
        "type": "boolean"
      }
    },
    "DescriptionsConfig": {
      "profiles": {
        "type": "[]DescriptionsProfile"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "queries": {
        "type": "map:string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      }
    },
    "SegmentedOption": {
      "value": {
        "type": "ComputedValue"
      },
      "disabled": {
        "type": "boolean"
      }
    },
    "SegmentedConfig": {
      "value": {
        "type": "ComputedValue"
      },
      "defaultValue": {
        "type": "ComputedValue"
      },
      "controlled": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "valueCodec": {
        "type": "Codec"
      },
      "changeCodec": {
        "type": "Codec"
      },
      "options": {
        "type": "[]SegmentedOption"
      },
      "name": {
        "type": "string",
        "optional": true
      },
      "disabled": {
        "type": "boolean"
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "vertical": {
        "type": "boolean"
      },
      "motionName": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      }
    },
    "StepPlanSource": {
      "status": {
        "type": "string"
      }
    },
    "StepPlanInput": {
      "items": {
        "type": "[]StepPlanSource"
      },
      "current": {
        "type": "number"
      },
      "initial": {
        "type": "number"
      },
      "type": {
        "type": "string"
      },
      "orientation": {
        "type": "string"
      },
      "direction": {
        "type": "string"
      },
      "titlePlacement": {
        "type": "string"
      },
      "labelPlacement": {
        "type": "string"
      },
      "status": {
        "type": "string"
      },
      "progressDot": {
        "type": "boolean"
      },
      "responsive": {
        "type": "boolean"
      },
      "xs": {
        "type": "boolean"
      },
      "percent": {
        "type": "number",
        "optional": true
      },
      "maxCount": {
        "type": "number",
        "optional": true
      }
    },
    "StepsPlanItem": {
      "sourceIndex": {
        "type": "number"
      },
      "previousIndex": {
        "type": "number"
      },
      "nextIndex": {
        "type": "number"
      },
      "index": {
        "type": "number"
      },
      "active": {
        "type": "boolean"
      },
      "status": {
        "type": "string"
      },
      "nextStatus": {
        "type": "string"
      }
    },
    "StepsPlan": {
      "type": {
        "type": "string"
      },
      "orientation": {
        "type": "string"
      },
      "titlePlacement": {
        "type": "string"
      },
      "canApplyMaxCount": {
        "type": "boolean"
      },
      "mappedDisplayCurrent": {
        "type": "number"
      },
      "display": {
        "type": "[]StepsPlanItem"
      },
      "percent": {
        "type": "number",
        "optional": true
      }
    },
    "StepsItem": {
      "key": {
        "type": "ComputedValue"
      },
      "disabled": {
        "type": "boolean"
      },
      "iconRenderable": {
        "type": "boolean"
      },
      "contentTruthy": {
        "type": "boolean"
      },
      "customIcon": {
        "type": "boolean"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      }
    },
    "StepsConfig": {
      "itemCountBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "input": {
        "type": "StepPlanInput"
      },
      "valueCodec": {
        "type": "Codec"
      },
      "variant": {
        "type": "string"
      },
      "size": {
        "type": "string"
      },
      "offset": {
        "type": "number"
      },
      "ellipsis": {
        "type": "boolean"
      },
      "items": {
        "type": "[]StepsItem"
      },
      "rootTag": {
        "type": "string"
      },
      "itemTag": {
        "type": "string"
      },
      "component": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "railFollowPrevStatus": {
        "type": "boolean"
      },
      "queries": {
        "type": "map:string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "componentPrefix": {
        "type": "string",
        "optional": true
      }
    },
    "StatisticConfig": {
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "timer": {
        "type": "StatisticTimerConfig",
        "optional": true
      }
    },
    "StatisticTimerConfig": {
      "value": {
        "type": "ComputedValue"
      },
      "type": {
        "type": "string",
        "enum": ["countdown", "countup"]
      },
      "format": {
        "type": "string"
      },
      "changeCodec": {
        "type": "Codec"
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onFinish": {
        "type": "Binding",
        "optional": true
      }
    },
    "WatermarkColorStop": {
      "offset": {
        "type": "number"
      },
      "color": {
        "type": "string"
      }
    },
    "WatermarkPaint": {
      "kind": {
        "type": "string",
        "enum": ["string", "linear", "radial", "conic", "pattern"]
      },
      "value": {
        "type": "string",
        "optional": true
      },
      "geometry": {
        "type": "[]number",
        "optional": true
      },
      "stops": {
        "type": "[]WatermarkColorStop",
        "optional": true,
        "preserveEmpty": true
      },
      "sourceURL": {
        "type": "string",
        "optional": true
      },
      "sourceElement": {
        "type": "string",
        "optional": true
      },
      "repetition": {
        "type": "string",
        "optional": true
      },
      "transform": {
        "type": "[]number",
        "optional": true
      }
    },
    "WatermarkFont": {
      "color": {
        "type": "WatermarkPaint",
        "optional": true
      },
      "fontSize": {
        "type": "json",
        "optional": true
      },
      "fontWeight": {
        "type": "json",
        "optional": true
      },
      "fontStyle": {
        "type": "string",
        "optional": true
      },
      "fontFamily": {
        "type": "string",
        "optional": true
      },
      "textAlign": {
        "type": "string",
        "optional": true
      }
    },
    "WatermarkText": {
      "text": {
        "type": "string"
      },
      "font": {
        "type": "WatermarkFont"
      }
    },
    "WatermarkBindings": {
      "content": {
        "type": "ValueBinding",
        "optional": true
      },
      "color": {
        "type": "ValueBinding",
        "optional": true
      },
      "fontSize": {
        "type": "ValueBinding",
        "optional": true
      },
      "rotate": {
        "type": "ValueBinding",
        "optional": true
      },
      "zIndex": {
        "type": "ValueBinding",
        "optional": true
      },
      "gapX": {
        "type": "ValueBinding",
        "optional": true
      },
      "gapY": {
        "type": "ValueBinding",
        "optional": true
      },
      "offsetLeft": {
        "type": "ValueBinding",
        "optional": true
      },
      "offsetTop": {
        "type": "ValueBinding",
        "optional": true
      }
    },
    "WatermarkConfig": {
      "bindings": {
        "type": "WatermarkBindings",
        "optional": true
      },
      "content": {
        "type": "[]WatermarkText"
      },
      "font": {
        "type": "WatermarkFont"
      },
      "image": {
        "type": "string"
      },
      "width": {
        "type": "number",
        "optional": true
      },
      "height": {
        "type": "number",
        "optional": true
      },
      "rotate": {
        "type": "number",
        "optional": true
      },
      "zIndex": {
        "type": "number",
        "optional": true
      },
      "gap": {
        "type": "[]number",
        "optional": true
      },
      "offset": {
        "type": "[]number",
        "optional": true
      },
      "inherit": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "onRemove": {
        "type": "Binding",
        "optional": true
      }
    },
    "FloatButtonDefaults": {
      "backTopIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "FloatButtonGroupDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "closeIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "FloatButtonConfig": {
      "prefix": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "callerClass": {
        "type": "string"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "triggerOwner": {
        "type": "string",
        "optional": true
      },
      "backTopOwner": {
        "type": "string",
        "optional": true
      }
    },
    "FloatGroupConfig": {
      "prefix": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "shape": {
        "type": "string",
        "enum": ["circle", "square"]
      },
      "type": {
        "type": "string",
        "enum": ["default", "primary"]
      },
      "placement": {
        "type": "string",
        "enum": ["top", "bottom", "left", "right"]
      },
      "trigger": {
        "type": "string",
        "enum": ["", "click", "hover"]
      },
      "openWhen": {
        "type": "Condition",
        "optional": true
      },
      "disabled": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "open": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onOpenChange": {
        "type": "Binding",
        "optional": true
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "triggerID": {
        "type": "string",
        "optional": true
      }
    },
    "FloatBackTopConfig": {
      "prefix": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "visibilityHeight": {
        "type": "number"
      },
      "duration": {
        "type": "number"
      },
      "target": {
        "type": "ContainerTarget",
        "optional": true
      },
      "showProgress": {
        "type": "boolean"
      },
      "ownProgress": {
        "type": "boolean"
      },
      "buttonID": {
        "type": "string"
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      }
    },
    "FloatGroupContext": {
      "shape": {
        "type": "string",
        "enum": ["circle", "square"]
      },
      "individual": {
        "type": "boolean"
      },
      "classNames": {
        "type": "map:string"
      },
      "styles": {
        "type": "[]SemanticStyle"
      }
    },
    "QRCodePlanInput": {
      "value": {
        "type": "json"
      },
      "size": {
        "type": "number"
      },
      "level": {
        "type": "string",
        "enum": ["L", "M", "Q", "H"]
      },
      "marginSize": {
        "type": "number",
        "optional": true
      },
      "boostLevel": {
        "type": "boolean",
        "optional": true
      },
      "icon": {
        "type": "boolean"
      },
      "iconWidth": {
        "type": "number"
      },
      "iconHeight": {
        "type": "number"
      }
    },
    "QRCodeExcavation": {
      "x": {
        "type": "number"
      },
      "y": {
        "type": "number"
      },
      "w": {
        "type": "number"
      },
      "h": {
        "type": "number"
      }
    },
    "QRCodeImage": {
      "x": {
        "type": "number"
      },
      "y": {
        "type": "number"
      },
      "w": {
        "type": "number"
      },
      "h": {
        "type": "number"
      },
      "opacity": {
        "type": "number"
      },
      "excavation": {
        "type": "QRCodeExcavation",
        "optional": true
      },
      "crossOrigin": {
        "type": "string"
      }
    },
    "QRCodePlan": {
      "cells": {
        "type": "[][]boolean"
      },
      "margin": {
        "type": "number"
      },
      "numCells": {
        "type": "number"
      },
      "path": {
        "type": "string"
      },
      "svgPath": {
        "type": "string"
      },
      "image": {
        "type": "QRCodeImage",
        "optional": true
      }
    },
    "QRCodeConfig": {
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "sizeBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "levelBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "iconRatio": {
        "type": "number",
        "optional": true
      },
      "input": {
        "type": "QRCodePlanInput"
      },
      "renderMode": {
        "type": "string",
        "enum": ["browser", "server"],
        "optional": true
      },
      "type": {
        "type": "string"
      },
      "status": {
        "type": "string"
      },
      "icon": {
        "type": "string"
      },
      "bgColor": {
        "type": "string"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "color": {
        "type": "string",
        "optional": true
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "onRefresh": {
        "type": "Binding",
        "optional": true
      }
    },
    "BorderBeamConfig": {
      "fixedInsets": {
        "type": "[]integer",
        "optional": true
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "prefix": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "callerClass": {
        "type": "string"
      },
      "singleChild": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "inset": {
        "type": "string",
        "optional": true
      }
    },
    "CollapseDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "expandIcon": {
        "type": "ContentRef",
        "optional": true
      }
    },
    "CollapseItem": {
      "key": {
        "type": "string"
      },
      "collapsible": {
        "type": "string"
      },
      "showArrow": {
        "type": "boolean"
      },
      "forceRender": {
        "type": "boolean"
      },
      "destroy": {
        "type": "boolean"
      },
      "legacy": {
        "type": "boolean"
      },
      "hasExtra": {
        "type": "boolean"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "customIcon": {
        "type": "boolean"
      },
      "onItemClick": {
        "type": "Binding",
        "optional": true
      }
    },
    "AnchorClickOptions": {
      "preventDefault": {
        "type": "boolean"
      },
      "stopPropagation": {
        "type": "boolean"
      }
    },
    "AnchorContext": {
      "owner": {
        "type": "string"
      },
      "direction": {
        "type": "string",
        "enum": ["vertical", "horizontal"]
      },
      "semantics": {
        "type": "SemanticState"
      }
    },
    "AnchorConfig": {
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "callerClass": {
        "type": "string"
      },
      "direction": {
        "type": "string",
        "enum": ["vertical", "horizontal"]
      },
      "affix": {
        "type": "boolean"
      },
      "offsetTop": {
        "type": "number",
        "optional": true
      },
      "targetOffset": {
        "type": "number",
        "optional": true
      },
      "bounds": {
        "type": "number",
        "optional": true
      },
      "target": {
        "type": "ContainerTarget",
        "optional": true
      },
      "getCurrentAnchor": {
        "type": "Expression",
        "optional": true
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "clickOptions": {
        "type": "AnchorClickOptions"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      }
    },
    "AnchorLinkConfig": {
      "owner": {
        "type": "string",
        "optional": true
      },
      "prefix": {
        "type": "string"
      },
      "href": {
        "type": "string"
      },
      "title": {
        "type": "ComputedValue"
      },
      "targetOffset": {
        "type": "number",
        "optional": true
      },
      "replace": {
        "type": "boolean"
      },
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      }
    },
    "RateRendererConfig": {
      "version": {
        "type": "string"
      },
      "bank": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      },
      "display": {
        "type": "ComputedValue"
      },
      "focused": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      }
    },
    "RateConfig": {
      "renderer": {
        "type": "RateRendererConfig",
        "optional": true
      },
      "value": {
        "type": "ComputedValue"
      },
      "defaultValue": {
        "type": "ComputedValue"
      },
      "controlled": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "valueCodec": {
        "type": "Codec"
      },
      "count": {
        "type": "number"
      },
      "allowHalf": {
        "type": "boolean"
      },
      "allowClear": {
        "type": "boolean"
      },
      "keyboard": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "autoFocus": {
        "type": "boolean"
      },
      "tabIndex": {
        "type": "number"
      },
      "rtl": {
        "type": "boolean"
      },
      "customRender": {
        "type": "boolean"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onHoverChange": {
        "type": "Binding",
        "optional": true
      },
      "onFocus": {
        "type": "Binding",
        "optional": true
      },
      "onBlur": {
        "type": "Binding",
        "optional": true
      },
      "onKeyDown": {
        "type": "Binding",
        "optional": true
      },
      "onMouseEnter": {
        "type": "Binding",
        "optional": true
      },
      "onMouseLeave": {
        "type": "Binding",
        "optional": true
      }
    },
    "CollapseConfig": {
      "activeKeys": {
        "type": "[]string"
      },
      "controlled": {
        "type": "boolean"
      },
      "defaultActiveKeys": {
        "type": "[]string"
      },
      "accordion": {
        "type": "boolean"
      },
      "items": {
        "type": "[]CollapseItem"
      },
      "rootPrefix": {
        "type": "string"
      },
      "rtl": {
        "type": "boolean"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "valueCodec": {
        "type": "Codec",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      }
    },
    "MenuDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "expandIcon": {
        "type": "ContentRef",
        "optional": true
      }
    },
    "MenuItem": {
      "key": {
        "type": "string"
      },
      "originalKey": {
        "type": "ComputedValue"
      },
      "type": {
        "type": "string",
        "enum": ["item", "submenu", "group", "divider", "null"]
      },
      "parent": {
        "type": "number"
      },
      "children": {
        "type": "[]number"
      },
      "disabled": {
        "type": "boolean"
      },
      "danger": {
        "type": "boolean"
      },
      "dashed": {
        "type": "boolean"
      },
      "hasIcon": {
        "type": "boolean"
      },
      "hasExtra": {
        "type": "boolean"
      },
      "title": {
        "type": "string",
        "optional": true
      },
      "theme": {
        "type": "string",
        "enum": ["", "light", "dark"]
      },
      "popupOffset": {
        "type": "[]number",
        "optional": true,
        "preserveEmpty": true
      },
      "itemData": {
        "type": "ComputedValue"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "onMouseEnter": {
        "type": "Binding",
        "optional": true
      },
      "onMouseLeave": {
        "type": "Binding",
        "optional": true
      },
      "onTitleClick": {
        "type": "Binding",
        "optional": true
      },
      "onTitleMouseEnter": {
        "type": "Binding",
        "optional": true
      },
      "onTitleMouseLeave": {
        "type": "Binding",
        "optional": true
      }
    },
    "MenuConfig": {
      "items": {
        "type": "[]MenuItem"
      },
      "roots": {
        "type": "[]number"
      },
      "selectedKeys": {
        "type": "[]string"
      },
      "openKeys": {
        "type": "[]string"
      },
      "defaultSelectedKeys": {
        "type": "[]string"
      },
      "defaultOpenKeys": {
        "type": "[]string"
      },
      "selectedControlled": {
        "type": "boolean"
      },
      "openControlled": {
        "type": "boolean"
      },
      "selectedBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "openBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "selectedCodec": {
        "type": "Codec",
        "optional": true
      },
      "openCodec": {
        "type": "Codec",
        "optional": true
      },
      "mode": {
        "type": "string",
        "enum": ["vertical", "horizontal", "inline"]
      },
      "theme": {
        "type": "string",
        "enum": ["light", "dark"]
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "inlineCollapsed": {
        "type": "boolean"
      },
      "inlineCollapsedControlled": {
        "type": "boolean"
      },
      "multiple": {
        "type": "boolean"
      },
      "selectable": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      },
      "forceSubMenuRender": {
        "type": "boolean"
      },
      "sider": {
        "type": "SiderOwner",
        "optional": true
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "inlineIndent": {
        "type": "number"
      },
      "openDelay": {
        "type": "number"
      },
      "closeDelay": {
        "type": "number"
      },
      "tabIndex": {
        "type": "number"
      },
      "trigger": {
        "type": "string",
        "enum": ["hover", "click"]
      },
      "popupContainer": {
        "type": "string"
      },
      "builtinPlacements": {
        "type": "map:TooltipAlign",
        "optional": true,
        "preserveEmpty": true
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "onSelect": {
        "type": "Binding",
        "optional": true
      },
      "onDeselect": {
        "type": "Binding",
        "optional": true
      },
      "onOpenChange": {
        "type": "Binding",
        "optional": true
      },
      "onKeyDown": {
        "type": "Binding",
        "optional": true
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "activeKey": {
        "type": "string",
        "optional": true
      },
      "parentOwner": {
        "type": "string",
        "optional": true
      },
      "suppressStructuralStyle": {
        "type": "boolean"
      },
      "primitive": {
        "type": "boolean",
        "optional": true
      }
    },
    "BackTopConfig": {
      "visibilityHeight": {
        "type": "number"
      },
      "duration": {
        "type": "number"
      },
      "target": {
        "type": "ContainerTarget",
        "optional": true
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "childRef": {
        "type": "boolean"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "warnings": {
        "type": "[]DevWarning"
      }
    },
    "DropdownConfig": {
      "triggerId": {
        "type": "string"
      },
      "popupId": {
        "type": "string"
      },
      "placement": {
        "type": "string"
      },
      "motionName": {
        "type": "string"
      },
      "openClass": {
        "type": "string"
      },
      "container": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "rootClass": {
        "type": "string"
      },
      "open": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      },
      "autoFocus": {
        "type": "boolean"
      },
      "arrow": {
        "type": "boolean"
      },
      "pointAtCenter": {
        "type": "boolean"
      },
      "destroy": {
        "type": "boolean"
      },
      "forceRender": {
        "type": "boolean"
      },
      "adjust": {
        "type": "boolean"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "keepMenuOpen": {
        "type": "boolean"
      },
      "enterDelay": {
        "type": "number"
      },
      "leaveDelay": {
        "type": "number"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "openCodec": {
        "type": "Codec",
        "optional": true
      },
      "overflow": {
        "type": "TooltipAlign",
        "optional": true
      },
      "onOpenChange": {
        "type": "Binding",
        "optional": true
      },
      "triggers": {
        "type": "[]string"
      },
      "align": {
        "type": "TooltipAlign"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      }
    },
    "BreadcrumbDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "separator": {
        "type": "ContentNode",
        "optional": true
      },
      "dropdownIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "BreadcrumbTarget": {
      "id": {
        "type": "string"
      },
      "events": {
        "type": "[]DOMListener"
      }
    },
    "BreadcrumbConfig": {
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "targets": {
        "type": "[]BreadcrumbTarget"
      },
      "warnings": {
        "type": "[]DevWarning"
      }
    },
    "PopconfirmDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "arrow": {
        "type": "boolean",
        "optional": true
      },
      "pointAtCenter": {
        "type": "boolean",
        "optional": true
      },
      "trigger": {
        "type": "[]string",
        "optional": true,
        "preserveEmpty": true
      },
      "enterDelay": {
        "type": "number",
        "optional": true
      },
      "leaveDelay": {
        "type": "number",
        "optional": true
      }
    },
    "PopconfirmConfig": {
      "disabled": {
        "type": "boolean"
      },
      "loadingOverride": {
        "type": "boolean"
      },
      "prefix": {
        "type": "string"
      },
      "onConfirm": {
        "type": "Binding",
        "optional": true
      },
      "onCancel": {
        "type": "Binding",
        "optional": true
      },
      "onPopupClick": {
        "type": "Binding",
        "optional": true
      }
    },
    "SplitterPanel": {
      "resizableBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "size": {
        "type": "ComputedValue"
      },
      "defaultSize": {
        "type": "ComputedValue"
      },
      "min": {
        "type": "ComputedValue"
      },
      "max": {
        "type": "ComputedValue"
      },
      "resizable": {
        "type": "boolean"
      },
      "collapseStart": {
        "type": "boolean"
      },
      "collapseEnd": {
        "type": "boolean"
      },
      "destroyOnHidden": {
        "type": "boolean"
      },
      "showCollapseIcon": {
        "type": "string",
        "enum": ["auto", "true", "false"]
      }
    },
    "SplitterConfig": {
      "resetBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "panels": {
        "type": "[]SplitterPanel"
      },
      "orientation": {
        "type": "string",
        "enum": ["horizontal", "vertical"]
      },
      "rtl": {
        "type": "boolean"
      },
      "lazy": {
        "type": "boolean"
      },
      "collapseMotion": {
        "type": "boolean"
      },
      "destroyOnHidden": {
        "type": "boolean"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "customDraggerIcon": {
        "type": "boolean"
      },
      "customStartIcon": {
        "type": "boolean"
      },
      "customEndIcon": {
        "type": "boolean"
      },
      "rootPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "valueCodec": {
        "type": "Codec",
        "optional": true
      },
      "onResizeStart": {
        "type": "Binding",
        "optional": true
      },
      "onResize": {
        "type": "Binding",
        "optional": true
      },
      "onResizeEnd": {
        "type": "Binding",
        "optional": true
      },
      "onCollapse": {
        "type": "Binding",
        "optional": true
      },
      "onDraggerDoubleClick": {
        "type": "Binding",
        "optional": true
      }
    },
    "DrawerMaskDefaults": {
      "boolean": {
        "type": "boolean",
        "optional": true
      },
      "enabled": {
        "type": "boolean",
        "optional": true
      },
      "blur": {
        "type": "boolean",
        "optional": true
      },
      "closable": {
        "type": "boolean",
        "optional": true
      }
    },
    "DrawerClosableDefaults": {
      "boolean": {
        "type": "boolean",
        "optional": true
      },
      "disabled": {
        "type": "boolean",
        "optional": true
      },
      "placement": {
        "type": "string"
      },
      "closeIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "attrs": {
        "type": "map:json"
      }
    },
    "DrawerFocusableDefaults": {
      "trap": {
        "type": "boolean",
        "optional": true
      },
      "focusTriggerAfterClose": {
        "type": "boolean",
        "optional": true
      }
    },
    "DrawerDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "mask": {
        "type": "DrawerMaskDefaults",
        "optional": true
      },
      "closable": {
        "type": "DrawerClosableDefaults",
        "optional": true
      },
      "closeIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "focusable": {
        "type": "DrawerFocusableDefaults",
        "optional": true
      }
    },
    "DrawerConfig": {
      "open": {
        "type": "boolean"
      },
      "inline": {
        "type": "boolean"
      },
      "mask": {
        "type": "boolean"
      },
      "maskBlur": {
        "type": "boolean"
      },
      "maskClosable": {
        "type": "boolean"
      },
      "closable": {
        "type": "boolean"
      },
      "closeDisabled": {
        "type": "boolean"
      },
      "autoFocus": {
        "type": "boolean"
      },
      "focusTrap": {
        "type": "boolean"
      },
      "focusTriggerAfterClose": {
        "type": "boolean"
      },
      "keyboard": {
        "type": "boolean"
      },
      "forceRender": {
        "type": "boolean"
      },
      "destroyOnHidden": {
        "type": "boolean"
      },
      "loading": {
        "type": "boolean"
      },
      "resizable": {
        "type": "boolean"
      },
      "pushInherited": {
        "type": "boolean"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "size": {
        "type": "ComputedValue"
      },
      "defaultSize": {
        "type": "ComputedValue"
      },
      "width": {
        "type": "ComputedValue"
      },
      "height": {
        "type": "ComputedValue"
      },
      "pushDistance": {
        "type": "ComputedValue"
      },
      "maxSize": {
        "type": "number",
        "optional": true
      },
      "zIndex": {
        "type": "number",
        "optional": true
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "containerSelector": {
        "type": "string"
      },
      "placement": {
        "type": "string",
        "enum": ["left", "right", "top", "bottom"]
      },
      "closePlacement": {
        "type": "string",
        "enum": ["start", "end"]
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "valueCodec": {
        "type": "Codec",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "onClose": {
        "type": "Binding",
        "optional": true
      },
      "afterOpenChange": {
        "type": "Binding",
        "optional": true
      },
      "onResize": {
        "type": "Binding",
        "optional": true
      },
      "onResizeStart": {
        "type": "Binding",
        "optional": true
      },
      "onResizeEnd": {
        "type": "Binding",
        "optional": true
      }
    },
    "PaginationSizeChanger": {
      "popupContainer": { "type": "string", "optional": true },
      "popupClassName": { "type": "string", "optional": true },
      "placement": { "type": "string", "optional": true },
      "showSearch": { "type": "boolean", "optional": true },
      "virtual": { "type": "boolean", "optional": true },
      "matchWidth": { "type": "boolean", "optional": true }
    },
    "PaginationDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "showSizeChanger": {
        "type": "boolean",
        "optional": true
      },
      "sizeChanger": { "type": "PaginationSizeChanger", "optional": true },
      "totalBoundaryShowSizeChanger": {
        "type": "number",
        "optional": true
      }
    },
    "PaginationRendererConfig": {
      "version": {
        "type": "string"
      },
      "bank": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      }
    },
    "PaginationConfig": {
      "listParent": { "type": "boolean", "optional": true },
      "customSizeChanger": { "type": "boolean", "optional": true },
      "current": {
        "type": "ComputedValue"
      },
      "pageSize": {
        "type": "ComputedValue"
      },
      "controlled": {
        "type": "boolean"
      },
      "pageSizeControlled": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      },
      "responsive": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "simple": {
        "type": "boolean"
      },
      "readOnly": {
        "type": "boolean"
      },
      "quick": {
        "type": "boolean"
      },
      "goButton": {
        "type": "boolean"
      },
      "goBoolean": {
        "type": "boolean"
      },
      "showLessItems": {
        "type": "boolean"
      },
      "hideOnSinglePage": {
        "type": "boolean"
      },
      "showTitle": {
        "type": "boolean"
      },
      "showPrevNextJumpers": {
        "type": "boolean"
      },
      "showSizeChanger": {
        "type": "boolean"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "customRender": {
        "type": "boolean"
      },
      "total": {
        "type": "number"
      },
      "boundary": {
        "type": "number"
      },
      "size": {
        "type": "string",
        "enum": ["", "small", "middle", "large"]
      },
      "variant": {
        "type": "string",
        "enum": ["outlined", "filled", "borderless", "underlined"]
      },
      "align": {
        "type": "string",
        "enum": ["", "start", "center", "end"]
      },
      "selectID": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "variantSource": {
        "type": "VariantSource"
      },
      "pageSizeOptions": {
        "type": "[]number"
      },
      "locale": {
        "type": "map:string"
      },
      "queries": {
        "type": "map:string"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "valueCodec": {
        "type": "Codec",
        "optional": true
      },
      "pageSizeBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "pageSizeCodec": {
        "type": "Codec",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onShowSizeChange": {
        "type": "Binding",
        "optional": true
      },
      "renderer": {
        "type": "PaginationRendererConfig",
        "optional": true
      },
      "hasTotal": {
        "type": "boolean"
      },
      "defaultCurrent": {
        "type": "ComputedValue"
      },
      "defaultPageSize": {
        "type": "ComputedValue"
      }
    },
    "ModalClosableDefaults": {
      "boolean": {
        "type": "boolean",
        "optional": true
      },
      "disabled": {
        "type": "boolean",
        "optional": true
      },
      "closeIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "attrs": {
        "type": "map:json"
      }
    },
    "ModalDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "centered": {
        "type": "boolean",
        "optional": true
      },
      "mask": {
        "type": "DrawerMaskDefaults",
        "optional": true
      },
      "closable": {
        "type": "ModalClosableDefaults",
        "optional": true
      },
      "closeIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "focusable": {
        "type": "DrawerFocusableDefaults",
        "optional": true
      },
      "infoIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "successIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "errorIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "warningIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "ModalMousePosition": {
      "x": {
        "type": "number"
      },
      "y": {
        "type": "number"
      }
    },
    "ModalConfig": {
      "open": {
        "type": "boolean"
      },
      "inline": {
        "type": "boolean"
      },
      "mask": {
        "type": "boolean"
      },
      "maskBlur": {
        "type": "boolean"
      },
      "maskClosable": {
        "type": "boolean"
      },
      "closable": {
        "type": "boolean"
      },
      "closeDisabled": {
        "type": "boolean"
      },
      "focusTrap": {
        "type": "boolean"
      },
      "focusTriggerAfterClose": {
        "type": "boolean"
      },
      "keyboard": {
        "type": "boolean"
      },
      "scrollLock": {
        "type": "boolean"
      },
      "forceRender": {
        "type": "boolean"
      },
      "destroyOnHidden": {
        "type": "boolean"
      },
      "loading": {
        "type": "boolean"
      },
      "confirmLoading": {
        "type": "boolean"
      },
      "centered": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "width": {
        "type": "ComputedValue"
      },
      "height": {
        "type": "ComputedValue"
      },
      "responsiveWidth": {
        "type": "map:ComputedValue"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "containerSelector": {
        "type": "string"
      },
      "transitionName": {
        "type": "string"
      },
      "maskTransitionName": {
        "type": "string"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "valueCodec": {
        "type": "Codec",
        "optional": true
      },
      "zIndex": {
        "type": "number",
        "optional": true
      },
      "mousePosition": {
        "type": "ModalMousePosition",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "onOk": {
        "type": "Binding",
        "optional": true
      },
      "onCancel": {
        "type": "Binding",
        "optional": true
      },
      "afterOpenChange": {
        "type": "Binding",
        "optional": true
      },
      "afterClose": {
        "type": "Binding",
        "optional": true
      },
      "onClosableClose": {
        "type": "Binding",
        "optional": true
      },
      "afterClosableClose": {
        "type": "Binding",
        "optional": true
      },
      "parent": {
        "type": "ModalServiceParent",
        "optional": true
      }
    },
    "SliderMark": {
      "value": {
        "type": "number"
      },
      "style": {
        "type": "SemanticStyle"
      }
    },
    "SliderDotStyle": {
      "value": {
        "type": "number"
      },
      "normal": {
        "type": "SemanticStyle"
      },
      "active": {
        "type": "SemanticStyle"
      }
    },
    "SliderConfig": {
      "handleDisabledWhen": {
        "type": "[]Condition",
        "optional": true
      },
      "ariaDescribedBy": {
        "type": "json",
        "optional": true
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "range": {
        "type": "boolean"
      },
      "editable": {
        "type": "boolean"
      },
      "draggableTrack": {
        "type": "boolean"
      },
      "allowCross": {
        "type": "boolean"
      },
      "included": {
        "type": "boolean"
      },
      "keyboard": {
        "type": "boolean"
      },
      "track": {
        "type": "boolean"
      },
      "reverse": {
        "type": "boolean"
      },
      "vertical": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "dots": {
        "type": "boolean"
      },
      "autoFocus": {
        "type": "boolean"
      },
      "tooltipEnabled": {
        "type": "boolean"
      },
      "tooltipActiveHandle": {
        "type": "boolean"
      },
      "valueCodec": {
        "type": "Codec"
      },
      "changeCodec": {
        "type": "Codec"
      },
      "min": {
        "type": "number"
      },
      "max": {
        "type": "number"
      },
      "minCount": {
        "type": "number"
      },
      "step": {
        "type": "ComputedValue"
      },
      "pushable": {
        "type": "ComputedValue"
      },
      "disabled": {
        "type": "json"
      },
      "tabIndex": {
        "type": "json"
      },
      "ariaLabel": {
        "type": "json"
      },
      "ariaLabelledBy": {
        "type": "json"
      },
      "marks": {
        "type": "[]SliderMark"
      },
      "handleStyles": {
        "type": "[]SemanticStyle"
      },
      "trackStyles": {
        "type": "[]SemanticStyle"
      },
      "railStyle": {
        "type": "SemanticStyle"
      },
      "dotStyles": {
        "type": "[]SliderDotStyle"
      },
      "ariaValueText": {
        "type": "[]Expression"
      },
      "ariaValueTextSingle": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "value": {
        "type": "json",
        "optional": true
      },
      "defaultValue": {
        "type": "json",
        "optional": true
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "count": {
        "type": "number",
        "optional": true
      },
      "maxCount": {
        "type": "number",
        "optional": true
      },
      "startPoint": {
        "type": "number",
        "optional": true
      },
      "ariaRequired": {
        "type": "boolean",
        "optional": true
      },
      "tooltipOpen": {
        "type": "boolean",
        "optional": true
      },
      "tooltipFormatter": {
        "type": "Expression",
        "optional": true
      },
      "onBeforeChange": {
        "type": "Binding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onAfterChange": {
        "type": "Binding",
        "optional": true
      },
      "onChangeComplete": {
        "type": "Binding",
        "optional": true
      },
      "onFocus": {
        "type": "Binding",
        "optional": true
      },
      "onBlur": {
        "type": "Binding",
        "optional": true
      }
    },
    "TreeFieldNames": {
      "title": {
        "type": "string"
      },
      "key": {
        "type": "string"
      },
      "children": {
        "type": "string"
      }
    },
    "TreeNode": {
      "data": {
        "type": "ComputedValue"
      },
      "children": {
        "type": "[]number"
      },
      "childrenKind": {
        "type": "string",
        "enum": ["undefined", "null", "array"]
      },
      "style": {
        "type": "SemanticStyle"
      },
      "customTitle": {
        "type": "boolean"
      },
      "customIcon": {
        "type": "boolean"
      },
      "customSwitcher": {
        "type": "boolean"
      }
    },
    "TreeKeySource": {
      "kind": {
        "type": "string",
        "enum": ["expanded", "selected", "checked", "loaded"]
      },
      "codec": {
        "type": "Codec"
      },
      "controlled": {
        "type": "boolean"
      },
      "value": {
        "type": "json",
        "optional": true
      },
      "defaultValue": {
        "type": "json",
        "optional": true
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      }
    },
    "TreeConfig": {
      "showIconWhen": {
        "type": "Condition",
        "optional": true
      },
      "showLineWhen": {
        "type": "Condition",
        "optional": true
      },
      "leafIconBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "highlightBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "directory": {
        "type": "boolean"
      },
      "nodes": {
        "type": "[]TreeNode"
      },
      "roots": {
        "type": "[]number"
      },
      "fieldNames": {
        "type": "TreeFieldNames"
      },
      "keyCodec": {
        "type": "Codec"
      },
      "sources": {
        "type": "[]TreeKeySource"
      },
      "disabled": {
        "type": "boolean"
      },
      "checkable": {
        "type": "boolean"
      },
      "checkStrictly": {
        "type": "boolean"
      },
      "multiple": {
        "type": "boolean"
      },
      "selectable": {
        "type": "boolean"
      },
      "defaultExpandAll": {
        "type": "boolean"
      },
      "defaultExpandParent": {
        "type": "boolean"
      },
      "autoExpandParent": {
        "type": "boolean"
      },
      "showIcon": {
        "type": "boolean"
      },
      "blockNode": {
        "type": "boolean"
      },
      "showLine": {
        "type": "boolean"
      },
      "leafIcon": {
        "type": "string",
        "enum": ["none", "line", "file", "custom"]
      },
      "iconKind": {
        "type": "string",
        "enum": ["none", "custom", "directory"]
      },
      "switcherKind": {
        "type": "string",
        "enum": ["default", "false", "null", "custom"]
      },
      "customLoadingIcon": {
        "type": "boolean"
      },
      "draggable": {
        "type": "boolean"
      },
      "draggerIcon": {
        "type": "boolean"
      },
      "expandAction": {
        "type": "string",
        "enum": ["none", "click", "doubleClick"]
      },
      "virtual": {
        "type": "boolean"
      },
      "focusable": {
        "type": "boolean"
      },
      "tabIndex": {
        "type": "number"
      },
      "motion": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "listStyle": {
        "type": "SemanticStyle"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "activeKey": {
        "type": "json",
        "optional": true
      },
      "height": {
        "type": "number",
        "optional": true
      },
      "itemHeight": {
        "type": "number",
        "optional": true
      },
      "scrollWidth": {
        "type": "number",
        "optional": true
      },
      "itemScrollOffset": {
        "type": "number",
        "optional": true
      },
      "nodeDraggable": {
        "type": "Expression",
        "optional": true
      },
      "allowDrop": {
        "type": "Expression",
        "optional": true
      },
      "filterTreeNode": {
        "type": "Expression",
        "optional": true
      },
      "loadData": {
        "type": "Binding",
        "optional": true
      },
      "onExpand": {
        "type": "Binding",
        "optional": true
      },
      "onSelect": {
        "type": "Binding",
        "optional": true
      },
      "onCheck": {
        "type": "Binding",
        "optional": true
      },
      "onLoad": {
        "type": "Binding",
        "optional": true
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "onDoubleClick": {
        "type": "Binding",
        "optional": true
      },
      "onMouseEnter": {
        "type": "Binding",
        "optional": true
      },
      "onMouseLeave": {
        "type": "Binding",
        "optional": true
      },
      "onRightClick": {
        "type": "Binding",
        "optional": true
      },
      "onDragStart": {
        "type": "Binding",
        "optional": true
      },
      "onDragEnter": {
        "type": "Binding",
        "optional": true
      },
      "onDragOver": {
        "type": "Binding",
        "optional": true
      },
      "onDragLeave": {
        "type": "Binding",
        "optional": true
      },
      "onDragEnd": {
        "type": "Binding",
        "optional": true
      },
      "onDrop": {
        "type": "Binding",
        "optional": true
      },
      "onFocus": {
        "type": "Binding",
        "optional": true
      },
      "onBlur": {
        "type": "Binding",
        "optional": true
      },
      "onKeyDown": {
        "type": "Binding",
        "optional": true
      },
      "onMouseDown": {
        "type": "Binding",
        "optional": true
      },
      "onContextMenu": {
        "type": "Binding",
        "optional": true
      },
      "onScroll": {
        "type": "Binding",
        "optional": true
      },
      "onActiveChange": {
        "type": "Binding",
        "optional": true
      },
      "parent": {
        "type": "TreeParentConfig",
        "optional": true
      }
    },
    "TreeScrollOptions": {
      "key": {
        "type": "json",
        "optional": true
      },
      "index": {
        "type": "number",
        "optional": true
      },
      "top": {
        "type": "number",
        "optional": true
      },
      "left": {
        "type": "number",
        "optional": true
      },
      "align": {
        "type": "string",
        "optional": true,
        "enum": ["top", "bottom", "auto"]
      },
      "offset": {
        "type": "number",
        "optional": true
      },
      "autoExpand": {
        "type": "boolean",
        "optional": true
      }
    },
    "ListDefaults": {
      "class": {
        "type": "string"
      },
      "style": {
        "type": "SemanticStyle"
      },
      "item": {
        "type": "SemanticDefaults",
        "optional": true
      }
    },
    "ListPaginationInput": {
      "total": {
        "type": "number",
        "optional": true
      },
      "current": {
        "type": "number",
        "optional": true
      },
      "pageSize": {
        "type": "number",
        "optional": true
      },
      "position": {
        "type": "string",
        "enum": ["top", "bottom", "both"],
        "optional": true
      }
    },
    "ListRendererConfig": {
      "version": {
        "type": "string"
      },
      "bank": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      }
    },
    "ListConfig": {
      "textItems": {
        "type": "[]string",
        "optional": true
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "length": {
        "type": "number"
      },
      "grid": {
        "type": "boolean"
      },
      "columns": {
        "type": "map:number"
      },
      "queries": {
        "type": "map:string"
      },
      "style": {
        "type": "SemanticStyle"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "pagination": {
        "type": "boolean"
      },
      "position": {
        "type": "string",
        "enum": ["top", "bottom", "both"]
      },
      "defaultCurrent": {
        "type": "number"
      },
      "defaultPageSize": {
        "type": "number"
      },
      "paginationProps": {
        "type": "ListPaginationInput"
      },
      "paginators": {
        "type": "[]string"
      },
      "rendererResponse": {
        "type": "boolean"
      },
      "loadingPlaceholder": {
        "type": "boolean"
      },
      "current": {
        "type": "number",
        "optional": true
      },
      "pageSize": {
        "type": "number",
        "optional": true
      },
      "currentBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "pageSizeBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "renderer": {
        "type": "ListRendererConfig",
        "optional": true
      }
    },
    "MasonryItem": {
      "key": {
        "type": "ComputedValue"
      },
      "data": {
        "type": "ComputedValue"
      },
      "render": {
        "type": "boolean"
      }
    },
    "MasonryRendererConfig": {
      "version": {
        "type": "string"
      },
      "bank": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      }
    },
    "MasonryConfig": {
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "items": {
        "type": "[]MasonryItem"
      },
      "itemsDeclared": {
        "type": "boolean"
      },
      "columns": {
        "type": "ComputedValue"
      },
      "gutter": {
        "type": "ComputedValue"
      },
      "fresh": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "queries": {
        "type": "map:string"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "rendererColumns": {
        "type": "[]number"
      },
      "rendererResponse": {
        "type": "boolean"
      },
      "onLayoutChange": {
        "type": "Binding",
        "optional": true
      },
      "renderer": {
        "type": "MasonryRendererConfig",
        "optional": true
      }
    },
    "TypographyNode": {
      "index": {
        "type": "number"
      },
      "value": {
        "type": "ComputedValue"
      },
      "element": {
        "type": "boolean"
      }
    },
    "TypographyEdit": {
      "text": {
        "type": "string"
      },
      "rawText": {
        "type": "ComputedValue"
      },
      "editing": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "triggers": {
        "type": "[]string"
      },
      "inputId": {
        "type": "string"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onStart": {
        "type": "Binding",
        "optional": true
      },
      "onCancel": {
        "type": "Binding",
        "optional": true
      },
      "onEnd": {
        "type": "Binding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      }
    },
    "TypographyCopy": {
      "text": {
        "type": "ComputedValue"
      },
      "format": {
        "type": "string",
        "enum": ["text/plain", "text/html"]
      },
      "titles": {
        "type": "[]ComputedValue"
      },
      "iconOnly": {
        "type": "boolean"
      },
      "expression": {
        "type": "Expression",
        "optional": true
      },
      "source": {
        "type": "TypographyCopyTextSource",
        "optional": true
      },
      "onCopy": {
        "type": "Binding",
        "optional": true
      }
    },
    "TypographyCopyTextSource": {
      "url": {
        "type": "string"
      },
      "headers": {
        "type": "map:string"
      },
      "withCredentials": {
        "type": "boolean"
      }
    },
    "TypographyEllipsis": {
      "rowsBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "rows": {
        "type": "number"
      },
      "expandable": {
        "type": "string",
        "enum": ["false", "true", "collapsible"]
      },
      "expanded": {
        "type": "boolean"
      },
      "controlled": {
        "type": "boolean"
      },
      "tooltip": {
        "type": "boolean"
      },
      "tooltipTitle": {
        "type": "ComputedValue"
      },
      "suffix": {
        "type": "string",
        "optional": true
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onExpand": {
        "type": "Binding",
        "optional": true
      },
      "onEllipsis": {
        "type": "Binding",
        "optional": true
      },
      "symbols": {
        "type": "[]ComputedValue"
      }
    },
    "TypographyConfig": {
      "rootId": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "kind": {
        "type": "string",
        "enum": ["article", "title", "text", "paragraph", "link"]
      },
      "tag": {
        "type": "string"
      },
      "direction": {
        "type": "string",
        "enum": ["ltr", "rtl"]
      },
      "type": {
        "type": "string"
      },
      "disabled": {
        "type": "boolean"
      },
      "decorations": {
        "type": "[]string"
      },
      "children": {
        "type": "ComputedValue"
      },
      "nodes": {
        "type": "[]TypographyNode"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "placement": {
        "type": "string",
        "enum": ["start", "end"]
      },
      "edit": {
        "type": "TypographyEdit",
        "optional": true
      },
      "copy": {
        "type": "TypographyCopy",
        "optional": true
      },
      "ellipsis": {
        "type": "TypographyEllipsis",
        "optional": true
      },
      "title": {
        "type": "string",
        "optional": true
      }
    },
    "ImageAttribute": {
      "name": {
        "type": "string"
      },
      "value": {
        "type": "json"
      }
    },
    "ImageItem": {
      "src": {
        "type": "string"
      },
      "attrs": {
        "type": "[]ImageAttribute"
      }
    },
    "ImageRenderer": {
      "version": { "type": "string" },
      "bank": { "type": "string" },
      "binding": { "type": "Binding" }
    },
    "ImageConfig": {
      "scaleStepBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "renderer": { "type": "ImageRenderer", "optional": true },
      "kind": {
        "type": "string",
        "enum": ["image", "group", "progress"]
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "previewPrefix": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "src": {
        "type": "string"
      },
      "alt": {
        "type": "string",
        "optional": true
      },
      "fallback": {
        "type": "string",
        "optional": true
      },
      "previewSrc": {
        "type": "string",
        "optional": true
      },
      "previewAlt": {
        "type": "string",
        "optional": true
      },
      "groupId": {
        "type": "string",
        "optional": true
      },
      "containerSelector": {
        "type": "string",
        "optional": true
      },
      "width": {
        "type": "ComputedValue"
      },
      "height": {
        "type": "ComputedValue"
      },
      "imageAttrs": {
        "type": "[]ImageAttribute"
      },
      "items": {
        "type": "[]ImageItem"
      },
      "itemsDeclared": {
        "type": "boolean"
      },
      "preview": {
        "type": "boolean"
      },
      "open": {
        "type": "boolean"
      },
      "openControlled": {
        "type": "boolean"
      },
      "currentControlled": {
        "type": "boolean"
      },
      "inline": {
        "type": "boolean"
      },
      "cover": {
        "type": "boolean"
      },
      "placeholder": {
        "type": "boolean"
      },
      "customPlaceholder": {
        "type": "boolean"
      },
      "closeIcon": {
        "type": "boolean"
      },
      "customImage": {
        "type": "boolean"
      },
      "customActions": {
        "type": "boolean"
      },
      "customCount": {
        "type": "boolean"
      },
      "current": {
        "type": "number"
      },
      "scaleStep": {
        "type": "number"
      },
      "minScale": {
        "type": "number"
      },
      "maxScale": {
        "type": "number"
      },
      "wheel": {
        "type": "boolean"
      },
      "movable": {
        "type": "boolean"
      },
      "focusTrap": {
        "type": "boolean"
      },
      "mask": {
        "type": "boolean"
      },
      "maskBlur": {
        "type": "boolean"
      },
      "maskClosable": {
        "type": "boolean"
      },
      "coverPlacement": {
        "type": "string"
      },
      "motionName": {
        "type": "string"
      },
      "previewRootClass": {
        "type": "string"
      },
      "zIndex": {
        "type": "number",
        "optional": true
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "currentBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "valueCodec": {
        "type": "Codec",
        "optional": true
      },
      "currentCodec": {
        "type": "Codec",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "previewSemantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "warnings": {
        "type": "[]DevWarning"
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "onKeyDown": {
        "type": "Binding",
        "optional": true
      },
      "onError": {
        "type": "Binding",
        "optional": true
      },
      "onLoad": {
        "type": "Binding",
        "optional": true
      },
      "onOpenChange": {
        "type": "Binding",
        "optional": true
      },
      "onVisibleChange": {
        "type": "Binding",
        "optional": true
      },
      "afterOpenChange": {
        "type": "Binding",
        "optional": true
      },
      "onTransform": {
        "type": "Binding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "progressPercent": {
        "type": "number",
        "optional": true
      }
    },
    "ImagePreviewDefaults": {
      "closeIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "mask": {
        "type": "DrawerMaskDefaults",
        "optional": true
      },
      "classNames": {
        "type": "map:string"
      },
      "styles": {
        "type": "[]SemanticStyle"
      }
    },
    "ImageDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "fallback": {
        "type": "string",
        "optional": true
      },
      "preview": {
        "type": "ImagePreviewDefaults",
        "optional": true
      }
    },
    "NotificationArgs": {
      "key": {
        "type": "ComputedValue",
        "optional": true
      },
      "type": {
        "type": "string",
        "optional": true,
        "enum": ["success", "info", "warning", "error"]
      },
      "duration": {
        "type": "ComputedValue",
        "optional": true
      },
      "placement": {
        "type": "string",
        "optional": true,
        "enum": ["top", "topLeft", "topRight", "bottom", "bottomLeft", "bottomRight"]
      },
      "showProgress": {
        "type": "boolean",
        "optional": true
      },
      "pauseOnHover": {
        "type": "boolean",
        "optional": true
      },
      "title": {
        "type": "ContentNode",
        "optional": true
      },
      "description": {
        "type": "ContentNode",
        "optional": true
      },
      "actions": {
        "type": "ContentNode",
        "optional": true
      },
      "icon": {
        "type": "ContentNode",
        "optional": true
      },
      "closeIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "className": {
        "type": "string"
      },
      "attrs": {
        "type": "map:string"
      },
      "role": {
        "type": "string",
        "enum": ["alert", "status"]
      },
      "closable": {
        "type": "boolean",
        "optional": true
      },
      "closeAttrs": {
        "type": "map:string",
        "optional": true
      },
      "semantics": {
        "type": "SemanticState"
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "onClose": {
        "type": "Binding",
        "optional": true
      },
      "onClosableClose": {
        "type": "Binding",
        "optional": true
      }
    },
    "NotificationConfig": {
      "stackBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "thresholdBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "closeLabel": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "placement": {
        "type": "string",
        "enum": ["top", "topLeft", "topRight", "bottom", "bottomLeft", "bottomRight"]
      },
      "top": {
        "type": "number",
        "optional": true
      },
      "bottom": {
        "type": "number",
        "optional": true
      },
      "maxCount": {
        "type": "number",
        "optional": true
      },
      "duration": {
        "type": "ComputedValue"
      },
      "showProgress": {
        "type": "boolean"
      },
      "pauseOnHover": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "container": {
        "type": "string",
        "optional": true
      },
      "stack": {
        "type": "boolean"
      },
      "threshold": {
        "type": "number"
      },
      "defaults": {
        "type": "NotificationArgs"
      },
      "sources": {
        "type": "[]NotificationArgs"
      },
      "semantics": {
        "type": "SemanticState"
      },
      "renderer": {
        "type": "NotificationRendererConfig",
        "optional": true
      },
      "containerFallback": {
        "type": "string",
        "optional": true
      }
    },
    "NotificationRendererConfig": {
      "version": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      }
    },
    "NotificationOpen": {
      "args": {
        "type": "NotificationArgs",
        "optional": true
      },
      "source": {
        "type": "string",
        "optional": true
      },
      "prepared": {
        "type": "PreparedContent",
        "optional": true
      }
    },
    "NotificationDestroy": {
      "key": {
        "type": "ComputedValue",
        "optional": true
      }
    },
    "NotificationRender": {
      "key": {
        "type": "ComputedValue"
      },
      "data": {
        "type": "ComputedValue"
      },
      "version": {
        "type": "string"
      }
    },
    "PreparedContent": {
      "owner": {
        "type": "string"
      },
      "source": {
        "type": "string"
      },
      "html": {
        "type": "string"
      },
      "models": {
        "type": "[]Model"
      },
      "themes": {
        "type": "[]ThemeScope"
      }
    },
    "NotificationConfigure": {
      "top": {
        "type": "number",
        "optional": true
      },
      "bottom": {
        "type": "number",
        "optional": true
      },
      "maxCount": {
        "type": "number",
        "optional": true
      },
      "duration": {
        "type": "ComputedValue",
        "optional": true
      },
      "placement": {
        "type": "string",
        "enum": ["top", "topLeft", "topRight", "bottom", "bottomLeft", "bottomRight"],
        "optional": true
      },
      "showProgress": {
        "type": "boolean",
        "optional": true
      },
      "pauseOnHover": {
        "type": "boolean",
        "optional": true
      },
      "rtl": {
        "type": "boolean",
        "optional": true
      },
      "container": {
        "type": "string",
        "optional": true
      },
      "prefix": {
        "type": "string",
        "optional": true
      },
      "closeIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "closable": {
        "type": "boolean",
        "optional": true
      }
    },
    "NotificationDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "closeIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "TransferItem": {
      "key": {
        "type": "ComputedValue"
      },
      "record": {
        "type": "ComputedValue"
      },
      "renderedText": {
        "type": "string"
      },
      "disabled": {
        "type": "boolean"
      },
      "source": {
        "type": "string"
      }
    },
    "TransferSearchConfig": {
      "enabled": {
        "type": "boolean"
      },
      "defaultValue": {
        "type": "string"
      },
      "placeholder": {
        "type": "string"
      }
    },
    "TransferPaginationConfig": {
      "enabled": {
        "type": "boolean"
      },
      "pageSize": {
        "type": "number",
        "optional": true
      },
      "simple": {
        "type": "boolean"
      },
      "showSizeChanger": {
        "type": "boolean"
      },
      "showLessItems": {
        "type": "boolean"
      }
    },
    "TransferLocale": {
      "searchPlaceholder": {
        "type": "string"
      },
      "itemUnit": {
        "type": "string"
      },
      "itemsUnit": {
        "type": "string"
      },
      "remove": {
        "type": "string"
      },
      "selectAll": {
        "type": "string"
      },
      "deselectAll": {
        "type": "string"
      },
      "selectCurrent": {
        "type": "string"
      },
      "selectInvert": {
        "type": "string"
      },
      "removeAll": {
        "type": "string"
      },
      "removeCurrent": {
        "type": "string"
      }
    },
    "TransferControl": {
      "action": {
        "type": "string",
        "enum": ["move", "select", "selectAll", "menu"]
      },
      "side": {
        "type": "string",
        "optional": true,
        "enum": ["source", "target"]
      },
      "direction": {
        "type": "string",
        "optional": true,
        "enum": ["left", "right"]
      },
      "key": {
        "type": "ComputedValue",
        "optional": true
      },
      "keys": {
        "type": "ComputedValue",
        "optional": true
      },
      "checked": {
        "type": "boolean",
        "optional": true
      },
      "checkAll": {
        "type": "ComputedValue",
        "optional": true
      },
      "menu": {
        "type": "string",
        "optional": true,
        "enum": ["selectAll", "selectCurrent", "selectInvert", "removeCurrent", "removeAll"]
      }
    },
    "TransferDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "selectionsIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "TransferRenderSide": {
      "query": { "type": "string" },
      "current": { "type": "number" },
      "pageSize": { "type": "number" }
    },
    "TransferRenderFrame": {
      "source": { "type": "TransferRenderSide" },
      "target": { "type": "TransferRenderSide" },
      "targetKeys": { "type": "[]json" },
      "selectedKeys": { "type": "[]json" }
    },
    "TransferConfig": {
      "renderFrame": { "type": "TransferRenderFrame", "optional": true },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "status": {
        "type": "string"
      },
      "callerClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "targetControlled": {
        "type": "boolean"
      },
      "selectedControlled": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "oneWay": {
        "type": "boolean"
      },
      "showSelectAll": {
        "type": "boolean"
      },
      "customList": {
        "type": "boolean"
      },
      "hasFeedback": {
        "type": "boolean"
      },
      "items": {
        "type": "[]TransferItem"
      },
      "targetKeys": {
        "type": "json"
      },
      "selectedKeys": {
        "type": "json"
      },
      "keysCodec": {
        "type": "Codec"
      },
      "changeCodec": {
        "type": "Codec"
      },
      "selectCodec": {
        "type": "Codec"
      },
      "targetBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "selectedBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "search": {
        "type": "TransferSearchConfig"
      },
      "pagination": {
        "type": "TransferPaginationConfig"
      },
      "locale": {
        "type": "TransferLocale"
      },
      "filter": {
        "type": "Expression",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onSelectChange": {
        "type": "Binding",
        "optional": true
      },
      "onSearch": {
        "type": "Binding",
        "optional": true
      },
      "onScroll": {
        "type": "Binding",
        "optional": true
      },
      "footer": {
        "type": "[]boolean"
      },
      "labels": {
        "type": "[]boolean"
      },
      "renderer": {
        "type": "TransferRenderer",
        "optional": true
      }
    },
    "TransferRenderer": {
      "version": {
        "type": "string"
      },
      "bank": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      }
    },
    "SelectCustomInput": {
      "id": {
        "type": "string"
      },
      "root": {
        "type": "string"
      },
      "valueOwned": {
        "type": "boolean"
      },
      "ownedAttrs": {
        "type": "[]string",
        "optional": true
      }
    },
    "MentionsDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      },
      "allowClear": {
        "type": "InputClearSpec",
        "optional": true
      }
    },
    "MentionsOption": {
      "record": {
        "type": "ComputedValue"
      },
      "source": {
        "type": "string"
      }
    },
    "MentionsConfig": {
      "count": {
        "type": "InputCount",
        "optional": true
      },
      "showCount": {
        "type": "boolean",
        "optional": true
      },
      "value": {
        "type": "string"
      },
      "controlled": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "prefixes": {
        "type": "[]string"
      },
      "split": {
        "type": "string"
      },
      "options": {
        "type": "[]MentionsOption"
      },
      "filter": {
        "type": "boolean"
      },
      "filterExpr": {
        "type": "Expression",
        "optional": true
      },
      "validateSearch": {
        "type": "Expression",
        "optional": true
      },
      "loading": {
        "type": "boolean"
      },
      "disabled": {
        "type": "boolean"
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "readOnly": {
        "type": "boolean"
      },
      "placement": {
        "type": "string",
        "enum": ["top", "bottom"]
      },
      "popupContainer": {
        "type": "string"
      },
      "callerClass": {
        "type": "string"
      },
      "rootClass": {
        "type": "string"
      },
      "popupClass": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "variant": {
        "type": "string"
      },
      "variantSource": {
        "type": "VariantSource"
      },
      "status": {
        "type": "string"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "allowClear": {
        "type": "boolean"
      },
      "clearLabel": {
        "type": "string"
      },
      "textArea": {
        "type": "InputTextArea"
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onSearch": {
        "type": "Binding",
        "optional": true
      },
      "onSelect": {
        "type": "Binding",
        "optional": true
      },
      "onClear": {
        "type": "Binding",
        "optional": true
      },
      "onFocus": {
        "type": "Binding",
        "optional": true
      },
      "onBlur": {
        "type": "Binding",
        "optional": true
      },
      "onKeyDown": {
        "type": "Binding",
        "optional": true
      },
      "onKeyUp": {
        "type": "Binding",
        "optional": true
      },
      "onPressEnter": {
        "type": "Binding",
        "optional": true
      },
      "onResize": {
        "type": "Binding",
        "optional": true
      },
      "onPopupScroll": {
        "type": "Binding",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      },
      "size": {
        "type": "string",
        "enum": ["", "small", "middle", "large"]
      }
    },
    "CarouselSlide": {
      "style": { "type": "SemanticStyle", "optional": true },
      "key": {
        "type": "string"
      },
      "source": {
        "type": "string"
      },
      "width": {
        "type": "number",
        "optional": true
      }
    },
    "CarouselBreakpoint": {
      "unslick": { "type": "boolean", "optional": true },
      "maxWidth": {
        "type": "number"
      },
      "slidesToShow": {
        "type": "number",
        "optional": true
      },
      "slidesToScroll": {
        "type": "number",
        "optional": true
      },
      "arrows": {
        "type": "boolean",
        "optional": true
      },
      "dots": {
        "type": "boolean",
        "optional": true
      },
      "infinite": {
        "type": "boolean",
        "optional": true
      },
      "centerMode": {
        "type": "boolean",
        "optional": true
      },
      "centerPadding": {
        "type": "string",
        "optional": true
      }
    },
    "CarouselSettings": {
      "rows": { "type": "integer", "optional": true },
      "slidesPerRow": { "type": "integer", "optional": true },
      "accessibility": {
        "type": "boolean"
      },
      "adaptiveHeight": {
        "type": "boolean"
      },
      "arrows": {
        "type": "boolean"
      },
      "autoplay": {
        "type": "boolean"
      },
      "autoplaySpeed": {
        "type": "number"
      },
      "cssEase": {
        "type": "string"
      },
      "draggable": {
        "type": "boolean"
      },
      "easing": {
        "type": "string"
      },
      "edgeFriction": {
        "type": "number"
      },
      "fade": {
        "type": "boolean"
      },
      "focusOnSelect": {
        "type": "boolean"
      },
      "infinite": {
        "type": "boolean"
      },
      "initialSlide": {
        "type": "number"
      },
      "pauseOnDotsHover": {
        "type": "boolean"
      },
      "pauseOnFocus": {
        "type": "boolean"
      },
      "pauseOnHover": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "slidesToScroll": {
        "type": "number"
      },
      "slidesToShow": {
        "type": "number"
      },
      "speed": {
        "type": "number"
      },
      "swipe": {
        "type": "boolean"
      },
      "swipeToSlide": {
        "type": "boolean"
      },
      "touchMove": {
        "type": "boolean"
      },
      "touchThreshold": {
        "type": "number"
      },
      "useCSS": {
        "type": "boolean"
      },
      "useTransform": {
        "type": "boolean"
      },
      "vertical": {
        "type": "boolean"
      },
      "verticalSwiping": {
        "type": "boolean"
      },
      "waitForAnimate": {
        "type": "boolean"
      },
      "centerMode": {
        "type": "boolean",
        "optional": true
      },
      "centerPadding": {
        "type": "string",
        "optional": true
      },
      "variableWidth": {
        "type": "boolean",
        "optional": true
      },
      "lazyLoad": {
        "type": "string",
        "enum": ["ondemand", "progressive"],
        "optional": true
      }
    },
    "CarouselConfig": {
      "dotPlacementBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "warnings": { "type": "[]DevWarning", "optional": true },
      "settings": {
        "type": "CarouselSettings"
      },
      "slides": {
        "type": "[]CarouselSlide"
      },
      "responsive": {
        "type": "[]CarouselBreakpoint",
        "optional": true
      },
      "asNavFor": {
        "type": "string",
        "optional": true
      },
      "dots": {
        "type": "boolean"
      },
      "dotsClass": {
        "type": "string"
      },
      "dotPlacement": {
        "type": "string",
        "enum": ["top", "bottom", "start", "end"]
      },
      "dotDuration": {
        "type": "boolean"
      },
      "callerClass": {
        "type": "string"
      },
      "rootClass": {
        "type": "string"
      },
      "innerStyle": {
        "type": "SemanticStyle"
      },
      "rootPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "prevLabel": {
        "type": "string"
      },
      "nextLabel": {
        "type": "string"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "onBeforeChange": {
        "optional": true,
        "type": "Binding"
      },
      "onAfterChange": {
        "optional": true,
        "type": "Binding"
      },
      "onSwipeEnd": { "type": "Binding", "optional": true },
      "onLazyLoad": { "type": "Binding", "optional": true },
      "onLazyLoadError": { "type": "Binding", "optional": true },
      "onSwipe": {
        "optional": true,
        "type": "Binding"
      },
      "onEdge": {
        "optional": true,
        "type": "Binding"
      },
      "onInit": {
        "optional": true,
        "type": "Binding"
      },
      "onReInit": {
        "optional": true,
        "type": "Binding"
      }
    },
    "CarouselControl": {
      "action": {
        "type": "string",
        "enum": ["next", "prev", "goTo", "autoPlay", "play", "pause"]
      },
      "slide": {
        "optional": true,
        "type": "number"
      },
      "dontAnimate": {
        "optional": true,
        "type": "boolean"
      },
      "playType": {
        "optional": true,
        "type": "string",
        "enum": ["update", "leave", "blur"]
      }
    },
    "TourDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "closeIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "TourGap": {
      "radiusBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "offsetXBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "offsetYBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "offsetX": {
        "type": "number"
      },
      "offsetY": {
        "type": "number"
      },
      "radius": {
        "type": "number"
      }
    },
    "TourScroll": {
      "boolean": {
        "optional": true,
        "type": "boolean"
      },
      "block": {
        "optional": true,
        "type": "string"
      },
      "inline": {
        "optional": true,
        "type": "string"
      },
      "behavior": {
        "optional": true,
        "type": "string"
      }
    },
    "TourStep": {
      "key": {
        "type": "string"
      },
      "source": {
        "type": "string"
      },
      "target": {
        "type": "string"
      },
      "placement": {
        "type": "string"
      },
      "arrow": {
        "type": "boolean"
      },
      "pointAtCenter": {
        "type": "boolean"
      },
      "mask": {
        "type": "boolean"
      },
      "maskColor": {
        "type": "string"
      },
      "maskStyle": {
        "type": "SemanticStyle"
      },
      "scroll": {
        "type": "TourScroll"
      },
      "closable": {
        "type": "boolean"
      },
      "primary": {
        "type": "boolean"
      },
      "callerClass": {
        "type": "string"
      },
      "popupStyle": {
        "type": "SemanticStyle"
      },
      "semantics": {
        "type": "SemanticState"
      },
      "onClose": {
        "optional": true,
        "type": "Binding"
      },
      "onPrev": {
        "optional": true,
        "type": "Binding"
      },
      "onNext": {
        "optional": true,
        "type": "Binding"
      },
      "onFinish": {
        "optional": true,
        "type": "Binding"
      },
      "maskSemantics": {
        "type": "SemanticState"
      }
    },
    "TourConfig": {
      "current": {
        "type": "number"
      },
      "currentControlled": {
        "type": "boolean"
      },
      "currentBinding": {
        "optional": true,
        "type": "ValueBinding"
      },
      "open": {
        "optional": true,
        "type": "boolean"
      },
      "openControlled": {
        "type": "boolean"
      },
      "openBinding": {
        "optional": true,
        "type": "ValueBinding"
      },
      "rawOpen": {
        "optional": true,
        "type": "boolean"
      },
      "steps": {
        "type": "[]TourStep"
      },
      "keyboard": {
        "type": "boolean"
      },
      "disabledInteraction": {
        "type": "boolean"
      },
      "gap": {
        "type": "TourGap"
      },
      "inline": {
        "type": "boolean"
      },
      "container": {
        "type": "string"
      },
      "containerFallback": {
        "type": "string"
      },
      "zIndex": {
        "optional": true,
        "type": "number"
      },
      "callerClass": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "maskSemantics": {
        "type": "SemanticState"
      },
      "onChange": {
        "optional": true,
        "type": "Binding"
      },
      "onClose": {
        "optional": true,
        "type": "Binding"
      },
      "onFinish": {
        "optional": true,
        "type": "Binding"
      },
      "iconPrefix": {
        "type": "string"
      }
    },
    "DateCivil": {
      "year": {
        "type": "number"
      },
      "month": {
        "type": "number"
      },
      "day": {
        "type": "number"
      },
      "hour": {
        "type": "number",
        "optional": true
      },
      "minute": {
        "type": "number",
        "optional": true
      },
      "second": {
        "type": "number",
        "optional": true
      },
      "millisecond": {
        "type": "number",
        "optional": true
      }
    },
    "DateValue": {
      "kind": {
        "type": "string",
        "enum": [
          "undefined",
          "null",
          "invalid",
          "date-only",
          "local-datetime",
          "offset-datetime",
          "zoned-instant"
        ]
      },
      "civil": {
        "type": "DateCivil",
        "optional": true
      },
      "epochMs": {
        "type": "number",
        "optional": true
      },
      "offsetSeconds": {
        "type": "number",
        "optional": true
      },
      "zone": {
        "type": "string",
        "optional": true
      }
    },
    "CalendarCellSource": {
      "key": {
        "type": "string"
      },
      "source": {
        "type": "string"
      },
      "full": {
        "type": "boolean"
      },
      "mode": {
        "type": "string",
        "enum": ["month", "year"]
      }
    },
    "CalendarRenderer": {
      "version": {
        "type": "string"
      },
      "bank": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      },
      "disabledDate": {
        "type": "boolean",
        "optional": true
      }
    },
    "CalendarConfig": {
      "clockValue": { "type": "boolean", "optional": true },
      "value": {
        "type": "DateValue"
      },
      "controlled": {
        "type": "boolean"
      },
      "mode": {
        "type": "string",
        "enum": ["month", "year"]
      },
      "modeControlled": {
        "type": "boolean"
      },
      "now": {
        "type": "DateValue"
      },
      "clock": {
        "type": "DateClock"
      },
      "locale": {
        "type": "LocaleSpec"
      },
      "fullscreen": {
        "type": "boolean"
      },
      "showWeek": {
        "type": "boolean"
      },
      "callerClass": {
        "type": "string"
      },
      "rootClass": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "cells": {
        "type": "[]CalendarCellSource"
      },
      "customHeader": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "modeBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "validRange": {
        "type": "[]DateValue",
        "optional": true
      },
      "disabledDate": {
        "type": "Expression",
        "optional": true
      },
      "renderer": {
        "type": "CalendarRenderer",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onPanelChange": {
        "type": "Binding",
        "optional": true
      },
      "onSelect": {
        "type": "Binding",
        "optional": true
      },
      "disabledDates": {
        "type": "[]CalendarDisabledDate",
        "optional": true
      }
    },
    "CalendarControl": {
      "action": {
        "type": "string",
        "enum": ["change", "mode"]
      },
      "value": {
        "type": "DateValue",
        "optional": true
      },
      "mode": {
        "type": "string",
        "optional": true,
        "enum": ["month", "year"]
      }
    },
    "CalendarDisabledDate": {
      "value": {
        "type": "DateValue"
      },
      "disabled": {
        "type": "boolean"
      }
    },
    "DateClock": {
      "zone": { "type": "string", "optional": true },
      "domain": {
        "type": "string",
        "enum": ["utc", "fixed-offset", "snapshot", "browser", "zone"]
      },
      "offsetSeconds": {
        "type": "number"
      }
    },
    "DatePickerDefaults": {
      "suffix": {
        "type": "ContentNode",
        "optional": true
      },
      "semantic": {
        "type": "SemanticDefaults"
      },
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      },
      "suffixIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "allowClear": {
        "type": "InputClearSpec",
        "optional": true
      },
      "clearIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "DatePickerCellSource": {
      "key": {
        "type": "string"
      },
      "source": {
        "type": "string"
      },
      "mode": {
        "type": "string",
        "enum": ["date", "month", "year", "decade", "quarter", "week"]
      }
    },
    "DatePickerRenderer": {
      "version": {
        "type": "string"
      },
      "bank": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      },
      "cell": {
        "type": "boolean",
        "optional": true
      },
      "panel": {
        "type": "boolean",
        "optional": true
      },
      "footer": {
        "type": "boolean",
        "optional": true
      },
      "disabledDate": {
        "type": "boolean",
        "optional": true
      },
      "tag": {
        "type": "boolean",
        "optional": true
      },
      "tagDisabled": {
        "type": "boolean",
        "optional": true
      }
    },
    "DatePickerDisabledDate": {
      "value": {
        "type": "DateValue"
      },
      "mode": {
        "type": "string",
        "enum": ["date", "month", "year", "decade", "quarter", "week"]
      },
      "disabled": {
        "type": "boolean"
      },
      "from": {
        "type": "DateValue",
        "optional": true
      }
    },
    "DatePickerFormat": {
      "text": {
        "type": "string",
        "optional": true
      },
      "expression": {
        "type": "Expression",
        "optional": true
      }
    },
    "DatePickerPresetValue": {
      "date": {
        "type": "DateValue",
        "optional": true
      },
      "days": {
        "type": "integer",
        "optional": true
      },
      "expression": {
        "type": "Expression",
        "optional": true
      }
    },
    "DatePickerPreset": {
      "values": {
        "type": "[]DatePickerPresetValue"
      }
    },
    "DatePickerConfig": {
      "sizeBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "placementBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "clockCursors": { "type": "[]boolean", "optional": true },
      "showWeek": { "type": "boolean", "optional": true },
      "previewValue": { "type": "boolean", "optional": true },
      "value": {
        "type": "DateValue",
        "optional": true
      },
      "controlled": {
        "type": "boolean"
      },
      "pickerValue": {
        "type": "DateValue",
        "optional": true
      },
      "pickerValueControlled": {
        "type": "boolean"
      },
      "mode": {
        "type": "string",
        "enum": ["date", "month", "year", "decade", "time", "quarter", "week"],
        "optional": true
      },
      "modeControlled": {
        "type": "boolean"
      },
      "open": {
        "type": "boolean"
      },
      "openControlled": {
        "type": "boolean"
      },
      "now": {
        "type": "DateValue"
      },
      "clock": {
        "type": "DateClock"
      },
      "locale": {
        "type": "LocaleSpec"
      },
      "formats": {
        "type": "[]string"
      },
      "formatItems": {
        "type": "[]DatePickerFormat",
        "optional": true
      },
      "presets": {
        "type": "[]DatePickerPreset",
        "optional": true
      },
      "formatMask": {
        "type": "boolean",
        "optional": true
      },
      "disabled": {
        "type": "boolean"
      },
      "inputReadOnly": {
        "type": "boolean"
      },
      "preserveInvalidOnBlur": {
        "type": "boolean"
      },
      "needConfirm": {
        "type": "boolean"
      },
      "showNow": {
        "type": "boolean",
        "optional": true
      },
      "autoFocus": {
        "type": "boolean"
      },
      "placeholder": {
        "type": "string"
      },
      "autoComplete": {
        "type": "string"
      },
      "required": {
        "type": "boolean"
      },
      "allowClear": {
        "type": "boolean"
      },
      "placement": {
        "type": "string",
        "enum": ["bottomLeft", "bottomRight", "topLeft", "topRight"]
      },
      "size": {
        "type": "string",
        "enum": ["small", "middle", "large", ""]
      },
      "status": {
        "type": "string",
        "enum": ["", "warning", "error", "success", "validating"]
      },
      "variant": {
        "type": "string",
        "enum": ["outlined", "borderless", "filled", "underlined"]
      },
      "prefixCls": {
        "type": "string"
      },
      "callerClass": {
        "type": "string"
      },
      "rootClass": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "hasFeedback": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "cells": {
        "type": "[]DatePickerCellSource"
      },
      "valueKind": {
        "type": "string",
        "enum": ["date-only", "local-datetime", "offset-datetime", "zoned-instant"]
      },
      "valueZone": {
        "type": "string",
        "optional": true
      },
      "valueKindExplicit": {
        "type": "boolean"
      },
      "valueOffsetSeconds": {
        "type": "number"
      },
      "valueOffsetExplicit": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "pickerValueBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "defaultPickerValue": {
        "type": "DateValue",
        "optional": true
      },
      "modeBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "openBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "variantSource": {
        "type": "VariantSource",
        "optional": true
      },
      "name": {
        "type": "string",
        "optional": true
      },
      "minDate": {
        "type": "DateValue",
        "optional": true
      },
      "maxDate": {
        "type": "DateValue",
        "optional": true
      },
      "disabledDate": {
        "type": "Expression",
        "optional": true
      },
      "disabledDates": {
        "type": "[]DatePickerDisabledDate",
        "optional": true
      },
      "container": {
        "type": "string",
        "optional": true
      },
      "containerFallback": {
        "type": "string",
        "optional": true
      },
      "renderer": {
        "type": "DatePickerRenderer",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onSelect": {
        "type": "Binding",
        "optional": true
      },
      "onCalendarChange": {
        "type": "Binding",
        "optional": true
      },
      "onPanelChange": {
        "type": "Binding",
        "optional": true
      },
      "onPickerValueChange": {
        "type": "Binding",
        "optional": true
      },
      "onOpenChange": {
        "type": "Binding",
        "optional": true
      },
      "onOk": {
        "type": "Binding",
        "optional": true
      },
      "onClear": {
        "type": "Binding",
        "optional": true
      },
      "onFocus": {
        "type": "Binding",
        "optional": true
      },
      "onBlur": {
        "type": "Binding",
        "optional": true
      },
      "picker": {
        "type": "string",
        "enum": ["date", "time", "month", "quarter", "year", "week"]
      },
      "time": {
        "type": "DatePickerTimeOptions",
        "optional": true
      },
      "showTime": {
        "type": "DatePickerTimeOptions",
        "optional": true
      },
      "timeCells": {
        "type": "[]DatePickerTimeCellSource",
        "optional": true
      },
      "multiple": {
        "type": "boolean",
        "optional": true
      },
      "values": {
        "type": "json",
        "optional": true
      },
      "order": {
        "type": "boolean",
        "optional": true
      },
      "maxTagCount": {
        "type": "json",
        "optional": true
      },
      "tags": {
        "type": "[]DatePickerTagSource",
        "optional": true
      },
      "range": {
        "type": "boolean",
        "optional": true
      },
      "rangeValues": {
        "type": "json",
        "optional": true
      },
      "rangePickerValues": {
        "type": "[]DateValue",
        "optional": true
      },
      "rangeModes": {
        "type": "[]string",
        "optional": true
      },
      "activeIndex": {
        "type": "number",
        "optional": true
      },
      "allowEmpty": {
        "type": "[]boolean",
        "optional": true
      },
      "disabledPair": {
        "type": "[]boolean",
        "optional": true
      },
      "rangeInputIds": {
        "type": "[]string",
        "optional": true
      },
      "rangePlaceholders": {
        "type": "[]string",
        "optional": true
      },
      "rangeDefaultPickerValues": {
        "type": "json",
        "optional": true
      },
      "rangeDefaultOpenValues": {
        "type": "json",
        "optional": true
      },
      "rangeRenderContext": {
        "type": "DatePickerRangeRenderContext",
        "optional": true
      }
    },
    "DatePickerControl": {
      "action": {
        "type": "string",
        "enum": ["focus", "blur", "open", "pickerValue", "mode", "remove"]
      },
      "preventScroll": {
        "type": "boolean",
        "optional": true
      },
      "open": {
        "type": "boolean",
        "optional": true
      },
      "value": {
        "type": "DateValue",
        "optional": true
      },
      "mode": {
        "type": "string",
        "optional": true,
        "enum": ["date", "month", "year", "decade", "quarter", "week"]
      },
      "index": {
        "type": "number",
        "optional": true
      }
    },
    "DatePickerTimeOptions": {
      "format": {
        "type": "string",
        "optional": true
      },
      "showHour": {
        "type": "boolean",
        "optional": true
      },
      "showMinute": {
        "type": "boolean",
        "optional": true
      },
      "showSecond": {
        "type": "boolean",
        "optional": true
      },
      "showMillisecond": {
        "type": "boolean",
        "optional": true
      },
      "use12Hours": {
        "type": "boolean",
        "optional": true
      },
      "hideDisabledOptions": {
        "type": "boolean",
        "optional": true
      },
      "changeOnScroll": {
        "type": "boolean",
        "optional": true
      },
      "hourStep": {
        "type": "number",
        "optional": true
      },
      "minuteStep": {
        "type": "number",
        "optional": true
      },
      "secondStep": {
        "type": "number",
        "optional": true
      },
      "millisecondStep": {
        "type": "number",
        "optional": true
      },
      "defaultOpenValue": {
        "type": "DateValue",
        "optional": true
      },
      "disabledTime": {
        "type": "DatePickerDisabledTime",
        "optional": true
      }
    },
    "DatePickerDisabledTime": {
      "hours": {
        "type": "Expression",
        "optional": true
      },
      "minutes": {
        "type": "Expression",
        "optional": true
      },
      "seconds": {
        "type": "Expression",
        "optional": true
      },
      "milliseconds": {
        "type": "Expression",
        "optional": true
      }
    },
    "DatePickerTimeCellSource": {
      "key": {
        "type": "string"
      },
      "source": {
        "type": "string"
      },
      "subType": {
        "type": "string",
        "enum": ["hour", "minute", "second", "millisecond", "meridiem"]
      },
      "value": {
        "type": "json"
      }
    },
    "DatePickerTagSource": {
      "key": {
        "type": "string"
      },
      "source": {
        "type": "string"
      }
    },
    "RangePickerDefaults": {
      "class": {
        "type": "string"
      },
      "style": {
        "type": "map:string"
      },
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      },
      "separator": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "DatePickerRangeTriggeredField": {
      "index": {
        "type": "number"
      },
      "modified": {
        "type": "boolean"
      }
    },
    "DatePickerRangeRenderContext": {
      "triggeredFields": {
        "type": "[]DatePickerRangeTriggeredField"
      }
    },
    "TableDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "rowKey": {
        "type": "string"
      },
      "scroll": {
        "type": "TableScroll",
        "optional": true
      }
    },
    "TableRow": {
      "key": {
        "type": "json"
      },
      "record": {
        "type": "json"
      },
      "children": {
        "type": "[]TableRow",
        "optional": true,
        "preserveEmpty": true
      }
    },
    "TableFilter": {
      "text": {
        "type": "string"
      },
      "value": {
        "type": "json"
      },
      "children": {
        "type": "[]TableFilter",
        "optional": true,
        "preserveEmpty": true
      }
    },
    "TableColumn": {
      "key": {
        "type": "string"
      },
      "dataIndex": {
        "type": "json",
        "optional": true
      },
      "minWidth": {
        "type": "number",
        "optional": true
      },
      "ellipsis": {
        "type": "json",
        "optional": true
      },
      "responsive": {
        "type": "[]string",
        "optional": true,
        "preserveEmpty": true
      },
      "children": {
        "type": "[]TableColumn",
        "optional": true
      },
      "sorter": {
        "type": "Expression",
        "optional": true
      },
      "sortMultiple": {
        "type": "number",
        "optional": true
      },
      "sortOrder": {
        "type": "json",
        "optional": true
      },
      "defaultSortOrder": {
        "type": "json",
        "optional": true
      },
      "sortDirections": {
        "type": "[]string",
        "optional": true
      },
      "filters": {
        "type": "[]TableFilter",
        "optional": true,
        "preserveEmpty": true
      },
      "filteredValue": {
        "type": "json",
        "optional": true
      },
      "defaultFilteredValue": {
        "type": "json",
        "optional": true
      },
      "onFilter": {
        "type": "Expression",
        "optional": true
      },
      "shouldCellUpdate": {
        "type": "Expression",
        "optional": true
      },
      "filterMultiple": {
        "type": "boolean",
        "optional": true
      },
      "filterResetToDefaultFilteredValue": {
        "type": "boolean"
      },
      "title": {
        "type": "string"
      },
      "width": {
        "type": "json",
        "optional": true
      },
      "align": {
        "type": "string"
      },
      "class": {
        "type": "string"
      },
      "render": {
        "type": "boolean"
      },
      "fixed": {
        "type": "json",
        "optional": true
      },
      "colSpan": {
        "type": "number",
        "optional": true
      },
      "rowSpan": {
        "type": "number",
        "optional": true
      },
      "hidden": {
        "type": "boolean"
      },
      "rowScope": {
        "type": "string",
        "enum": ["", "row", "rowgroup"]
      },
      "onCell": {
        "type": "boolean"
      },
      "onHeaderCell": {
        "type": "boolean"
      },
      "titleValue": {
        "type": "json"
      },
      "filtered": {
        "type": "boolean",
        "optional": true
      },
      "filterOnClose": {
        "type": "boolean",
        "optional": true
      },
      "filterMode": {
        "type": "string",
        "optional": true,
        "enum": ["menu", "tree"]
      },
      "filterSearch": {
        "type": "boolean",
        "optional": true
      },
      "filterSearchExpression": {
        "type": "Expression",
        "optional": true
      },
      "filterDropdown": {
        "type": "json",
        "optional": true
      },
      "renderFilterDropdown": {
        "type": "boolean",
        "optional": true
      },
      "filterIcon": {
        "type": "json",
        "optional": true
      },
      "renderFilterIcon": {
        "type": "boolean",
        "optional": true
      },
      "filterDropdownProps": {
        "type": "TableFilterDropdownProps",
        "optional": true
      }
    },
    "TableCellSource": {
      "row": {
        "type": "json"
      },
      "column": {
        "type": "string"
      },
      "source": {
        "type": "string"
      }
    },
    "TableSelection": {
      "keys": {
        "type": "json"
      },
      "controlled": {
        "type": "boolean"
      },
      "codec": {
        "type": "Codec"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "preserveSelectedRowKeys": {
        "type": "boolean"
      },
      "disabled": {
        "type": "Expression",
        "optional": true
      },
      "hideSelectAll": {
        "type": "boolean"
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "columnWidth": {
        "type": "json",
        "optional": true
      },
      "fixed": {
        "type": "json",
        "optional": true
      },
      "type": {
        "type": "string",
        "optional": true,
        "enum": ["checkbox", "radio"]
      },
      "checkStrictly": {
        "type": "boolean",
        "optional": true
      },
      "align": {
        "type": "string",
        "optional": true,
        "enum": ["left", "center", "right"]
      },
      "getCheckboxProps": {
        "type": "Expression",
        "optional": true
      },
      "titleCheckboxProps": {
        "type": "map:json",
        "optional": true
      },
      "selections": {
        "type": "[]TableSelectionItem",
        "optional": true
      },
      "onSelect": {
        "type": "Binding",
        "optional": true
      },
      "onSelectAll": {
        "type": "Binding",
        "optional": true
      },
      "onSelectMultiple": {
        "type": "Binding",
        "optional": true
      },
      "onSelectInvert": {
        "type": "Binding",
        "optional": true
      },
      "onSelectNone": {
        "type": "Binding",
        "optional": true
      },
      "renderCell": {
        "type": "boolean",
        "optional": true
      },
      "onCell": {
        "type": "boolean",
        "optional": true
      },
      "renderColumnTitle": {
        "type": "boolean",
        "optional": true
      },
      "columnTitleValue": {
        "type": "json",
        "optional": true
      },
      "columnKey": {
        "type": "string",
        "optional": true
      }
    },
    "TablePagination": {
      "current": {
        "type": "number"
      },
      "pageSize": {
        "type": "number"
      },
      "currentControlled": {
        "type": "boolean"
      },
      "pageSizeControlled": {
        "type": "boolean"
      },
      "currentBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "pageSizeBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "position": {
        "type": "string"
      },
      "total": {
        "type": "number",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onShowSizeChange": {
        "type": "Binding",
        "optional": true
      },
      "defaultCurrent": {
        "type": "number",
        "optional": true
      },
      "defaultPageSize": {
        "type": "number",
        "optional": true
      },
      "showSizeChanger": {
        "type": "boolean",
        "optional": true
      }
    },
    "TableRenderPagination": {
      "current": {
        "type": "number"
      },
      "pageSize": {
        "type": "number"
      }
    },
    "TableRenderContext": {
      "screens": {
        "type": "[]string",
        "optional": true
      },
      "pagination": {
        "type": "TableRenderPagination",
        "optional": true
      },
      "expandedKeys": {
        "type": "[]json"
      },
      "virtual": {
        "type": "TableVirtualContext",
        "optional": true
      },
      "selectedKeys": {
        "type": "json",
        "optional": true
      }
    },
    "TableRenderer": {
      "version": {
        "type": "string"
      },
      "bank": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      }
    },
    "TableConfig": {
      "customExpansion": { "type": "boolean", "optional": true },
      "customStructure": {
        "type": "boolean",
        "optional": true
      },
      "rowHoverable": {
        "type": "boolean",
        "optional": true
      },
      "sticky": {
        "type": "TableSticky",
        "optional": true
      },
      "summary": {
        "type": "TableSummary",
        "optional": true
      },
      "rows": {
        "type": "[]TableRow"
      },
      "columns": {
        "type": "[]TableColumn"
      },
      "pagination": {
        "type": "TablePagination",
        "optional": true
      },
      "selection": {
        "type": "TableSelection",
        "optional": true
      },
      "cells": {
        "type": "[]TableCellSource"
      },
      "renderer": {
        "type": "TableRenderer",
        "optional": true
      },
      "renderState": {
        "type": "json",
        "optional": true
      },
      "renderContext": {
        "type": "TableRenderContext",
        "optional": true
      },
      "callerClass": {
        "type": "string"
      },
      "rootClass": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "bordered": {
        "type": "boolean"
      },
      "size": {
        "type": "string"
      },
      "showHeader": {
        "type": "boolean"
      },
      "loading": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "locale": {
        "type": "map:json"
      },
      "scroll": {
        "type": "TableScroll",
        "optional": true
      },
      "tableLayout": {
        "type": "string",
        "optional": true,
        "enum": ["auto", "fixed"]
      },
      "expandable": {
        "type": "TableExpandable",
        "optional": true
      },
      "expanded": {
        "type": "[]TableExpandedSource",
        "optional": true
      },
      "prefix": {
        "type": "string"
      },
      "elementProps": {
        "type": "TableElementProps"
      },
      "onScroll": {
        "type": "Binding",
        "optional": true
      },
      "virtual": {
        "type": "boolean"
      },
      "virtualToken": {
        "type": "map:json",
        "optional": true
      },
      "virtualFrame": {
        "type": "TableVirtualFrame",
        "optional": true
      }
    },
    "TableControl": {
      "action": {
        "type": "string",
        "enum": ["scroll", "selection"]
      },
      "top": {
        "type": "number",
        "optional": true
      },
      "index": {
        "type": "integer",
        "optional": true
      },
      "key": {
        "type": "json",
        "optional": true
      },
      "offset": {
        "type": "number",
        "optional": true
      },
      "align": {
        "type": "string",
        "optional": true,
        "enum": ["nearest", "start", "center", "end"]
      }
    },
    "TableSummary": {
      "fixed": {
        "type": "json",
        "optional": true
      },
      "rows": {
        "type": "[]TableSummaryRow"
      }
    },
    "TableSummaryRow": {
      "id": {
        "type": "string"
      },
      "className": {
        "type": "string"
      },
      "attrs": {
        "type": "map:json"
      },
      "style": {
        "type": "SemanticStyle",
        "optional": true
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "cells": {
        "type": "[]TableSummaryCell"
      }
    },
    "TableSummaryCell": {
      "index": {
        "type": "number"
      },
      "colSpan": {
        "type": "number",
        "optional": true
      },
      "rowSpan": {
        "type": "number",
        "optional": true
      },
      "align": {
        "type": "string",
        "optional": true
      },
      "className": {
        "type": "string"
      },
      "source": {
        "type": "string"
      }
    },
    "TableScroll": {
      "x": {
        "type": "json",
        "optional": true
      },
      "y": {
        "type": "json",
        "optional": true
      },
      "scrollToFirstRowOnChange": {
        "type": "boolean",
        "optional": true
      }
    },
    "TableExpandable": {
      "showExpandAll": {
        "type": "boolean",
        "optional": true
      },
      "onExpandAll": {
        "type": "Binding",
        "optional": true
      },
      "keys": {
        "type": "json"
      },
      "codec": {
        "type": "Codec"
      },
      "controlled": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "defaultExpandAllRows": {
        "type": "boolean"
      },
      "childrenColumnName": {
        "type": "string"
      },
      "rowExpandable": {
        "type": "Expression",
        "optional": true
      },
      "expandedRowRender": {
        "type": "boolean"
      },
      "expandRowByClick": {
        "type": "boolean"
      },
      "forceRender": {
        "type": "boolean",
        "optional": true
      },
      "indentSize": {
        "type": "number",
        "optional": true
      },
      "showExpandColumn": {
        "type": "boolean",
        "optional": true
      },
      "columnTitle": {
        "type": "string",
        "optional": true
      },
      "columnWidth": {
        "type": "json",
        "optional": true
      },
      "fixed": {
        "type": "json",
        "optional": true
      },
      "onExpand": {
        "type": "Binding",
        "optional": true
      },
      "onExpandedRowsChange": {
        "type": "Binding",
        "optional": true
      },
      "defaultKeys": {
        "type": "json",
        "optional": true
      }
    },
    "TableExpandedSource": {
      "row": {
        "type": "json"
      },
      "source": {
        "type": "string"
      }
    },
    "ColorPickerDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "arrow": {
        "type": "boolean",
        "optional": true
      },
      "pointAtCenter": {
        "type": "boolean",
        "optional": true
      }
    },
    "ColorPickerPreset": {
      "key": {
        "type": "json"
      },
      "labelSource": {
        "type": "string"
      },
      "colors": {
        "type": "[]ComputedValue"
      },
      "defaultOpen": {
        "type": "boolean",
        "optional": true
      }
    },
    "ColorPickerRenderer": {
      "version": {
        "type": "string"
      },
      "bank": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      }
    },
    "ColorPickerConfig": {
      "warnings": {
        "type": "[]DevWarning",
        "optional": true
      },
      "value": {
        "type": "ComputedValue"
      },
      "defaultValue": {
        "type": "ComputedValue"
      },
      "format": {
        "type": "ComputedValue"
      },
      "defaultFormat": {
        "type": "ComputedValue"
      },
      "valueCodec": {
        "type": "Codec"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "controlled": {
        "type": "boolean"
      },
      "open": {
        "type": "boolean"
      },
      "openControlled": {
        "type": "boolean"
      },
      "openBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "formatControlled": {
        "type": "boolean"
      },
      "mode": {
        "type": "[]string"
      },
      "disabled": {
        "type": "boolean"
      },
      "allowClear": {
        "type": "boolean"
      },
      "disabledAlpha": {
        "type": "boolean"
      },
      "disabledFormat": {
        "type": "boolean"
      },
      "showText": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "presets": {
        "type": "[]ColorPickerPreset",
        "optional": true,
        "preserveEmpty": true
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "size": {
        "type": "string"
      },
      "prefix": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "callerClass": {
        "type": "string"
      },
      "rootClass": {
        "type": "string"
      },
      "popoverId": {
        "type": "string"
      },
      "triggerId": {
        "type": "string"
      },
      "renderer": {
        "type": "ColorPickerRenderer",
        "optional": true
      },
      "renderState": {
        "type": "json",
        "optional": true
      },
      "renderContext": {
        "type": "json",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onChangeComplete": {
        "type": "Binding",
        "optional": true
      },
      "onOpenChange": {
        "type": "Binding",
        "optional": true
      },
      "onFormatChange": {
        "type": "Binding",
        "optional": true
      },
      "onClear": {
        "type": "Binding",
        "optional": true
      },
      "locale": {
        "type": "map:json"
      },
      "background": {
        "type": "string"
      },
      "destroyOnHidden": {
        "type": "boolean"
      }
    },
    "ListyItem": {
      "key": {
        "type": "json"
      },
      "groupKey": {
        "type": "json",
        "optional": true
      },
      "source": {
        "type": "string"
      }
    },
    "ListyGroupSource": {
      "key": {
        "type": "json"
      },
      "source": {
        "type": "string"
      },
      "stickySource": {
        "type": "string",
        "optional": true
      }
    },
    "ListyConfig": {
      "scrollWidth": {
        "type": "number",
        "optional": true
      },
      "rowHoverable": {
        "type": "boolean",
        "optional": true
      },
      "items": {
        "type": "[]ListyItem"
      },
      "groups": {
        "type": "[]ListyGroupSource"
      },
      "grouped": {
        "type": "boolean"
      },
      "sticky": {
        "type": "boolean"
      },
      "token": {
        "type": "map:json"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "prefix": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "callerClass": {
        "type": "string"
      },
      "rootClass": {
        "type": "string"
      },
      "rtl": {
        "type": "boolean"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "height": {
        "type": "number",
        "optional": true
      },
      "virtual": {
        "type": "boolean",
        "optional": true
      },
      "contextVirtual": {
        "type": "boolean",
        "optional": true
      },
      "onScroll": {
        "type": "Binding",
        "optional": true
      }
    },
    "ListyScrollControl": {
      "config": {
        "type": "json",
        "optional": true
      }
    },
    "CascaderFieldNames": {
      "label": {
        "type": "string"
      },
      "value": {
        "type": "string"
      },
      "children": {
        "type": "string"
      }
    },
    "CascaderSource": {
      "key": {
        "type": "string"
      },
      "source": {
        "type": "string"
      },
      "part": {
        "type": "string"
      }
    },
    "CascaderRenderer": {
      "version": {
        "type": "string"
      },
      "bank": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      }
    },
    "CascaderSearch": {
      "enabled": {
        "type": "boolean"
      },
      "filter": {
        "type": "Expression",
        "optional": true
      },
      "sort": {
        "type": "Expression",
        "optional": true
      },
      "matchInputWidth": {
        "type": "boolean",
        "optional": true
      },
      "limit": {
        "type": "json",
        "optional": true
      },
      "autoClearSearchValue": {
        "type": "boolean",
        "optional": true
      }
    },
    "CascaderConfig": {
      "checkStrictly": {
        "type": "boolean",
        "optional": true
      },
      "renderRest": {
        "type": "boolean",
        "optional": true
      },
      "panel": {
        "type": "boolean"
      },
      "multiple": {
        "type": "boolean"
      },
      "options": {
        "type": "[]json"
      },
      "fieldNames": {
        "type": "CascaderFieldNames"
      },
      "value": {
        "type": "json",
        "optional": true
      },
      "defaultValue": {
        "type": "json",
        "optional": true
      },
      "valueCodec": {
        "type": "Codec"
      },
      "controlled": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "search": {
        "type": "CascaderSearch"
      },
      "searchValue": {
        "type": "string",
        "optional": true
      },
      "searchControlled": {
        "type": "boolean"
      },
      "searchBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "open": {
        "type": "boolean",
        "optional": true
      },
      "openControlled": {
        "type": "boolean"
      },
      "openBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "showCheckedStrategy": {
        "type": "string",
        "enum": ["SHOW_PARENT", "SHOW_CHILD"]
      },
      "changeOnSelect": {
        "type": "boolean"
      },
      "expandTrigger": {
        "type": "string",
        "enum": ["click", "hover"]
      },
      "disabled": {
        "type": "boolean"
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "loadData": {
        "type": "Binding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onSearch": {
        "type": "Binding",
        "optional": true
      },
      "onOpenChange": {
        "type": "Binding",
        "optional": true
      },
      "onClear": {
        "type": "Binding",
        "optional": true
      },
      "baseRoot": {
        "type": "string"
      },
      "selectPrefix": {
        "type": "string"
      },
      "prefix": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "rootClass": {
        "type": "string"
      },
      "callerClass": {
        "type": "string"
      },
      "rtl": {
        "type": "boolean"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "sources": {
        "type": "[]CascaderSource"
      },
      "renderer": {
        "type": "CascaderRenderer",
        "optional": true
      },
      "renderState": {
        "type": "json",
        "optional": true
      },
      "renderContext": {
        "type": "json",
        "optional": true
      },
      "defaultOpen": {
        "type": "boolean",
        "optional": true
      },
      "popupMatchSelectWidth": {
        "type": "json",
        "optional": true
      },
      "popupStyle": {
        "type": "map:string",
        "optional": true
      },
      "notFoundContent": {
        "type": "json",
        "optional": true
      }
    },
    "CascaderDefaults": {
      "allowClear": {
        "type": "SelectClearSpec",
        "optional": true
      },
      "semantic": {
        "type": "SemanticDefaults"
      },
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      },
      "expandIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "loadingIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "removeIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "suffixIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "clearIcon": {
        "type": "ContentNode",
        "optional": true
      },
      "searchIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "TreeSelectDefaults": {
      "allowClear": {
        "type": "SelectClearSpec",
        "optional": true
      },
      "semantic": {
        "type": "SemanticDefaults"
      },
      "variant": {
        "type": "string",
        "enum": ["", "outlined", "borderless", "filled", "underlined"]
      },
      "switcherIcon": {
        "type": "ContentNode",
        "optional": true
      }
    },
    "TreeSelectFieldNames": {
      "label": {
        "type": "string"
      },
      "value": {
        "type": "string"
      },
      "children": {
        "type": "string"
      }
    },
    "TreeSelectSource": {
      "path": {
        "type": "[]number",
        "optional": true
      },
      "field": {
        "type": "string",
        "optional": true
      },
      "source": {
        "type": "string"
      },
      "part": {
        "type": "string",
        "optional": true
      },
      "value": {
        "type": "ComputedValue",
        "optional": true
      }
    },
    "TreeSelectRenderer": {
      "version": {
        "type": "string"
      },
      "bank": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      }
    },
    "TreeSelectSearch": {
      "enabled": {
        "type": "boolean",
        "optional": true
      },
      "filter": {
        "type": "Expression",
        "optional": true
      },
      "treeNodeFilterProp": {
        "type": "string",
        "optional": true
      },
      "autoClearSearchValue": {
        "type": "boolean",
        "optional": true
      },
      "filterEnabled": {
        "type": "boolean",
        "optional": true
      }
    },
    "TreeSelectConfig": {
      "renderRest": {
        "type": "boolean",
        "optional": true
      },
      "treeData": {
        "type": "[]json"
      },
      "fieldNames": {
        "type": "TreeSelectFieldNames"
      },
      "treeDataSimpleMode": {
        "type": "json",
        "optional": true
      },
      "value": {
        "type": "json",
        "optional": true
      },
      "defaultValue": {
        "type": "json",
        "optional": true
      },
      "valueCodec": {
        "type": "Codec"
      },
      "controlled": {
        "type": "boolean"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "multiple": {
        "type": "boolean"
      },
      "treeCheckable": {
        "type": "json",
        "optional": true
      },
      "treeCheckStrictly": {
        "type": "boolean"
      },
      "labelInValue": {
        "type": "boolean"
      },
      "showCheckedStrategy": {
        "type": "string",
        "enum": ["SHOW_ALL", "SHOW_PARENT", "SHOW_CHILD"],
        "optional": true
      },
      "treeNodeLabelProp": {
        "type": "string",
        "optional": true
      },
      "maxCount": {
        "type": "number",
        "optional": true
      },
      "expanded": {
        "type": "TreeKeySource"
      },
      "loaded": {
        "type": "TreeKeySource"
      },
      "treeDefaultExpandAll": {
        "type": "boolean"
      },
      "treeExpandAction": {
        "type": "json",
        "optional": true
      },
      "search": {
        "type": "TreeSelectSearch"
      },
      "searchValue": {
        "type": "string",
        "optional": true
      },
      "searchControlled": {
        "type": "boolean"
      },
      "searchBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "open": {
        "type": "boolean",
        "optional": true
      },
      "defaultOpen": {
        "type": "boolean",
        "optional": true
      },
      "openControlled": {
        "type": "boolean"
      },
      "openBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "disabled": {
        "type": "boolean"
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "loadData": {
        "type": "Binding",
        "optional": true
      },
      "onTreeExpand": {
        "type": "Binding",
        "optional": true
      },
      "onTreeLoad": {
        "type": "Binding",
        "optional": true
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onSelect": {
        "type": "Binding",
        "optional": true
      },
      "onDeselect": {
        "type": "Binding",
        "optional": true
      },
      "onSearch": {
        "type": "Binding",
        "optional": true
      },
      "onOpenChange": {
        "type": "Binding",
        "optional": true
      },
      "onClear": {
        "type": "Binding",
        "optional": true
      },
      "onPopupScroll": {
        "type": "Binding",
        "optional": true
      },
      "virtual": {
        "type": "boolean",
        "optional": true
      },
      "listHeight": {
        "type": "number"
      },
      "listItemHeight": {
        "type": "number"
      },
      "listItemScrollOffset": {
        "type": "number",
        "optional": true
      },
      "popupMatchSelectWidth": {
        "type": "json",
        "optional": true
      },
      "popupStyle": {
        "type": "map:string",
        "optional": true
      },
      "notFoundContent": {
        "type": "json",
        "optional": true
      },
      "treeLine": {
        "type": "json"
      },
      "showTreeIcon": {
        "type": "json",
        "optional": true
      },
      "baseRoot": {
        "type": "string"
      },
      "treeRoot": {
        "type": "string"
      },
      "selectPrefix": {
        "type": "string"
      },
      "prefix": {
        "type": "string"
      },
      "treePrefix": {
        "type": "string"
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "rootClass": {
        "type": "string"
      },
      "callerClass": {
        "type": "string"
      },
      "rtl": {
        "type": "boolean"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "sources": {
        "type": "[]TreeSelectSource"
      },
      "renderer": {
        "type": "TreeSelectRenderer",
        "optional": true
      },
      "renderState": {
        "type": "json",
        "optional": true
      },
      "renderContext": {
        "type": "json",
        "optional": true
      },
      "treeIcon": {
        "type": "json",
        "optional": true
      },
      "titleLabels": {
        "type": "[]TreeSelectTitle",
        "optional": true
      },
      "listItemHeightExplicit": {
        "type": "boolean"
      }
    },
    "TreeParentConfig": {
      "plan": {
        "type": "ComputedValue"
      },
      "semanticOwner": {
        "type": "string"
      },
      "semanticState": {
        "type": "string"
      },
      "source": {
        "type": "TreeSelectConfig",
        "optional": true
      },
      "state": {
        "type": "json",
        "optional": true
      },
      "kind": {
        "type": "string",
        "optional": true,
        "enum": ["table-filter"]
      }
    },
    "TreeSelectTitle": {
      "value": {
        "type": "ComputedValue"
      },
      "label": {
        "type": "ComputedValue"
      }
    },
    "MessageArgs": {
      "key": {
        "type": "ComputedValue",
        "optional": true
      },
      "type": {
        "type": "string",
        "optional": true,
        "enum": ["success", "info", "warning", "error", "loading"]
      },
      "duration": {
        "type": "ComputedValue",
        "optional": true
      },
      "pauseOnHover": {
        "type": "boolean",
        "optional": true
      },
      "content": {
        "type": "ContentNode",
        "optional": true
      },
      "icon": {
        "type": "ContentNode",
        "optional": true
      },
      "className": {
        "type": "string"
      },
      "attrs": {
        "type": "map:string"
      },
      "role": {
        "type": "string",
        "enum": ["alert", "status"]
      },
      "semantics": {
        "type": "SemanticState"
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "onClose": {
        "type": "Binding",
        "optional": true
      }
    },
    "MessageConfig": {
      "stackBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "thresholdBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "top": {
        "type": "ComputedValue"
      },
      "maxCount": {
        "type": "number",
        "optional": true
      },
      "duration": {
        "type": "ComputedValue"
      },
      "pauseOnHover": {
        "type": "boolean"
      },
      "rtl": {
        "type": "boolean"
      },
      "stack": {
        "type": "boolean"
      },
      "threshold": {
        "type": "number"
      },
      "transitionName": {
        "type": "string",
        "optional": true
      },
      "container": {
        "type": "string",
        "optional": true
      },
      "containerFallback": {
        "type": "string",
        "optional": true
      },
      "defaults": {
        "type": "MessageArgs"
      },
      "sources": {
        "type": "[]MessageArgs"
      },
      "semantics": {
        "type": "SemanticState"
      },
      "renderer": {
        "type": "MessageRendererConfig",
        "optional": true
      }
    },
    "MessageRendererConfig": {
      "version": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      }
    },
    "MessageOpen": {
      "args": {
        "type": "MessageArgs",
        "optional": true
      },
      "source": {
        "type": "string",
        "optional": true
      },
      "prepared": {
        "type": "PreparedContent",
        "optional": true
      }
    },
    "MessageDestroy": {
      "key": {
        "type": "ComputedValue",
        "optional": true
      }
    },
    "MessageRender": {
      "key": {
        "type": "ComputedValue"
      },
      "data": {
        "type": "ComputedValue"
      },
      "version": {
        "type": "string"
      }
    },
    "MessageConfigure": {
      "top": {
        "type": "ComputedValue",
        "optional": true
      },
      "maxCount": {
        "type": "number",
        "optional": true
      },
      "duration": {
        "type": "ComputedValue",
        "optional": true
      },
      "pauseOnHover": {
        "type": "boolean",
        "optional": true
      },
      "rtl": {
        "type": "boolean",
        "optional": true
      },
      "prefix": {
        "type": "string",
        "optional": true
      },
      "container": {
        "type": "string",
        "optional": true
      },
      "transitionName": {
        "type": "string",
        "optional": true
      },
      "stack": {
        "type": "boolean",
        "optional": true
      },
      "threshold": {
        "type": "number",
        "optional": true
      },
      "semantics": {
        "type": "SemanticState",
        "optional": true
      }
    },
    "ModalServiceParent": {
      "owner": {
        "type": "string"
      },
      "key": {
        "type": "ComputedValue"
      },
      "okLoadingOverride": {
        "type": "boolean",
        "optional": true
      },
      "cancelLoadingOverride": {
        "type": "boolean",
        "optional": true
      }
    },
    "ModalServiceItem": {
      "key": {
        "type": "ComputedValue"
      },
      "type": {
        "type": "string",
        "enum": ["info", "success", "error", "warning", "confirm"]
      },
      "source": {
        "type": "string"
      },
      "modalID": {
        "type": "string"
      },
      "autoFocusButton": {
        "type": "ComputedValue"
      },
      "onOk": {
        "type": "Binding",
        "optional": true
      },
      "onCancel": {
        "type": "Binding",
        "optional": true
      },
      "afterClose": {
        "type": "Binding",
        "optional": true
      }
    },
    "ModalServiceRenderer": {
      "version": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      }
    },
    "ModalServiceConfig": {
      "sources": {
        "type": "[]ModalServiceItem"
      },
      "renderer": {
        "type": "ModalServiceRenderer",
        "optional": true
      }
    },
    "ModalServiceOpen": {
      "source": {
        "type": "string",
        "optional": true
      },
      "item": {
        "type": "ModalServiceItem",
        "optional": true
      },
      "prepared": {
        "type": "PreparedContent",
        "optional": true
      },
      "update": {
        "type": "boolean",
        "optional": true
      }
    },
    "ModalServiceDestroy": {
      "key": {
        "type": "ComputedValue",
        "optional": true
      },
      "all": {
        "type": "boolean",
        "optional": true
      }
    },
    "ModalServiceRender": {
      "key": {
        "type": "ComputedValue"
      },
      "data": {
        "type": "ComputedValue"
      },
      "version": {
        "type": "string"
      }
    },
    "AppContext": {
      "id": {
        "type": "string"
      },
      "message": {
        "type": "string"
      },
      "notification": {
        "type": "string"
      },
      "modal": {
        "type": "string"
      },
      "messageConfig": {
        "type": "ComputedValue"
      },
      "notificationConfig": {
        "type": "ComputedValue"
      }
    },
    "AppDefaults": {
      "class": {
        "type": "string",
        "optional": true
      },
      "style": {
        "type": "map:string",
        "optional": true,
        "preserveEmpty": true
      }
    },
    "AppConfig": {
      "rootPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      }
    },
    "UploadConfig": {
      "rootPrefix": {
        "type": "string"
      },
      "iconPrefix": {
        "type": "string"
      },
      "hashClass": {
        "type": "string"
      },
      "zeroRuntime": {
        "type": "boolean"
      },
      "props": {
        "type": "ComputedValue"
      },
      "fileList": {
        "type": "ComputedValue"
      },
      "controlled": {
        "type": "boolean"
      },
      "valueCodec": {
        "type": "Codec"
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "disabledWhen": {
        "type": "Condition",
        "optional": true
      },
      "beforeUpload": {
        "type": "Expression",
        "optional": true
      },
      "acceptFilter": {
        "type": "Expression",
        "optional": true
      },
      "actionResolve": {
        "type": "Expression",
        "optional": true
      },
      "dataResolve": {
        "type": "Expression",
        "optional": true
      },
      "remove": {
        "type": "Expression",
        "optional": true
      },
      "semantics": {
        "type": "[]SemanticState"
      },
      "events": {
        "type": "[]DOMListener"
      },
      "locale": {
        "type": "map:string"
      },
      "onChange": {
        "type": "Binding",
        "optional": true
      },
      "onDrop": {
        "type": "Binding",
        "optional": true
      },
      "onPreview": {
        "type": "Binding",
        "optional": true
      },
      "onDownload": {
        "type": "Binding",
        "optional": true
      },
      "context": {
        "type": "ComputedValue"
      },
      "initialStyles": {
        "type": "[]SemanticStyle"
      },
      "contents": {
        "type": "[]UploadContent"
      },
      "renderer": {
        "type": "UploadRendererConfig",
        "optional": true
      },
      "showRemoveIconResolve": {
        "type": "Expression",
        "optional": true
      },
      "showPreviewIconResolve": {
        "type": "Expression",
        "optional": true
      },
      "showDownloadIconResolve": {
        "type": "Expression",
        "optional": true
      },
      "processor": {
        "type": "UploadProcessorConfig",
        "optional": true
      },
      "requestProcessor": {
        "type": "UploadProcessorConfig",
        "optional": true
      },
      "previewFile": {
        "type": "UploadPreviewFileSource",
        "optional": true
      },
      "progress": {
        "type": "[]UploadProgressPlan",
        "optional": true,
        "preserveEmpty": true
      }
    },
    "UploadControl": {
      "action": {
        "type": "string",
        "enum": [
          "abort",
          "preview",
          "download",
          "remove",
          "batch-start",
          "success",
          "progress",
          "error"
        ]
      },
      "uid": {
        "type": "string",
        "optional": true
      },
      "batch": {
        "type": "[]UploadBatchStartFile",
        "optional": true,
        "preserveEmpty": true
      },
      "file": {
        "type": "UploadFileRef",
        "optional": true
      },
      "response": {
        "type": "ComputedValue",
        "optional": true
      },
      "error": {
        "type": "ComputedValue",
        "optional": true
      },
      "event": {
        "type": "UploadRefProgressEvent",
        "optional": true
      },
      "xhr": {
        "type": "UploadXHRRef",
        "optional": true
      }
    },
    "UploadFileRef": {
      "owner": {
        "type": "string"
      },
      "uid": {
        "type": "string"
      }
    },
    "UploadXHRRef": {
      "owner": {
        "type": "string"
      },
      "uid": {
        "type": "string"
      }
    },
    "UploadBatchStartFile": {
      "file": {
        "type": "UploadFileRef"
      },
      "parsedFile": {
        "type": "UploadFileRef",
        "optional": true
      }
    },
    "UploadRefProgressEvent": {
      "percent": {
        "type": "ComputedValue",
        "optional": true
      }
    },
    "UploadQuery": {
      "kind": {
        "type": "string",
        "enum": ["file-list", "native-element"]
      }
    },
    "UploadRead": {
      "query": {
        "type": "UploadQuery"
      },
      "destination": {
        "type": "string"
      },
      "result": {
        "type": "Codec"
      }
    },
    "UploadDefaults": {
      "semantic": {
        "type": "SemanticDefaults"
      },
      "accept": {
        "type": "ComputedValue",
        "optional": true
      },
      "acceptFilter": {
        "type": "Expression",
        "optional": true
      },
      "progress": {
        "type": "ComputedValue",
        "optional": true
      },
      "customRequest": {
        "type": "UploadProcessorConfig",
        "optional": true
      }
    },
    "UploadRendererConfig": {
      "version": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      },
      "roles": {
        "type": "[]string"
      },
      "progress": {
        "type": "boolean"
      }
    },
    "UploadProgressPlan": {
      "uid": {
        "type": "string"
      },
      "parameters": {
        "type": "ProgressParameters"
      },
      "semantics": {
        "type": "SemanticState"
      },
      "baseClass": {
        "type": "string"
      }
    },
    "UploadContent": {
      "uid": {
        "type": "string"
      },
      "role": {
        "type": "string",
        "enum": [
          "extra",
          "icon",
          "previewIcon",
          "removeIcon",
          "downloadIcon",
          "item",
          "progressFormat"
        ]
      },
      "source": {
        "type": "string"
      },
      "node": {
        "type": "ContentNode"
      },
      "rich": {
        "type": "boolean"
      },
      "prepared": {
        "type": "PreparedContent",
        "optional": true
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      }
    },
    "UploadRender": {
      "version": {
        "type": "string"
      },
      "request": {
        "type": "string"
      },
      "contents": {
        "type": "[]UploadContent"
      },
      "progress": {
        "type": "[]UploadProgressPlan",
        "optional": true,
        "preserveEmpty": true
      }
    },
    "UploadProcessorConfig": {
      "version": {
        "type": "string"
      },
      "binding": {
        "type": "Binding"
      },
      "before": {
        "type": "boolean"
      },
      "remove": {
        "type": "boolean"
      },
      "action": {
        "type": "boolean"
      },
      "data": {
        "type": "boolean"
      },
      "transform": {
        "type": "boolean"
      },
      "request": {
        "type": "boolean"
      }
    },
    "UploadProcess": {
      "version": {
        "type": "string"
      },
      "request": {
        "type": "string"
      },
      "uid": {
        "type": "string"
      },
      "kind": {
        "type": "string",
        "enum": ["before", "remove", "action", "data", "transform", "request"]
      },
      "decision": {
        "type": "string",
        "enum": ["upload", "keep", "ignore"],
        "optional": true
      },
      "allow": {
        "type": "boolean",
        "optional": true
      },
      "action": {
        "type": "string",
        "optional": true
      },
      "data": {
        "type": "ComputedValue",
        "optional": true
      },
      "skip": {
        "type": "boolean",
        "optional": true
      },
      "transform": {
        "type": "UploadFileTransform",
        "optional": true
      },
      "requestPlan": {
        "type": "UploadRequestPlan",
        "optional": true
      }
    },
    "UploadFileTransform": {
      "url": {
        "type": "string"
      },
      "headers": {
        "type": "map:string"
      },
      "withCredentials": {
        "type": "boolean"
      },
      "file": {
        "type": "UploadTransformFileInfo",
        "optional": true
      }
    },
    "UploadTransformFileInfo": {
      "name": {
        "type": "string"
      },
      "type": {
        "type": "string"
      },
      "lastModified": {
        "type": "ComputedValue",
        "optional": true
      }
    },
    "UploadRequestPlan": {
      "mode": {
        "type": "string",
        "enum": ["default", "stream"]
      },
      "source": {
        "type": "UploadRequestStreamSource",
        "optional": true
      },
      "defaultOptions": {
        "type": "UploadDefaultRequestOptions",
        "optional": true
      }
    },
    "UploadDefaultRequestOptions": {
      "action": {
        "type": "ComputedValue",
        "optional": true
      },
      "filename": {
        "type": "ComputedValue",
        "optional": true
      },
      "method": {
        "type": "ComputedValue",
        "optional": true
      },
      "data": {
        "type": "ComputedValue",
        "optional": true
      },
      "headers": {
        "type": "ComputedValue",
        "optional": true
      },
      "withCredentials": {
        "type": "ComputedValue",
        "optional": true
      }
    },
    "UploadRequestStreamSource": {
      "url": {
        "type": "string"
      },
      "headers": {
        "type": "map:string"
      },
      "withCredentials": {
        "type": "boolean"
      }
    },
    "UploadRequestFrame": {
      "type": {
        "type": "string",
        "enum": ["progress", "success", "error"]
      },
      "percent": {
        "type": "ComputedValue",
        "optional": true
      },
      "body": {
        "type": "ComputedValue",
        "optional": true
      },
      "error": {
        "type": "ComputedValue",
        "optional": true
      }
    },
    "UploadPreviewFileSource": {
      "url": {
        "type": "string"
      },
      "headers": {
        "type": "map:string"
      },
      "withCredentials": {
        "type": "boolean"
      }
    },
    "TableSticky": {
      "enabled": {
        "type": "boolean"
      },
      "offsetHeader": {
        "type": "number",
        "optional": true
      },
      "offsetSummary": {
        "type": "number",
        "optional": true
      },
      "offsetScroll": {
        "type": "number",
        "optional": true
      },
      "container": {
        "type": "ContainerTarget",
        "optional": true
      }
    },
    "TableNativeProps": {
      "attrs": {
        "type": "map:json"
      },
      "className": {
        "type": "string"
      },
      "style": {
        "type": "SemanticStyle",
        "optional": true
      },
      "events": {
        "type": "[]DOMListener"
      },
      "onClick": {
        "type": "Binding",
        "optional": true
      },
      "colSpan": {
        "type": "number",
        "optional": true
      },
      "rowSpan": {
        "type": "number",
        "optional": true
      }
    },
    "TableBodyProps": {
      "row": {
        "type": "json"
      },
      "rowClassName": {
        "type": "string"
      },
      "props": {
        "type": "TableNativeProps"
      },
      "cells": {
        "type": "[]TableCellProps"
      },
      "index": {
        "type": "integer"
      }
    },
    "TableCellProps": {
      "column": {
        "type": "string"
      },
      "props": {
        "type": "TableNativeProps"
      }
    },
    "TableHeaderProps": {
      "index": {
        "type": "integer"
      },
      "props": {
        "type": "TableNativeProps"
      },
      "cells": {
        "type": "[]TableCellProps"
      }
    },
    "TableElementProps": {
      "dynamicRows": {
        "type": "boolean"
      },
      "onRow": {
        "type": "boolean"
      },
      "rowClassCallback": {
        "type": "boolean"
      },
      "rowClassName": {
        "type": "string"
      },
      "onHeaderRow": {
        "type": "boolean"
      },
      "body": {
        "type": "[]TableBodyProps"
      },
      "header": {
        "type": "[]TableHeaderProps"
      }
    },
    "TableRead": {
      "destination": {
        "type": "string"
      },
      "result": {
        "type": "Codec"
      }
    },
    "TableSelectionItem": {
      "key": {
        "type": "string"
      },
      "action": {
        "type": "string",
        "enum": ["", "all", "invert", "none"]
      },
      "source": {
        "type": "string",
        "optional": true
      },
      "onSelect": {
        "type": "Binding",
        "optional": true
      }
    },
    "TableVirtualContext": {
      "scrollTop": {
        "type": "number"
      },
      "scrollLeft": {
        "type": "number"
      },
      "heights": {
        "type": "[]TableVirtualHeight"
      },
      "fillerHeight": {
        "type": "number",
        "optional": true
      },
      "holderWidth": {
        "type": "number",
        "optional": true
      },
      "holderHeight": {
        "type": "number",
        "optional": true
      },
      "componentWidth": {
        "type": "number",
        "optional": true
      }
    },
    "TableVirtualHeight": {
      "key": {
        "type": "json"
      },
      "height": {
        "type": "number"
      }
    },
    "TableVirtualFrame": {
      "start": {
        "type": "integer"
      },
      "end": {
        "type": "integer"
      },
      "offset": {
        "type": "number",
        "optional": true
      },
      "rows": {
        "type": "[]json"
      },
      "extra": {
        "type": "[]json"
      }
    },
    "TableFilterDropdownProps": {
      "open": {
        "type": "boolean",
        "optional": true
      },
      "binding": {
        "type": "ValueBinding",
        "optional": true
      },
      "onOpenChange": {
        "type": "Binding",
        "optional": true
      }
    },
    "TableFilterControl": {
      "textBinding": {
        "type": "ValueBinding",
        "optional": true
      },
      "column": {
        "type": "string"
      },
      "action": {
        "type": "string",
        "enum": ["keys", "confirm", "clear", "close"]
      },
      "keys": {
        "type": "[]json",
        "optional": true,
        "preserveEmpty": true
      },
      "closeDropdown": {
        "type": "boolean",
        "optional": true
      },
      "confirm": {
        "type": "boolean",
        "optional": true
      }
    }
  }
} as const;
export type AffixConfig = {
events: (DOMListener)[];
hashClass: string;
offsetBottom?: number;
offsetBottomBinding?: ValueBinding;
offsetTop?: number;
offsetTopBinding?: ValueBinding;
onChange?: Binding;
rootClass: string;
semantics: (SemanticState)[];
target?: ContainerTarget;
zeroRuntime: boolean;
};
export function parseAffixConfig(value: unknown): AffixConfig { validate(definitions.types, "AffixConfig", value); return value as AffixConfig; }
export type AlertCloseDefaults = {
attrs: Record<string,string>;
icon?: ContentNode;
};
export function parseAlertCloseDefaults(value: unknown): AlertCloseDefaults { validate(definitions.types, "AlertCloseDefaults", value); return value as AlertCloseDefaults; }
export type AlertConfig = {
afterClose?: Binding;
closable: boolean;
closeDisabled: boolean;
closeEvents: (DOMListener)[];
events: (DOMListener)[];
iconPrefix: string;
onClose?: Binding;
semantics: (SemanticState)[];
warnings?: (DevWarning)[];
};
export function parseAlertConfig(value: unknown): AlertConfig { validate(definitions.types, "AlertConfig", value); return value as AlertConfig; }
export type AlertDefaults = {
closable?: boolean;
close?: AlertCloseDefaults;
closeIcon?: ContentNode;
errorIcon?: ContentNode;
infoIcon?: ContentNode;
semantic: SemanticDefaults;
successIcon?: ContentNode;
variant: string;
warningIcon?: ContentNode;
};
export function parseAlertDefaults(value: unknown): AlertDefaults { validate(definitions.types, "AlertDefaults", value); return value as AlertDefaults; }
export type AnchorClickOptions = {
preventDefault: boolean;
stopPropagation: boolean;
};
export function parseAnchorClickOptions(value: unknown): AnchorClickOptions { validate(definitions.types, "AnchorClickOptions", value); return value as AnchorClickOptions; }
export type AnchorConfig = {
affix: boolean;
bounds?: number;
callerClass: string;
clickOptions: AnchorClickOptions;
direction: "vertical" | "horizontal";
getCurrentAnchor?: Expression;
hashClass: string;
offsetTop?: number;
onChange?: Binding;
onClick?: Binding;
semantics: (SemanticState)[];
target?: ContainerTarget;
targetOffset?: number;
warnings?: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseAnchorConfig(value: unknown): AnchorConfig { validate(definitions.types, "AnchorConfig", value); return value as AnchorConfig; }
export type AnchorContext = {
direction: "vertical" | "horizontal";
owner: string;
semantics: SemanticState;
};
export function parseAnchorContext(value: unknown): AnchorContext { validate(definitions.types, "AnchorContext", value); return value as AnchorContext; }
export type AnchorLinkConfig = {
href: string;
owner?: string;
prefix: string;
replace: boolean;
targetOffset?: number;
title: ComputedValue;
warnings?: (DevWarning)[];
};
export function parseAnchorLinkConfig(value: unknown): AnchorLinkConfig { validate(definitions.types, "AnchorLinkConfig", value); return value as AnchorLinkConfig; }
export type AppConfig = {
hashClass: string;
rootPrefix: string;
zeroRuntime: boolean;
};
export function parseAppConfig(value: unknown): AppConfig { validate(definitions.types, "AppConfig", value); return value as AppConfig; }
export type AppContext = {
id: string;
message: string;
messageConfig: ComputedValue;
modal: string;
notification: string;
notificationConfig: ComputedValue;
};
export function parseAppContext(value: unknown): AppContext { validate(definitions.types, "AppContext", value); return value as AppContext; }
export type AppDefaults = {
class?: string;
style?: Record<string,string>;
};
export function parseAppDefaults(value: unknown): AppDefaults { validate(definitions.types, "AppDefaults", value); return value as AppDefaults; }
export type Asset = {
sha256: string;
url: string;
};
export function parseAsset(value: unknown): Asset { validate(definitions.types, "Asset", value); return value as Asset; }
export type AsyncContent = {
binding: Binding;
slot: string;
};
export function parseAsyncContent(value: unknown): AsyncContent { validate(definitions.types, "AsyncContent", value); return value as AsyncContent; }
export type AutoCompleteDefaults = {
allowClear?: SelectClearSpec;
};
export function parseAutoCompleteDefaults(value: unknown): AutoCompleteDefaults { validate(definitions.types, "AutoCompleteDefaults", value); return value as AutoCompleteDefaults; }
export type AvatarConfig = {
baseClass: string;
context?: AvatarContext;
events: (DOMListener)[];
gap: number;
gapBinding?: ValueBinding;
hasChildren: boolean;
hasIcon: boolean;
iconPrefix: string;
kind: "avatar" | "group";
onClick?: Binding;
onError?: Binding;
preserveImage: boolean;
preserveImageWhen?: Condition;
rootPrefix: string;
shape: string;
size?: AvatarSize;
src: string;
srcBinding?: ValueBinding;
srcIdentity: string;
srcKind: "absent" | "url" | "element" | "other";
srcSet: string;
srcSetBinding?: ValueBinding;
srcSetPresent: boolean;
srcTruthy: boolean;
styles: (SemanticStyle)[];
textBinding?: ValueBinding;
warnings: (DevWarning)[];
};
export function parseAvatarConfig(value: unknown): AvatarConfig { validate(definitions.types, "AvatarConfig", value); return value as AvatarConfig; }
export type AvatarContext = {
owner: string;
shape: string;
size?: AvatarSize;
};
export function parseAvatarContext(value: unknown): AvatarContext { validate(definitions.types, "AvatarContext", value); return value as AvatarContext; }
export type AvatarSize = {
kind: "preset" | "number" | "responsive";
number?: number;
preset?: string;
values?: Record<string,number>;
};
export function parseAvatarSize(value: unknown): AvatarSize { validate(definitions.types, "AvatarSize", value); return value as AvatarSize; }
export type BackTopConfig = {
childRef: boolean;
duration: number;
events: (DOMListener)[];
hashClass: string;
iconPrefix: string;
onClick?: Binding;
rootPrefix: string;
semantics: (SemanticState)[];
target?: ContainerTarget;
visibilityHeight: number;
warnings: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseBackTopConfig(value: unknown): BackTopConfig { validate(definitions.types, "BackTopConfig", value); return value as BackTopConfig; }
export type BadgeConfig = {
antPrefix: string;
binding?: ValueBinding;
color?: string;
count: BadgeValue;
customRoot: boolean;
customStyle: Record<string,string>;
dot: boolean;
dotBinding?: ValueBinding;
events: (DOMListener)[];
hasChildren: boolean;
iconPrefix: string;
kind: "badge" | "ribbon";
overflowCount: number;
placement: string;
scrollPrefix: string;
semantics: (SemanticState)[];
showZero: boolean;
size: string;
status?: string;
text: BadgeValue;
textBinding?: ValueBinding;
title: BadgeValue;
warnings: (DevWarning)[];
zeroBinding?: ValueBinding;
};
export function parseBadgeConfig(value: unknown): BadgeConfig { validate(definitions.types, "BadgeConfig", value); return value as BadgeConfig; }
export type BadgeValue = {
boolean?: boolean;
kind: "undefined" | "null" | "bool" | "number" | "text" | "content";
number?: number;
text?: string;
};
export function parseBadgeValue(value: unknown): BadgeValue { validate(definitions.types, "BadgeValue", value); return value as BadgeValue; }
export type Binding = {
commands: (Command)[];
kind: "local" | "mutation" | "query" | "validation";
path?: string;
schema?: string;
targets?: (string)[];
};
export function parseBinding(value: unknown): Binding { validate(definitions.types, "Binding", value); return value as Binding; }
export type BorderBeamConfig = {
callerClass: string;
fixedInsets?: (number)[];
hashClass: string;
inset?: string;
prefix: string;
rootPrefix: string;
semantics: (SemanticState)[];
singleChild: boolean;
warnings?: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseBorderBeamConfig(value: unknown): BorderBeamConfig { validate(definitions.types, "BorderBeamConfig", value); return value as BorderBeamConfig; }
export type BreadcrumbConfig = {
events: (DOMListener)[];
hashClass: string;
iconPrefix: string;
rootPrefix: string;
rtl: boolean;
semantics: (SemanticState)[];
targets: (BreadcrumbTarget)[];
warnings: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseBreadcrumbConfig(value: unknown): BreadcrumbConfig { validate(definitions.types, "BreadcrumbConfig", value); return value as BreadcrumbConfig; }
export type BreadcrumbDefaults = {
dropdownIcon?: ContentNode;
semantic: SemanticDefaults;
separator?: ContentNode;
};
export function parseBreadcrumbDefaults(value: unknown): BreadcrumbDefaults { validate(definitions.types, "BreadcrumbDefaults", value); return value as BreadcrumbDefaults; }
export type BreadcrumbTarget = {
events: (DOMListener)[];
id: string;
};
export function parseBreadcrumbTarget(value: unknown): BreadcrumbTarget { validate(definitions.types, "BreadcrumbTarget", value); return value as BreadcrumbTarget; }
export type ButtonConfig = {
compactStyle?: boolean;
delay: number;
disabled: boolean;
disabledWhen?: Condition;
events: (DOMListener)[];
href?: string;
loading: boolean;
loadingWhen?: Condition;
onClick?: Binding;
searchAppearances?: (ButtonSearchAppearance)[];
searchVariants?: (string)[];
semantics?: (SemanticState)[];
transientDisabled?: boolean;
transientLoading: boolean;
};
export function parseButtonConfig(value: unknown): ButtonConfig { validate(definitions.types, "ButtonConfig", value); return value as ButtonConfig; }
export type ButtonDefaults = {
autoInsertSpace?: boolean;
color: "" | "default" | "primary" | "danger" | "blue" | "purple" | "cyan" | "green" | "magenta" | "pink" | "red" | "orange" | "yellow" | "volcano" | "geekblue" | "gold" | "lime";
loadingIcon?: ContentNode;
semantic: SemanticDefaults;
shape: "" | "default" | "square" | "circle" | "round";
variant: "" | "solid" | "outlined" | "dashed" | "filled" | "text" | "link";
};
export function parseButtonDefaults(value: unknown): ButtonDefaults { validate(definitions.types, "ButtonDefaults", value); return value as ButtonDefaults; }
export type ButtonSearchAppearance = {
color: string;
searchVariant: string;
variant: "solid" | "outlined" | "dashed" | "filled" | "text" | "link";
};
export function parseButtonSearchAppearance(value: unknown): ButtonSearchAppearance { validate(definitions.types, "ButtonSearchAppearance", value); return value as ButtonSearchAppearance; }
export type CSSVarConfig = {
key?: string;
prefix?: string;
};
export function parseCSSVarConfig(value: unknown): CSSVarConfig { validate(definitions.types, "CSSVarConfig", value); return value as CSSVarConfig; }
export type CalendarCellSource = {
full: boolean;
key: string;
mode: "month" | "year";
source: string;
};
export function parseCalendarCellSource(value: unknown): CalendarCellSource { validate(definitions.types, "CalendarCellSource", value); return value as CalendarCellSource; }
export type CalendarConfig = {
binding?: ValueBinding;
callerClass: string;
cells: (CalendarCellSource)[];
clock: DateClock;
clockValue?: boolean;
controlled: boolean;
customHeader: boolean;
disabledDate?: Expression;
disabledDates?: (CalendarDisabledDate)[];
fullscreen: boolean;
hashClass: string;
iconPrefix: string;
locale: LocaleSpec;
mode: "month" | "year";
modeBinding?: ValueBinding;
modeControlled: boolean;
now: DateValue;
onChange?: Binding;
onPanelChange?: Binding;
onSelect?: Binding;
renderer?: CalendarRenderer;
rootClass: string;
rootPrefix: string;
rtl: boolean;
semantics: (SemanticState)[];
showWeek: boolean;
validRange?: (DateValue)[];
value: DateValue;
zeroRuntime: boolean;
};
export function parseCalendarConfig(value: unknown): CalendarConfig { validate(definitions.types, "CalendarConfig", value); return value as CalendarConfig; }
export type CalendarControl = {
action: "change" | "mode";
mode?: "month" | "year";
value?: DateValue;
};
export function parseCalendarControl(value: unknown): CalendarControl { validate(definitions.types, "CalendarControl", value); return value as CalendarControl; }
export type CalendarDisabledDate = {
disabled: boolean;
value: DateValue;
};
export function parseCalendarDisabledDate(value: unknown): CalendarDisabledDate { validate(definitions.types, "CalendarDisabledDate", value); return value as CalendarDisabledDate; }
export type CalendarRenderer = {
bank: string;
binding: Binding;
disabledDate?: boolean;
version: string;
};
export function parseCalendarRenderer(value: unknown): CalendarRenderer { validate(definitions.types, "CalendarRenderer", value); return value as CalendarRenderer; }
export type CardConfig = {
actionCount: number;
events: (DOMListener)[];
iconPrefix: string;
kind: "card" | "grid" | "meta";
rootPrefix: string;
semantics: (SemanticState)[];
variant?: "outlined" | "borderless" | "filled" | "underlined";
variantSource?: VariantSource;
warnings: (DevWarning)[];
};
export function parseCardConfig(value: unknown): CardConfig { validate(definitions.types, "CardConfig", value); return value as CardConfig; }
export type CardDefaults = {
semantic: SemanticDefaults;
variant: "" | "outlined" | "borderless";
};
export function parseCardDefaults(value: unknown): CardDefaults { validate(definitions.types, "CardDefaults", value); return value as CardDefaults; }
export type CarouselBreakpoint = {
arrows?: boolean;
centerMode?: boolean;
centerPadding?: string;
dots?: boolean;
infinite?: boolean;
maxWidth: number;
slidesToScroll?: number;
slidesToShow?: number;
unslick?: boolean;
};
export function parseCarouselBreakpoint(value: unknown): CarouselBreakpoint { validate(definitions.types, "CarouselBreakpoint", value); return value as CarouselBreakpoint; }
export type CarouselConfig = {
asNavFor?: string;
callerClass: string;
dotDuration: boolean;
dotPlacement: "top" | "bottom" | "start" | "end";
dotPlacementBinding?: ValueBinding;
dots: boolean;
dotsClass: string;
events: (DOMListener)[];
hashClass: string;
innerStyle: SemanticStyle;
nextLabel: string;
onAfterChange?: Binding;
onBeforeChange?: Binding;
onEdge?: Binding;
onInit?: Binding;
onLazyLoad?: Binding;
onLazyLoadError?: Binding;
onReInit?: Binding;
onSwipe?: Binding;
onSwipeEnd?: Binding;
prevLabel: string;
responsive?: (CarouselBreakpoint)[];
rootClass: string;
rootPrefix: string;
settings: CarouselSettings;
slides: (CarouselSlide)[];
warnings?: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseCarouselConfig(value: unknown): CarouselConfig { validate(definitions.types, "CarouselConfig", value); return value as CarouselConfig; }
export type CarouselControl = {
action: "next" | "prev" | "goTo" | "autoPlay" | "play" | "pause";
dontAnimate?: boolean;
playType?: "update" | "leave" | "blur";
slide?: number;
};
export function parseCarouselControl(value: unknown): CarouselControl { validate(definitions.types, "CarouselControl", value); return value as CarouselControl; }
export type CarouselSettings = {
accessibility: boolean;
adaptiveHeight: boolean;
arrows: boolean;
autoplay: boolean;
autoplaySpeed: number;
centerMode?: boolean;
centerPadding?: string;
cssEase: string;
draggable: boolean;
easing: string;
edgeFriction: number;
fade: boolean;
focusOnSelect: boolean;
infinite: boolean;
initialSlide: number;
lazyLoad?: "ondemand" | "progressive";
pauseOnDotsHover: boolean;
pauseOnFocus: boolean;
pauseOnHover: boolean;
rows?: number;
rtl: boolean;
slidesPerRow?: number;
slidesToScroll: number;
slidesToShow: number;
speed: number;
swipe: boolean;
swipeToSlide: boolean;
touchMove: boolean;
touchThreshold: number;
useCSS: boolean;
useTransform: boolean;
variableWidth?: boolean;
vertical: boolean;
verticalSwiping: boolean;
waitForAnimate: boolean;
};
export function parseCarouselSettings(value: unknown): CarouselSettings { validate(definitions.types, "CarouselSettings", value); return value as CarouselSettings; }
export type CarouselSlide = {
key: string;
source: string;
style?: SemanticStyle;
width?: number;
};
export function parseCarouselSlide(value: unknown): CarouselSlide { validate(definitions.types, "CarouselSlide", value); return value as CarouselSlide; }
export type CascaderConfig = {
baseRoot: string;
binding?: ValueBinding;
callerClass: string;
changeOnSelect: boolean;
checkStrictly?: boolean;
controlled: boolean;
defaultOpen?: boolean;
defaultValue?: JSONValue;
disabled: boolean;
disabledWhen?: Condition;
expandTrigger: "click" | "hover";
fieldNames: CascaderFieldNames;
hashClass: string;
iconPrefix: string;
loadData?: Binding;
multiple: boolean;
notFoundContent?: JSONValue;
onChange?: Binding;
onClear?: Binding;
onOpenChange?: Binding;
onSearch?: Binding;
open?: boolean;
openBinding?: ValueBinding;
openControlled: boolean;
options: (JSONValue)[];
panel: boolean;
popupMatchSelectWidth?: JSONValue;
popupStyle?: Record<string,string>;
prefix: string;
renderContext?: JSONValue;
renderRest?: boolean;
renderState?: JSONValue;
renderer?: CascaderRenderer;
rootClass: string;
rootPrefix: string;
rtl: boolean;
search: CascaderSearch;
searchBinding?: ValueBinding;
searchControlled: boolean;
searchValue?: string;
selectPrefix: string;
semantics: (SemanticState)[];
showCheckedStrategy: "SHOW_PARENT" | "SHOW_CHILD";
sources: (CascaderSource)[];
value?: JSONValue;
valueCodec: Codec;
zeroRuntime: boolean;
};
export function parseCascaderConfig(value: unknown): CascaderConfig { validate(definitions.types, "CascaderConfig", value); return value as CascaderConfig; }
export type CascaderDefaults = {
allowClear?: SelectClearSpec;
clearIcon?: ContentNode;
expandIcon?: ContentNode;
loadingIcon?: ContentNode;
removeIcon?: ContentNode;
searchIcon?: ContentNode;
semantic: SemanticDefaults;
suffixIcon?: ContentNode;
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseCascaderDefaults(value: unknown): CascaderDefaults { validate(definitions.types, "CascaderDefaults", value); return value as CascaderDefaults; }
export type CascaderFieldNames = {
children: string;
label: string;
value: string;
};
export function parseCascaderFieldNames(value: unknown): CascaderFieldNames { validate(definitions.types, "CascaderFieldNames", value); return value as CascaderFieldNames; }
export type CascaderRenderer = {
bank: string;
binding: Binding;
version: string;
};
export function parseCascaderRenderer(value: unknown): CascaderRenderer { validate(definitions.types, "CascaderRenderer", value); return value as CascaderRenderer; }
export type CascaderSearch = {
autoClearSearchValue?: boolean;
enabled: boolean;
filter?: Expression;
limit?: JSONValue;
matchInputWidth?: boolean;
sort?: Expression;
};
export function parseCascaderSearch(value: unknown): CascaderSearch { validate(definitions.types, "CascaderSearch", value); return value as CascaderSearch; }
export type CascaderSource = {
key: string;
part: string;
source: string;
};
export function parseCascaderSource(value: unknown): CascaderSource { validate(definitions.types, "CascaderSource", value); return value as CascaderSource; }
export type CheckboxConfig = {
binding?: ValueBinding;
checked: boolean;
controlled: boolean;
disabled: boolean;
disabledWhen?: Condition;
events?: (DOMListener)[];
indeterminate: boolean;
indeterminateWhen?: Condition;
onChange?: Binding;
semantics?: (SemanticState)[];
};
export function parseCheckboxConfig(value: unknown): CheckboxConfig { validate(definitions.types, "CheckboxConfig", value); return value as CheckboxConfig; }
export type CheckboxGroupConfig = {
binding?: ValueBinding;
controlled: boolean;
disabled: boolean;
item: Codec;
onChange?: Binding;
semantics?: (SemanticState)[];
value: (JSONValue)[];
};
export function parseCheckboxGroupConfig(value: unknown): CheckboxGroupConfig { validate(definitions.types, "CheckboxGroupConfig", value); return value as CheckboxGroupConfig; }
export type CheckboxGroupOption = {
disabled: boolean;
events?: (DOMListener)[];
indeterminate: boolean;
onChange?: Binding;
semantics?: (SemanticState)[];
value: JSONValue;
};
export function parseCheckboxGroupOption(value: unknown): CheckboxGroupOption { validate(definitions.types, "CheckboxGroupOption", value); return value as CheckboxGroupOption; }
export type Codec = {
additional?: Codec;
format?: "integer" | "float" | "sparse";
items?: Codec;
kind: "boolean" | "string" | "number" | "null" | "array" | "object" | "path" | "value" | "date" | "bigint" | "decimal";
length?: number;
nullable?: boolean;
properties?: Record<string,Codec>;
required?: (string)[];
};
export function parseCodec(value: unknown): Codec { validate(definitions.types, "Codec", value); return value as Codec; }
export type CollapseConfig = {
accordion: boolean;
activeKeys: (string)[];
binding?: ValueBinding;
controlled: boolean;
defaultActiveKeys: (string)[];
events: (DOMListener)[];
hashClass: string;
items: (CollapseItem)[];
onChange?: Binding;
rootPrefix: string;
rtl: boolean;
semantics: (SemanticState)[];
valueCodec?: Codec;
warnings: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseCollapseConfig(value: unknown): CollapseConfig { validate(definitions.types, "CollapseConfig", value); return value as CollapseConfig; }
export type CollapseDefaults = {
expandIcon?: ContentRef;
semantic: SemanticDefaults;
};
export function parseCollapseDefaults(value: unknown): CollapseDefaults { validate(definitions.types, "CollapseDefaults", value); return value as CollapseDefaults; }
export type CollapseItem = {
collapsible: string;
customIcon: boolean;
destroy: boolean;
events: (DOMListener)[];
forceRender: boolean;
hasExtra: boolean;
key: string;
legacy: boolean;
onItemClick?: Binding;
showArrow: boolean;
};
export function parseCollapseItem(value: unknown): CollapseItem { validate(definitions.types, "CollapseItem", value); return value as CollapseItem; }
export type ColorPickerConfig = {
allowClear: boolean;
background: string;
binding?: ValueBinding;
callerClass: string;
controlled: boolean;
defaultFormat: ComputedValue;
defaultValue: ComputedValue;
destroyOnHidden: boolean;
disabled: boolean;
disabledAlpha: boolean;
disabledFormat: boolean;
disabledWhen?: Condition;
format: ComputedValue;
formatControlled: boolean;
hashClass: string;
iconPrefix: string;
locale: Record<string,JSONValue>;
mode: (string)[];
onChange?: Binding;
onChangeComplete?: Binding;
onClear?: Binding;
onFormatChange?: Binding;
onOpenChange?: Binding;
open: boolean;
openBinding?: ValueBinding;
openControlled: boolean;
popoverId: string;
prefix: string;
presets?: (ColorPickerPreset)[];
renderContext?: JSONValue;
renderState?: JSONValue;
renderer?: ColorPickerRenderer;
rootClass: string;
rootPrefix: string;
rtl: boolean;
semantics: (SemanticState)[];
showText: boolean;
size: string;
triggerId: string;
value: ComputedValue;
valueCodec: Codec;
warnings?: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseColorPickerConfig(value: unknown): ColorPickerConfig { validate(definitions.types, "ColorPickerConfig", value); return value as ColorPickerConfig; }
export type ColorPickerDefaults = {
arrow?: boolean;
pointAtCenter?: boolean;
semantic: SemanticDefaults;
};
export function parseColorPickerDefaults(value: unknown): ColorPickerDefaults { validate(definitions.types, "ColorPickerDefaults", value); return value as ColorPickerDefaults; }
export type ColorPickerPreset = {
colors: (ComputedValue)[];
defaultOpen?: boolean;
key: JSONValue;
labelSource: string;
};
export function parseColorPickerPreset(value: unknown): ColorPickerPreset { validate(definitions.types, "ColorPickerPreset", value); return value as ColorPickerPreset; }
export type ColorPickerRenderer = {
bank: string;
binding: Binding;
version: string;
};
export function parseColorPickerRenderer(value: unknown): ColorPickerRenderer { validate(definitions.types, "ColorPickerRenderer", value); return value as ColorPickerRenderer; }
export type Command = {
data: JSONValue;
target: string;
type: "model.set" | "model.update" | "event.after" | "model.toggle" | "component.focus" | "theme.set" | "theme.token" | "theme.apply" | "model.patch" | "form.reset" | "form.submit" | "form.list" | "form.sync" | "form.fields" | "form.scroll" | "form.focus" | "form.read" | "form.validate" | "form.reset-state" | "form.change" | "form.instance" | "component.blur" | "wave.set" | "tooltip.align" | "config.variant" | "form.variant" | "input.control" | "input.otp-control" | "affix.position" | "pagination.resize" | "select.control" | "tree.scroll" | "notification.open" | "notification.destroy" | "notification.config" | "notification.render" | "transfer.control" | "carousel.control" | "calendar.control" | "datepicker.control" | "listy.scroll" | "message.open" | "message.destroy" | "message.config" | "message.render" | "modal.service.open" | "modal.service.destroy" | "modal.service.render" | "upload.control" | "upload.read" | "upload.render" | "upload.process" | "table.control" | "table.filter" | "table.read";
};
export function parseCommand(value: unknown): Command { validate(definitions.types, "Command", value); return value as Command; }
export type CompactContext = {
first: boolean;
last: boolean;
orientation: "horizontal" | "vertical";
size: "small" | "medium" | "middle" | "large";
};
export function parseCompactContext(value: unknown): CompactContext { validate(definitions.types, "CompactContext", value); return value as CompactContext; }
export type ComponentAlgorithm = {
mode: "off" | "inherit" | "custom";
names: (string)[];
};
export function parseComponentAlgorithm(value: unknown): ComponentAlgorithm { validate(definitions.types, "ComponentAlgorithm", value); return value as ComponentAlgorithm; }
export type ComponentThemeSpec = {
algorithm?: ComponentAlgorithm;
token?: Record<string,JSONValue>;
};
export function parseComponentThemeSpec(value: unknown): ComponentThemeSpec { validate(definitions.types, "ComponentThemeSpec", value); return value as ComponentThemeSpec; }
export type ComputedArray = {
items: Record<string,ComputedValue>;
length: number;
};
export function parseComputedArray(value: unknown): ComputedArray { validate(definitions.types, "ComputedArray", value); return value as ComputedArray; }
export type ComputedObject = {
fields: Record<string,ComputedValue>;
};
export function parseComputedObject(value: unknown): ComputedObject { validate(definitions.types, "ComputedObject", value); return value as ComputedObject; }
export type ComputedValue = {
array?: ComputedArray;
kind: "undefined" | "null" | "boolean" | "string" | "number" | "array" | "object";
number?: string;
object?: ComputedObject;
scalar?: JSONValue;
};
export function parseComputedValue(value: unknown): ComputedValue { validate(definitions.types, "ComputedValue", value); return value as ComputedValue; }
export type Condition = {
args?: (Condition)[];
model?: string;
op: "ref" | "not" | "eq" | "and" | "or";
value?: JSONValue;
};
export function parseCondition(value: unknown): Condition { validate(definitions.types, "Condition", value); return value as Condition; }
export type ConfigEmptyContent = {
component: string;
content: ContentNode;
};
export function parseConfigEmptyContent(value: unknown): ConfigEmptyContent { validate(definitions.types, "ConfigEmptyContent", value); return value as ConfigEmptyContent; }
export type ConfigResolved = {
affix?: LayoutDefaults;
alert?: AlertDefaults;
anchor?: SemanticDefaults;
app?: AppDefaults;
autoComplete?: AutoCompleteDefaults;
avatar?: LayoutDefaults;
badge?: SemanticDefaults;
borderBeam?: SemanticDefaults;
breadcrumb?: BreadcrumbDefaults;
button?: ButtonDefaults;
calendar?: SemanticDefaults;
card?: CardDefaults;
cardMeta?: SemanticDefaults;
carousel?: LayoutDefaults;
cascader?: CascaderDefaults;
checkbox?: SemanticDefaults;
collapse?: CollapseDefaults;
colorPicker?: ColorPickerDefaults;
datePicker?: DatePickerDefaults;
descriptions?: SemanticDefaults;
direction: "ltr" | "rtl";
disabled: boolean;
divider?: SemanticDefaults;
dividerVariant?: "solid" | "dashed" | "dotted";
drawer?: DrawerDefaults;
dropdown?: SemanticDefaults;
empty?: EmptyDefaults;
flex?: FlexDefaults;
floatButton?: FloatButtonDefaults;
floatButtonGroup?: FloatButtonGroupDefaults;
formMessages?: FormMessages;
formPresentation?: FormPresentationDefaults;
formProvider?: string;
formScroll?: FormScroll;
iconPrefixCls: string;
image?: ImageDefaults;
input?: InputDefaults;
inputNumber?: InputNumberDefaults;
inputPassword?: InputPasswordDefaults;
inputSearch?: InputSearchDefaults;
layout?: LayoutDefaults;
list?: ListDefaults;
listy?: SemanticDefaults;
locale: LocaleSpec;
masonry?: SemanticDefaults;
mentions?: MentionsDefaults;
menu?: MenuDefaults;
message?: SemanticDefaults;
modal?: ModalDefaults;
notification?: NotificationDefaults;
otp?: OTPDefaults;
pagination?: PaginationDefaults;
popconfirm?: PopconfirmDefaults;
popover?: PopoverDefaults;
popupContainer?: string;
popupMatchSelectWidth?: JSONValue;
popupOverflow?: "viewport" | "scroll";
prefixCls: string;
progress?: SemanticDefaults;
qrcode?: SemanticDefaults;
radio?: SemanticDefaults;
rangePicker?: RangePickerDefaults;
rate?: SemanticDefaults;
renderEmpty?: (ConfigEmptyContent)[];
renderMode?: "auto" | "browser" | "server";
result?: SemanticDefaults;
ribbon?: SemanticDefaults;
segmented?: SemanticDefaults;
select?: SelectDefaults;
size: "small" | "medium" | "middle" | "large";
skeleton?: SemanticDefaults;
slider?: SemanticDefaults;
space?: SpaceDefaults;
spin?: SpinDefaults;
splitter?: SemanticDefaults;
statistic?: SemanticDefaults;
steps?: SemanticDefaults;
stepsVariant?: "filled" | "outlined";
switch?: SemanticDefaults;
table?: TableDefaults;
tabs?: TabsDefaults;
tag?: TagDefaults;
targetContainer?: ContainerTarget;
textArea?: InputDefaults;
timePicker?: DatePickerDefaults;
timeline?: SemanticDefaults;
timelineVariant?: "filled" | "outlined";
tooltip?: TooltipDefaults;
tour?: TourDefaults;
transfer?: TransferDefaults;
tree?: SemanticDefaults;
treeSelect?: TreeSelectDefaults;
typography?: SemanticDefaults;
upload?: UploadDefaults;
variant?: "outlined" | "borderless" | "filled" | "underlined";
virtual?: boolean;
warning?: WarningConfig;
watermark?: SemanticDefaults;
wave?: WaveConfig;
};
export function parseConfigResolved(value: unknown): ConfigResolved { validate(definitions.types, "ConfigResolved", value); return value as ConfigResolved; }
export type ConfigSpec = {
affix?: LayoutDefaults;
alert?: AlertDefaults;
anchor?: SemanticDefaults;
app?: AppDefaults;
autoComplete?: AutoCompleteDefaults;
avatar?: LayoutDefaults;
badge?: SemanticDefaults;
borderBeam?: SemanticDefaults;
breadcrumb?: BreadcrumbDefaults;
button?: ButtonDefaults;
calendar?: SemanticDefaults;
card?: CardDefaults;
cardMeta?: SemanticDefaults;
carousel?: LayoutDefaults;
cascader?: CascaderDefaults;
checkbox?: SemanticDefaults;
collapse?: CollapseDefaults;
colorPicker?: ColorPickerDefaults;
datePicker?: DatePickerDefaults;
descriptions?: SemanticDefaults;
direction?: "ltr" | "rtl";
disabled?: boolean;
divider?: SemanticDefaults;
dividerVariant?: "solid" | "dashed" | "dotted";
drawer?: DrawerDefaults;
dropdown?: SemanticDefaults;
empty?: EmptyDefaults;
flex?: FlexDefaults;
floatButton?: FloatButtonDefaults;
floatButtonGroup?: FloatButtonGroupDefaults;
formMessages?: FormMessages;
formPresentation?: FormPresentationDefaults;
formProvider?: string;
formScroll?: FormScroll;
iconPrefixCls?: string;
image?: ImageDefaults;
input?: InputDefaults;
inputNumber?: InputNumberDefaults;
inputPassword?: InputPasswordDefaults;
inputSearch?: InputSearchDefaults;
layout?: LayoutDefaults;
list?: ListDefaults;
listy?: SemanticDefaults;
locale?: LocaleSpec;
masonry?: SemanticDefaults;
mentions?: MentionsDefaults;
menu?: MenuDefaults;
message?: SemanticDefaults;
modal?: ModalDefaults;
notification?: NotificationDefaults;
otp?: OTPDefaults;
pagination?: PaginationDefaults;
popconfirm?: PopconfirmDefaults;
popover?: PopoverDefaults;
popupContainer?: string;
popupMatchSelectWidth?: JSONValue;
popupOverflow?: "viewport" | "scroll";
prefixCls?: string;
progress?: SemanticDefaults;
qrcode?: SemanticDefaults;
radio?: SemanticDefaults;
rangePicker?: RangePickerDefaults;
rate?: SemanticDefaults;
renderEmpty?: (ConfigEmptyContent)[];
renderMode?: "auto" | "browser" | "server";
result?: SemanticDefaults;
ribbon?: SemanticDefaults;
segmented?: SemanticDefaults;
select?: SelectDefaults;
size?: "small" | "medium" | "middle" | "large";
skeleton?: SemanticDefaults;
slider?: SemanticDefaults;
space?: SpaceDefaults;
spin?: SpinDefaults;
splitter?: SemanticDefaults;
statistic?: SemanticDefaults;
steps?: SemanticDefaults;
stepsVariant?: "filled" | "outlined";
switch?: SemanticDefaults;
table?: TableDefaults;
tabs?: TabsDefaults;
tag?: TagDefaults;
targetContainer?: ContainerTarget;
textArea?: InputDefaults;
timePicker?: DatePickerDefaults;
timeline?: SemanticDefaults;
timelineVariant?: "filled" | "outlined";
tooltip?: TooltipDefaults;
tour?: TourDefaults;
transfer?: TransferDefaults;
tree?: SemanticDefaults;
treeSelect?: TreeSelectDefaults;
typography?: SemanticDefaults;
upload?: UploadDefaults;
variant?: "outlined" | "borderless" | "filled" | "underlined";
virtual?: boolean;
warning?: WarningConfig;
watermark?: SemanticDefaults;
wave?: WaveConfig;
};
export function parseConfigSpec(value: unknown): ConfigSpec { validate(definitions.types, "ConfigSpec", value); return value as ConfigSpec; }
export type ContainerTarget = {
id?: string;
kind: "window" | "element" | "null" | "frame-document";
};
export function parseContainerTarget(value: unknown): ContainerTarget { validate(definitions.types, "ContainerTarget", value); return value as ContainerTarget; }
export type ContentNode = {
boolean?: boolean;
kind: "undefined" | "null" | "bool" | "text" | "number" | "ref" | "builtin";
number?: number;
ref?: ContentRef;
text?: string;
};
export function parseContentNode(value: unknown): ContentNode { validate(definitions.types, "ContentNode", value); return value as ContentNode; }
export type ContentRef = {
name: string;
registry: string;
};
export function parseContentRef(value: unknown): ContentRef { validate(definitions.types, "ContentRef", value); return value as ContentRef; }
export type ContentRuntime = {
names: (string)[];
roots?: (string)[];
stamp: string;
};
export function parseContentRuntime(value: unknown): ContentRuntime { validate(definitions.types, "ContentRuntime", value); return value as ContentRuntime; }
export type DOMListener = {
binding: Binding;
capture: boolean;
passive: boolean;
preventDefault: boolean;
stopPropagation: boolean;
type: string;
};
export function parseDOMListener(value: unknown): DOMListener { validate(definitions.types, "DOMListener", value); return value as DOMListener; }
export type DateCivil = {
day: number;
hour?: number;
millisecond?: number;
minute?: number;
month: number;
second?: number;
year: number;
};
export function parseDateCivil(value: unknown): DateCivil { validate(definitions.types, "DateCivil", value); return value as DateCivil; }
export type DateClock = {
domain: "utc" | "fixed-offset" | "snapshot" | "browser" | "zone";
offsetSeconds: number;
zone?: string;
};
export function parseDateClock(value: unknown): DateClock { validate(definitions.types, "DateClock", value); return value as DateClock; }
export type DatePickerCellSource = {
key: string;
mode: "date" | "month" | "year" | "decade" | "quarter" | "week";
source: string;
};
export function parseDatePickerCellSource(value: unknown): DatePickerCellSource { validate(definitions.types, "DatePickerCellSource", value); return value as DatePickerCellSource; }
export type DatePickerConfig = {
activeIndex?: number;
allowClear: boolean;
allowEmpty?: (boolean)[];
autoComplete: string;
autoFocus: boolean;
binding?: ValueBinding;
callerClass: string;
cells: (DatePickerCellSource)[];
clock: DateClock;
clockCursors?: (boolean)[];
container?: string;
containerFallback?: string;
controlled: boolean;
defaultPickerValue?: DateValue;
disabled: boolean;
disabledDate?: Expression;
disabledDates?: (DatePickerDisabledDate)[];
disabledPair?: (boolean)[];
disabledWhen?: Condition;
formatItems?: (DatePickerFormat)[];
formatMask?: boolean;
formats: (string)[];
hasFeedback: boolean;
hashClass: string;
iconPrefix: string;
inputReadOnly: boolean;
locale: LocaleSpec;
maxDate?: DateValue;
maxTagCount?: JSONValue;
minDate?: DateValue;
mode?: "date" | "month" | "year" | "decade" | "time" | "quarter" | "week";
modeBinding?: ValueBinding;
modeControlled: boolean;
multiple?: boolean;
name?: string;
needConfirm: boolean;
now: DateValue;
onBlur?: Binding;
onCalendarChange?: Binding;
onChange?: Binding;
onClear?: Binding;
onFocus?: Binding;
onOk?: Binding;
onOpenChange?: Binding;
onPanelChange?: Binding;
onPickerValueChange?: Binding;
onSelect?: Binding;
open: boolean;
openBinding?: ValueBinding;
openControlled: boolean;
order?: boolean;
picker: "date" | "time" | "month" | "quarter" | "year" | "week";
pickerValue?: DateValue;
pickerValueBinding?: ValueBinding;
pickerValueControlled: boolean;
placeholder: string;
placement: "bottomLeft" | "bottomRight" | "topLeft" | "topRight";
placementBinding?: ValueBinding;
prefixCls: string;
preserveInvalidOnBlur: boolean;
presets?: (DatePickerPreset)[];
previewValue?: boolean;
range?: boolean;
rangeDefaultOpenValues?: JSONValue;
rangeDefaultPickerValues?: JSONValue;
rangeInputIds?: (string)[];
rangeModes?: (string)[];
rangePickerValues?: (DateValue)[];
rangePlaceholders?: (string)[];
rangeRenderContext?: DatePickerRangeRenderContext;
rangeValues?: JSONValue;
renderer?: DatePickerRenderer;
required: boolean;
rootClass: string;
rootPrefix: string;
rtl: boolean;
semantics: (SemanticState)[];
showNow?: boolean;
showTime?: DatePickerTimeOptions;
showWeek?: boolean;
size: "small" | "middle" | "large" | "";
sizeBinding?: ValueBinding;
status: "" | "warning" | "error" | "success" | "validating";
tags?: (DatePickerTagSource)[];
time?: DatePickerTimeOptions;
timeCells?: (DatePickerTimeCellSource)[];
value?: DateValue;
valueKind: "date-only" | "local-datetime" | "offset-datetime" | "zoned-instant";
valueKindExplicit: boolean;
valueOffsetExplicit: boolean;
valueOffsetSeconds: number;
valueZone?: string;
values?: JSONValue;
variant: "outlined" | "borderless" | "filled" | "underlined";
variantSource?: VariantSource;
zeroRuntime: boolean;
};
export function parseDatePickerConfig(value: unknown): DatePickerConfig { validate(definitions.types, "DatePickerConfig", value); return value as DatePickerConfig; }
export type DatePickerControl = {
action: "focus" | "blur" | "open" | "pickerValue" | "mode" | "remove";
index?: number;
mode?: "date" | "month" | "year" | "decade" | "quarter" | "week";
open?: boolean;
preventScroll?: boolean;
value?: DateValue;
};
export function parseDatePickerControl(value: unknown): DatePickerControl { validate(definitions.types, "DatePickerControl", value); return value as DatePickerControl; }
export type DatePickerDefaults = {
allowClear?: InputClearSpec;
clearIcon?: ContentNode;
semantic: SemanticDefaults;
suffix?: ContentNode;
suffixIcon?: ContentNode;
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseDatePickerDefaults(value: unknown): DatePickerDefaults { validate(definitions.types, "DatePickerDefaults", value); return value as DatePickerDefaults; }
export type DatePickerDisabledDate = {
disabled: boolean;
from?: DateValue;
mode: "date" | "month" | "year" | "decade" | "quarter" | "week";
value: DateValue;
};
export function parseDatePickerDisabledDate(value: unknown): DatePickerDisabledDate { validate(definitions.types, "DatePickerDisabledDate", value); return value as DatePickerDisabledDate; }
export type DatePickerDisabledTime = {
hours?: Expression;
milliseconds?: Expression;
minutes?: Expression;
seconds?: Expression;
};
export function parseDatePickerDisabledTime(value: unknown): DatePickerDisabledTime { validate(definitions.types, "DatePickerDisabledTime", value); return value as DatePickerDisabledTime; }
export type DatePickerFormat = {
expression?: Expression;
text?: string;
};
export function parseDatePickerFormat(value: unknown): DatePickerFormat { validate(definitions.types, "DatePickerFormat", value); return value as DatePickerFormat; }
export type DatePickerPreset = {
values: (DatePickerPresetValue)[];
};
export function parseDatePickerPreset(value: unknown): DatePickerPreset { validate(definitions.types, "DatePickerPreset", value); return value as DatePickerPreset; }
export type DatePickerPresetValue = {
date?: DateValue;
days?: number;
expression?: Expression;
};
export function parseDatePickerPresetValue(value: unknown): DatePickerPresetValue { validate(definitions.types, "DatePickerPresetValue", value); return value as DatePickerPresetValue; }
export type DatePickerRangeRenderContext = {
triggeredFields: (DatePickerRangeTriggeredField)[];
};
export function parseDatePickerRangeRenderContext(value: unknown): DatePickerRangeRenderContext { validate(definitions.types, "DatePickerRangeRenderContext", value); return value as DatePickerRangeRenderContext; }
export type DatePickerRangeTriggeredField = {
index: number;
modified: boolean;
};
export function parseDatePickerRangeTriggeredField(value: unknown): DatePickerRangeTriggeredField { validate(definitions.types, "DatePickerRangeTriggeredField", value); return value as DatePickerRangeTriggeredField; }
export type DatePickerRenderer = {
bank: string;
binding: Binding;
cell?: boolean;
disabledDate?: boolean;
footer?: boolean;
panel?: boolean;
tag?: boolean;
tagDisabled?: boolean;
version: string;
};
export function parseDatePickerRenderer(value: unknown): DatePickerRenderer { validate(definitions.types, "DatePickerRenderer", value); return value as DatePickerRenderer; }
export type DatePickerTagSource = {
key: string;
source: string;
};
export function parseDatePickerTagSource(value: unknown): DatePickerTagSource { validate(definitions.types, "DatePickerTagSource", value); return value as DatePickerTagSource; }
export type DatePickerTimeCellSource = {
key: string;
source: string;
subType: "hour" | "minute" | "second" | "millisecond" | "meridiem";
value: JSONValue;
};
export function parseDatePickerTimeCellSource(value: unknown): DatePickerTimeCellSource { validate(definitions.types, "DatePickerTimeCellSource", value); return value as DatePickerTimeCellSource; }
export type DatePickerTimeOptions = {
changeOnScroll?: boolean;
defaultOpenValue?: DateValue;
disabledTime?: DatePickerDisabledTime;
format?: string;
hideDisabledOptions?: boolean;
hourStep?: number;
millisecondStep?: number;
minuteStep?: number;
secondStep?: number;
showHour?: boolean;
showMillisecond?: boolean;
showMinute?: boolean;
showSecond?: boolean;
use12Hours?: boolean;
};
export function parseDatePickerTimeOptions(value: unknown): DatePickerTimeOptions { validate(definitions.types, "DatePickerTimeOptions", value); return value as DatePickerTimeOptions; }
export type DateValue = {
civil?: DateCivil;
epochMs?: number;
kind: "undefined" | "null" | "invalid" | "date-only" | "local-datetime" | "offset-datetime" | "zoned-instant";
offsetSeconds?: number;
zone?: string;
};
export function parseDateValue(value: unknown): DateValue { validate(definitions.types, "DateValue", value); return value as DateValue; }
export type DelayedActions = {
commands: (Command)[];
delay: number;
};
export function parseDelayedActions(value: unknown): DelayedActions { validate(definitions.types, "DelayedActions", value); return value as DelayedActions; }
export type DescriptionsCell = {
index: number;
span: number;
};
export function parseDescriptionsCell(value: unknown): DescriptionsCell { validate(definitions.types, "DescriptionsCell", value); return value as DescriptionsCell; }
export type DescriptionsConfig = {
events: (DOMListener)[];
hashClass: string;
profiles: (DescriptionsProfile)[];
queries: Record<string,string>;
semantics: (SemanticState)[];
warnings?: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseDescriptionsConfig(value: unknown): DescriptionsConfig { validate(definitions.types, "DescriptionsConfig", value); return value as DescriptionsConfig; }
export type DescriptionsProfile = {
column: number;
exceed: boolean;
key: string;
rows: (DescriptionsRow)[];
};
export function parseDescriptionsProfile(value: unknown): DescriptionsProfile { validate(definitions.types, "DescriptionsProfile", value); return value as DescriptionsProfile; }
export type DescriptionsRow = {
items: (DescriptionsCell)[];
};
export function parseDescriptionsRow(value: unknown): DescriptionsRow { validate(definitions.types, "DescriptionsRow", value); return value as DescriptionsRow; }
export type DevWarning = {
component: string;
kind: "deprecated" | "usage" | "breaking" | "token";
message: string;
strict: boolean;
};
export function parseDevWarning(value: unknown): DevWarning { validate(definitions.types, "DevWarning", value); return value as DevWarning; }
export type DividerConfig = {
hashClass: string;
semantics: (SemanticState)[];
warnings?: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseDividerConfig(value: unknown): DividerConfig { validate(definitions.types, "DividerConfig", value); return value as DividerConfig; }
export type DrawerClosableDefaults = {
attrs: Record<string,JSONValue>;
boolean?: boolean;
closeIcon?: ContentNode;
disabled?: boolean;
placement: string;
};
export function parseDrawerClosableDefaults(value: unknown): DrawerClosableDefaults { validate(definitions.types, "DrawerClosableDefaults", value); return value as DrawerClosableDefaults; }
export type DrawerConfig = {
afterOpenChange?: Binding;
autoFocus: boolean;
binding?: ValueBinding;
closable: boolean;
closeDisabled: boolean;
closePlacement: "start" | "end";
containerSelector: string;
defaultSize: ComputedValue;
destroyOnHidden: boolean;
events: (DOMListener)[];
focusTrap: boolean;
focusTriggerAfterClose: boolean;
forceRender: boolean;
hashClass: string;
height: ComputedValue;
iconPrefix: string;
inline: boolean;
keyboard: boolean;
loading: boolean;
mask: boolean;
maskBlur: boolean;
maskClosable: boolean;
maxSize?: number;
onClose?: Binding;
onResize?: Binding;
onResizeEnd?: Binding;
onResizeStart?: Binding;
open: boolean;
placement: "left" | "right" | "top" | "bottom";
pushDistance: ComputedValue;
pushInherited: boolean;
resizable: boolean;
rootPrefix: string;
semantics: (SemanticState)[];
size: ComputedValue;
valueCodec?: Codec;
warnings: (DevWarning)[];
width: ComputedValue;
zIndex?: number;
zeroRuntime: boolean;
};
export function parseDrawerConfig(value: unknown): DrawerConfig { validate(definitions.types, "DrawerConfig", value); return value as DrawerConfig; }
export type DrawerDefaults = {
closable?: DrawerClosableDefaults;
closeIcon?: ContentNode;
focusable?: DrawerFocusableDefaults;
mask?: DrawerMaskDefaults;
semantic: SemanticDefaults;
};
export function parseDrawerDefaults(value: unknown): DrawerDefaults { validate(definitions.types, "DrawerDefaults", value); return value as DrawerDefaults; }
export type DrawerFocusableDefaults = {
focusTriggerAfterClose?: boolean;
trap?: boolean;
};
export function parseDrawerFocusableDefaults(value: unknown): DrawerFocusableDefaults { validate(definitions.types, "DrawerFocusableDefaults", value); return value as DrawerFocusableDefaults; }
export type DrawerMaskDefaults = {
blur?: boolean;
boolean?: boolean;
closable?: boolean;
enabled?: boolean;
};
export function parseDrawerMaskDefaults(value: unknown): DrawerMaskDefaults { validate(definitions.types, "DrawerMaskDefaults", value); return value as DrawerMaskDefaults; }
export type DropdownConfig = {
adjust: boolean;
align: TooltipAlign;
arrow: boolean;
autoFocus: boolean;
binding?: ValueBinding;
container: string;
controlled: boolean;
destroy: boolean;
disabled: boolean;
enterDelay: number;
events: (DOMListener)[];
forceRender: boolean;
hashClass: string;
iconPrefix: string;
keepMenuOpen: boolean;
leaveDelay: number;
motionName: string;
onOpenChange?: Binding;
open: boolean;
openClass: string;
openCodec?: Codec;
overflow?: TooltipAlign;
placement: string;
pointAtCenter: boolean;
popupId: string;
rootClass: string;
rootPrefix: string;
rtl: boolean;
semantics: (SemanticState)[];
triggerId: string;
triggers: (string)[];
warnings: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseDropdownConfig(value: unknown): DropdownConfig { validate(definitions.types, "DropdownConfig", value); return value as DropdownConfig; }
export type ElementConfig = {
disabled: boolean;
disabledWhen?: Condition;
events: (DOMListener)[];
semantics: (SemanticState)[];
tag: string;
};
export function parseElementConfig(value: unknown): ElementConfig { validate(definitions.types, "ElementConfig", value); return value as ElementConfig; }
export type EmptyConfig = {
events: (DOMListener)[];
semantics: (SemanticState)[];
warnings?: (DevWarning)[];
};
export function parseEmptyConfig(value: unknown): EmptyConfig { validate(definitions.types, "EmptyConfig", value); return value as EmptyConfig; }
export type EmptyDefaults = {
image?: ContentNode;
semantic: SemanticDefaults;
};
export function parseEmptyDefaults(value: unknown): EmptyDefaults { validate(definitions.types, "EmptyDefaults", value); return value as EmptyDefaults; }
export type Envelope = {
build: string;
context?: ThemeContext;
data: JSONValue;
event: string;
instance: string;
protocol: number;
region: string;
regions: Record<string,number>;
request: string;
revision: number;
schema: string;
scope: string;
sequence: number;
};
export function parseEnvelope(value: unknown): Envelope { validate(definitions.types, "Envelope", value); return value as Envelope; }
export type ExactNumber = {
kind: "bigint" | "decimal";
text: string;
};
export function parseExactNumber(value: unknown): ExactNumber { validate(definitions.types, "ExactNumber", value); return value as ExactNumber; }
export type Expression = {
args?: (Expression)[];
object?: ExpressionObject;
op: string;
value?: JSONValue;
};
export function parseExpression(value: unknown): Expression { validate(definitions.types, "Expression", value); return value as Expression; }
export type ExpressionObject = {
fields: Record<string,Expression>;
};
export function parseExpressionObject(value: unknown): ExpressionObject { validate(definitions.types, "ExpressionObject", value); return value as ExpressionObject; }
export type FlexConfig = {
autoFocus: boolean;
events: (DOMListener)[];
semantics: (SemanticState)[];
};
export function parseFlexConfig(value: unknown): FlexConfig { validate(definitions.types, "FlexConfig", value); return value as FlexConfig; }
export type FlexDefaults = {
class: string;
style: Record<string,string>;
vertical?: boolean;
};
export function parseFlexDefaults(value: unknown): FlexDefaults { validate(definitions.types, "FlexDefaults", value); return value as FlexDefaults; }
export type FloatBackTopConfig = {
buttonID: string;
duration: number;
hashClass: string;
iconPrefix: string;
onClick?: Binding;
ownProgress: boolean;
prefix: string;
rootPrefix: string;
showProgress: boolean;
target?: ContainerTarget;
visibilityHeight: number;
zeroRuntime: boolean;
};
export function parseFloatBackTopConfig(value: unknown): FloatBackTopConfig { validate(definitions.types, "FloatBackTopConfig", value); return value as FloatBackTopConfig; }
export type FloatButtonConfig = {
backTopOwner?: string;
callerClass: string;
hashClass: string;
iconPrefix: string;
prefix: string;
rootPrefix: string;
triggerOwner?: string;
warnings?: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseFloatButtonConfig(value: unknown): FloatButtonConfig { validate(definitions.types, "FloatButtonConfig", value); return value as FloatButtonConfig; }
export type FloatButtonDefaults = {
backTopIcon?: ContentNode;
};
export function parseFloatButtonDefaults(value: unknown): FloatButtonDefaults { validate(definitions.types, "FloatButtonDefaults", value); return value as FloatButtonDefaults; }
export type FloatButtonGroupDefaults = {
closeIcon?: ContentNode;
semantic: SemanticDefaults;
};
export function parseFloatButtonGroupDefaults(value: unknown): FloatButtonGroupDefaults { validate(definitions.types, "FloatButtonGroupDefaults", value); return value as FloatButtonGroupDefaults; }
export type FloatGroupConfig = {
binding?: ValueBinding;
controlled: boolean;
disabled: boolean;
hashClass: string;
iconPrefix: string;
onClick?: Binding;
onOpenChange?: Binding;
open: boolean;
openWhen?: Condition;
placement: "top" | "bottom" | "left" | "right";
prefix: string;
rootPrefix: string;
semantics: (SemanticState)[];
shape: "circle" | "square";
trigger: "" | "click" | "hover";
triggerID?: string;
type: "default" | "primary";
warnings?: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseFloatGroupConfig(value: unknown): FloatGroupConfig { validate(definitions.types, "FloatGroupConfig", value); return value as FloatGroupConfig; }
export type FloatGroupContext = {
classNames: Record<string,string>;
individual: boolean;
shape: "circle" | "square";
styles: (SemanticStyle)[];
};
export function parseFloatGroupContext(value: unknown): FloatGroupContext { validate(definitions.types, "FloatGroupContext", value); return value as FloatGroupContext; }
export type FormCapture = {
destination: string;
read: FormRead;
};
export function parseFormCapture(value: unknown): FormCapture { validate(definitions.types, "FormCapture", value); return value as FormCapture; }
export type FormConfig = {
clearOnDestroy: boolean;
codec: Codec;
events: (DOMListener)[];
fieldRegion?: string;
fields?: FormFields;
hashClass: string;
iconPrefix: string;
initial: JSONValue;
layout: "horizontal" | "vertical" | "inline";
lists?: (FormList)[];
messages?: FormMessages;
model: string;
name?: string;
onFailed?: Binding;
onFieldsChange?: Binding;
onFinish?: Binding;
onList?: Binding;
onValuesChange?: Binding;
preserve: boolean;
provider?: string;
rootPrefix: string;
scrollToFirstError?: FormScroll;
triggers: FormTriggers;
values?: JSONValue;
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseFormConfig(value: unknown): FormConfig { validate(definitions.types, "FormConfig", value); return value as FormConfig; }
export type FormControlAdapter = {
fromEvent?: Expression;
multiple?: boolean;
tag?: "input" | "textarea" | "select";
trigger: "input" | "change";
valueProp: "value" | "checked";
valueProps?: Expression;
};
export function parseFormControlAdapter(value: unknown): FormControlAdapter { validate(definitions.types, "FormControlAdapter", value); return value as FormControlAdapter; }
export type FormDateMessages = {
format?: string;
invalid?: string;
parse?: string;
};
export function parseFormDateMessages(value: unknown): FormDateMessages { validate(definitions.types, "FormDateMessages", value); return value as FormDateMessages; }
export type FormField = {
binding: ValueBinding;
control: string;
debounce: number;
dependencies: ((JSONValue)[])[];
form: string;
initialValue?: JSONValue;
label: string;
messageVariables?: Record<string,string>;
name: (JSONValue)[];
noStyle: boolean;
normalize?: Expression;
notifyParent: boolean;
parent: string;
preserve: boolean;
preserveInherited: boolean;
rules: (FormRule)[];
triggers: FormTriggers;
validationOrder: "all" | "first" | "parallel";
};
export function parseFormField(value: unknown): FormField { validate(definitions.types, "FormField", value); return value as FormField; }
export type FormFieldData = {
errors?: FormFieldMessages;
name: (JSONValue)[];
touched?: boolean;
validating?: boolean;
value?: JSONValue;
warnings?: FormFieldMessages;
};
export function parseFormFieldData(value: unknown): FormFieldData { validate(definitions.types, "FormFieldData", value); return value as FormFieldData; }
export type FormFieldMessages = {
messages: (string)[];
};
export function parseFormFieldMessages(value: unknown): FormFieldMessages { validate(definitions.types, "FormFieldMessages", value); return value as FormFieldMessages; }
export type FormFieldScroll = {
name: (JSONValue)[];
options: FormScrollOptions;
};
export function parseFormFieldScroll(value: unknown): FormFieldScroll { validate(definitions.types, "FormFieldScroll", value); return value as FormFieldScroll; }
export type FormFields = {
fields: (FormFieldData)[];
};
export function parseFormFields(value: unknown): FormFields { validate(definitions.types, "FormFields", value); return value as FormFields; }
export type FormHandle = {
codec: string;
form: string;
model: string;
token: string;
};
export function parseFormHandle(value: unknown): FormHandle { validate(definitions.types, "FormHandle", value); return value as FormHandle; }
export type FormInstanceAction = {
operations: (Command)[];
token: string;
};
export function parseFormInstanceAction(value: unknown): FormInstanceAction { validate(definitions.types, "FormInstanceAction", value); return value as FormInstanceAction; }
export type FormItemContext = {
field?: FormField;
owner: string;
presentation: FormItemPresentation;
status: FormItemStatus;
};
export function parseFormItemContext(value: unknown): FormItemContext { validate(definitions.types, "FormItemContext", value); return value as FormItemContext; }
export type FormItemPresentation = {
class: string;
extra: string;
help: string;
helpSet: boolean;
hidden: boolean;
hideHelp: boolean;
label: string;
layout: "horizontal" | "vertical" | "inline";
noStyle: boolean;
required: boolean;
rootClass: string;
};
export function parseFormItemPresentation(value: unknown): FormItemPresentation { validate(definitions.types, "FormItemPresentation", value); return value as FormItemPresentation; }
export type FormItemStatus = {
feedback?: boolean;
form: string;
noStyle: boolean;
parent: string;
status?: "" | "success" | "warning" | "error" | "validating";
};
export function parseFormItemStatus(value: unknown): FormItemStatus { validate(definitions.types, "FormItemStatus", value); return value as FormItemStatus; }
export type FormList = {
id: string;
initialValue?: JSONValue;
keys: (number)[];
name: (JSONValue)[];
next: number;
rules?: (FormRule)[];
triggers: FormTriggers;
};
export function parseFormList(value: unknown): FormList { validate(definitions.types, "FormList", value); return value as FormList; }
export type FormListOperation = {
indexes: (number)[];
kind: "add" | "remove" | "move" | "reset" | "refresh";
name: (JSONValue)[];
resetLists?: FormNames;
resetNames?: FormNames;
value: JSONValue;
};
export function parseFormListOperation(value: unknown): FormListOperation { validate(definitions.types, "FormListOperation", value); return value as FormListOperation; }
export type FormMessages = {
array?: FormRangeMessages;
date?: FormDateMessages;
default?: string;
enum?: string;
number?: FormRangeMessages;
pattern?: FormPatternMessages;
required?: string;
string?: FormRangeMessages;
types?: FormTypeMessages;
whitespace?: string;
};
export function parseFormMessages(value: unknown): FormMessages { validate(definitions.types, "FormMessages", value); return value as FormMessages; }
export type FormNames = {
paths: ((JSONValue)[])[];
};
export function parseFormNames(value: unknown): FormNames { validate(definitions.types, "FormNames", value); return value as FormNames; }
export type FormPatternMessages = {
mismatch?: string;
};
export function parseFormPatternMessages(value: unknown): FormPatternMessages { validate(definitions.types, "FormPatternMessages", value); return value as FormPatternMessages; }
export type FormPresentationDefaults = {
colon?: boolean;
labelAlign?: "left" | "right" | "start" | "end";
labelWrap?: boolean;
requiredMark?: "required" | "hidden" | "optional";
semantic: SemanticDefaults;
tooltipIcon?: ContentNode;
tooltipOptions?: TooltipDefaults;
tooltipPlacement?: string;
tooltipTitle?: ContentNode;
};
export function parseFormPresentationDefaults(value: unknown): FormPresentationDefaults { validate(definitions.types, "FormPresentationDefaults", value); return value as FormPresentationDefaults; }
export type FormProviderConfig = {
onChange?: Binding;
onFinish?: Binding;
parent: string;
};
export function parseFormProviderConfig(value: unknown): FormProviderConfig { validate(definitions.types, "FormProviderConfig", value); return value as FormProviderConfig; }
export type FormQuery = {
all: boolean;
allTouched: boolean;
filter?: Expression;
kind: "value" | "values" | "errors" | "warnings" | "fields-errors" | "touched" | "fields-touched" | "validating" | "fields-validating" | "instance";
name?: (JSONValue)[];
names?: FormNames;
};
export function parseFormQuery(value: unknown): FormQuery { validate(definitions.types, "FormQuery", value); return value as FormQuery; }
export type FormRangeMessages = {
len?: string;
max?: string;
min?: string;
range?: string;
};
export function parseFormRangeMessages(value: unknown): FormRangeMessages { validate(definitions.types, "FormRangeMessages", value); return value as FormRangeMessages; }
export type FormRead = {
form: string;
instance?: string;
model: string;
query: FormQuery;
result: Codec;
selectors?: (Expression)[];
};
export function parseFormRead(value: unknown): FormRead { validate(definitions.types, "FormRead", value); return value as FormRead; }
export type FormRule = {
defaultField?: FormRule;
enum?: (JSONValue)[];
equalTo?: (JSONValue)[];
fields?: Record<string,FormRule>;
len?: number;
max?: number;
message?: string;
min?: number;
pattern?: string;
required?: boolean;
transform?: Expression;
triggers?: FormTriggers;
type?: "string" | "number" | "integer" | "float" | "boolean" | "array" | "object" | "enum" | "email" | "tel" | "url" | "hex" | "pattern" | "any" | "date" | "method" | "regexp";
validator?: FormValidator;
warningOnly?: boolean;
whitespace?: boolean;
};
export function parseFormRule(value: unknown): FormRule { validate(definitions.types, "FormRule", value); return value as FormRule; }
export type FormScroll = {
enabled: boolean;
options: FormScrollOptions;
};
export function parseFormScroll(value: unknown): FormScroll { validate(definitions.types, "FormScroll", value); return value as FormScroll; }
export type FormScrollOptions = {
behavior: "auto" | "smooth" | "instant";
block: "start" | "center" | "end" | "nearest";
boundary: string;
focus: boolean;
inline: "start" | "center" | "end" | "nearest";
scrollMode: "always" | "if-needed";
skipOverflowHiddenElements: boolean;
};
export function parseFormScrollOptions(value: unknown): FormScrollOptions { validate(definitions.types, "FormScrollOptions", value); return value as FormScrollOptions; }
export type FormSync = {
marker: string;
};
export function parseFormSync(value: unknown): FormSync { validate(definitions.types, "FormSync", value); return value as FormSync; }
export type FormTriggers = {
events: (string)[];
};
export function parseFormTriggers(value: unknown): FormTriggers { validate(definitions.types, "FormTriggers", value); return value as FormTriggers; }
export type FormTypeMessages = {
array?: string;
boolean?: string;
date?: string;
email?: string;
float?: string;
hex?: string;
integer?: string;
method?: string;
number?: string;
object?: string;
regexp?: string;
string?: string;
tel?: string;
url?: string;
};
export function parseFormTypeMessages(value: unknown): FormTypeMessages { validate(definitions.types, "FormTypeMessages", value); return value as FormTypeMessages; }
export type FormUpdate = {
binding: Binding;
dependencies: ((JSONValue)[])[];
initial: JSONValue;
region: string;
};
export function parseFormUpdate(value: unknown): FormUpdate { validate(definitions.types, "FormUpdate", value); return value as FormUpdate; }
export type FormValidate = {
dirty: boolean;
onFailure?: Binding;
onSuccess?: Binding;
read: FormRead;
recursive: boolean;
validateOnly: boolean;
};
export function parseFormValidate(value: unknown): FormValidate { validate(definitions.types, "FormValidate", value); return value as FormValidate; }
export type FormValidator = {
binding: Binding;
values: Codec;
};
export function parseFormValidator(value: unknown): FormValidator { validate(definitions.types, "FormValidator", value); return value as FormValidator; }
export type FormVariantContext = {
owner: string;
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseFormVariantContext(value: unknown): FormVariantContext { validate(definitions.types, "FormVariantContext", value); return value as FormVariantContext; }
export type FormWatch = {
format: "text" | "json";
onChange?: Binding;
placeholder: string;
preserve: boolean;
read: FormRead;
};
export function parseFormWatch(value: unknown): FormWatch { validate(definitions.types, "FormWatch", value); return value as FormWatch; }
export type Fragment = {
html: string;
models: (Model)[];
previous: number;
region: string;
reset: boolean;
revision: number;
themes: (ThemeScope)[];
};
export function parseFragment(value: unknown): Fragment { validate(definitions.types, "Fragment", value); return value as Fragment; }
export type GridConfig = {
baseClass: string;
binding?: ValueBinding;
events: (DOMListener)[];
kind: "row" | "col" | "observer";
media: Record<string,number>;
onChange?: Binding;
queries: Record<string,string>;
rootPrefix: string;
row?: GridRowContext;
rules: (GridRule)[];
semantics: (SemanticState)[];
variables: Record<string,string>;
};
export function parseGridConfig(value: unknown): GridConfig { validate(definitions.types, "GridConfig", value); return value as GridConfig; }
export type GridGap = {
empty?: boolean;
number?: number;
text?: string;
};
export function parseGridGap(value: unknown): GridGap { validate(definitions.types, "GridGap", value); return value as GridGap; }
export type GridGutter = {
responsive?: GridResponsiveGutter;
scalar?: GridGap;
};
export function parseGridGutter(value: unknown): GridGutter { validate(definitions.types, "GridGutter", value); return value as GridGutter; }
export type GridResponsiveGutter = {
values: Record<string,GridGap>;
};
export function parseGridResponsiveGutter(value: unknown): GridResponsiveGutter { validate(definitions.types, "GridResponsiveGutter", value); return value as GridResponsiveGutter; }
export type GridRowContext = {
horizontal?: GridGutter;
owner: string;
point: "ssr" | "none" | "xs" | "sm" | "sm-xs" | "md" | "md-xs" | "lg" | "lg-xs" | "xl" | "xl-xs" | "xxl" | "xxl-xs" | "xxxl" | "xxxl-xs";
vertical?: GridGutter;
wrap?: boolean;
};
export function parseGridRowContext(value: unknown): GridRowContext { validate(definitions.types, "GridRowContext", value); return value as GridRowContext; }
export type GridRule = {
point: "base" | "ssr" | "none" | "xs" | "sm" | "sm-xs" | "md" | "md-xs" | "lg" | "lg-xs" | "xl" | "xl-xs" | "xxl" | "xxl-xs" | "xxxl" | "xxxl-xs";
properties: Record<string,string>;
};
export function parseGridRule(value: unknown): GridRule { validate(definitions.types, "GridRule", value); return value as GridRule; }
export type ImageAttribute = {
name: string;
value: JSONValue;
};
export function parseImageAttribute(value: unknown): ImageAttribute { validate(definitions.types, "ImageAttribute", value); return value as ImageAttribute; }
export type ImageConfig = {
afterOpenChange?: Binding;
alt?: string;
binding?: ValueBinding;
closeIcon: boolean;
containerSelector?: string;
cover: boolean;
coverPlacement: string;
current: number;
currentBinding?: ValueBinding;
currentCodec?: Codec;
currentControlled: boolean;
customActions: boolean;
customCount: boolean;
customImage: boolean;
customPlaceholder: boolean;
events: (DOMListener)[];
fallback?: string;
focusTrap: boolean;
groupId?: string;
hashClass: string;
height: ComputedValue;
iconPrefix: string;
imageAttrs: (ImageAttribute)[];
inline: boolean;
items: (ImageItem)[];
itemsDeclared: boolean;
kind: "image" | "group" | "progress";
mask: boolean;
maskBlur: boolean;
maskClosable: boolean;
maxScale: number;
minScale: number;
motionName: string;
movable: boolean;
onChange?: Binding;
onClick?: Binding;
onError?: Binding;
onKeyDown?: Binding;
onLoad?: Binding;
onOpenChange?: Binding;
onTransform?: Binding;
onVisibleChange?: Binding;
open: boolean;
openControlled: boolean;
placeholder: boolean;
preview: boolean;
previewAlt?: string;
previewPrefix: string;
previewRootClass: string;
previewSemantics: (SemanticState)[];
previewSrc?: string;
progressPercent?: number;
renderer?: ImageRenderer;
rootPrefix: string;
rtl: boolean;
scaleStep: number;
scaleStepBinding?: ValueBinding;
semantics: (SemanticState)[];
src: string;
valueCodec?: Codec;
warnings: (DevWarning)[];
wheel: boolean;
width: ComputedValue;
zIndex?: number;
zeroRuntime: boolean;
};
export function parseImageConfig(value: unknown): ImageConfig { validate(definitions.types, "ImageConfig", value); return value as ImageConfig; }
export type ImageDefaults = {
fallback?: string;
preview?: ImagePreviewDefaults;
semantic: SemanticDefaults;
};
export function parseImageDefaults(value: unknown): ImageDefaults { validate(definitions.types, "ImageDefaults", value); return value as ImageDefaults; }
export type ImageItem = {
attrs: (ImageAttribute)[];
src: string;
};
export function parseImageItem(value: unknown): ImageItem { validate(definitions.types, "ImageItem", value); return value as ImageItem; }
export type ImagePreviewDefaults = {
classNames: Record<string,string>;
closeIcon?: ContentNode;
mask?: DrawerMaskDefaults;
styles: (SemanticStyle)[];
};
export function parseImagePreviewDefaults(value: unknown): ImagePreviewDefaults { validate(definitions.types, "ImagePreviewDefaults", value); return value as ImagePreviewDefaults; }
export type ImageRenderer = {
bank: string;
binding: Binding;
version: string;
};
export function parseImageRenderer(value: unknown): ImageRenderer { validate(definitions.types, "ImageRenderer", value); return value as ImageRenderer; }
export type InputClearSpec = {
disabled?: boolean;
enabled: boolean;
icon?: ContentNode;
label?: string;
object: boolean;
tabIndex?: number;
};
export function parseInputClearSpec(value: unknown): InputClearSpec { validate(definitions.types, "InputClearSpec", value); return value as InputClearSpec; }
export type InputConfig = {
affix: boolean;
allowClear: boolean;
binding?: ValueBinding;
callerClass: string;
controlled: boolean;
count: InputCount;
disabled: boolean;
disabledWhen?: Condition;
events: (DOMListener)[];
hasPrefix: boolean;
hasSuffix: boolean;
maxLength?: number;
onChange?: Binding;
onClear?: Binding;
onPressEnter?: Binding;
otpCell?: InputOTPCell;
password?: InputPassword;
pressEnterPreventDefault: boolean;
pressEnterStopPropagation: boolean;
readOnly: boolean;
search?: InputSearch;
semantics: (SemanticState)[];
showCount: boolean;
status: "" | "error" | "warning";
textArea?: InputTextArea;
transientDisabled?: boolean;
value: string;
variant: "outlined" | "borderless" | "filled" | "underlined";
variantSource: VariantSource;
warnings?: (DevWarning)[];
};
export function parseInputConfig(value: unknown): InputConfig { validate(definitions.types, "InputConfig", value); return value as InputConfig; }
export type InputControl = {
action: "focus" | "blur" | "select" | "selection";
focus?: InputFocusOptions;
selection?: InputSelection;
};
export function parseInputControl(value: unknown): InputControl { validate(definitions.types, "InputControl", value); return value as InputControl; }
export type InputCount = {
exceedFormatter?: Expression;
formatter?: InputCountNode;
max?: number;
strategy?: Expression;
};
export function parseInputCount(value: unknown): InputCount { validate(definitions.types, "InputCount", value); return value as InputCount; }
export type InputCountNode = {
attributes?: Record<string,Expression>;
children?: (InputCountNode)[];
expression?: Expression;
kind: "expression" | "element" | "fragment";
tag?: string;
};
export function parseInputCountNode(value: unknown): InputCountNode { validate(definitions.types, "InputCountNode", value); return value as InputCountNode; }
export type InputDefaults = {
allowClear?: InputClearSpec;
autoComplete?: string;
semantic: SemanticDefaults;
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseInputDefaults(value: unknown): InputDefaults { validate(definitions.types, "InputDefaults", value); return value as InputDefaults; }
export type InputFocusOptions = {
cursor: "" | "start" | "end" | "all";
preventScroll: boolean;
};
export function parseInputFocusOptions(value: unknown): InputFocusOptions { validate(definitions.types, "InputFocusOptions", value); return value as InputFocusOptions; }
export type InputNumberConfig = {
allowClear?: boolean;
autoFocus: boolean;
binding?: ValueBinding;
changeCodec: Codec;
changeOnBlur: boolean;
changeOnWheel: boolean;
clearLabel?: string;
clearTabIndex?: number;
controlled: boolean;
controls: boolean;
decimalSeparator?: string;
defaultValue?: JSONValue;
disabled: boolean;
disabledWhen?: Condition;
events: (DOMListener)[];
formatter?: Expression;
hasFeedback: boolean;
hashClass: string;
iconPrefix: string;
keyboard: boolean;
max: ComputedValue;
min: ComputedValue;
mode: "input" | "spinner";
onChange?: Binding;
onClear?: Binding;
onInput?: Binding;
onPressEnter?: Binding;
onStep?: Binding;
parser?: Expression;
precision?: number;
readOnly: boolean;
rootEvents: (DOMListener)[];
rootPrefix: string;
semantics: (SemanticState)[];
status: string;
step: ComputedValue;
stringMode: boolean;
value?: JSONValue;
valueCodec: Codec;
variant: "outlined" | "borderless" | "filled" | "underlined";
variantSource: VariantSource;
warnings: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseInputNumberConfig(value: unknown): InputNumberConfig { validate(definitions.types, "InputNumberConfig", value); return value as InputNumberConfig; }
export type InputNumberDefaults = {
allowClear?: InputClearSpec;
semantic: SemanticDefaults;
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseInputNumberDefaults(value: unknown): InputNumberDefaults { validate(definitions.types, "InputNumberDefaults", value); return value as InputNumberDefaults; }
export type InputOTP = {
binding?: ValueBinding;
callerClass: string;
cellIDs: (string)[];
controlled: boolean;
defaultValue: string;
disabledWhen?: Condition;
events: (DOMListener)[];
formatter?: Expression;
innerPrefix: string;
length: number;
mask: boolean;
maskText: string;
onChange?: Binding;
onInput?: Binding;
semantics: (SemanticState)[];
status: "" | "error" | "warning";
value: string;
valueNull: boolean;
variant: string;
variantSource: VariantSource;
warnings: (DevWarning)[];
};
export function parseInputOTP(value: unknown): InputOTP { validate(definitions.types, "InputOTP", value); return value as InputOTP; }
export type InputOTPCell = {
index: number;
owner: string;
};
export function parseInputOTPCell(value: unknown): InputOTPCell { validate(definitions.types, "InputOTPCell", value); return value as InputOTPCell; }
export type InputOTPControl = {
action: "focus" | "blur";
};
export function parseInputOTPControl(value: unknown): InputOTPControl { validate(definitions.types, "InputOTPControl", value); return value as InputOTPControl; }
export type InputPassword = {
action: "click" | "hover";
binding?: ValueBinding;
controlled: boolean;
enabled: boolean;
hideLabel: string;
onVisibleChange?: Binding;
prefix: string;
showLabel: string;
tabIndex: number;
visible: boolean;
};
export function parseInputPassword(value: unknown): InputPassword { validate(definitions.types, "InputPassword", value); return value as InputPassword; }
export type InputPasswordDefaults = {
icons?: InputPasswordIcons;
semantic: SemanticDefaults;
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseInputPasswordDefaults(value: unknown): InputPasswordDefaults { validate(definitions.types, "InputPasswordDefaults", value); return value as InputPasswordDefaults; }
export type InputPasswordIcons = {
hidden?: ContentNode;
visible?: ContentNode;
};
export function parseInputPasswordIcons(value: unknown): InputPasswordIcons { validate(definitions.types, "InputPasswordIcons", value); return value as InputPasswordIcons; }
export type InputSearch = {
buttonID: string;
kind: "standard" | "native" | "antd";
loading: boolean;
onSearch?: Binding;
prefix: string;
rootID: string;
semantics: (SemanticState)[];
withButton: boolean;
};
export function parseInputSearch(value: unknown): InputSearch { validate(definitions.types, "InputSearch", value); return value as InputSearch; }
export type InputSearchDefaults = {
searchIcon?: ContentNode;
semantic: SemanticDefaults;
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseInputSearchDefaults(value: unknown): InputSearchDefaults { validate(definitions.types, "InputSearchDefaults", value); return value as InputSearchDefaults; }
export type InputSelection = {
direction?: "forward" | "backward" | "none";
end: number;
start: number;
};
export function parseInputSelection(value: unknown): InputSelection { validate(definitions.types, "InputSelection", value); return value as InputSelection; }
export type InputTextArea = {
autoSize: boolean;
countClass: boolean;
legacyShowCount: boolean;
maxRows?: number;
minRows?: number;
onResize?: Binding;
};
export function parseInputTextArea(value: unknown): InputTextArea { validate(definitions.types, "InputTextArea", value); return value as InputTextArea; }
export type LayoutConfig = {
baseClass: string;
declaredSider: boolean;
events: (DOMListener)[];
hasSider?: boolean;
kind: "layout" | "header" | "footer" | "content" | "sider";
layout?: LayoutOwner;
options?: SiderOptions;
rtl: boolean;
sider?: SiderOwner;
states: (SemanticState)[];
};
export function parseLayoutConfig(value: unknown): LayoutConfig { validate(definitions.types, "LayoutConfig", value); return value as LayoutConfig; }
export type LayoutContext = {
anchor?: AnchorContext;
app?: AppContext;
avatar?: AvatarContext;
compact?: CompactContext;
floatGroup?: FloatGroupContext;
formVariant?: FormVariantContext;
grid?: GridRowContext;
layout?: LayoutOwner;
radio?: RadioContext;
sider?: SiderOwner;
tooltipProvider?: TooltipProviderContext;
tooltipUnique: string;
};
export function parseLayoutContext(value: unknown): LayoutContext { validate(definitions.types, "LayoutContext", value); return value as LayoutContext; }
export type LayoutDefaults = {
class: string;
style: Record<string,string>;
};
export function parseLayoutDefaults(value: unknown): LayoutDefaults { validate(definitions.types, "LayoutDefaults", value); return value as LayoutDefaults; }
export type LayoutOwner = {
owner: string;
};
export function parseLayoutOwner(value: unknown): LayoutOwner { validate(definitions.types, "LayoutOwner", value); return value as LayoutOwner; }
export type ListConfig = {
columns: Record<string,number>;
current?: number;
currentBinding?: ValueBinding;
defaultCurrent: number;
defaultPageSize: number;
events: (DOMListener)[];
grid: boolean;
hashClass: string;
iconPrefix: string;
length: number;
loadingPlaceholder: boolean;
pageSize?: number;
pageSizeBinding?: ValueBinding;
pagination: boolean;
paginationProps: ListPaginationInput;
paginators: (string)[];
position: "top" | "bottom" | "both";
queries: Record<string,string>;
renderer?: ListRendererConfig;
rendererResponse: boolean;
rootPrefix: string;
style: SemanticStyle;
textItems?: (string)[];
warnings: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseListConfig(value: unknown): ListConfig { validate(definitions.types, "ListConfig", value); return value as ListConfig; }
export type ListDefaults = {
class: string;
item?: SemanticDefaults;
style: SemanticStyle;
};
export function parseListDefaults(value: unknown): ListDefaults { validate(definitions.types, "ListDefaults", value); return value as ListDefaults; }
export type ListPaginationInput = {
current?: number;
pageSize?: number;
position?: "top" | "bottom" | "both";
total?: number;
};
export function parseListPaginationInput(value: unknown): ListPaginationInput { validate(definitions.types, "ListPaginationInput", value); return value as ListPaginationInput; }
export type ListRendererConfig = {
bank: string;
binding: Binding;
version: string;
};
export function parseListRendererConfig(value: unknown): ListRendererConfig { validate(definitions.types, "ListRendererConfig", value); return value as ListRendererConfig; }
export type ListyConfig = {
callerClass: string;
contextVirtual?: boolean;
events: (DOMListener)[];
grouped: boolean;
groups: (ListyGroupSource)[];
hashClass: string;
height?: number;
iconPrefix: string;
items: (ListyItem)[];
onScroll?: Binding;
prefix: string;
rootClass: string;
rootPrefix: string;
rowHoverable?: boolean;
rtl: boolean;
scrollWidth?: number;
semantics: (SemanticState)[];
sticky: boolean;
token: Record<string,JSONValue>;
virtual?: boolean;
zeroRuntime: boolean;
};
export function parseListyConfig(value: unknown): ListyConfig { validate(definitions.types, "ListyConfig", value); return value as ListyConfig; }
export type ListyGroupSource = {
key: JSONValue;
source: string;
stickySource?: string;
};
export function parseListyGroupSource(value: unknown): ListyGroupSource { validate(definitions.types, "ListyGroupSource", value); return value as ListyGroupSource; }
export type ListyItem = {
groupKey?: JSONValue;
key: JSONValue;
source: string;
};
export function parseListyItem(value: unknown): ListyItem { validate(definitions.types, "ListyItem", value); return value as ListyItem; }
export type ListyScrollControl = {
config?: JSONValue;
};
export function parseListyScrollControl(value: unknown): ListyScrollControl { validate(definitions.types, "ListyScrollControl", value); return value as ListyScrollControl; }
export type LocaleSpec = {
data: Record<string,JSONValue>;
name: string;
};
export function parseLocaleSpec(value: unknown): LocaleSpec { validate(definitions.types, "LocaleSpec", value); return value as LocaleSpec; }
export type MasonryConfig = {
columns: ComputedValue;
events: (DOMListener)[];
fresh: boolean;
gutter: ComputedValue;
hashClass: string;
iconPrefix: string;
items: (MasonryItem)[];
itemsDeclared: boolean;
onLayoutChange?: Binding;
queries: Record<string,string>;
renderer?: MasonryRendererConfig;
rendererColumns: (number)[];
rendererResponse: boolean;
rootPrefix: string;
semantics: (SemanticState)[];
zeroRuntime: boolean;
};
export function parseMasonryConfig(value: unknown): MasonryConfig { validate(definitions.types, "MasonryConfig", value); return value as MasonryConfig; }
export type MasonryItem = {
data: ComputedValue;
key: ComputedValue;
render: boolean;
};
export function parseMasonryItem(value: unknown): MasonryItem { validate(definitions.types, "MasonryItem", value); return value as MasonryItem; }
export type MasonryRendererConfig = {
bank: string;
binding: Binding;
version: string;
};
export function parseMasonryRendererConfig(value: unknown): MasonryRendererConfig { validate(definitions.types, "MasonryRendererConfig", value); return value as MasonryRendererConfig; }
export type MentionsConfig = {
allowClear: boolean;
binding?: ValueBinding;
callerClass: string;
clearLabel: string;
controlled: boolean;
count?: InputCount;
disabled: boolean;
disabledWhen?: Condition;
events: (DOMListener)[];
filter: boolean;
filterExpr?: Expression;
hashClass: string;
iconPrefix: string;
loading: boolean;
onBlur?: Binding;
onChange?: Binding;
onClear?: Binding;
onFocus?: Binding;
onKeyDown?: Binding;
onKeyUp?: Binding;
onPopupScroll?: Binding;
onPressEnter?: Binding;
onResize?: Binding;
onSearch?: Binding;
onSelect?: Binding;
options: (MentionsOption)[];
placement: "top" | "bottom";
popupClass: string;
popupContainer: string;
prefixes: (string)[];
readOnly: boolean;
rootClass: string;
rootPrefix: string;
rtl: boolean;
semantics: (SemanticState)[];
showCount?: boolean;
size: "" | "small" | "middle" | "large";
split: string;
status: string;
textArea: InputTextArea;
validateSearch?: Expression;
value: string;
variant: string;
variantSource: VariantSource;
zeroRuntime: boolean;
};
export function parseMentionsConfig(value: unknown): MentionsConfig { validate(definitions.types, "MentionsConfig", value); return value as MentionsConfig; }
export type MentionsDefaults = {
allowClear?: InputClearSpec;
semantic: SemanticDefaults;
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseMentionsDefaults(value: unknown): MentionsDefaults { validate(definitions.types, "MentionsDefaults", value); return value as MentionsDefaults; }
export type MentionsOption = {
record: ComputedValue;
source: string;
};
export function parseMentionsOption(value: unknown): MentionsOption { validate(definitions.types, "MentionsOption", value); return value as MentionsOption; }
export type MenuConfig = {
activeKey?: string;
builtinPlacements?: Record<string,TooltipAlign>;
closeDelay: number;
defaultOpenKeys: (string)[];
defaultSelectedKeys: (string)[];
disabled: boolean;
disabledWhen?: Condition;
events: (DOMListener)[];
forceSubMenuRender: boolean;
hashClass: string;
iconPrefix: string;
inlineCollapsed: boolean;
inlineCollapsedControlled: boolean;
inlineIndent: number;
items: (MenuItem)[];
mode: "vertical" | "horizontal" | "inline";
multiple: boolean;
onClick?: Binding;
onDeselect?: Binding;
onKeyDown?: Binding;
onOpenChange?: Binding;
onSelect?: Binding;
openBinding?: ValueBinding;
openCodec?: Codec;
openControlled: boolean;
openDelay: number;
openKeys: (string)[];
parentOwner?: string;
popupContainer: string;
primitive?: boolean;
rootPrefix: string;
roots: (number)[];
selectable: boolean;
selectedBinding?: ValueBinding;
selectedCodec?: Codec;
selectedControlled: boolean;
selectedKeys: (string)[];
semantics: (SemanticState)[];
sider?: SiderOwner;
suppressStructuralStyle: boolean;
tabIndex: number;
theme: "light" | "dark";
trigger: "hover" | "click";
warnings: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseMenuConfig(value: unknown): MenuConfig { validate(definitions.types, "MenuConfig", value); return value as MenuConfig; }
export type MenuDefaults = {
expandIcon?: ContentRef;
semantic: SemanticDefaults;
};
export function parseMenuDefaults(value: unknown): MenuDefaults { validate(definitions.types, "MenuDefaults", value); return value as MenuDefaults; }
export type MenuItem = {
children: (number)[];
danger: boolean;
dashed: boolean;
disabled: boolean;
events: (DOMListener)[];
hasExtra: boolean;
hasIcon: boolean;
itemData: ComputedValue;
key: string;
onClick?: Binding;
onMouseEnter?: Binding;
onMouseLeave?: Binding;
onTitleClick?: Binding;
onTitleMouseEnter?: Binding;
onTitleMouseLeave?: Binding;
originalKey: ComputedValue;
parent: number;
popupOffset?: (number)[];
theme: "" | "light" | "dark";
title?: string;
type: "item" | "submenu" | "group" | "divider" | "null";
};
export function parseMenuItem(value: unknown): MenuItem { validate(definitions.types, "MenuItem", value); return value as MenuItem; }
export type MessageArgs = {
attrs: Record<string,string>;
className: string;
content?: ContentNode;
duration?: ComputedValue;
icon?: ContentNode;
key?: ComputedValue;
onClick?: Binding;
onClose?: Binding;
pauseOnHover?: boolean;
role: "alert" | "status";
semantics: SemanticState;
type?: "success" | "info" | "warning" | "error" | "loading";
};
export function parseMessageArgs(value: unknown): MessageArgs { validate(definitions.types, "MessageArgs", value); return value as MessageArgs; }
export type MessageConfig = {
container?: string;
containerFallback?: string;
defaults: MessageArgs;
duration: ComputedValue;
hashClass: string;
iconPrefix: string;
maxCount?: number;
pauseOnHover: boolean;
renderer?: MessageRendererConfig;
rootPrefix: string;
rtl: boolean;
semantics: SemanticState;
sources: (MessageArgs)[];
stack: boolean;
stackBinding?: ValueBinding;
threshold: number;
thresholdBinding?: ValueBinding;
top: ComputedValue;
transitionName?: string;
zeroRuntime: boolean;
};
export function parseMessageConfig(value: unknown): MessageConfig { validate(definitions.types, "MessageConfig", value); return value as MessageConfig; }
export type MessageConfigure = {
container?: string;
duration?: ComputedValue;
maxCount?: number;
pauseOnHover?: boolean;
prefix?: string;
rtl?: boolean;
semantics?: SemanticState;
stack?: boolean;
threshold?: number;
top?: ComputedValue;
transitionName?: string;
};
export function parseMessageConfigure(value: unknown): MessageConfigure { validate(definitions.types, "MessageConfigure", value); return value as MessageConfigure; }
export type MessageDestroy = {
key?: ComputedValue;
};
export function parseMessageDestroy(value: unknown): MessageDestroy { validate(definitions.types, "MessageDestroy", value); return value as MessageDestroy; }
export type MessageOpen = {
args?: MessageArgs;
prepared?: PreparedContent;
source?: string;
};
export function parseMessageOpen(value: unknown): MessageOpen { validate(definitions.types, "MessageOpen", value); return value as MessageOpen; }
export type MessageRender = {
data: ComputedValue;
key: ComputedValue;
version: string;
};
export function parseMessageRender(value: unknown): MessageRender { validate(definitions.types, "MessageRender", value); return value as MessageRender; }
export type MessageRendererConfig = {
binding: Binding;
version: string;
};
export function parseMessageRendererConfig(value: unknown): MessageRendererConfig { validate(definitions.types, "MessageRendererConfig", value); return value as MessageRendererConfig; }
export type ModalClosableDefaults = {
attrs: Record<string,JSONValue>;
boolean?: boolean;
closeIcon?: ContentNode;
disabled?: boolean;
};
export function parseModalClosableDefaults(value: unknown): ModalClosableDefaults { validate(definitions.types, "ModalClosableDefaults", value); return value as ModalClosableDefaults; }
export type ModalConfig = {
afterClosableClose?: Binding;
afterClose?: Binding;
afterOpenChange?: Binding;
binding?: ValueBinding;
centered: boolean;
closable: boolean;
closeDisabled: boolean;
confirmLoading: boolean;
containerSelector: string;
destroyOnHidden: boolean;
events: (DOMListener)[];
focusTrap: boolean;
focusTriggerAfterClose: boolean;
forceRender: boolean;
hashClass: string;
height: ComputedValue;
iconPrefix: string;
inline: boolean;
keyboard: boolean;
loading: boolean;
mask: boolean;
maskBlur: boolean;
maskClosable: boolean;
maskTransitionName: string;
mousePosition?: ModalMousePosition;
onCancel?: Binding;
onClosableClose?: Binding;
onOk?: Binding;
open: boolean;
parent?: ModalServiceParent;
responsiveWidth: Record<string,ComputedValue>;
rootPrefix: string;
rtl: boolean;
scrollLock: boolean;
semantics: (SemanticState)[];
transitionName: string;
valueCodec?: Codec;
warnings: (DevWarning)[];
width: ComputedValue;
zIndex?: number;
zeroRuntime: boolean;
};
export function parseModalConfig(value: unknown): ModalConfig { validate(definitions.types, "ModalConfig", value); return value as ModalConfig; }
export type ModalDefaults = {
centered?: boolean;
closable?: ModalClosableDefaults;
closeIcon?: ContentNode;
errorIcon?: ContentNode;
focusable?: DrawerFocusableDefaults;
infoIcon?: ContentNode;
mask?: DrawerMaskDefaults;
semantic: SemanticDefaults;
successIcon?: ContentNode;
warningIcon?: ContentNode;
};
export function parseModalDefaults(value: unknown): ModalDefaults { validate(definitions.types, "ModalDefaults", value); return value as ModalDefaults; }
export type ModalMousePosition = {
x: number;
y: number;
};
export function parseModalMousePosition(value: unknown): ModalMousePosition { validate(definitions.types, "ModalMousePosition", value); return value as ModalMousePosition; }
export type ModalServiceConfig = {
renderer?: ModalServiceRenderer;
sources: (ModalServiceItem)[];
};
export function parseModalServiceConfig(value: unknown): ModalServiceConfig { validate(definitions.types, "ModalServiceConfig", value); return value as ModalServiceConfig; }
export type ModalServiceDestroy = {
all?: boolean;
key?: ComputedValue;
};
export function parseModalServiceDestroy(value: unknown): ModalServiceDestroy { validate(definitions.types, "ModalServiceDestroy", value); return value as ModalServiceDestroy; }
export type ModalServiceItem = {
afterClose?: Binding;
autoFocusButton: ComputedValue;
key: ComputedValue;
modalID: string;
onCancel?: Binding;
onOk?: Binding;
source: string;
type: "info" | "success" | "error" | "warning" | "confirm";
};
export function parseModalServiceItem(value: unknown): ModalServiceItem { validate(definitions.types, "ModalServiceItem", value); return value as ModalServiceItem; }
export type ModalServiceOpen = {
item?: ModalServiceItem;
prepared?: PreparedContent;
source?: string;
update?: boolean;
};
export function parseModalServiceOpen(value: unknown): ModalServiceOpen { validate(definitions.types, "ModalServiceOpen", value); return value as ModalServiceOpen; }
export type ModalServiceParent = {
cancelLoadingOverride?: boolean;
key: ComputedValue;
okLoadingOverride?: boolean;
owner: string;
};
export function parseModalServiceParent(value: unknown): ModalServiceParent { validate(definitions.types, "ModalServiceParent", value); return value as ModalServiceParent; }
export type ModalServiceRender = {
data: ComputedValue;
key: ComputedValue;
version: string;
};
export function parseModalServiceRender(value: unknown): ModalServiceRender { validate(definitions.types, "ModalServiceRender", value); return value as ModalServiceRender; }
export type ModalServiceRenderer = {
binding: Binding;
version: string;
};
export function parseModalServiceRenderer(value: unknown): ModalServiceRenderer { validate(definitions.types, "ModalServiceRenderer", value); return value as ModalServiceRenderer; }
export type Model = {
codec: Codec;
initial: JSONValue;
name: string;
};
export function parseModel(value: unknown): Model { validate(definitions.types, "Model", value); return value as Model; }
export type ModelPatch = {
merge: boolean;
path: (JSONValue)[];
value: JSONValue;
};
export function parseModelPatch(value: unknown): ModelPatch { validate(definitions.types, "ModelPatch", value); return value as ModelPatch; }
export type NotificationArgs = {
actions?: ContentNode;
attrs: Record<string,string>;
className: string;
closable?: boolean;
closeAttrs?: Record<string,string>;
closeIcon?: ContentNode;
description?: ContentNode;
duration?: ComputedValue;
icon?: ContentNode;
key?: ComputedValue;
onClick?: Binding;
onClosableClose?: Binding;
onClose?: Binding;
pauseOnHover?: boolean;
placement?: "top" | "topLeft" | "topRight" | "bottom" | "bottomLeft" | "bottomRight";
role: "alert" | "status";
semantics: SemanticState;
showProgress?: boolean;
title?: ContentNode;
type?: "success" | "info" | "warning" | "error";
};
export function parseNotificationArgs(value: unknown): NotificationArgs { validate(definitions.types, "NotificationArgs", value); return value as NotificationArgs; }
export type NotificationConfig = {
bottom?: number;
closeLabel: string;
container?: string;
containerFallback?: string;
defaults: NotificationArgs;
duration: ComputedValue;
hashClass: string;
iconPrefix: string;
maxCount?: number;
pauseOnHover: boolean;
placement: "top" | "topLeft" | "topRight" | "bottom" | "bottomLeft" | "bottomRight";
renderer?: NotificationRendererConfig;
rootPrefix: string;
rtl: boolean;
semantics: SemanticState;
showProgress: boolean;
sources: (NotificationArgs)[];
stack: boolean;
stackBinding?: ValueBinding;
threshold: number;
thresholdBinding?: ValueBinding;
top?: number;
zeroRuntime: boolean;
};
export function parseNotificationConfig(value: unknown): NotificationConfig { validate(definitions.types, "NotificationConfig", value); return value as NotificationConfig; }
export type NotificationConfigure = {
bottom?: number;
closable?: boolean;
closeIcon?: ContentNode;
container?: string;
duration?: ComputedValue;
maxCount?: number;
pauseOnHover?: boolean;
placement?: "top" | "topLeft" | "topRight" | "bottom" | "bottomLeft" | "bottomRight";
prefix?: string;
rtl?: boolean;
showProgress?: boolean;
top?: number;
};
export function parseNotificationConfigure(value: unknown): NotificationConfigure { validate(definitions.types, "NotificationConfigure", value); return value as NotificationConfigure; }
export type NotificationDefaults = {
closeIcon?: ContentNode;
semantic: SemanticDefaults;
};
export function parseNotificationDefaults(value: unknown): NotificationDefaults { validate(definitions.types, "NotificationDefaults", value); return value as NotificationDefaults; }
export type NotificationDestroy = {
key?: ComputedValue;
};
export function parseNotificationDestroy(value: unknown): NotificationDestroy { validate(definitions.types, "NotificationDestroy", value); return value as NotificationDestroy; }
export type NotificationOpen = {
args?: NotificationArgs;
prepared?: PreparedContent;
source?: string;
};
export function parseNotificationOpen(value: unknown): NotificationOpen { validate(definitions.types, "NotificationOpen", value); return value as NotificationOpen; }
export type NotificationRender = {
data: ComputedValue;
key: ComputedValue;
version: string;
};
export function parseNotificationRender(value: unknown): NotificationRender { validate(definitions.types, "NotificationRender", value); return value as NotificationRender; }
export type NotificationRendererConfig = {
binding: Binding;
version: string;
};
export function parseNotificationRendererConfig(value: unknown): NotificationRendererConfig { validate(definitions.types, "NotificationRendererConfig", value); return value as NotificationRendererConfig; }
export type OTPDefaults = {
semantic: SemanticDefaults;
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseOTPDefaults(value: unknown): OTPDefaults { validate(definitions.types, "OTPDefaults", value); return value as OTPDefaults; }
export type PageConfig = {
assetPrefix: string;
build: string;
contentRuntime?: ContentRuntime;
development?: boolean;
models: (Model)[];
protocol: number;
resources: (string)[];
scope: string;
semanticRuntime?: SemanticRuntime;
themeRuntime: ThemeRuntime;
themes: (ThemeScope)[];
transport: Transport;
};
export function parsePageConfig(value: unknown): PageConfig { validate(definitions.types, "PageConfig", value); return value as PageConfig; }
export type PaginationConfig = {
align: "" | "start" | "center" | "end";
binding?: ValueBinding;
boundary: number;
controlled: boolean;
current: ComputedValue;
customRender: boolean;
customSizeChanger?: boolean;
defaultCurrent: ComputedValue;
defaultPageSize: ComputedValue;
disabled: boolean;
events: (DOMListener)[];
goBoolean: boolean;
goButton: boolean;
hasTotal: boolean;
hashClass: string;
hideOnSinglePage: boolean;
iconPrefix: string;
listParent?: boolean;
locale: Record<string,string>;
onChange?: Binding;
onShowSizeChange?: Binding;
pageSize: ComputedValue;
pageSizeBinding?: ValueBinding;
pageSizeCodec?: Codec;
pageSizeControlled: boolean;
pageSizeOptions: (number)[];
queries: Record<string,string>;
quick: boolean;
readOnly: boolean;
renderer?: PaginationRendererConfig;
responsive: boolean;
rootPrefix: string;
rtl: boolean;
selectID: string;
semantics: (SemanticState)[];
showLessItems: boolean;
showPrevNextJumpers: boolean;
showSizeChanger: boolean;
showTitle: boolean;
simple: boolean;
size: "" | "small" | "middle" | "large";
total: number;
valueCodec?: Codec;
variant: "outlined" | "filled" | "borderless" | "underlined";
variantSource: VariantSource;
warnings: (DevWarning)[];
zeroRuntime: boolean;
};
export function parsePaginationConfig(value: unknown): PaginationConfig { validate(definitions.types, "PaginationConfig", value); return value as PaginationConfig; }
export type PaginationDefaults = {
semantic: SemanticDefaults;
showSizeChanger?: boolean;
sizeChanger?: PaginationSizeChanger;
totalBoundaryShowSizeChanger?: number;
};
export function parsePaginationDefaults(value: unknown): PaginationDefaults { validate(definitions.types, "PaginationDefaults", value); return value as PaginationDefaults; }
export type PaginationRendererConfig = {
bank: string;
binding: Binding;
version: string;
};
export function parsePaginationRendererConfig(value: unknown): PaginationRendererConfig { validate(definitions.types, "PaginationRendererConfig", value); return value as PaginationRendererConfig; }
export type PaginationSizeChanger = {
matchWidth?: boolean;
placement?: string;
popupClassName?: string;
popupContainer?: string;
showSearch?: boolean;
virtual?: boolean;
};
export function parsePaginationSizeChanger(value: unknown): PaginationSizeChanger { validate(definitions.types, "PaginationSizeChanger", value); return value as PaginationSizeChanger; }
export type PopconfirmConfig = {
disabled: boolean;
loadingOverride: boolean;
onCancel?: Binding;
onConfirm?: Binding;
onPopupClick?: Binding;
prefix: string;
};
export function parsePopconfirmConfig(value: unknown): PopconfirmConfig { validate(definitions.types, "PopconfirmConfig", value); return value as PopconfirmConfig; }
export type PopconfirmDefaults = {
arrow?: boolean;
enterDelay?: number;
leaveDelay?: number;
pointAtCenter?: boolean;
semantic: SemanticDefaults;
trigger?: (string)[];
};
export function parsePopconfirmDefaults(value: unknown): PopconfirmDefaults { validate(definitions.types, "PopconfirmDefaults", value); return value as PopconfirmDefaults; }
export type PopoverDefaults = {
arrow?: boolean;
enterDelay?: number;
leaveDelay?: number;
pointAtCenter?: boolean;
semantic: SemanticDefaults;
trigger?: (string)[];
};
export function parsePopoverDefaults(value: unknown): PopoverDefaults { validate(definitions.types, "PopoverDefaults", value); return value as PopoverDefaults; }
export type PopoverOverlay = {
contentBinding?: ValueBinding;
contentRenderable: boolean;
titleBinding?: ValueBinding;
titleRenderable: boolean;
};
export function parsePopoverOverlay(value: unknown): PopoverOverlay { validate(definitions.types, "PopoverOverlay", value); return value as PopoverOverlay; }
export type PopoverPanelConfig = {
antPrefix: string;
semantics: (SemanticState)[];
};
export function parsePopoverPanelConfig(value: unknown): PopoverPanelConfig { validate(definitions.types, "PopoverPanelConfig", value); return value as PopoverPanelConfig; }
export type PreparedContent = {
html: string;
models: (Model)[];
owner: string;
source: string;
themes: (ThemeScope)[];
};
export function parsePreparedContent(value: unknown): PreparedContent { validate(definitions.types, "PreparedContent", value); return value as PreparedContent; }
export type ProgressConfig = {
ariaNowOverride: boolean;
binding?: ValueBinding;
events: (DOMListener)[];
formatHTML: string;
formatTemplate?: string;
formatTitle?: string;
gapDegreeBinding?: ValueBinding;
gapPlacementBinding?: ValueBinding;
gradientId: string;
iconPrefix: string;
icons: Record<string,string>;
parameters: ProgressParameters;
semantics: (SemanticState)[];
stepCountBinding?: ValueBinding;
stepGapBinding?: ValueBinding;
successBinding?: ValueBinding;
warnings: (DevWarning)[];
};
export function parseProgressConfig(value: unknown): ProgressConfig { validate(definitions.types, "ProgressConfig", value); return value as ProgressConfig; }
export type ProgressIndicatorConfig = {
semantics: (SemanticState)[];
};
export function parseProgressIndicatorConfig(value: unknown): ProgressIndicatorConfig { validate(definitions.types, "ProgressIndicatorConfig", value); return value as ProgressIndicatorConfig; }
export type ProgressParameters = {
bright: boolean;
color: string;
colorKind: "" | "solid" | "list" | "gradient";
colors: (string)[];
customFormat: boolean;
customRounded: number;
gapDegree: number;
gapPlacement: "" | "top" | "bottom" | "left" | "right" | "start" | "end";
gradientDirection: string;
gradientFrom: string;
gradientTo: string;
hasGap: boolean;
hasGradientDirection: boolean;
hasSizeHeight: boolean;
hasSizeWidth: boolean;
hasStrokeWidth: boolean;
hasSuccess: boolean;
infoAlign: "start" | "center" | "end";
infoPosition: "inner" | "outer";
legacyWidth: number;
linecap: "round" | "butt" | "square";
percent: number;
railColor: string;
rounding: "" | "round" | "floor" | "ceil" | "custom";
rtl: boolean;
showInfo: boolean;
sizeHeight: number;
sizeKind: "undefined" | "preset" | "number" | "pair" | "object";
sizePreset: "" | "small" | "medium" | "default";
sizeWidth: number;
sizeWidthIsString: boolean;
sizeWidthText: string;
status: "" | "normal" | "active" | "exception" | "success";
stepsCount: number;
stepsGap: number;
stepsKind: "undefined" | "number" | "object";
stops: (ProgressStop)[];
strokeWidth: number;
successColor: string;
successPercent: number;
type: "line" | "circle" | "dashboard";
};
export function parseProgressParameters(value: unknown): ProgressParameters { validate(definitions.types, "ProgressParameters", value); return value as ProgressParameters; }
export type ProgressStop = {
color: string;
key: string;
position: number;
valid: boolean;
};
export function parseProgressStop(value: unknown): ProgressStop { validate(definitions.types, "ProgressStop", value); return value as ProgressStop; }
export type QRCodeConfig = {
bgColor: string;
binding?: ValueBinding;
color?: string;
events: (DOMListener)[];
hashClass: string;
icon: string;
iconRatio?: number;
input: QRCodePlanInput;
levelBinding?: ValueBinding;
onRefresh?: Binding;
renderMode?: "browser" | "server";
semantics: (SemanticState)[];
sizeBinding?: ValueBinding;
status: string;
type: string;
warnings?: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseQRCodeConfig(value: unknown): QRCodeConfig { validate(definitions.types, "QRCodeConfig", value); return value as QRCodeConfig; }
export type QRCodeExcavation = {
h: number;
w: number;
x: number;
y: number;
};
export function parseQRCodeExcavation(value: unknown): QRCodeExcavation { validate(definitions.types, "QRCodeExcavation", value); return value as QRCodeExcavation; }
export type QRCodeImage = {
crossOrigin: string;
excavation?: QRCodeExcavation;
h: number;
opacity: number;
w: number;
x: number;
y: number;
};
export function parseQRCodeImage(value: unknown): QRCodeImage { validate(definitions.types, "QRCodeImage", value); return value as QRCodeImage; }
export type QRCodePlan = {
cells: ((boolean)[])[];
image?: QRCodeImage;
margin: number;
numCells: number;
path: string;
svgPath: string;
};
export function parseQRCodePlan(value: unknown): QRCodePlan { validate(definitions.types, "QRCodePlan", value); return value as QRCodePlan; }
export type QRCodePlanInput = {
boostLevel?: boolean;
icon: boolean;
iconHeight: number;
iconWidth: number;
level: "L" | "M" | "Q" | "H";
marginSize?: number;
size: number;
value: JSONValue;
};
export function parseQRCodePlanInput(value: unknown): QRCodePlanInput { validate(definitions.types, "QRCodePlanInput", value); return value as QRCodePlanInput; }
export type RadioConfig = {
antPrefix: string;
binding?: ValueBinding;
button: boolean;
checked: boolean;
click?: Binding;
controlled: boolean;
disabled: boolean;
disabledWhen?: Condition;
eventValue: JSONValue;
events: (DOMListener)[];
group?: RadioContext;
onChange?: Binding;
semantics: (SemanticState)[];
stored?: JSONValue;
value: ComputedValue;
warnings?: (DevWarning)[];
wrapperChecked: boolean;
};
export function parseRadioConfig(value: unknown): RadioConfig { validate(definitions.types, "RadioConfig", value); return value as RadioConfig; }
export type RadioContext = {
block: boolean;
disabled: boolean;
inForm: boolean;
item: Codec;
itemSemantics?: SemanticState;
name?: string;
optionType: "" | "default" | "button";
owner: string;
prefix: string;
value: ComputedValue;
};
export function parseRadioContext(value: unknown): RadioContext { validate(definitions.types, "RadioContext", value); return value as RadioContext; }
export type RadioGroupConfig = {
antPrefix: string;
binding?: ValueBinding;
context: RadioContext;
controlled: boolean;
events: (DOMListener)[];
onChange?: Binding;
semantics: (SemanticState)[];
};
export function parseRadioGroupConfig(value: unknown): RadioGroupConfig { validate(definitions.types, "RadioGroupConfig", value); return value as RadioGroupConfig; }
export type RangePickerDefaults = {
class: string;
separator?: ContentNode;
style: Record<string,string>;
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseRangePickerDefaults(value: unknown): RangePickerDefaults { validate(definitions.types, "RangePickerDefaults", value); return value as RangePickerDefaults; }
export type RateConfig = {
allowClear: boolean;
allowHalf: boolean;
autoFocus: boolean;
binding?: ValueBinding;
controlled: boolean;
count: number;
customRender: boolean;
defaultValue: ComputedValue;
disabled: boolean;
disabledWhen?: Condition;
events: (DOMListener)[];
hashClass: string;
keyboard: boolean;
onBlur?: Binding;
onChange?: Binding;
onFocus?: Binding;
onHoverChange?: Binding;
onKeyDown?: Binding;
onMouseEnter?: Binding;
onMouseLeave?: Binding;
renderer?: RateRendererConfig;
rtl: boolean;
semantics: (SemanticState)[];
tabIndex: number;
value: ComputedValue;
valueCodec: Codec;
zeroRuntime: boolean;
};
export function parseRateConfig(value: unknown): RateConfig { validate(definitions.types, "RateConfig", value); return value as RateConfig; }
export type RateRendererConfig = {
bank: string;
binding: Binding;
disabled: boolean;
display: ComputedValue;
focused: boolean;
version: string;
};
export function parseRateRendererConfig(value: unknown): RateRendererConfig { validate(definitions.types, "RateRendererConfig", value); return value as RateRendererConfig; }
export type Resource = {
build: string;
css: (Asset)[];
id: string;
imports: (string)[];
js: (Asset)[];
};
export function parseResource(value: unknown): Resource { validate(definitions.types, "Resource", value); return value as Resource; }
export type Response = {
build: string;
error?: string;
fragments: (Fragment)[];
operations: (Command)[];
outcome: "ok" | "invalid" | "error";
protocol: number;
region: string;
request: string;
resources: (Resource)[];
revision: number;
scope: string;
sequence: number;
validation?: ValidationResult;
};
export function parseResponse(value: unknown): Response { validate(definitions.types, "Response", value); return value as Response; }
export type ResultConfig = {
events: (DOMListener)[];
iconPrefix: string;
semantics: (SemanticState)[];
warnings?: (DevWarning)[];
};
export function parseResultConfig(value: unknown): ResultConfig { validate(definitions.types, "ResultConfig", value); return value as ResultConfig; }
export type SegmentedConfig = {
binding?: ValueBinding;
changeCodec: Codec;
controlled: boolean;
defaultValue: ComputedValue;
disabled: boolean;
disabledWhen?: Condition;
events: (DOMListener)[];
hashClass: string;
motionName: string;
name?: string;
onChange?: Binding;
options: (SegmentedOption)[];
semantics: (SemanticState)[];
value: ComputedValue;
valueCodec: Codec;
vertical: boolean;
zeroRuntime: boolean;
};
export function parseSegmentedConfig(value: unknown): SegmentedConfig { validate(definitions.types, "SegmentedConfig", value); return value as SegmentedConfig; }
export type SegmentedOption = {
disabled: boolean;
value: ComputedValue;
};
export function parseSegmentedOption(value: unknown): SegmentedOption { validate(definitions.types, "SegmentedOption", value); return value as SegmentedOption; }
export type SelectBoxConfig = {
allowClear: boolean;
animation?: string;
autoClearSearchValue: boolean;
autoComplete?: string;
autoFocus: boolean;
backfill?: boolean;
baseSelect?: ComputedValue;
baseSelectComponent?: "cascader" | "treeSelect";
baseSelectParts?: (string)[];
baseSelectTag?: boolean;
binding?: ValueBinding;
builtinPlacements?: Record<string,TooltipAlign>;
callerClass: string;
changeCodec: Codec;
clearLabel: string;
clearTabIndex?: number;
compactClass: string;
controlled: boolean;
customInput?: SelectCustomInput;
defaultActiveFirstOption: boolean;
disabled: boolean;
disabledWhen?: Condition;
events: (DOMListener)[];
fieldNames: SelectFieldNames;
filterExpr?: Expression;
filterOption: boolean;
filterSort?: Expression;
forceArrow?: boolean;
hasFeedback: boolean;
hashClass: string;
hideSelected?: boolean;
labelInValue: boolean;
listHeight: number;
listItemHeight: number;
loading: boolean;
maxCount?: number;
maxTagCount?: JSONValue;
maxTagTextLength?: number;
mode: "" | "multiple" | "tags" | "combobox";
onActive?: Binding;
onBlur?: Binding;
onChange?: Binding;
onClear?: Binding;
onDeselect?: Binding;
onFocus?: Binding;
onInputKeyDown?: Binding;
onOpenChange?: Binding;
onPopupScroll?: Binding;
onSearch?: Binding;
onSelect?: Binding;
open: boolean;
openControlled: boolean;
openOnFocus?: boolean;
optionFilterProp: (string)[];
optionLabelProp: string;
optionMetadata: (SelectOptionMetadata)[];
options: JSONValue;
optionsExpr?: Expression;
optionsSource?: SelectOptionsSource;
ownsPresentationContent: boolean;
placement: string;
placementBinding?: ValueBinding;
popupAlign?: TooltipAlign;
popupClassName: string;
popupContainer: string;
popupMatchSelectWidth: JSONValue;
popupOverflow?: "viewport" | "scroll";
popupStyle: Record<string,string>;
popupTemplate?: "wrap" | "replace";
preparedContent: boolean;
presentation: Record<string,SelectSlot>;
providerSuffixConditions?: (Expression)[];
renderer?: SelectRendererConfig;
rootClass: string;
searchControlled: boolean;
searchEnabled: boolean;
searchValue: string;
semantics: (SemanticState)[];
showArrow: boolean;
showScrollBar?: boolean;
sizeBinding?: ValueBinding;
status: "" | "error" | "warning" | "success" | "validating";
suffixConditions?: (Expression)[];
tokenSeparatorExpr?: Expression;
tokenSeparators: (string)[];
transitionName?: string;
value?: JSONValue;
valueCodec: Codec;
variant: "outlined" | "borderless" | "filled" | "underlined";
variantSource: VariantSource;
virtual: boolean;
};
export function parseSelectBoxConfig(value: unknown): SelectBoxConfig { validate(definitions.types, "SelectBoxConfig", value); return value as SelectBoxConfig; }
export type SelectClearSpec = {
disabled?: boolean;
enabled: boolean;
icon?: ContentNode;
label?: JSONValue;
object: boolean;
tabIndex?: number;
};
export function parseSelectClearSpec(value: unknown): SelectClearSpec { validate(definitions.types, "SelectClearSpec", value); return value as SelectClearSpec; }
export type SelectControl = {
action: "focus" | "blur" | "scroll" | "remove" | "refresh";
focus?: SelectFocusOptions;
scroll?: JSONValue;
value?: ComputedValue;
};
export function parseSelectControl(value: unknown): SelectControl { validate(definitions.types, "SelectControl", value); return value as SelectControl; }
export type SelectCustomInput = {
id: string;
ownedAttrs?: (string)[];
root: string;
valueOwned: boolean;
};
export function parseSelectCustomInput(value: unknown): SelectCustomInput { validate(definitions.types, "SelectCustomInput", value); return value as SelectCustomInput; }
export type SelectDefaults = {
allowClear?: SelectClearSpec;
autoComplete?: string;
clearIcon?: ContentNode;
loadingIcon?: ContentNode;
menuItemSelectedIcon?: ContentNode;
removeIcon?: ContentNode;
searchIcon?: ContentNode;
semantic: SemanticDefaults;
showSearch?: SelectSearchSpec;
suffixIcon?: ContentNode;
suffixRender?: (SelectSuffixRule)[];
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseSelectDefaults(value: unknown): SelectDefaults { validate(definitions.types, "SelectDefaults", value); return value as SelectDefaults; }
export type SelectFieldNames = {
groupLabel: string;
label: string;
options: string;
value: string;
};
export function parseSelectFieldNames(value: unknown): SelectFieldNames { validate(definitions.types, "SelectFieldNames", value); return value as SelectFieldNames; }
export type SelectFocusOptions = {
focusVisible?: boolean;
preventScroll: boolean;
};
export function parseSelectFocusOptions(value: unknown): SelectFocusOptions { validate(definitions.types, "SelectFocusOptions", value); return value as SelectFocusOptions; }
export type SelectOptionMetadata = {
labels?: JSONValue;
path: (number)[];
styleKey?: string;
};
export function parseSelectOptionMetadata(value: unknown): SelectOptionMetadata { validate(definitions.types, "SelectOptionMetadata", value); return value as SelectOptionMetadata; }
export type SelectOptionsSource = {
binding: Binding;
model: string;
};
export function parseSelectOptionsSource(value: unknown): SelectOptionsSource { validate(definitions.types, "SelectOptionsSource", value); return value as SelectOptionsSource; }
export type SelectRendererConfig = {
banks: Record<string,string>;
binding: Binding;
label: boolean;
option: boolean;
popup: boolean;
rest: boolean;
tag: boolean;
version: string;
};
export function parseSelectRendererConfig(value: unknown): SelectRendererConfig { validate(definitions.types, "SelectRendererConfig", value); return value as SelectRendererConfig; }
export type SelectSearchProperties = {
names: (string)[];
};
export function parseSelectSearchProperties(value: unknown): SelectSearchProperties { validate(definitions.types, "SelectSearchProperties", value); return value as SelectSearchProperties; }
export type SelectSearchSpec = {
autoClearSearchValue?: boolean;
enabled: boolean;
filterExpr?: Expression;
filterOption?: boolean;
filterSort?: Expression;
object: boolean;
onSearch?: Binding;
optionFilterProp?: SelectSearchProperties;
searchIcon?: ContentNode;
searchValue?: string;
};
export function parseSelectSearchSpec(value: unknown): SelectSearchSpec { validate(definitions.types, "SelectSearchSpec", value); return value as SelectSearchSpec; }
export type SelectSlot = {
boolean?: boolean;
content?: string;
kind: "undefined" | "null" | "bool" | "text" | "number" | "element";
number?: number;
text?: string;
};
export function parseSelectSlot(value: unknown): SelectSlot { validate(definitions.types, "SelectSlot", value); return value as SelectSlot; }
export type SelectSuffixRule = {
content?: ContentNode;
when: Expression;
};
export function parseSelectSuffixRule(value: unknown): SelectSuffixRule { validate(definitions.types, "SelectSuffixRule", value); return value as SelectSuffixRule; }
export type SemanticDefaults = {
class: string;
classNames: Record<string,string>;
resolve?: SemanticResolverRef;
style: Record<string,string>;
styles: (SemanticStyle)[];
};
export function parseSemanticDefaults(value: unknown): SemanticDefaults { validate(definitions.types, "SemanticDefaults", value); return value as SemanticDefaults; }
export type SemanticResolverDefinition = {
component: string;
name: string;
};
export function parseSemanticResolverDefinition(value: unknown): SemanticResolverDefinition { validate(definitions.types, "SemanticResolverDefinition", value); return value as SemanticResolverDefinition; }
export type SemanticResolverRef = {
component: string;
name: string;
registry: string;
};
export function parseSemanticResolverRef(value: unknown): SemanticResolverRef { validate(definitions.types, "SemanticResolverRef", value); return value as SemanticResolverRef; }
export type SemanticRuntime = {
definitions: (SemanticResolverDefinition)[];
stamp: string;
};
export function parseSemanticRuntime(value: unknown): SemanticRuntime { validate(definitions.types, "SemanticRuntime", value); return value as SemanticRuntime; }
export type SemanticState = {
classNames: Record<string,string>;
key: string;
styles: (SemanticStyle)[];
};
export function parseSemanticState(value: unknown): SemanticState { validate(definitions.types, "SemanticState", value); return value as SemanticState; }
export type SemanticStyle = {
numberProperties?: (string)[];
order?: (string)[];
part: string;
properties: Record<string,string>;
};
export function parseSemanticStyle(value: unknown): SemanticStyle { validate(definitions.types, "SemanticStyle", value); return value as SemanticStyle; }
export type SiderOptions = {
binding?: ValueBinding;
breakpoint: string;
collapsed: boolean;
collapsible: boolean;
controlled: boolean;
iconPrefix: string;
onBreakpoint?: Binding;
onCollapse?: Binding;
prepared: boolean;
reverse: boolean;
trigger: "hidden" | "default" | "custom";
zero: boolean;
};
export function parseSiderOptions(value: unknown): SiderOptions { validate(definitions.types, "SiderOptions", value); return value as SiderOptions; }
export type SiderOwner = {
collapsed: boolean;
owner: string;
};
export function parseSiderOwner(value: unknown): SiderOwner { validate(definitions.types, "SiderOwner", value); return value as SiderOwner; }
export type SkeletonConfig = {
active: boolean;
kind: "main" | "avatar" | "button" | "input" | "image" | "node";
rows: number;
semantics: (SemanticState)[];
warnings?: (DevWarning)[];
};
export function parseSkeletonConfig(value: unknown): SkeletonConfig { validate(definitions.types, "SkeletonConfig", value); return value as SkeletonConfig; }
export type SliderConfig = {
allowCross: boolean;
ariaDescribedBy?: JSONValue;
ariaLabel: JSONValue;
ariaLabelledBy: JSONValue;
ariaRequired?: boolean;
ariaValueText: (Expression)[];
ariaValueTextSingle: boolean;
autoFocus: boolean;
binding?: ValueBinding;
changeCodec: Codec;
controlled: boolean;
count?: number;
defaultValue?: JSONValue;
disabled: JSONValue;
disabledWhen?: Condition;
dotStyles: (SliderDotStyle)[];
dots: boolean;
draggableTrack: boolean;
editable: boolean;
events: (DOMListener)[];
handleDisabledWhen?: (Condition)[];
handleStyles: (SemanticStyle)[];
hashClass: string;
iconPrefix: string;
included: boolean;
keyboard: boolean;
marks: (SliderMark)[];
max: number;
maxCount?: number;
min: number;
minCount: number;
onAfterChange?: Binding;
onBeforeChange?: Binding;
onBlur?: Binding;
onChange?: Binding;
onChangeComplete?: Binding;
onFocus?: Binding;
pushable: ComputedValue;
railStyle: SemanticStyle;
range: boolean;
reverse: boolean;
rootPrefix: string;
rtl: boolean;
semantics: (SemanticState)[];
startPoint?: number;
step: ComputedValue;
tabIndex: JSONValue;
tooltipActiveHandle: boolean;
tooltipEnabled: boolean;
tooltipFormatter?: Expression;
tooltipOpen?: boolean;
track: boolean;
trackStyles: (SemanticStyle)[];
value?: JSONValue;
valueCodec: Codec;
vertical: boolean;
zeroRuntime: boolean;
};
export function parseSliderConfig(value: unknown): SliderConfig { validate(definitions.types, "SliderConfig", value); return value as SliderConfig; }
export type SliderDotStyle = {
active: SemanticStyle;
normal: SemanticStyle;
value: number;
};
export function parseSliderDotStyle(value: unknown): SliderDotStyle { validate(definitions.types, "SliderDotStyle", value); return value as SliderDotStyle; }
export type SliderMark = {
style: SemanticStyle;
value: number;
};
export function parseSliderMark(value: unknown): SliderMark { validate(definitions.types, "SliderMark", value); return value as SliderMark; }
export type SpaceConfig = {
events: (DOMListener)[];
kind: "space" | "compact" | "addon";
semantics: (SemanticState)[];
warnings?: (DevWarning)[];
};
export function parseSpaceConfig(value: unknown): SpaceConfig { validate(definitions.types, "SpaceConfig", value); return value as SpaceConfig; }
export type SpaceDefaults = {
semantic: SemanticDefaults;
size?: SpaceSize;
};
export function parseSpaceDefaults(value: unknown): SpaceDefaults { validate(definitions.types, "SpaceDefaults", value); return value as SpaceDefaults; }
export type SpaceGap = {
number?: number;
preset?: "small" | "medium" | "middle" | "large";
};
export function parseSpaceGap(value: unknown): SpaceGap { validate(definitions.types, "SpaceGap", value); return value as SpaceGap; }
export type SpaceSize = {
horizontal: SpaceGap;
pair: boolean;
vertical: SpaceGap;
};
export function parseSpaceSize(value: unknown): SpaceSize { validate(definitions.types, "SpaceSize", value); return value as SpaceSize; }
export type SpinConfig = {
ariaBusyOverride: boolean;
auto: boolean;
binding?: ValueBinding;
customIndicator: boolean;
delay: number;
emptyIndicator: boolean;
events: (DOMListener)[];
fullscreen: boolean;
hasChildren: boolean;
hasPercent: boolean;
percent: number;
percentBinding?: ValueBinding;
semantics: (SemanticState)[];
spinning: boolean;
warnings?: (DevWarning)[];
};
export function parseSpinConfig(value: unknown): SpinConfig { validate(definitions.types, "SpinConfig", value); return value as SpinConfig; }
export type SpinDefaults = {
emptyIndicator?: boolean;
indicator?: ContentRef;
indicatorNode?: ContentNode;
semantic: SemanticDefaults;
};
export function parseSpinDefaults(value: unknown): SpinDefaults { validate(definitions.types, "SpinDefaults", value); return value as SpinDefaults; }
export type SplitterConfig = {
binding?: ValueBinding;
collapseMotion: boolean;
customDraggerIcon: boolean;
customEndIcon: boolean;
customStartIcon: boolean;
destroyOnHidden: boolean;
events: (DOMListener)[];
hashClass: string;
lazy: boolean;
onCollapse?: Binding;
onDraggerDoubleClick?: Binding;
onResize?: Binding;
onResizeEnd?: Binding;
onResizeStart?: Binding;
orientation: "horizontal" | "vertical";
panels: (SplitterPanel)[];
resetBinding?: ValueBinding;
rootPrefix: string;
rtl: boolean;
semantics: (SemanticState)[];
valueCodec?: Codec;
warnings: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseSplitterConfig(value: unknown): SplitterConfig { validate(definitions.types, "SplitterConfig", value); return value as SplitterConfig; }
export type SplitterPanel = {
collapseEnd: boolean;
collapseStart: boolean;
defaultSize: ComputedValue;
destroyOnHidden: boolean;
max: ComputedValue;
min: ComputedValue;
resizable: boolean;
resizableBinding?: ValueBinding;
showCollapseIcon: "auto" | "true" | "false";
size: ComputedValue;
};
export function parseSplitterPanel(value: unknown): SplitterPanel { validate(definitions.types, "SplitterPanel", value); return value as SplitterPanel; }
export type StateViewConfig = {
show?: Condition;
text?: ValueBinding;
};
export function parseStateViewConfig(value: unknown): StateViewConfig { validate(definitions.types, "StateViewConfig", value); return value as StateViewConfig; }
export type StatisticConfig = {
events: (DOMListener)[];
hashClass: string;
semantics: (SemanticState)[];
timer?: StatisticTimerConfig;
warnings?: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseStatisticConfig(value: unknown): StatisticConfig { validate(definitions.types, "StatisticConfig", value); return value as StatisticConfig; }
export type StatisticTimerConfig = {
changeCodec: Codec;
format: string;
onChange?: Binding;
onFinish?: Binding;
type: "countdown" | "countup";
value: ComputedValue;
};
export function parseStatisticTimerConfig(value: unknown): StatisticTimerConfig { validate(definitions.types, "StatisticTimerConfig", value); return value as StatisticTimerConfig; }
export type StepPlanInput = {
current: number;
direction: string;
initial: number;
items: (StepPlanSource)[];
labelPlacement: string;
maxCount?: number;
orientation: string;
percent?: number;
progressDot: boolean;
responsive: boolean;
status: string;
titlePlacement: string;
type: string;
xs: boolean;
};
export function parseStepPlanInput(value: unknown): StepPlanInput { validate(definitions.types, "StepPlanInput", value); return value as StepPlanInput; }
export type StepPlanSource = {
status: string;
};
export function parseStepPlanSource(value: unknown): StepPlanSource { validate(definitions.types, "StepPlanSource", value); return value as StepPlanSource; }
export type StepsConfig = {
binding?: ValueBinding;
component: string;
componentPrefix?: string;
ellipsis: boolean;
events: (DOMListener)[];
hashClass: string;
input: StepPlanInput;
itemCountBinding?: ValueBinding;
itemTag: string;
items: (StepsItem)[];
offset: number;
onChange?: Binding;
queries: Record<string,string>;
railFollowPrevStatus: boolean;
rootPrefix: string;
rootTag: string;
semantics: (SemanticState)[];
size: string;
valueCodec: Codec;
variant: string;
warnings?: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseStepsConfig(value: unknown): StepsConfig { validate(definitions.types, "StepsConfig", value); return value as StepsConfig; }
export type StepsItem = {
contentTruthy: boolean;
customIcon: boolean;
disabled: boolean;
events: (DOMListener)[];
iconRenderable: boolean;
key: ComputedValue;
onClick?: Binding;
};
export function parseStepsItem(value: unknown): StepsItem { validate(definitions.types, "StepsItem", value); return value as StepsItem; }
export type StepsPlan = {
canApplyMaxCount: boolean;
display: (StepsPlanItem)[];
mappedDisplayCurrent: number;
orientation: string;
percent?: number;
titlePlacement: string;
type: string;
};
export function parseStepsPlan(value: unknown): StepsPlan { validate(definitions.types, "StepsPlan", value); return value as StepsPlan; }
export type StepsPlanItem = {
active: boolean;
index: number;
nextIndex: number;
nextStatus: string;
previousIndex: number;
sourceIndex: number;
status: string;
};
export function parseStepsPlanItem(value: unknown): StepsPlanItem { validate(definitions.types, "StepsPlanItem", value); return value as StepsPlanItem; }
export type SwitchConfig = {
autoFocus: boolean;
binding?: ValueBinding;
checked: boolean;
controlled: boolean;
disabled: boolean;
disabledWhen?: Condition;
events: (DOMListener)[];
loading: boolean;
onChange?: Binding;
onClick?: Binding;
semantics: (SemanticState)[];
warnings?: (DevWarning)[];
};
export function parseSwitchConfig(value: unknown): SwitchConfig { validate(definitions.types, "SwitchConfig", value); return value as SwitchConfig; }
export type TableBodyProps = {
cells: (TableCellProps)[];
index: number;
props: TableNativeProps;
row: JSONValue;
rowClassName: string;
};
export function parseTableBodyProps(value: unknown): TableBodyProps { validate(definitions.types, "TableBodyProps", value); return value as TableBodyProps; }
export type TableCellProps = {
column: string;
props: TableNativeProps;
};
export function parseTableCellProps(value: unknown): TableCellProps { validate(definitions.types, "TableCellProps", value); return value as TableCellProps; }
export type TableCellSource = {
column: string;
row: JSONValue;
source: string;
};
export function parseTableCellSource(value: unknown): TableCellSource { validate(definitions.types, "TableCellSource", value); return value as TableCellSource; }
export type TableColumn = {
align: string;
children?: (TableColumn)[];
class: string;
colSpan?: number;
dataIndex?: JSONValue;
defaultFilteredValue?: JSONValue;
defaultSortOrder?: JSONValue;
ellipsis?: JSONValue;
filterDropdown?: JSONValue;
filterDropdownProps?: TableFilterDropdownProps;
filterIcon?: JSONValue;
filterMode?: "menu" | "tree";
filterMultiple?: boolean;
filterOnClose?: boolean;
filterResetToDefaultFilteredValue: boolean;
filterSearch?: boolean;
filterSearchExpression?: Expression;
filtered?: boolean;
filteredValue?: JSONValue;
filters?: (TableFilter)[];
fixed?: JSONValue;
hidden: boolean;
key: string;
minWidth?: number;
onCell: boolean;
onFilter?: Expression;
onHeaderCell: boolean;
render: boolean;
renderFilterDropdown?: boolean;
renderFilterIcon?: boolean;
responsive?: (string)[];
rowScope: "" | "row" | "rowgroup";
rowSpan?: number;
shouldCellUpdate?: Expression;
sortDirections?: (string)[];
sortMultiple?: number;
sortOrder?: JSONValue;
sorter?: Expression;
title: string;
titleValue: JSONValue;
width?: JSONValue;
};
export function parseTableColumn(value: unknown): TableColumn { validate(definitions.types, "TableColumn", value); return value as TableColumn; }
export type TableConfig = {
bordered: boolean;
callerClass: string;
cells: (TableCellSource)[];
columns: (TableColumn)[];
customExpansion?: boolean;
customStructure?: boolean;
elementProps: TableElementProps;
expandable?: TableExpandable;
expanded?: (TableExpandedSource)[];
hashClass: string;
iconPrefix: string;
loading: boolean;
locale: Record<string,JSONValue>;
onChange?: Binding;
onScroll?: Binding;
pagination?: TablePagination;
prefix: string;
renderContext?: TableRenderContext;
renderState?: JSONValue;
renderer?: TableRenderer;
rootClass: string;
rootPrefix: string;
rowHoverable?: boolean;
rows: (TableRow)[];
rtl: boolean;
scroll?: TableScroll;
selection?: TableSelection;
semantics: (SemanticState)[];
showHeader: boolean;
size: string;
sticky?: TableSticky;
summary?: TableSummary;
tableLayout?: "auto" | "fixed";
virtual: boolean;
virtualFrame?: TableVirtualFrame;
virtualToken?: Record<string,JSONValue>;
zeroRuntime: boolean;
};
export function parseTableConfig(value: unknown): TableConfig { validate(definitions.types, "TableConfig", value); return value as TableConfig; }
export type TableControl = {
action: "scroll" | "selection";
align?: "nearest" | "start" | "center" | "end";
index?: number;
key?: JSONValue;
offset?: number;
top?: number;
};
export function parseTableControl(value: unknown): TableControl { validate(definitions.types, "TableControl", value); return value as TableControl; }
export type TableDefaults = {
rowKey: string;
scroll?: TableScroll;
semantic: SemanticDefaults;
};
export function parseTableDefaults(value: unknown): TableDefaults { validate(definitions.types, "TableDefaults", value); return value as TableDefaults; }
export type TableElementProps = {
body: (TableBodyProps)[];
dynamicRows: boolean;
header: (TableHeaderProps)[];
onHeaderRow: boolean;
onRow: boolean;
rowClassCallback: boolean;
rowClassName: string;
};
export function parseTableElementProps(value: unknown): TableElementProps { validate(definitions.types, "TableElementProps", value); return value as TableElementProps; }
export type TableExpandable = {
binding?: ValueBinding;
childrenColumnName: string;
codec: Codec;
columnTitle?: string;
columnWidth?: JSONValue;
controlled: boolean;
defaultExpandAllRows: boolean;
defaultKeys?: JSONValue;
expandRowByClick: boolean;
expandedRowRender: boolean;
fixed?: JSONValue;
forceRender?: boolean;
indentSize?: number;
keys: JSONValue;
onExpand?: Binding;
onExpandAll?: Binding;
onExpandedRowsChange?: Binding;
rowExpandable?: Expression;
showExpandAll?: boolean;
showExpandColumn?: boolean;
};
export function parseTableExpandable(value: unknown): TableExpandable { validate(definitions.types, "TableExpandable", value); return value as TableExpandable; }
export type TableExpandedSource = {
row: JSONValue;
source: string;
};
export function parseTableExpandedSource(value: unknown): TableExpandedSource { validate(definitions.types, "TableExpandedSource", value); return value as TableExpandedSource; }
export type TableFilter = {
children?: (TableFilter)[];
text: string;
value: JSONValue;
};
export function parseTableFilter(value: unknown): TableFilter { validate(definitions.types, "TableFilter", value); return value as TableFilter; }
export type TableFilterControl = {
action: "keys" | "confirm" | "clear" | "close";
closeDropdown?: boolean;
column: string;
confirm?: boolean;
keys?: (JSONValue)[];
textBinding?: ValueBinding;
};
export function parseTableFilterControl(value: unknown): TableFilterControl { validate(definitions.types, "TableFilterControl", value); return value as TableFilterControl; }
export type TableFilterDropdownProps = {
binding?: ValueBinding;
onOpenChange?: Binding;
open?: boolean;
};
export function parseTableFilterDropdownProps(value: unknown): TableFilterDropdownProps { validate(definitions.types, "TableFilterDropdownProps", value); return value as TableFilterDropdownProps; }
export type TableHeaderProps = {
cells: (TableCellProps)[];
index: number;
props: TableNativeProps;
};
export function parseTableHeaderProps(value: unknown): TableHeaderProps { validate(definitions.types, "TableHeaderProps", value); return value as TableHeaderProps; }
export type TableNativeProps = {
attrs: Record<string,JSONValue>;
className: string;
colSpan?: number;
events: (DOMListener)[];
onClick?: Binding;
rowSpan?: number;
style?: SemanticStyle;
};
export function parseTableNativeProps(value: unknown): TableNativeProps { validate(definitions.types, "TableNativeProps", value); return value as TableNativeProps; }
export type TablePagination = {
current: number;
currentBinding?: ValueBinding;
currentControlled: boolean;
defaultCurrent?: number;
defaultPageSize?: number;
onChange?: Binding;
onShowSizeChange?: Binding;
pageSize: number;
pageSizeBinding?: ValueBinding;
pageSizeControlled: boolean;
position: string;
showSizeChanger?: boolean;
total?: number;
};
export function parseTablePagination(value: unknown): TablePagination { validate(definitions.types, "TablePagination", value); return value as TablePagination; }
export type TableRead = {
destination: string;
result: Codec;
};
export function parseTableRead(value: unknown): TableRead { validate(definitions.types, "TableRead", value); return value as TableRead; }
export type TableRenderContext = {
expandedKeys: (JSONValue)[];
pagination?: TableRenderPagination;
screens?: (string)[];
selectedKeys?: JSONValue;
virtual?: TableVirtualContext;
};
export function parseTableRenderContext(value: unknown): TableRenderContext { validate(definitions.types, "TableRenderContext", value); return value as TableRenderContext; }
export type TableRenderPagination = {
current: number;
pageSize: number;
};
export function parseTableRenderPagination(value: unknown): TableRenderPagination { validate(definitions.types, "TableRenderPagination", value); return value as TableRenderPagination; }
export type TableRenderer = {
bank: string;
binding: Binding;
version: string;
};
export function parseTableRenderer(value: unknown): TableRenderer { validate(definitions.types, "TableRenderer", value); return value as TableRenderer; }
export type TableRow = {
children?: (TableRow)[];
key: JSONValue;
record: JSONValue;
};
export function parseTableRow(value: unknown): TableRow { validate(definitions.types, "TableRow", value); return value as TableRow; }
export type TableScroll = {
scrollToFirstRowOnChange?: boolean;
x?: JSONValue;
y?: JSONValue;
};
export function parseTableScroll(value: unknown): TableScroll { validate(definitions.types, "TableScroll", value); return value as TableScroll; }
export type TableSelection = {
align?: "left" | "center" | "right";
binding?: ValueBinding;
checkStrictly?: boolean;
codec: Codec;
columnKey?: string;
columnTitleValue?: JSONValue;
columnWidth?: JSONValue;
controlled: boolean;
disabled?: Expression;
fixed?: JSONValue;
getCheckboxProps?: Expression;
hideSelectAll: boolean;
keys: JSONValue;
onCell?: boolean;
onChange?: Binding;
onSelect?: Binding;
onSelectAll?: Binding;
onSelectInvert?: Binding;
onSelectMultiple?: Binding;
onSelectNone?: Binding;
preserveSelectedRowKeys: boolean;
renderCell?: boolean;
renderColumnTitle?: boolean;
selections?: (TableSelectionItem)[];
titleCheckboxProps?: Record<string,JSONValue>;
type?: "checkbox" | "radio";
};
export function parseTableSelection(value: unknown): TableSelection { validate(definitions.types, "TableSelection", value); return value as TableSelection; }
export type TableSelectionItem = {
action: "" | "all" | "invert" | "none";
key: string;
onSelect?: Binding;
source?: string;
};
export function parseTableSelectionItem(value: unknown): TableSelectionItem { validate(definitions.types, "TableSelectionItem", value); return value as TableSelectionItem; }
export type TableSticky = {
container?: ContainerTarget;
enabled: boolean;
offsetHeader?: number;
offsetScroll?: number;
offsetSummary?: number;
};
export function parseTableSticky(value: unknown): TableSticky { validate(definitions.types, "TableSticky", value); return value as TableSticky; }
export type TableSummary = {
fixed?: JSONValue;
rows: (TableSummaryRow)[];
};
export function parseTableSummary(value: unknown): TableSummary { validate(definitions.types, "TableSummary", value); return value as TableSummary; }
export type TableSummaryCell = {
align?: string;
className: string;
colSpan?: number;
index: number;
rowSpan?: number;
source: string;
};
export function parseTableSummaryCell(value: unknown): TableSummaryCell { validate(definitions.types, "TableSummaryCell", value); return value as TableSummaryCell; }
export type TableSummaryRow = {
attrs: Record<string,JSONValue>;
cells: (TableSummaryCell)[];
className: string;
id: string;
onClick?: Binding;
style?: SemanticStyle;
};
export function parseTableSummaryRow(value: unknown): TableSummaryRow { validate(definitions.types, "TableSummaryRow", value); return value as TableSummaryRow; }
export type TableVirtualContext = {
componentWidth?: number;
fillerHeight?: number;
heights: (TableVirtualHeight)[];
holderHeight?: number;
holderWidth?: number;
scrollLeft: number;
scrollTop: number;
};
export function parseTableVirtualContext(value: unknown): TableVirtualContext { validate(definitions.types, "TableVirtualContext", value); return value as TableVirtualContext; }
export type TableVirtualFrame = {
end: number;
extra: (JSONValue)[];
offset?: number;
rows: (JSONValue)[];
start: number;
};
export function parseTableVirtualFrame(value: unknown): TableVirtualFrame { validate(definitions.types, "TableVirtualFrame", value); return value as TableVirtualFrame; }
export type TableVirtualHeight = {
height: number;
key: JSONValue;
};
export function parseTableVirtualHeight(value: unknown): TableVirtualHeight { validate(definitions.types, "TableVirtualHeight", value); return value as TableVirtualHeight; }
export type TabsConfig = {
activeKey: string;
activePresent: boolean;
binding?: ValueBinding;
cardTabChange?: Binding;
controlled: boolean;
events: (DOMListener)[];
gutter?: number;
iconPrefix: string;
indicator: TabsIndicator;
initialKey: string;
initialPresent: boolean;
inkAnimated: boolean;
items: (TabsItem)[];
kind: "line" | "card" | "editable-card";
more: TabsMore;
onChange?: Binding;
onEdit?: Binding;
onTabClick?: Binding;
onTabScroll?: Binding;
paneAnimated: boolean;
placement: "top" | "bottom" | "left" | "right";
rootPrefix: string;
rtl: boolean;
semantics: (SemanticState)[];
showAdd: boolean;
warnings: (DevWarning)[];
};
export function parseTabsConfig(value: unknown): TabsConfig { validate(definitions.types, "TabsConfig", value); return value as TabsConfig; }
export type TabsDefaults = {
addIcon?: ContentNode;
indicator?: TabsIndicatorDefaults;
more?: TabsMoreDefaults;
moreIcon?: ContentNode;
removeIcon?: ContentNode;
semantic: SemanticDefaults;
};
export function parseTabsDefaults(value: unknown): TabsDefaults { validate(definitions.types, "TabsDefaults", value); return value as TabsDefaults; }
export type TabsIndicator = {
align: "start" | "center" | "end";
scale?: TabsIndicatorScale;
size?: number;
};
export function parseTabsIndicator(value: unknown): TabsIndicator { validate(definitions.types, "TabsIndicator", value); return value as TabsIndicator; }
export type TabsIndicatorDefaults = {
align: "start" | "center" | "end";
size?: number;
};
export function parseTabsIndicatorDefaults(value: unknown): TabsIndicatorDefaults { validate(definitions.types, "TabsIndicatorDefaults", value); return value as TabsIndicatorDefaults; }
export type TabsIndicatorScale = {
factor: number;
max?: number;
min?: number;
offset: number;
};
export function parseTabsIndicatorScale(value: unknown): TabsIndicatorScale { validate(definitions.types, "TabsIndicatorScale", value); return value as TabsIndicatorScale; }
export type TabsItem = {
className: string;
contentSource?: AsyncContent;
destroy: boolean;
disabled: boolean;
forceRender: boolean;
hasBody: boolean;
hasIcon: boolean;
key: string;
removable: boolean;
style: Record<string,string>;
textLabel: boolean;
};
export function parseTabsItem(value: unknown): TabsItem { validate(definitions.types, "TabsItem", value); return value as TabsItem; }
export type TabsMore = {
arrow: boolean;
autoFocus: boolean;
binding?: ValueBinding;
className: string;
container: string;
controlled: boolean;
customOverlay: boolean;
destroy: boolean;
enterDelay: number;
hideAction: (string)[];
leaveDelay: number;
matchWidth: boolean;
motion: string;
onChange?: Binding;
onClick?: Binding;
onOpenChange?: Binding;
openClass: string;
placement: "topLeft" | "top" | "topRight" | "bottomLeft" | "bottom" | "bottomRight";
prefix: string;
showAction: (string)[];
style: Record<string,string>;
stylePresent: boolean;
trigger: (string)[];
visible: boolean;
};
export function parseTabsMore(value: unknown): TabsMore { validate(definitions.types, "TabsMore", value); return value as TabsMore; }
export type TabsMoreDefaults = {
icon?: ContentNode;
};
export function parseTabsMoreDefaults(value: unknown): TabsMoreDefaults { validate(definitions.types, "TabsMoreDefaults", value); return value as TabsMoreDefaults; }
export type TagConfig = {
binding?: ValueBinding;
cancelClose: boolean;
cancelCloseWhen?: Condition;
checked: boolean;
closeEvents: (DOMListener)[];
controlled: boolean;
disabled: boolean;
events: (DOMListener)[];
group?: string;
href: boolean;
iconPrefix: string;
kind: "tag" | "checkable" | "group-item";
onChange?: Binding;
onClick?: Binding;
onClose?: Binding;
semantics: (SemanticState)[];
warnings?: (DevWarning)[];
wave: boolean;
};
export function parseTagConfig(value: unknown): TagConfig { validate(definitions.types, "TagConfig", value); return value as TagConfig; }
export type TagDefaults = {
closable?: boolean;
closeAttrs: Record<string,string>;
closeIcon?: ContentNode;
closeRenderer?: ContentRef;
semantic: SemanticDefaults;
variant: string;
};
export function parseTagDefaults(value: unknown): TagDefaults { validate(definitions.types, "TagDefaults", value); return value as TagDefaults; }
export type TagGroupConfig = {
binding?: ValueBinding;
controlled: boolean;
disabled: boolean;
item: Codec;
multiple: boolean;
onChange?: Binding;
options: (JSONValue)[];
semantics: (SemanticState)[];
value: JSONValue;
};
export function parseTagGroupConfig(value: unknown): TagGroupConfig { validate(definitions.types, "TagGroupConfig", value); return value as TagGroupConfig; }
export type ThemeChange = {
result: ThemeResolved;
spec: ThemeSpec;
};
export function parseThemeChange(value: unknown): ThemeChange { validate(definitions.types, "ThemeChange", value); return value as ThemeChange; }
export type ThemeContext = {
layouts: Record<string,LayoutContext>;
origin: string;
originLayout?: LayoutContext;
regions: Record<string,string>;
registry: string;
revisions: Record<string,number>;
scopes: (ThemeDefinition)[];
};
export function parseThemeContext(value: unknown): ThemeContext { validate(definitions.types, "ThemeContext", value); return value as ThemeContext; }
export type ThemeDefinition = {
config: ConfigSpec;
explicitTheme?: boolean;
id: string;
owner: string;
parent: string;
spec: ThemeSpec;
};
export function parseThemeDefinition(value: unknown): ThemeDefinition { validate(definitions.types, "ThemeDefinition", value); return value as ThemeDefinition; }
export type ThemeRequest = {
build: string;
effective: ThemeSpec;
protocol: number;
registry: string;
};
export function parseThemeRequest(value: unknown): ThemeRequest { validate(definitions.types, "ThemeRequest", value); return value as ThemeRequest; }
export type ThemeResolved = {
components: Record<string,Record<string,JSONValue>>;
effective: ThemeSpec;
token: Record<string,JSONValue>;
tokenWarnings?: Record<string,(string)[]>;
};
export function parseThemeResolved(value: unknown): ThemeResolved { validate(definitions.types, "ThemeResolved", value); return value as ThemeResolved; }
export type ThemeResponse = {
build: string;
protocol: number;
registry: string;
result: ThemeResolved;
};
export function parseThemeResponse(value: unknown): ThemeResponse { validate(definitions.types, "ThemeResponse", value); return value as ThemeResponse; }
export type ThemeRuntime = {
algorithms: (string)[];
endpoint?: string;
stamp: string;
};
export function parseThemeRuntime(value: unknown): ThemeRuntime { validate(definitions.types, "ThemeRuntime", value); return value as ThemeRuntime; }
export type ThemeScope = {
bindings?: Record<string,ValueBinding>;
definition: ThemeDefinition;
result?: ThemeResolved;
resultFrom?: string;
};
export function parseThemeScope(value: unknown): ThemeScope { validate(definitions.types, "ThemeScope", value); return value as ThemeScope; }
export type ThemeSpec = {
algorithm?: (string)[];
components?: Record<string,ComponentThemeSpec>;
cssVar?: CSSVarConfig;
hashed?: boolean;
inherit?: boolean;
token?: Record<string,JSONValue>;
zeroRuntime?: boolean;
};
export function parseThemeSpec(value: unknown): ThemeSpec { validate(definitions.types, "ThemeSpec", value); return value as ThemeSpec; }
export type ThemeTokenConsumer = {
component: string;
theme: string;
};
export function parseThemeTokenConsumer(value: unknown): ThemeTokenConsumer { validate(definitions.types, "ThemeTokenConsumer", value); return value as ThemeTokenConsumer; }
export type TokenChange = {
component?: string;
model?: string;
name: string;
value?: JSONValue;
};
export function parseTokenChange(value: unknown): TokenChange { validate(definitions.types, "TokenChange", value); return value as TokenChange; }
export type TooltipAlign = {
adjustX?: JSONValue;
adjustY?: JSONValue;
autoArrow?: boolean;
dynamicInset?: boolean;
htmlRegion?: string;
offset?: (JSONValue)[];
points?: (string)[];
resetOverflow?: boolean;
shiftX?: JSONValue;
shiftY?: JSONValue;
targetOffset?: (JSONValue)[];
};
export function parseTooltipAlign(value: unknown): TooltipAlign { validate(definitions.types, "TooltipAlign", value); return value as TooltipAlign; }
export type TooltipConfig = {
adjust: boolean;
afterChange?: Binding;
align: TooltipAlign;
antPrefix: string;
arrowWhen?: Condition;
binding?: ValueBinding;
color: string;
container: string;
contentId: string;
contentSource?: AsyncContent;
controlled: boolean;
destroy: boolean;
disabled: boolean;
enterDelay: number;
events: (DOMListener)[];
forceRender: boolean;
fresh: boolean;
hasTitle: boolean;
keepOpenClasses: (string)[];
kind?: "tooltip" | "popover";
leaveDelay: number;
motionName: string;
onChange?: Binding;
open: boolean;
openClass: string;
overflow?: TooltipAlign;
overlay?: PopoverOverlay;
placement: string;
placements: Record<string,TooltipAlign>;
pointAtCenter: boolean;
pointAtCenterWhen?: Condition;
popconfirm?: PopconfirmConfig;
popupId: string;
prefix: string;
rootClass: string;
rtl: boolean;
semantics: (SemanticState)[];
showArrow: boolean;
title: ContentNode;
titleBinding?: ValueBinding;
triggerId: string;
triggers: (string)[];
unique: string;
warnings: (DevWarning)[];
zIndex?: number;
};
export function parseTooltipConfig(value: unknown): TooltipConfig { validate(definitions.types, "TooltipConfig", value); return value as TooltipConfig; }
export type TooltipDefaults = {
arrow?: boolean;
enterDelay?: number;
leaveDelay?: number;
pointAtCenter?: boolean;
semantic: SemanticDefaults;
trigger?: (string)[];
unique?: boolean;
};
export function parseTooltipDefaults(value: unknown): TooltipDefaults { validate(definitions.types, "TooltipDefaults", value); return value as TooltipDefaults; }
export type TooltipProviderContext = {
anchor?: AnchorContext;
app?: AppContext;
avatar?: AvatarContext;
floatGroup?: FloatGroupContext;
formVariant?: FormVariantContext;
grid?: GridRowContext;
layout?: LayoutOwner;
radio?: RadioContext;
sider?: SiderOwner;
theme: string;
};
export function parseTooltipProviderContext(value: unknown): TooltipProviderContext { validate(definitions.types, "TooltipProviderContext", value); return value as TooltipProviderContext; }
export type TooltipUniqueProviderConfig = {
group: string;
};
export function parseTooltipUniqueProviderConfig(value: unknown): TooltipUniqueProviderConfig { validate(definitions.types, "TooltipUniqueProviderConfig", value); return value as TooltipUniqueProviderConfig; }
export type TourConfig = {
callerClass: string;
container: string;
containerFallback: string;
current: number;
currentBinding?: ValueBinding;
currentControlled: boolean;
disabledInteraction: boolean;
gap: TourGap;
hashClass: string;
iconPrefix: string;
inline: boolean;
keyboard: boolean;
maskSemantics: SemanticState;
onChange?: Binding;
onClose?: Binding;
onFinish?: Binding;
open?: boolean;
openBinding?: ValueBinding;
openControlled: boolean;
rawOpen?: boolean;
rootPrefix: string;
rtl: boolean;
steps: (TourStep)[];
zIndex?: number;
zeroRuntime: boolean;
};
export function parseTourConfig(value: unknown): TourConfig { validate(definitions.types, "TourConfig", value); return value as TourConfig; }
export type TourDefaults = {
closeIcon?: ContentNode;
semantic: SemanticDefaults;
};
export function parseTourDefaults(value: unknown): TourDefaults { validate(definitions.types, "TourDefaults", value); return value as TourDefaults; }
export type TourGap = {
offsetX: number;
offsetXBinding?: ValueBinding;
offsetY: number;
offsetYBinding?: ValueBinding;
radius: number;
radiusBinding?: ValueBinding;
};
export function parseTourGap(value: unknown): TourGap { validate(definitions.types, "TourGap", value); return value as TourGap; }
export type TourScroll = {
behavior?: string;
block?: string;
boolean?: boolean;
inline?: string;
};
export function parseTourScroll(value: unknown): TourScroll { validate(definitions.types, "TourScroll", value); return value as TourScroll; }
export type TourStep = {
arrow: boolean;
callerClass: string;
closable: boolean;
key: string;
mask: boolean;
maskColor: string;
maskSemantics: SemanticState;
maskStyle: SemanticStyle;
onClose?: Binding;
onFinish?: Binding;
onNext?: Binding;
onPrev?: Binding;
placement: string;
pointAtCenter: boolean;
popupStyle: SemanticStyle;
primary: boolean;
scroll: TourScroll;
semantics: SemanticState;
source: string;
target: string;
};
export function parseTourStep(value: unknown): TourStep { validate(definitions.types, "TourStep", value); return value as TourStep; }
export type TransferConfig = {
callerClass: string;
changeCodec: Codec;
customList: boolean;
disabled: boolean;
events: (DOMListener)[];
filter?: Expression;
footer: (boolean)[];
hasFeedback: boolean;
hashClass: string;
iconPrefix: string;
items: (TransferItem)[];
keysCodec: Codec;
labels: (boolean)[];
locale: TransferLocale;
onChange?: Binding;
onScroll?: Binding;
onSearch?: Binding;
onSelectChange?: Binding;
oneWay: boolean;
pagination: TransferPaginationConfig;
renderFrame?: TransferRenderFrame;
renderer?: TransferRenderer;
rootPrefix: string;
rtl: boolean;
search: TransferSearchConfig;
selectCodec: Codec;
selectedBinding?: ValueBinding;
selectedControlled: boolean;
selectedKeys: JSONValue;
semantics: (SemanticState)[];
showSelectAll: boolean;
status: string;
targetBinding?: ValueBinding;
targetControlled: boolean;
targetKeys: JSONValue;
zeroRuntime: boolean;
};
export function parseTransferConfig(value: unknown): TransferConfig { validate(definitions.types, "TransferConfig", value); return value as TransferConfig; }
export type TransferControl = {
action: "move" | "select" | "selectAll" | "menu";
checkAll?: ComputedValue;
checked?: boolean;
direction?: "left" | "right";
key?: ComputedValue;
keys?: ComputedValue;
menu?: "selectAll" | "selectCurrent" | "selectInvert" | "removeCurrent" | "removeAll";
side?: "source" | "target";
};
export function parseTransferControl(value: unknown): TransferControl { validate(definitions.types, "TransferControl", value); return value as TransferControl; }
export type TransferDefaults = {
selectionsIcon?: ContentNode;
semantic: SemanticDefaults;
};
export function parseTransferDefaults(value: unknown): TransferDefaults { validate(definitions.types, "TransferDefaults", value); return value as TransferDefaults; }
export type TransferItem = {
disabled: boolean;
key: ComputedValue;
record: ComputedValue;
renderedText: string;
source: string;
};
export function parseTransferItem(value: unknown): TransferItem { validate(definitions.types, "TransferItem", value); return value as TransferItem; }
export type TransferLocale = {
deselectAll: string;
itemUnit: string;
itemsUnit: string;
remove: string;
removeAll: string;
removeCurrent: string;
searchPlaceholder: string;
selectAll: string;
selectCurrent: string;
selectInvert: string;
};
export function parseTransferLocale(value: unknown): TransferLocale { validate(definitions.types, "TransferLocale", value); return value as TransferLocale; }
export type TransferPaginationConfig = {
enabled: boolean;
pageSize?: number;
showLessItems: boolean;
showSizeChanger: boolean;
simple: boolean;
};
export function parseTransferPaginationConfig(value: unknown): TransferPaginationConfig { validate(definitions.types, "TransferPaginationConfig", value); return value as TransferPaginationConfig; }
export type TransferRenderFrame = {
selectedKeys: (JSONValue)[];
source: TransferRenderSide;
target: TransferRenderSide;
targetKeys: (JSONValue)[];
};
export function parseTransferRenderFrame(value: unknown): TransferRenderFrame { validate(definitions.types, "TransferRenderFrame", value); return value as TransferRenderFrame; }
export type TransferRenderSide = {
current: number;
pageSize: number;
query: string;
};
export function parseTransferRenderSide(value: unknown): TransferRenderSide { validate(definitions.types, "TransferRenderSide", value); return value as TransferRenderSide; }
export type TransferRenderer = {
bank: string;
binding: Binding;
version: string;
};
export function parseTransferRenderer(value: unknown): TransferRenderer { validate(definitions.types, "TransferRenderer", value); return value as TransferRenderer; }
export type TransferSearchConfig = {
defaultValue: string;
enabled: boolean;
placeholder: string;
};
export function parseTransferSearchConfig(value: unknown): TransferSearchConfig { validate(definitions.types, "TransferSearchConfig", value); return value as TransferSearchConfig; }
export type Transport = {
credentials: "same-origin" | "include" | "omit";
headers: Record<string,string>;
};
export function parseTransport(value: unknown): Transport { validate(definitions.types, "Transport", value); return value as Transport; }
export type TreeConfig = {
activeKey?: JSONValue;
allowDrop?: Expression;
autoExpandParent: boolean;
blockNode: boolean;
checkStrictly: boolean;
checkable: boolean;
customLoadingIcon: boolean;
defaultExpandAll: boolean;
defaultExpandParent: boolean;
directory: boolean;
disabled: boolean;
disabledWhen?: Condition;
draggable: boolean;
draggerIcon: boolean;
events: (DOMListener)[];
expandAction: "none" | "click" | "doubleClick";
fieldNames: TreeFieldNames;
filterTreeNode?: Expression;
focusable: boolean;
hashClass: string;
height?: number;
highlightBinding?: ValueBinding;
iconKind: "none" | "custom" | "directory";
iconPrefix: string;
itemHeight?: number;
itemScrollOffset?: number;
keyCodec: Codec;
leafIcon: "none" | "line" | "file" | "custom";
leafIconBinding?: ValueBinding;
listStyle: SemanticStyle;
loadData?: Binding;
motion: boolean;
multiple: boolean;
nodeDraggable?: Expression;
nodes: (TreeNode)[];
onActiveChange?: Binding;
onBlur?: Binding;
onCheck?: Binding;
onClick?: Binding;
onContextMenu?: Binding;
onDoubleClick?: Binding;
onDragEnd?: Binding;
onDragEnter?: Binding;
onDragLeave?: Binding;
onDragOver?: Binding;
onDragStart?: Binding;
onDrop?: Binding;
onExpand?: Binding;
onFocus?: Binding;
onKeyDown?: Binding;
onLoad?: Binding;
onMouseDown?: Binding;
onMouseEnter?: Binding;
onMouseLeave?: Binding;
onRightClick?: Binding;
onScroll?: Binding;
onSelect?: Binding;
parent?: TreeParentConfig;
rootPrefix: string;
roots: (number)[];
rtl: boolean;
scrollWidth?: number;
selectable: boolean;
semantics: (SemanticState)[];
showIcon: boolean;
showIconWhen?: Condition;
showLine: boolean;
showLineWhen?: Condition;
sources: (TreeKeySource)[];
switcherKind: "default" | "false" | "null" | "custom";
tabIndex: number;
virtual: boolean;
warnings: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseTreeConfig(value: unknown): TreeConfig { validate(definitions.types, "TreeConfig", value); return value as TreeConfig; }
export type TreeFieldNames = {
children: string;
key: string;
title: string;
};
export function parseTreeFieldNames(value: unknown): TreeFieldNames { validate(definitions.types, "TreeFieldNames", value); return value as TreeFieldNames; }
export type TreeKeySource = {
binding?: ValueBinding;
codec: Codec;
controlled: boolean;
defaultValue?: JSONValue;
kind: "expanded" | "selected" | "checked" | "loaded";
value?: JSONValue;
};
export function parseTreeKeySource(value: unknown): TreeKeySource { validate(definitions.types, "TreeKeySource", value); return value as TreeKeySource; }
export type TreeNode = {
children: (number)[];
childrenKind: "undefined" | "null" | "array";
customIcon: boolean;
customSwitcher: boolean;
customTitle: boolean;
data: ComputedValue;
style: SemanticStyle;
};
export function parseTreeNode(value: unknown): TreeNode { validate(definitions.types, "TreeNode", value); return value as TreeNode; }
export type TreeParentConfig = {
kind?: "table-filter";
plan: ComputedValue;
semanticOwner: string;
semanticState: string;
source?: TreeSelectConfig;
state?: JSONValue;
};
export function parseTreeParentConfig(value: unknown): TreeParentConfig { validate(definitions.types, "TreeParentConfig", value); return value as TreeParentConfig; }
export type TreeScrollOptions = {
align?: "top" | "bottom" | "auto";
autoExpand?: boolean;
index?: number;
key?: JSONValue;
left?: number;
offset?: number;
top?: number;
};
export function parseTreeScrollOptions(value: unknown): TreeScrollOptions { validate(definitions.types, "TreeScrollOptions", value); return value as TreeScrollOptions; }
export type TreeSelectConfig = {
baseRoot: string;
binding?: ValueBinding;
callerClass: string;
controlled: boolean;
defaultOpen?: boolean;
defaultValue?: JSONValue;
disabled: boolean;
disabledWhen?: Condition;
expanded: TreeKeySource;
fieldNames: TreeSelectFieldNames;
hashClass: string;
iconPrefix: string;
labelInValue: boolean;
listHeight: number;
listItemHeight: number;
listItemHeightExplicit: boolean;
listItemScrollOffset?: number;
loadData?: Binding;
loaded: TreeKeySource;
maxCount?: number;
multiple: boolean;
notFoundContent?: JSONValue;
onChange?: Binding;
onClear?: Binding;
onDeselect?: Binding;
onOpenChange?: Binding;
onPopupScroll?: Binding;
onSearch?: Binding;
onSelect?: Binding;
onTreeExpand?: Binding;
onTreeLoad?: Binding;
open?: boolean;
openBinding?: ValueBinding;
openControlled: boolean;
popupMatchSelectWidth?: JSONValue;
popupStyle?: Record<string,string>;
prefix: string;
renderContext?: JSONValue;
renderRest?: boolean;
renderState?: JSONValue;
renderer?: TreeSelectRenderer;
rootClass: string;
rootPrefix: string;
rtl: boolean;
search: TreeSelectSearch;
searchBinding?: ValueBinding;
searchControlled: boolean;
searchValue?: string;
selectPrefix: string;
semantics: (SemanticState)[];
showCheckedStrategy?: "SHOW_ALL" | "SHOW_PARENT" | "SHOW_CHILD";
showTreeIcon?: JSONValue;
sources: (TreeSelectSource)[];
titleLabels?: (TreeSelectTitle)[];
treeCheckStrictly: boolean;
treeCheckable?: JSONValue;
treeData: (JSONValue)[];
treeDataSimpleMode?: JSONValue;
treeDefaultExpandAll: boolean;
treeExpandAction?: JSONValue;
treeIcon?: JSONValue;
treeLine: JSONValue;
treeNodeLabelProp?: string;
treePrefix: string;
treeRoot: string;
value?: JSONValue;
valueCodec: Codec;
virtual?: boolean;
zeroRuntime: boolean;
};
export function parseTreeSelectConfig(value: unknown): TreeSelectConfig { validate(definitions.types, "TreeSelectConfig", value); return value as TreeSelectConfig; }
export type TreeSelectDefaults = {
allowClear?: SelectClearSpec;
semantic: SemanticDefaults;
switcherIcon?: ContentNode;
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseTreeSelectDefaults(value: unknown): TreeSelectDefaults { validate(definitions.types, "TreeSelectDefaults", value); return value as TreeSelectDefaults; }
export type TreeSelectFieldNames = {
children: string;
label: string;
value: string;
};
export function parseTreeSelectFieldNames(value: unknown): TreeSelectFieldNames { validate(definitions.types, "TreeSelectFieldNames", value); return value as TreeSelectFieldNames; }
export type TreeSelectRenderer = {
bank: string;
binding: Binding;
version: string;
};
export function parseTreeSelectRenderer(value: unknown): TreeSelectRenderer { validate(definitions.types, "TreeSelectRenderer", value); return value as TreeSelectRenderer; }
export type TreeSelectSearch = {
autoClearSearchValue?: boolean;
enabled?: boolean;
filter?: Expression;
filterEnabled?: boolean;
treeNodeFilterProp?: string;
};
export function parseTreeSelectSearch(value: unknown): TreeSelectSearch { validate(definitions.types, "TreeSelectSearch", value); return value as TreeSelectSearch; }
export type TreeSelectSource = {
field?: string;
part?: string;
path?: (number)[];
source: string;
value?: ComputedValue;
};
export function parseTreeSelectSource(value: unknown): TreeSelectSource { validate(definitions.types, "TreeSelectSource", value); return value as TreeSelectSource; }
export type TreeSelectTitle = {
label: ComputedValue;
value: ComputedValue;
};
export function parseTreeSelectTitle(value: unknown): TreeSelectTitle { validate(definitions.types, "TreeSelectTitle", value); return value as TreeSelectTitle; }
export type TypographyConfig = {
children: ComputedValue;
copy?: TypographyCopy;
decorations: (string)[];
direction: "ltr" | "rtl";
disabled: boolean;
edit?: TypographyEdit;
ellipsis?: TypographyEllipsis;
events: (DOMListener)[];
hashClass: string;
iconPrefix: string;
kind: "article" | "title" | "text" | "paragraph" | "link";
nodes: (TypographyNode)[];
placement: "start" | "end";
rootId: string;
rootPrefix: string;
semantics: (SemanticState)[];
tag: string;
title?: string;
type: string;
warnings: (DevWarning)[];
zeroRuntime: boolean;
};
export function parseTypographyConfig(value: unknown): TypographyConfig { validate(definitions.types, "TypographyConfig", value); return value as TypographyConfig; }
export type TypographyCopy = {
expression?: Expression;
format: "text/plain" | "text/html";
iconOnly: boolean;
onCopy?: Binding;
source?: TypographyCopyTextSource;
text: ComputedValue;
titles: (ComputedValue)[];
};
export function parseTypographyCopy(value: unknown): TypographyCopy { validate(definitions.types, "TypographyCopy", value); return value as TypographyCopy; }
export type TypographyCopyTextSource = {
headers: Record<string,string>;
url: string;
withCredentials: boolean;
};
export function parseTypographyCopyTextSource(value: unknown): TypographyCopyTextSource { validate(definitions.types, "TypographyCopyTextSource", value); return value as TypographyCopyTextSource; }
export type TypographyEdit = {
binding?: ValueBinding;
controlled: boolean;
editing: boolean;
inputId: string;
onCancel?: Binding;
onChange?: Binding;
onEnd?: Binding;
onStart?: Binding;
rawText: ComputedValue;
text: string;
triggers: (string)[];
};
export function parseTypographyEdit(value: unknown): TypographyEdit { validate(definitions.types, "TypographyEdit", value); return value as TypographyEdit; }
export type TypographyEllipsis = {
binding?: ValueBinding;
controlled: boolean;
expandable: "false" | "true" | "collapsible";
expanded: boolean;
onEllipsis?: Binding;
onExpand?: Binding;
rows: number;
rowsBinding?: ValueBinding;
suffix?: string;
symbols: (ComputedValue)[];
tooltip: boolean;
tooltipTitle: ComputedValue;
};
export function parseTypographyEllipsis(value: unknown): TypographyEllipsis { validate(definitions.types, "TypographyEllipsis", value); return value as TypographyEllipsis; }
export type TypographyNode = {
element: boolean;
index: number;
value: ComputedValue;
};
export function parseTypographyNode(value: unknown): TypographyNode { validate(definitions.types, "TypographyNode", value); return value as TypographyNode; }
export type UploadBatchStartFile = {
file: UploadFileRef;
parsedFile?: UploadFileRef;
};
export function parseUploadBatchStartFile(value: unknown): UploadBatchStartFile { validate(definitions.types, "UploadBatchStartFile", value); return value as UploadBatchStartFile; }
export type UploadConfig = {
acceptFilter?: Expression;
actionResolve?: Expression;
beforeUpload?: Expression;
binding?: ValueBinding;
contents: (UploadContent)[];
context: ComputedValue;
controlled: boolean;
dataResolve?: Expression;
disabledWhen?: Condition;
events: (DOMListener)[];
fileList: ComputedValue;
hashClass: string;
iconPrefix: string;
initialStyles: (SemanticStyle)[];
locale: Record<string,string>;
onChange?: Binding;
onDownload?: Binding;
onDrop?: Binding;
onPreview?: Binding;
previewFile?: UploadPreviewFileSource;
processor?: UploadProcessorConfig;
progress?: (UploadProgressPlan)[];
props: ComputedValue;
remove?: Expression;
renderer?: UploadRendererConfig;
requestProcessor?: UploadProcessorConfig;
rootPrefix: string;
semantics: (SemanticState)[];
showDownloadIconResolve?: Expression;
showPreviewIconResolve?: Expression;
showRemoveIconResolve?: Expression;
valueCodec: Codec;
zeroRuntime: boolean;
};
export function parseUploadConfig(value: unknown): UploadConfig { validate(definitions.types, "UploadConfig", value); return value as UploadConfig; }
export type UploadContent = {
node: ContentNode;
onClick?: Binding;
prepared?: PreparedContent;
rich: boolean;
role: "extra" | "icon" | "previewIcon" | "removeIcon" | "downloadIcon" | "item" | "progressFormat";
source: string;
uid: string;
};
export function parseUploadContent(value: unknown): UploadContent { validate(definitions.types, "UploadContent", value); return value as UploadContent; }
export type UploadControl = {
action: "abort" | "preview" | "download" | "remove" | "batch-start" | "success" | "progress" | "error";
batch?: (UploadBatchStartFile)[];
error?: ComputedValue;
event?: UploadRefProgressEvent;
file?: UploadFileRef;
response?: ComputedValue;
uid?: string;
xhr?: UploadXHRRef;
};
export function parseUploadControl(value: unknown): UploadControl { validate(definitions.types, "UploadControl", value); return value as UploadControl; }
export type UploadDefaultRequestOptions = {
action?: ComputedValue;
data?: ComputedValue;
filename?: ComputedValue;
headers?: ComputedValue;
method?: ComputedValue;
withCredentials?: ComputedValue;
};
export function parseUploadDefaultRequestOptions(value: unknown): UploadDefaultRequestOptions { validate(definitions.types, "UploadDefaultRequestOptions", value); return value as UploadDefaultRequestOptions; }
export type UploadDefaults = {
accept?: ComputedValue;
acceptFilter?: Expression;
customRequest?: UploadProcessorConfig;
progress?: ComputedValue;
semantic: SemanticDefaults;
};
export function parseUploadDefaults(value: unknown): UploadDefaults { validate(definitions.types, "UploadDefaults", value); return value as UploadDefaults; }
export type UploadFileRef = {
owner: string;
uid: string;
};
export function parseUploadFileRef(value: unknown): UploadFileRef { validate(definitions.types, "UploadFileRef", value); return value as UploadFileRef; }
export type UploadFileTransform = {
file?: UploadTransformFileInfo;
headers: Record<string,string>;
url: string;
withCredentials: boolean;
};
export function parseUploadFileTransform(value: unknown): UploadFileTransform { validate(definitions.types, "UploadFileTransform", value); return value as UploadFileTransform; }
export type UploadPreviewFileSource = {
headers: Record<string,string>;
url: string;
withCredentials: boolean;
};
export function parseUploadPreviewFileSource(value: unknown): UploadPreviewFileSource { validate(definitions.types, "UploadPreviewFileSource", value); return value as UploadPreviewFileSource; }
export type UploadProcess = {
action?: string;
allow?: boolean;
data?: ComputedValue;
decision?: "upload" | "keep" | "ignore";
kind: "before" | "remove" | "action" | "data" | "transform" | "request";
request: string;
requestPlan?: UploadRequestPlan;
skip?: boolean;
transform?: UploadFileTransform;
uid: string;
version: string;
};
export function parseUploadProcess(value: unknown): UploadProcess { validate(definitions.types, "UploadProcess", value); return value as UploadProcess; }
export type UploadProcessorConfig = {
action: boolean;
before: boolean;
binding: Binding;
data: boolean;
remove: boolean;
request: boolean;
transform: boolean;
version: string;
};
export function parseUploadProcessorConfig(value: unknown): UploadProcessorConfig { validate(definitions.types, "UploadProcessorConfig", value); return value as UploadProcessorConfig; }
export type UploadProgressPlan = {
baseClass: string;
parameters: ProgressParameters;
semantics: SemanticState;
uid: string;
};
export function parseUploadProgressPlan(value: unknown): UploadProgressPlan { validate(definitions.types, "UploadProgressPlan", value); return value as UploadProgressPlan; }
export type UploadQuery = {
kind: "file-list" | "native-element";
};
export function parseUploadQuery(value: unknown): UploadQuery { validate(definitions.types, "UploadQuery", value); return value as UploadQuery; }
export type UploadRead = {
destination: string;
query: UploadQuery;
result: Codec;
};
export function parseUploadRead(value: unknown): UploadRead { validate(definitions.types, "UploadRead", value); return value as UploadRead; }
export type UploadRefProgressEvent = {
percent?: ComputedValue;
};
export function parseUploadRefProgressEvent(value: unknown): UploadRefProgressEvent { validate(definitions.types, "UploadRefProgressEvent", value); return value as UploadRefProgressEvent; }
export type UploadRender = {
contents: (UploadContent)[];
progress?: (UploadProgressPlan)[];
request: string;
version: string;
};
export function parseUploadRender(value: unknown): UploadRender { validate(definitions.types, "UploadRender", value); return value as UploadRender; }
export type UploadRendererConfig = {
binding: Binding;
progress: boolean;
roles: (string)[];
version: string;
};
export function parseUploadRendererConfig(value: unknown): UploadRendererConfig { validate(definitions.types, "UploadRendererConfig", value); return value as UploadRendererConfig; }
export type UploadRequestFrame = {
body?: ComputedValue;
error?: ComputedValue;
percent?: ComputedValue;
type: "progress" | "success" | "error";
};
export function parseUploadRequestFrame(value: unknown): UploadRequestFrame { validate(definitions.types, "UploadRequestFrame", value); return value as UploadRequestFrame; }
export type UploadRequestPlan = {
defaultOptions?: UploadDefaultRequestOptions;
mode: "default" | "stream";
source?: UploadRequestStreamSource;
};
export function parseUploadRequestPlan(value: unknown): UploadRequestPlan { validate(definitions.types, "UploadRequestPlan", value); return value as UploadRequestPlan; }
export type UploadRequestStreamSource = {
headers: Record<string,string>;
url: string;
withCredentials: boolean;
};
export function parseUploadRequestStreamSource(value: unknown): UploadRequestStreamSource { validate(definitions.types, "UploadRequestStreamSource", value); return value as UploadRequestStreamSource; }
export type UploadTransformFileInfo = {
lastModified?: ComputedValue;
name: string;
type: string;
};
export function parseUploadTransformFileInfo(value: unknown): UploadTransformFileInfo { validate(definitions.types, "UploadTransformFileInfo", value); return value as UploadTransformFileInfo; }
export type UploadXHRRef = {
owner: string;
uid: string;
};
export function parseUploadXHRRef(value: unknown): UploadXHRRef { validate(definitions.types, "UploadXHRRef", value); return value as UploadXHRRef; }
export type ValidationResult = {
errors: (string)[];
};
export function parseValidationResult(value: unknown): ValidationResult { validate(definitions.types, "ValidationResult", value); return value as ValidationResult; }
export type ValueBinding = {
model: string;
path: (JSONValue)[];
};
export function parseValueBinding(value: unknown): ValueBinding { validate(definitions.types, "ValueBinding", value); return value as ValueBinding; }
export type VariantChange = {
variant: "" | "outlined" | "borderless" | "filled" | "underlined";
};
export function parseVariantChange(value: unknown): VariantChange { validate(definitions.types, "VariantChange", value); return value as VariantChange; }
export type VariantSource = {
borderless: boolean;
explicit: "" | "outlined" | "borderless" | "filled" | "underlined";
formOwner?: string;
};
export function parseVariantSource(value: unknown): VariantSource { validate(definitions.types, "VariantSource", value); return value as VariantSource; }
export type WarningConfig = {
strict?: boolean;
};
export function parseWarningConfig(value: unknown): WarningConfig { validate(definitions.types, "WarningConfig", value); return value as WarningConfig; }
export type WatermarkBindings = {
color?: ValueBinding;
content?: ValueBinding;
fontSize?: ValueBinding;
gapX?: ValueBinding;
gapY?: ValueBinding;
offsetLeft?: ValueBinding;
offsetTop?: ValueBinding;
rotate?: ValueBinding;
zIndex?: ValueBinding;
};
export function parseWatermarkBindings(value: unknown): WatermarkBindings { validate(definitions.types, "WatermarkBindings", value); return value as WatermarkBindings; }
export type WatermarkColorStop = {
color: string;
offset: number;
};
export function parseWatermarkColorStop(value: unknown): WatermarkColorStop { validate(definitions.types, "WatermarkColorStop", value); return value as WatermarkColorStop; }
export type WatermarkConfig = {
bindings?: WatermarkBindings;
content: (WatermarkText)[];
events: (DOMListener)[];
font: WatermarkFont;
gap?: (number)[];
height?: number;
image: string;
inherit: boolean;
offset?: (number)[];
onRemove?: Binding;
rotate?: number;
semantics: (SemanticState)[];
width?: number;
zIndex?: number;
};
export function parseWatermarkConfig(value: unknown): WatermarkConfig { validate(definitions.types, "WatermarkConfig", value); return value as WatermarkConfig; }
export type WatermarkFont = {
color?: WatermarkPaint;
fontFamily?: string;
fontSize?: JSONValue;
fontStyle?: string;
fontWeight?: JSONValue;
textAlign?: string;
};
export function parseWatermarkFont(value: unknown): WatermarkFont { validate(definitions.types, "WatermarkFont", value); return value as WatermarkFont; }
export type WatermarkPaint = {
geometry?: (number)[];
kind: "string" | "linear" | "radial" | "conic" | "pattern";
repetition?: string;
sourceElement?: string;
sourceURL?: string;
stops?: (WatermarkColorStop)[];
transform?: (number)[];
value?: string;
};
export function parseWatermarkPaint(value: unknown): WatermarkPaint { validate(definitions.types, "WatermarkPaint", value); return value as WatermarkPaint; }
export type WatermarkText = {
font: WatermarkFont;
text: string;
};
export function parseWatermarkText(value: unknown): WatermarkText { validate(definitions.types, "WatermarkText", value); return value as WatermarkText; }
export type WaveConfig = {
disabled: boolean;
showEffect?: WaveEffect;
triggerType: "click" | "mousedown" | "mouseup" | "pointerdown" | "pointerup";
};
export function parseWaveConfig(value: unknown): WaveConfig { validate(definitions.types, "WaveConfig", value); return value as WaveConfig; }
export type WaveEffect = {
layers: (WaveLayer)[];
};
export function parseWaveEffect(value: unknown): WaveEffect { validate(definitions.types, "WaveEffect", value); return value as WaveEffect; }
export type WaveKeyframe = {
offset: number;
style: Record<string,string>;
styles: Record<string,Expression>;
};
export function parseWaveKeyframe(value: unknown): WaveKeyframe { validate(definitions.types, "WaveKeyframe", value); return value as WaveKeyframe; }
export type WaveLayer = {
class: string;
delay: Expression;
duration: Expression;
easing: Expression;
iterations: number;
keyframes: (WaveKeyframe)[];
loop: boolean;
style: Record<string,string>;
styles: Record<string,Expression>;
text: string;
when?: Expression;
};
export function parseWaveLayer(value: unknown): WaveLayer { validate(definitions.types, "WaveLayer", value); return value as WaveLayer; }
