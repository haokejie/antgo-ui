// Code generated from internal/schema/protocol.json; DO NOT EDIT.
package protocol

import "encoding/json"

const Version = 155
const schemaJSON = "{\n  \"version\": 155,\n  \"types\": {\n    \"DelayedActions\": {\n      \"delay\": {\n        \"type\": \"integer\"\n      },\n      \"commands\": {\n        \"type\": \"[]Command\"\n      }\n    },\n    \"StateViewConfig\": {\n      \"show\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"text\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      }\n    },\n    \"Transport\": {\n      \"headers\": {\n        \"type\": \"map:string\"\n      },\n      \"credentials\": {\n        \"type\": \"string\",\n        \"enum\": [\"same-origin\", \"include\", \"omit\"]\n      }\n    },\n    \"Codec\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"boolean\", \"string\", \"number\", \"null\", \"array\", \"object\", \"path\", \"value\", \"date\", \"bigint\", \"decimal\"]\n      },\n      \"items\": {\n        \"type\": \"Codec\",\n        \"optional\": true\n      },\n      \"properties\": {\n        \"type\": \"map:Codec\",\n        \"optional\": true\n      },\n      \"required\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      },\n      \"nullable\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"format\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"integer\", \"float\", \"sparse\"]\n      },\n      \"additional\": {\n        \"type\": \"Codec\",\n        \"optional\": true\n      },\n      \"length\": {\n        \"type\": \"integer\",\n        \"optional\": true\n      }\n    },\n    \"ExactNumber\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"bigint\", \"decimal\"]\n      },\n      \"text\": {\n        \"type\": \"string\"\n      }\n    },\n    \"Model\": {\n      \"name\": {\n        \"type\": \"string\"\n      },\n      \"codec\": {\n        \"type\": \"Codec\"\n      },\n      \"initial\": {\n        \"type\": \"json\"\n      }\n    },\n    \"PageConfig\": {\n      \"protocol\": {\n        \"type\": \"integer\"\n      },\n      \"build\": {\n        \"type\": \"string\"\n      },\n      \"scope\": {\n        \"type\": \"string\"\n      },\n      \"resources\": {\n        \"type\": \"[]string\"\n      },\n      \"models\": {\n        \"type\": \"[]Model\"\n      },\n      \"transport\": {\n        \"type\": \"Transport\"\n      },\n      \"assetPrefix\": {\n        \"type\": \"string\"\n      },\n      \"themes\": {\n        \"type\": \"[]ThemeScope\"\n      },\n      \"themeRuntime\": {\n        \"type\": \"ThemeRuntime\"\n      },\n      \"semanticRuntime\": {\n        \"type\": \"SemanticRuntime\",\n        \"optional\": true\n      },\n      \"development\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"contentRuntime\": {\n        \"type\": \"ContentRuntime\",\n        \"optional\": true\n      }\n    },\n    \"Condition\": {\n      \"op\": {\n        \"type\": \"string\",\n        \"enum\": [\"ref\", \"not\", \"eq\", \"and\", \"or\"]\n      },\n      \"model\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"value\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"args\": {\n        \"type\": \"[]Condition\",\n        \"optional\": true\n      }\n    },\n    \"Command\": {\n      \"type\": {\n        \"type\": \"string\",\n        \"enum\": [\n          \"model.set\",\n          \"model.update\",\n          \"event.after\",\n          \"model.toggle\",\n          \"component.focus\",\n          \"theme.set\",\n          \"theme.token\",\n          \"theme.apply\",\n          \"model.patch\",\n          \"form.reset\",\n          \"form.submit\",\n          \"form.list\",\n          \"form.sync\",\n          \"form.fields\",\n          \"form.scroll\",\n          \"form.focus\",\n          \"form.read\",\n          \"form.validate\",\n          \"form.reset-state\",\n          \"form.change\",\n          \"form.instance\",\n          \"component.blur\",\n          \"wave.set\",\n          \"tooltip.align\",\n          \"config.variant\",\n          \"form.variant\",\n          \"input.control\",\n          \"input.otp-control\",\n          \"affix.position\",\n          \"pagination.resize\",\n          \"select.control\",\n          \"tree.scroll\",\n          \"notification.open\",\n          \"notification.destroy\",\n          \"notification.config\",\n          \"notification.render\",\n          \"transfer.control\",\n          \"carousel.control\",\n          \"calendar.control\",\n          \"datepicker.control\",\n          \"listy.scroll\",\n          \"message.open\",\n          \"message.destroy\",\n          \"message.config\",\n          \"message.render\",\n          \"modal.service.open\",\n          \"modal.service.destroy\",\n          \"modal.service.render\",\n          \"upload.control\",\n          \"upload.read\",\n          \"upload.render\",\n          \"upload.process\",\n          \"table.control\",\n          \"table.filter\",\n          \"table.read\"\n        ]\n      },\n      \"target\": {\n        \"type\": \"string\"\n      },\n      \"data\": {\n        \"type\": \"json\"\n      }\n    },\n    \"Binding\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"local\", \"mutation\", \"query\", \"validation\"]\n      },\n      \"path\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"schema\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"commands\": {\n        \"type\": \"[]Command\"\n      },\n      \"targets\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      }\n    },\n    \"ButtonConfig\": {\n      \"loadingWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"searchVariants\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      },\n      \"href\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"loading\": {\n        \"type\": \"boolean\"\n      },\n      \"delay\": {\n        \"type\": \"integer\"\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"compactStyle\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\",\n        \"optional\": true\n      },\n      \"searchAppearances\": {\n        \"type\": \"[]ButtonSearchAppearance\",\n        \"optional\": true\n      },\n      \"transientLoading\": {\n        \"type\": \"boolean\"\n      },\n      \"transientDisabled\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"CheckboxConfig\": {\n      \"indeterminateWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"events\": { \"type\": \"[]DOMListener\", \"optional\": true },\n      \"semantics\": { \"type\": \"[]SemanticState\", \"optional\": true },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"checked\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"indeterminate\": {\n        \"type\": \"boolean\"\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      }\n    },\n    \"InputConfig\": {\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"value\": {\n        \"type\": \"string\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"readOnly\": {\n        \"type\": \"boolean\"\n      },\n      \"allowClear\": {\n        \"type\": \"boolean\"\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"status\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"error\", \"warning\"]\n      },\n      \"variantSource\": {\n        \"type\": \"VariantSource\"\n      },\n      \"affix\": {\n        \"type\": \"boolean\"\n      },\n      \"hasPrefix\": {\n        \"type\": \"boolean\"\n      },\n      \"hasSuffix\": {\n        \"type\": \"boolean\"\n      },\n      \"showCount\": {\n        \"type\": \"boolean\"\n      },\n      \"maxLength\": {\n        \"type\": \"integer\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"onClear\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"onPressEnter\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"pressEnterPreventDefault\": {\n        \"type\": \"boolean\"\n      },\n      \"pressEnterStopPropagation\": {\n        \"type\": \"boolean\"\n      },\n      \"count\": {\n        \"type\": \"InputCount\"\n      },\n      \"search\": {\n        \"type\": \"InputSearch\",\n        \"optional\": true\n      },\n      \"password\": {\n        \"type\": \"InputPassword\",\n        \"optional\": true\n      },\n      \"textArea\": {\n        \"type\": \"InputTextArea\",\n        \"optional\": true\n      },\n      \"otpCell\": {\n        \"type\": \"InputOTPCell\",\n        \"optional\": true\n      },\n      \"transientDisabled\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"InputNumberConfig\": {\n      \"allowClear\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"clearTabIndex\": {\n        \"type\": \"integer\",\n        \"optional\": true\n      },\n      \"clearLabel\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"onClear\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"changeCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"stringMode\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"readOnly\": {\n        \"type\": \"boolean\"\n      },\n      \"keyboard\": {\n        \"type\": \"boolean\"\n      },\n      \"changeOnBlur\": {\n        \"type\": \"boolean\"\n      },\n      \"changeOnWheel\": {\n        \"type\": \"boolean\"\n      },\n      \"controls\": {\n        \"type\": \"boolean\"\n      },\n      \"hasFeedback\": {\n        \"type\": \"boolean\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"autoFocus\": {\n        \"type\": \"boolean\"\n      },\n      \"mode\": {\n        \"type\": \"string\",\n        \"enum\": [\"input\", \"spinner\"]\n      },\n      \"min\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"max\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"step\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"variantSource\": {\n        \"type\": \"VariantSource\"\n      },\n      \"status\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"rootEvents\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"value\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"defaultValue\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"precision\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"decimalSeparator\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"formatter\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"parser\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onInput\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onStep\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onPressEnter\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"Envelope\": {\n      \"protocol\": {\n        \"type\": \"integer\"\n      },\n      \"build\": {\n        \"type\": \"string\"\n      },\n      \"scope\": {\n        \"type\": \"string\"\n      },\n      \"request\": {\n        \"type\": \"string\"\n      },\n      \"region\": {\n        \"type\": \"string\"\n      },\n      \"revision\": {\n        \"type\": \"integer\"\n      },\n      \"instance\": {\n        \"type\": \"string\"\n      },\n      \"event\": {\n        \"type\": \"string\"\n      },\n      \"schema\": {\n        \"type\": \"string\"\n      },\n      \"sequence\": {\n        \"type\": \"integer\"\n      },\n      \"data\": {\n        \"type\": \"json\"\n      },\n      \"regions\": {\n        \"type\": \"map:integer\"\n      },\n      \"context\": {\n        \"type\": \"ThemeContext\",\n        \"optional\": true\n      }\n    },\n    \"Response\": {\n      \"protocol\": {\n        \"type\": \"integer\"\n      },\n      \"build\": {\n        \"type\": \"string\"\n      },\n      \"scope\": {\n        \"type\": \"string\"\n      },\n      \"request\": {\n        \"type\": \"string\"\n      },\n      \"region\": {\n        \"type\": \"string\"\n      },\n      \"revision\": {\n        \"type\": \"integer\"\n      },\n      \"sequence\": {\n        \"type\": \"integer\"\n      },\n      \"outcome\": {\n        \"type\": \"string\",\n        \"enum\": [\"ok\", \"invalid\", \"error\"]\n      },\n      \"operations\": {\n        \"type\": \"[]Command\"\n      },\n      \"error\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"fragments\": {\n        \"type\": \"[]Fragment\"\n      },\n      \"resources\": {\n        \"type\": \"[]Resource\"\n      },\n      \"validation\": {\n        \"type\": \"ValidationResult\",\n        \"optional\": true\n      }\n    },\n    \"Asset\": {\n      \"url\": {\n        \"type\": \"string\"\n      },\n      \"sha256\": {\n        \"type\": \"string\"\n      }\n    },\n    \"Resource\": {\n      \"id\": {\n        \"type\": \"string\"\n      },\n      \"build\": {\n        \"type\": \"string\"\n      },\n      \"js\": {\n        \"type\": \"[]Asset\"\n      },\n      \"css\": {\n        \"type\": \"[]Asset\"\n      },\n      \"imports\": {\n        \"type\": \"[]string\"\n      }\n    },\n    \"Fragment\": {\n      \"region\": {\n        \"type\": \"string\"\n      },\n      \"previous\": {\n        \"type\": \"integer\"\n      },\n      \"revision\": {\n        \"type\": \"integer\"\n      },\n      \"html\": {\n        \"type\": \"string\"\n      },\n      \"models\": {\n        \"type\": \"[]Model\"\n      },\n      \"reset\": {\n        \"type\": \"boolean\"\n      },\n      \"themes\": {\n        \"type\": \"[]ThemeScope\"\n      }\n    },\n    \"ComponentAlgorithm\": {\n      \"mode\": {\n        \"type\": \"string\",\n        \"enum\": [\"off\", \"inherit\", \"custom\"]\n      },\n      \"names\": {\n        \"type\": \"[]string\"\n      }\n    },\n    \"ComponentThemeSpec\": {\n      \"token\": {\n        \"type\": \"map:json\",\n        \"optional\": true\n      },\n      \"algorithm\": {\n        \"type\": \"ComponentAlgorithm\",\n        \"optional\": true\n      }\n    },\n    \"ThemeSpec\": {\n      \"algorithm\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      },\n      \"token\": {\n        \"type\": \"map:json\",\n        \"optional\": true\n      },\n      \"components\": {\n        \"type\": \"map:ComponentThemeSpec\",\n        \"optional\": true\n      },\n      \"inherit\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"cssVar\": {\n        \"type\": \"CSSVarConfig\",\n        \"optional\": true\n      },\n      \"hashed\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"ThemeResolved\": {\n      \"effective\": {\n        \"type\": \"ThemeSpec\"\n      },\n      \"token\": {\n        \"type\": \"map:json\"\n      },\n      \"components\": {\n        \"type\": \"map:map:json\"\n      },\n      \"tokenWarnings\": {\n        \"type\": \"map:[]string\",\n        \"optional\": true\n      }\n    },\n    \"ThemeDefinition\": {\n      \"id\": {\n        \"type\": \"string\"\n      },\n      \"parent\": {\n        \"type\": \"string\"\n      },\n      \"owner\": {\n        \"type\": \"string\"\n      },\n      \"spec\": {\n        \"type\": \"ThemeSpec\"\n      },\n      \"config\": {\n        \"type\": \"ConfigSpec\"\n      },\n      \"explicitTheme\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"ThemeScope\": {\n      \"bindings\": {\n        \"type\": \"map:ValueBinding\",\n        \"optional\": true\n      },\n      \"definition\": {\n        \"type\": \"ThemeDefinition\"\n      },\n      \"result\": {\n        \"type\": \"ThemeResolved\",\n        \"optional\": true\n      },\n      \"resultFrom\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"ThemeContext\": {\n      \"scopes\": {\n        \"type\": \"[]ThemeDefinition\"\n      },\n      \"regions\": {\n        \"type\": \"map:string\"\n      },\n      \"revisions\": {\n        \"type\": \"map:integer\"\n      },\n      \"origin\": {\n        \"type\": \"string\"\n      },\n      \"registry\": {\n        \"type\": \"string\"\n      },\n      \"layouts\": {\n        \"type\": \"map:LayoutContext\"\n      },\n      \"originLayout\": {\n        \"type\": \"LayoutContext\",\n        \"optional\": true\n      }\n    },\n    \"TokenChange\": {\n      \"name\": {\n        \"type\": \"string\"\n      },\n      \"component\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"value\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"model\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"ThemeRuntime\": {\n      \"algorithms\": {\n        \"type\": \"[]string\"\n      },\n      \"stamp\": {\n        \"type\": \"string\"\n      },\n      \"endpoint\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"ThemeRequest\": {\n      \"protocol\": {\n        \"type\": \"integer\"\n      },\n      \"build\": {\n        \"type\": \"string\"\n      },\n      \"registry\": {\n        \"type\": \"string\"\n      },\n      \"effective\": {\n        \"type\": \"ThemeSpec\"\n      }\n    },\n    \"ThemeResponse\": {\n      \"protocol\": {\n        \"type\": \"integer\"\n      },\n      \"build\": {\n        \"type\": \"string\"\n      },\n      \"registry\": {\n        \"type\": \"string\"\n      },\n      \"result\": {\n        \"type\": \"ThemeResolved\"\n      }\n    },\n    \"ThemeChange\": {\n      \"spec\": {\n        \"type\": \"ThemeSpec\"\n      },\n      \"result\": {\n        \"type\": \"ThemeResolved\"\n      }\n    },\n    \"LocaleSpec\": {\n      \"name\": {\n        \"type\": \"string\"\n      },\n      \"data\": {\n        \"type\": \"map:json\"\n      }\n    },\n    \"ConfigEmptyContent\": {\n      \"component\": { \"type\": \"string\" },\n      \"content\": { \"type\": \"ContentNode\" }\n    },\n    \"FormPresentationDefaults\": {\n      \"semantic\": { \"type\": \"SemanticDefaults\" },\n      \"colon\": { \"type\": \"boolean\", \"optional\": true },\n      \"labelWrap\": { \"type\": \"boolean\", \"optional\": true },\n      \"labelAlign\": { \"type\": \"string\", \"enum\": [\"left\", \"right\", \"start\", \"end\"], \"optional\": true },\n      \"requiredMark\": { \"type\": \"string\", \"enum\": [\"required\", \"hidden\", \"optional\"], \"optional\": true },\n      \"tooltipTitle\": { \"type\": \"ContentNode\", \"optional\": true },\n      \"tooltipIcon\": { \"type\": \"ContentNode\", \"optional\": true },\n      \"tooltipPlacement\": { \"type\": \"string\", \"optional\": true },\n      \"tooltipOptions\": { \"type\": \"TooltipDefaults\", \"optional\": true }\n    },\n    \"FormUpdate\": {\n      \"region\": { \"type\": \"string\" },\n      \"dependencies\": { \"type\": \"[][]json\" },\n      \"initial\": { \"type\": \"json\" },\n      \"binding\": { \"type\": \"Binding\" }\n    },\n    \"ConfigSpec\": {\n      \"renderMode\": {\n        \"type\": \"string\",\n        \"enum\": [\"auto\", \"browser\", \"server\"],\n        \"optional\": true\n      },\n      \"dividerVariant\": {\n        \"type\": \"string\",\n        \"enum\": [\"solid\", \"dashed\", \"dotted\"],\n        \"optional\": true\n      },\n      \"stepsVariant\": {\n        \"type\": \"string\",\n        \"enum\": [\"filled\", \"outlined\"],\n        \"optional\": true\n      },\n      \"timelineVariant\": {\n        \"type\": \"string\",\n        \"enum\": [\"filled\", \"outlined\"],\n        \"optional\": true\n      },\n      \"checkbox\": { \"type\": \"SemanticDefaults\", \"optional\": true },\n      \"formPresentation\": { \"type\": \"FormPresentationDefaults\", \"optional\": true },\n      \"popupOverflow\": { \"type\": \"string\", \"enum\": [\"viewport\", \"scroll\"], \"optional\": true },\n      \"renderEmpty\": { \"type\": \"[]ConfigEmptyContent\", \"optional\": true, \"preserveEmpty\": true },\n      \"prefixCls\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"size\": {\n        \"type\": \"string\",\n        \"enum\": [\"small\", \"medium\", \"middle\", \"large\"],\n        \"optional\": true\n      },\n      \"disabled\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"direction\": {\n        \"type\": \"string\",\n        \"enum\": [\"ltr\", \"rtl\"],\n        \"optional\": true\n      },\n      \"locale\": {\n        \"type\": \"LocaleSpec\",\n        \"optional\": true\n      },\n      \"formMessages\": {\n        \"type\": \"FormMessages\",\n        \"optional\": true\n      },\n      \"formScroll\": {\n        \"type\": \"FormScroll\",\n        \"optional\": true\n      },\n      \"formProvider\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"switch\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"wave\": {\n        \"type\": \"WaveConfig\",\n        \"optional\": true\n      },\n      \"iconPrefixCls\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"warning\": {\n        \"type\": \"WarningConfig\",\n        \"optional\": true\n      },\n      \"divider\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"flex\": {\n        \"type\": \"FlexDefaults\",\n        \"optional\": true\n      },\n      \"empty\": {\n        \"type\": \"EmptyDefaults\",\n        \"optional\": true\n      },\n      \"space\": {\n        \"type\": \"SpaceDefaults\",\n        \"optional\": true\n      },\n      \"skeleton\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"layout\": {\n        \"type\": \"LayoutDefaults\",\n        \"optional\": true\n      },\n      \"tag\": {\n        \"type\": \"TagDefaults\",\n        \"optional\": true\n      },\n      \"alert\": {\n        \"type\": \"AlertDefaults\",\n        \"optional\": true\n      },\n      \"result\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"radio\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"spin\": {\n        \"type\": \"SpinDefaults\",\n        \"optional\": true\n      },\n      \"badge\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"ribbon\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"tooltip\": {\n        \"type\": \"TooltipDefaults\",\n        \"optional\": true\n      },\n      \"popupContainer\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"progress\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"popover\": {\n        \"type\": \"PopoverDefaults\",\n        \"optional\": true\n      },\n      \"avatar\": {\n        \"type\": \"LayoutDefaults\",\n        \"optional\": true\n      },\n      \"card\": {\n        \"type\": \"CardDefaults\",\n        \"optional\": true\n      },\n      \"cardMeta\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"tabs\": {\n        \"type\": \"TabsDefaults\",\n        \"optional\": true\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"outlined\", \"borderless\", \"filled\", \"underlined\"],\n        \"optional\": true\n      },\n      \"input\": {\n        \"type\": \"InputDefaults\",\n        \"optional\": true\n      },\n      \"inputNumber\": {\n        \"type\": \"InputNumberDefaults\",\n        \"optional\": true\n      },\n      \"inputSearch\": {\n        \"type\": \"InputSearchDefaults\",\n        \"optional\": true\n      },\n      \"button\": {\n        \"type\": \"ButtonDefaults\",\n        \"optional\": true\n      },\n      \"inputPassword\": {\n        \"type\": \"InputPasswordDefaults\",\n        \"optional\": true\n      },\n      \"textArea\": {\n        \"type\": \"InputDefaults\",\n        \"optional\": true\n      },\n      \"otp\": {\n        \"type\": \"OTPDefaults\",\n        \"optional\": true\n      },\n      \"affix\": {\n        \"type\": \"LayoutDefaults\",\n        \"optional\": true\n      },\n      \"targetContainer\": {\n        \"type\": \"ContainerTarget\",\n        \"optional\": true\n      },\n      \"autoComplete\": {\n        \"type\": \"AutoCompleteDefaults\",\n        \"optional\": true\n      },\n      \"select\": {\n        \"type\": \"SelectDefaults\",\n        \"optional\": true\n      },\n      \"virtual\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"popupMatchSelectWidth\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"descriptions\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"segmented\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"slider\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"steps\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"timeline\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"statistic\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"watermark\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"floatButton\": {\n        \"type\": \"FloatButtonDefaults\",\n        \"optional\": true\n      },\n      \"floatButtonGroup\": {\n        \"type\": \"FloatButtonGroupDefaults\",\n        \"optional\": true\n      },\n      \"qrcode\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"borderBeam\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"collapse\": {\n        \"type\": \"CollapseDefaults\",\n        \"optional\": true\n      },\n      \"anchor\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"rate\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"menu\": {\n        \"type\": \"MenuDefaults\",\n        \"optional\": true\n      },\n      \"dropdown\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"breadcrumb\": {\n        \"type\": \"BreadcrumbDefaults\",\n        \"optional\": true\n      },\n      \"popconfirm\": {\n        \"type\": \"PopconfirmDefaults\",\n        \"optional\": true\n      },\n      \"splitter\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"drawer\": {\n        \"type\": \"DrawerDefaults\",\n        \"optional\": true\n      },\n      \"pagination\": {\n        \"type\": \"PaginationDefaults\",\n        \"optional\": true\n      },\n      \"modal\": {\n        \"type\": \"ModalDefaults\",\n        \"optional\": true\n      },\n      \"tree\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"list\": {\n        \"type\": \"ListDefaults\",\n        \"optional\": true\n      },\n      \"masonry\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"typography\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"image\": {\n        \"type\": \"ImageDefaults\",\n        \"optional\": true\n      },\n      \"notification\": {\n        \"type\": \"NotificationDefaults\",\n        \"optional\": true\n      },\n      \"transfer\": {\n        \"type\": \"TransferDefaults\",\n        \"optional\": true\n      },\n      \"mentions\": {\n        \"type\": \"MentionsDefaults\",\n        \"optional\": true\n      },\n      \"carousel\": {\n        \"type\": \"LayoutDefaults\",\n        \"optional\": true\n      },\n      \"tour\": {\n        \"type\": \"TourDefaults\",\n        \"optional\": true\n      },\n      \"calendar\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"datePicker\": {\n        \"type\": \"DatePickerDefaults\",\n        \"optional\": true\n      },\n      \"timePicker\": {\n        \"type\": \"DatePickerDefaults\",\n        \"optional\": true\n      },\n      \"rangePicker\": {\n        \"type\": \"RangePickerDefaults\",\n        \"optional\": true\n      },\n      \"table\": {\n        \"type\": \"TableDefaults\",\n        \"optional\": true\n      },\n      \"colorPicker\": {\n        \"type\": \"ColorPickerDefaults\",\n        \"optional\": true\n      },\n      \"listy\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"cascader\": {\n        \"type\": \"CascaderDefaults\",\n        \"optional\": true\n      },\n      \"treeSelect\": {\n        \"type\": \"TreeSelectDefaults\",\n        \"optional\": true\n      },\n      \"message\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"app\": {\n        \"type\": \"AppDefaults\",\n        \"optional\": true\n      },\n      \"upload\": {\n        \"type\": \"UploadDefaults\",\n        \"optional\": true\n      }\n    },\n    \"ConfigResolved\": {\n      \"renderMode\": {\n        \"type\": \"string\",\n        \"enum\": [\"auto\", \"browser\", \"server\"],\n        \"optional\": true\n      },\n      \"dividerVariant\": {\n        \"type\": \"string\",\n        \"enum\": [\"solid\", \"dashed\", \"dotted\"],\n        \"optional\": true\n      },\n      \"stepsVariant\": {\n        \"type\": \"string\",\n        \"enum\": [\"filled\", \"outlined\"],\n        \"optional\": true\n      },\n      \"timelineVariant\": {\n        \"type\": \"string\",\n        \"enum\": [\"filled\", \"outlined\"],\n        \"optional\": true\n      },\n      \"checkbox\": { \"type\": \"SemanticDefaults\", \"optional\": true },\n      \"formPresentation\": { \"type\": \"FormPresentationDefaults\", \"optional\": true },\n      \"popupOverflow\": { \"type\": \"string\", \"enum\": [\"viewport\", \"scroll\"], \"optional\": true },\n      \"renderEmpty\": { \"type\": \"[]ConfigEmptyContent\", \"optional\": true, \"preserveEmpty\": true },\n      \"prefixCls\": {\n        \"type\": \"string\"\n      },\n      \"size\": {\n        \"type\": \"string\",\n        \"enum\": [\"small\", \"medium\", \"middle\", \"large\"]\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"direction\": {\n        \"type\": \"string\",\n        \"enum\": [\"ltr\", \"rtl\"]\n      },\n      \"locale\": {\n        \"type\": \"LocaleSpec\"\n      },\n      \"formMessages\": {\n        \"type\": \"FormMessages\",\n        \"optional\": true\n      },\n      \"formScroll\": {\n        \"type\": \"FormScroll\",\n        \"optional\": true\n      },\n      \"formProvider\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"switch\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"wave\": {\n        \"type\": \"WaveConfig\",\n        \"optional\": true\n      },\n      \"iconPrefixCls\": {\n        \"type\": \"string\"\n      },\n      \"warning\": {\n        \"type\": \"WarningConfig\",\n        \"optional\": true\n      },\n      \"divider\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"flex\": {\n        \"type\": \"FlexDefaults\",\n        \"optional\": true\n      },\n      \"empty\": {\n        \"type\": \"EmptyDefaults\",\n        \"optional\": true\n      },\n      \"space\": {\n        \"type\": \"SpaceDefaults\",\n        \"optional\": true\n      },\n      \"skeleton\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"layout\": {\n        \"type\": \"LayoutDefaults\",\n        \"optional\": true\n      },\n      \"tag\": {\n        \"type\": \"TagDefaults\",\n        \"optional\": true\n      },\n      \"alert\": {\n        \"type\": \"AlertDefaults\",\n        \"optional\": true\n      },\n      \"result\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"radio\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"spin\": {\n        \"type\": \"SpinDefaults\",\n        \"optional\": true\n      },\n      \"badge\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"ribbon\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"tooltip\": {\n        \"type\": \"TooltipDefaults\",\n        \"optional\": true\n      },\n      \"popupContainer\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"progress\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"popover\": {\n        \"type\": \"PopoverDefaults\",\n        \"optional\": true\n      },\n      \"avatar\": {\n        \"type\": \"LayoutDefaults\",\n        \"optional\": true\n      },\n      \"card\": {\n        \"type\": \"CardDefaults\",\n        \"optional\": true\n      },\n      \"cardMeta\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"tabs\": {\n        \"type\": \"TabsDefaults\",\n        \"optional\": true\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"outlined\", \"borderless\", \"filled\", \"underlined\"],\n        \"optional\": true\n      },\n      \"input\": {\n        \"type\": \"InputDefaults\",\n        \"optional\": true\n      },\n      \"inputNumber\": {\n        \"type\": \"InputNumberDefaults\",\n        \"optional\": true\n      },\n      \"inputSearch\": {\n        \"type\": \"InputSearchDefaults\",\n        \"optional\": true\n      },\n      \"button\": {\n        \"type\": \"ButtonDefaults\",\n        \"optional\": true\n      },\n      \"inputPassword\": {\n        \"type\": \"InputPasswordDefaults\",\n        \"optional\": true\n      },\n      \"textArea\": {\n        \"type\": \"InputDefaults\",\n        \"optional\": true\n      },\n      \"otp\": {\n        \"type\": \"OTPDefaults\",\n        \"optional\": true\n      },\n      \"affix\": {\n        \"type\": \"LayoutDefaults\",\n        \"optional\": true\n      },\n      \"targetContainer\": {\n        \"type\": \"ContainerTarget\",\n        \"optional\": true\n      },\n      \"autoComplete\": {\n        \"type\": \"AutoCompleteDefaults\",\n        \"optional\": true\n      },\n      \"select\": {\n        \"type\": \"SelectDefaults\",\n        \"optional\": true\n      },\n      \"virtual\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"popupMatchSelectWidth\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"descriptions\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"segmented\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"slider\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"steps\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"timeline\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"statistic\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"watermark\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"floatButton\": {\n        \"type\": \"FloatButtonDefaults\",\n        \"optional\": true\n      },\n      \"floatButtonGroup\": {\n        \"type\": \"FloatButtonGroupDefaults\",\n        \"optional\": true\n      },\n      \"qrcode\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"borderBeam\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"collapse\": {\n        \"type\": \"CollapseDefaults\",\n        \"optional\": true\n      },\n      \"anchor\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"rate\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"menu\": {\n        \"type\": \"MenuDefaults\",\n        \"optional\": true\n      },\n      \"dropdown\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"breadcrumb\": {\n        \"type\": \"BreadcrumbDefaults\",\n        \"optional\": true\n      },\n      \"popconfirm\": {\n        \"type\": \"PopconfirmDefaults\",\n        \"optional\": true\n      },\n      \"splitter\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"drawer\": {\n        \"type\": \"DrawerDefaults\",\n        \"optional\": true\n      },\n      \"pagination\": {\n        \"type\": \"PaginationDefaults\",\n        \"optional\": true\n      },\n      \"modal\": {\n        \"type\": \"ModalDefaults\",\n        \"optional\": true\n      },\n      \"tree\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"list\": {\n        \"type\": \"ListDefaults\",\n        \"optional\": true\n      },\n      \"masonry\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"typography\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"image\": {\n        \"type\": \"ImageDefaults\",\n        \"optional\": true\n      },\n      \"notification\": {\n        \"type\": \"NotificationDefaults\",\n        \"optional\": true\n      },\n      \"transfer\": {\n        \"type\": \"TransferDefaults\",\n        \"optional\": true\n      },\n      \"mentions\": {\n        \"type\": \"MentionsDefaults\",\n        \"optional\": true\n      },\n      \"carousel\": {\n        \"type\": \"LayoutDefaults\",\n        \"optional\": true\n      },\n      \"tour\": {\n        \"type\": \"TourDefaults\",\n        \"optional\": true\n      },\n      \"calendar\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"datePicker\": {\n        \"type\": \"DatePickerDefaults\",\n        \"optional\": true\n      },\n      \"timePicker\": {\n        \"type\": \"DatePickerDefaults\",\n        \"optional\": true\n      },\n      \"rangePicker\": {\n        \"type\": \"RangePickerDefaults\",\n        \"optional\": true\n      },\n      \"table\": {\n        \"type\": \"TableDefaults\",\n        \"optional\": true\n      },\n      \"colorPicker\": {\n        \"type\": \"ColorPickerDefaults\",\n        \"optional\": true\n      },\n      \"listy\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"cascader\": {\n        \"type\": \"CascaderDefaults\",\n        \"optional\": true\n      },\n      \"treeSelect\": {\n        \"type\": \"TreeSelectDefaults\",\n        \"optional\": true\n      },\n      \"message\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      },\n      \"app\": {\n        \"type\": \"AppDefaults\",\n        \"optional\": true\n      },\n      \"upload\": {\n        \"type\": \"UploadDefaults\",\n        \"optional\": true\n      }\n    },\n    \"ValueBinding\": {\n      \"model\": {\n        \"type\": \"string\"\n      },\n      \"path\": {\n        \"type\": \"[]json\"\n      }\n    },\n    \"ModelPatch\": {\n      \"path\": {\n        \"type\": \"[]json\"\n      },\n      \"value\": {\n        \"type\": \"json\"\n      },\n      \"merge\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"FormRule\": {\n      \"type\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\n          \"string\",\n          \"number\",\n          \"integer\",\n          \"float\",\n          \"boolean\",\n          \"array\",\n          \"object\",\n          \"enum\",\n          \"email\",\n          \"tel\",\n          \"url\",\n          \"hex\",\n          \"pattern\",\n          \"any\",\n          \"date\",\n          \"method\",\n          \"regexp\"\n        ]\n      },\n      \"required\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"min\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"max\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"len\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"pattern\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"enum\": {\n        \"type\": \"[]json\",\n        \"optional\": true\n      },\n      \"message\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"whitespace\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"warningOnly\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"equalTo\": {\n        \"type\": \"[]json\",\n        \"optional\": true\n      },\n      \"validator\": {\n        \"type\": \"FormValidator\",\n        \"optional\": true\n      },\n      \"triggers\": {\n        \"type\": \"FormTriggers\",\n        \"optional\": true\n      },\n      \"fields\": {\n        \"type\": \"map:FormRule\",\n        \"optional\": true\n      },\n      \"defaultField\": {\n        \"type\": \"FormRule\",\n        \"optional\": true\n      },\n      \"transform\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      }\n    },\n    \"FormField\": {\n      \"form\": {\n        \"type\": \"string\"\n      },\n      \"name\": {\n        \"type\": \"[]json\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\"\n      },\n      \"label\": {\n        \"type\": \"string\"\n      },\n      \"rules\": {\n        \"type\": \"[]FormRule\"\n      },\n      \"dependencies\": {\n        \"type\": \"[][]json\"\n      },\n      \"normalize\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"control\": {\n        \"type\": \"string\"\n      },\n      \"preserve\": {\n        \"type\": \"boolean\"\n      },\n      \"preserveInherited\": {\n        \"type\": \"boolean\"\n      },\n      \"noStyle\": {\n        \"type\": \"boolean\"\n      },\n      \"parent\": {\n        \"type\": \"string\"\n      },\n      \"notifyParent\": {\n        \"type\": \"boolean\"\n      },\n      \"initialValue\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"triggers\": {\n        \"type\": \"FormTriggers\"\n      },\n      \"validationOrder\": {\n        \"type\": \"string\",\n        \"enum\": [\"all\", \"first\", \"parallel\"]\n      },\n      \"debounce\": {\n        \"type\": \"integer\"\n      },\n      \"messageVariables\": {\n        \"type\": \"map:string\",\n        \"optional\": true\n      }\n    },\n    \"FormControlAdapter\": {\n      \"tag\": { \"type\": \"string\", \"enum\": [\"input\", \"textarea\", \"select\"], \"optional\": true },\n      \"multiple\": { \"type\": \"boolean\", \"optional\": true },\n      \"valueProp\": { \"type\": \"string\", \"enum\": [\"value\", \"checked\"] },\n      \"trigger\": { \"type\": \"string\", \"enum\": [\"input\", \"change\"] },\n      \"valueProps\": { \"type\": \"Expression\", \"optional\": true },\n      \"fromEvent\": { \"type\": \"Expression\", \"optional\": true }\n    },\n    \"FormConfig\": {\n      \"fields\": {\n        \"type\": \"FormFields\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"preserve\": {\n        \"type\": \"boolean\"\n      },\n      \"clearOnDestroy\": {\n        \"type\": \"boolean\"\n      },\n      \"model\": {\n        \"type\": \"string\"\n      },\n      \"codec\": {\n        \"type\": \"Codec\"\n      },\n      \"initial\": {\n        \"type\": \"json\"\n      },\n      \"onFinish\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onFailed\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"layout\": {\n        \"type\": \"string\",\n        \"enum\": [\"horizontal\", \"vertical\", \"inline\"]\n      },\n      \"lists\": {\n        \"type\": \"[]FormList\",\n        \"optional\": true\n      },\n      \"onList\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"values\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"triggers\": {\n        \"type\": \"FormTriggers\"\n      },\n      \"messages\": {\n        \"type\": \"FormMessages\",\n        \"optional\": true\n      },\n      \"scrollToFirstError\": {\n        \"type\": \"FormScroll\",\n        \"optional\": true\n      },\n      \"onValuesChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onFieldsChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"name\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"provider\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"fieldRegion\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      }\n    },\n    \"ValidationResult\": {\n      \"errors\": {\n        \"type\": \"[]string\"\n      }\n    },\n    \"FormValidator\": {\n      \"binding\": {\n        \"type\": \"Binding\"\n      },\n      \"values\": {\n        \"type\": \"Codec\"\n      }\n    },\n    \"FormList\": {\n      \"id\": {\n        \"type\": \"string\"\n      },\n      \"name\": {\n        \"type\": \"[]json\"\n      },\n      \"keys\": {\n        \"type\": \"[]integer\"\n      },\n      \"next\": {\n        \"type\": \"integer\"\n      },\n      \"rules\": {\n        \"type\": \"[]FormRule\",\n        \"optional\": true\n      },\n      \"initialValue\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"triggers\": {\n        \"type\": \"FormTriggers\"\n      }\n    },\n    \"FormListOperation\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"add\", \"remove\", \"move\", \"reset\", \"refresh\"]\n      },\n      \"name\": {\n        \"type\": \"[]json\"\n      },\n      \"indexes\": {\n        \"type\": \"[]integer\"\n      },\n      \"value\": {\n        \"type\": \"json\"\n      },\n      \"resetNames\": {\n        \"type\": \"FormNames\",\n        \"optional\": true\n      },\n      \"resetLists\": {\n        \"type\": \"FormNames\",\n        \"optional\": true\n      }\n    },\n    \"FormTriggers\": {\n      \"events\": {\n        \"type\": \"[]string\"\n      }\n    },\n    \"FormMessages\": {\n      \"default\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"required\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"enum\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"whitespace\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"date\": {\n        \"type\": \"FormDateMessages\",\n        \"optional\": true\n      },\n      \"types\": {\n        \"type\": \"FormTypeMessages\",\n        \"optional\": true\n      },\n      \"string\": {\n        \"type\": \"FormRangeMessages\",\n        \"optional\": true\n      },\n      \"number\": {\n        \"type\": \"FormRangeMessages\",\n        \"optional\": true\n      },\n      \"array\": {\n        \"type\": \"FormRangeMessages\",\n        \"optional\": true\n      },\n      \"pattern\": {\n        \"type\": \"FormPatternMessages\",\n        \"optional\": true\n      }\n    },\n    \"FormDateMessages\": {\n      \"format\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"parse\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"invalid\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"FormTypeMessages\": {\n      \"string\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"method\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"array\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"object\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"number\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"date\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"boolean\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"integer\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"float\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"regexp\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"email\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"tel\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"url\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"hex\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"FormRangeMessages\": {\n      \"len\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"min\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"max\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"range\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"FormPatternMessages\": {\n      \"mismatch\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"FormFieldData\": {\n      \"name\": {\n        \"type\": \"[]json\"\n      },\n      \"value\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"errors\": {\n        \"type\": \"FormFieldMessages\",\n        \"optional\": true\n      },\n      \"warnings\": {\n        \"type\": \"FormFieldMessages\",\n        \"optional\": true\n      },\n      \"touched\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"validating\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"FormFields\": {\n      \"fields\": {\n        \"type\": \"[]FormFieldData\"\n      }\n    },\n    \"FormScrollOptions\": {\n      \"behavior\": {\n        \"type\": \"string\",\n        \"enum\": [\"auto\", \"smooth\", \"instant\"]\n      },\n      \"block\": {\n        \"type\": \"string\",\n        \"enum\": [\"start\", \"center\", \"end\", \"nearest\"]\n      },\n      \"inline\": {\n        \"type\": \"string\",\n        \"enum\": [\"start\", \"center\", \"end\", \"nearest\"]\n      },\n      \"scrollMode\": {\n        \"type\": \"string\",\n        \"enum\": [\"always\", \"if-needed\"]\n      },\n      \"focus\": {\n        \"type\": \"boolean\"\n      },\n      \"boundary\": {\n        \"type\": \"string\"\n      },\n      \"skipOverflowHiddenElements\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"FormScroll\": {\n      \"enabled\": {\n        \"type\": \"boolean\"\n      },\n      \"options\": {\n        \"type\": \"FormScrollOptions\"\n      }\n    },\n    \"FormFieldScroll\": {\n      \"name\": {\n        \"type\": \"[]json\"\n      },\n      \"options\": {\n        \"type\": \"FormScrollOptions\"\n      }\n    },\n    \"FormFieldMessages\": {\n      \"messages\": {\n        \"type\": \"[]string\"\n      }\n    },\n    \"CheckboxGroupConfig\": {\n      \"semantics\": {\n        \"type\": \"[]SemanticState\",\n        \"optional\": true\n      },\n      \"value\": {\n        \"type\": \"[]json\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"item\": {\n        \"type\": \"Codec\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"CheckboxGroupOption\": {\n      \"events\": { \"type\": \"[]DOMListener\", \"optional\": true },\n      \"semantics\": { \"type\": \"[]SemanticState\", \"optional\": true },\n      \"value\": {\n        \"type\": \"json\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"indeterminate\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"ComputedArray\": {\n      \"length\": {\n        \"type\": \"integer\"\n      },\n      \"items\": {\n        \"type\": \"map:ComputedValue\"\n      }\n    },\n    \"ComputedObject\": {\n      \"fields\": {\n        \"type\": \"map:ComputedValue\"\n      }\n    },\n    \"ComputedValue\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"undefined\", \"null\", \"boolean\", \"string\", \"number\", \"array\", \"object\"]\n      },\n      \"scalar\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"number\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"array\": {\n        \"type\": \"ComputedArray\",\n        \"optional\": true\n      },\n      \"object\": {\n        \"type\": \"ComputedObject\",\n        \"optional\": true\n      }\n    },\n    \"ExpressionObject\": {\n      \"fields\": {\n        \"type\": \"map:Expression\"\n      }\n    },\n    \"Expression\": {\n      \"op\": {\n        \"type\": \"string\"\n      },\n      \"args\": {\n        \"type\": \"[]Expression\",\n        \"optional\": true\n      },\n      \"value\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"object\": {\n        \"type\": \"ExpressionObject\",\n        \"optional\": true\n      }\n    },\n    \"FormItemStatus\": {\n      \"form\": {\n        \"type\": \"string\"\n      },\n      \"parent\": {\n        \"type\": \"string\"\n      },\n      \"noStyle\": {\n        \"type\": \"boolean\"\n      },\n      \"feedback\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"status\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"success\", \"warning\", \"error\", \"validating\"],\n        \"optional\": true\n      }\n    },\n    \"FormNames\": {\n      \"paths\": {\n        \"type\": \"[][]json\"\n      }\n    },\n    \"FormQuery\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\n          \"value\",\n          \"values\",\n          \"errors\",\n          \"warnings\",\n          \"fields-errors\",\n          \"touched\",\n          \"fields-touched\",\n          \"validating\",\n          \"fields-validating\",\n          \"instance\"\n        ]\n      },\n      \"name\": {\n        \"type\": \"[]json\",\n        \"optional\": true\n      },\n      \"names\": {\n        \"type\": \"FormNames\",\n        \"optional\": true\n      },\n      \"all\": {\n        \"type\": \"boolean\"\n      },\n      \"allTouched\": {\n        \"type\": \"boolean\"\n      },\n      \"filter\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      }\n    },\n    \"FormRead\": {\n      \"form\": {\n        \"type\": \"string\"\n      },\n      \"model\": {\n        \"type\": \"string\"\n      },\n      \"query\": {\n        \"type\": \"FormQuery\"\n      },\n      \"result\": {\n        \"type\": \"Codec\"\n      },\n      \"selectors\": {\n        \"type\": \"[]Expression\",\n        \"optional\": true\n      },\n      \"instance\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"FormCapture\": {\n      \"read\": {\n        \"type\": \"FormRead\"\n      },\n      \"destination\": {\n        \"type\": \"string\"\n      }\n    },\n    \"FormWatch\": {\n      \"read\": {\n        \"type\": \"FormRead\"\n      },\n      \"preserve\": {\n        \"type\": \"boolean\"\n      },\n      \"format\": {\n        \"type\": \"string\",\n        \"enum\": [\"text\", \"json\"]\n      },\n      \"placeholder\": {\n        \"type\": \"string\"\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"FormValidate\": {\n      \"read\": {\n        \"type\": \"FormRead\"\n      },\n      \"recursive\": {\n        \"type\": \"boolean\"\n      },\n      \"dirty\": {\n        \"type\": \"boolean\"\n      },\n      \"validateOnly\": {\n        \"type\": \"boolean\"\n      },\n      \"onSuccess\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onFailure\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"FormHandle\": {\n      \"form\": {\n        \"type\": \"string\"\n      },\n      \"model\": {\n        \"type\": \"string\"\n      },\n      \"token\": {\n        \"type\": \"string\"\n      },\n      \"codec\": {\n        \"type\": \"string\"\n      }\n    },\n    \"FormInstanceAction\": {\n      \"token\": {\n        \"type\": \"string\"\n      },\n      \"operations\": {\n        \"type\": \"[]Command\"\n      }\n    },\n    \"FormProviderConfig\": {\n      \"parent\": {\n        \"type\": \"string\"\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onFinish\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"FormItemPresentation\": {\n      \"layout\": {\n        \"type\": \"string\",\n        \"enum\": [\"horizontal\", \"vertical\", \"inline\"]\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"class\": {\n        \"type\": \"string\"\n      },\n      \"label\": {\n        \"type\": \"string\"\n      },\n      \"help\": {\n        \"type\": \"string\"\n      },\n      \"helpSet\": {\n        \"type\": \"boolean\"\n      },\n      \"hideHelp\": {\n        \"type\": \"boolean\"\n      },\n      \"extra\": {\n        \"type\": \"string\"\n      },\n      \"hidden\": {\n        \"type\": \"boolean\"\n      },\n      \"required\": {\n        \"type\": \"boolean\"\n      },\n      \"noStyle\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"FormItemContext\": {\n      \"owner\": {\n        \"type\": \"string\"\n      },\n      \"presentation\": {\n        \"type\": \"FormItemPresentation\"\n      },\n      \"status\": {\n        \"type\": \"FormItemStatus\"\n      },\n      \"field\": {\n        \"type\": \"FormField\",\n        \"optional\": true\n      }\n    },\n    \"FormSync\": {\n      \"marker\": {\n        \"type\": \"string\"\n      }\n    },\n    \"SemanticStyle\": {\n      \"part\": {\n        \"type\": \"string\"\n      },\n      \"properties\": {\n        \"type\": \"map:string\"\n      },\n      \"order\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      },\n      \"numberProperties\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      }\n    },\n    \"SemanticDefaults\": {\n      \"class\": {\n        \"type\": \"string\"\n      },\n      \"style\": {\n        \"type\": \"map:string\"\n      },\n      \"classNames\": {\n        \"type\": \"map:string\"\n      },\n      \"styles\": {\n        \"type\": \"[]SemanticStyle\"\n      },\n      \"resolve\": {\n        \"type\": \"SemanticResolverRef\",\n        \"optional\": true\n      }\n    },\n    \"SemanticState\": {\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"classNames\": {\n        \"type\": \"map:string\"\n      },\n      \"styles\": {\n        \"type\": \"[]SemanticStyle\"\n      }\n    },\n    \"SwitchConfig\": {\n      \"checked\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"loading\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"autoFocus\": {\n        \"type\": \"boolean\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      }\n    },\n    \"SemanticResolverRef\": {\n      \"name\": {\n        \"type\": \"string\"\n      },\n      \"component\": {\n        \"type\": \"string\"\n      },\n      \"registry\": {\n        \"type\": \"string\"\n      }\n    },\n    \"SemanticResolverDefinition\": {\n      \"name\": {\n        \"type\": \"string\"\n      },\n      \"component\": {\n        \"type\": \"string\"\n      }\n    },\n    \"SemanticRuntime\": {\n      \"definitions\": {\n        \"type\": \"[]SemanticResolverDefinition\"\n      },\n      \"stamp\": {\n        \"type\": \"string\"\n      }\n    },\n    \"DOMListener\": {\n      \"type\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      },\n      \"capture\": {\n        \"type\": \"boolean\"\n      },\n      \"passive\": {\n        \"type\": \"boolean\"\n      },\n      \"preventDefault\": {\n        \"type\": \"boolean\"\n      },\n      \"stopPropagation\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"WaveKeyframe\": {\n      \"offset\": {\n        \"type\": \"number\"\n      },\n      \"style\": {\n        \"type\": \"map:string\"\n      },\n      \"styles\": {\n        \"type\": \"map:Expression\"\n      }\n    },\n    \"WaveLayer\": {\n      \"class\": {\n        \"type\": \"string\"\n      },\n      \"text\": {\n        \"type\": \"string\"\n      },\n      \"style\": {\n        \"type\": \"map:string\"\n      },\n      \"styles\": {\n        \"type\": \"map:Expression\"\n      },\n      \"keyframes\": {\n        \"type\": \"[]WaveKeyframe\"\n      },\n      \"duration\": {\n        \"type\": \"Expression\"\n      },\n      \"delay\": {\n        \"type\": \"Expression\"\n      },\n      \"easing\": {\n        \"type\": \"Expression\"\n      },\n      \"iterations\": {\n        \"type\": \"integer\"\n      },\n      \"loop\": {\n        \"type\": \"boolean\"\n      },\n      \"when\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      }\n    },\n    \"WaveEffect\": {\n      \"layers\": {\n        \"type\": \"[]WaveLayer\"\n      }\n    },\n    \"WaveConfig\": {\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"triggerType\": {\n        \"type\": \"string\",\n        \"enum\": [\"click\", \"mousedown\", \"mouseup\", \"pointerdown\", \"pointerup\"]\n      },\n      \"showEffect\": {\n        \"type\": \"WaveEffect\",\n        \"optional\": true\n      }\n    },\n    \"WarningConfig\": {\n      \"strict\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"DevWarning\": {\n      \"component\": {\n        \"type\": \"string\"\n      },\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"deprecated\", \"usage\", \"breaking\", \"token\"]\n      },\n      \"message\": {\n        \"type\": \"string\"\n      },\n      \"strict\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"CSSVarConfig\": {\n      \"prefix\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"key\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"DividerConfig\": {\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      }\n    },\n    \"FlexDefaults\": {\n      \"vertical\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"class\": {\n        \"type\": \"string\"\n      },\n      \"style\": {\n        \"type\": \"map:string\"\n      }\n    },\n    \"FlexConfig\": {\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"autoFocus\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"ContentRef\": {\n      \"name\": {\n        \"type\": \"string\"\n      },\n      \"registry\": {\n        \"type\": \"string\"\n      }\n    },\n    \"ContentNode\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"undefined\", \"null\", \"bool\", \"text\", \"number\", \"ref\", \"builtin\"]\n      },\n      \"text\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"number\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"boolean\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"ref\": {\n        \"type\": \"ContentRef\",\n        \"optional\": true\n      }\n    },\n    \"ContentRuntime\": {\n      \"names\": {\n        \"type\": \"[]string\"\n      },\n      \"stamp\": {\n        \"type\": \"string\"\n      },\n      \"roots\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      }\n    },\n    \"EmptyDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"image\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"EmptyConfig\": {\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      }\n    },\n    \"CompactContext\": {\n      \"size\": {\n        \"type\": \"string\",\n        \"enum\": [\"small\", \"medium\", \"middle\", \"large\"]\n      },\n      \"orientation\": {\n        \"type\": \"string\",\n        \"enum\": [\"horizontal\", \"vertical\"]\n      },\n      \"first\": {\n        \"type\": \"boolean\"\n      },\n      \"last\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"LayoutContext\": {\n      \"tooltipProvider\": {\n        \"type\": \"TooltipProviderContext\",\n        \"optional\": true\n      },\n      \"tooltipUnique\": {\n        \"type\": \"string\"\n      },\n      \"compact\": {\n        \"type\": \"CompactContext\",\n        \"optional\": true\n      },\n      \"grid\": {\n        \"type\": \"GridRowContext\",\n        \"optional\": true\n      },\n      \"layout\": {\n        \"type\": \"LayoutOwner\",\n        \"optional\": true\n      },\n      \"sider\": {\n        \"type\": \"SiderOwner\",\n        \"optional\": true\n      },\n      \"radio\": {\n        \"type\": \"RadioContext\",\n        \"optional\": true\n      },\n      \"avatar\": {\n        \"type\": \"AvatarContext\",\n        \"optional\": true\n      },\n      \"formVariant\": {\n        \"type\": \"FormVariantContext\",\n        \"optional\": true\n      },\n      \"floatGroup\": {\n        \"type\": \"FloatGroupContext\",\n        \"optional\": true\n      },\n      \"anchor\": {\n        \"type\": \"AnchorContext\",\n        \"optional\": true\n      },\n      \"app\": {\n        \"type\": \"AppContext\",\n        \"optional\": true\n      }\n    },\n    \"SpaceSize\": {\n      \"horizontal\": {\n        \"type\": \"SpaceGap\"\n      },\n      \"vertical\": {\n        \"type\": \"SpaceGap\"\n      },\n      \"pair\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"SpaceDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"size\": {\n        \"type\": \"SpaceSize\",\n        \"optional\": true\n      }\n    },\n    \"SpaceConfig\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"space\", \"compact\", \"addon\"]\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      }\n    },\n    \"SpaceGap\": {\n      \"preset\": {\n        \"type\": \"string\",\n        \"enum\": [\"small\", \"medium\", \"middle\", \"large\"],\n        \"optional\": true\n      },\n      \"number\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"SkeletonConfig\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"main\", \"avatar\", \"button\", \"input\", \"image\", \"node\"]\n      },\n      \"rows\": {\n        \"type\": \"integer\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"active\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"GridGap\": {\n      \"number\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"text\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"empty\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"GridGutter\": {\n      \"scalar\": {\n        \"type\": \"GridGap\",\n        \"optional\": true\n      },\n      \"responsive\": {\n        \"type\": \"GridResponsiveGutter\",\n        \"optional\": true\n      }\n    },\n    \"GridRowContext\": {\n      \"owner\": {\n        \"type\": \"string\"\n      },\n      \"horizontal\": {\n        \"type\": \"GridGutter\",\n        \"optional\": true\n      },\n      \"vertical\": {\n        \"type\": \"GridGutter\",\n        \"optional\": true\n      },\n      \"wrap\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"point\": {\n        \"type\": \"string\",\n        \"enum\": [\n          \"ssr\",\n          \"none\",\n          \"xs\",\n          \"sm\",\n          \"sm-xs\",\n          \"md\",\n          \"md-xs\",\n          \"lg\",\n          \"lg-xs\",\n          \"xl\",\n          \"xl-xs\",\n          \"xxl\",\n          \"xxl-xs\",\n          \"xxxl\",\n          \"xxxl-xs\"\n        ]\n      }\n    },\n    \"GridConfig\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"row\", \"col\", \"observer\"]\n      },\n      \"baseClass\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"row\": {\n        \"type\": \"GridRowContext\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"rules\": {\n        \"type\": \"[]GridRule\"\n      },\n      \"variables\": {\n        \"type\": \"map:string\"\n      },\n      \"media\": {\n        \"type\": \"map:number\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"queries\": {\n        \"type\": \"map:string\"\n      }\n    },\n    \"GridResponsiveGutter\": {\n      \"values\": {\n        \"type\": \"map:GridGap\"\n      }\n    },\n    \"GridRule\": {\n      \"point\": {\n        \"type\": \"string\",\n        \"enum\": [\n          \"base\",\n          \"ssr\",\n          \"none\",\n          \"xs\",\n          \"sm\",\n          \"sm-xs\",\n          \"md\",\n          \"md-xs\",\n          \"lg\",\n          \"lg-xs\",\n          \"xl\",\n          \"xl-xs\",\n          \"xxl\",\n          \"xxl-xs\",\n          \"xxxl\",\n          \"xxxl-xs\"\n        ]\n      },\n      \"properties\": {\n        \"type\": \"map:string\"\n      }\n    },\n    \"LayoutDefaults\": {\n      \"class\": {\n        \"type\": \"string\"\n      },\n      \"style\": {\n        \"type\": \"map:string\"\n      }\n    },\n    \"LayoutOwner\": {\n      \"owner\": {\n        \"type\": \"string\"\n      }\n    },\n    \"SiderOwner\": {\n      \"owner\": {\n        \"type\": \"string\"\n      },\n      \"collapsed\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"SiderOptions\": {\n      \"collapsed\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"collapsible\": {\n        \"type\": \"boolean\"\n      },\n      \"zero\": {\n        \"type\": \"boolean\"\n      },\n      \"trigger\": {\n        \"type\": \"string\",\n        \"enum\": [\"hidden\", \"default\", \"custom\"]\n      },\n      \"reverse\": {\n        \"type\": \"boolean\"\n      },\n      \"breakpoint\": {\n        \"type\": \"string\"\n      },\n      \"onCollapse\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onBreakpoint\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"prepared\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"LayoutConfig\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"layout\", \"header\", \"footer\", \"content\", \"sider\"]\n      },\n      \"baseClass\": {\n        \"type\": \"string\"\n      },\n      \"layout\": {\n        \"type\": \"LayoutOwner\",\n        \"optional\": true\n      },\n      \"sider\": {\n        \"type\": \"SiderOwner\",\n        \"optional\": true\n      },\n      \"hasSider\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"declaredSider\": {\n        \"type\": \"boolean\"\n      },\n      \"states\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"options\": {\n        \"type\": \"SiderOptions\",\n        \"optional\": true\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"ThemeTokenConsumer\": {\n      \"component\": {\n        \"type\": \"string\"\n      },\n      \"theme\": {\n        \"type\": \"string\"\n      }\n    },\n    \"TagDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"variant\": {\n        \"type\": \"string\"\n      },\n      \"closable\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"closeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"closeRenderer\": {\n        \"type\": \"ContentRef\",\n        \"optional\": true\n      },\n      \"closeAttrs\": {\n        \"type\": \"map:string\"\n      }\n    },\n    \"TagConfig\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"tag\", \"checkable\", \"group-item\"]\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"checked\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"href\": {\n        \"type\": \"boolean\"\n      },\n      \"wave\": {\n        \"type\": \"boolean\"\n      },\n      \"cancelClose\": {\n        \"type\": \"boolean\"\n      },\n      \"cancelCloseWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClose\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"closeEvents\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"group\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      }\n    },\n    \"TagGroupConfig\": {\n      \"multiple\": {\n        \"type\": \"boolean\"\n      },\n      \"value\": {\n        \"type\": \"json\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"item\": {\n        \"type\": \"Codec\"\n      },\n      \"options\": {\n        \"type\": \"[]json\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      }\n    },\n    \"AlertCloseDefaults\": {\n      \"icon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"attrs\": {\n        \"type\": \"map:string\"\n      }\n    },\n    \"AlertDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"variant\": {\n        \"type\": \"string\"\n      },\n      \"closable\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"close\": {\n        \"type\": \"AlertCloseDefaults\",\n        \"optional\": true\n      },\n      \"closeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"successIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"infoIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"warningIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"errorIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"AlertConfig\": {\n      \"closable\": {\n        \"type\": \"boolean\"\n      },\n      \"closeDisabled\": {\n        \"type\": \"boolean\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"closeEvents\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"onClose\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"afterClose\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      }\n    },\n    \"ResultConfig\": {\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      }\n    },\n    \"RadioConfig\": {\n      \"checked\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"wrapperChecked\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"value\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"group\": {\n        \"type\": \"RadioContext\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"click\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"button\": {\n        \"type\": \"boolean\"\n      },\n      \"antPrefix\": {\n        \"type\": \"string\"\n      },\n      \"eventValue\": {\n        \"type\": \"json\"\n      },\n      \"stored\": {\n        \"type\": \"json\",\n        \"optional\": true\n      }\n    },\n    \"RadioGroupConfig\": {\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"antPrefix\": {\n        \"type\": \"string\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"context\": {\n        \"type\": \"RadioContext\"\n      }\n    },\n    \"RadioContext\": {\n      \"itemSemantics\": {\n        \"type\": \"SemanticState\",\n        \"optional\": true\n      },\n      \"owner\": {\n        \"type\": \"string\"\n      },\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"name\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"block\": {\n        \"type\": \"boolean\"\n      },\n      \"inForm\": {\n        \"type\": \"boolean\"\n      },\n      \"optionType\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"default\", \"button\"]\n      },\n      \"item\": {\n        \"type\": \"Codec\"\n      },\n      \"value\": {\n        \"type\": \"ComputedValue\"\n      }\n    },\n    \"SpinDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"indicatorNode\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"emptyIndicator\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"indicator\": {\n        \"type\": \"ContentRef\",\n        \"optional\": true\n      }\n    },\n    \"SpinConfig\": {\n      \"spinning\": {\n        \"type\": \"boolean\"\n      },\n      \"delay\": {\n        \"type\": \"number\"\n      },\n      \"percent\": {\n        \"type\": \"number\"\n      },\n      \"hasPercent\": {\n        \"type\": \"boolean\"\n      },\n      \"auto\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"percentBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"hasChildren\": {\n        \"type\": \"boolean\"\n      },\n      \"fullscreen\": {\n        \"type\": \"boolean\"\n      },\n      \"customIndicator\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"emptyIndicator\": {\n        \"type\": \"boolean\"\n      },\n      \"ariaBusyOverride\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"BadgeValue\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"undefined\", \"null\", \"bool\", \"number\", \"text\", \"content\"]\n      },\n      \"text\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"number\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"boolean\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"BadgeConfig\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"badge\", \"ribbon\"]\n      },\n      \"count\": {\n        \"type\": \"BadgeValue\"\n      },\n      \"text\": {\n        \"type\": \"BadgeValue\"\n      },\n      \"title\": {\n        \"type\": \"BadgeValue\"\n      },\n      \"size\": {\n        \"type\": \"string\"\n      },\n      \"overflowCount\": {\n        \"type\": \"number\"\n      },\n      \"dot\": {\n        \"type\": \"boolean\"\n      },\n      \"showZero\": {\n        \"type\": \"boolean\"\n      },\n      \"hasChildren\": {\n        \"type\": \"boolean\"\n      },\n      \"customRoot\": {\n        \"type\": \"boolean\"\n      },\n      \"status\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"color\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"placement\": {\n        \"type\": \"string\"\n      },\n      \"scrollPrefix\": {\n        \"type\": \"string\"\n      },\n      \"antPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"textBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"dotBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"zeroBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"customStyle\": {\n        \"type\": \"map:string\"\n      }\n    },\n    \"TooltipDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"arrow\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"pointAtCenter\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"trigger\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      },\n      \"enterDelay\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"leaveDelay\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"unique\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"TooltipAlign\": {\n      \"points\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      },\n      \"offset\": {\n        \"type\": \"[]json\",\n        \"optional\": true\n      },\n      \"targetOffset\": {\n        \"type\": \"[]json\",\n        \"optional\": true\n      },\n      \"adjustX\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"adjustY\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"shiftX\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"shiftY\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"dynamicInset\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"autoArrow\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"htmlRegion\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"resetOverflow\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"TooltipProviderContext\": {\n      \"theme\": {\n        \"type\": \"string\"\n      },\n      \"grid\": {\n        \"type\": \"GridRowContext\",\n        \"optional\": true\n      },\n      \"layout\": {\n        \"type\": \"LayoutOwner\",\n        \"optional\": true\n      },\n      \"sider\": {\n        \"type\": \"SiderOwner\",\n        \"optional\": true\n      },\n      \"radio\": {\n        \"type\": \"RadioContext\",\n        \"optional\": true\n      },\n      \"avatar\": {\n        \"type\": \"AvatarContext\",\n        \"optional\": true\n      },\n      \"formVariant\": {\n        \"type\": \"FormVariantContext\",\n        \"optional\": true\n      },\n      \"floatGroup\": {\n        \"type\": \"FloatGroupContext\",\n        \"optional\": true\n      },\n      \"anchor\": {\n        \"type\": \"AnchorContext\",\n        \"optional\": true\n      },\n      \"app\": {\n        \"type\": \"AppContext\",\n        \"optional\": true\n      }\n    },\n    \"TooltipUniqueProviderConfig\": {\n      \"group\": {\n        \"type\": \"string\"\n      }\n    },\n    \"AsyncContent\": {\n      \"slot\": { \"type\": \"string\" },\n      \"binding\": { \"type\": \"Binding\" }\n    },\n    \"TooltipConfig\": {\n      \"arrowWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"pointAtCenterWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"contentSource\": { \"type\": \"AsyncContent\", \"optional\": true },\n      \"triggerId\": {\n        \"type\": \"string\"\n      },\n      \"popupId\": {\n        \"type\": \"string\"\n      },\n      \"open\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"hasTitle\": {\n        \"type\": \"boolean\"\n      },\n      \"title\": {\n        \"type\": \"ContentNode\"\n      },\n      \"titleBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"placement\": {\n        \"type\": \"string\"\n      },\n      \"triggers\": {\n        \"type\": \"[]string\"\n      },\n      \"showArrow\": {\n        \"type\": \"boolean\"\n      },\n      \"pointAtCenter\": {\n        \"type\": \"boolean\"\n      },\n      \"enterDelay\": {\n        \"type\": \"number\"\n      },\n      \"leaveDelay\": {\n        \"type\": \"number\"\n      },\n      \"destroy\": {\n        \"type\": \"boolean\"\n      },\n      \"fresh\": {\n        \"type\": \"boolean\"\n      },\n      \"forceRender\": {\n        \"type\": \"boolean\"\n      },\n      \"openClass\": {\n        \"type\": \"string\"\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"antPrefix\": {\n        \"type\": \"string\"\n      },\n      \"container\": {\n        \"type\": \"string\"\n      },\n      \"unique\": {\n        \"type\": \"string\"\n      },\n      \"color\": {\n        \"type\": \"string\"\n      },\n      \"adjust\": {\n        \"type\": \"boolean\"\n      },\n      \"align\": {\n        \"type\": \"TooltipAlign\"\n      },\n      \"placements\": {\n        \"type\": \"map:TooltipAlign\"\n      },\n      \"zIndex\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"motionName\": {\n        \"type\": \"string\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"afterChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"contentId\": {\n        \"type\": \"string\"\n      },\n      \"overflow\": {\n        \"type\": \"TooltipAlign\",\n        \"optional\": true\n      },\n      \"keepOpenClasses\": {\n        \"type\": \"[]string\"\n      },\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"tooltip\", \"popover\"],\n        \"optional\": true\n      },\n      \"overlay\": {\n        \"type\": \"PopoverOverlay\",\n        \"optional\": true\n      },\n      \"popconfirm\": {\n        \"type\": \"PopconfirmConfig\",\n        \"optional\": true\n      }\n    },\n    \"ProgressStop\": {\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"color\": {\n        \"type\": \"string\"\n      },\n      \"position\": {\n        \"type\": \"number\"\n      },\n      \"valid\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"ProgressParameters\": {\n      \"type\": {\n        \"type\": \"string\",\n        \"enum\": [\"line\", \"circle\", \"dashboard\"]\n      },\n      \"status\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"normal\", \"active\", \"exception\", \"success\"]\n      },\n      \"linecap\": {\n        \"type\": \"string\",\n        \"enum\": [\"round\", \"butt\", \"square\"]\n      },\n      \"sizeKind\": {\n        \"type\": \"string\",\n        \"enum\": [\"undefined\", \"preset\", \"number\", \"pair\", \"object\"]\n      },\n      \"sizePreset\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"small\", \"medium\", \"default\"]\n      },\n      \"sizeWidthText\": {\n        \"type\": \"string\"\n      },\n      \"stepsKind\": {\n        \"type\": \"string\",\n        \"enum\": [\"undefined\", \"number\", \"object\"]\n      },\n      \"rounding\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"round\", \"floor\", \"ceil\", \"custom\"]\n      },\n      \"railColor\": {\n        \"type\": \"string\"\n      },\n      \"colorKind\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"solid\", \"list\", \"gradient\"]\n      },\n      \"color\": {\n        \"type\": \"string\"\n      },\n      \"successColor\": {\n        \"type\": \"string\"\n      },\n      \"gradientFrom\": {\n        \"type\": \"string\"\n      },\n      \"gradientTo\": {\n        \"type\": \"string\"\n      },\n      \"gradientDirection\": {\n        \"type\": \"string\"\n      },\n      \"gapPlacement\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"top\", \"bottom\", \"left\", \"right\", \"start\", \"end\"]\n      },\n      \"infoAlign\": {\n        \"type\": \"string\",\n        \"enum\": [\"start\", \"center\", \"end\"]\n      },\n      \"infoPosition\": {\n        \"type\": \"string\",\n        \"enum\": [\"inner\", \"outer\"]\n      },\n      \"percent\": {\n        \"type\": \"number\"\n      },\n      \"successPercent\": {\n        \"type\": \"number\"\n      },\n      \"sizeWidth\": {\n        \"type\": \"number\"\n      },\n      \"sizeHeight\": {\n        \"type\": \"number\"\n      },\n      \"legacyWidth\": {\n        \"type\": \"number\"\n      },\n      \"stepsCount\": {\n        \"type\": \"number\"\n      },\n      \"stepsGap\": {\n        \"type\": \"number\"\n      },\n      \"strokeWidth\": {\n        \"type\": \"number\"\n      },\n      \"gapDegree\": {\n        \"type\": \"number\"\n      },\n      \"customRounded\": {\n        \"type\": \"number\"\n      },\n      \"hasSuccess\": {\n        \"type\": \"boolean\"\n      },\n      \"showInfo\": {\n        \"type\": \"boolean\"\n      },\n      \"hasSizeWidth\": {\n        \"type\": \"boolean\"\n      },\n      \"hasSizeHeight\": {\n        \"type\": \"boolean\"\n      },\n      \"hasStrokeWidth\": {\n        \"type\": \"boolean\"\n      },\n      \"hasGradientDirection\": {\n        \"type\": \"boolean\"\n      },\n      \"hasGap\": {\n        \"type\": \"boolean\"\n      },\n      \"customFormat\": {\n        \"type\": \"boolean\"\n      },\n      \"bright\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"colors\": {\n        \"type\": \"[]string\"\n      },\n      \"stops\": {\n        \"type\": \"[]ProgressStop\"\n      },\n      \"sizeWidthIsString\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"ProgressConfig\": {\n      \"stepCountBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"stepGapBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"gapDegreeBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"gapPlacementBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"parameters\": {\n        \"type\": \"ProgressParameters\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"successBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"formatHTML\": {\n        \"type\": \"string\"\n      },\n      \"formatTitle\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"icons\": {\n        \"type\": \"map:string\"\n      },\n      \"formatTemplate\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"gradientId\": {\n        \"type\": \"string\"\n      },\n      \"ariaNowOverride\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"ProgressIndicatorConfig\": {\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      }\n    },\n    \"PopoverDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"arrow\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"pointAtCenter\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"trigger\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      },\n      \"enterDelay\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"leaveDelay\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"PopoverOverlay\": {\n      \"titleRenderable\": {\n        \"type\": \"boolean\"\n      },\n      \"contentRenderable\": {\n        \"type\": \"boolean\"\n      },\n      \"titleBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"contentBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      }\n    },\n    \"PopoverPanelConfig\": {\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"antPrefix\": {\n        \"type\": \"string\"\n      }\n    },\n    \"AvatarSize\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"preset\", \"number\", \"responsive\"]\n      },\n      \"preset\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"number\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"values\": {\n        \"type\": \"map:number\",\n        \"optional\": true\n      }\n    },\n    \"AvatarContext\": {\n      \"owner\": {\n        \"type\": \"string\"\n      },\n      \"size\": {\n        \"type\": \"AvatarSize\",\n        \"optional\": true\n      },\n      \"shape\": {\n        \"type\": \"string\"\n      }\n    },\n    \"AvatarConfig\": {\n      \"gapBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"avatar\", \"group\"]\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"baseClass\": {\n        \"type\": \"string\"\n      },\n      \"size\": {\n        \"type\": \"AvatarSize\",\n        \"optional\": true\n      },\n      \"shape\": {\n        \"type\": \"string\"\n      },\n      \"gap\": {\n        \"type\": \"number\"\n      },\n      \"srcKind\": {\n        \"type\": \"string\",\n        \"enum\": [\"absent\", \"url\", \"element\", \"other\"]\n      },\n      \"src\": {\n        \"type\": \"string\"\n      },\n      \"srcSet\": {\n        \"type\": \"string\"\n      },\n      \"srcTruthy\": {\n        \"type\": \"boolean\"\n      },\n      \"hasIcon\": {\n        \"type\": \"boolean\"\n      },\n      \"hasChildren\": {\n        \"type\": \"boolean\"\n      },\n      \"preserveImage\": {\n        \"type\": \"boolean\"\n      },\n      \"preserveImageWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"srcBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"srcSetBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"textBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onError\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"styles\": {\n        \"type\": \"[]SemanticStyle\"\n      },\n      \"context\": {\n        \"type\": \"AvatarContext\",\n        \"optional\": true\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"srcIdentity\": {\n        \"type\": \"string\"\n      },\n      \"srcSetPresent\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"CardDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\"]\n      }\n    },\n    \"CardConfig\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"card\", \"grid\", \"meta\"]\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"actionCount\": {\n        \"type\": \"integer\"\n      },\n      \"variantSource\": {\n        \"type\": \"VariantSource\",\n        \"optional\": true\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"outlined\", \"borderless\", \"filled\", \"underlined\"],\n        \"optional\": true\n      }\n    },\n    \"TabsDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"addIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"removeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"moreIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"more\": {\n        \"type\": \"TabsMoreDefaults\",\n        \"optional\": true\n      },\n      \"indicator\": {\n        \"type\": \"TabsIndicatorDefaults\",\n        \"optional\": true\n      }\n    },\n    \"TabsIndicator\": {\n      \"align\": {\n        \"type\": \"string\",\n        \"enum\": [\"start\", \"center\", \"end\"]\n      },\n      \"size\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"scale\": {\n        \"type\": \"TabsIndicatorScale\",\n        \"optional\": true\n      }\n    },\n    \"TabsIndicatorScale\": {\n      \"factor\": {\n        \"type\": \"number\"\n      },\n      \"offset\": {\n        \"type\": \"number\"\n      },\n      \"min\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"max\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"TabsItem\": {\n      \"contentSource\": { \"type\": \"AsyncContent\", \"optional\": true },\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"forceRender\": {\n        \"type\": \"boolean\"\n      },\n      \"destroy\": {\n        \"type\": \"boolean\"\n      },\n      \"removable\": {\n        \"type\": \"boolean\"\n      },\n      \"hasBody\": {\n        \"type\": \"boolean\"\n      },\n      \"className\": {\n        \"type\": \"string\"\n      },\n      \"style\": {\n        \"type\": \"map:string\"\n      },\n      \"hasIcon\": {\n        \"type\": \"boolean\"\n      },\n      \"textLabel\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"TabsMore\": {\n      \"onOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"className\": {\n        \"type\": \"string\"\n      },\n      \"openClass\": {\n        \"type\": \"string\"\n      },\n      \"container\": {\n        \"type\": \"string\"\n      },\n      \"placement\": {\n        \"type\": \"string\",\n        \"enum\": [\"topLeft\", \"top\", \"topRight\", \"bottomLeft\", \"bottom\", \"bottomRight\"]\n      },\n      \"trigger\": {\n        \"type\": \"[]string\"\n      },\n      \"showAction\": {\n        \"type\": \"[]string\"\n      },\n      \"hideAction\": {\n        \"type\": \"[]string\"\n      },\n      \"visible\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"enterDelay\": {\n        \"type\": \"number\"\n      },\n      \"leaveDelay\": {\n        \"type\": \"number\"\n      },\n      \"destroy\": {\n        \"type\": \"boolean\"\n      },\n      \"autoFocus\": {\n        \"type\": \"boolean\"\n      },\n      \"arrow\": {\n        \"type\": \"boolean\"\n      },\n      \"matchWidth\": {\n        \"type\": \"boolean\"\n      },\n      \"style\": {\n        \"type\": \"map:string\"\n      },\n      \"motion\": {\n        \"type\": \"string\"\n      },\n      \"customOverlay\": {\n        \"type\": \"boolean\"\n      },\n      \"stylePresent\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"TabsConfig\": {\n      \"cardTabChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"line\", \"card\", \"editable-card\"]\n      },\n      \"placement\": {\n        \"type\": \"string\",\n        \"enum\": [\"top\", \"bottom\", \"left\", \"right\"]\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"items\": {\n        \"type\": \"[]TabsItem\"\n      },\n      \"activeKey\": {\n        \"type\": \"string\"\n      },\n      \"activePresent\": {\n        \"type\": \"boolean\"\n      },\n      \"initialKey\": {\n        \"type\": \"string\"\n      },\n      \"initialPresent\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onEdit\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onTabClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onTabScroll\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"inkAnimated\": {\n        \"type\": \"boolean\"\n      },\n      \"paneAnimated\": {\n        \"type\": \"boolean\"\n      },\n      \"showAdd\": {\n        \"type\": \"boolean\"\n      },\n      \"gutter\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"indicator\": {\n        \"type\": \"TabsIndicator\"\n      },\n      \"more\": {\n        \"type\": \"TabsMore\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      }\n    },\n    \"TabsMoreDefaults\": {\n      \"icon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"TabsIndicatorDefaults\": {\n      \"align\": {\n        \"type\": \"string\",\n        \"enum\": [\"start\", \"center\", \"end\"]\n      },\n      \"size\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"InputDefaults\": {\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"autoComplete\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"allowClear\": {\n        \"type\": \"InputClearSpec\",\n        \"optional\": true\n      }\n    },\n    \"InputNumberDefaults\": {\n      \"allowClear\": {\n        \"type\": \"InputClearSpec\",\n        \"optional\": true\n      },\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      }\n    },\n    \"FormVariantContext\": {\n      \"owner\": {\n        \"type\": \"string\"\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      }\n    },\n    \"VariantChange\": {\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      }\n    },\n    \"VariantSource\": {\n      \"explicit\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"borderless\": {\n        \"type\": \"boolean\"\n      },\n      \"formOwner\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"InputClearSpec\": {\n      \"tabIndex\": {\n        \"type\": \"integer\",\n        \"optional\": true\n      },\n      \"label\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"enabled\": {\n        \"type\": \"boolean\"\n      },\n      \"object\": {\n        \"type\": \"boolean\"\n      },\n      \"icon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"disabled\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"InputFocusOptions\": {\n      \"cursor\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"start\", \"end\", \"all\"]\n      },\n      \"preventScroll\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"InputSelection\": {\n      \"start\": {\n        \"type\": \"integer\"\n      },\n      \"end\": {\n        \"type\": \"integer\"\n      },\n      \"direction\": {\n        \"type\": \"string\",\n        \"enum\": [\"forward\", \"backward\", \"none\"],\n        \"optional\": true\n      }\n    },\n    \"InputControl\": {\n      \"action\": {\n        \"type\": \"string\",\n        \"enum\": [\"focus\", \"blur\", \"select\", \"selection\"]\n      },\n      \"focus\": {\n        \"type\": \"InputFocusOptions\",\n        \"optional\": true\n      },\n      \"selection\": {\n        \"type\": \"InputSelection\",\n        \"optional\": true\n      }\n    },\n    \"InputCountNode\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"expression\", \"element\", \"fragment\"]\n      },\n      \"expression\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"tag\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"attributes\": {\n        \"type\": \"map:Expression\",\n        \"optional\": true\n      },\n      \"children\": {\n        \"type\": \"[]InputCountNode\",\n        \"optional\": true\n      }\n    },\n    \"InputCount\": {\n      \"max\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"strategy\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"formatter\": {\n        \"type\": \"InputCountNode\",\n        \"optional\": true\n      },\n      \"exceedFormatter\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      }\n    },\n    \"InputSearch\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"standard\", \"native\", \"antd\"]\n      },\n      \"rootID\": {\n        \"type\": \"string\"\n      },\n      \"buttonID\": {\n        \"type\": \"string\"\n      },\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"loading\": {\n        \"type\": \"boolean\"\n      },\n      \"withButton\": {\n        \"type\": \"boolean\"\n      },\n      \"onSearch\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      }\n    },\n    \"ElementConfig\": {\n      \"tag\": {\n        \"type\": \"string\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      }\n    },\n    \"InputSearchDefaults\": {\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"searchIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"InputPasswordDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"icons\": {\n        \"type\": \"InputPasswordIcons\",\n        \"optional\": true\n      }\n    },\n    \"InputPasswordIcons\": {\n      \"hidden\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"visible\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"InputPassword\": {\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"enabled\": {\n        \"type\": \"boolean\"\n      },\n      \"visible\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"action\": {\n        \"type\": \"string\",\n        \"enum\": [\"click\", \"hover\"]\n      },\n      \"tabIndex\": {\n        \"type\": \"integer\"\n      },\n      \"showLabel\": {\n        \"type\": \"string\"\n      },\n      \"hideLabel\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onVisibleChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"InputTextArea\": {\n      \"autoSize\": {\n        \"type\": \"boolean\"\n      },\n      \"legacyShowCount\": {\n        \"type\": \"boolean\"\n      },\n      \"countClass\": {\n        \"type\": \"boolean\"\n      },\n      \"minRows\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"maxRows\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"onResize\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"OTPDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      }\n    },\n    \"InputOTPCell\": {\n      \"owner\": {\n        \"type\": \"string\"\n      },\n      \"index\": {\n        \"type\": \"integer\"\n      }\n    },\n    \"InputOTP\": {\n      \"length\": {\n        \"type\": \"number\"\n      },\n      \"value\": {\n        \"type\": \"string\"\n      },\n      \"defaultValue\": {\n        \"type\": \"string\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"mask\": {\n        \"type\": \"boolean\"\n      },\n      \"maskText\": {\n        \"type\": \"string\"\n      },\n      \"innerPrefix\": {\n        \"type\": \"string\"\n      },\n      \"variant\": {\n        \"type\": \"string\"\n      },\n      \"variantSource\": {\n        \"type\": \"VariantSource\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"cellIDs\": {\n        \"type\": \"[]string\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"formatter\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"onInput\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"status\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"error\", \"warning\"]\n      },\n      \"valueNull\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"InputOTPControl\": {\n      \"action\": {\n        \"type\": \"string\",\n        \"enum\": [\"focus\", \"blur\"]\n      }\n    },\n    \"ButtonDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"color\": {\n        \"type\": \"string\",\n        \"enum\": [\n          \"\",\n          \"default\",\n          \"primary\",\n          \"danger\",\n          \"blue\",\n          \"purple\",\n          \"cyan\",\n          \"green\",\n          \"magenta\",\n          \"pink\",\n          \"red\",\n          \"orange\",\n          \"yellow\",\n          \"volcano\",\n          \"geekblue\",\n          \"gold\",\n          \"lime\"\n        ]\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"solid\", \"outlined\", \"dashed\", \"filled\", \"text\", \"link\"]\n      },\n      \"shape\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"default\", \"square\", \"circle\", \"round\"]\n      },\n      \"autoInsertSpace\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"loadingIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"ButtonSearchAppearance\": {\n      \"searchVariant\": {\n        \"type\": \"string\"\n      },\n      \"color\": {\n        \"type\": \"string\"\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"solid\", \"outlined\", \"dashed\", \"filled\", \"text\", \"link\"]\n      }\n    },\n    \"ContainerTarget\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"window\", \"element\", \"null\", \"frame-document\"]\n      },\n      \"id\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"AffixConfig\": {\n      \"offsetTopBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"offsetBottomBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"target\": {\n        \"type\": \"ContainerTarget\",\n        \"optional\": true\n      },\n      \"offsetTop\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"offsetBottom\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      }\n    },\n    \"SelectOptionsSource\": {\n      \"model\": { \"type\": \"string\" },\n      \"binding\": { \"type\": \"Binding\" }\n    },\n    \"SelectBoxConfig\": {\n      \"sizeBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"placementBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"hideSelected\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"optionsExpr\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"suffixConditions\": {\n        \"type\": \"[]Expression\",\n        \"optional\": true\n      },\n      \"providerSuffixConditions\": {\n        \"type\": \"[]Expression\",\n        \"optional\": true\n      },\n      \"forceArrow\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"autoComplete\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"clearTabIndex\": {\n        \"type\": \"integer\",\n        \"optional\": true\n      },\n      \"popupTemplate\": { \"type\": \"string\", \"enum\": [\"wrap\", \"replace\"], \"optional\": true },\n      \"popupOverflow\": { \"type\": \"string\", \"enum\": [\"viewport\", \"scroll\"], \"optional\": true },\n      \"optionsSource\": { \"type\": \"SelectOptionsSource\", \"optional\": true },\n      \"value\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"options\": {\n        \"type\": \"json\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"allowClear\": {\n        \"type\": \"boolean\"\n      },\n      \"searchEnabled\": {\n        \"type\": \"boolean\"\n      },\n      \"searchValue\": {\n        \"type\": \"string\"\n      },\n      \"searchControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"filterOption\": {\n        \"type\": \"boolean\"\n      },\n      \"optionFilterProp\": {\n        \"type\": \"[]string\"\n      },\n      \"optionLabelProp\": {\n        \"type\": \"string\"\n      },\n      \"labelInValue\": {\n        \"type\": \"boolean\"\n      },\n      \"open\": {\n        \"type\": \"boolean\"\n      },\n      \"openControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"defaultActiveFirstOption\": {\n        \"type\": \"boolean\"\n      },\n      \"virtual\": {\n        \"type\": \"boolean\"\n      },\n      \"listHeight\": {\n        \"type\": \"number\"\n      },\n      \"listItemHeight\": {\n        \"type\": \"number\"\n      },\n      \"popupMatchSelectWidth\": {\n        \"type\": \"json\"\n      },\n      \"autoClearSearchValue\": {\n        \"type\": \"boolean\"\n      },\n      \"animation\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"transitionName\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"openOnFocus\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"showScrollBar\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"popupAlign\": {\n        \"type\": \"TooltipAlign\",\n        \"optional\": true\n      },\n      \"builtinPlacements\": {\n        \"type\": \"map:TooltipAlign\",\n        \"optional\": true\n      },\n      \"tokenSeparators\": {\n        \"type\": \"[]string\"\n      },\n      \"tokenSeparatorExpr\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"autoFocus\": {\n        \"type\": \"boolean\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"mode\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"multiple\", \"tags\", \"combobox\"]\n      },\n      \"placement\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSearch\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"maxCount\": {\n        \"type\": \"integer\",\n        \"optional\": true\n      },\n      \"popupContainer\": {\n        \"type\": \"string\"\n      },\n      \"preparedContent\": {\n        \"type\": \"boolean\"\n      },\n      \"onSelect\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onDeselect\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClear\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"loading\": {\n        \"type\": \"boolean\"\n      },\n      \"showArrow\": {\n        \"type\": \"boolean\"\n      },\n      \"clearLabel\": {\n        \"type\": \"string\"\n      },\n      \"popupClassName\": {\n        \"type\": \"string\"\n      },\n      \"popupStyle\": {\n        \"type\": \"map:string\"\n      },\n      \"presentation\": {\n        \"type\": \"map:SelectSlot\"\n      },\n      \"ownsPresentationContent\": {\n        \"type\": \"boolean\"\n      },\n      \"maxTagCount\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"maxTagTextLength\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"variantSource\": {\n        \"type\": \"VariantSource\"\n      },\n      \"status\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"error\", \"warning\", \"success\", \"validating\"]\n      },\n      \"hasFeedback\": {\n        \"type\": \"boolean\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"compactClass\": {\n        \"type\": \"string\"\n      },\n      \"filterExpr\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"filterSort\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"fieldNames\": {\n        \"type\": \"SelectFieldNames\"\n      },\n      \"optionMetadata\": {\n        \"type\": \"[]SelectOptionMetadata\"\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"onFocus\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onBlur\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onInputKeyDown\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onPopupScroll\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onActive\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"renderer\": {\n        \"type\": \"SelectRendererConfig\",\n        \"optional\": true\n      },\n      \"changeCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"backfill\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"customInput\": {\n        \"type\": \"SelectCustomInput\",\n        \"optional\": true\n      },\n      \"baseSelect\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"baseSelectTag\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"baseSelectComponent\": {\n        \"type\": \"string\",\n        \"enum\": [\"cascader\", \"treeSelect\"],\n        \"optional\": true\n      },\n      \"baseSelectParts\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      }\n    },\n    \"SelectSlot\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"undefined\", \"null\", \"bool\", \"text\", \"number\", \"element\"]\n      },\n      \"text\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"number\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"boolean\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"content\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"AutoCompleteDefaults\": {\n      \"allowClear\": {\n        \"type\": \"SelectClearSpec\",\n        \"optional\": true\n      }\n    },\n    \"SelectSuffixRule\": {\n      \"when\": {\n        \"type\": \"Expression\"\n      },\n      \"content\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"SelectDefaults\": {\n      \"suffixRender\": {\n        \"type\": \"[]SelectSuffixRule\",\n        \"optional\": true\n      },\n      \"autoComplete\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"showSearch\": {\n        \"type\": \"SelectSearchSpec\",\n        \"optional\": true\n      },\n      \"allowClear\": {\n        \"type\": \"SelectClearSpec\",\n        \"optional\": true\n      },\n      \"clearIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"loadingIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"menuItemSelectedIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"removeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"suffixIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"searchIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"SelectClearSpec\": {\n      \"tabIndex\": {\n        \"type\": \"integer\",\n        \"optional\": true\n      },\n      \"disabled\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"enabled\": {\n        \"type\": \"boolean\"\n      },\n      \"object\": {\n        \"type\": \"boolean\"\n      },\n      \"icon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"label\": {\n        \"type\": \"json\",\n        \"optional\": true\n      }\n    },\n    \"SelectFocusOptions\": {\n      \"preventScroll\": {\n        \"type\": \"boolean\"\n      },\n      \"focusVisible\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"SelectControl\": {\n      \"action\": {\n        \"type\": \"string\",\n        \"enum\": [\"focus\", \"blur\", \"scroll\", \"remove\", \"refresh\"]\n      },\n      \"focus\": {\n        \"type\": \"SelectFocusOptions\",\n        \"optional\": true\n      },\n      \"scroll\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"value\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      }\n    },\n    \"SelectSearchSpec\": {\n      \"object\": {\n        \"type\": \"boolean\"\n      },\n      \"enabled\": {\n        \"type\": \"boolean\"\n      },\n      \"searchValue\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"filterOption\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"filterExpr\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"filterSort\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"optionFilterProp\": {\n        \"type\": \"SelectSearchProperties\",\n        \"optional\": true\n      },\n      \"autoClearSearchValue\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"onSearch\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"searchIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"SelectSearchProperties\": {\n      \"names\": {\n        \"type\": \"[]string\"\n      }\n    },\n    \"SelectFieldNames\": {\n      \"value\": {\n        \"type\": \"string\"\n      },\n      \"label\": {\n        \"type\": \"string\"\n      },\n      \"options\": {\n        \"type\": \"string\"\n      },\n      \"groupLabel\": {\n        \"type\": \"string\"\n      }\n    },\n    \"SelectOptionMetadata\": {\n      \"path\": {\n        \"type\": \"[]integer\"\n      },\n      \"labels\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"styleKey\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"SelectRendererConfig\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      },\n      \"banks\": {\n        \"type\": \"map:string\"\n      },\n      \"option\": {\n        \"type\": \"boolean\"\n      },\n      \"label\": {\n        \"type\": \"boolean\"\n      },\n      \"tag\": {\n        \"type\": \"boolean\"\n      },\n      \"popup\": {\n        \"type\": \"boolean\"\n      },\n      \"rest\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"DescriptionsCell\": {\n      \"index\": {\n        \"type\": \"number\"\n      },\n      \"span\": {\n        \"type\": \"number\"\n      }\n    },\n    \"DescriptionsRow\": {\n      \"items\": {\n        \"type\": \"[]DescriptionsCell\"\n      }\n    },\n    \"DescriptionsProfile\": {\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"column\": {\n        \"type\": \"number\"\n      },\n      \"rows\": {\n        \"type\": \"[]DescriptionsRow\"\n      },\n      \"exceed\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"DescriptionsConfig\": {\n      \"profiles\": {\n        \"type\": \"[]DescriptionsProfile\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"queries\": {\n        \"type\": \"map:string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"SegmentedOption\": {\n      \"value\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"SegmentedConfig\": {\n      \"value\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"defaultValue\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"changeCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"options\": {\n        \"type\": \"[]SegmentedOption\"\n      },\n      \"name\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"vertical\": {\n        \"type\": \"boolean\"\n      },\n      \"motionName\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"StepPlanSource\": {\n      \"status\": {\n        \"type\": \"string\"\n      }\n    },\n    \"StepPlanInput\": {\n      \"items\": {\n        \"type\": \"[]StepPlanSource\"\n      },\n      \"current\": {\n        \"type\": \"number\"\n      },\n      \"initial\": {\n        \"type\": \"number\"\n      },\n      \"type\": {\n        \"type\": \"string\"\n      },\n      \"orientation\": {\n        \"type\": \"string\"\n      },\n      \"direction\": {\n        \"type\": \"string\"\n      },\n      \"titlePlacement\": {\n        \"type\": \"string\"\n      },\n      \"labelPlacement\": {\n        \"type\": \"string\"\n      },\n      \"status\": {\n        \"type\": \"string\"\n      },\n      \"progressDot\": {\n        \"type\": \"boolean\"\n      },\n      \"responsive\": {\n        \"type\": \"boolean\"\n      },\n      \"xs\": {\n        \"type\": \"boolean\"\n      },\n      \"percent\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"maxCount\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"StepsPlanItem\": {\n      \"sourceIndex\": {\n        \"type\": \"number\"\n      },\n      \"previousIndex\": {\n        \"type\": \"number\"\n      },\n      \"nextIndex\": {\n        \"type\": \"number\"\n      },\n      \"index\": {\n        \"type\": \"number\"\n      },\n      \"active\": {\n        \"type\": \"boolean\"\n      },\n      \"status\": {\n        \"type\": \"string\"\n      },\n      \"nextStatus\": {\n        \"type\": \"string\"\n      }\n    },\n    \"StepsPlan\": {\n      \"type\": {\n        \"type\": \"string\"\n      },\n      \"orientation\": {\n        \"type\": \"string\"\n      },\n      \"titlePlacement\": {\n        \"type\": \"string\"\n      },\n      \"canApplyMaxCount\": {\n        \"type\": \"boolean\"\n      },\n      \"mappedDisplayCurrent\": {\n        \"type\": \"number\"\n      },\n      \"display\": {\n        \"type\": \"[]StepsPlanItem\"\n      },\n      \"percent\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"StepsItem\": {\n      \"key\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"iconRenderable\": {\n        \"type\": \"boolean\"\n      },\n      \"contentTruthy\": {\n        \"type\": \"boolean\"\n      },\n      \"customIcon\": {\n        \"type\": \"boolean\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"StepsConfig\": {\n      \"itemCountBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"input\": {\n        \"type\": \"StepPlanInput\"\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"variant\": {\n        \"type\": \"string\"\n      },\n      \"size\": {\n        \"type\": \"string\"\n      },\n      \"offset\": {\n        \"type\": \"number\"\n      },\n      \"ellipsis\": {\n        \"type\": \"boolean\"\n      },\n      \"items\": {\n        \"type\": \"[]StepsItem\"\n      },\n      \"rootTag\": {\n        \"type\": \"string\"\n      },\n      \"itemTag\": {\n        \"type\": \"string\"\n      },\n      \"component\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"railFollowPrevStatus\": {\n        \"type\": \"boolean\"\n      },\n      \"queries\": {\n        \"type\": \"map:string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"componentPrefix\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"StatisticConfig\": {\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"timer\": {\n        \"type\": \"StatisticTimerConfig\",\n        \"optional\": true\n      }\n    },\n    \"StatisticTimerConfig\": {\n      \"value\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"type\": {\n        \"type\": \"string\",\n        \"enum\": [\"countdown\", \"countup\"]\n      },\n      \"format\": {\n        \"type\": \"string\"\n      },\n      \"changeCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onFinish\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"WatermarkColorStop\": {\n      \"offset\": {\n        \"type\": \"number\"\n      },\n      \"color\": {\n        \"type\": \"string\"\n      }\n    },\n    \"WatermarkPaint\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"string\", \"linear\", \"radial\", \"conic\", \"pattern\"]\n      },\n      \"value\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"geometry\": {\n        \"type\": \"[]number\",\n        \"optional\": true\n      },\n      \"stops\": {\n        \"type\": \"[]WatermarkColorStop\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      },\n      \"sourceURL\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"sourceElement\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"repetition\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"transform\": {\n        \"type\": \"[]number\",\n        \"optional\": true\n      }\n    },\n    \"WatermarkFont\": {\n      \"color\": {\n        \"type\": \"WatermarkPaint\",\n        \"optional\": true\n      },\n      \"fontSize\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"fontWeight\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"fontStyle\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"fontFamily\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"textAlign\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"WatermarkText\": {\n      \"text\": {\n        \"type\": \"string\"\n      },\n      \"font\": {\n        \"type\": \"WatermarkFont\"\n      }\n    },\n    \"WatermarkBindings\": {\n      \"content\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"color\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"fontSize\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"rotate\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"zIndex\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"gapX\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"gapY\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"offsetLeft\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"offsetTop\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      }\n    },\n    \"WatermarkConfig\": {\n      \"bindings\": {\n        \"type\": \"WatermarkBindings\",\n        \"optional\": true\n      },\n      \"content\": {\n        \"type\": \"[]WatermarkText\"\n      },\n      \"font\": {\n        \"type\": \"WatermarkFont\"\n      },\n      \"image\": {\n        \"type\": \"string\"\n      },\n      \"width\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"height\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"rotate\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"zIndex\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"gap\": {\n        \"type\": \"[]number\",\n        \"optional\": true\n      },\n      \"offset\": {\n        \"type\": \"[]number\",\n        \"optional\": true\n      },\n      \"inherit\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"onRemove\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"FloatButtonDefaults\": {\n      \"backTopIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"FloatButtonGroupDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"closeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"FloatButtonConfig\": {\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"triggerOwner\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"backTopOwner\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"FloatGroupConfig\": {\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"shape\": {\n        \"type\": \"string\",\n        \"enum\": [\"circle\", \"square\"]\n      },\n      \"type\": {\n        \"type\": \"string\",\n        \"enum\": [\"default\", \"primary\"]\n      },\n      \"placement\": {\n        \"type\": \"string\",\n        \"enum\": [\"top\", \"bottom\", \"left\", \"right\"]\n      },\n      \"trigger\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"click\", \"hover\"]\n      },\n      \"openWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"open\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"triggerID\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"FloatBackTopConfig\": {\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"visibilityHeight\": {\n        \"type\": \"number\"\n      },\n      \"duration\": {\n        \"type\": \"number\"\n      },\n      \"target\": {\n        \"type\": \"ContainerTarget\",\n        \"optional\": true\n      },\n      \"showProgress\": {\n        \"type\": \"boolean\"\n      },\n      \"ownProgress\": {\n        \"type\": \"boolean\"\n      },\n      \"buttonID\": {\n        \"type\": \"string\"\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"FloatGroupContext\": {\n      \"shape\": {\n        \"type\": \"string\",\n        \"enum\": [\"circle\", \"square\"]\n      },\n      \"individual\": {\n        \"type\": \"boolean\"\n      },\n      \"classNames\": {\n        \"type\": \"map:string\"\n      },\n      \"styles\": {\n        \"type\": \"[]SemanticStyle\"\n      }\n    },\n    \"QRCodePlanInput\": {\n      \"value\": {\n        \"type\": \"json\"\n      },\n      \"size\": {\n        \"type\": \"number\"\n      },\n      \"level\": {\n        \"type\": \"string\",\n        \"enum\": [\"L\", \"M\", \"Q\", \"H\"]\n      },\n      \"marginSize\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"boostLevel\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"icon\": {\n        \"type\": \"boolean\"\n      },\n      \"iconWidth\": {\n        \"type\": \"number\"\n      },\n      \"iconHeight\": {\n        \"type\": \"number\"\n      }\n    },\n    \"QRCodeExcavation\": {\n      \"x\": {\n        \"type\": \"number\"\n      },\n      \"y\": {\n        \"type\": \"number\"\n      },\n      \"w\": {\n        \"type\": \"number\"\n      },\n      \"h\": {\n        \"type\": \"number\"\n      }\n    },\n    \"QRCodeImage\": {\n      \"x\": {\n        \"type\": \"number\"\n      },\n      \"y\": {\n        \"type\": \"number\"\n      },\n      \"w\": {\n        \"type\": \"number\"\n      },\n      \"h\": {\n        \"type\": \"number\"\n      },\n      \"opacity\": {\n        \"type\": \"number\"\n      },\n      \"excavation\": {\n        \"type\": \"QRCodeExcavation\",\n        \"optional\": true\n      },\n      \"crossOrigin\": {\n        \"type\": \"string\"\n      }\n    },\n    \"QRCodePlan\": {\n      \"cells\": {\n        \"type\": \"[][]boolean\"\n      },\n      \"margin\": {\n        \"type\": \"number\"\n      },\n      \"numCells\": {\n        \"type\": \"number\"\n      },\n      \"path\": {\n        \"type\": \"string\"\n      },\n      \"svgPath\": {\n        \"type\": \"string\"\n      },\n      \"image\": {\n        \"type\": \"QRCodeImage\",\n        \"optional\": true\n      }\n    },\n    \"QRCodeConfig\": {\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"sizeBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"levelBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"iconRatio\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"input\": {\n        \"type\": \"QRCodePlanInput\"\n      },\n      \"renderMode\": {\n        \"type\": \"string\",\n        \"enum\": [\"browser\", \"server\"],\n        \"optional\": true\n      },\n      \"type\": {\n        \"type\": \"string\"\n      },\n      \"status\": {\n        \"type\": \"string\"\n      },\n      \"icon\": {\n        \"type\": \"string\"\n      },\n      \"bgColor\": {\n        \"type\": \"string\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"color\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"onRefresh\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"BorderBeamConfig\": {\n      \"fixedInsets\": {\n        \"type\": \"[]integer\",\n        \"optional\": true\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"singleChild\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"inset\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"CollapseDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"expandIcon\": {\n        \"type\": \"ContentRef\",\n        \"optional\": true\n      }\n    },\n    \"CollapseItem\": {\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"collapsible\": {\n        \"type\": \"string\"\n      },\n      \"showArrow\": {\n        \"type\": \"boolean\"\n      },\n      \"forceRender\": {\n        \"type\": \"boolean\"\n      },\n      \"destroy\": {\n        \"type\": \"boolean\"\n      },\n      \"legacy\": {\n        \"type\": \"boolean\"\n      },\n      \"hasExtra\": {\n        \"type\": \"boolean\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"customIcon\": {\n        \"type\": \"boolean\"\n      },\n      \"onItemClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"AnchorClickOptions\": {\n      \"preventDefault\": {\n        \"type\": \"boolean\"\n      },\n      \"stopPropagation\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"AnchorContext\": {\n      \"owner\": {\n        \"type\": \"string\"\n      },\n      \"direction\": {\n        \"type\": \"string\",\n        \"enum\": [\"vertical\", \"horizontal\"]\n      },\n      \"semantics\": {\n        \"type\": \"SemanticState\"\n      }\n    },\n    \"AnchorConfig\": {\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"direction\": {\n        \"type\": \"string\",\n        \"enum\": [\"vertical\", \"horizontal\"]\n      },\n      \"affix\": {\n        \"type\": \"boolean\"\n      },\n      \"offsetTop\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"targetOffset\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"bounds\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"target\": {\n        \"type\": \"ContainerTarget\",\n        \"optional\": true\n      },\n      \"getCurrentAnchor\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"clickOptions\": {\n        \"type\": \"AnchorClickOptions\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      }\n    },\n    \"AnchorLinkConfig\": {\n      \"owner\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"href\": {\n        \"type\": \"string\"\n      },\n      \"title\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"targetOffset\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"replace\": {\n        \"type\": \"boolean\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      }\n    },\n    \"RateRendererConfig\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"bank\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      },\n      \"display\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"focused\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"RateConfig\": {\n      \"renderer\": {\n        \"type\": \"RateRendererConfig\",\n        \"optional\": true\n      },\n      \"value\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"defaultValue\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"count\": {\n        \"type\": \"number\"\n      },\n      \"allowHalf\": {\n        \"type\": \"boolean\"\n      },\n      \"allowClear\": {\n        \"type\": \"boolean\"\n      },\n      \"keyboard\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"autoFocus\": {\n        \"type\": \"boolean\"\n      },\n      \"tabIndex\": {\n        \"type\": \"number\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"customRender\": {\n        \"type\": \"boolean\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onHoverChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onFocus\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onBlur\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onKeyDown\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onMouseEnter\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onMouseLeave\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"CollapseConfig\": {\n      \"activeKeys\": {\n        \"type\": \"[]string\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"defaultActiveKeys\": {\n        \"type\": \"[]string\"\n      },\n      \"accordion\": {\n        \"type\": \"boolean\"\n      },\n      \"items\": {\n        \"type\": \"[]CollapseItem\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"MenuDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"expandIcon\": {\n        \"type\": \"ContentRef\",\n        \"optional\": true\n      }\n    },\n    \"MenuItem\": {\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"originalKey\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"type\": {\n        \"type\": \"string\",\n        \"enum\": [\"item\", \"submenu\", \"group\", \"divider\", \"null\"]\n      },\n      \"parent\": {\n        \"type\": \"number\"\n      },\n      \"children\": {\n        \"type\": \"[]number\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"danger\": {\n        \"type\": \"boolean\"\n      },\n      \"dashed\": {\n        \"type\": \"boolean\"\n      },\n      \"hasIcon\": {\n        \"type\": \"boolean\"\n      },\n      \"hasExtra\": {\n        \"type\": \"boolean\"\n      },\n      \"title\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"theme\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"light\", \"dark\"]\n      },\n      \"popupOffset\": {\n        \"type\": \"[]number\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      },\n      \"itemData\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onMouseEnter\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onMouseLeave\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onTitleClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onTitleMouseEnter\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onTitleMouseLeave\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"MenuConfig\": {\n      \"items\": {\n        \"type\": \"[]MenuItem\"\n      },\n      \"roots\": {\n        \"type\": \"[]number\"\n      },\n      \"selectedKeys\": {\n        \"type\": \"[]string\"\n      },\n      \"openKeys\": {\n        \"type\": \"[]string\"\n      },\n      \"defaultSelectedKeys\": {\n        \"type\": \"[]string\"\n      },\n      \"defaultOpenKeys\": {\n        \"type\": \"[]string\"\n      },\n      \"selectedControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"openControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"selectedBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"openBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"selectedCodec\": {\n        \"type\": \"Codec\",\n        \"optional\": true\n      },\n      \"openCodec\": {\n        \"type\": \"Codec\",\n        \"optional\": true\n      },\n      \"mode\": {\n        \"type\": \"string\",\n        \"enum\": [\"vertical\", \"horizontal\", \"inline\"]\n      },\n      \"theme\": {\n        \"type\": \"string\",\n        \"enum\": [\"light\", \"dark\"]\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"inlineCollapsed\": {\n        \"type\": \"boolean\"\n      },\n      \"inlineCollapsedControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"multiple\": {\n        \"type\": \"boolean\"\n      },\n      \"selectable\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"forceSubMenuRender\": {\n        \"type\": \"boolean\"\n      },\n      \"sider\": {\n        \"type\": \"SiderOwner\",\n        \"optional\": true\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"inlineIndent\": {\n        \"type\": \"number\"\n      },\n      \"openDelay\": {\n        \"type\": \"number\"\n      },\n      \"closeDelay\": {\n        \"type\": \"number\"\n      },\n      \"tabIndex\": {\n        \"type\": \"number\"\n      },\n      \"trigger\": {\n        \"type\": \"string\",\n        \"enum\": [\"hover\", \"click\"]\n      },\n      \"popupContainer\": {\n        \"type\": \"string\"\n      },\n      \"builtinPlacements\": {\n        \"type\": \"map:TooltipAlign\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSelect\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onDeselect\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onKeyDown\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"activeKey\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"parentOwner\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"suppressStructuralStyle\": {\n        \"type\": \"boolean\"\n      },\n      \"primitive\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"BackTopConfig\": {\n      \"visibilityHeight\": {\n        \"type\": \"number\"\n      },\n      \"duration\": {\n        \"type\": \"number\"\n      },\n      \"target\": {\n        \"type\": \"ContainerTarget\",\n        \"optional\": true\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"childRef\": {\n        \"type\": \"boolean\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      }\n    },\n    \"DropdownConfig\": {\n      \"triggerId\": {\n        \"type\": \"string\"\n      },\n      \"popupId\": {\n        \"type\": \"string\"\n      },\n      \"placement\": {\n        \"type\": \"string\"\n      },\n      \"motionName\": {\n        \"type\": \"string\"\n      },\n      \"openClass\": {\n        \"type\": \"string\"\n      },\n      \"container\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"open\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"autoFocus\": {\n        \"type\": \"boolean\"\n      },\n      \"arrow\": {\n        \"type\": \"boolean\"\n      },\n      \"pointAtCenter\": {\n        \"type\": \"boolean\"\n      },\n      \"destroy\": {\n        \"type\": \"boolean\"\n      },\n      \"forceRender\": {\n        \"type\": \"boolean\"\n      },\n      \"adjust\": {\n        \"type\": \"boolean\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"keepMenuOpen\": {\n        \"type\": \"boolean\"\n      },\n      \"enterDelay\": {\n        \"type\": \"number\"\n      },\n      \"leaveDelay\": {\n        \"type\": \"number\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"openCodec\": {\n        \"type\": \"Codec\",\n        \"optional\": true\n      },\n      \"overflow\": {\n        \"type\": \"TooltipAlign\",\n        \"optional\": true\n      },\n      \"onOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"triggers\": {\n        \"type\": \"[]string\"\n      },\n      \"align\": {\n        \"type\": \"TooltipAlign\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      }\n    },\n    \"BreadcrumbDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"separator\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"dropdownIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"BreadcrumbTarget\": {\n      \"id\": {\n        \"type\": \"string\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      }\n    },\n    \"BreadcrumbConfig\": {\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"targets\": {\n        \"type\": \"[]BreadcrumbTarget\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      }\n    },\n    \"PopconfirmDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"arrow\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"pointAtCenter\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"trigger\": {\n        \"type\": \"[]string\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      },\n      \"enterDelay\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"leaveDelay\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"PopconfirmConfig\": {\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"loadingOverride\": {\n        \"type\": \"boolean\"\n      },\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"onConfirm\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onCancel\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onPopupClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"SplitterPanel\": {\n      \"resizableBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"size\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"defaultSize\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"min\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"max\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"resizable\": {\n        \"type\": \"boolean\"\n      },\n      \"collapseStart\": {\n        \"type\": \"boolean\"\n      },\n      \"collapseEnd\": {\n        \"type\": \"boolean\"\n      },\n      \"destroyOnHidden\": {\n        \"type\": \"boolean\"\n      },\n      \"showCollapseIcon\": {\n        \"type\": \"string\",\n        \"enum\": [\"auto\", \"true\", \"false\"]\n      }\n    },\n    \"SplitterConfig\": {\n      \"resetBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"panels\": {\n        \"type\": \"[]SplitterPanel\"\n      },\n      \"orientation\": {\n        \"type\": \"string\",\n        \"enum\": [\"horizontal\", \"vertical\"]\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"lazy\": {\n        \"type\": \"boolean\"\n      },\n      \"collapseMotion\": {\n        \"type\": \"boolean\"\n      },\n      \"destroyOnHidden\": {\n        \"type\": \"boolean\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"customDraggerIcon\": {\n        \"type\": \"boolean\"\n      },\n      \"customStartIcon\": {\n        \"type\": \"boolean\"\n      },\n      \"customEndIcon\": {\n        \"type\": \"boolean\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\",\n        \"optional\": true\n      },\n      \"onResizeStart\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onResize\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onResizeEnd\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onCollapse\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onDraggerDoubleClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"DrawerMaskDefaults\": {\n      \"boolean\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"enabled\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"blur\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"closable\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"DrawerClosableDefaults\": {\n      \"boolean\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"disabled\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"placement\": {\n        \"type\": \"string\"\n      },\n      \"closeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"attrs\": {\n        \"type\": \"map:json\"\n      }\n    },\n    \"DrawerFocusableDefaults\": {\n      \"trap\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"focusTriggerAfterClose\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"DrawerDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"mask\": {\n        \"type\": \"DrawerMaskDefaults\",\n        \"optional\": true\n      },\n      \"closable\": {\n        \"type\": \"DrawerClosableDefaults\",\n        \"optional\": true\n      },\n      \"closeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"focusable\": {\n        \"type\": \"DrawerFocusableDefaults\",\n        \"optional\": true\n      }\n    },\n    \"DrawerConfig\": {\n      \"open\": {\n        \"type\": \"boolean\"\n      },\n      \"inline\": {\n        \"type\": \"boolean\"\n      },\n      \"mask\": {\n        \"type\": \"boolean\"\n      },\n      \"maskBlur\": {\n        \"type\": \"boolean\"\n      },\n      \"maskClosable\": {\n        \"type\": \"boolean\"\n      },\n      \"closable\": {\n        \"type\": \"boolean\"\n      },\n      \"closeDisabled\": {\n        \"type\": \"boolean\"\n      },\n      \"autoFocus\": {\n        \"type\": \"boolean\"\n      },\n      \"focusTrap\": {\n        \"type\": \"boolean\"\n      },\n      \"focusTriggerAfterClose\": {\n        \"type\": \"boolean\"\n      },\n      \"keyboard\": {\n        \"type\": \"boolean\"\n      },\n      \"forceRender\": {\n        \"type\": \"boolean\"\n      },\n      \"destroyOnHidden\": {\n        \"type\": \"boolean\"\n      },\n      \"loading\": {\n        \"type\": \"boolean\"\n      },\n      \"resizable\": {\n        \"type\": \"boolean\"\n      },\n      \"pushInherited\": {\n        \"type\": \"boolean\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"size\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"defaultSize\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"width\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"height\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"pushDistance\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"maxSize\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"zIndex\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"containerSelector\": {\n        \"type\": \"string\"\n      },\n      \"placement\": {\n        \"type\": \"string\",\n        \"enum\": [\"left\", \"right\", \"top\", \"bottom\"]\n      },\n      \"closePlacement\": {\n        \"type\": \"string\",\n        \"enum\": [\"start\", \"end\"]\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"onClose\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"afterOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onResize\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onResizeStart\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onResizeEnd\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"PaginationSizeChanger\": {\n      \"popupContainer\": { \"type\": \"string\", \"optional\": true },\n      \"popupClassName\": { \"type\": \"string\", \"optional\": true },\n      \"placement\": { \"type\": \"string\", \"optional\": true },\n      \"showSearch\": { \"type\": \"boolean\", \"optional\": true },\n      \"virtual\": { \"type\": \"boolean\", \"optional\": true },\n      \"matchWidth\": { \"type\": \"boolean\", \"optional\": true }\n    },\n    \"PaginationDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"showSizeChanger\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"sizeChanger\": { \"type\": \"PaginationSizeChanger\", \"optional\": true },\n      \"totalBoundaryShowSizeChanger\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"PaginationRendererConfig\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"bank\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      }\n    },\n    \"PaginationConfig\": {\n      \"listParent\": { \"type\": \"boolean\", \"optional\": true },\n      \"customSizeChanger\": { \"type\": \"boolean\", \"optional\": true },\n      \"current\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"pageSize\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"pageSizeControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"responsive\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"simple\": {\n        \"type\": \"boolean\"\n      },\n      \"readOnly\": {\n        \"type\": \"boolean\"\n      },\n      \"quick\": {\n        \"type\": \"boolean\"\n      },\n      \"goButton\": {\n        \"type\": \"boolean\"\n      },\n      \"goBoolean\": {\n        \"type\": \"boolean\"\n      },\n      \"showLessItems\": {\n        \"type\": \"boolean\"\n      },\n      \"hideOnSinglePage\": {\n        \"type\": \"boolean\"\n      },\n      \"showTitle\": {\n        \"type\": \"boolean\"\n      },\n      \"showPrevNextJumpers\": {\n        \"type\": \"boolean\"\n      },\n      \"showSizeChanger\": {\n        \"type\": \"boolean\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"customRender\": {\n        \"type\": \"boolean\"\n      },\n      \"total\": {\n        \"type\": \"number\"\n      },\n      \"boundary\": {\n        \"type\": \"number\"\n      },\n      \"size\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"small\", \"middle\", \"large\"]\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"outlined\", \"filled\", \"borderless\", \"underlined\"]\n      },\n      \"align\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"start\", \"center\", \"end\"]\n      },\n      \"selectID\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"variantSource\": {\n        \"type\": \"VariantSource\"\n      },\n      \"pageSizeOptions\": {\n        \"type\": \"[]number\"\n      },\n      \"locale\": {\n        \"type\": \"map:string\"\n      },\n      \"queries\": {\n        \"type\": \"map:string\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\",\n        \"optional\": true\n      },\n      \"pageSizeBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"pageSizeCodec\": {\n        \"type\": \"Codec\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onShowSizeChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"renderer\": {\n        \"type\": \"PaginationRendererConfig\",\n        \"optional\": true\n      },\n      \"hasTotal\": {\n        \"type\": \"boolean\"\n      },\n      \"defaultCurrent\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"defaultPageSize\": {\n        \"type\": \"ComputedValue\"\n      }\n    },\n    \"ModalClosableDefaults\": {\n      \"boolean\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"disabled\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"closeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"attrs\": {\n        \"type\": \"map:json\"\n      }\n    },\n    \"ModalDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"centered\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"mask\": {\n        \"type\": \"DrawerMaskDefaults\",\n        \"optional\": true\n      },\n      \"closable\": {\n        \"type\": \"ModalClosableDefaults\",\n        \"optional\": true\n      },\n      \"closeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"focusable\": {\n        \"type\": \"DrawerFocusableDefaults\",\n        \"optional\": true\n      },\n      \"infoIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"successIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"errorIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"warningIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"ModalMousePosition\": {\n      \"x\": {\n        \"type\": \"number\"\n      },\n      \"y\": {\n        \"type\": \"number\"\n      }\n    },\n    \"ModalConfig\": {\n      \"open\": {\n        \"type\": \"boolean\"\n      },\n      \"inline\": {\n        \"type\": \"boolean\"\n      },\n      \"mask\": {\n        \"type\": \"boolean\"\n      },\n      \"maskBlur\": {\n        \"type\": \"boolean\"\n      },\n      \"maskClosable\": {\n        \"type\": \"boolean\"\n      },\n      \"closable\": {\n        \"type\": \"boolean\"\n      },\n      \"closeDisabled\": {\n        \"type\": \"boolean\"\n      },\n      \"focusTrap\": {\n        \"type\": \"boolean\"\n      },\n      \"focusTriggerAfterClose\": {\n        \"type\": \"boolean\"\n      },\n      \"keyboard\": {\n        \"type\": \"boolean\"\n      },\n      \"scrollLock\": {\n        \"type\": \"boolean\"\n      },\n      \"forceRender\": {\n        \"type\": \"boolean\"\n      },\n      \"destroyOnHidden\": {\n        \"type\": \"boolean\"\n      },\n      \"loading\": {\n        \"type\": \"boolean\"\n      },\n      \"confirmLoading\": {\n        \"type\": \"boolean\"\n      },\n      \"centered\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"width\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"height\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"responsiveWidth\": {\n        \"type\": \"map:ComputedValue\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"containerSelector\": {\n        \"type\": \"string\"\n      },\n      \"transitionName\": {\n        \"type\": \"string\"\n      },\n      \"maskTransitionName\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\",\n        \"optional\": true\n      },\n      \"zIndex\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"mousePosition\": {\n        \"type\": \"ModalMousePosition\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"onOk\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onCancel\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"afterOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"afterClose\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClosableClose\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"afterClosableClose\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"parent\": {\n        \"type\": \"ModalServiceParent\",\n        \"optional\": true\n      }\n    },\n    \"SliderMark\": {\n      \"value\": {\n        \"type\": \"number\"\n      },\n      \"style\": {\n        \"type\": \"SemanticStyle\"\n      }\n    },\n    \"SliderDotStyle\": {\n      \"value\": {\n        \"type\": \"number\"\n      },\n      \"normal\": {\n        \"type\": \"SemanticStyle\"\n      },\n      \"active\": {\n        \"type\": \"SemanticStyle\"\n      }\n    },\n    \"SliderConfig\": {\n      \"handleDisabledWhen\": {\n        \"type\": \"[]Condition\",\n        \"optional\": true\n      },\n      \"ariaDescribedBy\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"range\": {\n        \"type\": \"boolean\"\n      },\n      \"editable\": {\n        \"type\": \"boolean\"\n      },\n      \"draggableTrack\": {\n        \"type\": \"boolean\"\n      },\n      \"allowCross\": {\n        \"type\": \"boolean\"\n      },\n      \"included\": {\n        \"type\": \"boolean\"\n      },\n      \"keyboard\": {\n        \"type\": \"boolean\"\n      },\n      \"track\": {\n        \"type\": \"boolean\"\n      },\n      \"reverse\": {\n        \"type\": \"boolean\"\n      },\n      \"vertical\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"dots\": {\n        \"type\": \"boolean\"\n      },\n      \"autoFocus\": {\n        \"type\": \"boolean\"\n      },\n      \"tooltipEnabled\": {\n        \"type\": \"boolean\"\n      },\n      \"tooltipActiveHandle\": {\n        \"type\": \"boolean\"\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"changeCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"min\": {\n        \"type\": \"number\"\n      },\n      \"max\": {\n        \"type\": \"number\"\n      },\n      \"minCount\": {\n        \"type\": \"number\"\n      },\n      \"step\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"pushable\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"disabled\": {\n        \"type\": \"json\"\n      },\n      \"tabIndex\": {\n        \"type\": \"json\"\n      },\n      \"ariaLabel\": {\n        \"type\": \"json\"\n      },\n      \"ariaLabelledBy\": {\n        \"type\": \"json\"\n      },\n      \"marks\": {\n        \"type\": \"[]SliderMark\"\n      },\n      \"handleStyles\": {\n        \"type\": \"[]SemanticStyle\"\n      },\n      \"trackStyles\": {\n        \"type\": \"[]SemanticStyle\"\n      },\n      \"railStyle\": {\n        \"type\": \"SemanticStyle\"\n      },\n      \"dotStyles\": {\n        \"type\": \"[]SliderDotStyle\"\n      },\n      \"ariaValueText\": {\n        \"type\": \"[]Expression\"\n      },\n      \"ariaValueTextSingle\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"value\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"defaultValue\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"count\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"maxCount\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"startPoint\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"ariaRequired\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"tooltipOpen\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"tooltipFormatter\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"onBeforeChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onAfterChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onChangeComplete\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onFocus\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onBlur\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"TreeFieldNames\": {\n      \"title\": {\n        \"type\": \"string\"\n      },\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"children\": {\n        \"type\": \"string\"\n      }\n    },\n    \"TreeNode\": {\n      \"data\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"children\": {\n        \"type\": \"[]number\"\n      },\n      \"childrenKind\": {\n        \"type\": \"string\",\n        \"enum\": [\"undefined\", \"null\", \"array\"]\n      },\n      \"style\": {\n        \"type\": \"SemanticStyle\"\n      },\n      \"customTitle\": {\n        \"type\": \"boolean\"\n      },\n      \"customIcon\": {\n        \"type\": \"boolean\"\n      },\n      \"customSwitcher\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"TreeKeySource\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"expanded\", \"selected\", \"checked\", \"loaded\"]\n      },\n      \"codec\": {\n        \"type\": \"Codec\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"value\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"defaultValue\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      }\n    },\n    \"TreeConfig\": {\n      \"showIconWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"showLineWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"leafIconBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"highlightBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"directory\": {\n        \"type\": \"boolean\"\n      },\n      \"nodes\": {\n        \"type\": \"[]TreeNode\"\n      },\n      \"roots\": {\n        \"type\": \"[]number\"\n      },\n      \"fieldNames\": {\n        \"type\": \"TreeFieldNames\"\n      },\n      \"keyCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"sources\": {\n        \"type\": \"[]TreeKeySource\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"checkable\": {\n        \"type\": \"boolean\"\n      },\n      \"checkStrictly\": {\n        \"type\": \"boolean\"\n      },\n      \"multiple\": {\n        \"type\": \"boolean\"\n      },\n      \"selectable\": {\n        \"type\": \"boolean\"\n      },\n      \"defaultExpandAll\": {\n        \"type\": \"boolean\"\n      },\n      \"defaultExpandParent\": {\n        \"type\": \"boolean\"\n      },\n      \"autoExpandParent\": {\n        \"type\": \"boolean\"\n      },\n      \"showIcon\": {\n        \"type\": \"boolean\"\n      },\n      \"blockNode\": {\n        \"type\": \"boolean\"\n      },\n      \"showLine\": {\n        \"type\": \"boolean\"\n      },\n      \"leafIcon\": {\n        \"type\": \"string\",\n        \"enum\": [\"none\", \"line\", \"file\", \"custom\"]\n      },\n      \"iconKind\": {\n        \"type\": \"string\",\n        \"enum\": [\"none\", \"custom\", \"directory\"]\n      },\n      \"switcherKind\": {\n        \"type\": \"string\",\n        \"enum\": [\"default\", \"false\", \"null\", \"custom\"]\n      },\n      \"customLoadingIcon\": {\n        \"type\": \"boolean\"\n      },\n      \"draggable\": {\n        \"type\": \"boolean\"\n      },\n      \"draggerIcon\": {\n        \"type\": \"boolean\"\n      },\n      \"expandAction\": {\n        \"type\": \"string\",\n        \"enum\": [\"none\", \"click\", \"doubleClick\"]\n      },\n      \"virtual\": {\n        \"type\": \"boolean\"\n      },\n      \"focusable\": {\n        \"type\": \"boolean\"\n      },\n      \"tabIndex\": {\n        \"type\": \"number\"\n      },\n      \"motion\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"listStyle\": {\n        \"type\": \"SemanticStyle\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"activeKey\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"height\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"itemHeight\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"scrollWidth\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"itemScrollOffset\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"nodeDraggable\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"allowDrop\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"filterTreeNode\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"loadData\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onExpand\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSelect\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onCheck\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onLoad\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onDoubleClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onMouseEnter\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onMouseLeave\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onRightClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onDragStart\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onDragEnter\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onDragOver\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onDragLeave\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onDragEnd\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onDrop\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onFocus\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onBlur\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onKeyDown\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onMouseDown\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onContextMenu\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onScroll\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onActiveChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"parent\": {\n        \"type\": \"TreeParentConfig\",\n        \"optional\": true\n      }\n    },\n    \"TreeScrollOptions\": {\n      \"key\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"index\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"top\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"left\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"align\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"top\", \"bottom\", \"auto\"]\n      },\n      \"offset\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"autoExpand\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"ListDefaults\": {\n      \"class\": {\n        \"type\": \"string\"\n      },\n      \"style\": {\n        \"type\": \"SemanticStyle\"\n      },\n      \"item\": {\n        \"type\": \"SemanticDefaults\",\n        \"optional\": true\n      }\n    },\n    \"ListPaginationInput\": {\n      \"total\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"current\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"pageSize\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"position\": {\n        \"type\": \"string\",\n        \"enum\": [\"top\", \"bottom\", \"both\"],\n        \"optional\": true\n      }\n    },\n    \"ListRendererConfig\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"bank\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      }\n    },\n    \"ListConfig\": {\n      \"textItems\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"length\": {\n        \"type\": \"number\"\n      },\n      \"grid\": {\n        \"type\": \"boolean\"\n      },\n      \"columns\": {\n        \"type\": \"map:number\"\n      },\n      \"queries\": {\n        \"type\": \"map:string\"\n      },\n      \"style\": {\n        \"type\": \"SemanticStyle\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"pagination\": {\n        \"type\": \"boolean\"\n      },\n      \"position\": {\n        \"type\": \"string\",\n        \"enum\": [\"top\", \"bottom\", \"both\"]\n      },\n      \"defaultCurrent\": {\n        \"type\": \"number\"\n      },\n      \"defaultPageSize\": {\n        \"type\": \"number\"\n      },\n      \"paginationProps\": {\n        \"type\": \"ListPaginationInput\"\n      },\n      \"paginators\": {\n        \"type\": \"[]string\"\n      },\n      \"rendererResponse\": {\n        \"type\": \"boolean\"\n      },\n      \"loadingPlaceholder\": {\n        \"type\": \"boolean\"\n      },\n      \"current\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"pageSize\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"currentBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"pageSizeBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"renderer\": {\n        \"type\": \"ListRendererConfig\",\n        \"optional\": true\n      }\n    },\n    \"MasonryItem\": {\n      \"key\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"data\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"render\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"MasonryRendererConfig\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"bank\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      }\n    },\n    \"MasonryConfig\": {\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"items\": {\n        \"type\": \"[]MasonryItem\"\n      },\n      \"itemsDeclared\": {\n        \"type\": \"boolean\"\n      },\n      \"columns\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"gutter\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"fresh\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"queries\": {\n        \"type\": \"map:string\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"rendererColumns\": {\n        \"type\": \"[]number\"\n      },\n      \"rendererResponse\": {\n        \"type\": \"boolean\"\n      },\n      \"onLayoutChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"renderer\": {\n        \"type\": \"MasonryRendererConfig\",\n        \"optional\": true\n      }\n    },\n    \"TypographyNode\": {\n      \"index\": {\n        \"type\": \"number\"\n      },\n      \"value\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"element\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"TypographyEdit\": {\n      \"text\": {\n        \"type\": \"string\"\n      },\n      \"rawText\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"editing\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"triggers\": {\n        \"type\": \"[]string\"\n      },\n      \"inputId\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onStart\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onCancel\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onEnd\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"TypographyCopy\": {\n      \"text\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"format\": {\n        \"type\": \"string\",\n        \"enum\": [\"text/plain\", \"text/html\"]\n      },\n      \"titles\": {\n        \"type\": \"[]ComputedValue\"\n      },\n      \"iconOnly\": {\n        \"type\": \"boolean\"\n      },\n      \"expression\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"source\": {\n        \"type\": \"TypographyCopyTextSource\",\n        \"optional\": true\n      },\n      \"onCopy\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"TypographyCopyTextSource\": {\n      \"url\": {\n        \"type\": \"string\"\n      },\n      \"headers\": {\n        \"type\": \"map:string\"\n      },\n      \"withCredentials\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"TypographyEllipsis\": {\n      \"rowsBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"rows\": {\n        \"type\": \"number\"\n      },\n      \"expandable\": {\n        \"type\": \"string\",\n        \"enum\": [\"false\", \"true\", \"collapsible\"]\n      },\n      \"expanded\": {\n        \"type\": \"boolean\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"tooltip\": {\n        \"type\": \"boolean\"\n      },\n      \"tooltipTitle\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"suffix\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onExpand\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onEllipsis\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"symbols\": {\n        \"type\": \"[]ComputedValue\"\n      }\n    },\n    \"TypographyConfig\": {\n      \"rootId\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"article\", \"title\", \"text\", \"paragraph\", \"link\"]\n      },\n      \"tag\": {\n        \"type\": \"string\"\n      },\n      \"direction\": {\n        \"type\": \"string\",\n        \"enum\": [\"ltr\", \"rtl\"]\n      },\n      \"type\": {\n        \"type\": \"string\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"decorations\": {\n        \"type\": \"[]string\"\n      },\n      \"children\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"nodes\": {\n        \"type\": \"[]TypographyNode\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"placement\": {\n        \"type\": \"string\",\n        \"enum\": [\"start\", \"end\"]\n      },\n      \"edit\": {\n        \"type\": \"TypographyEdit\",\n        \"optional\": true\n      },\n      \"copy\": {\n        \"type\": \"TypographyCopy\",\n        \"optional\": true\n      },\n      \"ellipsis\": {\n        \"type\": \"TypographyEllipsis\",\n        \"optional\": true\n      },\n      \"title\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"ImageAttribute\": {\n      \"name\": {\n        \"type\": \"string\"\n      },\n      \"value\": {\n        \"type\": \"json\"\n      }\n    },\n    \"ImageItem\": {\n      \"src\": {\n        \"type\": \"string\"\n      },\n      \"attrs\": {\n        \"type\": \"[]ImageAttribute\"\n      }\n    },\n    \"ImageRenderer\": {\n      \"version\": { \"type\": \"string\" },\n      \"bank\": { \"type\": \"string\" },\n      \"binding\": { \"type\": \"Binding\" }\n    },\n    \"ImageConfig\": {\n      \"scaleStepBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"renderer\": { \"type\": \"ImageRenderer\", \"optional\": true },\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"image\", \"group\", \"progress\"]\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"previewPrefix\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"src\": {\n        \"type\": \"string\"\n      },\n      \"alt\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"fallback\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"previewSrc\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"previewAlt\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"groupId\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"containerSelector\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"width\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"height\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"imageAttrs\": {\n        \"type\": \"[]ImageAttribute\"\n      },\n      \"items\": {\n        \"type\": \"[]ImageItem\"\n      },\n      \"itemsDeclared\": {\n        \"type\": \"boolean\"\n      },\n      \"preview\": {\n        \"type\": \"boolean\"\n      },\n      \"open\": {\n        \"type\": \"boolean\"\n      },\n      \"openControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"currentControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"inline\": {\n        \"type\": \"boolean\"\n      },\n      \"cover\": {\n        \"type\": \"boolean\"\n      },\n      \"placeholder\": {\n        \"type\": \"boolean\"\n      },\n      \"customPlaceholder\": {\n        \"type\": \"boolean\"\n      },\n      \"closeIcon\": {\n        \"type\": \"boolean\"\n      },\n      \"customImage\": {\n        \"type\": \"boolean\"\n      },\n      \"customActions\": {\n        \"type\": \"boolean\"\n      },\n      \"customCount\": {\n        \"type\": \"boolean\"\n      },\n      \"current\": {\n        \"type\": \"number\"\n      },\n      \"scaleStep\": {\n        \"type\": \"number\"\n      },\n      \"minScale\": {\n        \"type\": \"number\"\n      },\n      \"maxScale\": {\n        \"type\": \"number\"\n      },\n      \"wheel\": {\n        \"type\": \"boolean\"\n      },\n      \"movable\": {\n        \"type\": \"boolean\"\n      },\n      \"focusTrap\": {\n        \"type\": \"boolean\"\n      },\n      \"mask\": {\n        \"type\": \"boolean\"\n      },\n      \"maskBlur\": {\n        \"type\": \"boolean\"\n      },\n      \"maskClosable\": {\n        \"type\": \"boolean\"\n      },\n      \"coverPlacement\": {\n        \"type\": \"string\"\n      },\n      \"motionName\": {\n        \"type\": \"string\"\n      },\n      \"previewRootClass\": {\n        \"type\": \"string\"\n      },\n      \"zIndex\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"currentBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\",\n        \"optional\": true\n      },\n      \"currentCodec\": {\n        \"type\": \"Codec\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"previewSemantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"warnings\": {\n        \"type\": \"[]DevWarning\"\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onKeyDown\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onError\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onLoad\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onVisibleChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"afterOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onTransform\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"progressPercent\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"ImagePreviewDefaults\": {\n      \"closeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"mask\": {\n        \"type\": \"DrawerMaskDefaults\",\n        \"optional\": true\n      },\n      \"classNames\": {\n        \"type\": \"map:string\"\n      },\n      \"styles\": {\n        \"type\": \"[]SemanticStyle\"\n      }\n    },\n    \"ImageDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"fallback\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"preview\": {\n        \"type\": \"ImagePreviewDefaults\",\n        \"optional\": true\n      }\n    },\n    \"NotificationArgs\": {\n      \"key\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"type\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"success\", \"info\", \"warning\", \"error\"]\n      },\n      \"duration\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"placement\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"top\", \"topLeft\", \"topRight\", \"bottom\", \"bottomLeft\", \"bottomRight\"]\n      },\n      \"showProgress\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"pauseOnHover\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"title\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"description\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"actions\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"icon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"closeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"className\": {\n        \"type\": \"string\"\n      },\n      \"attrs\": {\n        \"type\": \"map:string\"\n      },\n      \"role\": {\n        \"type\": \"string\",\n        \"enum\": [\"alert\", \"status\"]\n      },\n      \"closable\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"closeAttrs\": {\n        \"type\": \"map:string\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"SemanticState\"\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClose\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClosableClose\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"NotificationConfig\": {\n      \"stackBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"thresholdBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"closeLabel\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"placement\": {\n        \"type\": \"string\",\n        \"enum\": [\"top\", \"topLeft\", \"topRight\", \"bottom\", \"bottomLeft\", \"bottomRight\"]\n      },\n      \"top\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"bottom\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"maxCount\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"duration\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"showProgress\": {\n        \"type\": \"boolean\"\n      },\n      \"pauseOnHover\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"container\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"stack\": {\n        \"type\": \"boolean\"\n      },\n      \"threshold\": {\n        \"type\": \"number\"\n      },\n      \"defaults\": {\n        \"type\": \"NotificationArgs\"\n      },\n      \"sources\": {\n        \"type\": \"[]NotificationArgs\"\n      },\n      \"semantics\": {\n        \"type\": \"SemanticState\"\n      },\n      \"renderer\": {\n        \"type\": \"NotificationRendererConfig\",\n        \"optional\": true\n      },\n      \"containerFallback\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"NotificationRendererConfig\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      }\n    },\n    \"NotificationOpen\": {\n      \"args\": {\n        \"type\": \"NotificationArgs\",\n        \"optional\": true\n      },\n      \"source\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"prepared\": {\n        \"type\": \"PreparedContent\",\n        \"optional\": true\n      }\n    },\n    \"NotificationDestroy\": {\n      \"key\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      }\n    },\n    \"NotificationRender\": {\n      \"key\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"data\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"version\": {\n        \"type\": \"string\"\n      }\n    },\n    \"PreparedContent\": {\n      \"owner\": {\n        \"type\": \"string\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      },\n      \"html\": {\n        \"type\": \"string\"\n      },\n      \"models\": {\n        \"type\": \"[]Model\"\n      },\n      \"themes\": {\n        \"type\": \"[]ThemeScope\"\n      }\n    },\n    \"NotificationConfigure\": {\n      \"top\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"bottom\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"maxCount\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"duration\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"placement\": {\n        \"type\": \"string\",\n        \"enum\": [\"top\", \"topLeft\", \"topRight\", \"bottom\", \"bottomLeft\", \"bottomRight\"],\n        \"optional\": true\n      },\n      \"showProgress\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"pauseOnHover\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"rtl\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"container\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"prefix\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"closeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"closable\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"NotificationDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"closeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"TransferItem\": {\n      \"key\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"record\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"renderedText\": {\n        \"type\": \"string\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      }\n    },\n    \"TransferSearchConfig\": {\n      \"enabled\": {\n        \"type\": \"boolean\"\n      },\n      \"defaultValue\": {\n        \"type\": \"string\"\n      },\n      \"placeholder\": {\n        \"type\": \"string\"\n      }\n    },\n    \"TransferPaginationConfig\": {\n      \"enabled\": {\n        \"type\": \"boolean\"\n      },\n      \"pageSize\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"simple\": {\n        \"type\": \"boolean\"\n      },\n      \"showSizeChanger\": {\n        \"type\": \"boolean\"\n      },\n      \"showLessItems\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"TransferLocale\": {\n      \"searchPlaceholder\": {\n        \"type\": \"string\"\n      },\n      \"itemUnit\": {\n        \"type\": \"string\"\n      },\n      \"itemsUnit\": {\n        \"type\": \"string\"\n      },\n      \"remove\": {\n        \"type\": \"string\"\n      },\n      \"selectAll\": {\n        \"type\": \"string\"\n      },\n      \"deselectAll\": {\n        \"type\": \"string\"\n      },\n      \"selectCurrent\": {\n        \"type\": \"string\"\n      },\n      \"selectInvert\": {\n        \"type\": \"string\"\n      },\n      \"removeAll\": {\n        \"type\": \"string\"\n      },\n      \"removeCurrent\": {\n        \"type\": \"string\"\n      }\n    },\n    \"TransferControl\": {\n      \"action\": {\n        \"type\": \"string\",\n        \"enum\": [\"move\", \"select\", \"selectAll\", \"menu\"]\n      },\n      \"side\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"source\", \"target\"]\n      },\n      \"direction\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"left\", \"right\"]\n      },\n      \"key\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"keys\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"checked\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"checkAll\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"menu\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"selectAll\", \"selectCurrent\", \"selectInvert\", \"removeCurrent\", \"removeAll\"]\n      }\n    },\n    \"TransferDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"selectionsIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"TransferRenderSide\": {\n      \"query\": { \"type\": \"string\" },\n      \"current\": { \"type\": \"number\" },\n      \"pageSize\": { \"type\": \"number\" }\n    },\n    \"TransferRenderFrame\": {\n      \"source\": { \"type\": \"TransferRenderSide\" },\n      \"target\": { \"type\": \"TransferRenderSide\" },\n      \"targetKeys\": { \"type\": \"[]json\" },\n      \"selectedKeys\": { \"type\": \"[]json\" }\n    },\n    \"TransferConfig\": {\n      \"renderFrame\": { \"type\": \"TransferRenderFrame\", \"optional\": true },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"status\": {\n        \"type\": \"string\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"targetControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"selectedControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"oneWay\": {\n        \"type\": \"boolean\"\n      },\n      \"showSelectAll\": {\n        \"type\": \"boolean\"\n      },\n      \"customList\": {\n        \"type\": \"boolean\"\n      },\n      \"hasFeedback\": {\n        \"type\": \"boolean\"\n      },\n      \"items\": {\n        \"type\": \"[]TransferItem\"\n      },\n      \"targetKeys\": {\n        \"type\": \"json\"\n      },\n      \"selectedKeys\": {\n        \"type\": \"json\"\n      },\n      \"keysCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"changeCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"selectCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"targetBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"selectedBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"search\": {\n        \"type\": \"TransferSearchConfig\"\n      },\n      \"pagination\": {\n        \"type\": \"TransferPaginationConfig\"\n      },\n      \"locale\": {\n        \"type\": \"TransferLocale\"\n      },\n      \"filter\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSelectChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSearch\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onScroll\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"footer\": {\n        \"type\": \"[]boolean\"\n      },\n      \"labels\": {\n        \"type\": \"[]boolean\"\n      },\n      \"renderer\": {\n        \"type\": \"TransferRenderer\",\n        \"optional\": true\n      }\n    },\n    \"TransferRenderer\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"bank\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      }\n    },\n    \"SelectCustomInput\": {\n      \"id\": {\n        \"type\": \"string\"\n      },\n      \"root\": {\n        \"type\": \"string\"\n      },\n      \"valueOwned\": {\n        \"type\": \"boolean\"\n      },\n      \"ownedAttrs\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      }\n    },\n    \"MentionsDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"allowClear\": {\n        \"type\": \"InputClearSpec\",\n        \"optional\": true\n      }\n    },\n    \"MentionsOption\": {\n      \"record\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      }\n    },\n    \"MentionsConfig\": {\n      \"count\": {\n        \"type\": \"InputCount\",\n        \"optional\": true\n      },\n      \"showCount\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"value\": {\n        \"type\": \"string\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"prefixes\": {\n        \"type\": \"[]string\"\n      },\n      \"split\": {\n        \"type\": \"string\"\n      },\n      \"options\": {\n        \"type\": \"[]MentionsOption\"\n      },\n      \"filter\": {\n        \"type\": \"boolean\"\n      },\n      \"filterExpr\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"validateSearch\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"loading\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"readOnly\": {\n        \"type\": \"boolean\"\n      },\n      \"placement\": {\n        \"type\": \"string\",\n        \"enum\": [\"top\", \"bottom\"]\n      },\n      \"popupContainer\": {\n        \"type\": \"string\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"popupClass\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"variant\": {\n        \"type\": \"string\"\n      },\n      \"variantSource\": {\n        \"type\": \"VariantSource\"\n      },\n      \"status\": {\n        \"type\": \"string\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"allowClear\": {\n        \"type\": \"boolean\"\n      },\n      \"clearLabel\": {\n        \"type\": \"string\"\n      },\n      \"textArea\": {\n        \"type\": \"InputTextArea\"\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSearch\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSelect\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClear\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onFocus\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onBlur\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onKeyDown\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onKeyUp\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onPressEnter\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onResize\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onPopupScroll\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"size\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"small\", \"middle\", \"large\"]\n      }\n    },\n    \"CarouselSlide\": {\n      \"style\": { \"type\": \"SemanticStyle\", \"optional\": true },\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      },\n      \"width\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"CarouselBreakpoint\": {\n      \"unslick\": { \"type\": \"boolean\", \"optional\": true },\n      \"maxWidth\": {\n        \"type\": \"number\"\n      },\n      \"slidesToShow\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"slidesToScroll\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"arrows\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"dots\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"infinite\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"centerMode\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"centerPadding\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"CarouselSettings\": {\n      \"rows\": { \"type\": \"integer\", \"optional\": true },\n      \"slidesPerRow\": { \"type\": \"integer\", \"optional\": true },\n      \"accessibility\": {\n        \"type\": \"boolean\"\n      },\n      \"adaptiveHeight\": {\n        \"type\": \"boolean\"\n      },\n      \"arrows\": {\n        \"type\": \"boolean\"\n      },\n      \"autoplay\": {\n        \"type\": \"boolean\"\n      },\n      \"autoplaySpeed\": {\n        \"type\": \"number\"\n      },\n      \"cssEase\": {\n        \"type\": \"string\"\n      },\n      \"draggable\": {\n        \"type\": \"boolean\"\n      },\n      \"easing\": {\n        \"type\": \"string\"\n      },\n      \"edgeFriction\": {\n        \"type\": \"number\"\n      },\n      \"fade\": {\n        \"type\": \"boolean\"\n      },\n      \"focusOnSelect\": {\n        \"type\": \"boolean\"\n      },\n      \"infinite\": {\n        \"type\": \"boolean\"\n      },\n      \"initialSlide\": {\n        \"type\": \"number\"\n      },\n      \"pauseOnDotsHover\": {\n        \"type\": \"boolean\"\n      },\n      \"pauseOnFocus\": {\n        \"type\": \"boolean\"\n      },\n      \"pauseOnHover\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"slidesToScroll\": {\n        \"type\": \"number\"\n      },\n      \"slidesToShow\": {\n        \"type\": \"number\"\n      },\n      \"speed\": {\n        \"type\": \"number\"\n      },\n      \"swipe\": {\n        \"type\": \"boolean\"\n      },\n      \"swipeToSlide\": {\n        \"type\": \"boolean\"\n      },\n      \"touchMove\": {\n        \"type\": \"boolean\"\n      },\n      \"touchThreshold\": {\n        \"type\": \"number\"\n      },\n      \"useCSS\": {\n        \"type\": \"boolean\"\n      },\n      \"useTransform\": {\n        \"type\": \"boolean\"\n      },\n      \"vertical\": {\n        \"type\": \"boolean\"\n      },\n      \"verticalSwiping\": {\n        \"type\": \"boolean\"\n      },\n      \"waitForAnimate\": {\n        \"type\": \"boolean\"\n      },\n      \"centerMode\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"centerPadding\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"variableWidth\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"lazyLoad\": {\n        \"type\": \"string\",\n        \"enum\": [\"ondemand\", \"progressive\"],\n        \"optional\": true\n      }\n    },\n    \"CarouselConfig\": {\n      \"dotPlacementBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"warnings\": { \"type\": \"[]DevWarning\", \"optional\": true },\n      \"settings\": {\n        \"type\": \"CarouselSettings\"\n      },\n      \"slides\": {\n        \"type\": \"[]CarouselSlide\"\n      },\n      \"responsive\": {\n        \"type\": \"[]CarouselBreakpoint\",\n        \"optional\": true\n      },\n      \"asNavFor\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"dots\": {\n        \"type\": \"boolean\"\n      },\n      \"dotsClass\": {\n        \"type\": \"string\"\n      },\n      \"dotPlacement\": {\n        \"type\": \"string\",\n        \"enum\": [\"top\", \"bottom\", \"start\", \"end\"]\n      },\n      \"dotDuration\": {\n        \"type\": \"boolean\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"innerStyle\": {\n        \"type\": \"SemanticStyle\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"prevLabel\": {\n        \"type\": \"string\"\n      },\n      \"nextLabel\": {\n        \"type\": \"string\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"onBeforeChange\": {\n        \"optional\": true,\n        \"type\": \"Binding\"\n      },\n      \"onAfterChange\": {\n        \"optional\": true,\n        \"type\": \"Binding\"\n      },\n      \"onSwipeEnd\": { \"type\": \"Binding\", \"optional\": true },\n      \"onLazyLoad\": { \"type\": \"Binding\", \"optional\": true },\n      \"onLazyLoadError\": { \"type\": \"Binding\", \"optional\": true },\n      \"onSwipe\": {\n        \"optional\": true,\n        \"type\": \"Binding\"\n      },\n      \"onEdge\": {\n        \"optional\": true,\n        \"type\": \"Binding\"\n      },\n      \"onInit\": {\n        \"optional\": true,\n        \"type\": \"Binding\"\n      },\n      \"onReInit\": {\n        \"optional\": true,\n        \"type\": \"Binding\"\n      }\n    },\n    \"CarouselControl\": {\n      \"action\": {\n        \"type\": \"string\",\n        \"enum\": [\"next\", \"prev\", \"goTo\", \"autoPlay\", \"play\", \"pause\"]\n      },\n      \"slide\": {\n        \"optional\": true,\n        \"type\": \"number\"\n      },\n      \"dontAnimate\": {\n        \"optional\": true,\n        \"type\": \"boolean\"\n      },\n      \"playType\": {\n        \"optional\": true,\n        \"type\": \"string\",\n        \"enum\": [\"update\", \"leave\", \"blur\"]\n      }\n    },\n    \"TourDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"closeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"TourGap\": {\n      \"radiusBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"offsetXBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"offsetYBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"offsetX\": {\n        \"type\": \"number\"\n      },\n      \"offsetY\": {\n        \"type\": \"number\"\n      },\n      \"radius\": {\n        \"type\": \"number\"\n      }\n    },\n    \"TourScroll\": {\n      \"boolean\": {\n        \"optional\": true,\n        \"type\": \"boolean\"\n      },\n      \"block\": {\n        \"optional\": true,\n        \"type\": \"string\"\n      },\n      \"inline\": {\n        \"optional\": true,\n        \"type\": \"string\"\n      },\n      \"behavior\": {\n        \"optional\": true,\n        \"type\": \"string\"\n      }\n    },\n    \"TourStep\": {\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      },\n      \"target\": {\n        \"type\": \"string\"\n      },\n      \"placement\": {\n        \"type\": \"string\"\n      },\n      \"arrow\": {\n        \"type\": \"boolean\"\n      },\n      \"pointAtCenter\": {\n        \"type\": \"boolean\"\n      },\n      \"mask\": {\n        \"type\": \"boolean\"\n      },\n      \"maskColor\": {\n        \"type\": \"string\"\n      },\n      \"maskStyle\": {\n        \"type\": \"SemanticStyle\"\n      },\n      \"scroll\": {\n        \"type\": \"TourScroll\"\n      },\n      \"closable\": {\n        \"type\": \"boolean\"\n      },\n      \"primary\": {\n        \"type\": \"boolean\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"popupStyle\": {\n        \"type\": \"SemanticStyle\"\n      },\n      \"semantics\": {\n        \"type\": \"SemanticState\"\n      },\n      \"onClose\": {\n        \"optional\": true,\n        \"type\": \"Binding\"\n      },\n      \"onPrev\": {\n        \"optional\": true,\n        \"type\": \"Binding\"\n      },\n      \"onNext\": {\n        \"optional\": true,\n        \"type\": \"Binding\"\n      },\n      \"onFinish\": {\n        \"optional\": true,\n        \"type\": \"Binding\"\n      },\n      \"maskSemantics\": {\n        \"type\": \"SemanticState\"\n      }\n    },\n    \"TourConfig\": {\n      \"current\": {\n        \"type\": \"number\"\n      },\n      \"currentControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"currentBinding\": {\n        \"optional\": true,\n        \"type\": \"ValueBinding\"\n      },\n      \"open\": {\n        \"optional\": true,\n        \"type\": \"boolean\"\n      },\n      \"openControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"openBinding\": {\n        \"optional\": true,\n        \"type\": \"ValueBinding\"\n      },\n      \"rawOpen\": {\n        \"optional\": true,\n        \"type\": \"boolean\"\n      },\n      \"steps\": {\n        \"type\": \"[]TourStep\"\n      },\n      \"keyboard\": {\n        \"type\": \"boolean\"\n      },\n      \"disabledInteraction\": {\n        \"type\": \"boolean\"\n      },\n      \"gap\": {\n        \"type\": \"TourGap\"\n      },\n      \"inline\": {\n        \"type\": \"boolean\"\n      },\n      \"container\": {\n        \"type\": \"string\"\n      },\n      \"containerFallback\": {\n        \"type\": \"string\"\n      },\n      \"zIndex\": {\n        \"optional\": true,\n        \"type\": \"number\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"maskSemantics\": {\n        \"type\": \"SemanticState\"\n      },\n      \"onChange\": {\n        \"optional\": true,\n        \"type\": \"Binding\"\n      },\n      \"onClose\": {\n        \"optional\": true,\n        \"type\": \"Binding\"\n      },\n      \"onFinish\": {\n        \"optional\": true,\n        \"type\": \"Binding\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      }\n    },\n    \"DateCivil\": {\n      \"year\": {\n        \"type\": \"number\"\n      },\n      \"month\": {\n        \"type\": \"number\"\n      },\n      \"day\": {\n        \"type\": \"number\"\n      },\n      \"hour\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"minute\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"second\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"millisecond\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"DateValue\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\n          \"undefined\",\n          \"null\",\n          \"invalid\",\n          \"date-only\",\n          \"local-datetime\",\n          \"offset-datetime\",\n          \"zoned-instant\"\n        ]\n      },\n      \"civil\": {\n        \"type\": \"DateCivil\",\n        \"optional\": true\n      },\n      \"epochMs\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"offsetSeconds\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"zone\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"CalendarCellSource\": {\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      },\n      \"full\": {\n        \"type\": \"boolean\"\n      },\n      \"mode\": {\n        \"type\": \"string\",\n        \"enum\": [\"month\", \"year\"]\n      }\n    },\n    \"CalendarRenderer\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"bank\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      },\n      \"disabledDate\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"CalendarConfig\": {\n      \"clockValue\": { \"type\": \"boolean\", \"optional\": true },\n      \"value\": {\n        \"type\": \"DateValue\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"mode\": {\n        \"type\": \"string\",\n        \"enum\": [\"month\", \"year\"]\n      },\n      \"modeControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"now\": {\n        \"type\": \"DateValue\"\n      },\n      \"clock\": {\n        \"type\": \"DateClock\"\n      },\n      \"locale\": {\n        \"type\": \"LocaleSpec\"\n      },\n      \"fullscreen\": {\n        \"type\": \"boolean\"\n      },\n      \"showWeek\": {\n        \"type\": \"boolean\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"cells\": {\n        \"type\": \"[]CalendarCellSource\"\n      },\n      \"customHeader\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"modeBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"validRange\": {\n        \"type\": \"[]DateValue\",\n        \"optional\": true\n      },\n      \"disabledDate\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"renderer\": {\n        \"type\": \"CalendarRenderer\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onPanelChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSelect\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"disabledDates\": {\n        \"type\": \"[]CalendarDisabledDate\",\n        \"optional\": true\n      }\n    },\n    \"CalendarControl\": {\n      \"action\": {\n        \"type\": \"string\",\n        \"enum\": [\"change\", \"mode\"]\n      },\n      \"value\": {\n        \"type\": \"DateValue\",\n        \"optional\": true\n      },\n      \"mode\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"month\", \"year\"]\n      }\n    },\n    \"CalendarDisabledDate\": {\n      \"value\": {\n        \"type\": \"DateValue\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"DateClock\": {\n      \"zone\": { \"type\": \"string\", \"optional\": true },\n      \"domain\": {\n        \"type\": \"string\",\n        \"enum\": [\"utc\", \"fixed-offset\", \"snapshot\", \"browser\", \"zone\"]\n      },\n      \"offsetSeconds\": {\n        \"type\": \"number\"\n      }\n    },\n    \"DatePickerDefaults\": {\n      \"suffix\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"suffixIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"allowClear\": {\n        \"type\": \"InputClearSpec\",\n        \"optional\": true\n      },\n      \"clearIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"DatePickerCellSource\": {\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      },\n      \"mode\": {\n        \"type\": \"string\",\n        \"enum\": [\"date\", \"month\", \"year\", \"decade\", \"quarter\", \"week\"]\n      }\n    },\n    \"DatePickerRenderer\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"bank\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      },\n      \"cell\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"panel\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"footer\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"disabledDate\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"tag\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"tagDisabled\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"DatePickerDisabledDate\": {\n      \"value\": {\n        \"type\": \"DateValue\"\n      },\n      \"mode\": {\n        \"type\": \"string\",\n        \"enum\": [\"date\", \"month\", \"year\", \"decade\", \"quarter\", \"week\"]\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"from\": {\n        \"type\": \"DateValue\",\n        \"optional\": true\n      }\n    },\n    \"DatePickerFormat\": {\n      \"text\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"expression\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      }\n    },\n    \"DatePickerPresetValue\": {\n      \"date\": {\n        \"type\": \"DateValue\",\n        \"optional\": true\n      },\n      \"days\": {\n        \"type\": \"integer\",\n        \"optional\": true\n      },\n      \"expression\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      }\n    },\n    \"DatePickerPreset\": {\n      \"values\": {\n        \"type\": \"[]DatePickerPresetValue\"\n      }\n    },\n    \"DatePickerConfig\": {\n      \"sizeBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"placementBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"clockCursors\": { \"type\": \"[]boolean\", \"optional\": true },\n      \"showWeek\": { \"type\": \"boolean\", \"optional\": true },\n      \"previewValue\": { \"type\": \"boolean\", \"optional\": true },\n      \"value\": {\n        \"type\": \"DateValue\",\n        \"optional\": true\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"pickerValue\": {\n        \"type\": \"DateValue\",\n        \"optional\": true\n      },\n      \"pickerValueControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"mode\": {\n        \"type\": \"string\",\n        \"enum\": [\"date\", \"month\", \"year\", \"decade\", \"time\", \"quarter\", \"week\"],\n        \"optional\": true\n      },\n      \"modeControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"open\": {\n        \"type\": \"boolean\"\n      },\n      \"openControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"now\": {\n        \"type\": \"DateValue\"\n      },\n      \"clock\": {\n        \"type\": \"DateClock\"\n      },\n      \"locale\": {\n        \"type\": \"LocaleSpec\"\n      },\n      \"formats\": {\n        \"type\": \"[]string\"\n      },\n      \"formatItems\": {\n        \"type\": \"[]DatePickerFormat\",\n        \"optional\": true\n      },\n      \"presets\": {\n        \"type\": \"[]DatePickerPreset\",\n        \"optional\": true\n      },\n      \"formatMask\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"inputReadOnly\": {\n        \"type\": \"boolean\"\n      },\n      \"preserveInvalidOnBlur\": {\n        \"type\": \"boolean\"\n      },\n      \"needConfirm\": {\n        \"type\": \"boolean\"\n      },\n      \"showNow\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"autoFocus\": {\n        \"type\": \"boolean\"\n      },\n      \"placeholder\": {\n        \"type\": \"string\"\n      },\n      \"autoComplete\": {\n        \"type\": \"string\"\n      },\n      \"required\": {\n        \"type\": \"boolean\"\n      },\n      \"allowClear\": {\n        \"type\": \"boolean\"\n      },\n      \"placement\": {\n        \"type\": \"string\",\n        \"enum\": [\"bottomLeft\", \"bottomRight\", \"topLeft\", \"topRight\"]\n      },\n      \"size\": {\n        \"type\": \"string\",\n        \"enum\": [\"small\", \"middle\", \"large\", \"\"]\n      },\n      \"status\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"warning\", \"error\", \"success\", \"validating\"]\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"prefixCls\": {\n        \"type\": \"string\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"hasFeedback\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"cells\": {\n        \"type\": \"[]DatePickerCellSource\"\n      },\n      \"valueKind\": {\n        \"type\": \"string\",\n        \"enum\": [\"date-only\", \"local-datetime\", \"offset-datetime\", \"zoned-instant\"]\n      },\n      \"valueZone\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"valueKindExplicit\": {\n        \"type\": \"boolean\"\n      },\n      \"valueOffsetSeconds\": {\n        \"type\": \"number\"\n      },\n      \"valueOffsetExplicit\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"pickerValueBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"defaultPickerValue\": {\n        \"type\": \"DateValue\",\n        \"optional\": true\n      },\n      \"modeBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"openBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"variantSource\": {\n        \"type\": \"VariantSource\",\n        \"optional\": true\n      },\n      \"name\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"minDate\": {\n        \"type\": \"DateValue\",\n        \"optional\": true\n      },\n      \"maxDate\": {\n        \"type\": \"DateValue\",\n        \"optional\": true\n      },\n      \"disabledDate\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"disabledDates\": {\n        \"type\": \"[]DatePickerDisabledDate\",\n        \"optional\": true\n      },\n      \"container\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"containerFallback\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"renderer\": {\n        \"type\": \"DatePickerRenderer\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSelect\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onCalendarChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onPanelChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onPickerValueChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onOk\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClear\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onFocus\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onBlur\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"picker\": {\n        \"type\": \"string\",\n        \"enum\": [\"date\", \"time\", \"month\", \"quarter\", \"year\", \"week\"]\n      },\n      \"time\": {\n        \"type\": \"DatePickerTimeOptions\",\n        \"optional\": true\n      },\n      \"showTime\": {\n        \"type\": \"DatePickerTimeOptions\",\n        \"optional\": true\n      },\n      \"timeCells\": {\n        \"type\": \"[]DatePickerTimeCellSource\",\n        \"optional\": true\n      },\n      \"multiple\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"values\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"order\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"maxTagCount\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"tags\": {\n        \"type\": \"[]DatePickerTagSource\",\n        \"optional\": true\n      },\n      \"range\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"rangeValues\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"rangePickerValues\": {\n        \"type\": \"[]DateValue\",\n        \"optional\": true\n      },\n      \"rangeModes\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      },\n      \"activeIndex\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"allowEmpty\": {\n        \"type\": \"[]boolean\",\n        \"optional\": true\n      },\n      \"disabledPair\": {\n        \"type\": \"[]boolean\",\n        \"optional\": true\n      },\n      \"rangeInputIds\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      },\n      \"rangePlaceholders\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      },\n      \"rangeDefaultPickerValues\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"rangeDefaultOpenValues\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"rangeRenderContext\": {\n        \"type\": \"DatePickerRangeRenderContext\",\n        \"optional\": true\n      }\n    },\n    \"DatePickerControl\": {\n      \"action\": {\n        \"type\": \"string\",\n        \"enum\": [\"focus\", \"blur\", \"open\", \"pickerValue\", \"mode\", \"remove\"]\n      },\n      \"preventScroll\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"open\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"value\": {\n        \"type\": \"DateValue\",\n        \"optional\": true\n      },\n      \"mode\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"date\", \"month\", \"year\", \"decade\", \"quarter\", \"week\"]\n      },\n      \"index\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"DatePickerTimeOptions\": {\n      \"format\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"showHour\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"showMinute\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"showSecond\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"showMillisecond\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"use12Hours\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"hideDisabledOptions\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"changeOnScroll\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"hourStep\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"minuteStep\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"secondStep\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"millisecondStep\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"defaultOpenValue\": {\n        \"type\": \"DateValue\",\n        \"optional\": true\n      },\n      \"disabledTime\": {\n        \"type\": \"DatePickerDisabledTime\",\n        \"optional\": true\n      }\n    },\n    \"DatePickerDisabledTime\": {\n      \"hours\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"minutes\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"seconds\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"milliseconds\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      }\n    },\n    \"DatePickerTimeCellSource\": {\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      },\n      \"subType\": {\n        \"type\": \"string\",\n        \"enum\": [\"hour\", \"minute\", \"second\", \"millisecond\", \"meridiem\"]\n      },\n      \"value\": {\n        \"type\": \"json\"\n      }\n    },\n    \"DatePickerTagSource\": {\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      }\n    },\n    \"RangePickerDefaults\": {\n      \"class\": {\n        \"type\": \"string\"\n      },\n      \"style\": {\n        \"type\": \"map:string\"\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"separator\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"DatePickerRangeTriggeredField\": {\n      \"index\": {\n        \"type\": \"number\"\n      },\n      \"modified\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"DatePickerRangeRenderContext\": {\n      \"triggeredFields\": {\n        \"type\": \"[]DatePickerRangeTriggeredField\"\n      }\n    },\n    \"TableDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"rowKey\": {\n        \"type\": \"string\"\n      },\n      \"scroll\": {\n        \"type\": \"TableScroll\",\n        \"optional\": true\n      }\n    },\n    \"TableRow\": {\n      \"key\": {\n        \"type\": \"json\"\n      },\n      \"record\": {\n        \"type\": \"json\"\n      },\n      \"children\": {\n        \"type\": \"[]TableRow\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      }\n    },\n    \"TableFilter\": {\n      \"text\": {\n        \"type\": \"string\"\n      },\n      \"value\": {\n        \"type\": \"json\"\n      },\n      \"children\": {\n        \"type\": \"[]TableFilter\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      }\n    },\n    \"TableColumn\": {\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"dataIndex\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"minWidth\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"ellipsis\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"responsive\": {\n        \"type\": \"[]string\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      },\n      \"children\": {\n        \"type\": \"[]TableColumn\",\n        \"optional\": true\n      },\n      \"sorter\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"sortMultiple\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"sortOrder\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"defaultSortOrder\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"sortDirections\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      },\n      \"filters\": {\n        \"type\": \"[]TableFilter\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      },\n      \"filteredValue\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"defaultFilteredValue\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"onFilter\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"shouldCellUpdate\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"filterMultiple\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"filterResetToDefaultFilteredValue\": {\n        \"type\": \"boolean\"\n      },\n      \"title\": {\n        \"type\": \"string\"\n      },\n      \"width\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"align\": {\n        \"type\": \"string\"\n      },\n      \"class\": {\n        \"type\": \"string\"\n      },\n      \"render\": {\n        \"type\": \"boolean\"\n      },\n      \"fixed\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"colSpan\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"rowSpan\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"hidden\": {\n        \"type\": \"boolean\"\n      },\n      \"rowScope\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"row\", \"rowgroup\"]\n      },\n      \"onCell\": {\n        \"type\": \"boolean\"\n      },\n      \"onHeaderCell\": {\n        \"type\": \"boolean\"\n      },\n      \"titleValue\": {\n        \"type\": \"json\"\n      },\n      \"filtered\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"filterOnClose\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"filterMode\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"menu\", \"tree\"]\n      },\n      \"filterSearch\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"filterSearchExpression\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"filterDropdown\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"renderFilterDropdown\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"filterIcon\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"renderFilterIcon\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"filterDropdownProps\": {\n        \"type\": \"TableFilterDropdownProps\",\n        \"optional\": true\n      }\n    },\n    \"TableCellSource\": {\n      \"row\": {\n        \"type\": \"json\"\n      },\n      \"column\": {\n        \"type\": \"string\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      }\n    },\n    \"TableSelection\": {\n      \"keys\": {\n        \"type\": \"json\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"codec\": {\n        \"type\": \"Codec\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"preserveSelectedRowKeys\": {\n        \"type\": \"boolean\"\n      },\n      \"disabled\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"hideSelectAll\": {\n        \"type\": \"boolean\"\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"columnWidth\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"fixed\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"type\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"checkbox\", \"radio\"]\n      },\n      \"checkStrictly\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"align\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"left\", \"center\", \"right\"]\n      },\n      \"getCheckboxProps\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"titleCheckboxProps\": {\n        \"type\": \"map:json\",\n        \"optional\": true\n      },\n      \"selections\": {\n        \"type\": \"[]TableSelectionItem\",\n        \"optional\": true\n      },\n      \"onSelect\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSelectAll\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSelectMultiple\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSelectInvert\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSelectNone\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"renderCell\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"onCell\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"renderColumnTitle\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"columnTitleValue\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"columnKey\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"TablePagination\": {\n      \"current\": {\n        \"type\": \"number\"\n      },\n      \"pageSize\": {\n        \"type\": \"number\"\n      },\n      \"currentControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"pageSizeControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"currentBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"pageSizeBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"position\": {\n        \"type\": \"string\"\n      },\n      \"total\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onShowSizeChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"defaultCurrent\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"defaultPageSize\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"showSizeChanger\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"TableRenderPagination\": {\n      \"current\": {\n        \"type\": \"number\"\n      },\n      \"pageSize\": {\n        \"type\": \"number\"\n      }\n    },\n    \"TableRenderContext\": {\n      \"screens\": {\n        \"type\": \"[]string\",\n        \"optional\": true\n      },\n      \"pagination\": {\n        \"type\": \"TableRenderPagination\",\n        \"optional\": true\n      },\n      \"expandedKeys\": {\n        \"type\": \"[]json\"\n      },\n      \"virtual\": {\n        \"type\": \"TableVirtualContext\",\n        \"optional\": true\n      },\n      \"selectedKeys\": {\n        \"type\": \"json\",\n        \"optional\": true\n      }\n    },\n    \"TableRenderer\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"bank\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      }\n    },\n    \"TableConfig\": {\n      \"customExpansion\": { \"type\": \"boolean\", \"optional\": true },\n      \"customStructure\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"rowHoverable\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"sticky\": {\n        \"type\": \"TableSticky\",\n        \"optional\": true\n      },\n      \"summary\": {\n        \"type\": \"TableSummary\",\n        \"optional\": true\n      },\n      \"rows\": {\n        \"type\": \"[]TableRow\"\n      },\n      \"columns\": {\n        \"type\": \"[]TableColumn\"\n      },\n      \"pagination\": {\n        \"type\": \"TablePagination\",\n        \"optional\": true\n      },\n      \"selection\": {\n        \"type\": \"TableSelection\",\n        \"optional\": true\n      },\n      \"cells\": {\n        \"type\": \"[]TableCellSource\"\n      },\n      \"renderer\": {\n        \"type\": \"TableRenderer\",\n        \"optional\": true\n      },\n      \"renderState\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"renderContext\": {\n        \"type\": \"TableRenderContext\",\n        \"optional\": true\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"bordered\": {\n        \"type\": \"boolean\"\n      },\n      \"size\": {\n        \"type\": \"string\"\n      },\n      \"showHeader\": {\n        \"type\": \"boolean\"\n      },\n      \"loading\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"locale\": {\n        \"type\": \"map:json\"\n      },\n      \"scroll\": {\n        \"type\": \"TableScroll\",\n        \"optional\": true\n      },\n      \"tableLayout\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"auto\", \"fixed\"]\n      },\n      \"expandable\": {\n        \"type\": \"TableExpandable\",\n        \"optional\": true\n      },\n      \"expanded\": {\n        \"type\": \"[]TableExpandedSource\",\n        \"optional\": true\n      },\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"elementProps\": {\n        \"type\": \"TableElementProps\"\n      },\n      \"onScroll\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"virtual\": {\n        \"type\": \"boolean\"\n      },\n      \"virtualToken\": {\n        \"type\": \"map:json\",\n        \"optional\": true\n      },\n      \"virtualFrame\": {\n        \"type\": \"TableVirtualFrame\",\n        \"optional\": true\n      }\n    },\n    \"TableControl\": {\n      \"action\": {\n        \"type\": \"string\",\n        \"enum\": [\"scroll\", \"selection\"]\n      },\n      \"top\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"index\": {\n        \"type\": \"integer\",\n        \"optional\": true\n      },\n      \"key\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"offset\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"align\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"nearest\", \"start\", \"center\", \"end\"]\n      }\n    },\n    \"TableSummary\": {\n      \"fixed\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"rows\": {\n        \"type\": \"[]TableSummaryRow\"\n      }\n    },\n    \"TableSummaryRow\": {\n      \"id\": {\n        \"type\": \"string\"\n      },\n      \"className\": {\n        \"type\": \"string\"\n      },\n      \"attrs\": {\n        \"type\": \"map:json\"\n      },\n      \"style\": {\n        \"type\": \"SemanticStyle\",\n        \"optional\": true\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"cells\": {\n        \"type\": \"[]TableSummaryCell\"\n      }\n    },\n    \"TableSummaryCell\": {\n      \"index\": {\n        \"type\": \"number\"\n      },\n      \"colSpan\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"rowSpan\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"align\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"className\": {\n        \"type\": \"string\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      }\n    },\n    \"TableScroll\": {\n      \"x\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"y\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"scrollToFirstRowOnChange\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"TableExpandable\": {\n      \"showExpandAll\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"onExpandAll\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"keys\": {\n        \"type\": \"json\"\n      },\n      \"codec\": {\n        \"type\": \"Codec\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"defaultExpandAllRows\": {\n        \"type\": \"boolean\"\n      },\n      \"childrenColumnName\": {\n        \"type\": \"string\"\n      },\n      \"rowExpandable\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"expandedRowRender\": {\n        \"type\": \"boolean\"\n      },\n      \"expandRowByClick\": {\n        \"type\": \"boolean\"\n      },\n      \"forceRender\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"indentSize\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"showExpandColumn\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"columnTitle\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"columnWidth\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"fixed\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"onExpand\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onExpandedRowsChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"defaultKeys\": {\n        \"type\": \"json\",\n        \"optional\": true\n      }\n    },\n    \"TableExpandedSource\": {\n      \"row\": {\n        \"type\": \"json\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      }\n    },\n    \"ColorPickerDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"arrow\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"pointAtCenter\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"ColorPickerPreset\": {\n      \"key\": {\n        \"type\": \"json\"\n      },\n      \"labelSource\": {\n        \"type\": \"string\"\n      },\n      \"colors\": {\n        \"type\": \"[]ComputedValue\"\n      },\n      \"defaultOpen\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"ColorPickerRenderer\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"bank\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      }\n    },\n    \"ColorPickerConfig\": {\n      \"warnings\": {\n        \"type\": \"[]DevWarning\",\n        \"optional\": true\n      },\n      \"value\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"defaultValue\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"format\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"defaultFormat\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"open\": {\n        \"type\": \"boolean\"\n      },\n      \"openControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"openBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"formatControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"mode\": {\n        \"type\": \"[]string\"\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"allowClear\": {\n        \"type\": \"boolean\"\n      },\n      \"disabledAlpha\": {\n        \"type\": \"boolean\"\n      },\n      \"disabledFormat\": {\n        \"type\": \"boolean\"\n      },\n      \"showText\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"presets\": {\n        \"type\": \"[]ColorPickerPreset\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"size\": {\n        \"type\": \"string\"\n      },\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"popoverId\": {\n        \"type\": \"string\"\n      },\n      \"triggerId\": {\n        \"type\": \"string\"\n      },\n      \"renderer\": {\n        \"type\": \"ColorPickerRenderer\",\n        \"optional\": true\n      },\n      \"renderState\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"renderContext\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onChangeComplete\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onFormatChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClear\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"locale\": {\n        \"type\": \"map:json\"\n      },\n      \"background\": {\n        \"type\": \"string\"\n      },\n      \"destroyOnHidden\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"ListyItem\": {\n      \"key\": {\n        \"type\": \"json\"\n      },\n      \"groupKey\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"source\": {\n        \"type\": \"string\"\n      }\n    },\n    \"ListyGroupSource\": {\n      \"key\": {\n        \"type\": \"json\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      },\n      \"stickySource\": {\n        \"type\": \"string\",\n        \"optional\": true\n      }\n    },\n    \"ListyConfig\": {\n      \"scrollWidth\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"rowHoverable\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"items\": {\n        \"type\": \"[]ListyItem\"\n      },\n      \"groups\": {\n        \"type\": \"[]ListyGroupSource\"\n      },\n      \"grouped\": {\n        \"type\": \"boolean\"\n      },\n      \"sticky\": {\n        \"type\": \"boolean\"\n      },\n      \"token\": {\n        \"type\": \"map:json\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"height\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"virtual\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"contextVirtual\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"onScroll\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"ListyScrollControl\": {\n      \"config\": {\n        \"type\": \"json\",\n        \"optional\": true\n      }\n    },\n    \"CascaderFieldNames\": {\n      \"label\": {\n        \"type\": \"string\"\n      },\n      \"value\": {\n        \"type\": \"string\"\n      },\n      \"children\": {\n        \"type\": \"string\"\n      }\n    },\n    \"CascaderSource\": {\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"source\": {\n        \"type\": \"string\"\n      },\n      \"part\": {\n        \"type\": \"string\"\n      }\n    },\n    \"CascaderRenderer\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"bank\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      }\n    },\n    \"CascaderSearch\": {\n      \"enabled\": {\n        \"type\": \"boolean\"\n      },\n      \"filter\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"sort\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"matchInputWidth\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"limit\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"autoClearSearchValue\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"CascaderConfig\": {\n      \"checkStrictly\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"renderRest\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"panel\": {\n        \"type\": \"boolean\"\n      },\n      \"multiple\": {\n        \"type\": \"boolean\"\n      },\n      \"options\": {\n        \"type\": \"[]json\"\n      },\n      \"fieldNames\": {\n        \"type\": \"CascaderFieldNames\"\n      },\n      \"value\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"defaultValue\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"search\": {\n        \"type\": \"CascaderSearch\"\n      },\n      \"searchValue\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"searchControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"searchBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"open\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"openControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"openBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"showCheckedStrategy\": {\n        \"type\": \"string\",\n        \"enum\": [\"SHOW_PARENT\", \"SHOW_CHILD\"]\n      },\n      \"changeOnSelect\": {\n        \"type\": \"boolean\"\n      },\n      \"expandTrigger\": {\n        \"type\": \"string\",\n        \"enum\": [\"click\", \"hover\"]\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"loadData\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSearch\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClear\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"baseRoot\": {\n        \"type\": \"string\"\n      },\n      \"selectPrefix\": {\n        \"type\": \"string\"\n      },\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"sources\": {\n        \"type\": \"[]CascaderSource\"\n      },\n      \"renderer\": {\n        \"type\": \"CascaderRenderer\",\n        \"optional\": true\n      },\n      \"renderState\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"renderContext\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"defaultOpen\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"popupMatchSelectWidth\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"popupStyle\": {\n        \"type\": \"map:string\",\n        \"optional\": true\n      },\n      \"notFoundContent\": {\n        \"type\": \"json\",\n        \"optional\": true\n      }\n    },\n    \"CascaderDefaults\": {\n      \"allowClear\": {\n        \"type\": \"SelectClearSpec\",\n        \"optional\": true\n      },\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"expandIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"loadingIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"removeIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"suffixIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"clearIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"searchIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"TreeSelectDefaults\": {\n      \"allowClear\": {\n        \"type\": \"SelectClearSpec\",\n        \"optional\": true\n      },\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"variant\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"outlined\", \"borderless\", \"filled\", \"underlined\"]\n      },\n      \"switcherIcon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      }\n    },\n    \"TreeSelectFieldNames\": {\n      \"label\": {\n        \"type\": \"string\"\n      },\n      \"value\": {\n        \"type\": \"string\"\n      },\n      \"children\": {\n        \"type\": \"string\"\n      }\n    },\n    \"TreeSelectSource\": {\n      \"path\": {\n        \"type\": \"[]number\",\n        \"optional\": true\n      },\n      \"field\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"source\": {\n        \"type\": \"string\"\n      },\n      \"part\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"value\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      }\n    },\n    \"TreeSelectRenderer\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"bank\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      }\n    },\n    \"TreeSelectSearch\": {\n      \"enabled\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"filter\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"treeNodeFilterProp\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"autoClearSearchValue\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"filterEnabled\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"TreeSelectConfig\": {\n      \"renderRest\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"treeData\": {\n        \"type\": \"[]json\"\n      },\n      \"fieldNames\": {\n        \"type\": \"TreeSelectFieldNames\"\n      },\n      \"treeDataSimpleMode\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"value\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"defaultValue\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"multiple\": {\n        \"type\": \"boolean\"\n      },\n      \"treeCheckable\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"treeCheckStrictly\": {\n        \"type\": \"boolean\"\n      },\n      \"labelInValue\": {\n        \"type\": \"boolean\"\n      },\n      \"showCheckedStrategy\": {\n        \"type\": \"string\",\n        \"enum\": [\"SHOW_ALL\", \"SHOW_PARENT\", \"SHOW_CHILD\"],\n        \"optional\": true\n      },\n      \"treeNodeLabelProp\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"maxCount\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"expanded\": {\n        \"type\": \"TreeKeySource\"\n      },\n      \"loaded\": {\n        \"type\": \"TreeKeySource\"\n      },\n      \"treeDefaultExpandAll\": {\n        \"type\": \"boolean\"\n      },\n      \"treeExpandAction\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"search\": {\n        \"type\": \"TreeSelectSearch\"\n      },\n      \"searchValue\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"searchControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"searchBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"open\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"defaultOpen\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"openControlled\": {\n        \"type\": \"boolean\"\n      },\n      \"openBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"disabled\": {\n        \"type\": \"boolean\"\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"loadData\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onTreeExpand\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onTreeLoad\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSelect\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onDeselect\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onSearch\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClear\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onPopupScroll\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"virtual\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"listHeight\": {\n        \"type\": \"number\"\n      },\n      \"listItemHeight\": {\n        \"type\": \"number\"\n      },\n      \"listItemScrollOffset\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"popupMatchSelectWidth\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"popupStyle\": {\n        \"type\": \"map:string\",\n        \"optional\": true\n      },\n      \"notFoundContent\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"treeLine\": {\n        \"type\": \"json\"\n      },\n      \"showTreeIcon\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"baseRoot\": {\n        \"type\": \"string\"\n      },\n      \"treeRoot\": {\n        \"type\": \"string\"\n      },\n      \"selectPrefix\": {\n        \"type\": \"string\"\n      },\n      \"prefix\": {\n        \"type\": \"string\"\n      },\n      \"treePrefix\": {\n        \"type\": \"string\"\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"rootClass\": {\n        \"type\": \"string\"\n      },\n      \"callerClass\": {\n        \"type\": \"string\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"sources\": {\n        \"type\": \"[]TreeSelectSource\"\n      },\n      \"renderer\": {\n        \"type\": \"TreeSelectRenderer\",\n        \"optional\": true\n      },\n      \"renderState\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"renderContext\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"treeIcon\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"titleLabels\": {\n        \"type\": \"[]TreeSelectTitle\",\n        \"optional\": true\n      },\n      \"listItemHeightExplicit\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"TreeParentConfig\": {\n      \"plan\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"semanticOwner\": {\n        \"type\": \"string\"\n      },\n      \"semanticState\": {\n        \"type\": \"string\"\n      },\n      \"source\": {\n        \"type\": \"TreeSelectConfig\",\n        \"optional\": true\n      },\n      \"state\": {\n        \"type\": \"json\",\n        \"optional\": true\n      },\n      \"kind\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"table-filter\"]\n      }\n    },\n    \"TreeSelectTitle\": {\n      \"value\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"label\": {\n        \"type\": \"ComputedValue\"\n      }\n    },\n    \"MessageArgs\": {\n      \"key\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"type\": {\n        \"type\": \"string\",\n        \"optional\": true,\n        \"enum\": [\"success\", \"info\", \"warning\", \"error\", \"loading\"]\n      },\n      \"duration\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"pauseOnHover\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"content\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"icon\": {\n        \"type\": \"ContentNode\",\n        \"optional\": true\n      },\n      \"className\": {\n        \"type\": \"string\"\n      },\n      \"attrs\": {\n        \"type\": \"map:string\"\n      },\n      \"role\": {\n        \"type\": \"string\",\n        \"enum\": [\"alert\", \"status\"]\n      },\n      \"semantics\": {\n        \"type\": \"SemanticState\"\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onClose\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"MessageConfig\": {\n      \"stackBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"thresholdBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"top\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"maxCount\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"duration\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"pauseOnHover\": {\n        \"type\": \"boolean\"\n      },\n      \"rtl\": {\n        \"type\": \"boolean\"\n      },\n      \"stack\": {\n        \"type\": \"boolean\"\n      },\n      \"threshold\": {\n        \"type\": \"number\"\n      },\n      \"transitionName\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"container\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"containerFallback\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"defaults\": {\n        \"type\": \"MessageArgs\"\n      },\n      \"sources\": {\n        \"type\": \"[]MessageArgs\"\n      },\n      \"semantics\": {\n        \"type\": \"SemanticState\"\n      },\n      \"renderer\": {\n        \"type\": \"MessageRendererConfig\",\n        \"optional\": true\n      }\n    },\n    \"MessageRendererConfig\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      }\n    },\n    \"MessageOpen\": {\n      \"args\": {\n        \"type\": \"MessageArgs\",\n        \"optional\": true\n      },\n      \"source\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"prepared\": {\n        \"type\": \"PreparedContent\",\n        \"optional\": true\n      }\n    },\n    \"MessageDestroy\": {\n      \"key\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      }\n    },\n    \"MessageRender\": {\n      \"key\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"data\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"version\": {\n        \"type\": \"string\"\n      }\n    },\n    \"MessageConfigure\": {\n      \"top\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"maxCount\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"duration\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"pauseOnHover\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"rtl\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"prefix\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"container\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"transitionName\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"stack\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"threshold\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"SemanticState\",\n        \"optional\": true\n      }\n    },\n    \"ModalServiceParent\": {\n      \"owner\": {\n        \"type\": \"string\"\n      },\n      \"key\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"okLoadingOverride\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"cancelLoadingOverride\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"ModalServiceItem\": {\n      \"key\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"type\": {\n        \"type\": \"string\",\n        \"enum\": [\"info\", \"success\", \"error\", \"warning\", \"confirm\"]\n      },\n      \"source\": {\n        \"type\": \"string\"\n      },\n      \"modalID\": {\n        \"type\": \"string\"\n      },\n      \"autoFocusButton\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"onOk\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onCancel\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"afterClose\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"ModalServiceRenderer\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      }\n    },\n    \"ModalServiceConfig\": {\n      \"sources\": {\n        \"type\": \"[]ModalServiceItem\"\n      },\n      \"renderer\": {\n        \"type\": \"ModalServiceRenderer\",\n        \"optional\": true\n      }\n    },\n    \"ModalServiceOpen\": {\n      \"source\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"item\": {\n        \"type\": \"ModalServiceItem\",\n        \"optional\": true\n      },\n      \"prepared\": {\n        \"type\": \"PreparedContent\",\n        \"optional\": true\n      },\n      \"update\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"ModalServiceDestroy\": {\n      \"key\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"all\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    },\n    \"ModalServiceRender\": {\n      \"key\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"data\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"version\": {\n        \"type\": \"string\"\n      }\n    },\n    \"AppContext\": {\n      \"id\": {\n        \"type\": \"string\"\n      },\n      \"message\": {\n        \"type\": \"string\"\n      },\n      \"notification\": {\n        \"type\": \"string\"\n      },\n      \"modal\": {\n        \"type\": \"string\"\n      },\n      \"messageConfig\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"notificationConfig\": {\n        \"type\": \"ComputedValue\"\n      }\n    },\n    \"AppDefaults\": {\n      \"class\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"style\": {\n        \"type\": \"map:string\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      }\n    },\n    \"AppConfig\": {\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"UploadConfig\": {\n      \"rootPrefix\": {\n        \"type\": \"string\"\n      },\n      \"iconPrefix\": {\n        \"type\": \"string\"\n      },\n      \"hashClass\": {\n        \"type\": \"string\"\n      },\n      \"zeroRuntime\": {\n        \"type\": \"boolean\"\n      },\n      \"props\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"fileList\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"controlled\": {\n        \"type\": \"boolean\"\n      },\n      \"valueCodec\": {\n        \"type\": \"Codec\"\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"disabledWhen\": {\n        \"type\": \"Condition\",\n        \"optional\": true\n      },\n      \"beforeUpload\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"acceptFilter\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"actionResolve\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"dataResolve\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"remove\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"semantics\": {\n        \"type\": \"[]SemanticState\"\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"locale\": {\n        \"type\": \"map:string\"\n      },\n      \"onChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onDrop\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onPreview\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"onDownload\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"context\": {\n        \"type\": \"ComputedValue\"\n      },\n      \"initialStyles\": {\n        \"type\": \"[]SemanticStyle\"\n      },\n      \"contents\": {\n        \"type\": \"[]UploadContent\"\n      },\n      \"renderer\": {\n        \"type\": \"UploadRendererConfig\",\n        \"optional\": true\n      },\n      \"showRemoveIconResolve\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"showPreviewIconResolve\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"showDownloadIconResolve\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"processor\": {\n        \"type\": \"UploadProcessorConfig\",\n        \"optional\": true\n      },\n      \"requestProcessor\": {\n        \"type\": \"UploadProcessorConfig\",\n        \"optional\": true\n      },\n      \"previewFile\": {\n        \"type\": \"UploadPreviewFileSource\",\n        \"optional\": true\n      },\n      \"progress\": {\n        \"type\": \"[]UploadProgressPlan\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      }\n    },\n    \"UploadControl\": {\n      \"action\": {\n        \"type\": \"string\",\n        \"enum\": [\n          \"abort\",\n          \"preview\",\n          \"download\",\n          \"remove\",\n          \"batch-start\",\n          \"success\",\n          \"progress\",\n          \"error\"\n        ]\n      },\n      \"uid\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"batch\": {\n        \"type\": \"[]UploadBatchStartFile\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      },\n      \"file\": {\n        \"type\": \"UploadFileRef\",\n        \"optional\": true\n      },\n      \"response\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"error\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"event\": {\n        \"type\": \"UploadRefProgressEvent\",\n        \"optional\": true\n      },\n      \"xhr\": {\n        \"type\": \"UploadXHRRef\",\n        \"optional\": true\n      }\n    },\n    \"UploadFileRef\": {\n      \"owner\": {\n        \"type\": \"string\"\n      },\n      \"uid\": {\n        \"type\": \"string\"\n      }\n    },\n    \"UploadXHRRef\": {\n      \"owner\": {\n        \"type\": \"string\"\n      },\n      \"uid\": {\n        \"type\": \"string\"\n      }\n    },\n    \"UploadBatchStartFile\": {\n      \"file\": {\n        \"type\": \"UploadFileRef\"\n      },\n      \"parsedFile\": {\n        \"type\": \"UploadFileRef\",\n        \"optional\": true\n      }\n    },\n    \"UploadRefProgressEvent\": {\n      \"percent\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      }\n    },\n    \"UploadQuery\": {\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"file-list\", \"native-element\"]\n      }\n    },\n    \"UploadRead\": {\n      \"query\": {\n        \"type\": \"UploadQuery\"\n      },\n      \"destination\": {\n        \"type\": \"string\"\n      },\n      \"result\": {\n        \"type\": \"Codec\"\n      }\n    },\n    \"UploadDefaults\": {\n      \"semantic\": {\n        \"type\": \"SemanticDefaults\"\n      },\n      \"accept\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"acceptFilter\": {\n        \"type\": \"Expression\",\n        \"optional\": true\n      },\n      \"progress\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"customRequest\": {\n        \"type\": \"UploadProcessorConfig\",\n        \"optional\": true\n      }\n    },\n    \"UploadRendererConfig\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      },\n      \"roles\": {\n        \"type\": \"[]string\"\n      },\n      \"progress\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"UploadProgressPlan\": {\n      \"uid\": {\n        \"type\": \"string\"\n      },\n      \"parameters\": {\n        \"type\": \"ProgressParameters\"\n      },\n      \"semantics\": {\n        \"type\": \"SemanticState\"\n      },\n      \"baseClass\": {\n        \"type\": \"string\"\n      }\n    },\n    \"UploadContent\": {\n      \"uid\": {\n        \"type\": \"string\"\n      },\n      \"role\": {\n        \"type\": \"string\",\n        \"enum\": [\n          \"extra\",\n          \"icon\",\n          \"previewIcon\",\n          \"removeIcon\",\n          \"downloadIcon\",\n          \"item\",\n          \"progressFormat\"\n        ]\n      },\n      \"source\": {\n        \"type\": \"string\"\n      },\n      \"node\": {\n        \"type\": \"ContentNode\"\n      },\n      \"rich\": {\n        \"type\": \"boolean\"\n      },\n      \"prepared\": {\n        \"type\": \"PreparedContent\",\n        \"optional\": true\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"UploadRender\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"request\": {\n        \"type\": \"string\"\n      },\n      \"contents\": {\n        \"type\": \"[]UploadContent\"\n      },\n      \"progress\": {\n        \"type\": \"[]UploadProgressPlan\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      }\n    },\n    \"UploadProcessorConfig\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"binding\": {\n        \"type\": \"Binding\"\n      },\n      \"before\": {\n        \"type\": \"boolean\"\n      },\n      \"remove\": {\n        \"type\": \"boolean\"\n      },\n      \"action\": {\n        \"type\": \"boolean\"\n      },\n      \"data\": {\n        \"type\": \"boolean\"\n      },\n      \"transform\": {\n        \"type\": \"boolean\"\n      },\n      \"request\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"UploadProcess\": {\n      \"version\": {\n        \"type\": \"string\"\n      },\n      \"request\": {\n        \"type\": \"string\"\n      },\n      \"uid\": {\n        \"type\": \"string\"\n      },\n      \"kind\": {\n        \"type\": \"string\",\n        \"enum\": [\"before\", \"remove\", \"action\", \"data\", \"transform\", \"request\"]\n      },\n      \"decision\": {\n        \"type\": \"string\",\n        \"enum\": [\"upload\", \"keep\", \"ignore\"],\n        \"optional\": true\n      },\n      \"allow\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"action\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"data\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"skip\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"transform\": {\n        \"type\": \"UploadFileTransform\",\n        \"optional\": true\n      },\n      \"requestPlan\": {\n        \"type\": \"UploadRequestPlan\",\n        \"optional\": true\n      }\n    },\n    \"UploadFileTransform\": {\n      \"url\": {\n        \"type\": \"string\"\n      },\n      \"headers\": {\n        \"type\": \"map:string\"\n      },\n      \"withCredentials\": {\n        \"type\": \"boolean\"\n      },\n      \"file\": {\n        \"type\": \"UploadTransformFileInfo\",\n        \"optional\": true\n      }\n    },\n    \"UploadTransformFileInfo\": {\n      \"name\": {\n        \"type\": \"string\"\n      },\n      \"type\": {\n        \"type\": \"string\"\n      },\n      \"lastModified\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      }\n    },\n    \"UploadRequestPlan\": {\n      \"mode\": {\n        \"type\": \"string\",\n        \"enum\": [\"default\", \"stream\"]\n      },\n      \"source\": {\n        \"type\": \"UploadRequestStreamSource\",\n        \"optional\": true\n      },\n      \"defaultOptions\": {\n        \"type\": \"UploadDefaultRequestOptions\",\n        \"optional\": true\n      }\n    },\n    \"UploadDefaultRequestOptions\": {\n      \"action\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"filename\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"method\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"data\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"headers\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"withCredentials\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      }\n    },\n    \"UploadRequestStreamSource\": {\n      \"url\": {\n        \"type\": \"string\"\n      },\n      \"headers\": {\n        \"type\": \"map:string\"\n      },\n      \"withCredentials\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"UploadRequestFrame\": {\n      \"type\": {\n        \"type\": \"string\",\n        \"enum\": [\"progress\", \"success\", \"error\"]\n      },\n      \"percent\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"body\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      },\n      \"error\": {\n        \"type\": \"ComputedValue\",\n        \"optional\": true\n      }\n    },\n    \"UploadPreviewFileSource\": {\n      \"url\": {\n        \"type\": \"string\"\n      },\n      \"headers\": {\n        \"type\": \"map:string\"\n      },\n      \"withCredentials\": {\n        \"type\": \"boolean\"\n      }\n    },\n    \"TableSticky\": {\n      \"enabled\": {\n        \"type\": \"boolean\"\n      },\n      \"offsetHeader\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"offsetSummary\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"offsetScroll\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"container\": {\n        \"type\": \"ContainerTarget\",\n        \"optional\": true\n      }\n    },\n    \"TableNativeProps\": {\n      \"attrs\": {\n        \"type\": \"map:json\"\n      },\n      \"className\": {\n        \"type\": \"string\"\n      },\n      \"style\": {\n        \"type\": \"SemanticStyle\",\n        \"optional\": true\n      },\n      \"events\": {\n        \"type\": \"[]DOMListener\"\n      },\n      \"onClick\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      },\n      \"colSpan\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"rowSpan\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"TableBodyProps\": {\n      \"row\": {\n        \"type\": \"json\"\n      },\n      \"rowClassName\": {\n        \"type\": \"string\"\n      },\n      \"props\": {\n        \"type\": \"TableNativeProps\"\n      },\n      \"cells\": {\n        \"type\": \"[]TableCellProps\"\n      },\n      \"index\": {\n        \"type\": \"integer\"\n      }\n    },\n    \"TableCellProps\": {\n      \"column\": {\n        \"type\": \"string\"\n      },\n      \"props\": {\n        \"type\": \"TableNativeProps\"\n      }\n    },\n    \"TableHeaderProps\": {\n      \"index\": {\n        \"type\": \"integer\"\n      },\n      \"props\": {\n        \"type\": \"TableNativeProps\"\n      },\n      \"cells\": {\n        \"type\": \"[]TableCellProps\"\n      }\n    },\n    \"TableElementProps\": {\n      \"dynamicRows\": {\n        \"type\": \"boolean\"\n      },\n      \"onRow\": {\n        \"type\": \"boolean\"\n      },\n      \"rowClassCallback\": {\n        \"type\": \"boolean\"\n      },\n      \"rowClassName\": {\n        \"type\": \"string\"\n      },\n      \"onHeaderRow\": {\n        \"type\": \"boolean\"\n      },\n      \"body\": {\n        \"type\": \"[]TableBodyProps\"\n      },\n      \"header\": {\n        \"type\": \"[]TableHeaderProps\"\n      }\n    },\n    \"TableRead\": {\n      \"destination\": {\n        \"type\": \"string\"\n      },\n      \"result\": {\n        \"type\": \"Codec\"\n      }\n    },\n    \"TableSelectionItem\": {\n      \"key\": {\n        \"type\": \"string\"\n      },\n      \"action\": {\n        \"type\": \"string\",\n        \"enum\": [\"\", \"all\", \"invert\", \"none\"]\n      },\n      \"source\": {\n        \"type\": \"string\",\n        \"optional\": true\n      },\n      \"onSelect\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"TableVirtualContext\": {\n      \"scrollTop\": {\n        \"type\": \"number\"\n      },\n      \"scrollLeft\": {\n        \"type\": \"number\"\n      },\n      \"heights\": {\n        \"type\": \"[]TableVirtualHeight\"\n      },\n      \"fillerHeight\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"holderWidth\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"holderHeight\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"componentWidth\": {\n        \"type\": \"number\",\n        \"optional\": true\n      }\n    },\n    \"TableVirtualHeight\": {\n      \"key\": {\n        \"type\": \"json\"\n      },\n      \"height\": {\n        \"type\": \"number\"\n      }\n    },\n    \"TableVirtualFrame\": {\n      \"start\": {\n        \"type\": \"integer\"\n      },\n      \"end\": {\n        \"type\": \"integer\"\n      },\n      \"offset\": {\n        \"type\": \"number\",\n        \"optional\": true\n      },\n      \"rows\": {\n        \"type\": \"[]json\"\n      },\n      \"extra\": {\n        \"type\": \"[]json\"\n      }\n    },\n    \"TableFilterDropdownProps\": {\n      \"open\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"binding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"onOpenChange\": {\n        \"type\": \"Binding\",\n        \"optional\": true\n      }\n    },\n    \"TableFilterControl\": {\n      \"textBinding\": {\n        \"type\": \"ValueBinding\",\n        \"optional\": true\n      },\n      \"column\": {\n        \"type\": \"string\"\n      },\n      \"action\": {\n        \"type\": \"string\",\n        \"enum\": [\"keys\", \"confirm\", \"clear\", \"close\"]\n      },\n      \"keys\": {\n        \"type\": \"[]json\",\n        \"optional\": true,\n        \"preserveEmpty\": true\n      },\n      \"closeDropdown\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      },\n      \"confirm\": {\n        \"type\": \"boolean\",\n        \"optional\": true\n      }\n    }\n  }\n}\n"

type AffixConfig struct {
	Events              []DOMListener    `json:"events"`
	HashClass           string           `json:"hashClass"`
	OffsetBottom        *float64         `json:"offsetBottom,omitempty"`
	OffsetBottomBinding *ValueBinding    `json:"offsetBottomBinding,omitempty"`
	OffsetTop           *float64         `json:"offsetTop,omitempty"`
	OffsetTopBinding    *ValueBinding    `json:"offsetTopBinding,omitempty"`
	OnChange            *Binding         `json:"onChange,omitempty"`
	RootClass           string           `json:"rootClass"`
	Semantics           []SemanticState  `json:"semantics"`
	Target              *ContainerTarget `json:"target,omitempty"`
	ZeroRuntime         bool             `json:"zeroRuntime"`
}
type AlertCloseDefaults struct {
	Attrs map[string]string `json:"attrs"`
	Icon  *ContentNode      `json:"icon,omitempty"`
}
type AlertConfig struct {
	AfterClose    *Binding        `json:"afterClose,omitempty"`
	Closable      bool            `json:"closable"`
	CloseDisabled bool            `json:"closeDisabled"`
	CloseEvents   []DOMListener   `json:"closeEvents"`
	Events        []DOMListener   `json:"events"`
	IconPrefix    string          `json:"iconPrefix"`
	OnClose       *Binding        `json:"onClose,omitempty"`
	Semantics     []SemanticState `json:"semantics"`
	Warnings      []DevWarning    `json:"warnings,omitempty"`
}
type AlertDefaults struct {
	Closable    *bool               `json:"closable,omitempty"`
	Close       *AlertCloseDefaults `json:"close,omitempty"`
	CloseIcon   *ContentNode        `json:"closeIcon,omitempty"`
	ErrorIcon   *ContentNode        `json:"errorIcon,omitempty"`
	InfoIcon    *ContentNode        `json:"infoIcon,omitempty"`
	Semantic    SemanticDefaults    `json:"semantic"`
	SuccessIcon *ContentNode        `json:"successIcon,omitempty"`
	Variant     string              `json:"variant"`
	WarningIcon *ContentNode        `json:"warningIcon,omitempty"`
}
type AnchorClickOptions struct {
	PreventDefault  bool `json:"preventDefault"`
	StopPropagation bool `json:"stopPropagation"`
}
type AnchorConfig struct {
	Affix            bool               `json:"affix"`
	Bounds           *float64           `json:"bounds,omitempty"`
	CallerClass      string             `json:"callerClass"`
	ClickOptions     AnchorClickOptions `json:"clickOptions"`
	Direction        string             `json:"direction"`
	GetCurrentAnchor *Expression        `json:"getCurrentAnchor,omitempty"`
	HashClass        string             `json:"hashClass"`
	OffsetTop        *float64           `json:"offsetTop,omitempty"`
	OnChange         *Binding           `json:"onChange,omitempty"`
	OnClick          *Binding           `json:"onClick,omitempty"`
	Semantics        []SemanticState    `json:"semantics"`
	Target           *ContainerTarget   `json:"target,omitempty"`
	TargetOffset     *float64           `json:"targetOffset,omitempty"`
	Warnings         []DevWarning       `json:"warnings,omitempty"`
	ZeroRuntime      bool               `json:"zeroRuntime"`
}
type AnchorContext struct {
	Direction string        `json:"direction"`
	Owner     string        `json:"owner"`
	Semantics SemanticState `json:"semantics"`
}
type AnchorLinkConfig struct {
	Href         string        `json:"href"`
	Owner        *string       `json:"owner,omitempty"`
	Prefix       string        `json:"prefix"`
	Replace      bool          `json:"replace"`
	TargetOffset *float64      `json:"targetOffset,omitempty"`
	Title        ComputedValue `json:"title"`
	Warnings     []DevWarning  `json:"warnings,omitempty"`
}
type AppConfig struct {
	HashClass   string `json:"hashClass"`
	RootPrefix  string `json:"rootPrefix"`
	ZeroRuntime bool   `json:"zeroRuntime"`
}
type AppContext struct {
	Id                 string        `json:"id"`
	Message            string        `json:"message"`
	MessageConfig      ComputedValue `json:"messageConfig"`
	Modal              string        `json:"modal"`
	Notification       string        `json:"notification"`
	NotificationConfig ComputedValue `json:"notificationConfig"`
}
type AppDefaults struct {
	Class *string            `json:"class,omitempty"`
	Style *map[string]string `json:"style,omitempty"`
}
type Asset struct {
	Sha256 string `json:"sha256"`
	Url    string `json:"url"`
}
type AsyncContent struct {
	Binding Binding `json:"binding"`
	Slot    string  `json:"slot"`
}
type AutoCompleteDefaults struct {
	AllowClear *SelectClearSpec `json:"allowClear,omitempty"`
}
type AvatarConfig struct {
	BaseClass         string          `json:"baseClass"`
	Context           *AvatarContext  `json:"context,omitempty"`
	Events            []DOMListener   `json:"events"`
	Gap               float64         `json:"gap"`
	GapBinding        *ValueBinding   `json:"gapBinding,omitempty"`
	HasChildren       bool            `json:"hasChildren"`
	HasIcon           bool            `json:"hasIcon"`
	IconPrefix        string          `json:"iconPrefix"`
	Kind              string          `json:"kind"`
	OnClick           *Binding        `json:"onClick,omitempty"`
	OnError           *Binding        `json:"onError,omitempty"`
	PreserveImage     bool            `json:"preserveImage"`
	PreserveImageWhen *Condition      `json:"preserveImageWhen,omitempty"`
	RootPrefix        string          `json:"rootPrefix"`
	Shape             string          `json:"shape"`
	Size              *AvatarSize     `json:"size,omitempty"`
	Src               string          `json:"src"`
	SrcBinding        *ValueBinding   `json:"srcBinding,omitempty"`
	SrcIdentity       string          `json:"srcIdentity"`
	SrcKind           string          `json:"srcKind"`
	SrcSet            string          `json:"srcSet"`
	SrcSetBinding     *ValueBinding   `json:"srcSetBinding,omitempty"`
	SrcSetPresent     bool            `json:"srcSetPresent"`
	SrcTruthy         bool            `json:"srcTruthy"`
	Styles            []SemanticStyle `json:"styles"`
	TextBinding       *ValueBinding   `json:"textBinding,omitempty"`
	Warnings          []DevWarning    `json:"warnings"`
}
type AvatarContext struct {
	Owner string      `json:"owner"`
	Shape string      `json:"shape"`
	Size  *AvatarSize `json:"size,omitempty"`
}
type AvatarSize struct {
	Kind   string             `json:"kind"`
	Number *float64           `json:"number,omitempty"`
	Preset *string            `json:"preset,omitempty"`
	Values map[string]float64 `json:"values,omitempty"`
}
type BackTopConfig struct {
	ChildRef         bool             `json:"childRef"`
	Duration         float64          `json:"duration"`
	Events           []DOMListener    `json:"events"`
	HashClass        string           `json:"hashClass"`
	IconPrefix       string           `json:"iconPrefix"`
	OnClick          *Binding         `json:"onClick,omitempty"`
	RootPrefix       string           `json:"rootPrefix"`
	Semantics        []SemanticState  `json:"semantics"`
	Target           *ContainerTarget `json:"target,omitempty"`
	VisibilityHeight float64          `json:"visibilityHeight"`
	Warnings         []DevWarning     `json:"warnings"`
	ZeroRuntime      bool             `json:"zeroRuntime"`
}
type BadgeConfig struct {
	AntPrefix     string            `json:"antPrefix"`
	Binding       *ValueBinding     `json:"binding,omitempty"`
	Color         *string           `json:"color,omitempty"`
	Count         BadgeValue        `json:"count"`
	CustomRoot    bool              `json:"customRoot"`
	CustomStyle   map[string]string `json:"customStyle"`
	Dot           bool              `json:"dot"`
	DotBinding    *ValueBinding     `json:"dotBinding,omitempty"`
	Events        []DOMListener     `json:"events"`
	HasChildren   bool              `json:"hasChildren"`
	IconPrefix    string            `json:"iconPrefix"`
	Kind          string            `json:"kind"`
	OverflowCount float64           `json:"overflowCount"`
	Placement     string            `json:"placement"`
	ScrollPrefix  string            `json:"scrollPrefix"`
	Semantics     []SemanticState   `json:"semantics"`
	ShowZero      bool              `json:"showZero"`
	Size          string            `json:"size"`
	Status        *string           `json:"status,omitempty"`
	Text          BadgeValue        `json:"text"`
	TextBinding   *ValueBinding     `json:"textBinding,omitempty"`
	Title         BadgeValue        `json:"title"`
	Warnings      []DevWarning      `json:"warnings"`
	ZeroBinding   *ValueBinding     `json:"zeroBinding,omitempty"`
}
type BadgeValue struct {
	Boolean *bool    `json:"boolean,omitempty"`
	Kind    string   `json:"kind"`
	Number  *float64 `json:"number,omitempty"`
	Text    *string  `json:"text,omitempty"`
}
type Binding struct {
	Commands []Command `json:"commands"`
	Kind     string    `json:"kind"`
	Path     *string   `json:"path,omitempty"`
	Schema   *string   `json:"schema,omitempty"`
	Targets  []string  `json:"targets,omitempty"`
}
type BorderBeamConfig struct {
	CallerClass string          `json:"callerClass"`
	FixedInsets []int           `json:"fixedInsets,omitempty"`
	HashClass   string          `json:"hashClass"`
	Inset       *string         `json:"inset,omitempty"`
	Prefix      string          `json:"prefix"`
	RootPrefix  string          `json:"rootPrefix"`
	Semantics   []SemanticState `json:"semantics"`
	SingleChild bool            `json:"singleChild"`
	Warnings    []DevWarning    `json:"warnings,omitempty"`
	ZeroRuntime bool            `json:"zeroRuntime"`
}
type BreadcrumbConfig struct {
	Events      []DOMListener      `json:"events"`
	HashClass   string             `json:"hashClass"`
	IconPrefix  string             `json:"iconPrefix"`
	RootPrefix  string             `json:"rootPrefix"`
	Rtl         bool               `json:"rtl"`
	Semantics   []SemanticState    `json:"semantics"`
	Targets     []BreadcrumbTarget `json:"targets"`
	Warnings    []DevWarning       `json:"warnings"`
	ZeroRuntime bool               `json:"zeroRuntime"`
}
type BreadcrumbDefaults struct {
	DropdownIcon *ContentNode     `json:"dropdownIcon,omitempty"`
	Semantic     SemanticDefaults `json:"semantic"`
	Separator    *ContentNode     `json:"separator,omitempty"`
}
type BreadcrumbTarget struct {
	Events []DOMListener `json:"events"`
	Id     string        `json:"id"`
}
type ButtonConfig struct {
	CompactStyle      *bool                    `json:"compactStyle,omitempty"`
	Delay             int                      `json:"delay"`
	Disabled          bool                     `json:"disabled"`
	DisabledWhen      *Condition               `json:"disabledWhen,omitempty"`
	Events            []DOMListener            `json:"events"`
	Href              *string                  `json:"href,omitempty"`
	Loading           bool                     `json:"loading"`
	LoadingWhen       *Condition               `json:"loadingWhen,omitempty"`
	OnClick           *Binding                 `json:"onClick,omitempty"`
	SearchAppearances []ButtonSearchAppearance `json:"searchAppearances,omitempty"`
	SearchVariants    []string                 `json:"searchVariants,omitempty"`
	Semantics         []SemanticState          `json:"semantics,omitempty"`
	TransientDisabled *bool                    `json:"transientDisabled,omitempty"`
	TransientLoading  bool                     `json:"transientLoading"`
}
type ButtonDefaults struct {
	AutoInsertSpace *bool            `json:"autoInsertSpace,omitempty"`
	Color           string           `json:"color"`
	LoadingIcon     *ContentNode     `json:"loadingIcon,omitempty"`
	Semantic        SemanticDefaults `json:"semantic"`
	Shape           string           `json:"shape"`
	Variant         string           `json:"variant"`
}
type ButtonSearchAppearance struct {
	Color         string `json:"color"`
	SearchVariant string `json:"searchVariant"`
	Variant       string `json:"variant"`
}
type CSSVarConfig struct {
	Key    *string `json:"key,omitempty"`
	Prefix *string `json:"prefix,omitempty"`
}
type CalendarCellSource struct {
	Full   bool   `json:"full"`
	Key    string `json:"key"`
	Mode   string `json:"mode"`
	Source string `json:"source"`
}
type CalendarConfig struct {
	Binding        *ValueBinding          `json:"binding,omitempty"`
	CallerClass    string                 `json:"callerClass"`
	Cells          []CalendarCellSource   `json:"cells"`
	Clock          DateClock              `json:"clock"`
	ClockValue     *bool                  `json:"clockValue,omitempty"`
	Controlled     bool                   `json:"controlled"`
	CustomHeader   bool                   `json:"customHeader"`
	DisabledDate   *Expression            `json:"disabledDate,omitempty"`
	DisabledDates  []CalendarDisabledDate `json:"disabledDates,omitempty"`
	Fullscreen     bool                   `json:"fullscreen"`
	HashClass      string                 `json:"hashClass"`
	IconPrefix     string                 `json:"iconPrefix"`
	Locale         LocaleSpec             `json:"locale"`
	Mode           string                 `json:"mode"`
	ModeBinding    *ValueBinding          `json:"modeBinding,omitempty"`
	ModeControlled bool                   `json:"modeControlled"`
	Now            DateValue              `json:"now"`
	OnChange       *Binding               `json:"onChange,omitempty"`
	OnPanelChange  *Binding               `json:"onPanelChange,omitempty"`
	OnSelect       *Binding               `json:"onSelect,omitempty"`
	Renderer       *CalendarRenderer      `json:"renderer,omitempty"`
	RootClass      string                 `json:"rootClass"`
	RootPrefix     string                 `json:"rootPrefix"`
	Rtl            bool                   `json:"rtl"`
	Semantics      []SemanticState        `json:"semantics"`
	ShowWeek       bool                   `json:"showWeek"`
	ValidRange     []DateValue            `json:"validRange,omitempty"`
	Value          DateValue              `json:"value"`
	ZeroRuntime    bool                   `json:"zeroRuntime"`
}
type CalendarControl struct {
	Action string     `json:"action"`
	Mode   *string    `json:"mode,omitempty"`
	Value  *DateValue `json:"value,omitempty"`
}
type CalendarDisabledDate struct {
	Disabled bool      `json:"disabled"`
	Value    DateValue `json:"value"`
}
type CalendarRenderer struct {
	Bank         string  `json:"bank"`
	Binding      Binding `json:"binding"`
	DisabledDate *bool   `json:"disabledDate,omitempty"`
	Version      string  `json:"version"`
}
type CardConfig struct {
	ActionCount   int             `json:"actionCount"`
	Events        []DOMListener   `json:"events"`
	IconPrefix    string          `json:"iconPrefix"`
	Kind          string          `json:"kind"`
	RootPrefix    string          `json:"rootPrefix"`
	Semantics     []SemanticState `json:"semantics"`
	Variant       *string         `json:"variant,omitempty"`
	VariantSource *VariantSource  `json:"variantSource,omitempty"`
	Warnings      []DevWarning    `json:"warnings"`
}
type CardDefaults struct {
	Semantic SemanticDefaults `json:"semantic"`
	Variant  string           `json:"variant"`
}
type CarouselBreakpoint struct {
	Arrows         *bool    `json:"arrows,omitempty"`
	CenterMode     *bool    `json:"centerMode,omitempty"`
	CenterPadding  *string  `json:"centerPadding,omitempty"`
	Dots           *bool    `json:"dots,omitempty"`
	Infinite       *bool    `json:"infinite,omitempty"`
	MaxWidth       float64  `json:"maxWidth"`
	SlidesToScroll *float64 `json:"slidesToScroll,omitempty"`
	SlidesToShow   *float64 `json:"slidesToShow,omitempty"`
	Unslick        *bool    `json:"unslick,omitempty"`
}
type CarouselConfig struct {
	AsNavFor            *string              `json:"asNavFor,omitempty"`
	CallerClass         string               `json:"callerClass"`
	DotDuration         bool                 `json:"dotDuration"`
	DotPlacement        string               `json:"dotPlacement"`
	DotPlacementBinding *ValueBinding        `json:"dotPlacementBinding,omitempty"`
	Dots                bool                 `json:"dots"`
	DotsClass           string               `json:"dotsClass"`
	Events              []DOMListener        `json:"events"`
	HashClass           string               `json:"hashClass"`
	InnerStyle          SemanticStyle        `json:"innerStyle"`
	NextLabel           string               `json:"nextLabel"`
	OnAfterChange       *Binding             `json:"onAfterChange,omitempty"`
	OnBeforeChange      *Binding             `json:"onBeforeChange,omitempty"`
	OnEdge              *Binding             `json:"onEdge,omitempty"`
	OnInit              *Binding             `json:"onInit,omitempty"`
	OnLazyLoad          *Binding             `json:"onLazyLoad,omitempty"`
	OnLazyLoadError     *Binding             `json:"onLazyLoadError,omitempty"`
	OnReInit            *Binding             `json:"onReInit,omitempty"`
	OnSwipe             *Binding             `json:"onSwipe,omitempty"`
	OnSwipeEnd          *Binding             `json:"onSwipeEnd,omitempty"`
	PrevLabel           string               `json:"prevLabel"`
	Responsive          []CarouselBreakpoint `json:"responsive,omitempty"`
	RootClass           string               `json:"rootClass"`
	RootPrefix          string               `json:"rootPrefix"`
	Settings            CarouselSettings     `json:"settings"`
	Slides              []CarouselSlide      `json:"slides"`
	Warnings            []DevWarning         `json:"warnings,omitempty"`
	ZeroRuntime         bool                 `json:"zeroRuntime"`
}
type CarouselControl struct {
	Action      string   `json:"action"`
	DontAnimate *bool    `json:"dontAnimate,omitempty"`
	PlayType    *string  `json:"playType,omitempty"`
	Slide       *float64 `json:"slide,omitempty"`
}
type CarouselSettings struct {
	Accessibility    bool    `json:"accessibility"`
	AdaptiveHeight   bool    `json:"adaptiveHeight"`
	Arrows           bool    `json:"arrows"`
	Autoplay         bool    `json:"autoplay"`
	AutoplaySpeed    float64 `json:"autoplaySpeed"`
	CenterMode       *bool   `json:"centerMode,omitempty"`
	CenterPadding    *string `json:"centerPadding,omitempty"`
	CssEase          string  `json:"cssEase"`
	Draggable        bool    `json:"draggable"`
	Easing           string  `json:"easing"`
	EdgeFriction     float64 `json:"edgeFriction"`
	Fade             bool    `json:"fade"`
	FocusOnSelect    bool    `json:"focusOnSelect"`
	Infinite         bool    `json:"infinite"`
	InitialSlide     float64 `json:"initialSlide"`
	LazyLoad         *string `json:"lazyLoad,omitempty"`
	PauseOnDotsHover bool    `json:"pauseOnDotsHover"`
	PauseOnFocus     bool    `json:"pauseOnFocus"`
	PauseOnHover     bool    `json:"pauseOnHover"`
	Rows             *int    `json:"rows,omitempty"`
	Rtl              bool    `json:"rtl"`
	SlidesPerRow     *int    `json:"slidesPerRow,omitempty"`
	SlidesToScroll   float64 `json:"slidesToScroll"`
	SlidesToShow     float64 `json:"slidesToShow"`
	Speed            float64 `json:"speed"`
	Swipe            bool    `json:"swipe"`
	SwipeToSlide     bool    `json:"swipeToSlide"`
	TouchMove        bool    `json:"touchMove"`
	TouchThreshold   float64 `json:"touchThreshold"`
	UseCSS           bool    `json:"useCSS"`
	UseTransform     bool    `json:"useTransform"`
	VariableWidth    *bool   `json:"variableWidth,omitempty"`
	Vertical         bool    `json:"vertical"`
	VerticalSwiping  bool    `json:"verticalSwiping"`
	WaitForAnimate   bool    `json:"waitForAnimate"`
}
type CarouselSlide struct {
	Key    string         `json:"key"`
	Source string         `json:"source"`
	Style  *SemanticStyle `json:"style,omitempty"`
	Width  *float64       `json:"width,omitempty"`
}
type CascaderConfig struct {
	BaseRoot              string             `json:"baseRoot"`
	Binding               *ValueBinding      `json:"binding,omitempty"`
	CallerClass           string             `json:"callerClass"`
	ChangeOnSelect        bool               `json:"changeOnSelect"`
	CheckStrictly         *bool              `json:"checkStrictly,omitempty"`
	Controlled            bool               `json:"controlled"`
	DefaultOpen           *bool              `json:"defaultOpen,omitempty"`
	DefaultValue          json.RawMessage    `json:"defaultValue,omitempty"`
	Disabled              bool               `json:"disabled"`
	DisabledWhen          *Condition         `json:"disabledWhen,omitempty"`
	ExpandTrigger         string             `json:"expandTrigger"`
	FieldNames            CascaderFieldNames `json:"fieldNames"`
	HashClass             string             `json:"hashClass"`
	IconPrefix            string             `json:"iconPrefix"`
	LoadData              *Binding           `json:"loadData,omitempty"`
	Multiple              bool               `json:"multiple"`
	NotFoundContent       json.RawMessage    `json:"notFoundContent,omitempty"`
	OnChange              *Binding           `json:"onChange,omitempty"`
	OnClear               *Binding           `json:"onClear,omitempty"`
	OnOpenChange          *Binding           `json:"onOpenChange,omitempty"`
	OnSearch              *Binding           `json:"onSearch,omitempty"`
	Open                  *bool              `json:"open,omitempty"`
	OpenBinding           *ValueBinding      `json:"openBinding,omitempty"`
	OpenControlled        bool               `json:"openControlled"`
	Options               []json.RawMessage  `json:"options"`
	Panel                 bool               `json:"panel"`
	PopupMatchSelectWidth json.RawMessage    `json:"popupMatchSelectWidth,omitempty"`
	PopupStyle            map[string]string  `json:"popupStyle,omitempty"`
	Prefix                string             `json:"prefix"`
	RenderContext         json.RawMessage    `json:"renderContext,omitempty"`
	RenderRest            *bool              `json:"renderRest,omitempty"`
	RenderState           json.RawMessage    `json:"renderState,omitempty"`
	Renderer              *CascaderRenderer  `json:"renderer,omitempty"`
	RootClass             string             `json:"rootClass"`
	RootPrefix            string             `json:"rootPrefix"`
	Rtl                   bool               `json:"rtl"`
	Search                CascaderSearch     `json:"search"`
	SearchBinding         *ValueBinding      `json:"searchBinding,omitempty"`
	SearchControlled      bool               `json:"searchControlled"`
	SearchValue           *string            `json:"searchValue,omitempty"`
	SelectPrefix          string             `json:"selectPrefix"`
	Semantics             []SemanticState    `json:"semantics"`
	ShowCheckedStrategy   string             `json:"showCheckedStrategy"`
	Sources               []CascaderSource   `json:"sources"`
	Value                 json.RawMessage    `json:"value,omitempty"`
	ValueCodec            Codec              `json:"valueCodec"`
	ZeroRuntime           bool               `json:"zeroRuntime"`
}
type CascaderDefaults struct {
	AllowClear  *SelectClearSpec `json:"allowClear,omitempty"`
	ClearIcon   *ContentNode     `json:"clearIcon,omitempty"`
	ExpandIcon  *ContentNode     `json:"expandIcon,omitempty"`
	LoadingIcon *ContentNode     `json:"loadingIcon,omitempty"`
	RemoveIcon  *ContentNode     `json:"removeIcon,omitempty"`
	SearchIcon  *ContentNode     `json:"searchIcon,omitempty"`
	Semantic    SemanticDefaults `json:"semantic"`
	SuffixIcon  *ContentNode     `json:"suffixIcon,omitempty"`
	Variant     string           `json:"variant"`
}
type CascaderFieldNames struct {
	Children string `json:"children"`
	Label    string `json:"label"`
	Value    string `json:"value"`
}
type CascaderRenderer struct {
	Bank    string  `json:"bank"`
	Binding Binding `json:"binding"`
	Version string  `json:"version"`
}
type CascaderSearch struct {
	AutoClearSearchValue *bool           `json:"autoClearSearchValue,omitempty"`
	Enabled              bool            `json:"enabled"`
	Filter               *Expression     `json:"filter,omitempty"`
	Limit                json.RawMessage `json:"limit,omitempty"`
	MatchInputWidth      *bool           `json:"matchInputWidth,omitempty"`
	Sort                 *Expression     `json:"sort,omitempty"`
}
type CascaderSource struct {
	Key    string `json:"key"`
	Part   string `json:"part"`
	Source string `json:"source"`
}
type CheckboxConfig struct {
	Binding           *ValueBinding   `json:"binding,omitempty"`
	Checked           bool            `json:"checked"`
	Controlled        bool            `json:"controlled"`
	Disabled          bool            `json:"disabled"`
	DisabledWhen      *Condition      `json:"disabledWhen,omitempty"`
	Events            []DOMListener   `json:"events,omitempty"`
	Indeterminate     bool            `json:"indeterminate"`
	IndeterminateWhen *Condition      `json:"indeterminateWhen,omitempty"`
	OnChange          *Binding        `json:"onChange,omitempty"`
	Semantics         []SemanticState `json:"semantics,omitempty"`
}
type CheckboxGroupConfig struct {
	Binding    *ValueBinding     `json:"binding,omitempty"`
	Controlled bool              `json:"controlled"`
	Disabled   bool              `json:"disabled"`
	Item       Codec             `json:"item"`
	OnChange   *Binding          `json:"onChange,omitempty"`
	Semantics  []SemanticState   `json:"semantics,omitempty"`
	Value      []json.RawMessage `json:"value"`
}
type CheckboxGroupOption struct {
	Disabled      bool            `json:"disabled"`
	Events        []DOMListener   `json:"events,omitempty"`
	Indeterminate bool            `json:"indeterminate"`
	OnChange      *Binding        `json:"onChange,omitempty"`
	Semantics     []SemanticState `json:"semantics,omitempty"`
	Value         json.RawMessage `json:"value"`
}
type Codec struct {
	Additional *Codec           `json:"additional,omitempty"`
	Format     *string          `json:"format,omitempty"`
	Items      *Codec           `json:"items,omitempty"`
	Kind       string           `json:"kind"`
	Length     *int             `json:"length,omitempty"`
	Nullable   *bool            `json:"nullable,omitempty"`
	Properties map[string]Codec `json:"properties,omitempty"`
	Required   []string         `json:"required,omitempty"`
}
type CollapseConfig struct {
	Accordion         bool            `json:"accordion"`
	ActiveKeys        []string        `json:"activeKeys"`
	Binding           *ValueBinding   `json:"binding,omitempty"`
	Controlled        bool            `json:"controlled"`
	DefaultActiveKeys []string        `json:"defaultActiveKeys"`
	Events            []DOMListener   `json:"events"`
	HashClass         string          `json:"hashClass"`
	Items             []CollapseItem  `json:"items"`
	OnChange          *Binding        `json:"onChange,omitempty"`
	RootPrefix        string          `json:"rootPrefix"`
	Rtl               bool            `json:"rtl"`
	Semantics         []SemanticState `json:"semantics"`
	ValueCodec        *Codec          `json:"valueCodec,omitempty"`
	Warnings          []DevWarning    `json:"warnings"`
	ZeroRuntime       bool            `json:"zeroRuntime"`
}
type CollapseDefaults struct {
	ExpandIcon *ContentRef      `json:"expandIcon,omitempty"`
	Semantic   SemanticDefaults `json:"semantic"`
}
type CollapseItem struct {
	Collapsible string        `json:"collapsible"`
	CustomIcon  bool          `json:"customIcon"`
	Destroy     bool          `json:"destroy"`
	Events      []DOMListener `json:"events"`
	ForceRender bool          `json:"forceRender"`
	HasExtra    bool          `json:"hasExtra"`
	Key         string        `json:"key"`
	Legacy      bool          `json:"legacy"`
	OnItemClick *Binding      `json:"onItemClick,omitempty"`
	ShowArrow   bool          `json:"showArrow"`
}
type ColorPickerConfig struct {
	AllowClear       bool                       `json:"allowClear"`
	Background       string                     `json:"background"`
	Binding          *ValueBinding              `json:"binding,omitempty"`
	CallerClass      string                     `json:"callerClass"`
	Controlled       bool                       `json:"controlled"`
	DefaultFormat    ComputedValue              `json:"defaultFormat"`
	DefaultValue     ComputedValue              `json:"defaultValue"`
	DestroyOnHidden  bool                       `json:"destroyOnHidden"`
	Disabled         bool                       `json:"disabled"`
	DisabledAlpha    bool                       `json:"disabledAlpha"`
	DisabledFormat   bool                       `json:"disabledFormat"`
	DisabledWhen     *Condition                 `json:"disabledWhen,omitempty"`
	Format           ComputedValue              `json:"format"`
	FormatControlled bool                       `json:"formatControlled"`
	HashClass        string                     `json:"hashClass"`
	IconPrefix       string                     `json:"iconPrefix"`
	Locale           map[string]json.RawMessage `json:"locale"`
	Mode             []string                   `json:"mode"`
	OnChange         *Binding                   `json:"onChange,omitempty"`
	OnChangeComplete *Binding                   `json:"onChangeComplete,omitempty"`
	OnClear          *Binding                   `json:"onClear,omitempty"`
	OnFormatChange   *Binding                   `json:"onFormatChange,omitempty"`
	OnOpenChange     *Binding                   `json:"onOpenChange,omitempty"`
	Open             bool                       `json:"open"`
	OpenBinding      *ValueBinding              `json:"openBinding,omitempty"`
	OpenControlled   bool                       `json:"openControlled"`
	PopoverId        string                     `json:"popoverId"`
	Prefix           string                     `json:"prefix"`
	Presets          *[]ColorPickerPreset       `json:"presets,omitempty"`
	RenderContext    json.RawMessage            `json:"renderContext,omitempty"`
	RenderState      json.RawMessage            `json:"renderState,omitempty"`
	Renderer         *ColorPickerRenderer       `json:"renderer,omitempty"`
	RootClass        string                     `json:"rootClass"`
	RootPrefix       string                     `json:"rootPrefix"`
	Rtl              bool                       `json:"rtl"`
	Semantics        []SemanticState            `json:"semantics"`
	ShowText         bool                       `json:"showText"`
	Size             string                     `json:"size"`
	TriggerId        string                     `json:"triggerId"`
	Value            ComputedValue              `json:"value"`
	ValueCodec       Codec                      `json:"valueCodec"`
	Warnings         []DevWarning               `json:"warnings,omitempty"`
	ZeroRuntime      bool                       `json:"zeroRuntime"`
}
type ColorPickerDefaults struct {
	Arrow         *bool            `json:"arrow,omitempty"`
	PointAtCenter *bool            `json:"pointAtCenter,omitempty"`
	Semantic      SemanticDefaults `json:"semantic"`
}
type ColorPickerPreset struct {
	Colors      []ComputedValue `json:"colors"`
	DefaultOpen *bool           `json:"defaultOpen,omitempty"`
	Key         json.RawMessage `json:"key"`
	LabelSource string          `json:"labelSource"`
}
type ColorPickerRenderer struct {
	Bank    string  `json:"bank"`
	Binding Binding `json:"binding"`
	Version string  `json:"version"`
}
type Command struct {
	Data   json.RawMessage `json:"data"`
	Target string          `json:"target"`
	Type   string          `json:"type"`
}
type CompactContext struct {
	First       bool   `json:"first"`
	Last        bool   `json:"last"`
	Orientation string `json:"orientation"`
	Size        string `json:"size"`
}
type ComponentAlgorithm struct {
	Mode  string   `json:"mode"`
	Names []string `json:"names"`
}
type ComponentThemeSpec struct {
	Algorithm *ComponentAlgorithm        `json:"algorithm,omitempty"`
	Token     map[string]json.RawMessage `json:"token,omitempty"`
}
type ComputedArray struct {
	Items  map[string]ComputedValue `json:"items"`
	Length int                      `json:"length"`
}
type ComputedObject struct {
	Fields map[string]ComputedValue `json:"fields"`
}
type ComputedValue struct {
	Array  *ComputedArray  `json:"array,omitempty"`
	Kind   string          `json:"kind"`
	Number *string         `json:"number,omitempty"`
	Object *ComputedObject `json:"object,omitempty"`
	Scalar json.RawMessage `json:"scalar,omitempty"`
}
type Condition struct {
	Args  []Condition     `json:"args,omitempty"`
	Model *string         `json:"model,omitempty"`
	Op    string          `json:"op"`
	Value json.RawMessage `json:"value,omitempty"`
}
type ConfigEmptyContent struct {
	Component string      `json:"component"`
	Content   ContentNode `json:"content"`
}
type ConfigResolved struct {
	Affix                 *LayoutDefaults           `json:"affix,omitempty"`
	Alert                 *AlertDefaults            `json:"alert,omitempty"`
	Anchor                *SemanticDefaults         `json:"anchor,omitempty"`
	App                   *AppDefaults              `json:"app,omitempty"`
	AutoComplete          *AutoCompleteDefaults     `json:"autoComplete,omitempty"`
	Avatar                *LayoutDefaults           `json:"avatar,omitempty"`
	Badge                 *SemanticDefaults         `json:"badge,omitempty"`
	BorderBeam            *SemanticDefaults         `json:"borderBeam,omitempty"`
	Breadcrumb            *BreadcrumbDefaults       `json:"breadcrumb,omitempty"`
	Button                *ButtonDefaults           `json:"button,omitempty"`
	Calendar              *SemanticDefaults         `json:"calendar,omitempty"`
	Card                  *CardDefaults             `json:"card,omitempty"`
	CardMeta              *SemanticDefaults         `json:"cardMeta,omitempty"`
	Carousel              *LayoutDefaults           `json:"carousel,omitempty"`
	Cascader              *CascaderDefaults         `json:"cascader,omitempty"`
	Checkbox              *SemanticDefaults         `json:"checkbox,omitempty"`
	Collapse              *CollapseDefaults         `json:"collapse,omitempty"`
	ColorPicker           *ColorPickerDefaults      `json:"colorPicker,omitempty"`
	DatePicker            *DatePickerDefaults       `json:"datePicker,omitempty"`
	Descriptions          *SemanticDefaults         `json:"descriptions,omitempty"`
	Direction             string                    `json:"direction"`
	Disabled              bool                      `json:"disabled"`
	Divider               *SemanticDefaults         `json:"divider,omitempty"`
	DividerVariant        *string                   `json:"dividerVariant,omitempty"`
	Drawer                *DrawerDefaults           `json:"drawer,omitempty"`
	Dropdown              *SemanticDefaults         `json:"dropdown,omitempty"`
	Empty                 *EmptyDefaults            `json:"empty,omitempty"`
	Flex                  *FlexDefaults             `json:"flex,omitempty"`
	FloatButton           *FloatButtonDefaults      `json:"floatButton,omitempty"`
	FloatButtonGroup      *FloatButtonGroupDefaults `json:"floatButtonGroup,omitempty"`
	FormMessages          *FormMessages             `json:"formMessages,omitempty"`
	FormPresentation      *FormPresentationDefaults `json:"formPresentation,omitempty"`
	FormProvider          *string                   `json:"formProvider,omitempty"`
	FormScroll            *FormScroll               `json:"formScroll,omitempty"`
	IconPrefixCls         string                    `json:"iconPrefixCls"`
	Image                 *ImageDefaults            `json:"image,omitempty"`
	Input                 *InputDefaults            `json:"input,omitempty"`
	InputNumber           *InputNumberDefaults      `json:"inputNumber,omitempty"`
	InputPassword         *InputPasswordDefaults    `json:"inputPassword,omitempty"`
	InputSearch           *InputSearchDefaults      `json:"inputSearch,omitempty"`
	Layout                *LayoutDefaults           `json:"layout,omitempty"`
	List                  *ListDefaults             `json:"list,omitempty"`
	Listy                 *SemanticDefaults         `json:"listy,omitempty"`
	Locale                LocaleSpec                `json:"locale"`
	Masonry               *SemanticDefaults         `json:"masonry,omitempty"`
	Mentions              *MentionsDefaults         `json:"mentions,omitempty"`
	Menu                  *MenuDefaults             `json:"menu,omitempty"`
	Message               *SemanticDefaults         `json:"message,omitempty"`
	Modal                 *ModalDefaults            `json:"modal,omitempty"`
	Notification          *NotificationDefaults     `json:"notification,omitempty"`
	Otp                   *OTPDefaults              `json:"otp,omitempty"`
	Pagination            *PaginationDefaults       `json:"pagination,omitempty"`
	Popconfirm            *PopconfirmDefaults       `json:"popconfirm,omitempty"`
	Popover               *PopoverDefaults          `json:"popover,omitempty"`
	PopupContainer        *string                   `json:"popupContainer,omitempty"`
	PopupMatchSelectWidth json.RawMessage           `json:"popupMatchSelectWidth,omitempty"`
	PopupOverflow         *string                   `json:"popupOverflow,omitempty"`
	PrefixCls             string                    `json:"prefixCls"`
	Progress              *SemanticDefaults         `json:"progress,omitempty"`
	Qrcode                *SemanticDefaults         `json:"qrcode,omitempty"`
	Radio                 *SemanticDefaults         `json:"radio,omitempty"`
	RangePicker           *RangePickerDefaults      `json:"rangePicker,omitempty"`
	Rate                  *SemanticDefaults         `json:"rate,omitempty"`
	RenderEmpty           *[]ConfigEmptyContent     `json:"renderEmpty,omitempty"`
	RenderMode            *string                   `json:"renderMode,omitempty"`
	Result                *SemanticDefaults         `json:"result,omitempty"`
	Ribbon                *SemanticDefaults         `json:"ribbon,omitempty"`
	Segmented             *SemanticDefaults         `json:"segmented,omitempty"`
	Select                *SelectDefaults           `json:"select,omitempty"`
	Size                  string                    `json:"size"`
	Skeleton              *SemanticDefaults         `json:"skeleton,omitempty"`
	Slider                *SemanticDefaults         `json:"slider,omitempty"`
	Space                 *SpaceDefaults            `json:"space,omitempty"`
	Spin                  *SpinDefaults             `json:"spin,omitempty"`
	Splitter              *SemanticDefaults         `json:"splitter,omitempty"`
	Statistic             *SemanticDefaults         `json:"statistic,omitempty"`
	Steps                 *SemanticDefaults         `json:"steps,omitempty"`
	StepsVariant          *string                   `json:"stepsVariant,omitempty"`
	Switch                *SemanticDefaults         `json:"switch,omitempty"`
	Table                 *TableDefaults            `json:"table,omitempty"`
	Tabs                  *TabsDefaults             `json:"tabs,omitempty"`
	Tag                   *TagDefaults              `json:"tag,omitempty"`
	TargetContainer       *ContainerTarget          `json:"targetContainer,omitempty"`
	TextArea              *InputDefaults            `json:"textArea,omitempty"`
	TimePicker            *DatePickerDefaults       `json:"timePicker,omitempty"`
	Timeline              *SemanticDefaults         `json:"timeline,omitempty"`
	TimelineVariant       *string                   `json:"timelineVariant,omitempty"`
	Tooltip               *TooltipDefaults          `json:"tooltip,omitempty"`
	Tour                  *TourDefaults             `json:"tour,omitempty"`
	Transfer              *TransferDefaults         `json:"transfer,omitempty"`
	Tree                  *SemanticDefaults         `json:"tree,omitempty"`
	TreeSelect            *TreeSelectDefaults       `json:"treeSelect,omitempty"`
	Typography            *SemanticDefaults         `json:"typography,omitempty"`
	Upload                *UploadDefaults           `json:"upload,omitempty"`
	Variant               *string                   `json:"variant,omitempty"`
	Virtual               *bool                     `json:"virtual,omitempty"`
	Warning               *WarningConfig            `json:"warning,omitempty"`
	Watermark             *SemanticDefaults         `json:"watermark,omitempty"`
	Wave                  *WaveConfig               `json:"wave,omitempty"`
}
type ConfigSpec struct {
	Affix                 *LayoutDefaults           `json:"affix,omitempty"`
	Alert                 *AlertDefaults            `json:"alert,omitempty"`
	Anchor                *SemanticDefaults         `json:"anchor,omitempty"`
	App                   *AppDefaults              `json:"app,omitempty"`
	AutoComplete          *AutoCompleteDefaults     `json:"autoComplete,omitempty"`
	Avatar                *LayoutDefaults           `json:"avatar,omitempty"`
	Badge                 *SemanticDefaults         `json:"badge,omitempty"`
	BorderBeam            *SemanticDefaults         `json:"borderBeam,omitempty"`
	Breadcrumb            *BreadcrumbDefaults       `json:"breadcrumb,omitempty"`
	Button                *ButtonDefaults           `json:"button,omitempty"`
	Calendar              *SemanticDefaults         `json:"calendar,omitempty"`
	Card                  *CardDefaults             `json:"card,omitempty"`
	CardMeta              *SemanticDefaults         `json:"cardMeta,omitempty"`
	Carousel              *LayoutDefaults           `json:"carousel,omitempty"`
	Cascader              *CascaderDefaults         `json:"cascader,omitempty"`
	Checkbox              *SemanticDefaults         `json:"checkbox,omitempty"`
	Collapse              *CollapseDefaults         `json:"collapse,omitempty"`
	ColorPicker           *ColorPickerDefaults      `json:"colorPicker,omitempty"`
	DatePicker            *DatePickerDefaults       `json:"datePicker,omitempty"`
	Descriptions          *SemanticDefaults         `json:"descriptions,omitempty"`
	Direction             *string                   `json:"direction,omitempty"`
	Disabled              *bool                     `json:"disabled,omitempty"`
	Divider               *SemanticDefaults         `json:"divider,omitempty"`
	DividerVariant        *string                   `json:"dividerVariant,omitempty"`
	Drawer                *DrawerDefaults           `json:"drawer,omitempty"`
	Dropdown              *SemanticDefaults         `json:"dropdown,omitempty"`
	Empty                 *EmptyDefaults            `json:"empty,omitempty"`
	Flex                  *FlexDefaults             `json:"flex,omitempty"`
	FloatButton           *FloatButtonDefaults      `json:"floatButton,omitempty"`
	FloatButtonGroup      *FloatButtonGroupDefaults `json:"floatButtonGroup,omitempty"`
	FormMessages          *FormMessages             `json:"formMessages,omitempty"`
	FormPresentation      *FormPresentationDefaults `json:"formPresentation,omitempty"`
	FormProvider          *string                   `json:"formProvider,omitempty"`
	FormScroll            *FormScroll               `json:"formScroll,omitempty"`
	IconPrefixCls         *string                   `json:"iconPrefixCls,omitempty"`
	Image                 *ImageDefaults            `json:"image,omitempty"`
	Input                 *InputDefaults            `json:"input,omitempty"`
	InputNumber           *InputNumberDefaults      `json:"inputNumber,omitempty"`
	InputPassword         *InputPasswordDefaults    `json:"inputPassword,omitempty"`
	InputSearch           *InputSearchDefaults      `json:"inputSearch,omitempty"`
	Layout                *LayoutDefaults           `json:"layout,omitempty"`
	List                  *ListDefaults             `json:"list,omitempty"`
	Listy                 *SemanticDefaults         `json:"listy,omitempty"`
	Locale                *LocaleSpec               `json:"locale,omitempty"`
	Masonry               *SemanticDefaults         `json:"masonry,omitempty"`
	Mentions              *MentionsDefaults         `json:"mentions,omitempty"`
	Menu                  *MenuDefaults             `json:"menu,omitempty"`
	Message               *SemanticDefaults         `json:"message,omitempty"`
	Modal                 *ModalDefaults            `json:"modal,omitempty"`
	Notification          *NotificationDefaults     `json:"notification,omitempty"`
	Otp                   *OTPDefaults              `json:"otp,omitempty"`
	Pagination            *PaginationDefaults       `json:"pagination,omitempty"`
	Popconfirm            *PopconfirmDefaults       `json:"popconfirm,omitempty"`
	Popover               *PopoverDefaults          `json:"popover,omitempty"`
	PopupContainer        *string                   `json:"popupContainer,omitempty"`
	PopupMatchSelectWidth json.RawMessage           `json:"popupMatchSelectWidth,omitempty"`
	PopupOverflow         *string                   `json:"popupOverflow,omitempty"`
	PrefixCls             *string                   `json:"prefixCls,omitempty"`
	Progress              *SemanticDefaults         `json:"progress,omitempty"`
	Qrcode                *SemanticDefaults         `json:"qrcode,omitempty"`
	Radio                 *SemanticDefaults         `json:"radio,omitempty"`
	RangePicker           *RangePickerDefaults      `json:"rangePicker,omitempty"`
	Rate                  *SemanticDefaults         `json:"rate,omitempty"`
	RenderEmpty           *[]ConfigEmptyContent     `json:"renderEmpty,omitempty"`
	RenderMode            *string                   `json:"renderMode,omitempty"`
	Result                *SemanticDefaults         `json:"result,omitempty"`
	Ribbon                *SemanticDefaults         `json:"ribbon,omitempty"`
	Segmented             *SemanticDefaults         `json:"segmented,omitempty"`
	Select                *SelectDefaults           `json:"select,omitempty"`
	Size                  *string                   `json:"size,omitempty"`
	Skeleton              *SemanticDefaults         `json:"skeleton,omitempty"`
	Slider                *SemanticDefaults         `json:"slider,omitempty"`
	Space                 *SpaceDefaults            `json:"space,omitempty"`
	Spin                  *SpinDefaults             `json:"spin,omitempty"`
	Splitter              *SemanticDefaults         `json:"splitter,omitempty"`
	Statistic             *SemanticDefaults         `json:"statistic,omitempty"`
	Steps                 *SemanticDefaults         `json:"steps,omitempty"`
	StepsVariant          *string                   `json:"stepsVariant,omitempty"`
	Switch                *SemanticDefaults         `json:"switch,omitempty"`
	Table                 *TableDefaults            `json:"table,omitempty"`
	Tabs                  *TabsDefaults             `json:"tabs,omitempty"`
	Tag                   *TagDefaults              `json:"tag,omitempty"`
	TargetContainer       *ContainerTarget          `json:"targetContainer,omitempty"`
	TextArea              *InputDefaults            `json:"textArea,omitempty"`
	TimePicker            *DatePickerDefaults       `json:"timePicker,omitempty"`
	Timeline              *SemanticDefaults         `json:"timeline,omitempty"`
	TimelineVariant       *string                   `json:"timelineVariant,omitempty"`
	Tooltip               *TooltipDefaults          `json:"tooltip,omitempty"`
	Tour                  *TourDefaults             `json:"tour,omitempty"`
	Transfer              *TransferDefaults         `json:"transfer,omitempty"`
	Tree                  *SemanticDefaults         `json:"tree,omitempty"`
	TreeSelect            *TreeSelectDefaults       `json:"treeSelect,omitempty"`
	Typography            *SemanticDefaults         `json:"typography,omitempty"`
	Upload                *UploadDefaults           `json:"upload,omitempty"`
	Variant               *string                   `json:"variant,omitempty"`
	Virtual               *bool                     `json:"virtual,omitempty"`
	Warning               *WarningConfig            `json:"warning,omitempty"`
	Watermark             *SemanticDefaults         `json:"watermark,omitempty"`
	Wave                  *WaveConfig               `json:"wave,omitempty"`
}
type ContainerTarget struct {
	Id   *string `json:"id,omitempty"`
	Kind string  `json:"kind"`
}
type ContentNode struct {
	Boolean *bool       `json:"boolean,omitempty"`
	Kind    string      `json:"kind"`
	Number  *float64    `json:"number,omitempty"`
	Ref     *ContentRef `json:"ref,omitempty"`
	Text    *string     `json:"text,omitempty"`
}
type ContentRef struct {
	Name     string `json:"name"`
	Registry string `json:"registry"`
}
type ContentRuntime struct {
	Names []string `json:"names"`
	Roots []string `json:"roots,omitempty"`
	Stamp string   `json:"stamp"`
}
type DOMListener struct {
	Binding         Binding `json:"binding"`
	Capture         bool    `json:"capture"`
	Passive         bool    `json:"passive"`
	PreventDefault  bool    `json:"preventDefault"`
	StopPropagation bool    `json:"stopPropagation"`
	Type            string  `json:"type"`
}
type DateCivil struct {
	Day         float64  `json:"day"`
	Hour        *float64 `json:"hour,omitempty"`
	Millisecond *float64 `json:"millisecond,omitempty"`
	Minute      *float64 `json:"minute,omitempty"`
	Month       float64  `json:"month"`
	Second      *float64 `json:"second,omitempty"`
	Year        float64  `json:"year"`
}
type DateClock struct {
	Domain        string  `json:"domain"`
	OffsetSeconds float64 `json:"offsetSeconds"`
	Zone          *string `json:"zone,omitempty"`
}
type DatePickerCellSource struct {
	Key    string `json:"key"`
	Mode   string `json:"mode"`
	Source string `json:"source"`
}
type DatePickerConfig struct {
	ActiveIndex              *float64                      `json:"activeIndex,omitempty"`
	AllowClear               bool                          `json:"allowClear"`
	AllowEmpty               []bool                        `json:"allowEmpty,omitempty"`
	AutoComplete             string                        `json:"autoComplete"`
	AutoFocus                bool                          `json:"autoFocus"`
	Binding                  *ValueBinding                 `json:"binding,omitempty"`
	CallerClass              string                        `json:"callerClass"`
	Cells                    []DatePickerCellSource        `json:"cells"`
	Clock                    DateClock                     `json:"clock"`
	ClockCursors             []bool                        `json:"clockCursors,omitempty"`
	Container                *string                       `json:"container,omitempty"`
	ContainerFallback        *string                       `json:"containerFallback,omitempty"`
	Controlled               bool                          `json:"controlled"`
	DefaultPickerValue       *DateValue                    `json:"defaultPickerValue,omitempty"`
	Disabled                 bool                          `json:"disabled"`
	DisabledDate             *Expression                   `json:"disabledDate,omitempty"`
	DisabledDates            []DatePickerDisabledDate      `json:"disabledDates,omitempty"`
	DisabledPair             []bool                        `json:"disabledPair,omitempty"`
	DisabledWhen             *Condition                    `json:"disabledWhen,omitempty"`
	FormatItems              []DatePickerFormat            `json:"formatItems,omitempty"`
	FormatMask               *bool                         `json:"formatMask,omitempty"`
	Formats                  []string                      `json:"formats"`
	HasFeedback              bool                          `json:"hasFeedback"`
	HashClass                string                        `json:"hashClass"`
	IconPrefix               string                        `json:"iconPrefix"`
	InputReadOnly            bool                          `json:"inputReadOnly"`
	Locale                   LocaleSpec                    `json:"locale"`
	MaxDate                  *DateValue                    `json:"maxDate,omitempty"`
	MaxTagCount              json.RawMessage               `json:"maxTagCount,omitempty"`
	MinDate                  *DateValue                    `json:"minDate,omitempty"`
	Mode                     *string                       `json:"mode,omitempty"`
	ModeBinding              *ValueBinding                 `json:"modeBinding,omitempty"`
	ModeControlled           bool                          `json:"modeControlled"`
	Multiple                 *bool                         `json:"multiple,omitempty"`
	Name                     *string                       `json:"name,omitempty"`
	NeedConfirm              bool                          `json:"needConfirm"`
	Now                      DateValue                     `json:"now"`
	OnBlur                   *Binding                      `json:"onBlur,omitempty"`
	OnCalendarChange         *Binding                      `json:"onCalendarChange,omitempty"`
	OnChange                 *Binding                      `json:"onChange,omitempty"`
	OnClear                  *Binding                      `json:"onClear,omitempty"`
	OnFocus                  *Binding                      `json:"onFocus,omitempty"`
	OnOk                     *Binding                      `json:"onOk,omitempty"`
	OnOpenChange             *Binding                      `json:"onOpenChange,omitempty"`
	OnPanelChange            *Binding                      `json:"onPanelChange,omitempty"`
	OnPickerValueChange      *Binding                      `json:"onPickerValueChange,omitempty"`
	OnSelect                 *Binding                      `json:"onSelect,omitempty"`
	Open                     bool                          `json:"open"`
	OpenBinding              *ValueBinding                 `json:"openBinding,omitempty"`
	OpenControlled           bool                          `json:"openControlled"`
	Order                    *bool                         `json:"order,omitempty"`
	Picker                   string                        `json:"picker"`
	PickerValue              *DateValue                    `json:"pickerValue,omitempty"`
	PickerValueBinding       *ValueBinding                 `json:"pickerValueBinding,omitempty"`
	PickerValueControlled    bool                          `json:"pickerValueControlled"`
	Placeholder              string                        `json:"placeholder"`
	Placement                string                        `json:"placement"`
	PlacementBinding         *ValueBinding                 `json:"placementBinding,omitempty"`
	PrefixCls                string                        `json:"prefixCls"`
	PreserveInvalidOnBlur    bool                          `json:"preserveInvalidOnBlur"`
	Presets                  []DatePickerPreset            `json:"presets,omitempty"`
	PreviewValue             *bool                         `json:"previewValue,omitempty"`
	Range                    *bool                         `json:"range,omitempty"`
	RangeDefaultOpenValues   json.RawMessage               `json:"rangeDefaultOpenValues,omitempty"`
	RangeDefaultPickerValues json.RawMessage               `json:"rangeDefaultPickerValues,omitempty"`
	RangeInputIds            []string                      `json:"rangeInputIds,omitempty"`
	RangeModes               []string                      `json:"rangeModes,omitempty"`
	RangePickerValues        []DateValue                   `json:"rangePickerValues,omitempty"`
	RangePlaceholders        []string                      `json:"rangePlaceholders,omitempty"`
	RangeRenderContext       *DatePickerRangeRenderContext `json:"rangeRenderContext,omitempty"`
	RangeValues              json.RawMessage               `json:"rangeValues,omitempty"`
	Renderer                 *DatePickerRenderer           `json:"renderer,omitempty"`
	Required                 bool                          `json:"required"`
	RootClass                string                        `json:"rootClass"`
	RootPrefix               string                        `json:"rootPrefix"`
	Rtl                      bool                          `json:"rtl"`
	Semantics                []SemanticState               `json:"semantics"`
	ShowNow                  *bool                         `json:"showNow,omitempty"`
	ShowTime                 *DatePickerTimeOptions        `json:"showTime,omitempty"`
	ShowWeek                 *bool                         `json:"showWeek,omitempty"`
	Size                     string                        `json:"size"`
	SizeBinding              *ValueBinding                 `json:"sizeBinding,omitempty"`
	Status                   string                        `json:"status"`
	Tags                     []DatePickerTagSource         `json:"tags,omitempty"`
	Time                     *DatePickerTimeOptions        `json:"time,omitempty"`
	TimeCells                []DatePickerTimeCellSource    `json:"timeCells,omitempty"`
	Value                    *DateValue                    `json:"value,omitempty"`
	ValueKind                string                        `json:"valueKind"`
	ValueKindExplicit        bool                          `json:"valueKindExplicit"`
	ValueOffsetExplicit      bool                          `json:"valueOffsetExplicit"`
	ValueOffsetSeconds       float64                       `json:"valueOffsetSeconds"`
	ValueZone                *string                       `json:"valueZone,omitempty"`
	Values                   json.RawMessage               `json:"values,omitempty"`
	Variant                  string                        `json:"variant"`
	VariantSource            *VariantSource                `json:"variantSource,omitempty"`
	ZeroRuntime              bool                          `json:"zeroRuntime"`
}
type DatePickerControl struct {
	Action        string     `json:"action"`
	Index         *float64   `json:"index,omitempty"`
	Mode          *string    `json:"mode,omitempty"`
	Open          *bool      `json:"open,omitempty"`
	PreventScroll *bool      `json:"preventScroll,omitempty"`
	Value         *DateValue `json:"value,omitempty"`
}
type DatePickerDefaults struct {
	AllowClear *InputClearSpec  `json:"allowClear,omitempty"`
	ClearIcon  *ContentNode     `json:"clearIcon,omitempty"`
	Semantic   SemanticDefaults `json:"semantic"`
	Suffix     *ContentNode     `json:"suffix,omitempty"`
	SuffixIcon *ContentNode     `json:"suffixIcon,omitempty"`
	Variant    string           `json:"variant"`
}
type DatePickerDisabledDate struct {
	Disabled bool       `json:"disabled"`
	From     *DateValue `json:"from,omitempty"`
	Mode     string     `json:"mode"`
	Value    DateValue  `json:"value"`
}
type DatePickerDisabledTime struct {
	Hours        *Expression `json:"hours,omitempty"`
	Milliseconds *Expression `json:"milliseconds,omitempty"`
	Minutes      *Expression `json:"minutes,omitempty"`
	Seconds      *Expression `json:"seconds,omitempty"`
}
type DatePickerFormat struct {
	Expression *Expression `json:"expression,omitempty"`
	Text       *string     `json:"text,omitempty"`
}
type DatePickerPreset struct {
	Values []DatePickerPresetValue `json:"values"`
}
type DatePickerPresetValue struct {
	Date       *DateValue  `json:"date,omitempty"`
	Days       *int        `json:"days,omitempty"`
	Expression *Expression `json:"expression,omitempty"`
}
type DatePickerRangeRenderContext struct {
	TriggeredFields []DatePickerRangeTriggeredField `json:"triggeredFields"`
}
type DatePickerRangeTriggeredField struct {
	Index    float64 `json:"index"`
	Modified bool    `json:"modified"`
}
type DatePickerRenderer struct {
	Bank         string  `json:"bank"`
	Binding      Binding `json:"binding"`
	Cell         *bool   `json:"cell,omitempty"`
	DisabledDate *bool   `json:"disabledDate,omitempty"`
	Footer       *bool   `json:"footer,omitempty"`
	Panel        *bool   `json:"panel,omitempty"`
	Tag          *bool   `json:"tag,omitempty"`
	TagDisabled  *bool   `json:"tagDisabled,omitempty"`
	Version      string  `json:"version"`
}
type DatePickerTagSource struct {
	Key    string `json:"key"`
	Source string `json:"source"`
}
type DatePickerTimeCellSource struct {
	Key     string          `json:"key"`
	Source  string          `json:"source"`
	SubType string          `json:"subType"`
	Value   json.RawMessage `json:"value"`
}
type DatePickerTimeOptions struct {
	ChangeOnScroll      *bool                   `json:"changeOnScroll,omitempty"`
	DefaultOpenValue    *DateValue              `json:"defaultOpenValue,omitempty"`
	DisabledTime        *DatePickerDisabledTime `json:"disabledTime,omitempty"`
	Format              *string                 `json:"format,omitempty"`
	HideDisabledOptions *bool                   `json:"hideDisabledOptions,omitempty"`
	HourStep            *float64                `json:"hourStep,omitempty"`
	MillisecondStep     *float64                `json:"millisecondStep,omitempty"`
	MinuteStep          *float64                `json:"minuteStep,omitempty"`
	SecondStep          *float64                `json:"secondStep,omitempty"`
	ShowHour            *bool                   `json:"showHour,omitempty"`
	ShowMillisecond     *bool                   `json:"showMillisecond,omitempty"`
	ShowMinute          *bool                   `json:"showMinute,omitempty"`
	ShowSecond          *bool                   `json:"showSecond,omitempty"`
	Use12Hours          *bool                   `json:"use12Hours,omitempty"`
}
type DateValue struct {
	Civil         *DateCivil `json:"civil,omitempty"`
	EpochMs       *float64   `json:"epochMs,omitempty"`
	Kind          string     `json:"kind"`
	OffsetSeconds *float64   `json:"offsetSeconds,omitempty"`
	Zone          *string    `json:"zone,omitempty"`
}
type DelayedActions struct {
	Commands []Command `json:"commands"`
	Delay    int       `json:"delay"`
}
type DescriptionsCell struct {
	Index float64 `json:"index"`
	Span  float64 `json:"span"`
}
type DescriptionsConfig struct {
	Events      []DOMListener         `json:"events"`
	HashClass   string                `json:"hashClass"`
	Profiles    []DescriptionsProfile `json:"profiles"`
	Queries     map[string]string     `json:"queries"`
	Semantics   []SemanticState       `json:"semantics"`
	Warnings    []DevWarning          `json:"warnings,omitempty"`
	ZeroRuntime bool                  `json:"zeroRuntime"`
}
type DescriptionsProfile struct {
	Column float64           `json:"column"`
	Exceed bool              `json:"exceed"`
	Key    string            `json:"key"`
	Rows   []DescriptionsRow `json:"rows"`
}
type DescriptionsRow struct {
	Items []DescriptionsCell `json:"items"`
}
type DevWarning struct {
	Component string `json:"component"`
	Kind      string `json:"kind"`
	Message   string `json:"message"`
	Strict    bool   `json:"strict"`
}
type DividerConfig struct {
	HashClass   string          `json:"hashClass"`
	Semantics   []SemanticState `json:"semantics"`
	Warnings    []DevWarning    `json:"warnings,omitempty"`
	ZeroRuntime bool            `json:"zeroRuntime"`
}
type DrawerClosableDefaults struct {
	Attrs     map[string]json.RawMessage `json:"attrs"`
	Boolean   *bool                      `json:"boolean,omitempty"`
	CloseIcon *ContentNode               `json:"closeIcon,omitempty"`
	Disabled  *bool                      `json:"disabled,omitempty"`
	Placement string                     `json:"placement"`
}
type DrawerConfig struct {
	AfterOpenChange        *Binding        `json:"afterOpenChange,omitempty"`
	AutoFocus              bool            `json:"autoFocus"`
	Binding                *ValueBinding   `json:"binding,omitempty"`
	Closable               bool            `json:"closable"`
	CloseDisabled          bool            `json:"closeDisabled"`
	ClosePlacement         string          `json:"closePlacement"`
	ContainerSelector      string          `json:"containerSelector"`
	DefaultSize            ComputedValue   `json:"defaultSize"`
	DestroyOnHidden        bool            `json:"destroyOnHidden"`
	Events                 []DOMListener   `json:"events"`
	FocusTrap              bool            `json:"focusTrap"`
	FocusTriggerAfterClose bool            `json:"focusTriggerAfterClose"`
	ForceRender            bool            `json:"forceRender"`
	HashClass              string          `json:"hashClass"`
	Height                 ComputedValue   `json:"height"`
	IconPrefix             string          `json:"iconPrefix"`
	Inline                 bool            `json:"inline"`
	Keyboard               bool            `json:"keyboard"`
	Loading                bool            `json:"loading"`
	Mask                   bool            `json:"mask"`
	MaskBlur               bool            `json:"maskBlur"`
	MaskClosable           bool            `json:"maskClosable"`
	MaxSize                *float64        `json:"maxSize,omitempty"`
	OnClose                *Binding        `json:"onClose,omitempty"`
	OnResize               *Binding        `json:"onResize,omitempty"`
	OnResizeEnd            *Binding        `json:"onResizeEnd,omitempty"`
	OnResizeStart          *Binding        `json:"onResizeStart,omitempty"`
	Open                   bool            `json:"open"`
	Placement              string          `json:"placement"`
	PushDistance           ComputedValue   `json:"pushDistance"`
	PushInherited          bool            `json:"pushInherited"`
	Resizable              bool            `json:"resizable"`
	RootPrefix             string          `json:"rootPrefix"`
	Semantics              []SemanticState `json:"semantics"`
	Size                   ComputedValue   `json:"size"`
	ValueCodec             *Codec          `json:"valueCodec,omitempty"`
	Warnings               []DevWarning    `json:"warnings"`
	Width                  ComputedValue   `json:"width"`
	ZIndex                 *float64        `json:"zIndex,omitempty"`
	ZeroRuntime            bool            `json:"zeroRuntime"`
}
type DrawerDefaults struct {
	Closable  *DrawerClosableDefaults  `json:"closable,omitempty"`
	CloseIcon *ContentNode             `json:"closeIcon,omitempty"`
	Focusable *DrawerFocusableDefaults `json:"focusable,omitempty"`
	Mask      *DrawerMaskDefaults      `json:"mask,omitempty"`
	Semantic  SemanticDefaults         `json:"semantic"`
}
type DrawerFocusableDefaults struct {
	FocusTriggerAfterClose *bool `json:"focusTriggerAfterClose,omitempty"`
	Trap                   *bool `json:"trap,omitempty"`
}
type DrawerMaskDefaults struct {
	Blur     *bool `json:"blur,omitempty"`
	Boolean  *bool `json:"boolean,omitempty"`
	Closable *bool `json:"closable,omitempty"`
	Enabled  *bool `json:"enabled,omitempty"`
}
type DropdownConfig struct {
	Adjust        bool            `json:"adjust"`
	Align         TooltipAlign    `json:"align"`
	Arrow         bool            `json:"arrow"`
	AutoFocus     bool            `json:"autoFocus"`
	Binding       *ValueBinding   `json:"binding,omitempty"`
	Container     string          `json:"container"`
	Controlled    bool            `json:"controlled"`
	Destroy       bool            `json:"destroy"`
	Disabled      bool            `json:"disabled"`
	EnterDelay    float64         `json:"enterDelay"`
	Events        []DOMListener   `json:"events"`
	ForceRender   bool            `json:"forceRender"`
	HashClass     string          `json:"hashClass"`
	IconPrefix    string          `json:"iconPrefix"`
	KeepMenuOpen  bool            `json:"keepMenuOpen"`
	LeaveDelay    float64         `json:"leaveDelay"`
	MotionName    string          `json:"motionName"`
	OnOpenChange  *Binding        `json:"onOpenChange,omitempty"`
	Open          bool            `json:"open"`
	OpenClass     string          `json:"openClass"`
	OpenCodec     *Codec          `json:"openCodec,omitempty"`
	Overflow      *TooltipAlign   `json:"overflow,omitempty"`
	Placement     string          `json:"placement"`
	PointAtCenter bool            `json:"pointAtCenter"`
	PopupId       string          `json:"popupId"`
	RootClass     string          `json:"rootClass"`
	RootPrefix    string          `json:"rootPrefix"`
	Rtl           bool            `json:"rtl"`
	Semantics     []SemanticState `json:"semantics"`
	TriggerId     string          `json:"triggerId"`
	Triggers      []string        `json:"triggers"`
	Warnings      []DevWarning    `json:"warnings"`
	ZeroRuntime   bool            `json:"zeroRuntime"`
}
type ElementConfig struct {
	Disabled     bool            `json:"disabled"`
	DisabledWhen *Condition      `json:"disabledWhen,omitempty"`
	Events       []DOMListener   `json:"events"`
	Semantics    []SemanticState `json:"semantics"`
	Tag          string          `json:"tag"`
}
type EmptyConfig struct {
	Events    []DOMListener   `json:"events"`
	Semantics []SemanticState `json:"semantics"`
	Warnings  []DevWarning    `json:"warnings,omitempty"`
}
type EmptyDefaults struct {
	Image    *ContentNode     `json:"image,omitempty"`
	Semantic SemanticDefaults `json:"semantic"`
}
type Envelope struct {
	Build    string          `json:"build"`
	Context  *ThemeContext   `json:"context,omitempty"`
	Data     json.RawMessage `json:"data"`
	Event    string          `json:"event"`
	Instance string          `json:"instance"`
	Protocol int             `json:"protocol"`
	Region   string          `json:"region"`
	Regions  map[string]int  `json:"regions"`
	Request  string          `json:"request"`
	Revision int             `json:"revision"`
	Schema   string          `json:"schema"`
	Scope    string          `json:"scope"`
	Sequence int             `json:"sequence"`
}
type ExactNumber struct {
	Kind string `json:"kind"`
	Text string `json:"text"`
}
type Expression struct {
	Args   []Expression      `json:"args,omitempty"`
	Object *ExpressionObject `json:"object,omitempty"`
	Op     string            `json:"op"`
	Value  json.RawMessage   `json:"value,omitempty"`
}
type ExpressionObject struct {
	Fields map[string]Expression `json:"fields"`
}
type FlexConfig struct {
	AutoFocus bool            `json:"autoFocus"`
	Events    []DOMListener   `json:"events"`
	Semantics []SemanticState `json:"semantics"`
}
type FlexDefaults struct {
	Class    string            `json:"class"`
	Style    map[string]string `json:"style"`
	Vertical *bool             `json:"vertical,omitempty"`
}
type FloatBackTopConfig struct {
	ButtonID         string           `json:"buttonID"`
	Duration         float64          `json:"duration"`
	HashClass        string           `json:"hashClass"`
	IconPrefix       string           `json:"iconPrefix"`
	OnClick          *Binding         `json:"onClick,omitempty"`
	OwnProgress      bool             `json:"ownProgress"`
	Prefix           string           `json:"prefix"`
	RootPrefix       string           `json:"rootPrefix"`
	ShowProgress     bool             `json:"showProgress"`
	Target           *ContainerTarget `json:"target,omitempty"`
	VisibilityHeight float64          `json:"visibilityHeight"`
	ZeroRuntime      bool             `json:"zeroRuntime"`
}
type FloatButtonConfig struct {
	BackTopOwner *string      `json:"backTopOwner,omitempty"`
	CallerClass  string       `json:"callerClass"`
	HashClass    string       `json:"hashClass"`
	IconPrefix   string       `json:"iconPrefix"`
	Prefix       string       `json:"prefix"`
	RootPrefix   string       `json:"rootPrefix"`
	TriggerOwner *string      `json:"triggerOwner,omitempty"`
	Warnings     []DevWarning `json:"warnings,omitempty"`
	ZeroRuntime  bool         `json:"zeroRuntime"`
}
type FloatButtonDefaults struct {
	BackTopIcon *ContentNode `json:"backTopIcon,omitempty"`
}
type FloatButtonGroupDefaults struct {
	CloseIcon *ContentNode     `json:"closeIcon,omitempty"`
	Semantic  SemanticDefaults `json:"semantic"`
}
type FloatGroupConfig struct {
	Binding      *ValueBinding   `json:"binding,omitempty"`
	Controlled   bool            `json:"controlled"`
	Disabled     bool            `json:"disabled"`
	HashClass    string          `json:"hashClass"`
	IconPrefix   string          `json:"iconPrefix"`
	OnClick      *Binding        `json:"onClick,omitempty"`
	OnOpenChange *Binding        `json:"onOpenChange,omitempty"`
	Open         bool            `json:"open"`
	OpenWhen     *Condition      `json:"openWhen,omitempty"`
	Placement    string          `json:"placement"`
	Prefix       string          `json:"prefix"`
	RootPrefix   string          `json:"rootPrefix"`
	Semantics    []SemanticState `json:"semantics"`
	Shape        string          `json:"shape"`
	Trigger      string          `json:"trigger"`
	TriggerID    *string         `json:"triggerID,omitempty"`
	Type         string          `json:"type"`
	Warnings     []DevWarning    `json:"warnings,omitempty"`
	ZeroRuntime  bool            `json:"zeroRuntime"`
}
type FloatGroupContext struct {
	ClassNames map[string]string `json:"classNames"`
	Individual bool              `json:"individual"`
	Shape      string            `json:"shape"`
	Styles     []SemanticStyle   `json:"styles"`
}
type FormCapture struct {
	Destination string   `json:"destination"`
	Read        FormRead `json:"read"`
}
type FormConfig struct {
	ClearOnDestroy     bool            `json:"clearOnDestroy"`
	Codec              Codec           `json:"codec"`
	Events             []DOMListener   `json:"events"`
	FieldRegion        *string         `json:"fieldRegion,omitempty"`
	Fields             *FormFields     `json:"fields,omitempty"`
	HashClass          string          `json:"hashClass"`
	IconPrefix         string          `json:"iconPrefix"`
	Initial            json.RawMessage `json:"initial"`
	Layout             string          `json:"layout"`
	Lists              []FormList      `json:"lists,omitempty"`
	Messages           *FormMessages   `json:"messages,omitempty"`
	Model              string          `json:"model"`
	Name               *string         `json:"name,omitempty"`
	OnFailed           *Binding        `json:"onFailed,omitempty"`
	OnFieldsChange     *Binding        `json:"onFieldsChange,omitempty"`
	OnFinish           *Binding        `json:"onFinish,omitempty"`
	OnList             *Binding        `json:"onList,omitempty"`
	OnValuesChange     *Binding        `json:"onValuesChange,omitempty"`
	Preserve           bool            `json:"preserve"`
	Provider           *string         `json:"provider,omitempty"`
	RootPrefix         string          `json:"rootPrefix"`
	ScrollToFirstError *FormScroll     `json:"scrollToFirstError,omitempty"`
	Triggers           FormTriggers    `json:"triggers"`
	Values             json.RawMessage `json:"values,omitempty"`
	Variant            string          `json:"variant"`
}
type FormControlAdapter struct {
	FromEvent  *Expression `json:"fromEvent,omitempty"`
	Multiple   *bool       `json:"multiple,omitempty"`
	Tag        *string     `json:"tag,omitempty"`
	Trigger    string      `json:"trigger"`
	ValueProp  string      `json:"valueProp"`
	ValueProps *Expression `json:"valueProps,omitempty"`
}
type FormDateMessages struct {
	Format  *string `json:"format,omitempty"`
	Invalid *string `json:"invalid,omitempty"`
	Parse   *string `json:"parse,omitempty"`
}
type FormField struct {
	Binding           ValueBinding        `json:"binding"`
	Control           string              `json:"control"`
	Debounce          int                 `json:"debounce"`
	Dependencies      [][]json.RawMessage `json:"dependencies"`
	Form              string              `json:"form"`
	InitialValue      json.RawMessage     `json:"initialValue,omitempty"`
	Label             string              `json:"label"`
	MessageVariables  map[string]string   `json:"messageVariables,omitempty"`
	Name              []json.RawMessage   `json:"name"`
	NoStyle           bool                `json:"noStyle"`
	Normalize         *Expression         `json:"normalize,omitempty"`
	NotifyParent      bool                `json:"notifyParent"`
	Parent            string              `json:"parent"`
	Preserve          bool                `json:"preserve"`
	PreserveInherited bool                `json:"preserveInherited"`
	Rules             []FormRule          `json:"rules"`
	Triggers          FormTriggers        `json:"triggers"`
	ValidationOrder   string              `json:"validationOrder"`
}
type FormFieldData struct {
	Errors     *FormFieldMessages `json:"errors,omitempty"`
	Name       []json.RawMessage  `json:"name"`
	Touched    *bool              `json:"touched,omitempty"`
	Validating *bool              `json:"validating,omitempty"`
	Value      json.RawMessage    `json:"value,omitempty"`
	Warnings   *FormFieldMessages `json:"warnings,omitempty"`
}
type FormFieldMessages struct {
	Messages []string `json:"messages"`
}
type FormFieldScroll struct {
	Name    []json.RawMessage `json:"name"`
	Options FormScrollOptions `json:"options"`
}
type FormFields struct {
	Fields []FormFieldData `json:"fields"`
}
type FormHandle struct {
	Codec string `json:"codec"`
	Form  string `json:"form"`
	Model string `json:"model"`
	Token string `json:"token"`
}
type FormInstanceAction struct {
	Operations []Command `json:"operations"`
	Token      string    `json:"token"`
}
type FormItemContext struct {
	Field        *FormField           `json:"field,omitempty"`
	Owner        string               `json:"owner"`
	Presentation FormItemPresentation `json:"presentation"`
	Status       FormItemStatus       `json:"status"`
}
type FormItemPresentation struct {
	Class     string `json:"class"`
	Extra     string `json:"extra"`
	Help      string `json:"help"`
	HelpSet   bool   `json:"helpSet"`
	Hidden    bool   `json:"hidden"`
	HideHelp  bool   `json:"hideHelp"`
	Label     string `json:"label"`
	Layout    string `json:"layout"`
	NoStyle   bool   `json:"noStyle"`
	Required  bool   `json:"required"`
	RootClass string `json:"rootClass"`
}
type FormItemStatus struct {
	Feedback *bool   `json:"feedback,omitempty"`
	Form     string  `json:"form"`
	NoStyle  bool    `json:"noStyle"`
	Parent   string  `json:"parent"`
	Status   *string `json:"status,omitempty"`
}
type FormList struct {
	Id           string            `json:"id"`
	InitialValue json.RawMessage   `json:"initialValue,omitempty"`
	Keys         []int             `json:"keys"`
	Name         []json.RawMessage `json:"name"`
	Next         int               `json:"next"`
	Rules        []FormRule        `json:"rules,omitempty"`
	Triggers     FormTriggers      `json:"triggers"`
}
type FormListOperation struct {
	Indexes    []int             `json:"indexes"`
	Kind       string            `json:"kind"`
	Name       []json.RawMessage `json:"name"`
	ResetLists *FormNames        `json:"resetLists,omitempty"`
	ResetNames *FormNames        `json:"resetNames,omitempty"`
	Value      json.RawMessage   `json:"value"`
}
type FormMessages struct {
	Array      *FormRangeMessages   `json:"array,omitempty"`
	Date       *FormDateMessages    `json:"date,omitempty"`
	Default    *string              `json:"default,omitempty"`
	Enum       *string              `json:"enum,omitempty"`
	Number     *FormRangeMessages   `json:"number,omitempty"`
	Pattern    *FormPatternMessages `json:"pattern,omitempty"`
	Required   *string              `json:"required,omitempty"`
	String     *FormRangeMessages   `json:"string,omitempty"`
	Types      *FormTypeMessages    `json:"types,omitempty"`
	Whitespace *string              `json:"whitespace,omitempty"`
}
type FormNames struct {
	Paths [][]json.RawMessage `json:"paths"`
}
type FormPatternMessages struct {
	Mismatch *string `json:"mismatch,omitempty"`
}
type FormPresentationDefaults struct {
	Colon            *bool            `json:"colon,omitempty"`
	LabelAlign       *string          `json:"labelAlign,omitempty"`
	LabelWrap        *bool            `json:"labelWrap,omitempty"`
	RequiredMark     *string          `json:"requiredMark,omitempty"`
	Semantic         SemanticDefaults `json:"semantic"`
	TooltipIcon      *ContentNode     `json:"tooltipIcon,omitempty"`
	TooltipOptions   *TooltipDefaults `json:"tooltipOptions,omitempty"`
	TooltipPlacement *string          `json:"tooltipPlacement,omitempty"`
	TooltipTitle     *ContentNode     `json:"tooltipTitle,omitempty"`
}
type FormProviderConfig struct {
	OnChange *Binding `json:"onChange,omitempty"`
	OnFinish *Binding `json:"onFinish,omitempty"`
	Parent   string   `json:"parent"`
}
type FormQuery struct {
	All        bool              `json:"all"`
	AllTouched bool              `json:"allTouched"`
	Filter     *Expression       `json:"filter,omitempty"`
	Kind       string            `json:"kind"`
	Name       []json.RawMessage `json:"name,omitempty"`
	Names      *FormNames        `json:"names,omitempty"`
}
type FormRangeMessages struct {
	Len   *string `json:"len,omitempty"`
	Max   *string `json:"max,omitempty"`
	Min   *string `json:"min,omitempty"`
	Range *string `json:"range,omitempty"`
}
type FormRead struct {
	Form      string       `json:"form"`
	Instance  *string      `json:"instance,omitempty"`
	Model     string       `json:"model"`
	Query     FormQuery    `json:"query"`
	Result    Codec        `json:"result"`
	Selectors []Expression `json:"selectors,omitempty"`
}
type FormRule struct {
	DefaultField *FormRule           `json:"defaultField,omitempty"`
	Enum         []json.RawMessage   `json:"enum,omitempty"`
	EqualTo      []json.RawMessage   `json:"equalTo,omitempty"`
	Fields       map[string]FormRule `json:"fields,omitempty"`
	Len          *float64            `json:"len,omitempty"`
	Max          *float64            `json:"max,omitempty"`
	Message      *string             `json:"message,omitempty"`
	Min          *float64            `json:"min,omitempty"`
	Pattern      *string             `json:"pattern,omitempty"`
	Required     *bool               `json:"required,omitempty"`
	Transform    *Expression         `json:"transform,omitempty"`
	Triggers     *FormTriggers       `json:"triggers,omitempty"`
	Type         *string             `json:"type,omitempty"`
	Validator    *FormValidator      `json:"validator,omitempty"`
	WarningOnly  *bool               `json:"warningOnly,omitempty"`
	Whitespace   *bool               `json:"whitespace,omitempty"`
}
type FormScroll struct {
	Enabled bool              `json:"enabled"`
	Options FormScrollOptions `json:"options"`
}
type FormScrollOptions struct {
	Behavior                   string `json:"behavior"`
	Block                      string `json:"block"`
	Boundary                   string `json:"boundary"`
	Focus                      bool   `json:"focus"`
	Inline                     string `json:"inline"`
	ScrollMode                 string `json:"scrollMode"`
	SkipOverflowHiddenElements bool   `json:"skipOverflowHiddenElements"`
}
type FormSync struct {
	Marker string `json:"marker"`
}
type FormTriggers struct {
	Events []string `json:"events"`
}
type FormTypeMessages struct {
	Array   *string `json:"array,omitempty"`
	Boolean *string `json:"boolean,omitempty"`
	Date    *string `json:"date,omitempty"`
	Email   *string `json:"email,omitempty"`
	Float   *string `json:"float,omitempty"`
	Hex     *string `json:"hex,omitempty"`
	Integer *string `json:"integer,omitempty"`
	Method  *string `json:"method,omitempty"`
	Number  *string `json:"number,omitempty"`
	Object  *string `json:"object,omitempty"`
	Regexp  *string `json:"regexp,omitempty"`
	String  *string `json:"string,omitempty"`
	Tel     *string `json:"tel,omitempty"`
	Url     *string `json:"url,omitempty"`
}
type FormUpdate struct {
	Binding      Binding             `json:"binding"`
	Dependencies [][]json.RawMessage `json:"dependencies"`
	Initial      json.RawMessage     `json:"initial"`
	Region       string              `json:"region"`
}
type FormValidate struct {
	Dirty        bool     `json:"dirty"`
	OnFailure    *Binding `json:"onFailure,omitempty"`
	OnSuccess    *Binding `json:"onSuccess,omitempty"`
	Read         FormRead `json:"read"`
	Recursive    bool     `json:"recursive"`
	ValidateOnly bool     `json:"validateOnly"`
}
type FormValidator struct {
	Binding Binding `json:"binding"`
	Values  Codec   `json:"values"`
}
type FormVariantContext struct {
	Owner   string `json:"owner"`
	Variant string `json:"variant"`
}
type FormWatch struct {
	Format      string   `json:"format"`
	OnChange    *Binding `json:"onChange,omitempty"`
	Placeholder string   `json:"placeholder"`
	Preserve    bool     `json:"preserve"`
	Read        FormRead `json:"read"`
}
type Fragment struct {
	Html     string       `json:"html"`
	Models   []Model      `json:"models"`
	Previous int          `json:"previous"`
	Region   string       `json:"region"`
	Reset    bool         `json:"reset"`
	Revision int          `json:"revision"`
	Themes   []ThemeScope `json:"themes"`
}
type GridConfig struct {
	BaseClass  string             `json:"baseClass"`
	Binding    *ValueBinding      `json:"binding,omitempty"`
	Events     []DOMListener      `json:"events"`
	Kind       string             `json:"kind"`
	Media      map[string]float64 `json:"media"`
	OnChange   *Binding           `json:"onChange,omitempty"`
	Queries    map[string]string  `json:"queries"`
	RootPrefix string             `json:"rootPrefix"`
	Row        *GridRowContext    `json:"row,omitempty"`
	Rules      []GridRule         `json:"rules"`
	Semantics  []SemanticState    `json:"semantics"`
	Variables  map[string]string  `json:"variables"`
}
type GridGap struct {
	Empty  *bool    `json:"empty,omitempty"`
	Number *float64 `json:"number,omitempty"`
	Text   *string  `json:"text,omitempty"`
}
type GridGutter struct {
	Responsive *GridResponsiveGutter `json:"responsive,omitempty"`
	Scalar     *GridGap              `json:"scalar,omitempty"`
}
type GridResponsiveGutter struct {
	Values map[string]GridGap `json:"values"`
}
type GridRowContext struct {
	Horizontal *GridGutter `json:"horizontal,omitempty"`
	Owner      string      `json:"owner"`
	Point      string      `json:"point"`
	Vertical   *GridGutter `json:"vertical,omitempty"`
	Wrap       *bool       `json:"wrap,omitempty"`
}
type GridRule struct {
	Point      string            `json:"point"`
	Properties map[string]string `json:"properties"`
}
type ImageAttribute struct {
	Name  string          `json:"name"`
	Value json.RawMessage `json:"value"`
}
type ImageConfig struct {
	AfterOpenChange   *Binding         `json:"afterOpenChange,omitempty"`
	Alt               *string          `json:"alt,omitempty"`
	Binding           *ValueBinding    `json:"binding,omitempty"`
	CloseIcon         bool             `json:"closeIcon"`
	ContainerSelector *string          `json:"containerSelector,omitempty"`
	Cover             bool             `json:"cover"`
	CoverPlacement    string           `json:"coverPlacement"`
	Current           float64          `json:"current"`
	CurrentBinding    *ValueBinding    `json:"currentBinding,omitempty"`
	CurrentCodec      *Codec           `json:"currentCodec,omitempty"`
	CurrentControlled bool             `json:"currentControlled"`
	CustomActions     bool             `json:"customActions"`
	CustomCount       bool             `json:"customCount"`
	CustomImage       bool             `json:"customImage"`
	CustomPlaceholder bool             `json:"customPlaceholder"`
	Events            []DOMListener    `json:"events"`
	Fallback          *string          `json:"fallback,omitempty"`
	FocusTrap         bool             `json:"focusTrap"`
	GroupId           *string          `json:"groupId,omitempty"`
	HashClass         string           `json:"hashClass"`
	Height            ComputedValue    `json:"height"`
	IconPrefix        string           `json:"iconPrefix"`
	ImageAttrs        []ImageAttribute `json:"imageAttrs"`
	Inline            bool             `json:"inline"`
	Items             []ImageItem      `json:"items"`
	ItemsDeclared     bool             `json:"itemsDeclared"`
	Kind              string           `json:"kind"`
	Mask              bool             `json:"mask"`
	MaskBlur          bool             `json:"maskBlur"`
	MaskClosable      bool             `json:"maskClosable"`
	MaxScale          float64          `json:"maxScale"`
	MinScale          float64          `json:"minScale"`
	MotionName        string           `json:"motionName"`
	Movable           bool             `json:"movable"`
	OnChange          *Binding         `json:"onChange,omitempty"`
	OnClick           *Binding         `json:"onClick,omitempty"`
	OnError           *Binding         `json:"onError,omitempty"`
	OnKeyDown         *Binding         `json:"onKeyDown,omitempty"`
	OnLoad            *Binding         `json:"onLoad,omitempty"`
	OnOpenChange      *Binding         `json:"onOpenChange,omitempty"`
	OnTransform       *Binding         `json:"onTransform,omitempty"`
	OnVisibleChange   *Binding         `json:"onVisibleChange,omitempty"`
	Open              bool             `json:"open"`
	OpenControlled    bool             `json:"openControlled"`
	Placeholder       bool             `json:"placeholder"`
	Preview           bool             `json:"preview"`
	PreviewAlt        *string          `json:"previewAlt,omitempty"`
	PreviewPrefix     string           `json:"previewPrefix"`
	PreviewRootClass  string           `json:"previewRootClass"`
	PreviewSemantics  []SemanticState  `json:"previewSemantics"`
	PreviewSrc        *string          `json:"previewSrc,omitempty"`
	ProgressPercent   *float64         `json:"progressPercent,omitempty"`
	Renderer          *ImageRenderer   `json:"renderer,omitempty"`
	RootPrefix        string           `json:"rootPrefix"`
	Rtl               bool             `json:"rtl"`
	ScaleStep         float64          `json:"scaleStep"`
	ScaleStepBinding  *ValueBinding    `json:"scaleStepBinding,omitempty"`
	Semantics         []SemanticState  `json:"semantics"`
	Src               string           `json:"src"`
	ValueCodec        *Codec           `json:"valueCodec,omitempty"`
	Warnings          []DevWarning     `json:"warnings"`
	Wheel             bool             `json:"wheel"`
	Width             ComputedValue    `json:"width"`
	ZIndex            *float64         `json:"zIndex,omitempty"`
	ZeroRuntime       bool             `json:"zeroRuntime"`
}
type ImageDefaults struct {
	Fallback *string               `json:"fallback,omitempty"`
	Preview  *ImagePreviewDefaults `json:"preview,omitempty"`
	Semantic SemanticDefaults      `json:"semantic"`
}
type ImageItem struct {
	Attrs []ImageAttribute `json:"attrs"`
	Src   string           `json:"src"`
}
type ImagePreviewDefaults struct {
	ClassNames map[string]string   `json:"classNames"`
	CloseIcon  *ContentNode        `json:"closeIcon,omitempty"`
	Mask       *DrawerMaskDefaults `json:"mask,omitempty"`
	Styles     []SemanticStyle     `json:"styles"`
}
type ImageRenderer struct {
	Bank    string  `json:"bank"`
	Binding Binding `json:"binding"`
	Version string  `json:"version"`
}
type InputClearSpec struct {
	Disabled *bool        `json:"disabled,omitempty"`
	Enabled  bool         `json:"enabled"`
	Icon     *ContentNode `json:"icon,omitempty"`
	Label    *string      `json:"label,omitempty"`
	Object   bool         `json:"object"`
	TabIndex *int         `json:"tabIndex,omitempty"`
}
type InputConfig struct {
	Affix                     bool            `json:"affix"`
	AllowClear                bool            `json:"allowClear"`
	Binding                   *ValueBinding   `json:"binding,omitempty"`
	CallerClass               string          `json:"callerClass"`
	Controlled                bool            `json:"controlled"`
	Count                     InputCount      `json:"count"`
	Disabled                  bool            `json:"disabled"`
	DisabledWhen              *Condition      `json:"disabledWhen,omitempty"`
	Events                    []DOMListener   `json:"events"`
	HasPrefix                 bool            `json:"hasPrefix"`
	HasSuffix                 bool            `json:"hasSuffix"`
	MaxLength                 *int            `json:"maxLength,omitempty"`
	OnChange                  *Binding        `json:"onChange,omitempty"`
	OnClear                   *Binding        `json:"onClear,omitempty"`
	OnPressEnter              *Binding        `json:"onPressEnter,omitempty"`
	OtpCell                   *InputOTPCell   `json:"otpCell,omitempty"`
	Password                  *InputPassword  `json:"password,omitempty"`
	PressEnterPreventDefault  bool            `json:"pressEnterPreventDefault"`
	PressEnterStopPropagation bool            `json:"pressEnterStopPropagation"`
	ReadOnly                  bool            `json:"readOnly"`
	Search                    *InputSearch    `json:"search,omitempty"`
	Semantics                 []SemanticState `json:"semantics"`
	ShowCount                 bool            `json:"showCount"`
	Status                    string          `json:"status"`
	TextArea                  *InputTextArea  `json:"textArea,omitempty"`
	TransientDisabled         *bool           `json:"transientDisabled,omitempty"`
	Value                     string          `json:"value"`
	Variant                   string          `json:"variant"`
	VariantSource             VariantSource   `json:"variantSource"`
	Warnings                  []DevWarning    `json:"warnings,omitempty"`
}
type InputControl struct {
	Action    string             `json:"action"`
	Focus     *InputFocusOptions `json:"focus,omitempty"`
	Selection *InputSelection    `json:"selection,omitempty"`
}
type InputCount struct {
	ExceedFormatter *Expression     `json:"exceedFormatter,omitempty"`
	Formatter       *InputCountNode `json:"formatter,omitempty"`
	Max             *float64        `json:"max,omitempty"`
	Strategy        *Expression     `json:"strategy,omitempty"`
}
type InputCountNode struct {
	Attributes map[string]Expression `json:"attributes,omitempty"`
	Children   []InputCountNode      `json:"children,omitempty"`
	Expression *Expression           `json:"expression,omitempty"`
	Kind       string                `json:"kind"`
	Tag        *string               `json:"tag,omitempty"`
}
type InputDefaults struct {
	AllowClear   *InputClearSpec  `json:"allowClear,omitempty"`
	AutoComplete *string          `json:"autoComplete,omitempty"`
	Semantic     SemanticDefaults `json:"semantic"`
	Variant      string           `json:"variant"`
}
type InputFocusOptions struct {
	Cursor        string `json:"cursor"`
	PreventScroll bool   `json:"preventScroll"`
}
type InputNumberConfig struct {
	AllowClear       *bool           `json:"allowClear,omitempty"`
	AutoFocus        bool            `json:"autoFocus"`
	Binding          *ValueBinding   `json:"binding,omitempty"`
	ChangeCodec      Codec           `json:"changeCodec"`
	ChangeOnBlur     bool            `json:"changeOnBlur"`
	ChangeOnWheel    bool            `json:"changeOnWheel"`
	ClearLabel       *string         `json:"clearLabel,omitempty"`
	ClearTabIndex    *int            `json:"clearTabIndex,omitempty"`
	Controlled       bool            `json:"controlled"`
	Controls         bool            `json:"controls"`
	DecimalSeparator *string         `json:"decimalSeparator,omitempty"`
	DefaultValue     json.RawMessage `json:"defaultValue,omitempty"`
	Disabled         bool            `json:"disabled"`
	DisabledWhen     *Condition      `json:"disabledWhen,omitempty"`
	Events           []DOMListener   `json:"events"`
	Formatter        *Expression     `json:"formatter,omitempty"`
	HasFeedback      bool            `json:"hasFeedback"`
	HashClass        string          `json:"hashClass"`
	IconPrefix       string          `json:"iconPrefix"`
	Keyboard         bool            `json:"keyboard"`
	Max              ComputedValue   `json:"max"`
	Min              ComputedValue   `json:"min"`
	Mode             string          `json:"mode"`
	OnChange         *Binding        `json:"onChange,omitempty"`
	OnClear          *Binding        `json:"onClear,omitempty"`
	OnInput          *Binding        `json:"onInput,omitempty"`
	OnPressEnter     *Binding        `json:"onPressEnter,omitempty"`
	OnStep           *Binding        `json:"onStep,omitempty"`
	Parser           *Expression     `json:"parser,omitempty"`
	Precision        *float64        `json:"precision,omitempty"`
	ReadOnly         bool            `json:"readOnly"`
	RootEvents       []DOMListener   `json:"rootEvents"`
	RootPrefix       string          `json:"rootPrefix"`
	Semantics        []SemanticState `json:"semantics"`
	Status           string          `json:"status"`
	Step             ComputedValue   `json:"step"`
	StringMode       bool            `json:"stringMode"`
	Value            json.RawMessage `json:"value,omitempty"`
	ValueCodec       Codec           `json:"valueCodec"`
	Variant          string          `json:"variant"`
	VariantSource    VariantSource   `json:"variantSource"`
	Warnings         []DevWarning    `json:"warnings"`
	ZeroRuntime      bool            `json:"zeroRuntime"`
}
type InputNumberDefaults struct {
	AllowClear *InputClearSpec  `json:"allowClear,omitempty"`
	Semantic   SemanticDefaults `json:"semantic"`
	Variant    string           `json:"variant"`
}
type InputOTP struct {
	Binding       *ValueBinding   `json:"binding,omitempty"`
	CallerClass   string          `json:"callerClass"`
	CellIDs       []string        `json:"cellIDs"`
	Controlled    bool            `json:"controlled"`
	DefaultValue  string          `json:"defaultValue"`
	DisabledWhen  *Condition      `json:"disabledWhen,omitempty"`
	Events        []DOMListener   `json:"events"`
	Formatter     *Expression     `json:"formatter,omitempty"`
	InnerPrefix   string          `json:"innerPrefix"`
	Length        float64         `json:"length"`
	Mask          bool            `json:"mask"`
	MaskText      string          `json:"maskText"`
	OnChange      *Binding        `json:"onChange,omitempty"`
	OnInput       *Binding        `json:"onInput,omitempty"`
	Semantics     []SemanticState `json:"semantics"`
	Status        string          `json:"status"`
	Value         string          `json:"value"`
	ValueNull     bool            `json:"valueNull"`
	Variant       string          `json:"variant"`
	VariantSource VariantSource   `json:"variantSource"`
	Warnings      []DevWarning    `json:"warnings"`
}
type InputOTPCell struct {
	Index int    `json:"index"`
	Owner string `json:"owner"`
}
type InputOTPControl struct {
	Action string `json:"action"`
}
type InputPassword struct {
	Action          string        `json:"action"`
	Binding         *ValueBinding `json:"binding,omitempty"`
	Controlled      bool          `json:"controlled"`
	Enabled         bool          `json:"enabled"`
	HideLabel       string        `json:"hideLabel"`
	OnVisibleChange *Binding      `json:"onVisibleChange,omitempty"`
	Prefix          string        `json:"prefix"`
	ShowLabel       string        `json:"showLabel"`
	TabIndex        int           `json:"tabIndex"`
	Visible         bool          `json:"visible"`
}
type InputPasswordDefaults struct {
	Icons    *InputPasswordIcons `json:"icons,omitempty"`
	Semantic SemanticDefaults    `json:"semantic"`
	Variant  string              `json:"variant"`
}
type InputPasswordIcons struct {
	Hidden  *ContentNode `json:"hidden,omitempty"`
	Visible *ContentNode `json:"visible,omitempty"`
}
type InputSearch struct {
	ButtonID   string          `json:"buttonID"`
	Kind       string          `json:"kind"`
	Loading    bool            `json:"loading"`
	OnSearch   *Binding        `json:"onSearch,omitempty"`
	Prefix     string          `json:"prefix"`
	RootID     string          `json:"rootID"`
	Semantics  []SemanticState `json:"semantics"`
	WithButton bool            `json:"withButton"`
}
type InputSearchDefaults struct {
	SearchIcon *ContentNode     `json:"searchIcon,omitempty"`
	Semantic   SemanticDefaults `json:"semantic"`
	Variant    string           `json:"variant"`
}
type InputSelection struct {
	Direction *string `json:"direction,omitempty"`
	End       int     `json:"end"`
	Start     int     `json:"start"`
}
type InputTextArea struct {
	AutoSize        bool     `json:"autoSize"`
	CountClass      bool     `json:"countClass"`
	LegacyShowCount bool     `json:"legacyShowCount"`
	MaxRows         *float64 `json:"maxRows,omitempty"`
	MinRows         *float64 `json:"minRows,omitempty"`
	OnResize        *Binding `json:"onResize,omitempty"`
}
type LayoutConfig struct {
	BaseClass     string          `json:"baseClass"`
	DeclaredSider bool            `json:"declaredSider"`
	Events        []DOMListener   `json:"events"`
	HasSider      *bool           `json:"hasSider,omitempty"`
	Kind          string          `json:"kind"`
	Layout        *LayoutOwner    `json:"layout,omitempty"`
	Options       *SiderOptions   `json:"options,omitempty"`
	Rtl           bool            `json:"rtl"`
	Sider         *SiderOwner     `json:"sider,omitempty"`
	States        []SemanticState `json:"states"`
}
type LayoutContext struct {
	Anchor          *AnchorContext          `json:"anchor,omitempty"`
	App             *AppContext             `json:"app,omitempty"`
	Avatar          *AvatarContext          `json:"avatar,omitempty"`
	Compact         *CompactContext         `json:"compact,omitempty"`
	FloatGroup      *FloatGroupContext      `json:"floatGroup,omitempty"`
	FormVariant     *FormVariantContext     `json:"formVariant,omitempty"`
	Grid            *GridRowContext         `json:"grid,omitempty"`
	Layout          *LayoutOwner            `json:"layout,omitempty"`
	Radio           *RadioContext           `json:"radio,omitempty"`
	Sider           *SiderOwner             `json:"sider,omitempty"`
	TooltipProvider *TooltipProviderContext `json:"tooltipProvider,omitempty"`
	TooltipUnique   string                  `json:"tooltipUnique"`
}
type LayoutDefaults struct {
	Class string            `json:"class"`
	Style map[string]string `json:"style"`
}
type LayoutOwner struct {
	Owner string `json:"owner"`
}
type ListConfig struct {
	Columns            map[string]float64  `json:"columns"`
	Current            *float64            `json:"current,omitempty"`
	CurrentBinding     *ValueBinding       `json:"currentBinding,omitempty"`
	DefaultCurrent     float64             `json:"defaultCurrent"`
	DefaultPageSize    float64             `json:"defaultPageSize"`
	Events             []DOMListener       `json:"events"`
	Grid               bool                `json:"grid"`
	HashClass          string              `json:"hashClass"`
	IconPrefix         string              `json:"iconPrefix"`
	Length             float64             `json:"length"`
	LoadingPlaceholder bool                `json:"loadingPlaceholder"`
	PageSize           *float64            `json:"pageSize,omitempty"`
	PageSizeBinding    *ValueBinding       `json:"pageSizeBinding,omitempty"`
	Pagination         bool                `json:"pagination"`
	PaginationProps    ListPaginationInput `json:"paginationProps"`
	Paginators         []string            `json:"paginators"`
	Position           string              `json:"position"`
	Queries            map[string]string   `json:"queries"`
	Renderer           *ListRendererConfig `json:"renderer,omitempty"`
	RendererResponse   bool                `json:"rendererResponse"`
	RootPrefix         string              `json:"rootPrefix"`
	Style              SemanticStyle       `json:"style"`
	TextItems          []string            `json:"textItems,omitempty"`
	Warnings           []DevWarning        `json:"warnings"`
	ZeroRuntime        bool                `json:"zeroRuntime"`
}
type ListDefaults struct {
	Class string            `json:"class"`
	Item  *SemanticDefaults `json:"item,omitempty"`
	Style SemanticStyle     `json:"style"`
}
type ListPaginationInput struct {
	Current  *float64 `json:"current,omitempty"`
	PageSize *float64 `json:"pageSize,omitempty"`
	Position *string  `json:"position,omitempty"`
	Total    *float64 `json:"total,omitempty"`
}
type ListRendererConfig struct {
	Bank    string  `json:"bank"`
	Binding Binding `json:"binding"`
	Version string  `json:"version"`
}
type ListyConfig struct {
	CallerClass    string                     `json:"callerClass"`
	ContextVirtual *bool                      `json:"contextVirtual,omitempty"`
	Events         []DOMListener              `json:"events"`
	Grouped        bool                       `json:"grouped"`
	Groups         []ListyGroupSource         `json:"groups"`
	HashClass      string                     `json:"hashClass"`
	Height         *float64                   `json:"height,omitempty"`
	IconPrefix     string                     `json:"iconPrefix"`
	Items          []ListyItem                `json:"items"`
	OnScroll       *Binding                   `json:"onScroll,omitempty"`
	Prefix         string                     `json:"prefix"`
	RootClass      string                     `json:"rootClass"`
	RootPrefix     string                     `json:"rootPrefix"`
	RowHoverable   *bool                      `json:"rowHoverable,omitempty"`
	Rtl            bool                       `json:"rtl"`
	ScrollWidth    *float64                   `json:"scrollWidth,omitempty"`
	Semantics      []SemanticState            `json:"semantics"`
	Sticky         bool                       `json:"sticky"`
	Token          map[string]json.RawMessage `json:"token"`
	Virtual        *bool                      `json:"virtual,omitempty"`
	ZeroRuntime    bool                       `json:"zeroRuntime"`
}
type ListyGroupSource struct {
	Key          json.RawMessage `json:"key"`
	Source       string          `json:"source"`
	StickySource *string         `json:"stickySource,omitempty"`
}
type ListyItem struct {
	GroupKey json.RawMessage `json:"groupKey,omitempty"`
	Key      json.RawMessage `json:"key"`
	Source   string          `json:"source"`
}
type ListyScrollControl struct {
	Config json.RawMessage `json:"config,omitempty"`
}
type LocaleSpec struct {
	Data map[string]json.RawMessage `json:"data"`
	Name string                     `json:"name"`
}
type MasonryConfig struct {
	Columns          ComputedValue          `json:"columns"`
	Events           []DOMListener          `json:"events"`
	Fresh            bool                   `json:"fresh"`
	Gutter           ComputedValue          `json:"gutter"`
	HashClass        string                 `json:"hashClass"`
	IconPrefix       string                 `json:"iconPrefix"`
	Items            []MasonryItem          `json:"items"`
	ItemsDeclared    bool                   `json:"itemsDeclared"`
	OnLayoutChange   *Binding               `json:"onLayoutChange,omitempty"`
	Queries          map[string]string      `json:"queries"`
	Renderer         *MasonryRendererConfig `json:"renderer,omitempty"`
	RendererColumns  []float64              `json:"rendererColumns"`
	RendererResponse bool                   `json:"rendererResponse"`
	RootPrefix       string                 `json:"rootPrefix"`
	Semantics        []SemanticState        `json:"semantics"`
	ZeroRuntime      bool                   `json:"zeroRuntime"`
}
type MasonryItem struct {
	Data   ComputedValue `json:"data"`
	Key    ComputedValue `json:"key"`
	Render bool          `json:"render"`
}
type MasonryRendererConfig struct {
	Bank    string  `json:"bank"`
	Binding Binding `json:"binding"`
	Version string  `json:"version"`
}
type MentionsConfig struct {
	AllowClear     bool             `json:"allowClear"`
	Binding        *ValueBinding    `json:"binding,omitempty"`
	CallerClass    string           `json:"callerClass"`
	ClearLabel     string           `json:"clearLabel"`
	Controlled     bool             `json:"controlled"`
	Count          *InputCount      `json:"count,omitempty"`
	Disabled       bool             `json:"disabled"`
	DisabledWhen   *Condition       `json:"disabledWhen,omitempty"`
	Events         []DOMListener    `json:"events"`
	Filter         bool             `json:"filter"`
	FilterExpr     *Expression      `json:"filterExpr,omitempty"`
	HashClass      string           `json:"hashClass"`
	IconPrefix     string           `json:"iconPrefix"`
	Loading        bool             `json:"loading"`
	OnBlur         *Binding         `json:"onBlur,omitempty"`
	OnChange       *Binding         `json:"onChange,omitempty"`
	OnClear        *Binding         `json:"onClear,omitempty"`
	OnFocus        *Binding         `json:"onFocus,omitempty"`
	OnKeyDown      *Binding         `json:"onKeyDown,omitempty"`
	OnKeyUp        *Binding         `json:"onKeyUp,omitempty"`
	OnPopupScroll  *Binding         `json:"onPopupScroll,omitempty"`
	OnPressEnter   *Binding         `json:"onPressEnter,omitempty"`
	OnResize       *Binding         `json:"onResize,omitempty"`
	OnSearch       *Binding         `json:"onSearch,omitempty"`
	OnSelect       *Binding         `json:"onSelect,omitempty"`
	Options        []MentionsOption `json:"options"`
	Placement      string           `json:"placement"`
	PopupClass     string           `json:"popupClass"`
	PopupContainer string           `json:"popupContainer"`
	Prefixes       []string         `json:"prefixes"`
	ReadOnly       bool             `json:"readOnly"`
	RootClass      string           `json:"rootClass"`
	RootPrefix     string           `json:"rootPrefix"`
	Rtl            bool             `json:"rtl"`
	Semantics      []SemanticState  `json:"semantics"`
	ShowCount      *bool            `json:"showCount,omitempty"`
	Size           string           `json:"size"`
	Split          string           `json:"split"`
	Status         string           `json:"status"`
	TextArea       InputTextArea    `json:"textArea"`
	ValidateSearch *Expression      `json:"validateSearch,omitempty"`
	Value          string           `json:"value"`
	Variant        string           `json:"variant"`
	VariantSource  VariantSource    `json:"variantSource"`
	ZeroRuntime    bool             `json:"zeroRuntime"`
}
type MentionsDefaults struct {
	AllowClear *InputClearSpec  `json:"allowClear,omitempty"`
	Semantic   SemanticDefaults `json:"semantic"`
	Variant    string           `json:"variant"`
}
type MentionsOption struct {
	Record ComputedValue `json:"record"`
	Source string        `json:"source"`
}
type MenuConfig struct {
	ActiveKey                 *string                  `json:"activeKey,omitempty"`
	BuiltinPlacements         *map[string]TooltipAlign `json:"builtinPlacements,omitempty"`
	CloseDelay                float64                  `json:"closeDelay"`
	DefaultOpenKeys           []string                 `json:"defaultOpenKeys"`
	DefaultSelectedKeys       []string                 `json:"defaultSelectedKeys"`
	Disabled                  bool                     `json:"disabled"`
	DisabledWhen              *Condition               `json:"disabledWhen,omitempty"`
	Events                    []DOMListener            `json:"events"`
	ForceSubMenuRender        bool                     `json:"forceSubMenuRender"`
	HashClass                 string                   `json:"hashClass"`
	IconPrefix                string                   `json:"iconPrefix"`
	InlineCollapsed           bool                     `json:"inlineCollapsed"`
	InlineCollapsedControlled bool                     `json:"inlineCollapsedControlled"`
	InlineIndent              float64                  `json:"inlineIndent"`
	Items                     []MenuItem               `json:"items"`
	Mode                      string                   `json:"mode"`
	Multiple                  bool                     `json:"multiple"`
	OnClick                   *Binding                 `json:"onClick,omitempty"`
	OnDeselect                *Binding                 `json:"onDeselect,omitempty"`
	OnKeyDown                 *Binding                 `json:"onKeyDown,omitempty"`
	OnOpenChange              *Binding                 `json:"onOpenChange,omitempty"`
	OnSelect                  *Binding                 `json:"onSelect,omitempty"`
	OpenBinding               *ValueBinding            `json:"openBinding,omitempty"`
	OpenCodec                 *Codec                   `json:"openCodec,omitempty"`
	OpenControlled            bool                     `json:"openControlled"`
	OpenDelay                 float64                  `json:"openDelay"`
	OpenKeys                  []string                 `json:"openKeys"`
	ParentOwner               *string                  `json:"parentOwner,omitempty"`
	PopupContainer            string                   `json:"popupContainer"`
	Primitive                 *bool                    `json:"primitive,omitempty"`
	RootPrefix                string                   `json:"rootPrefix"`
	Roots                     []float64                `json:"roots"`
	Selectable                bool                     `json:"selectable"`
	SelectedBinding           *ValueBinding            `json:"selectedBinding,omitempty"`
	SelectedCodec             *Codec                   `json:"selectedCodec,omitempty"`
	SelectedControlled        bool                     `json:"selectedControlled"`
	SelectedKeys              []string                 `json:"selectedKeys"`
	Semantics                 []SemanticState          `json:"semantics"`
	Sider                     *SiderOwner              `json:"sider,omitempty"`
	SuppressStructuralStyle   bool                     `json:"suppressStructuralStyle"`
	TabIndex                  float64                  `json:"tabIndex"`
	Theme                     string                   `json:"theme"`
	Trigger                   string                   `json:"trigger"`
	Warnings                  []DevWarning             `json:"warnings"`
	ZeroRuntime               bool                     `json:"zeroRuntime"`
}
type MenuDefaults struct {
	ExpandIcon *ContentRef      `json:"expandIcon,omitempty"`
	Semantic   SemanticDefaults `json:"semantic"`
}
type MenuItem struct {
	Children          []float64     `json:"children"`
	Danger            bool          `json:"danger"`
	Dashed            bool          `json:"dashed"`
	Disabled          bool          `json:"disabled"`
	Events            []DOMListener `json:"events"`
	HasExtra          bool          `json:"hasExtra"`
	HasIcon           bool          `json:"hasIcon"`
	ItemData          ComputedValue `json:"itemData"`
	Key               string        `json:"key"`
	OnClick           *Binding      `json:"onClick,omitempty"`
	OnMouseEnter      *Binding      `json:"onMouseEnter,omitempty"`
	OnMouseLeave      *Binding      `json:"onMouseLeave,omitempty"`
	OnTitleClick      *Binding      `json:"onTitleClick,omitempty"`
	OnTitleMouseEnter *Binding      `json:"onTitleMouseEnter,omitempty"`
	OnTitleMouseLeave *Binding      `json:"onTitleMouseLeave,omitempty"`
	OriginalKey       ComputedValue `json:"originalKey"`
	Parent            float64       `json:"parent"`
	PopupOffset       *[]float64    `json:"popupOffset,omitempty"`
	Theme             string        `json:"theme"`
	Title             *string       `json:"title,omitempty"`
	Type              string        `json:"type"`
}
type MessageArgs struct {
	Attrs        map[string]string `json:"attrs"`
	ClassName    string            `json:"className"`
	Content      *ContentNode      `json:"content,omitempty"`
	Duration     *ComputedValue    `json:"duration,omitempty"`
	Icon         *ContentNode      `json:"icon,omitempty"`
	Key          *ComputedValue    `json:"key,omitempty"`
	OnClick      *Binding          `json:"onClick,omitempty"`
	OnClose      *Binding          `json:"onClose,omitempty"`
	PauseOnHover *bool             `json:"pauseOnHover,omitempty"`
	Role         string            `json:"role"`
	Semantics    SemanticState     `json:"semantics"`
	Type         *string           `json:"type,omitempty"`
}
type MessageConfig struct {
	Container         *string                `json:"container,omitempty"`
	ContainerFallback *string                `json:"containerFallback,omitempty"`
	Defaults          MessageArgs            `json:"defaults"`
	Duration          ComputedValue          `json:"duration"`
	HashClass         string                 `json:"hashClass"`
	IconPrefix        string                 `json:"iconPrefix"`
	MaxCount          *float64               `json:"maxCount,omitempty"`
	PauseOnHover      bool                   `json:"pauseOnHover"`
	Renderer          *MessageRendererConfig `json:"renderer,omitempty"`
	RootPrefix        string                 `json:"rootPrefix"`
	Rtl               bool                   `json:"rtl"`
	Semantics         SemanticState          `json:"semantics"`
	Sources           []MessageArgs          `json:"sources"`
	Stack             bool                   `json:"stack"`
	StackBinding      *ValueBinding          `json:"stackBinding,omitempty"`
	Threshold         float64                `json:"threshold"`
	ThresholdBinding  *ValueBinding          `json:"thresholdBinding,omitempty"`
	Top               ComputedValue          `json:"top"`
	TransitionName    *string                `json:"transitionName,omitempty"`
	ZeroRuntime       bool                   `json:"zeroRuntime"`
}
type MessageConfigure struct {
	Container      *string        `json:"container,omitempty"`
	Duration       *ComputedValue `json:"duration,omitempty"`
	MaxCount       *float64       `json:"maxCount,omitempty"`
	PauseOnHover   *bool          `json:"pauseOnHover,omitempty"`
	Prefix         *string        `json:"prefix,omitempty"`
	Rtl            *bool          `json:"rtl,omitempty"`
	Semantics      *SemanticState `json:"semantics,omitempty"`
	Stack          *bool          `json:"stack,omitempty"`
	Threshold      *float64       `json:"threshold,omitempty"`
	Top            *ComputedValue `json:"top,omitempty"`
	TransitionName *string        `json:"transitionName,omitempty"`
}
type MessageDestroy struct {
	Key *ComputedValue `json:"key,omitempty"`
}
type MessageOpen struct {
	Args     *MessageArgs     `json:"args,omitempty"`
	Prepared *PreparedContent `json:"prepared,omitempty"`
	Source   *string          `json:"source,omitempty"`
}
type MessageRender struct {
	Data    ComputedValue `json:"data"`
	Key     ComputedValue `json:"key"`
	Version string        `json:"version"`
}
type MessageRendererConfig struct {
	Binding Binding `json:"binding"`
	Version string  `json:"version"`
}
type ModalClosableDefaults struct {
	Attrs     map[string]json.RawMessage `json:"attrs"`
	Boolean   *bool                      `json:"boolean,omitempty"`
	CloseIcon *ContentNode               `json:"closeIcon,omitempty"`
	Disabled  *bool                      `json:"disabled,omitempty"`
}
type ModalConfig struct {
	AfterClosableClose     *Binding                 `json:"afterClosableClose,omitempty"`
	AfterClose             *Binding                 `json:"afterClose,omitempty"`
	AfterOpenChange        *Binding                 `json:"afterOpenChange,omitempty"`
	Binding                *ValueBinding            `json:"binding,omitempty"`
	Centered               bool                     `json:"centered"`
	Closable               bool                     `json:"closable"`
	CloseDisabled          bool                     `json:"closeDisabled"`
	ConfirmLoading         bool                     `json:"confirmLoading"`
	ContainerSelector      string                   `json:"containerSelector"`
	DestroyOnHidden        bool                     `json:"destroyOnHidden"`
	Events                 []DOMListener            `json:"events"`
	FocusTrap              bool                     `json:"focusTrap"`
	FocusTriggerAfterClose bool                     `json:"focusTriggerAfterClose"`
	ForceRender            bool                     `json:"forceRender"`
	HashClass              string                   `json:"hashClass"`
	Height                 ComputedValue            `json:"height"`
	IconPrefix             string                   `json:"iconPrefix"`
	Inline                 bool                     `json:"inline"`
	Keyboard               bool                     `json:"keyboard"`
	Loading                bool                     `json:"loading"`
	Mask                   bool                     `json:"mask"`
	MaskBlur               bool                     `json:"maskBlur"`
	MaskClosable           bool                     `json:"maskClosable"`
	MaskTransitionName     string                   `json:"maskTransitionName"`
	MousePosition          *ModalMousePosition      `json:"mousePosition,omitempty"`
	OnCancel               *Binding                 `json:"onCancel,omitempty"`
	OnClosableClose        *Binding                 `json:"onClosableClose,omitempty"`
	OnOk                   *Binding                 `json:"onOk,omitempty"`
	Open                   bool                     `json:"open"`
	Parent                 *ModalServiceParent      `json:"parent,omitempty"`
	ResponsiveWidth        map[string]ComputedValue `json:"responsiveWidth"`
	RootPrefix             string                   `json:"rootPrefix"`
	Rtl                    bool                     `json:"rtl"`
	ScrollLock             bool                     `json:"scrollLock"`
	Semantics              []SemanticState          `json:"semantics"`
	TransitionName         string                   `json:"transitionName"`
	ValueCodec             *Codec                   `json:"valueCodec,omitempty"`
	Warnings               []DevWarning             `json:"warnings"`
	Width                  ComputedValue            `json:"width"`
	ZIndex                 *float64                 `json:"zIndex,omitempty"`
	ZeroRuntime            bool                     `json:"zeroRuntime"`
}
type ModalDefaults struct {
	Centered    *bool                    `json:"centered,omitempty"`
	Closable    *ModalClosableDefaults   `json:"closable,omitempty"`
	CloseIcon   *ContentNode             `json:"closeIcon,omitempty"`
	ErrorIcon   *ContentNode             `json:"errorIcon,omitempty"`
	Focusable   *DrawerFocusableDefaults `json:"focusable,omitempty"`
	InfoIcon    *ContentNode             `json:"infoIcon,omitempty"`
	Mask        *DrawerMaskDefaults      `json:"mask,omitempty"`
	Semantic    SemanticDefaults         `json:"semantic"`
	SuccessIcon *ContentNode             `json:"successIcon,omitempty"`
	WarningIcon *ContentNode             `json:"warningIcon,omitempty"`
}
type ModalMousePosition struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}
type ModalServiceConfig struct {
	Renderer *ModalServiceRenderer `json:"renderer,omitempty"`
	Sources  []ModalServiceItem    `json:"sources"`
}
type ModalServiceDestroy struct {
	All *bool          `json:"all,omitempty"`
	Key *ComputedValue `json:"key,omitempty"`
}
type ModalServiceItem struct {
	AfterClose      *Binding      `json:"afterClose,omitempty"`
	AutoFocusButton ComputedValue `json:"autoFocusButton"`
	Key             ComputedValue `json:"key"`
	ModalID         string        `json:"modalID"`
	OnCancel        *Binding      `json:"onCancel,omitempty"`
	OnOk            *Binding      `json:"onOk,omitempty"`
	Source          string        `json:"source"`
	Type            string        `json:"type"`
}
type ModalServiceOpen struct {
	Item     *ModalServiceItem `json:"item,omitempty"`
	Prepared *PreparedContent  `json:"prepared,omitempty"`
	Source   *string           `json:"source,omitempty"`
	Update   *bool             `json:"update,omitempty"`
}
type ModalServiceParent struct {
	CancelLoadingOverride *bool         `json:"cancelLoadingOverride,omitempty"`
	Key                   ComputedValue `json:"key"`
	OkLoadingOverride     *bool         `json:"okLoadingOverride,omitempty"`
	Owner                 string        `json:"owner"`
}
type ModalServiceRender struct {
	Data    ComputedValue `json:"data"`
	Key     ComputedValue `json:"key"`
	Version string        `json:"version"`
}
type ModalServiceRenderer struct {
	Binding Binding `json:"binding"`
	Version string  `json:"version"`
}
type Model struct {
	Codec   Codec           `json:"codec"`
	Initial json.RawMessage `json:"initial"`
	Name    string          `json:"name"`
}
type ModelPatch struct {
	Merge bool              `json:"merge"`
	Path  []json.RawMessage `json:"path"`
	Value json.RawMessage   `json:"value"`
}
type NotificationArgs struct {
	Actions         *ContentNode      `json:"actions,omitempty"`
	Attrs           map[string]string `json:"attrs"`
	ClassName       string            `json:"className"`
	Closable        *bool             `json:"closable,omitempty"`
	CloseAttrs      map[string]string `json:"closeAttrs,omitempty"`
	CloseIcon       *ContentNode      `json:"closeIcon,omitempty"`
	Description     *ContentNode      `json:"description,omitempty"`
	Duration        *ComputedValue    `json:"duration,omitempty"`
	Icon            *ContentNode      `json:"icon,omitempty"`
	Key             *ComputedValue    `json:"key,omitempty"`
	OnClick         *Binding          `json:"onClick,omitempty"`
	OnClosableClose *Binding          `json:"onClosableClose,omitempty"`
	OnClose         *Binding          `json:"onClose,omitempty"`
	PauseOnHover    *bool             `json:"pauseOnHover,omitempty"`
	Placement       *string           `json:"placement,omitempty"`
	Role            string            `json:"role"`
	Semantics       SemanticState     `json:"semantics"`
	ShowProgress    *bool             `json:"showProgress,omitempty"`
	Title           *ContentNode      `json:"title,omitempty"`
	Type            *string           `json:"type,omitempty"`
}
type NotificationConfig struct {
	Bottom            *float64                    `json:"bottom,omitempty"`
	CloseLabel        string                      `json:"closeLabel"`
	Container         *string                     `json:"container,omitempty"`
	ContainerFallback *string                     `json:"containerFallback,omitempty"`
	Defaults          NotificationArgs            `json:"defaults"`
	Duration          ComputedValue               `json:"duration"`
	HashClass         string                      `json:"hashClass"`
	IconPrefix        string                      `json:"iconPrefix"`
	MaxCount          *float64                    `json:"maxCount,omitempty"`
	PauseOnHover      bool                        `json:"pauseOnHover"`
	Placement         string                      `json:"placement"`
	Renderer          *NotificationRendererConfig `json:"renderer,omitempty"`
	RootPrefix        string                      `json:"rootPrefix"`
	Rtl               bool                        `json:"rtl"`
	Semantics         SemanticState               `json:"semantics"`
	ShowProgress      bool                        `json:"showProgress"`
	Sources           []NotificationArgs          `json:"sources"`
	Stack             bool                        `json:"stack"`
	StackBinding      *ValueBinding               `json:"stackBinding,omitempty"`
	Threshold         float64                     `json:"threshold"`
	ThresholdBinding  *ValueBinding               `json:"thresholdBinding,omitempty"`
	Top               *float64                    `json:"top,omitempty"`
	ZeroRuntime       bool                        `json:"zeroRuntime"`
}
type NotificationConfigure struct {
	Bottom       *float64       `json:"bottom,omitempty"`
	Closable     *bool          `json:"closable,omitempty"`
	CloseIcon    *ContentNode   `json:"closeIcon,omitempty"`
	Container    *string        `json:"container,omitempty"`
	Duration     *ComputedValue `json:"duration,omitempty"`
	MaxCount     *float64       `json:"maxCount,omitempty"`
	PauseOnHover *bool          `json:"pauseOnHover,omitempty"`
	Placement    *string        `json:"placement,omitempty"`
	Prefix       *string        `json:"prefix,omitempty"`
	Rtl          *bool          `json:"rtl,omitempty"`
	ShowProgress *bool          `json:"showProgress,omitempty"`
	Top          *float64       `json:"top,omitempty"`
}
type NotificationDefaults struct {
	CloseIcon *ContentNode     `json:"closeIcon,omitempty"`
	Semantic  SemanticDefaults `json:"semantic"`
}
type NotificationDestroy struct {
	Key *ComputedValue `json:"key,omitempty"`
}
type NotificationOpen struct {
	Args     *NotificationArgs `json:"args,omitempty"`
	Prepared *PreparedContent  `json:"prepared,omitempty"`
	Source   *string           `json:"source,omitempty"`
}
type NotificationRender struct {
	Data    ComputedValue `json:"data"`
	Key     ComputedValue `json:"key"`
	Version string        `json:"version"`
}
type NotificationRendererConfig struct {
	Binding Binding `json:"binding"`
	Version string  `json:"version"`
}
type OTPDefaults struct {
	Semantic SemanticDefaults `json:"semantic"`
	Variant  string           `json:"variant"`
}
type PageConfig struct {
	AssetPrefix     string           `json:"assetPrefix"`
	Build           string           `json:"build"`
	ContentRuntime  *ContentRuntime  `json:"contentRuntime,omitempty"`
	Development     *bool            `json:"development,omitempty"`
	Models          []Model          `json:"models"`
	Protocol        int              `json:"protocol"`
	Resources       []string         `json:"resources"`
	Scope           string           `json:"scope"`
	SemanticRuntime *SemanticRuntime `json:"semanticRuntime,omitempty"`
	ThemeRuntime    ThemeRuntime     `json:"themeRuntime"`
	Themes          []ThemeScope     `json:"themes"`
	Transport       Transport        `json:"transport"`
}
type PaginationConfig struct {
	Align               string                    `json:"align"`
	Binding             *ValueBinding             `json:"binding,omitempty"`
	Boundary            float64                   `json:"boundary"`
	Controlled          bool                      `json:"controlled"`
	Current             ComputedValue             `json:"current"`
	CustomRender        bool                      `json:"customRender"`
	CustomSizeChanger   *bool                     `json:"customSizeChanger,omitempty"`
	DefaultCurrent      ComputedValue             `json:"defaultCurrent"`
	DefaultPageSize     ComputedValue             `json:"defaultPageSize"`
	Disabled            bool                      `json:"disabled"`
	Events              []DOMListener             `json:"events"`
	GoBoolean           bool                      `json:"goBoolean"`
	GoButton            bool                      `json:"goButton"`
	HasTotal            bool                      `json:"hasTotal"`
	HashClass           string                    `json:"hashClass"`
	HideOnSinglePage    bool                      `json:"hideOnSinglePage"`
	IconPrefix          string                    `json:"iconPrefix"`
	ListParent          *bool                     `json:"listParent,omitempty"`
	Locale              map[string]string         `json:"locale"`
	OnChange            *Binding                  `json:"onChange,omitempty"`
	OnShowSizeChange    *Binding                  `json:"onShowSizeChange,omitempty"`
	PageSize            ComputedValue             `json:"pageSize"`
	PageSizeBinding     *ValueBinding             `json:"pageSizeBinding,omitempty"`
	PageSizeCodec       *Codec                    `json:"pageSizeCodec,omitempty"`
	PageSizeControlled  bool                      `json:"pageSizeControlled"`
	PageSizeOptions     []float64                 `json:"pageSizeOptions"`
	Queries             map[string]string         `json:"queries"`
	Quick               bool                      `json:"quick"`
	ReadOnly            bool                      `json:"readOnly"`
	Renderer            *PaginationRendererConfig `json:"renderer,omitempty"`
	Responsive          bool                      `json:"responsive"`
	RootPrefix          string                    `json:"rootPrefix"`
	Rtl                 bool                      `json:"rtl"`
	SelectID            string                    `json:"selectID"`
	Semantics           []SemanticState           `json:"semantics"`
	ShowLessItems       bool                      `json:"showLessItems"`
	ShowPrevNextJumpers bool                      `json:"showPrevNextJumpers"`
	ShowSizeChanger     bool                      `json:"showSizeChanger"`
	ShowTitle           bool                      `json:"showTitle"`
	Simple              bool                      `json:"simple"`
	Size                string                    `json:"size"`
	Total               float64                   `json:"total"`
	ValueCodec          *Codec                    `json:"valueCodec,omitempty"`
	Variant             string                    `json:"variant"`
	VariantSource       VariantSource             `json:"variantSource"`
	Warnings            []DevWarning              `json:"warnings"`
	ZeroRuntime         bool                      `json:"zeroRuntime"`
}
type PaginationDefaults struct {
	Semantic                     SemanticDefaults       `json:"semantic"`
	ShowSizeChanger              *bool                  `json:"showSizeChanger,omitempty"`
	SizeChanger                  *PaginationSizeChanger `json:"sizeChanger,omitempty"`
	TotalBoundaryShowSizeChanger *float64               `json:"totalBoundaryShowSizeChanger,omitempty"`
}
type PaginationRendererConfig struct {
	Bank    string  `json:"bank"`
	Binding Binding `json:"binding"`
	Version string  `json:"version"`
}
type PaginationSizeChanger struct {
	MatchWidth     *bool   `json:"matchWidth,omitempty"`
	Placement      *string `json:"placement,omitempty"`
	PopupClassName *string `json:"popupClassName,omitempty"`
	PopupContainer *string `json:"popupContainer,omitempty"`
	ShowSearch     *bool   `json:"showSearch,omitempty"`
	Virtual        *bool   `json:"virtual,omitempty"`
}
type PopconfirmConfig struct {
	Disabled        bool     `json:"disabled"`
	LoadingOverride bool     `json:"loadingOverride"`
	OnCancel        *Binding `json:"onCancel,omitempty"`
	OnConfirm       *Binding `json:"onConfirm,omitempty"`
	OnPopupClick    *Binding `json:"onPopupClick,omitempty"`
	Prefix          string   `json:"prefix"`
}
type PopconfirmDefaults struct {
	Arrow         *bool            `json:"arrow,omitempty"`
	EnterDelay    *float64         `json:"enterDelay,omitempty"`
	LeaveDelay    *float64         `json:"leaveDelay,omitempty"`
	PointAtCenter *bool            `json:"pointAtCenter,omitempty"`
	Semantic      SemanticDefaults `json:"semantic"`
	Trigger       *[]string        `json:"trigger,omitempty"`
}
type PopoverDefaults struct {
	Arrow         *bool            `json:"arrow,omitempty"`
	EnterDelay    *float64         `json:"enterDelay,omitempty"`
	LeaveDelay    *float64         `json:"leaveDelay,omitempty"`
	PointAtCenter *bool            `json:"pointAtCenter,omitempty"`
	Semantic      SemanticDefaults `json:"semantic"`
	Trigger       []string         `json:"trigger,omitempty"`
}
type PopoverOverlay struct {
	ContentBinding    *ValueBinding `json:"contentBinding,omitempty"`
	ContentRenderable bool          `json:"contentRenderable"`
	TitleBinding      *ValueBinding `json:"titleBinding,omitempty"`
	TitleRenderable   bool          `json:"titleRenderable"`
}
type PopoverPanelConfig struct {
	AntPrefix string          `json:"antPrefix"`
	Semantics []SemanticState `json:"semantics"`
}
type PreparedContent struct {
	Html   string       `json:"html"`
	Models []Model      `json:"models"`
	Owner  string       `json:"owner"`
	Source string       `json:"source"`
	Themes []ThemeScope `json:"themes"`
}
type ProgressConfig struct {
	AriaNowOverride     bool               `json:"ariaNowOverride"`
	Binding             *ValueBinding      `json:"binding,omitempty"`
	Events              []DOMListener      `json:"events"`
	FormatHTML          string             `json:"formatHTML"`
	FormatTemplate      *string            `json:"formatTemplate,omitempty"`
	FormatTitle         *string            `json:"formatTitle,omitempty"`
	GapDegreeBinding    *ValueBinding      `json:"gapDegreeBinding,omitempty"`
	GapPlacementBinding *ValueBinding      `json:"gapPlacementBinding,omitempty"`
	GradientId          string             `json:"gradientId"`
	IconPrefix          string             `json:"iconPrefix"`
	Icons               map[string]string  `json:"icons"`
	Parameters          ProgressParameters `json:"parameters"`
	Semantics           []SemanticState    `json:"semantics"`
	StepCountBinding    *ValueBinding      `json:"stepCountBinding,omitempty"`
	StepGapBinding      *ValueBinding      `json:"stepGapBinding,omitempty"`
	SuccessBinding      *ValueBinding      `json:"successBinding,omitempty"`
	Warnings            []DevWarning       `json:"warnings"`
}
type ProgressIndicatorConfig struct {
	Semantics []SemanticState `json:"semantics"`
}
type ProgressParameters struct {
	Bright               bool           `json:"bright"`
	Color                string         `json:"color"`
	ColorKind            string         `json:"colorKind"`
	Colors               []string       `json:"colors"`
	CustomFormat         bool           `json:"customFormat"`
	CustomRounded        float64        `json:"customRounded"`
	GapDegree            float64        `json:"gapDegree"`
	GapPlacement         string         `json:"gapPlacement"`
	GradientDirection    string         `json:"gradientDirection"`
	GradientFrom         string         `json:"gradientFrom"`
	GradientTo           string         `json:"gradientTo"`
	HasGap               bool           `json:"hasGap"`
	HasGradientDirection bool           `json:"hasGradientDirection"`
	HasSizeHeight        bool           `json:"hasSizeHeight"`
	HasSizeWidth         bool           `json:"hasSizeWidth"`
	HasStrokeWidth       bool           `json:"hasStrokeWidth"`
	HasSuccess           bool           `json:"hasSuccess"`
	InfoAlign            string         `json:"infoAlign"`
	InfoPosition         string         `json:"infoPosition"`
	LegacyWidth          float64        `json:"legacyWidth"`
	Linecap              string         `json:"linecap"`
	Percent              float64        `json:"percent"`
	RailColor            string         `json:"railColor"`
	Rounding             string         `json:"rounding"`
	Rtl                  bool           `json:"rtl"`
	ShowInfo             bool           `json:"showInfo"`
	SizeHeight           float64        `json:"sizeHeight"`
	SizeKind             string         `json:"sizeKind"`
	SizePreset           string         `json:"sizePreset"`
	SizeWidth            float64        `json:"sizeWidth"`
	SizeWidthIsString    bool           `json:"sizeWidthIsString"`
	SizeWidthText        string         `json:"sizeWidthText"`
	Status               string         `json:"status"`
	StepsCount           float64        `json:"stepsCount"`
	StepsGap             float64        `json:"stepsGap"`
	StepsKind            string         `json:"stepsKind"`
	Stops                []ProgressStop `json:"stops"`
	StrokeWidth          float64        `json:"strokeWidth"`
	SuccessColor         string         `json:"successColor"`
	SuccessPercent       float64        `json:"successPercent"`
	Type                 string         `json:"type"`
}
type ProgressStop struct {
	Color    string  `json:"color"`
	Key      string  `json:"key"`
	Position float64 `json:"position"`
	Valid    bool    `json:"valid"`
}
type QRCodeConfig struct {
	BgColor      string          `json:"bgColor"`
	Binding      *ValueBinding   `json:"binding,omitempty"`
	Color        *string         `json:"color,omitempty"`
	Events       []DOMListener   `json:"events"`
	HashClass    string          `json:"hashClass"`
	Icon         string          `json:"icon"`
	IconRatio    *float64        `json:"iconRatio,omitempty"`
	Input        QRCodePlanInput `json:"input"`
	LevelBinding *ValueBinding   `json:"levelBinding,omitempty"`
	OnRefresh    *Binding        `json:"onRefresh,omitempty"`
	RenderMode   *string         `json:"renderMode,omitempty"`
	Semantics    []SemanticState `json:"semantics"`
	SizeBinding  *ValueBinding   `json:"sizeBinding,omitempty"`
	Status       string          `json:"status"`
	Type         string          `json:"type"`
	Warnings     []DevWarning    `json:"warnings,omitempty"`
	ZeroRuntime  bool            `json:"zeroRuntime"`
}
type QRCodeExcavation struct {
	H float64 `json:"h"`
	W float64 `json:"w"`
	X float64 `json:"x"`
	Y float64 `json:"y"`
}
type QRCodeImage struct {
	CrossOrigin string            `json:"crossOrigin"`
	Excavation  *QRCodeExcavation `json:"excavation,omitempty"`
	H           float64           `json:"h"`
	Opacity     float64           `json:"opacity"`
	W           float64           `json:"w"`
	X           float64           `json:"x"`
	Y           float64           `json:"y"`
}
type QRCodePlan struct {
	Cells    [][]bool     `json:"cells"`
	Image    *QRCodeImage `json:"image,omitempty"`
	Margin   float64      `json:"margin"`
	NumCells float64      `json:"numCells"`
	Path     string       `json:"path"`
	SvgPath  string       `json:"svgPath"`
}
type QRCodePlanInput struct {
	BoostLevel *bool           `json:"boostLevel,omitempty"`
	Icon       bool            `json:"icon"`
	IconHeight float64         `json:"iconHeight"`
	IconWidth  float64         `json:"iconWidth"`
	Level      string          `json:"level"`
	MarginSize *float64        `json:"marginSize,omitempty"`
	Size       float64         `json:"size"`
	Value      json.RawMessage `json:"value"`
}
type RadioConfig struct {
	AntPrefix      string          `json:"antPrefix"`
	Binding        *ValueBinding   `json:"binding,omitempty"`
	Button         bool            `json:"button"`
	Checked        bool            `json:"checked"`
	Click          *Binding        `json:"click,omitempty"`
	Controlled     bool            `json:"controlled"`
	Disabled       bool            `json:"disabled"`
	DisabledWhen   *Condition      `json:"disabledWhen,omitempty"`
	EventValue     json.RawMessage `json:"eventValue"`
	Events         []DOMListener   `json:"events"`
	Group          *RadioContext   `json:"group,omitempty"`
	OnChange       *Binding        `json:"onChange,omitempty"`
	Semantics      []SemanticState `json:"semantics"`
	Stored         json.RawMessage `json:"stored,omitempty"`
	Value          ComputedValue   `json:"value"`
	Warnings       []DevWarning    `json:"warnings,omitempty"`
	WrapperChecked bool            `json:"wrapperChecked"`
}
type RadioContext struct {
	Block         bool           `json:"block"`
	Disabled      bool           `json:"disabled"`
	InForm        bool           `json:"inForm"`
	Item          Codec          `json:"item"`
	ItemSemantics *SemanticState `json:"itemSemantics,omitempty"`
	Name          *string        `json:"name,omitempty"`
	OptionType    string         `json:"optionType"`
	Owner         string         `json:"owner"`
	Prefix        string         `json:"prefix"`
	Value         ComputedValue  `json:"value"`
}
type RadioGroupConfig struct {
	AntPrefix  string          `json:"antPrefix"`
	Binding    *ValueBinding   `json:"binding,omitempty"`
	Context    RadioContext    `json:"context"`
	Controlled bool            `json:"controlled"`
	Events     []DOMListener   `json:"events"`
	OnChange   *Binding        `json:"onChange,omitempty"`
	Semantics  []SemanticState `json:"semantics"`
}
type RangePickerDefaults struct {
	Class     string            `json:"class"`
	Separator *ContentNode      `json:"separator,omitempty"`
	Style     map[string]string `json:"style"`
	Variant   string            `json:"variant"`
}
type RateConfig struct {
	AllowClear    bool                `json:"allowClear"`
	AllowHalf     bool                `json:"allowHalf"`
	AutoFocus     bool                `json:"autoFocus"`
	Binding       *ValueBinding       `json:"binding,omitempty"`
	Controlled    bool                `json:"controlled"`
	Count         float64             `json:"count"`
	CustomRender  bool                `json:"customRender"`
	DefaultValue  ComputedValue       `json:"defaultValue"`
	Disabled      bool                `json:"disabled"`
	DisabledWhen  *Condition          `json:"disabledWhen,omitempty"`
	Events        []DOMListener       `json:"events"`
	HashClass     string              `json:"hashClass"`
	Keyboard      bool                `json:"keyboard"`
	OnBlur        *Binding            `json:"onBlur,omitempty"`
	OnChange      *Binding            `json:"onChange,omitempty"`
	OnFocus       *Binding            `json:"onFocus,omitempty"`
	OnHoverChange *Binding            `json:"onHoverChange,omitempty"`
	OnKeyDown     *Binding            `json:"onKeyDown,omitempty"`
	OnMouseEnter  *Binding            `json:"onMouseEnter,omitempty"`
	OnMouseLeave  *Binding            `json:"onMouseLeave,omitempty"`
	Renderer      *RateRendererConfig `json:"renderer,omitempty"`
	Rtl           bool                `json:"rtl"`
	Semantics     []SemanticState     `json:"semantics"`
	TabIndex      float64             `json:"tabIndex"`
	Value         ComputedValue       `json:"value"`
	ValueCodec    Codec               `json:"valueCodec"`
	ZeroRuntime   bool                `json:"zeroRuntime"`
}
type RateRendererConfig struct {
	Bank     string        `json:"bank"`
	Binding  Binding       `json:"binding"`
	Disabled bool          `json:"disabled"`
	Display  ComputedValue `json:"display"`
	Focused  bool          `json:"focused"`
	Version  string        `json:"version"`
}
type Resource struct {
	Build   string   `json:"build"`
	Css     []Asset  `json:"css"`
	Id      string   `json:"id"`
	Imports []string `json:"imports"`
	Js      []Asset  `json:"js"`
}
type Response struct {
	Build      string            `json:"build"`
	Error      *string           `json:"error,omitempty"`
	Fragments  []Fragment        `json:"fragments"`
	Operations []Command         `json:"operations"`
	Outcome    string            `json:"outcome"`
	Protocol   int               `json:"protocol"`
	Region     string            `json:"region"`
	Request    string            `json:"request"`
	Resources  []Resource        `json:"resources"`
	Revision   int               `json:"revision"`
	Scope      string            `json:"scope"`
	Sequence   int               `json:"sequence"`
	Validation *ValidationResult `json:"validation,omitempty"`
}
type ResultConfig struct {
	Events     []DOMListener   `json:"events"`
	IconPrefix string          `json:"iconPrefix"`
	Semantics  []SemanticState `json:"semantics"`
	Warnings   []DevWarning    `json:"warnings,omitempty"`
}
type SegmentedConfig struct {
	Binding      *ValueBinding     `json:"binding,omitempty"`
	ChangeCodec  Codec             `json:"changeCodec"`
	Controlled   bool              `json:"controlled"`
	DefaultValue ComputedValue     `json:"defaultValue"`
	Disabled     bool              `json:"disabled"`
	DisabledWhen *Condition        `json:"disabledWhen,omitempty"`
	Events       []DOMListener     `json:"events"`
	HashClass    string            `json:"hashClass"`
	MotionName   string            `json:"motionName"`
	Name         *string           `json:"name,omitempty"`
	OnChange     *Binding          `json:"onChange,omitempty"`
	Options      []SegmentedOption `json:"options"`
	Semantics    []SemanticState   `json:"semantics"`
	Value        ComputedValue     `json:"value"`
	ValueCodec   Codec             `json:"valueCodec"`
	Vertical     bool              `json:"vertical"`
	ZeroRuntime  bool              `json:"zeroRuntime"`
}
type SegmentedOption struct {
	Disabled bool          `json:"disabled"`
	Value    ComputedValue `json:"value"`
}
type SelectBoxConfig struct {
	AllowClear               bool                    `json:"allowClear"`
	Animation                *string                 `json:"animation,omitempty"`
	AutoClearSearchValue     bool                    `json:"autoClearSearchValue"`
	AutoComplete             *string                 `json:"autoComplete,omitempty"`
	AutoFocus                bool                    `json:"autoFocus"`
	Backfill                 *bool                   `json:"backfill,omitempty"`
	BaseSelect               *ComputedValue          `json:"baseSelect,omitempty"`
	BaseSelectComponent      *string                 `json:"baseSelectComponent,omitempty"`
	BaseSelectParts          []string                `json:"baseSelectParts,omitempty"`
	BaseSelectTag            *bool                   `json:"baseSelectTag,omitempty"`
	Binding                  *ValueBinding           `json:"binding,omitempty"`
	BuiltinPlacements        map[string]TooltipAlign `json:"builtinPlacements,omitempty"`
	CallerClass              string                  `json:"callerClass"`
	ChangeCodec              Codec                   `json:"changeCodec"`
	ClearLabel               string                  `json:"clearLabel"`
	ClearTabIndex            *int                    `json:"clearTabIndex,omitempty"`
	CompactClass             string                  `json:"compactClass"`
	Controlled               bool                    `json:"controlled"`
	CustomInput              *SelectCustomInput      `json:"customInput,omitempty"`
	DefaultActiveFirstOption bool                    `json:"defaultActiveFirstOption"`
	Disabled                 bool                    `json:"disabled"`
	DisabledWhen             *Condition              `json:"disabledWhen,omitempty"`
	Events                   []DOMListener           `json:"events"`
	FieldNames               SelectFieldNames        `json:"fieldNames"`
	FilterExpr               *Expression             `json:"filterExpr,omitempty"`
	FilterOption             bool                    `json:"filterOption"`
	FilterSort               *Expression             `json:"filterSort,omitempty"`
	ForceArrow               *bool                   `json:"forceArrow,omitempty"`
	HasFeedback              bool                    `json:"hasFeedback"`
	HashClass                string                  `json:"hashClass"`
	HideSelected             *bool                   `json:"hideSelected,omitempty"`
	LabelInValue             bool                    `json:"labelInValue"`
	ListHeight               float64                 `json:"listHeight"`
	ListItemHeight           float64                 `json:"listItemHeight"`
	Loading                  bool                    `json:"loading"`
	MaxCount                 *int                    `json:"maxCount,omitempty"`
	MaxTagCount              json.RawMessage         `json:"maxTagCount,omitempty"`
	MaxTagTextLength         *float64                `json:"maxTagTextLength,omitempty"`
	Mode                     string                  `json:"mode"`
	OnActive                 *Binding                `json:"onActive,omitempty"`
	OnBlur                   *Binding                `json:"onBlur,omitempty"`
	OnChange                 *Binding                `json:"onChange,omitempty"`
	OnClear                  *Binding                `json:"onClear,omitempty"`
	OnDeselect               *Binding                `json:"onDeselect,omitempty"`
	OnFocus                  *Binding                `json:"onFocus,omitempty"`
	OnInputKeyDown           *Binding                `json:"onInputKeyDown,omitempty"`
	OnOpenChange             *Binding                `json:"onOpenChange,omitempty"`
	OnPopupScroll            *Binding                `json:"onPopupScroll,omitempty"`
	OnSearch                 *Binding                `json:"onSearch,omitempty"`
	OnSelect                 *Binding                `json:"onSelect,omitempty"`
	Open                     bool                    `json:"open"`
	OpenControlled           bool                    `json:"openControlled"`
	OpenOnFocus              *bool                   `json:"openOnFocus,omitempty"`
	OptionFilterProp         []string                `json:"optionFilterProp"`
	OptionLabelProp          string                  `json:"optionLabelProp"`
	OptionMetadata           []SelectOptionMetadata  `json:"optionMetadata"`
	Options                  json.RawMessage         `json:"options"`
	OptionsExpr              *Expression             `json:"optionsExpr,omitempty"`
	OptionsSource            *SelectOptionsSource    `json:"optionsSource,omitempty"`
	OwnsPresentationContent  bool                    `json:"ownsPresentationContent"`
	Placement                string                  `json:"placement"`
	PlacementBinding         *ValueBinding           `json:"placementBinding,omitempty"`
	PopupAlign               *TooltipAlign           `json:"popupAlign,omitempty"`
	PopupClassName           string                  `json:"popupClassName"`
	PopupContainer           string                  `json:"popupContainer"`
	PopupMatchSelectWidth    json.RawMessage         `json:"popupMatchSelectWidth"`
	PopupOverflow            *string                 `json:"popupOverflow,omitempty"`
	PopupStyle               map[string]string       `json:"popupStyle"`
	PopupTemplate            *string                 `json:"popupTemplate,omitempty"`
	PreparedContent          bool                    `json:"preparedContent"`
	Presentation             map[string]SelectSlot   `json:"presentation"`
	ProviderSuffixConditions []Expression            `json:"providerSuffixConditions,omitempty"`
	Renderer                 *SelectRendererConfig   `json:"renderer,omitempty"`
	RootClass                string                  `json:"rootClass"`
	SearchControlled         bool                    `json:"searchControlled"`
	SearchEnabled            bool                    `json:"searchEnabled"`
	SearchValue              string                  `json:"searchValue"`
	Semantics                []SemanticState         `json:"semantics"`
	ShowArrow                bool                    `json:"showArrow"`
	ShowScrollBar            *bool                   `json:"showScrollBar,omitempty"`
	SizeBinding              *ValueBinding           `json:"sizeBinding,omitempty"`
	Status                   string                  `json:"status"`
	SuffixConditions         []Expression            `json:"suffixConditions,omitempty"`
	TokenSeparatorExpr       *Expression             `json:"tokenSeparatorExpr,omitempty"`
	TokenSeparators          []string                `json:"tokenSeparators"`
	TransitionName           *string                 `json:"transitionName,omitempty"`
	Value                    json.RawMessage         `json:"value,omitempty"`
	ValueCodec               Codec                   `json:"valueCodec"`
	Variant                  string                  `json:"variant"`
	VariantSource            VariantSource           `json:"variantSource"`
	Virtual                  bool                    `json:"virtual"`
}
type SelectClearSpec struct {
	Disabled *bool           `json:"disabled,omitempty"`
	Enabled  bool            `json:"enabled"`
	Icon     *ContentNode    `json:"icon,omitempty"`
	Label    json.RawMessage `json:"label,omitempty"`
	Object   bool            `json:"object"`
	TabIndex *int            `json:"tabIndex,omitempty"`
}
type SelectControl struct {
	Action string              `json:"action"`
	Focus  *SelectFocusOptions `json:"focus,omitempty"`
	Scroll json.RawMessage     `json:"scroll,omitempty"`
	Value  *ComputedValue      `json:"value,omitempty"`
}
type SelectCustomInput struct {
	Id         string   `json:"id"`
	OwnedAttrs []string `json:"ownedAttrs,omitempty"`
	Root       string   `json:"root"`
	ValueOwned bool     `json:"valueOwned"`
}
type SelectDefaults struct {
	AllowClear           *SelectClearSpec   `json:"allowClear,omitempty"`
	AutoComplete         *string            `json:"autoComplete,omitempty"`
	ClearIcon            *ContentNode       `json:"clearIcon,omitempty"`
	LoadingIcon          *ContentNode       `json:"loadingIcon,omitempty"`
	MenuItemSelectedIcon *ContentNode       `json:"menuItemSelectedIcon,omitempty"`
	RemoveIcon           *ContentNode       `json:"removeIcon,omitempty"`
	SearchIcon           *ContentNode       `json:"searchIcon,omitempty"`
	Semantic             SemanticDefaults   `json:"semantic"`
	ShowSearch           *SelectSearchSpec  `json:"showSearch,omitempty"`
	SuffixIcon           *ContentNode       `json:"suffixIcon,omitempty"`
	SuffixRender         []SelectSuffixRule `json:"suffixRender,omitempty"`
	Variant              string             `json:"variant"`
}
type SelectFieldNames struct {
	GroupLabel string `json:"groupLabel"`
	Label      string `json:"label"`
	Options    string `json:"options"`
	Value      string `json:"value"`
}
type SelectFocusOptions struct {
	FocusVisible  *bool `json:"focusVisible,omitempty"`
	PreventScroll bool  `json:"preventScroll"`
}
type SelectOptionMetadata struct {
	Labels   json.RawMessage `json:"labels,omitempty"`
	Path     []int           `json:"path"`
	StyleKey *string         `json:"styleKey,omitempty"`
}
type SelectOptionsSource struct {
	Binding Binding `json:"binding"`
	Model   string  `json:"model"`
}
type SelectRendererConfig struct {
	Banks   map[string]string `json:"banks"`
	Binding Binding           `json:"binding"`
	Label   bool              `json:"label"`
	Option  bool              `json:"option"`
	Popup   bool              `json:"popup"`
	Rest    bool              `json:"rest"`
	Tag     bool              `json:"tag"`
	Version string            `json:"version"`
}
type SelectSearchProperties struct {
	Names []string `json:"names"`
}
type SelectSearchSpec struct {
	AutoClearSearchValue *bool                   `json:"autoClearSearchValue,omitempty"`
	Enabled              bool                    `json:"enabled"`
	FilterExpr           *Expression             `json:"filterExpr,omitempty"`
	FilterOption         *bool                   `json:"filterOption,omitempty"`
	FilterSort           *Expression             `json:"filterSort,omitempty"`
	Object               bool                    `json:"object"`
	OnSearch             *Binding                `json:"onSearch,omitempty"`
	OptionFilterProp     *SelectSearchProperties `json:"optionFilterProp,omitempty"`
	SearchIcon           *ContentNode            `json:"searchIcon,omitempty"`
	SearchValue          *string                 `json:"searchValue,omitempty"`
}
type SelectSlot struct {
	Boolean *bool    `json:"boolean,omitempty"`
	Content *string  `json:"content,omitempty"`
	Kind    string   `json:"kind"`
	Number  *float64 `json:"number,omitempty"`
	Text    *string  `json:"text,omitempty"`
}
type SelectSuffixRule struct {
	Content *ContentNode `json:"content,omitempty"`
	When    Expression   `json:"when"`
}
type SemanticDefaults struct {
	Class      string               `json:"class"`
	ClassNames map[string]string    `json:"classNames"`
	Resolve    *SemanticResolverRef `json:"resolve,omitempty"`
	Style      map[string]string    `json:"style"`
	Styles     []SemanticStyle      `json:"styles"`
}
type SemanticResolverDefinition struct {
	Component string `json:"component"`
	Name      string `json:"name"`
}
type SemanticResolverRef struct {
	Component string `json:"component"`
	Name      string `json:"name"`
	Registry  string `json:"registry"`
}
type SemanticRuntime struct {
	Definitions []SemanticResolverDefinition `json:"definitions"`
	Stamp       string                       `json:"stamp"`
}
type SemanticState struct {
	ClassNames map[string]string `json:"classNames"`
	Key        string            `json:"key"`
	Styles     []SemanticStyle   `json:"styles"`
}
type SemanticStyle struct {
	NumberProperties []string          `json:"numberProperties,omitempty"`
	Order            []string          `json:"order,omitempty"`
	Part             string            `json:"part"`
	Properties       map[string]string `json:"properties"`
}
type SiderOptions struct {
	Binding      *ValueBinding `json:"binding,omitempty"`
	Breakpoint   string        `json:"breakpoint"`
	Collapsed    bool          `json:"collapsed"`
	Collapsible  bool          `json:"collapsible"`
	Controlled   bool          `json:"controlled"`
	IconPrefix   string        `json:"iconPrefix"`
	OnBreakpoint *Binding      `json:"onBreakpoint,omitempty"`
	OnCollapse   *Binding      `json:"onCollapse,omitempty"`
	Prepared     bool          `json:"prepared"`
	Reverse      bool          `json:"reverse"`
	Trigger      string        `json:"trigger"`
	Zero         bool          `json:"zero"`
}
type SiderOwner struct {
	Collapsed bool   `json:"collapsed"`
	Owner     string `json:"owner"`
}
type SkeletonConfig struct {
	Active    bool            `json:"active"`
	Kind      string          `json:"kind"`
	Rows      int             `json:"rows"`
	Semantics []SemanticState `json:"semantics"`
	Warnings  []DevWarning    `json:"warnings,omitempty"`
}
type SliderConfig struct {
	AllowCross          bool             `json:"allowCross"`
	AriaDescribedBy     json.RawMessage  `json:"ariaDescribedBy,omitempty"`
	AriaLabel           json.RawMessage  `json:"ariaLabel"`
	AriaLabelledBy      json.RawMessage  `json:"ariaLabelledBy"`
	AriaRequired        *bool            `json:"ariaRequired,omitempty"`
	AriaValueText       []Expression     `json:"ariaValueText"`
	AriaValueTextSingle bool             `json:"ariaValueTextSingle"`
	AutoFocus           bool             `json:"autoFocus"`
	Binding             *ValueBinding    `json:"binding,omitempty"`
	ChangeCodec         Codec            `json:"changeCodec"`
	Controlled          bool             `json:"controlled"`
	Count               *float64         `json:"count,omitempty"`
	DefaultValue        json.RawMessage  `json:"defaultValue,omitempty"`
	Disabled            json.RawMessage  `json:"disabled"`
	DisabledWhen        *Condition       `json:"disabledWhen,omitempty"`
	DotStyles           []SliderDotStyle `json:"dotStyles"`
	Dots                bool             `json:"dots"`
	DraggableTrack      bool             `json:"draggableTrack"`
	Editable            bool             `json:"editable"`
	Events              []DOMListener    `json:"events"`
	HandleDisabledWhen  []Condition      `json:"handleDisabledWhen,omitempty"`
	HandleStyles        []SemanticStyle  `json:"handleStyles"`
	HashClass           string           `json:"hashClass"`
	IconPrefix          string           `json:"iconPrefix"`
	Included            bool             `json:"included"`
	Keyboard            bool             `json:"keyboard"`
	Marks               []SliderMark     `json:"marks"`
	Max                 float64          `json:"max"`
	MaxCount            *float64         `json:"maxCount,omitempty"`
	Min                 float64          `json:"min"`
	MinCount            float64          `json:"minCount"`
	OnAfterChange       *Binding         `json:"onAfterChange,omitempty"`
	OnBeforeChange      *Binding         `json:"onBeforeChange,omitempty"`
	OnBlur              *Binding         `json:"onBlur,omitempty"`
	OnChange            *Binding         `json:"onChange,omitempty"`
	OnChangeComplete    *Binding         `json:"onChangeComplete,omitempty"`
	OnFocus             *Binding         `json:"onFocus,omitempty"`
	Pushable            ComputedValue    `json:"pushable"`
	RailStyle           SemanticStyle    `json:"railStyle"`
	Range               bool             `json:"range"`
	Reverse             bool             `json:"reverse"`
	RootPrefix          string           `json:"rootPrefix"`
	Rtl                 bool             `json:"rtl"`
	Semantics           []SemanticState  `json:"semantics"`
	StartPoint          *float64         `json:"startPoint,omitempty"`
	Step                ComputedValue    `json:"step"`
	TabIndex            json.RawMessage  `json:"tabIndex"`
	TooltipActiveHandle bool             `json:"tooltipActiveHandle"`
	TooltipEnabled      bool             `json:"tooltipEnabled"`
	TooltipFormatter    *Expression      `json:"tooltipFormatter,omitempty"`
	TooltipOpen         *bool            `json:"tooltipOpen,omitempty"`
	Track               bool             `json:"track"`
	TrackStyles         []SemanticStyle  `json:"trackStyles"`
	Value               json.RawMessage  `json:"value,omitempty"`
	ValueCodec          Codec            `json:"valueCodec"`
	Vertical            bool             `json:"vertical"`
	ZeroRuntime         bool             `json:"zeroRuntime"`
}
type SliderDotStyle struct {
	Active SemanticStyle `json:"active"`
	Normal SemanticStyle `json:"normal"`
	Value  float64       `json:"value"`
}
type SliderMark struct {
	Style SemanticStyle `json:"style"`
	Value float64       `json:"value"`
}
type SpaceConfig struct {
	Events    []DOMListener   `json:"events"`
	Kind      string          `json:"kind"`
	Semantics []SemanticState `json:"semantics"`
	Warnings  []DevWarning    `json:"warnings,omitempty"`
}
type SpaceDefaults struct {
	Semantic SemanticDefaults `json:"semantic"`
	Size     *SpaceSize       `json:"size,omitempty"`
}
type SpaceGap struct {
	Number *float64 `json:"number,omitempty"`
	Preset *string  `json:"preset,omitempty"`
}
type SpaceSize struct {
	Horizontal SpaceGap `json:"horizontal"`
	Pair       bool     `json:"pair"`
	Vertical   SpaceGap `json:"vertical"`
}
type SpinConfig struct {
	AriaBusyOverride bool            `json:"ariaBusyOverride"`
	Auto             bool            `json:"auto"`
	Binding          *ValueBinding   `json:"binding,omitempty"`
	CustomIndicator  bool            `json:"customIndicator"`
	Delay            float64         `json:"delay"`
	EmptyIndicator   bool            `json:"emptyIndicator"`
	Events           []DOMListener   `json:"events"`
	Fullscreen       bool            `json:"fullscreen"`
	HasChildren      bool            `json:"hasChildren"`
	HasPercent       bool            `json:"hasPercent"`
	Percent          float64         `json:"percent"`
	PercentBinding   *ValueBinding   `json:"percentBinding,omitempty"`
	Semantics        []SemanticState `json:"semantics"`
	Spinning         bool            `json:"spinning"`
	Warnings         []DevWarning    `json:"warnings,omitempty"`
}
type SpinDefaults struct {
	EmptyIndicator *bool            `json:"emptyIndicator,omitempty"`
	Indicator      *ContentRef      `json:"indicator,omitempty"`
	IndicatorNode  *ContentNode     `json:"indicatorNode,omitempty"`
	Semantic       SemanticDefaults `json:"semantic"`
}
type SplitterConfig struct {
	Binding              *ValueBinding   `json:"binding,omitempty"`
	CollapseMotion       bool            `json:"collapseMotion"`
	CustomDraggerIcon    bool            `json:"customDraggerIcon"`
	CustomEndIcon        bool            `json:"customEndIcon"`
	CustomStartIcon      bool            `json:"customStartIcon"`
	DestroyOnHidden      bool            `json:"destroyOnHidden"`
	Events               []DOMListener   `json:"events"`
	HashClass            string          `json:"hashClass"`
	Lazy                 bool            `json:"lazy"`
	OnCollapse           *Binding        `json:"onCollapse,omitempty"`
	OnDraggerDoubleClick *Binding        `json:"onDraggerDoubleClick,omitempty"`
	OnResize             *Binding        `json:"onResize,omitempty"`
	OnResizeEnd          *Binding        `json:"onResizeEnd,omitempty"`
	OnResizeStart        *Binding        `json:"onResizeStart,omitempty"`
	Orientation          string          `json:"orientation"`
	Panels               []SplitterPanel `json:"panels"`
	ResetBinding         *ValueBinding   `json:"resetBinding,omitempty"`
	RootPrefix           string          `json:"rootPrefix"`
	Rtl                  bool            `json:"rtl"`
	Semantics            []SemanticState `json:"semantics"`
	ValueCodec           *Codec          `json:"valueCodec,omitempty"`
	Warnings             []DevWarning    `json:"warnings"`
	ZeroRuntime          bool            `json:"zeroRuntime"`
}
type SplitterPanel struct {
	CollapseEnd      bool          `json:"collapseEnd"`
	CollapseStart    bool          `json:"collapseStart"`
	DefaultSize      ComputedValue `json:"defaultSize"`
	DestroyOnHidden  bool          `json:"destroyOnHidden"`
	Max              ComputedValue `json:"max"`
	Min              ComputedValue `json:"min"`
	Resizable        bool          `json:"resizable"`
	ResizableBinding *ValueBinding `json:"resizableBinding,omitempty"`
	ShowCollapseIcon string        `json:"showCollapseIcon"`
	Size             ComputedValue `json:"size"`
}
type StateViewConfig struct {
	Show *Condition    `json:"show,omitempty"`
	Text *ValueBinding `json:"text,omitempty"`
}
type StatisticConfig struct {
	Events      []DOMListener         `json:"events"`
	HashClass   string                `json:"hashClass"`
	Semantics   []SemanticState       `json:"semantics"`
	Timer       *StatisticTimerConfig `json:"timer,omitempty"`
	Warnings    []DevWarning          `json:"warnings,omitempty"`
	ZeroRuntime bool                  `json:"zeroRuntime"`
}
type StatisticTimerConfig struct {
	ChangeCodec Codec         `json:"changeCodec"`
	Format      string        `json:"format"`
	OnChange    *Binding      `json:"onChange,omitempty"`
	OnFinish    *Binding      `json:"onFinish,omitempty"`
	Type        string        `json:"type"`
	Value       ComputedValue `json:"value"`
}
type StepPlanInput struct {
	Current        float64          `json:"current"`
	Direction      string           `json:"direction"`
	Initial        float64          `json:"initial"`
	Items          []StepPlanSource `json:"items"`
	LabelPlacement string           `json:"labelPlacement"`
	MaxCount       *float64         `json:"maxCount,omitempty"`
	Orientation    string           `json:"orientation"`
	Percent        *float64         `json:"percent,omitempty"`
	ProgressDot    bool             `json:"progressDot"`
	Responsive     bool             `json:"responsive"`
	Status         string           `json:"status"`
	TitlePlacement string           `json:"titlePlacement"`
	Type           string           `json:"type"`
	Xs             bool             `json:"xs"`
}
type StepPlanSource struct {
	Status string `json:"status"`
}
type StepsConfig struct {
	Binding              *ValueBinding     `json:"binding,omitempty"`
	Component            string            `json:"component"`
	ComponentPrefix      *string           `json:"componentPrefix,omitempty"`
	Ellipsis             bool              `json:"ellipsis"`
	Events               []DOMListener     `json:"events"`
	HashClass            string            `json:"hashClass"`
	Input                StepPlanInput     `json:"input"`
	ItemCountBinding     *ValueBinding     `json:"itemCountBinding,omitempty"`
	ItemTag              string            `json:"itemTag"`
	Items                []StepsItem       `json:"items"`
	Offset               float64           `json:"offset"`
	OnChange             *Binding          `json:"onChange,omitempty"`
	Queries              map[string]string `json:"queries"`
	RailFollowPrevStatus bool              `json:"railFollowPrevStatus"`
	RootPrefix           string            `json:"rootPrefix"`
	RootTag              string            `json:"rootTag"`
	Semantics            []SemanticState   `json:"semantics"`
	Size                 string            `json:"size"`
	ValueCodec           Codec             `json:"valueCodec"`
	Variant              string            `json:"variant"`
	Warnings             []DevWarning      `json:"warnings,omitempty"`
	ZeroRuntime          bool              `json:"zeroRuntime"`
}
type StepsItem struct {
	ContentTruthy  bool          `json:"contentTruthy"`
	CustomIcon     bool          `json:"customIcon"`
	Disabled       bool          `json:"disabled"`
	Events         []DOMListener `json:"events"`
	IconRenderable bool          `json:"iconRenderable"`
	Key            ComputedValue `json:"key"`
	OnClick        *Binding      `json:"onClick,omitempty"`
}
type StepsPlan struct {
	CanApplyMaxCount     bool            `json:"canApplyMaxCount"`
	Display              []StepsPlanItem `json:"display"`
	MappedDisplayCurrent float64         `json:"mappedDisplayCurrent"`
	Orientation          string          `json:"orientation"`
	Percent              *float64        `json:"percent,omitempty"`
	TitlePlacement       string          `json:"titlePlacement"`
	Type                 string          `json:"type"`
}
type StepsPlanItem struct {
	Active        bool    `json:"active"`
	Index         float64 `json:"index"`
	NextIndex     float64 `json:"nextIndex"`
	NextStatus    string  `json:"nextStatus"`
	PreviousIndex float64 `json:"previousIndex"`
	SourceIndex   float64 `json:"sourceIndex"`
	Status        string  `json:"status"`
}
type SwitchConfig struct {
	AutoFocus    bool            `json:"autoFocus"`
	Binding      *ValueBinding   `json:"binding,omitempty"`
	Checked      bool            `json:"checked"`
	Controlled   bool            `json:"controlled"`
	Disabled     bool            `json:"disabled"`
	DisabledWhen *Condition      `json:"disabledWhen,omitempty"`
	Events       []DOMListener   `json:"events"`
	Loading      bool            `json:"loading"`
	OnChange     *Binding        `json:"onChange,omitempty"`
	OnClick      *Binding        `json:"onClick,omitempty"`
	Semantics    []SemanticState `json:"semantics"`
	Warnings     []DevWarning    `json:"warnings,omitempty"`
}
type TableBodyProps struct {
	Cells        []TableCellProps `json:"cells"`
	Index        int              `json:"index"`
	Props        TableNativeProps `json:"props"`
	Row          json.RawMessage  `json:"row"`
	RowClassName string           `json:"rowClassName"`
}
type TableCellProps struct {
	Column string           `json:"column"`
	Props  TableNativeProps `json:"props"`
}
type TableCellSource struct {
	Column string          `json:"column"`
	Row    json.RawMessage `json:"row"`
	Source string          `json:"source"`
}
type TableColumn struct {
	Align                             string                    `json:"align"`
	Children                          []TableColumn             `json:"children,omitempty"`
	Class                             string                    `json:"class"`
	ColSpan                           *float64                  `json:"colSpan,omitempty"`
	DataIndex                         json.RawMessage           `json:"dataIndex,omitempty"`
	DefaultFilteredValue              json.RawMessage           `json:"defaultFilteredValue,omitempty"`
	DefaultSortOrder                  json.RawMessage           `json:"defaultSortOrder,omitempty"`
	Ellipsis                          json.RawMessage           `json:"ellipsis,omitempty"`
	FilterDropdown                    json.RawMessage           `json:"filterDropdown,omitempty"`
	FilterDropdownProps               *TableFilterDropdownProps `json:"filterDropdownProps,omitempty"`
	FilterIcon                        json.RawMessage           `json:"filterIcon,omitempty"`
	FilterMode                        *string                   `json:"filterMode,omitempty"`
	FilterMultiple                    *bool                     `json:"filterMultiple,omitempty"`
	FilterOnClose                     *bool                     `json:"filterOnClose,omitempty"`
	FilterResetToDefaultFilteredValue bool                      `json:"filterResetToDefaultFilteredValue"`
	FilterSearch                      *bool                     `json:"filterSearch,omitempty"`
	FilterSearchExpression            *Expression               `json:"filterSearchExpression,omitempty"`
	Filtered                          *bool                     `json:"filtered,omitempty"`
	FilteredValue                     json.RawMessage           `json:"filteredValue,omitempty"`
	Filters                           *[]TableFilter            `json:"filters,omitempty"`
	Fixed                             json.RawMessage           `json:"fixed,omitempty"`
	Hidden                            bool                      `json:"hidden"`
	Key                               string                    `json:"key"`
	MinWidth                          *float64                  `json:"minWidth,omitempty"`
	OnCell                            bool                      `json:"onCell"`
	OnFilter                          *Expression               `json:"onFilter,omitempty"`
	OnHeaderCell                      bool                      `json:"onHeaderCell"`
	Render                            bool                      `json:"render"`
	RenderFilterDropdown              *bool                     `json:"renderFilterDropdown,omitempty"`
	RenderFilterIcon                  *bool                     `json:"renderFilterIcon,omitempty"`
	Responsive                        *[]string                 `json:"responsive,omitempty"`
	RowScope                          string                    `json:"rowScope"`
	RowSpan                           *float64                  `json:"rowSpan,omitempty"`
	ShouldCellUpdate                  *Expression               `json:"shouldCellUpdate,omitempty"`
	SortDirections                    []string                  `json:"sortDirections,omitempty"`
	SortMultiple                      *float64                  `json:"sortMultiple,omitempty"`
	SortOrder                         json.RawMessage           `json:"sortOrder,omitempty"`
	Sorter                            *Expression               `json:"sorter,omitempty"`
	Title                             string                    `json:"title"`
	TitleValue                        json.RawMessage           `json:"titleValue"`
	Width                             json.RawMessage           `json:"width,omitempty"`
}
type TableConfig struct {
	Bordered        bool                       `json:"bordered"`
	CallerClass     string                     `json:"callerClass"`
	Cells           []TableCellSource          `json:"cells"`
	Columns         []TableColumn              `json:"columns"`
	CustomExpansion *bool                      `json:"customExpansion,omitempty"`
	CustomStructure *bool                      `json:"customStructure,omitempty"`
	ElementProps    TableElementProps          `json:"elementProps"`
	Expandable      *TableExpandable           `json:"expandable,omitempty"`
	Expanded        []TableExpandedSource      `json:"expanded,omitempty"`
	HashClass       string                     `json:"hashClass"`
	IconPrefix      string                     `json:"iconPrefix"`
	Loading         bool                       `json:"loading"`
	Locale          map[string]json.RawMessage `json:"locale"`
	OnChange        *Binding                   `json:"onChange,omitempty"`
	OnScroll        *Binding                   `json:"onScroll,omitempty"`
	Pagination      *TablePagination           `json:"pagination,omitempty"`
	Prefix          string                     `json:"prefix"`
	RenderContext   *TableRenderContext        `json:"renderContext,omitempty"`
	RenderState     json.RawMessage            `json:"renderState,omitempty"`
	Renderer        *TableRenderer             `json:"renderer,omitempty"`
	RootClass       string                     `json:"rootClass"`
	RootPrefix      string                     `json:"rootPrefix"`
	RowHoverable    *bool                      `json:"rowHoverable,omitempty"`
	Rows            []TableRow                 `json:"rows"`
	Rtl             bool                       `json:"rtl"`
	Scroll          *TableScroll               `json:"scroll,omitempty"`
	Selection       *TableSelection            `json:"selection,omitempty"`
	Semantics       []SemanticState            `json:"semantics"`
	ShowHeader      bool                       `json:"showHeader"`
	Size            string                     `json:"size"`
	Sticky          *TableSticky               `json:"sticky,omitempty"`
	Summary         *TableSummary              `json:"summary,omitempty"`
	TableLayout     *string                    `json:"tableLayout,omitempty"`
	Virtual         bool                       `json:"virtual"`
	VirtualFrame    *TableVirtualFrame         `json:"virtualFrame,omitempty"`
	VirtualToken    map[string]json.RawMessage `json:"virtualToken,omitempty"`
	ZeroRuntime     bool                       `json:"zeroRuntime"`
}
type TableControl struct {
	Action string          `json:"action"`
	Align  *string         `json:"align,omitempty"`
	Index  *int            `json:"index,omitempty"`
	Key    json.RawMessage `json:"key,omitempty"`
	Offset *float64        `json:"offset,omitempty"`
	Top    *float64        `json:"top,omitempty"`
}
type TableDefaults struct {
	RowKey   string           `json:"rowKey"`
	Scroll   *TableScroll     `json:"scroll,omitempty"`
	Semantic SemanticDefaults `json:"semantic"`
}
type TableElementProps struct {
	Body             []TableBodyProps   `json:"body"`
	DynamicRows      bool               `json:"dynamicRows"`
	Header           []TableHeaderProps `json:"header"`
	OnHeaderRow      bool               `json:"onHeaderRow"`
	OnRow            bool               `json:"onRow"`
	RowClassCallback bool               `json:"rowClassCallback"`
	RowClassName     string             `json:"rowClassName"`
}
type TableExpandable struct {
	Binding              *ValueBinding   `json:"binding,omitempty"`
	ChildrenColumnName   string          `json:"childrenColumnName"`
	Codec                Codec           `json:"codec"`
	ColumnTitle          *string         `json:"columnTitle,omitempty"`
	ColumnWidth          json.RawMessage `json:"columnWidth,omitempty"`
	Controlled           bool            `json:"controlled"`
	DefaultExpandAllRows bool            `json:"defaultExpandAllRows"`
	DefaultKeys          json.RawMessage `json:"defaultKeys,omitempty"`
	ExpandRowByClick     bool            `json:"expandRowByClick"`
	ExpandedRowRender    bool            `json:"expandedRowRender"`
	Fixed                json.RawMessage `json:"fixed,omitempty"`
	ForceRender          *bool           `json:"forceRender,omitempty"`
	IndentSize           *float64        `json:"indentSize,omitempty"`
	Keys                 json.RawMessage `json:"keys"`
	OnExpand             *Binding        `json:"onExpand,omitempty"`
	OnExpandAll          *Binding        `json:"onExpandAll,omitempty"`
	OnExpandedRowsChange *Binding        `json:"onExpandedRowsChange,omitempty"`
	RowExpandable        *Expression     `json:"rowExpandable,omitempty"`
	ShowExpandAll        *bool           `json:"showExpandAll,omitempty"`
	ShowExpandColumn     *bool           `json:"showExpandColumn,omitempty"`
}
type TableExpandedSource struct {
	Row    json.RawMessage `json:"row"`
	Source string          `json:"source"`
}
type TableFilter struct {
	Children *[]TableFilter  `json:"children,omitempty"`
	Text     string          `json:"text"`
	Value    json.RawMessage `json:"value"`
}
type TableFilterControl struct {
	Action        string             `json:"action"`
	CloseDropdown *bool              `json:"closeDropdown,omitempty"`
	Column        string             `json:"column"`
	Confirm       *bool              `json:"confirm,omitempty"`
	Keys          *[]json.RawMessage `json:"keys,omitempty"`
	TextBinding   *ValueBinding      `json:"textBinding,omitempty"`
}
type TableFilterDropdownProps struct {
	Binding      *ValueBinding `json:"binding,omitempty"`
	OnOpenChange *Binding      `json:"onOpenChange,omitempty"`
	Open         *bool         `json:"open,omitempty"`
}
type TableHeaderProps struct {
	Cells []TableCellProps `json:"cells"`
	Index int              `json:"index"`
	Props TableNativeProps `json:"props"`
}
type TableNativeProps struct {
	Attrs     map[string]json.RawMessage `json:"attrs"`
	ClassName string                     `json:"className"`
	ColSpan   *float64                   `json:"colSpan,omitempty"`
	Events    []DOMListener              `json:"events"`
	OnClick   *Binding                   `json:"onClick,omitempty"`
	RowSpan   *float64                   `json:"rowSpan,omitempty"`
	Style     *SemanticStyle             `json:"style,omitempty"`
}
type TablePagination struct {
	Current            float64       `json:"current"`
	CurrentBinding     *ValueBinding `json:"currentBinding,omitempty"`
	CurrentControlled  bool          `json:"currentControlled"`
	DefaultCurrent     *float64      `json:"defaultCurrent,omitempty"`
	DefaultPageSize    *float64      `json:"defaultPageSize,omitempty"`
	OnChange           *Binding      `json:"onChange,omitempty"`
	OnShowSizeChange   *Binding      `json:"onShowSizeChange,omitempty"`
	PageSize           float64       `json:"pageSize"`
	PageSizeBinding    *ValueBinding `json:"pageSizeBinding,omitempty"`
	PageSizeControlled bool          `json:"pageSizeControlled"`
	Position           string        `json:"position"`
	ShowSizeChanger    *bool         `json:"showSizeChanger,omitempty"`
	Total              *float64      `json:"total,omitempty"`
}
type TableRead struct {
	Destination string `json:"destination"`
	Result      Codec  `json:"result"`
}
type TableRenderContext struct {
	ExpandedKeys []json.RawMessage      `json:"expandedKeys"`
	Pagination   *TableRenderPagination `json:"pagination,omitempty"`
	Screens      []string               `json:"screens,omitempty"`
	SelectedKeys json.RawMessage        `json:"selectedKeys,omitempty"`
	Virtual      *TableVirtualContext   `json:"virtual,omitempty"`
}
type TableRenderPagination struct {
	Current  float64 `json:"current"`
	PageSize float64 `json:"pageSize"`
}
type TableRenderer struct {
	Bank    string  `json:"bank"`
	Binding Binding `json:"binding"`
	Version string  `json:"version"`
}
type TableRow struct {
	Children *[]TableRow     `json:"children,omitempty"`
	Key      json.RawMessage `json:"key"`
	Record   json.RawMessage `json:"record"`
}
type TableScroll struct {
	ScrollToFirstRowOnChange *bool           `json:"scrollToFirstRowOnChange,omitempty"`
	X                        json.RawMessage `json:"x,omitempty"`
	Y                        json.RawMessage `json:"y,omitempty"`
}
type TableSelection struct {
	Align                   *string                    `json:"align,omitempty"`
	Binding                 *ValueBinding              `json:"binding,omitempty"`
	CheckStrictly           *bool                      `json:"checkStrictly,omitempty"`
	Codec                   Codec                      `json:"codec"`
	ColumnKey               *string                    `json:"columnKey,omitempty"`
	ColumnTitleValue        json.RawMessage            `json:"columnTitleValue,omitempty"`
	ColumnWidth             json.RawMessage            `json:"columnWidth,omitempty"`
	Controlled              bool                       `json:"controlled"`
	Disabled                *Expression                `json:"disabled,omitempty"`
	Fixed                   json.RawMessage            `json:"fixed,omitempty"`
	GetCheckboxProps        *Expression                `json:"getCheckboxProps,omitempty"`
	HideSelectAll           bool                       `json:"hideSelectAll"`
	Keys                    json.RawMessage            `json:"keys"`
	OnCell                  *bool                      `json:"onCell,omitempty"`
	OnChange                *Binding                   `json:"onChange,omitempty"`
	OnSelect                *Binding                   `json:"onSelect,omitempty"`
	OnSelectAll             *Binding                   `json:"onSelectAll,omitempty"`
	OnSelectInvert          *Binding                   `json:"onSelectInvert,omitempty"`
	OnSelectMultiple        *Binding                   `json:"onSelectMultiple,omitempty"`
	OnSelectNone            *Binding                   `json:"onSelectNone,omitempty"`
	PreserveSelectedRowKeys bool                       `json:"preserveSelectedRowKeys"`
	RenderCell              *bool                      `json:"renderCell,omitempty"`
	RenderColumnTitle       *bool                      `json:"renderColumnTitle,omitempty"`
	Selections              []TableSelectionItem       `json:"selections,omitempty"`
	TitleCheckboxProps      map[string]json.RawMessage `json:"titleCheckboxProps,omitempty"`
	Type                    *string                    `json:"type,omitempty"`
}
type TableSelectionItem struct {
	Action   string   `json:"action"`
	Key      string   `json:"key"`
	OnSelect *Binding `json:"onSelect,omitempty"`
	Source   *string  `json:"source,omitempty"`
}
type TableSticky struct {
	Container     *ContainerTarget `json:"container,omitempty"`
	Enabled       bool             `json:"enabled"`
	OffsetHeader  *float64         `json:"offsetHeader,omitempty"`
	OffsetScroll  *float64         `json:"offsetScroll,omitempty"`
	OffsetSummary *float64         `json:"offsetSummary,omitempty"`
}
type TableSummary struct {
	Fixed json.RawMessage   `json:"fixed,omitempty"`
	Rows  []TableSummaryRow `json:"rows"`
}
type TableSummaryCell struct {
	Align     *string  `json:"align,omitempty"`
	ClassName string   `json:"className"`
	ColSpan   *float64 `json:"colSpan,omitempty"`
	Index     float64  `json:"index"`
	RowSpan   *float64 `json:"rowSpan,omitempty"`
	Source    string   `json:"source"`
}
type TableSummaryRow struct {
	Attrs     map[string]json.RawMessage `json:"attrs"`
	Cells     []TableSummaryCell         `json:"cells"`
	ClassName string                     `json:"className"`
	Id        string                     `json:"id"`
	OnClick   *Binding                   `json:"onClick,omitempty"`
	Style     *SemanticStyle             `json:"style,omitempty"`
}
type TableVirtualContext struct {
	ComponentWidth *float64             `json:"componentWidth,omitempty"`
	FillerHeight   *float64             `json:"fillerHeight,omitempty"`
	Heights        []TableVirtualHeight `json:"heights"`
	HolderHeight   *float64             `json:"holderHeight,omitempty"`
	HolderWidth    *float64             `json:"holderWidth,omitempty"`
	ScrollLeft     float64              `json:"scrollLeft"`
	ScrollTop      float64              `json:"scrollTop"`
}
type TableVirtualFrame struct {
	End    int               `json:"end"`
	Extra  []json.RawMessage `json:"extra"`
	Offset *float64          `json:"offset,omitempty"`
	Rows   []json.RawMessage `json:"rows"`
	Start  int               `json:"start"`
}
type TableVirtualHeight struct {
	Height float64         `json:"height"`
	Key    json.RawMessage `json:"key"`
}
type TabsConfig struct {
	ActiveKey      string          `json:"activeKey"`
	ActivePresent  bool            `json:"activePresent"`
	Binding        *ValueBinding   `json:"binding,omitempty"`
	CardTabChange  *Binding        `json:"cardTabChange,omitempty"`
	Controlled     bool            `json:"controlled"`
	Events         []DOMListener   `json:"events"`
	Gutter         *float64        `json:"gutter,omitempty"`
	IconPrefix     string          `json:"iconPrefix"`
	Indicator      TabsIndicator   `json:"indicator"`
	InitialKey     string          `json:"initialKey"`
	InitialPresent bool            `json:"initialPresent"`
	InkAnimated    bool            `json:"inkAnimated"`
	Items          []TabsItem      `json:"items"`
	Kind           string          `json:"kind"`
	More           TabsMore        `json:"more"`
	OnChange       *Binding        `json:"onChange,omitempty"`
	OnEdit         *Binding        `json:"onEdit,omitempty"`
	OnTabClick     *Binding        `json:"onTabClick,omitempty"`
	OnTabScroll    *Binding        `json:"onTabScroll,omitempty"`
	PaneAnimated   bool            `json:"paneAnimated"`
	Placement      string          `json:"placement"`
	RootPrefix     string          `json:"rootPrefix"`
	Rtl            bool            `json:"rtl"`
	Semantics      []SemanticState `json:"semantics"`
	ShowAdd        bool            `json:"showAdd"`
	Warnings       []DevWarning    `json:"warnings"`
}
type TabsDefaults struct {
	AddIcon    *ContentNode           `json:"addIcon,omitempty"`
	Indicator  *TabsIndicatorDefaults `json:"indicator,omitempty"`
	More       *TabsMoreDefaults      `json:"more,omitempty"`
	MoreIcon   *ContentNode           `json:"moreIcon,omitempty"`
	RemoveIcon *ContentNode           `json:"removeIcon,omitempty"`
	Semantic   SemanticDefaults       `json:"semantic"`
}
type TabsIndicator struct {
	Align string              `json:"align"`
	Scale *TabsIndicatorScale `json:"scale,omitempty"`
	Size  *float64            `json:"size,omitempty"`
}
type TabsIndicatorDefaults struct {
	Align string   `json:"align"`
	Size  *float64 `json:"size,omitempty"`
}
type TabsIndicatorScale struct {
	Factor float64  `json:"factor"`
	Max    *float64 `json:"max,omitempty"`
	Min    *float64 `json:"min,omitempty"`
	Offset float64  `json:"offset"`
}
type TabsItem struct {
	ClassName     string            `json:"className"`
	ContentSource *AsyncContent     `json:"contentSource,omitempty"`
	Destroy       bool              `json:"destroy"`
	Disabled      bool              `json:"disabled"`
	ForceRender   bool              `json:"forceRender"`
	HasBody       bool              `json:"hasBody"`
	HasIcon       bool              `json:"hasIcon"`
	Key           string            `json:"key"`
	Removable     bool              `json:"removable"`
	Style         map[string]string `json:"style"`
	TextLabel     bool              `json:"textLabel"`
}
type TabsMore struct {
	Arrow         bool              `json:"arrow"`
	AutoFocus     bool              `json:"autoFocus"`
	Binding       *ValueBinding     `json:"binding,omitempty"`
	ClassName     string            `json:"className"`
	Container     string            `json:"container"`
	Controlled    bool              `json:"controlled"`
	CustomOverlay bool              `json:"customOverlay"`
	Destroy       bool              `json:"destroy"`
	EnterDelay    float64           `json:"enterDelay"`
	HideAction    []string          `json:"hideAction"`
	LeaveDelay    float64           `json:"leaveDelay"`
	MatchWidth    bool              `json:"matchWidth"`
	Motion        string            `json:"motion"`
	OnChange      *Binding          `json:"onChange,omitempty"`
	OnClick       *Binding          `json:"onClick,omitempty"`
	OnOpenChange  *Binding          `json:"onOpenChange,omitempty"`
	OpenClass     string            `json:"openClass"`
	Placement     string            `json:"placement"`
	Prefix        string            `json:"prefix"`
	ShowAction    []string          `json:"showAction"`
	Style         map[string]string `json:"style"`
	StylePresent  bool              `json:"stylePresent"`
	Trigger       []string          `json:"trigger"`
	Visible       bool              `json:"visible"`
}
type TabsMoreDefaults struct {
	Icon *ContentNode `json:"icon,omitempty"`
}
type TagConfig struct {
	Binding         *ValueBinding   `json:"binding,omitempty"`
	CancelClose     bool            `json:"cancelClose"`
	CancelCloseWhen *Condition      `json:"cancelCloseWhen,omitempty"`
	Checked         bool            `json:"checked"`
	CloseEvents     []DOMListener   `json:"closeEvents"`
	Controlled      bool            `json:"controlled"`
	Disabled        bool            `json:"disabled"`
	Events          []DOMListener   `json:"events"`
	Group           *string         `json:"group,omitempty"`
	Href            bool            `json:"href"`
	IconPrefix      string          `json:"iconPrefix"`
	Kind            string          `json:"kind"`
	OnChange        *Binding        `json:"onChange,omitempty"`
	OnClick         *Binding        `json:"onClick,omitempty"`
	OnClose         *Binding        `json:"onClose,omitempty"`
	Semantics       []SemanticState `json:"semantics"`
	Warnings        []DevWarning    `json:"warnings,omitempty"`
	Wave            bool            `json:"wave"`
}
type TagDefaults struct {
	Closable      *bool             `json:"closable,omitempty"`
	CloseAttrs    map[string]string `json:"closeAttrs"`
	CloseIcon     *ContentNode      `json:"closeIcon,omitempty"`
	CloseRenderer *ContentRef       `json:"closeRenderer,omitempty"`
	Semantic      SemanticDefaults  `json:"semantic"`
	Variant       string            `json:"variant"`
}
type TagGroupConfig struct {
	Binding    *ValueBinding     `json:"binding,omitempty"`
	Controlled bool              `json:"controlled"`
	Disabled   bool              `json:"disabled"`
	Item       Codec             `json:"item"`
	Multiple   bool              `json:"multiple"`
	OnChange   *Binding          `json:"onChange,omitempty"`
	Options    []json.RawMessage `json:"options"`
	Semantics  []SemanticState   `json:"semantics"`
	Value      json.RawMessage   `json:"value"`
}
type ThemeChange struct {
	Result ThemeResolved `json:"result"`
	Spec   ThemeSpec     `json:"spec"`
}
type ThemeContext struct {
	Layouts      map[string]LayoutContext `json:"layouts"`
	Origin       string                   `json:"origin"`
	OriginLayout *LayoutContext           `json:"originLayout,omitempty"`
	Regions      map[string]string        `json:"regions"`
	Registry     string                   `json:"registry"`
	Revisions    map[string]int           `json:"revisions"`
	Scopes       []ThemeDefinition        `json:"scopes"`
}
type ThemeDefinition struct {
	Config        ConfigSpec `json:"config"`
	ExplicitTheme *bool      `json:"explicitTheme,omitempty"`
	Id            string     `json:"id"`
	Owner         string     `json:"owner"`
	Parent        string     `json:"parent"`
	Spec          ThemeSpec  `json:"spec"`
}
type ThemeRequest struct {
	Build     string    `json:"build"`
	Effective ThemeSpec `json:"effective"`
	Protocol  int       `json:"protocol"`
	Registry  string    `json:"registry"`
}
type ThemeResolved struct {
	Components    map[string]map[string]json.RawMessage `json:"components"`
	Effective     ThemeSpec                             `json:"effective"`
	Token         map[string]json.RawMessage            `json:"token"`
	TokenWarnings map[string][]string                   `json:"tokenWarnings,omitempty"`
}
type ThemeResponse struct {
	Build    string        `json:"build"`
	Protocol int           `json:"protocol"`
	Registry string        `json:"registry"`
	Result   ThemeResolved `json:"result"`
}
type ThemeRuntime struct {
	Algorithms []string `json:"algorithms"`
	Endpoint   *string  `json:"endpoint,omitempty"`
	Stamp      string   `json:"stamp"`
}
type ThemeScope struct {
	Bindings   map[string]ValueBinding `json:"bindings,omitempty"`
	Definition ThemeDefinition         `json:"definition"`
	Result     *ThemeResolved          `json:"result,omitempty"`
	ResultFrom *string                 `json:"resultFrom,omitempty"`
}
type ThemeSpec struct {
	Algorithm   []string                      `json:"algorithm,omitempty"`
	Components  map[string]ComponentThemeSpec `json:"components,omitempty"`
	CssVar      *CSSVarConfig                 `json:"cssVar,omitempty"`
	Hashed      *bool                         `json:"hashed,omitempty"`
	Inherit     *bool                         `json:"inherit,omitempty"`
	Token       map[string]json.RawMessage    `json:"token,omitempty"`
	ZeroRuntime *bool                         `json:"zeroRuntime,omitempty"`
}
type ThemeTokenConsumer struct {
	Component string `json:"component"`
	Theme     string `json:"theme"`
}
type TokenChange struct {
	Component *string         `json:"component,omitempty"`
	Model     *string         `json:"model,omitempty"`
	Name      string          `json:"name"`
	Value     json.RawMessage `json:"value,omitempty"`
}
type TooltipAlign struct {
	AdjustX       json.RawMessage   `json:"adjustX,omitempty"`
	AdjustY       json.RawMessage   `json:"adjustY,omitempty"`
	AutoArrow     *bool             `json:"autoArrow,omitempty"`
	DynamicInset  *bool             `json:"dynamicInset,omitempty"`
	HtmlRegion    *string           `json:"htmlRegion,omitempty"`
	Offset        []json.RawMessage `json:"offset,omitempty"`
	Points        []string          `json:"points,omitempty"`
	ResetOverflow *bool             `json:"resetOverflow,omitempty"`
	ShiftX        json.RawMessage   `json:"shiftX,omitempty"`
	ShiftY        json.RawMessage   `json:"shiftY,omitempty"`
	TargetOffset  []json.RawMessage `json:"targetOffset,omitempty"`
}
type TooltipConfig struct {
	Adjust            bool                    `json:"adjust"`
	AfterChange       *Binding                `json:"afterChange,omitempty"`
	Align             TooltipAlign            `json:"align"`
	AntPrefix         string                  `json:"antPrefix"`
	ArrowWhen         *Condition              `json:"arrowWhen,omitempty"`
	Binding           *ValueBinding           `json:"binding,omitempty"`
	Color             string                  `json:"color"`
	Container         string                  `json:"container"`
	ContentId         string                  `json:"contentId"`
	ContentSource     *AsyncContent           `json:"contentSource,omitempty"`
	Controlled        bool                    `json:"controlled"`
	Destroy           bool                    `json:"destroy"`
	Disabled          bool                    `json:"disabled"`
	EnterDelay        float64                 `json:"enterDelay"`
	Events            []DOMListener           `json:"events"`
	ForceRender       bool                    `json:"forceRender"`
	Fresh             bool                    `json:"fresh"`
	HasTitle          bool                    `json:"hasTitle"`
	KeepOpenClasses   []string                `json:"keepOpenClasses"`
	Kind              *string                 `json:"kind,omitempty"`
	LeaveDelay        float64                 `json:"leaveDelay"`
	MotionName        string                  `json:"motionName"`
	OnChange          *Binding                `json:"onChange,omitempty"`
	Open              bool                    `json:"open"`
	OpenClass         string                  `json:"openClass"`
	Overflow          *TooltipAlign           `json:"overflow,omitempty"`
	Overlay           *PopoverOverlay         `json:"overlay,omitempty"`
	Placement         string                  `json:"placement"`
	Placements        map[string]TooltipAlign `json:"placements"`
	PointAtCenter     bool                    `json:"pointAtCenter"`
	PointAtCenterWhen *Condition              `json:"pointAtCenterWhen,omitempty"`
	Popconfirm        *PopconfirmConfig       `json:"popconfirm,omitempty"`
	PopupId           string                  `json:"popupId"`
	Prefix            string                  `json:"prefix"`
	RootClass         string                  `json:"rootClass"`
	Rtl               bool                    `json:"rtl"`
	Semantics         []SemanticState         `json:"semantics"`
	ShowArrow         bool                    `json:"showArrow"`
	Title             ContentNode             `json:"title"`
	TitleBinding      *ValueBinding           `json:"titleBinding,omitempty"`
	TriggerId         string                  `json:"triggerId"`
	Triggers          []string                `json:"triggers"`
	Unique            string                  `json:"unique"`
	Warnings          []DevWarning            `json:"warnings"`
	ZIndex            *float64                `json:"zIndex,omitempty"`
}
type TooltipDefaults struct {
	Arrow         *bool            `json:"arrow,omitempty"`
	EnterDelay    *float64         `json:"enterDelay,omitempty"`
	LeaveDelay    *float64         `json:"leaveDelay,omitempty"`
	PointAtCenter *bool            `json:"pointAtCenter,omitempty"`
	Semantic      SemanticDefaults `json:"semantic"`
	Trigger       []string         `json:"trigger,omitempty"`
	Unique        *bool            `json:"unique,omitempty"`
}
type TooltipProviderContext struct {
	Anchor      *AnchorContext      `json:"anchor,omitempty"`
	App         *AppContext         `json:"app,omitempty"`
	Avatar      *AvatarContext      `json:"avatar,omitempty"`
	FloatGroup  *FloatGroupContext  `json:"floatGroup,omitempty"`
	FormVariant *FormVariantContext `json:"formVariant,omitempty"`
	Grid        *GridRowContext     `json:"grid,omitempty"`
	Layout      *LayoutOwner        `json:"layout,omitempty"`
	Radio       *RadioContext       `json:"radio,omitempty"`
	Sider       *SiderOwner         `json:"sider,omitempty"`
	Theme       string              `json:"theme"`
}
type TooltipUniqueProviderConfig struct {
	Group string `json:"group"`
}
type TourConfig struct {
	CallerClass         string        `json:"callerClass"`
	Container           string        `json:"container"`
	ContainerFallback   string        `json:"containerFallback"`
	Current             float64       `json:"current"`
	CurrentBinding      *ValueBinding `json:"currentBinding,omitempty"`
	CurrentControlled   bool          `json:"currentControlled"`
	DisabledInteraction bool          `json:"disabledInteraction"`
	Gap                 TourGap       `json:"gap"`
	HashClass           string        `json:"hashClass"`
	IconPrefix          string        `json:"iconPrefix"`
	Inline              bool          `json:"inline"`
	Keyboard            bool          `json:"keyboard"`
	MaskSemantics       SemanticState `json:"maskSemantics"`
	OnChange            *Binding      `json:"onChange,omitempty"`
	OnClose             *Binding      `json:"onClose,omitempty"`
	OnFinish            *Binding      `json:"onFinish,omitempty"`
	Open                *bool         `json:"open,omitempty"`
	OpenBinding         *ValueBinding `json:"openBinding,omitempty"`
	OpenControlled      bool          `json:"openControlled"`
	RawOpen             *bool         `json:"rawOpen,omitempty"`
	RootPrefix          string        `json:"rootPrefix"`
	Rtl                 bool          `json:"rtl"`
	Steps               []TourStep    `json:"steps"`
	ZIndex              *float64      `json:"zIndex,omitempty"`
	ZeroRuntime         bool          `json:"zeroRuntime"`
}
type TourDefaults struct {
	CloseIcon *ContentNode     `json:"closeIcon,omitempty"`
	Semantic  SemanticDefaults `json:"semantic"`
}
type TourGap struct {
	OffsetX        float64       `json:"offsetX"`
	OffsetXBinding *ValueBinding `json:"offsetXBinding,omitempty"`
	OffsetY        float64       `json:"offsetY"`
	OffsetYBinding *ValueBinding `json:"offsetYBinding,omitempty"`
	Radius         float64       `json:"radius"`
	RadiusBinding  *ValueBinding `json:"radiusBinding,omitempty"`
}
type TourScroll struct {
	Behavior *string `json:"behavior,omitempty"`
	Block    *string `json:"block,omitempty"`
	Boolean  *bool   `json:"boolean,omitempty"`
	Inline   *string `json:"inline,omitempty"`
}
type TourStep struct {
	Arrow         bool          `json:"arrow"`
	CallerClass   string        `json:"callerClass"`
	Closable      bool          `json:"closable"`
	Key           string        `json:"key"`
	Mask          bool          `json:"mask"`
	MaskColor     string        `json:"maskColor"`
	MaskSemantics SemanticState `json:"maskSemantics"`
	MaskStyle     SemanticStyle `json:"maskStyle"`
	OnClose       *Binding      `json:"onClose,omitempty"`
	OnFinish      *Binding      `json:"onFinish,omitempty"`
	OnNext        *Binding      `json:"onNext,omitempty"`
	OnPrev        *Binding      `json:"onPrev,omitempty"`
	Placement     string        `json:"placement"`
	PointAtCenter bool          `json:"pointAtCenter"`
	PopupStyle    SemanticStyle `json:"popupStyle"`
	Primary       bool          `json:"primary"`
	Scroll        TourScroll    `json:"scroll"`
	Semantics     SemanticState `json:"semantics"`
	Source        string        `json:"source"`
	Target        string        `json:"target"`
}
type TransferConfig struct {
	CallerClass        string                   `json:"callerClass"`
	ChangeCodec        Codec                    `json:"changeCodec"`
	CustomList         bool                     `json:"customList"`
	Disabled           bool                     `json:"disabled"`
	Events             []DOMListener            `json:"events"`
	Filter             *Expression              `json:"filter,omitempty"`
	Footer             []bool                   `json:"footer"`
	HasFeedback        bool                     `json:"hasFeedback"`
	HashClass          string                   `json:"hashClass"`
	IconPrefix         string                   `json:"iconPrefix"`
	Items              []TransferItem           `json:"items"`
	KeysCodec          Codec                    `json:"keysCodec"`
	Labels             []bool                   `json:"labels"`
	Locale             TransferLocale           `json:"locale"`
	OnChange           *Binding                 `json:"onChange,omitempty"`
	OnScroll           *Binding                 `json:"onScroll,omitempty"`
	OnSearch           *Binding                 `json:"onSearch,omitempty"`
	OnSelectChange     *Binding                 `json:"onSelectChange,omitempty"`
	OneWay             bool                     `json:"oneWay"`
	Pagination         TransferPaginationConfig `json:"pagination"`
	RenderFrame        *TransferRenderFrame     `json:"renderFrame,omitempty"`
	Renderer           *TransferRenderer        `json:"renderer,omitempty"`
	RootPrefix         string                   `json:"rootPrefix"`
	Rtl                bool                     `json:"rtl"`
	Search             TransferSearchConfig     `json:"search"`
	SelectCodec        Codec                    `json:"selectCodec"`
	SelectedBinding    *ValueBinding            `json:"selectedBinding,omitempty"`
	SelectedControlled bool                     `json:"selectedControlled"`
	SelectedKeys       json.RawMessage          `json:"selectedKeys"`
	Semantics          []SemanticState          `json:"semantics"`
	ShowSelectAll      bool                     `json:"showSelectAll"`
	Status             string                   `json:"status"`
	TargetBinding      *ValueBinding            `json:"targetBinding,omitempty"`
	TargetControlled   bool                     `json:"targetControlled"`
	TargetKeys         json.RawMessage          `json:"targetKeys"`
	ZeroRuntime        bool                     `json:"zeroRuntime"`
}
type TransferControl struct {
	Action    string         `json:"action"`
	CheckAll  *ComputedValue `json:"checkAll,omitempty"`
	Checked   *bool          `json:"checked,omitempty"`
	Direction *string        `json:"direction,omitempty"`
	Key       *ComputedValue `json:"key,omitempty"`
	Keys      *ComputedValue `json:"keys,omitempty"`
	Menu      *string        `json:"menu,omitempty"`
	Side      *string        `json:"side,omitempty"`
}
type TransferDefaults struct {
	SelectionsIcon *ContentNode     `json:"selectionsIcon,omitempty"`
	Semantic       SemanticDefaults `json:"semantic"`
}
type TransferItem struct {
	Disabled     bool          `json:"disabled"`
	Key          ComputedValue `json:"key"`
	Record       ComputedValue `json:"record"`
	RenderedText string        `json:"renderedText"`
	Source       string        `json:"source"`
}
type TransferLocale struct {
	DeselectAll       string `json:"deselectAll"`
	ItemUnit          string `json:"itemUnit"`
	ItemsUnit         string `json:"itemsUnit"`
	Remove            string `json:"remove"`
	RemoveAll         string `json:"removeAll"`
	RemoveCurrent     string `json:"removeCurrent"`
	SearchPlaceholder string `json:"searchPlaceholder"`
	SelectAll         string `json:"selectAll"`
	SelectCurrent     string `json:"selectCurrent"`
	SelectInvert      string `json:"selectInvert"`
}
type TransferPaginationConfig struct {
	Enabled         bool     `json:"enabled"`
	PageSize        *float64 `json:"pageSize,omitempty"`
	ShowLessItems   bool     `json:"showLessItems"`
	ShowSizeChanger bool     `json:"showSizeChanger"`
	Simple          bool     `json:"simple"`
}
type TransferRenderFrame struct {
	SelectedKeys []json.RawMessage  `json:"selectedKeys"`
	Source       TransferRenderSide `json:"source"`
	Target       TransferRenderSide `json:"target"`
	TargetKeys   []json.RawMessage  `json:"targetKeys"`
}
type TransferRenderSide struct {
	Current  float64 `json:"current"`
	PageSize float64 `json:"pageSize"`
	Query    string  `json:"query"`
}
type TransferRenderer struct {
	Bank    string  `json:"bank"`
	Binding Binding `json:"binding"`
	Version string  `json:"version"`
}
type TransferSearchConfig struct {
	DefaultValue string `json:"defaultValue"`
	Enabled      bool   `json:"enabled"`
	Placeholder  string `json:"placeholder"`
}
type Transport struct {
	Credentials string            `json:"credentials"`
	Headers     map[string]string `json:"headers"`
}
type TreeConfig struct {
	ActiveKey           json.RawMessage   `json:"activeKey,omitempty"`
	AllowDrop           *Expression       `json:"allowDrop,omitempty"`
	AutoExpandParent    bool              `json:"autoExpandParent"`
	BlockNode           bool              `json:"blockNode"`
	CheckStrictly       bool              `json:"checkStrictly"`
	Checkable           bool              `json:"checkable"`
	CustomLoadingIcon   bool              `json:"customLoadingIcon"`
	DefaultExpandAll    bool              `json:"defaultExpandAll"`
	DefaultExpandParent bool              `json:"defaultExpandParent"`
	Directory           bool              `json:"directory"`
	Disabled            bool              `json:"disabled"`
	DisabledWhen        *Condition        `json:"disabledWhen,omitempty"`
	Draggable           bool              `json:"draggable"`
	DraggerIcon         bool              `json:"draggerIcon"`
	Events              []DOMListener     `json:"events"`
	ExpandAction        string            `json:"expandAction"`
	FieldNames          TreeFieldNames    `json:"fieldNames"`
	FilterTreeNode      *Expression       `json:"filterTreeNode,omitempty"`
	Focusable           bool              `json:"focusable"`
	HashClass           string            `json:"hashClass"`
	Height              *float64          `json:"height,omitempty"`
	HighlightBinding    *ValueBinding     `json:"highlightBinding,omitempty"`
	IconKind            string            `json:"iconKind"`
	IconPrefix          string            `json:"iconPrefix"`
	ItemHeight          *float64          `json:"itemHeight,omitempty"`
	ItemScrollOffset    *float64          `json:"itemScrollOffset,omitempty"`
	KeyCodec            Codec             `json:"keyCodec"`
	LeafIcon            string            `json:"leafIcon"`
	LeafIconBinding     *ValueBinding     `json:"leafIconBinding,omitempty"`
	ListStyle           SemanticStyle     `json:"listStyle"`
	LoadData            *Binding          `json:"loadData,omitempty"`
	Motion              bool              `json:"motion"`
	Multiple            bool              `json:"multiple"`
	NodeDraggable       *Expression       `json:"nodeDraggable,omitempty"`
	Nodes               []TreeNode        `json:"nodes"`
	OnActiveChange      *Binding          `json:"onActiveChange,omitempty"`
	OnBlur              *Binding          `json:"onBlur,omitempty"`
	OnCheck             *Binding          `json:"onCheck,omitempty"`
	OnClick             *Binding          `json:"onClick,omitempty"`
	OnContextMenu       *Binding          `json:"onContextMenu,omitempty"`
	OnDoubleClick       *Binding          `json:"onDoubleClick,omitempty"`
	OnDragEnd           *Binding          `json:"onDragEnd,omitempty"`
	OnDragEnter         *Binding          `json:"onDragEnter,omitempty"`
	OnDragLeave         *Binding          `json:"onDragLeave,omitempty"`
	OnDragOver          *Binding          `json:"onDragOver,omitempty"`
	OnDragStart         *Binding          `json:"onDragStart,omitempty"`
	OnDrop              *Binding          `json:"onDrop,omitempty"`
	OnExpand            *Binding          `json:"onExpand,omitempty"`
	OnFocus             *Binding          `json:"onFocus,omitempty"`
	OnKeyDown           *Binding          `json:"onKeyDown,omitempty"`
	OnLoad              *Binding          `json:"onLoad,omitempty"`
	OnMouseDown         *Binding          `json:"onMouseDown,omitempty"`
	OnMouseEnter        *Binding          `json:"onMouseEnter,omitempty"`
	OnMouseLeave        *Binding          `json:"onMouseLeave,omitempty"`
	OnRightClick        *Binding          `json:"onRightClick,omitempty"`
	OnScroll            *Binding          `json:"onScroll,omitempty"`
	OnSelect            *Binding          `json:"onSelect,omitempty"`
	Parent              *TreeParentConfig `json:"parent,omitempty"`
	RootPrefix          string            `json:"rootPrefix"`
	Roots               []float64         `json:"roots"`
	Rtl                 bool              `json:"rtl"`
	ScrollWidth         *float64          `json:"scrollWidth,omitempty"`
	Selectable          bool              `json:"selectable"`
	Semantics           []SemanticState   `json:"semantics"`
	ShowIcon            bool              `json:"showIcon"`
	ShowIconWhen        *Condition        `json:"showIconWhen,omitempty"`
	ShowLine            bool              `json:"showLine"`
	ShowLineWhen        *Condition        `json:"showLineWhen,omitempty"`
	Sources             []TreeKeySource   `json:"sources"`
	SwitcherKind        string            `json:"switcherKind"`
	TabIndex            float64           `json:"tabIndex"`
	Virtual             bool              `json:"virtual"`
	Warnings            []DevWarning      `json:"warnings"`
	ZeroRuntime         bool              `json:"zeroRuntime"`
}
type TreeFieldNames struct {
	Children string `json:"children"`
	Key      string `json:"key"`
	Title    string `json:"title"`
}
type TreeKeySource struct {
	Binding      *ValueBinding   `json:"binding,omitempty"`
	Codec        Codec           `json:"codec"`
	Controlled   bool            `json:"controlled"`
	DefaultValue json.RawMessage `json:"defaultValue,omitempty"`
	Kind         string          `json:"kind"`
	Value        json.RawMessage `json:"value,omitempty"`
}
type TreeNode struct {
	Children       []float64     `json:"children"`
	ChildrenKind   string        `json:"childrenKind"`
	CustomIcon     bool          `json:"customIcon"`
	CustomSwitcher bool          `json:"customSwitcher"`
	CustomTitle    bool          `json:"customTitle"`
	Data           ComputedValue `json:"data"`
	Style          SemanticStyle `json:"style"`
}
type TreeParentConfig struct {
	Kind          *string           `json:"kind,omitempty"`
	Plan          ComputedValue     `json:"plan"`
	SemanticOwner string            `json:"semanticOwner"`
	SemanticState string            `json:"semanticState"`
	Source        *TreeSelectConfig `json:"source,omitempty"`
	State         json.RawMessage   `json:"state,omitempty"`
}
type TreeScrollOptions struct {
	Align      *string         `json:"align,omitempty"`
	AutoExpand *bool           `json:"autoExpand,omitempty"`
	Index      *float64        `json:"index,omitempty"`
	Key        json.RawMessage `json:"key,omitempty"`
	Left       *float64        `json:"left,omitempty"`
	Offset     *float64        `json:"offset,omitempty"`
	Top        *float64        `json:"top,omitempty"`
}
type TreeSelectConfig struct {
	BaseRoot               string               `json:"baseRoot"`
	Binding                *ValueBinding        `json:"binding,omitempty"`
	CallerClass            string               `json:"callerClass"`
	Controlled             bool                 `json:"controlled"`
	DefaultOpen            *bool                `json:"defaultOpen,omitempty"`
	DefaultValue           json.RawMessage      `json:"defaultValue,omitempty"`
	Disabled               bool                 `json:"disabled"`
	DisabledWhen           *Condition           `json:"disabledWhen,omitempty"`
	Expanded               TreeKeySource        `json:"expanded"`
	FieldNames             TreeSelectFieldNames `json:"fieldNames"`
	HashClass              string               `json:"hashClass"`
	IconPrefix             string               `json:"iconPrefix"`
	LabelInValue           bool                 `json:"labelInValue"`
	ListHeight             float64              `json:"listHeight"`
	ListItemHeight         float64              `json:"listItemHeight"`
	ListItemHeightExplicit bool                 `json:"listItemHeightExplicit"`
	ListItemScrollOffset   *float64             `json:"listItemScrollOffset,omitempty"`
	LoadData               *Binding             `json:"loadData,omitempty"`
	Loaded                 TreeKeySource        `json:"loaded"`
	MaxCount               *float64             `json:"maxCount,omitempty"`
	Multiple               bool                 `json:"multiple"`
	NotFoundContent        json.RawMessage      `json:"notFoundContent,omitempty"`
	OnChange               *Binding             `json:"onChange,omitempty"`
	OnClear                *Binding             `json:"onClear,omitempty"`
	OnDeselect             *Binding             `json:"onDeselect,omitempty"`
	OnOpenChange           *Binding             `json:"onOpenChange,omitempty"`
	OnPopupScroll          *Binding             `json:"onPopupScroll,omitempty"`
	OnSearch               *Binding             `json:"onSearch,omitempty"`
	OnSelect               *Binding             `json:"onSelect,omitempty"`
	OnTreeExpand           *Binding             `json:"onTreeExpand,omitempty"`
	OnTreeLoad             *Binding             `json:"onTreeLoad,omitempty"`
	Open                   *bool                `json:"open,omitempty"`
	OpenBinding            *ValueBinding        `json:"openBinding,omitempty"`
	OpenControlled         bool                 `json:"openControlled"`
	PopupMatchSelectWidth  json.RawMessage      `json:"popupMatchSelectWidth,omitempty"`
	PopupStyle             map[string]string    `json:"popupStyle,omitempty"`
	Prefix                 string               `json:"prefix"`
	RenderContext          json.RawMessage      `json:"renderContext,omitempty"`
	RenderRest             *bool                `json:"renderRest,omitempty"`
	RenderState            json.RawMessage      `json:"renderState,omitempty"`
	Renderer               *TreeSelectRenderer  `json:"renderer,omitempty"`
	RootClass              string               `json:"rootClass"`
	RootPrefix             string               `json:"rootPrefix"`
	Rtl                    bool                 `json:"rtl"`
	Search                 TreeSelectSearch     `json:"search"`
	SearchBinding          *ValueBinding        `json:"searchBinding,omitempty"`
	SearchControlled       bool                 `json:"searchControlled"`
	SearchValue            *string              `json:"searchValue,omitempty"`
	SelectPrefix           string               `json:"selectPrefix"`
	Semantics              []SemanticState      `json:"semantics"`
	ShowCheckedStrategy    *string              `json:"showCheckedStrategy,omitempty"`
	ShowTreeIcon           json.RawMessage      `json:"showTreeIcon,omitempty"`
	Sources                []TreeSelectSource   `json:"sources"`
	TitleLabels            []TreeSelectTitle    `json:"titleLabels,omitempty"`
	TreeCheckStrictly      bool                 `json:"treeCheckStrictly"`
	TreeCheckable          json.RawMessage      `json:"treeCheckable,omitempty"`
	TreeData               []json.RawMessage    `json:"treeData"`
	TreeDataSimpleMode     json.RawMessage      `json:"treeDataSimpleMode,omitempty"`
	TreeDefaultExpandAll   bool                 `json:"treeDefaultExpandAll"`
	TreeExpandAction       json.RawMessage      `json:"treeExpandAction,omitempty"`
	TreeIcon               json.RawMessage      `json:"treeIcon,omitempty"`
	TreeLine               json.RawMessage      `json:"treeLine"`
	TreeNodeLabelProp      *string              `json:"treeNodeLabelProp,omitempty"`
	TreePrefix             string               `json:"treePrefix"`
	TreeRoot               string               `json:"treeRoot"`
	Value                  json.RawMessage      `json:"value,omitempty"`
	ValueCodec             Codec                `json:"valueCodec"`
	Virtual                *bool                `json:"virtual,omitempty"`
	ZeroRuntime            bool                 `json:"zeroRuntime"`
}
type TreeSelectDefaults struct {
	AllowClear   *SelectClearSpec `json:"allowClear,omitempty"`
	Semantic     SemanticDefaults `json:"semantic"`
	SwitcherIcon *ContentNode     `json:"switcherIcon,omitempty"`
	Variant      string           `json:"variant"`
}
type TreeSelectFieldNames struct {
	Children string `json:"children"`
	Label    string `json:"label"`
	Value    string `json:"value"`
}
type TreeSelectRenderer struct {
	Bank    string  `json:"bank"`
	Binding Binding `json:"binding"`
	Version string  `json:"version"`
}
type TreeSelectSearch struct {
	AutoClearSearchValue *bool       `json:"autoClearSearchValue,omitempty"`
	Enabled              *bool       `json:"enabled,omitempty"`
	Filter               *Expression `json:"filter,omitempty"`
	FilterEnabled        *bool       `json:"filterEnabled,omitempty"`
	TreeNodeFilterProp   *string     `json:"treeNodeFilterProp,omitempty"`
}
type TreeSelectSource struct {
	Field  *string        `json:"field,omitempty"`
	Part   *string        `json:"part,omitempty"`
	Path   []float64      `json:"path,omitempty"`
	Source string         `json:"source"`
	Value  *ComputedValue `json:"value,omitempty"`
}
type TreeSelectTitle struct {
	Label ComputedValue `json:"label"`
	Value ComputedValue `json:"value"`
}
type TypographyConfig struct {
	Children    ComputedValue       `json:"children"`
	Copy        *TypographyCopy     `json:"copy,omitempty"`
	Decorations []string            `json:"decorations"`
	Direction   string              `json:"direction"`
	Disabled    bool                `json:"disabled"`
	Edit        *TypographyEdit     `json:"edit,omitempty"`
	Ellipsis    *TypographyEllipsis `json:"ellipsis,omitempty"`
	Events      []DOMListener       `json:"events"`
	HashClass   string              `json:"hashClass"`
	IconPrefix  string              `json:"iconPrefix"`
	Kind        string              `json:"kind"`
	Nodes       []TypographyNode    `json:"nodes"`
	Placement   string              `json:"placement"`
	RootId      string              `json:"rootId"`
	RootPrefix  string              `json:"rootPrefix"`
	Semantics   []SemanticState     `json:"semantics"`
	Tag         string              `json:"tag"`
	Title       *string             `json:"title,omitempty"`
	Type        string              `json:"type"`
	Warnings    []DevWarning        `json:"warnings"`
	ZeroRuntime bool                `json:"zeroRuntime"`
}
type TypographyCopy struct {
	Expression *Expression               `json:"expression,omitempty"`
	Format     string                    `json:"format"`
	IconOnly   bool                      `json:"iconOnly"`
	OnCopy     *Binding                  `json:"onCopy,omitempty"`
	Source     *TypographyCopyTextSource `json:"source,omitempty"`
	Text       ComputedValue             `json:"text"`
	Titles     []ComputedValue           `json:"titles"`
}
type TypographyCopyTextSource struct {
	Headers         map[string]string `json:"headers"`
	Url             string            `json:"url"`
	WithCredentials bool              `json:"withCredentials"`
}
type TypographyEdit struct {
	Binding    *ValueBinding `json:"binding,omitempty"`
	Controlled bool          `json:"controlled"`
	Editing    bool          `json:"editing"`
	InputId    string        `json:"inputId"`
	OnCancel   *Binding      `json:"onCancel,omitempty"`
	OnChange   *Binding      `json:"onChange,omitempty"`
	OnEnd      *Binding      `json:"onEnd,omitempty"`
	OnStart    *Binding      `json:"onStart,omitempty"`
	RawText    ComputedValue `json:"rawText"`
	Text       string        `json:"text"`
	Triggers   []string      `json:"triggers"`
}
type TypographyEllipsis struct {
	Binding      *ValueBinding   `json:"binding,omitempty"`
	Controlled   bool            `json:"controlled"`
	Expandable   string          `json:"expandable"`
	Expanded     bool            `json:"expanded"`
	OnEllipsis   *Binding        `json:"onEllipsis,omitempty"`
	OnExpand     *Binding        `json:"onExpand,omitempty"`
	Rows         float64         `json:"rows"`
	RowsBinding  *ValueBinding   `json:"rowsBinding,omitempty"`
	Suffix       *string         `json:"suffix,omitempty"`
	Symbols      []ComputedValue `json:"symbols"`
	Tooltip      bool            `json:"tooltip"`
	TooltipTitle ComputedValue   `json:"tooltipTitle"`
}
type TypographyNode struct {
	Element bool          `json:"element"`
	Index   float64       `json:"index"`
	Value   ComputedValue `json:"value"`
}
type UploadBatchStartFile struct {
	File       UploadFileRef  `json:"file"`
	ParsedFile *UploadFileRef `json:"parsedFile,omitempty"`
}
type UploadConfig struct {
	AcceptFilter            *Expression              `json:"acceptFilter,omitempty"`
	ActionResolve           *Expression              `json:"actionResolve,omitempty"`
	BeforeUpload            *Expression              `json:"beforeUpload,omitempty"`
	Binding                 *ValueBinding            `json:"binding,omitempty"`
	Contents                []UploadContent          `json:"contents"`
	Context                 ComputedValue            `json:"context"`
	Controlled              bool                     `json:"controlled"`
	DataResolve             *Expression              `json:"dataResolve,omitempty"`
	DisabledWhen            *Condition               `json:"disabledWhen,omitempty"`
	Events                  []DOMListener            `json:"events"`
	FileList                ComputedValue            `json:"fileList"`
	HashClass               string                   `json:"hashClass"`
	IconPrefix              string                   `json:"iconPrefix"`
	InitialStyles           []SemanticStyle          `json:"initialStyles"`
	Locale                  map[string]string        `json:"locale"`
	OnChange                *Binding                 `json:"onChange,omitempty"`
	OnDownload              *Binding                 `json:"onDownload,omitempty"`
	OnDrop                  *Binding                 `json:"onDrop,omitempty"`
	OnPreview               *Binding                 `json:"onPreview,omitempty"`
	PreviewFile             *UploadPreviewFileSource `json:"previewFile,omitempty"`
	Processor               *UploadProcessorConfig   `json:"processor,omitempty"`
	Progress                *[]UploadProgressPlan    `json:"progress,omitempty"`
	Props                   ComputedValue            `json:"props"`
	Remove                  *Expression              `json:"remove,omitempty"`
	Renderer                *UploadRendererConfig    `json:"renderer,omitempty"`
	RequestProcessor        *UploadProcessorConfig   `json:"requestProcessor,omitempty"`
	RootPrefix              string                   `json:"rootPrefix"`
	Semantics               []SemanticState          `json:"semantics"`
	ShowDownloadIconResolve *Expression              `json:"showDownloadIconResolve,omitempty"`
	ShowPreviewIconResolve  *Expression              `json:"showPreviewIconResolve,omitempty"`
	ShowRemoveIconResolve   *Expression              `json:"showRemoveIconResolve,omitempty"`
	ValueCodec              Codec                    `json:"valueCodec"`
	ZeroRuntime             bool                     `json:"zeroRuntime"`
}
type UploadContent struct {
	Node     ContentNode      `json:"node"`
	OnClick  *Binding         `json:"onClick,omitempty"`
	Prepared *PreparedContent `json:"prepared,omitempty"`
	Rich     bool             `json:"rich"`
	Role     string           `json:"role"`
	Source   string           `json:"source"`
	Uid      string           `json:"uid"`
}
type UploadControl struct {
	Action   string                  `json:"action"`
	Batch    *[]UploadBatchStartFile `json:"batch,omitempty"`
	Error    *ComputedValue          `json:"error,omitempty"`
	Event    *UploadRefProgressEvent `json:"event,omitempty"`
	File     *UploadFileRef          `json:"file,omitempty"`
	Response *ComputedValue          `json:"response,omitempty"`
	Uid      *string                 `json:"uid,omitempty"`
	Xhr      *UploadXHRRef           `json:"xhr,omitempty"`
}
type UploadDefaultRequestOptions struct {
	Action          *ComputedValue `json:"action,omitempty"`
	Data            *ComputedValue `json:"data,omitempty"`
	Filename        *ComputedValue `json:"filename,omitempty"`
	Headers         *ComputedValue `json:"headers,omitempty"`
	Method          *ComputedValue `json:"method,omitempty"`
	WithCredentials *ComputedValue `json:"withCredentials,omitempty"`
}
type UploadDefaults struct {
	Accept        *ComputedValue         `json:"accept,omitempty"`
	AcceptFilter  *Expression            `json:"acceptFilter,omitempty"`
	CustomRequest *UploadProcessorConfig `json:"customRequest,omitempty"`
	Progress      *ComputedValue         `json:"progress,omitempty"`
	Semantic      SemanticDefaults       `json:"semantic"`
}
type UploadFileRef struct {
	Owner string `json:"owner"`
	Uid   string `json:"uid"`
}
type UploadFileTransform struct {
	File            *UploadTransformFileInfo `json:"file,omitempty"`
	Headers         map[string]string        `json:"headers"`
	Url             string                   `json:"url"`
	WithCredentials bool                     `json:"withCredentials"`
}
type UploadPreviewFileSource struct {
	Headers         map[string]string `json:"headers"`
	Url             string            `json:"url"`
	WithCredentials bool              `json:"withCredentials"`
}
type UploadProcess struct {
	Action      *string              `json:"action,omitempty"`
	Allow       *bool                `json:"allow,omitempty"`
	Data        *ComputedValue       `json:"data,omitempty"`
	Decision    *string              `json:"decision,omitempty"`
	Kind        string               `json:"kind"`
	Request     string               `json:"request"`
	RequestPlan *UploadRequestPlan   `json:"requestPlan,omitempty"`
	Skip        *bool                `json:"skip,omitempty"`
	Transform   *UploadFileTransform `json:"transform,omitempty"`
	Uid         string               `json:"uid"`
	Version     string               `json:"version"`
}
type UploadProcessorConfig struct {
	Action    bool    `json:"action"`
	Before    bool    `json:"before"`
	Binding   Binding `json:"binding"`
	Data      bool    `json:"data"`
	Remove    bool    `json:"remove"`
	Request   bool    `json:"request"`
	Transform bool    `json:"transform"`
	Version   string  `json:"version"`
}
type UploadProgressPlan struct {
	BaseClass  string             `json:"baseClass"`
	Parameters ProgressParameters `json:"parameters"`
	Semantics  SemanticState      `json:"semantics"`
	Uid        string             `json:"uid"`
}
type UploadQuery struct {
	Kind string `json:"kind"`
}
type UploadRead struct {
	Destination string      `json:"destination"`
	Query       UploadQuery `json:"query"`
	Result      Codec       `json:"result"`
}
type UploadRefProgressEvent struct {
	Percent *ComputedValue `json:"percent,omitempty"`
}
type UploadRender struct {
	Contents []UploadContent       `json:"contents"`
	Progress *[]UploadProgressPlan `json:"progress,omitempty"`
	Request  string                `json:"request"`
	Version  string                `json:"version"`
}
type UploadRendererConfig struct {
	Binding  Binding  `json:"binding"`
	Progress bool     `json:"progress"`
	Roles    []string `json:"roles"`
	Version  string   `json:"version"`
}
type UploadRequestFrame struct {
	Body    *ComputedValue `json:"body,omitempty"`
	Error   *ComputedValue `json:"error,omitempty"`
	Percent *ComputedValue `json:"percent,omitempty"`
	Type    string         `json:"type"`
}
type UploadRequestPlan struct {
	DefaultOptions *UploadDefaultRequestOptions `json:"defaultOptions,omitempty"`
	Mode           string                       `json:"mode"`
	Source         *UploadRequestStreamSource   `json:"source,omitempty"`
}
type UploadRequestStreamSource struct {
	Headers         map[string]string `json:"headers"`
	Url             string            `json:"url"`
	WithCredentials bool              `json:"withCredentials"`
}
type UploadTransformFileInfo struct {
	LastModified *ComputedValue `json:"lastModified,omitempty"`
	Name         string         `json:"name"`
	Type         string         `json:"type"`
}
type UploadXHRRef struct {
	Owner string `json:"owner"`
	Uid   string `json:"uid"`
}
type ValidationResult struct {
	Errors []string `json:"errors"`
}
type ValueBinding struct {
	Model string            `json:"model"`
	Path  []json.RawMessage `json:"path"`
}
type VariantChange struct {
	Variant string `json:"variant"`
}
type VariantSource struct {
	Borderless bool    `json:"borderless"`
	Explicit   string  `json:"explicit"`
	FormOwner  *string `json:"formOwner,omitempty"`
}
type WarningConfig struct {
	Strict *bool `json:"strict,omitempty"`
}
type WatermarkBindings struct {
	Color      *ValueBinding `json:"color,omitempty"`
	Content    *ValueBinding `json:"content,omitempty"`
	FontSize   *ValueBinding `json:"fontSize,omitempty"`
	GapX       *ValueBinding `json:"gapX,omitempty"`
	GapY       *ValueBinding `json:"gapY,omitempty"`
	OffsetLeft *ValueBinding `json:"offsetLeft,omitempty"`
	OffsetTop  *ValueBinding `json:"offsetTop,omitempty"`
	Rotate     *ValueBinding `json:"rotate,omitempty"`
	ZIndex     *ValueBinding `json:"zIndex,omitempty"`
}
type WatermarkColorStop struct {
	Color  string  `json:"color"`
	Offset float64 `json:"offset"`
}
type WatermarkConfig struct {
	Bindings  *WatermarkBindings `json:"bindings,omitempty"`
	Content   []WatermarkText    `json:"content"`
	Events    []DOMListener      `json:"events"`
	Font      WatermarkFont      `json:"font"`
	Gap       []float64          `json:"gap,omitempty"`
	Height    *float64           `json:"height,omitempty"`
	Image     string             `json:"image"`
	Inherit   bool               `json:"inherit"`
	Offset    []float64          `json:"offset,omitempty"`
	OnRemove  *Binding           `json:"onRemove,omitempty"`
	Rotate    *float64           `json:"rotate,omitempty"`
	Semantics []SemanticState    `json:"semantics"`
	Width     *float64           `json:"width,omitempty"`
	ZIndex    *float64           `json:"zIndex,omitempty"`
}
type WatermarkFont struct {
	Color      *WatermarkPaint `json:"color,omitempty"`
	FontFamily *string         `json:"fontFamily,omitempty"`
	FontSize   json.RawMessage `json:"fontSize,omitempty"`
	FontStyle  *string         `json:"fontStyle,omitempty"`
	FontWeight json.RawMessage `json:"fontWeight,omitempty"`
	TextAlign  *string         `json:"textAlign,omitempty"`
}
type WatermarkPaint struct {
	Geometry      []float64             `json:"geometry,omitempty"`
	Kind          string                `json:"kind"`
	Repetition    *string               `json:"repetition,omitempty"`
	SourceElement *string               `json:"sourceElement,omitempty"`
	SourceURL     *string               `json:"sourceURL,omitempty"`
	Stops         *[]WatermarkColorStop `json:"stops,omitempty"`
	Transform     []float64             `json:"transform,omitempty"`
	Value         *string               `json:"value,omitempty"`
}
type WatermarkText struct {
	Font WatermarkFont `json:"font"`
	Text string        `json:"text"`
}
type WaveConfig struct {
	Disabled    bool        `json:"disabled"`
	ShowEffect  *WaveEffect `json:"showEffect,omitempty"`
	TriggerType string      `json:"triggerType"`
}
type WaveEffect struct {
	Layers []WaveLayer `json:"layers"`
}
type WaveKeyframe struct {
	Offset float64               `json:"offset"`
	Style  map[string]string     `json:"style"`
	Styles map[string]Expression `json:"styles"`
}
type WaveLayer struct {
	Class      string                `json:"class"`
	Delay      Expression            `json:"delay"`
	Duration   Expression            `json:"duration"`
	Easing     Expression            `json:"easing"`
	Iterations int                   `json:"iterations"`
	Keyframes  []WaveKeyframe        `json:"keyframes"`
	Loop       bool                  `json:"loop"`
	Style      map[string]string     `json:"style"`
	Styles     map[string]Expression `json:"styles"`
	Text       string                `json:"text"`
	When       *Expression           `json:"when,omitempty"`
}
