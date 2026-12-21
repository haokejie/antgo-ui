import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import ts from "typescript-ast";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const source = path.join(root, "internal/schema/theme/source");
const aliases = (colorExternal) => ({
  name: "theme-sources",
  setup(api) {
    api.onResolve({ filter: /^@ant-design\/colors$/ }, () => ({
      path: path.join(source, "third_party/colors/index.js"),
    }));
    api.onResolve({ filter: /^@ant-design\/fast-color$/ }, () =>
      colorExternal
        ? { path: "@ant-design/fast-color", external: true }
        : { path: path.join(source, "primitives/color.ts") },
    );
    api.onResolve({ filter: /^@antgo\/go-algorithm$/ }, () =>
      colorExternal
        ? { path: "@antgo/go-algorithm", external: true }
        : { path: path.join(source, "primitives/go.ts") },
    );
  },
});
const options = {
  entryPoints: [path.join(source, "entry.ts")],
  bundle: true,
  format: "esm",
  target: "es2022",
  write: false,
  legalComments: "none",
};
const bundled = (await build({ ...options, plugins: [aliases(true)] })).outputFiles[0].text;
const tree = ts.createSourceFile(
  "theme.js",
  bundled,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.JS,
);
const fail = (n) => {
  throw new Error(`Unsupported portable theme rule ${ts.SyntaxKind[n.kind]}: ${n.getText(tree)}`);
};
const lit = (x) => ["lit", x];
function key(n) {
  if (ts.isComputedPropertyName(n)) return expr(n.expression);
  return lit(n.text);
}
function pattern(n) {
  if (ts.isIdentifier(n)) return ["name", n.text];
  if (ts.isObjectBindingPattern(n))
    return [
      "object",
      n.elements.map((p) => [
        p.dotDotDotToken ? "rest" : "field",
        p.propertyName?.text ?? p.name.text,
        pattern(p.name),
      ]),
    ];
  return fail(n);
}
function fn(n) {
  return [
    "fn",
    n.parameters.map((p) => [pattern(p.name), p.initializer ? expr(p.initializer) : null]),
    ts.isBlock(n.body) ? block(n.body) : [["return", expr(n.body)]],
  ];
}
function expr(n) {
  if (!n) return ["undefined"];
  if (ts.isParenthesizedExpression(n)) return expr(n.expression);
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return lit(n.text);
  if (ts.isNumericLiteral(n)) return lit(Number(n.text));
  if (n.kind === ts.SyntaxKind.TrueKeyword) return lit(true);
  if (n.kind === ts.SyntaxKind.FalseKeyword) return lit(false);
  if (n.kind === ts.SyntaxKind.NullKeyword) return lit(null);
  if (ts.isIdentifier(n)) return ["var", n.text];
  if (ts.isPropertyAccessExpression(n)) return ["get", expr(n.expression), lit(n.name.text)];
  if (ts.isElementAccessExpression(n))
    return ["get", expr(n.expression), expr(n.argumentExpression)];
  if (ts.isObjectLiteralExpression(n))
    return [
      "object",
      n.properties.map((p) => {
        if (ts.isSpreadAssignment(p)) return [null, expr(p.expression)];
        if (ts.isShorthandPropertyAssignment(p)) return [key(p.name), expr(p.name)];
        if (ts.isPropertyAssignment(p)) return [key(p.name), expr(p.initializer)];
        return fail(p);
      }),
    ];
  if (ts.isArrayLiteralExpression(n)) return ["array", n.elements.map(expr)];
  if (ts.isArrowFunction(n) || ts.isFunctionExpression(n)) return fn(n);
  if (ts.isCallExpression(n) || ts.isNewExpression(n))
    return ["call", expr(n.expression), (n.arguments ?? []).map(expr)];
  if (ts.isBinaryExpression(n))
    return ["binary", n.operatorToken.getText(tree), expr(n.left), expr(n.right)];
  if (ts.isPrefixUnaryExpression(n))
    return ["unary", ts.tokenToString(n.operator), expr(n.operand)];
  if (ts.isPostfixUnaryExpression(n))
    return ["postfix", ts.tokenToString(n.operator), expr(n.operand)];
  if (ts.isDeleteExpression(n)) return ["delete", expr(n.expression)];
  if (ts.isTypeOfExpression(n)) return ["typeof", expr(n.expression)];
  if (ts.isVoidExpression(n)) return ["void", expr(n.expression)];
  if (ts.isConditionalExpression(n))
    return ["conditional", expr(n.condition), expr(n.whenTrue), expr(n.whenFalse)];
  if (ts.isTemplateExpression(n))
    return [
      "template",
      [
        lit(n.head.text),
        ...n.templateSpans.flatMap((s) => [expr(s.expression), lit(s.literal.text)]),
      ],
    ];
  return fail(n);
}
function declarations(list) {
  return list.declarations.map((d) => ["declare", pattern(d.name), expr(d.initializer)]);
}
function block(n) {
  if (!n) return [];
  if (!ts.isBlock(n)) return stmt(n);
  return n.statements.flatMap(stmt);
}
const exports = {};
function stmt(n) {
  if (ts.isImportDeclaration(n)) {
    const native = { "@ant-design/fast-color": "$color", "@antgo/go-algorithm": "$go" }[
      n.moduleSpecifier.text
    ];
    if (!native) return fail(n);
    return n.importClause.namedBindings.elements.map((item) => [
      "declare",
      ["name", item.name.text],
      ["var", native],
    ]);
  }
  if (ts.isExportDeclaration(n)) {
    for (const e of n.exportClause.elements)
      exports[e.name.text] = e.propertyName?.text ?? e.name.text;
    return [];
  }
  if (ts.isVariableStatement(n)) return declarations(n.declarationList);
  if (ts.isFunctionDeclaration(n)) return [["function", n.name.text, fn(n)]];
  if (ts.isReturnStatement(n)) return [["return", expr(n.expression)]];
  if (ts.isExpressionStatement(n)) return [["expression", expr(n.expression)]];
  if (ts.isIfStatement(n))
    return [["if", expr(n.expression), block(n.thenStatement), block(n.elseStatement)]];
  if (ts.isForStatement(n))
    return [
      [
        "for",
        ts.isVariableDeclarationList(n.initializer)
          ? declarations(n.initializer)
          : [["expression", expr(n.initializer)]],
        expr(n.condition),
        expr(n.incrementor),
        block(n.statement),
      ],
    ];
  if (ts.isBlock(n)) return [["block", block(n)]];
  return fail(n);
}
const statements = tree.statements.flatMap(stmt);
const program = JSON.stringify({ version: 1, exports, statements });
await mkdir(path.join(root, "internal/themeengine"), { recursive: true });
await mkdir(path.join(root, "internal/browser/generated"), { recursive: true });
await writeFile(
  path.join(root, "internal/themeengine/program_gen.go"),
  `// Code generated from internal/schema/theme/source by tools/web/theme.mjs. DO NOT EDIT.\npackage themeengine\nconst programJSON = ${JSON.stringify(program)}\n`,
);
const browser = (await build({ ...options, plugins: [aliases(false)] })).outputFiles[0].text;
await writeFile(
  path.join(root, "internal/browser/generated/theme.mjs"),
  `// Generated from internal/schema/theme/source. DO NOT EDIT.\n${browser}`,
);
await writeFile(
  path.join(root, "internal/browser/generated/theme.d.mts"),
  `// Generated. DO NOT EDIT.\nimport type {ThemeSpec} from './protocol';\nexport type Token = Record<string, string | number | boolean>;\nexport type Resolved = {effective:ThemeSpec;token:Token;components:Record<string,Token>};\nexport const seed: Token;\nexport function tokenWarningCatalog(): Record<string, string[]>;\nexport const componentDefaults: Record<string, (token: Token) => Token>;\nexport function genRadius(value:number):Token;\nexport function resolveComponent(name: string, token: Token, effective: ThemeSpec): { token: Token; warnings: string[] };\nexport function generateColorPalettes(color: string): Record<number, string>;\nexport const darkPalettes: typeof generateColorPalettes;\nexport function primaryMap(colors: Record<number, string>): Token;\nexport function darkPrimaryBackground(colors: Token): Token;\nexport function primaryAliases(colors: Token): Token;\nexport function compute(override: Token, algorithms: ("default" | "dark" | "compact")[]): Token;\nexport function builtin(name:"default"|"dark"|"compact",seed:Token,previous?:Token):Token;\nexport function derive(seed:Token,override:Token,algorithms:string[],component?:string):Token;\nexport function resolve(parent:ThemeSpec|undefined,local:ThemeSpec):Resolved;\nexport function merge(parent:ThemeSpec|undefined,local:ThemeSpec):ThemeSpec;\n`,
);
const { compute, componentDefaults, builtin, seed } = await import(
  `data:text/javascript;base64,${Buffer.from(browser).toString("base64")}`
);
const kinds = Object.fromEntries(
  Object.entries(compute({}, ["default"])).map(([name, value]) => [name, typeof value]),
);
const mapKinds = Object.fromEntries(
  Object.entries(builtin("default", seed)).map(([name, value]) => [name, typeof value]),
);
const componentRules = JSON.parse(
  await readFile(path.join(root, "internal/schema/theme/components.json"), "utf8"),
);
const cssRules = JSON.parse(
  await readFile(path.join(root, "internal/schema/theme/css.json"), "utf8"),
);
const defaults = Object.fromEntries(
  Object.entries(componentDefaults).map(([name, prepare]) => [
    name,
    prepare(compute({}, ["default"])),
  ]),
);
const componentKinds = Object.fromEntries(
  Object.entries(defaults).map(([name, values]) => [
    name,
    Object.fromEntries(
      [...new Set([...Object.keys(values), ...Object.keys(componentRules[name].kinds ?? {})])].map(
        (key) => [
          key,
          componentRules[name].kinds?.[key] ??
            (componentRules[name].union.includes(key)
              ? ["number", "string"]
              : [typeof values[key]]),
        ],
      ),
    ),
  ]),
);
const componentOptionalDefaults = Object.fromEntries(
  Object.entries(componentRules)
    .filter(([, rule]) => rule.optionalDefaults?.length)
    .map(([name, rule]) => [name, rule.optionalDefaults]),
);
const cssName = (name, prefix = "ant") =>
  `--${prefix}-${name}`
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([A-Z]+)([A-Z][a-z0-9]+)/g, "$1-$2")
    .replace(/([a-z])([A-Z0-9])/g, "$1-$2")
    .toLowerCase();
const variables = Object.keys(kinds)
  .filter(
    (name) =>
      kinds[name] !== "boolean" &&
      !cssRules.ignore.includes(name) &&
      !cssRules.preserve.includes(name),
  )
  .map((name) => ({ name, css: cssName(name), unitless: cssRules.unitless.includes(name) }));
const cssMetadata = {
  global: variables,
  components: Object.fromEntries(
    Object.entries(componentKinds).map(([name, values]) => [
      name,
      {
        selectors: componentRules[name].selectors,
        resource: componentRules[name].resource,
        variables: Object.keys(values)
          .filter((key) => values[key].some((kind) => kind === "number" || kind === "string"))
          .map((key) => ({
            name: key,
            css: cssName(key, `ant-${name}`),
            unitless: componentRules[name].unitless.includes(key),
          })),
      },
    ]),
  ),
};
await mkdir(path.join(root, "theme"), { recursive: true });
await writeFile(
  path.join(root, "theme/algorithms_gen.go"),
  `// Code generated from internal/schema/theme/source. DO NOT EDIT.\npackage theme\nimport "github.com/haokejie/antgo-ui/internal/themeengine"\nconst tokenKindsJSON = ${JSON.stringify(JSON.stringify(kinds))}\nconst mapKindsJSON = ${JSON.stringify(JSON.stringify(mapKinds))}\nconst componentKindsJSON = ${JSON.stringify(JSON.stringify(componentKinds))}\nconst componentOptionalDefaultsJSON = ${JSON.stringify(JSON.stringify(componentOptionalDefaults))}\nfunc computeBuiltin(token Token, names []string) (Token,error) {return themeengine.Compute(token,names)}\n`,
);
await writeFile(
  path.join(root, "internal/browser/generated/theme-kinds.ts"),
  `// Generated. DO NOT EDIT.\nexport const tokenKinds: Record<string,string> = ${JSON.stringify(kinds)};\nexport const componentKinds:Record<string,Record<string,string[]>> = ${JSON.stringify(componentKinds)};\nexport const componentOptionalDefaults:Record<string,string[]> = ${JSON.stringify(componentOptionalDefaults)};\n`,
);
await mkdir(path.join(root, "internal/themecss"), { recursive: true });
await writeFile(
  path.join(root, "internal/themecss/metadata_gen.go"),
  `// Code generated from internal/schema/theme. DO NOT EDIT.\npackage themecss\nconst metadataJSON = ${JSON.stringify(JSON.stringify(cssMetadata))}\n`,
);
await writeFile(
  path.join(root, "internal/browser/generated/theme-css.ts"),
  `// Generated. DO NOT EDIT.\nexport type CSSVariable = {name:string;css:string;unitless:boolean};\nexport const cssMetadata: {global:CSSVariable[];components:Record<string,{selectors:string[];resource:string;variables:CSSVariable[]}>} = ${JSON.stringify(cssMetadata)};\n`,
);
// Named colors are primitive parsing data, shared with the Go FastColor adapter.
const colorSource = await readFile(path.join(source, "third_party/color/presetColors.js"), "utf8");
const colorTree = ts.createSourceFile(
  "colors.js",
  colorSource,
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.JS,
);
const colors = Object.fromEntries(
  colorTree.statements[0].expression.properties.map((p) => [p.name.text, p.initializer.text]),
);
const formats = JSON.parse(await readFile(path.join(source, "primitives/formats.json"), "utf8"));
await writeFile(
  path.join(root, "internal/themeengine/colors_gen.go"),
  `// Code generated from FastColor 3.0.1 preset colors and primitive format contract. DO NOT EDIT.\npackage themeengine\nconst colorNamesJSON = ${JSON.stringify(JSON.stringify(colors))}\nconst colorHexPattern = ${JSON.stringify(formats.hex)}\nconst colorFunctionalPattern = ${JSON.stringify(formats.functional)}\n`,
);
execFileSync(
  "gofmt",
  [
    "-w",
    "internal/themeengine/program_gen.go",
    "internal/themeengine/colors_gen.go",
    "theme/algorithms_gen.go",
    "internal/themecss/metadata_gen.go",
  ],
  { cwd: root },
);
console.log(`Theme rules: ${statements.length} portable statements`);
