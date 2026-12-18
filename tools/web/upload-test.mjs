import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { build } from "esbuild";
import * as native from "../../components/upload/native_gen.mjs";

const require = createRequire(import.meta.url),
  antd = path.dirname(require.resolve("antd/package.json")),
  rc = path.dirname(require.resolve("@rc-component/upload/package.json")),
  root = path.resolve(import.meta.dirname, "../.."),
  react = require("react"),
  originalUtils = require("antd/lib/upload/utils"),
  RcUpload = require("@rc-component/upload").default,
  AjaxUploader = require("@rc-component/upload/lib/AjaxUploader").default,
  locale = require("antd/lib/locale/en_US").default.Upload;
assert.equal(require("antd/package.json").version, "6.7.4");
assert.equal(require("@rc-component/upload/package.json").version, "1.1.1");

function original(props = {}, context = {}) {
  const modules = new Map(),
    effects = [],
    changes = [],
    refs = [],
    ConfigContext = {},
    DisabledContext = {};
  let current = context.fileList ?? props.fileList ?? props.defaultFileList ?? [];
  const getPrefixCls = (name, custom) =>
      custom || (name ? (context.prefixCls ?? "ant-upload") : (context.rootPrefixCls ?? "ant")),
    hooks = {
      ...react,
      useMemo: (callback) => callback(),
      useEffect: (callback) => context.effects?.push(callback),
      useRef: (value) => {
        const ref = { current: value };
        refs.push(ref);
        return ref;
      },
      useState: (initial) => [
        initial === "drop" ? (context.dragState ?? initial) : initial,
        () => {},
      ],
      useImperativeHandle: (ref, callback) => {
        ref.current = callback();
      },
      useContext: (value) =>
        value === DisabledContext ? (context.disabled ?? false) : { getPrefixCls },
      forwardRef: (callback) => callback,
    };
  function load(file) {
    if (modules.has(file)) return modules.get(file).exports;
    const module = { exports: {} };
    modules.set(file, module);
    const from = createRequire(file);
    const resolve = (name) => {
      if (name === "react") return hooks;
      if (name === "react-dom") return { flushSync: (callback) => callback() };
      if (name === "@rc-component/util")
        return {
          ...from(name),
          useControlledState: (initial, controlled) => [
            current ?? controlled ?? initial,
            (next) => {
              current = next;
            },
          ],
          useEvent: (callback) => callback,
          useDelayState: () => [!!context.showProgress, () => {}],
        };
      if (name === "@rc-component/motion")
        return { __esModule: true, default: "CSSMotion", CSSMotionList: "CSSMotionList" };
      if (name.endsWith("config-provider/DisabledContext"))
        return { __esModule: true, default: DisabledContext };
      if (name.endsWith("config-provider/context"))
        return {
          useComponentConfig: () => ({
            getPrefixCls,
            direction: context.direction,
            ...context.component,
          }),
        };
      if (name.endsWith("config-provider")) return { ConfigContext };
      if (name.endsWith("_util/warning")) return { devUseWarning: () => () => {} };
      if (name === "./style")
        return {
          __esModule: true,
          default: () => [context.hashClass ?? "", context.cssVarClass ?? ""],
        };
      if (name.endsWith("../locale"))
        return { useLocale: () => [{ ...locale, ...context.locale }] };
      if (name.endsWith("_util/hooks"))
        return { useForceUpdate: () => [0, context.onUpdate ?? (() => {})] };
      if (name.endsWith("button/Button")) return { __esModule: true, default: "Button" };
      if (name.endsWith("../../progress")) return { __esModule: true, default: "Progress" };
      if (name.endsWith("../../tooltip")) return { __esModule: true, default: "Tooltip" };
      const resolved = from.resolve(name);
      if (
        resolved.startsWith(antd) &&
        (/upload[/\\](Upload|Dragger)\.js$/.test(resolved) ||
          /upload[/\\]UploadList[/\\](index|ListItem)\.js$/.test(resolved) ||
          /useMergeSemantic[/\\]index\.js$/.test(resolved))
      )
        return load(resolved);
      return from(name);
    };
    new Function("module", "exports", "require", readFileSync(file, "utf8"))(
      module,
      module.exports,
      resolve,
    );
    return module.exports;
  }
  const upload = load(path.join(antd, "lib/upload/Upload.js")),
    Dragger = load(path.join(antd, "lib/upload/Dragger.js")).default,
    UploadList = load(path.join(antd, "lib/upload/UploadList/index.js")).default,
    ListItem = load(path.join(antd, "lib/upload/UploadList/ListItem.js")).default,
    ref = { current: null },
    actualProps = {
      ...props,
      onChange: (info) => {
        props.onChange?.(info);
        const capture = (item) => (item?.constructor === Object ? Object.assign({}, item) : item),
          observed = {
            ...info,
            file: capture(info.file),
            fileList: info.fileList.map(capture),
          };
        changes.push(observed);
        effects.push({ type: "change", info: observed });
      },
    },
    rootNode = context.dragger
      ? upload.default(Dragger(actualProps, ref).props, ref)
      : upload.default(actualProps, ref),
    nodes = (element, type, out = []) => {
      if (Array.isArray(element)) for (const child of element) nodes(child, type, out);
      else if (react.isValidElement(element)) {
        if (element.type === type) out.push(element);
        nodes(element.props.children, type, out);
        if (element.type === UploadList) nodes(element.props.appendAction, type, out);
      }
      return out;
    },
    rcNode = nodes(rootNode, RcUpload)[0],
    listNode = nodes(rootNode, UploadList)[0];
  rcNode.props.ref.current = { abort: (file) => effects.push({ type: "abort", file }) };
  const icons = Object.fromEntries(
    [
      "FileOutlined",
      "LoadingOutlined",
      "PaperClipOutlined",
      "PictureOutlined",
      "DeleteOutlined",
      "DownloadOutlined",
      "EyeOutlined",
    ].map((name) => [name, require(`@ant-design/icons/lib/icons/${name}`).default]),
  );
  const normalize = (value) => {
    if (Array.isArray(value)) return value.map(normalize);
    if (react.isValidElement(value)) {
      const found = Object.entries(icons).find(([, type]) => type === value.type);
      const type = found?.[0] ?? value.type;
      return {
        __uploadNode: true,
        type,
        props: normalize(
          Object.fromEntries(
            Object.entries(value.props).filter(([key]) => key !== "ref" && !/^on[A-Z]/.test(key)),
          ),
        ),
      };
    }
    if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype)
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalize(item)]));
    return value;
  };
  return {
    root: rootNode,
    rcNode,
    listNode,
    ref,
    changes,
    effects,
    normalize,
    ignore: upload.LIST_IGNORE,
    files: () => current,
    rc() {
      const uploader = new AjaxUploader(rcNode.props);
      return uploader.render();
    },
    list() {
      return UploadList(listNode.props, { current: null });
    },
    rows() {
      const rendered = UploadList(listNode.props, { current: null }),
        motion = rendered.props.children[0];
      return listNode.props.items.map((file) => {
        const node = motion.props.children({
          key: file.uid,
          file,
          className: "",
          style: undefined,
        });
        return { props: node.props, node: ListItem(node.props, { current: null }) };
      });
    },
    prototype(file) {
      const rendered = UploadList(listNode.props, { current: null }),
        motion = rendered.props.children[0],
        node = motion.props.children({ key: file.uid, file, className: "", style: undefined });
      return { props: node.props, node: ListItem(node.props, { current: null }) };
    },
    remove(file) {
      listNode.props.onRemove(file);
    },
  };
}
const cleanProps = (props) =>
    Object.fromEntries(
      Object.entries(props).filter(
        ([key]) => key !== "ref" && key !== "key" && key !== "children" && !/^on[A-Z]/.test(key),
      ),
    ),
  file = (uid, name = `${uid}.txt`) => ({
    uid,
    name,
    size: 3,
    type: "text/plain",
    lastModified: 123,
  });

test("pinned file helpers, maxCount and callback suppression preserve original list identity rules", () => {
  const old = [file("a"), file("b")];
  for (const value of [file("a", "new"), file("c"), { name: "a.txt" }]) {
    assert.deepEqual(native.file2Obj(value), originalUtils.file2Obj(value));
    assert.strictEqual(native.file2Obj(value).originFileObj, value);
    assert.deepEqual(native.updateFileList(value, old), originalUtils.updateFileList(value, old));
    assert.strictEqual(native.getFileItem(value, old), originalUtils.getFileItem(value, old));
    assert.deepEqual(native.removeFileItem(value, old), originalUtils.removeFileItem(value, old));
  }
  for (const maxCount of [undefined, 0, 1, 2, 1.5, -1]) {
    const batch = [file("a"), file("b"), file("c")].map((file) => ({ file, parsedFile: true })),
      oracle = original({ maxCount }),
      actual = native.nativeBatch([], batch, maxCount);
    oracle.ref.current.onBatchStart(batch);
    assert.deepEqual(actual.fileList, oracle.files());
    assert.deepEqual(actual.changes, oracle.changes);
    assert.deepEqual(actual.effects, oracle.effects);
    if (maxCount === 1) {
      assert.equal(actual.changes.length, 3);
      assert.equal(actual.fileList[0].uid, "c");
    }
  }
});

test("batch callbacks retain synchronous original metadata and suppressed callbacks still trim the list", () => {
  const a = Object.assign(new File(["a"], "a.txt"), { uid: "a" }),
    b = Object.assign(new File(["b"], "b.txt"), { uid: "b" }),
    batch = [a, b].map((file) => ({ file, parsedFile: file })),
    observed = [],
    oracle = original({
      onChange: (info) => {
        observed.push(
          info.fileList.map((entry) => ({
            uid: entry.uid,
            hasStatus: Object.hasOwn(entry, "status"),
            status: entry.status,
          })),
        );
      },
    }),
    actual = native.nativeBatch([], batch);
  oracle.ref.current.onBatchStart(batch);
  assert.deepEqual(observed, [
    [
      { uid: "a", hasStatus: true, status: "uploading" },
      { uid: "b", hasStatus: false, status: undefined },
    ],
    [
      { uid: "a", hasStatus: true, status: "uploading" },
      { uid: "b", hasStatus: true, status: "uploading" },
    ],
  ]);
  assert.equal(Object.hasOwn(actual.changes[0].fileList[1], "status"), false);
  assert.deepEqual(actual.changes, oracle.changes);
  assert.deepEqual(actual.fileList, oracle.files());
  assert.notStrictEqual(actual.changes[0].file, actual.fileList[0]);
  assert.notStrictEqual(actual.changes[0].fileList[1], actual.fileList[1]);
  assert.strictEqual(actual.changes[0].fileList[0].originFileObj, a);
  assert.strictEqual(actual.changes[0].fileList[1].originFileObj, b);
  assert.strictEqual(actual.changes[0], actual.effects[0].info);
  const kept = native.nativeBatch([], [{ file: a, parsedFile: null }]).changes[0].file;
  assert.ok(kept instanceof File);
  assert.strictEqual(native.nativeChange(kept, [kept]).changes[0].file, kept);
  const blob = Object.assign(new Blob(["b"]), { uid: "blob", name: "blob.txt" });
  assert.strictEqual(native.nativeChange(blob, [blob]).changes[0].fileList[0], blob);
  const xhr = new (class XHR {})(),
    metadata = { ...file("metadata"), originFileObj: a, xhr, response: { ok: true } },
    captured = native.nativeChange(metadata, [metadata]).changes[0].file;
  assert.strictEqual(captured.originFileObj, a);
  assert.strictEqual(captured.xhr, xhr);
  assert.strictEqual(captured.response, metadata.response);
  const initial = [file("a"), file("b"), file("c")],
    last = [{ file: file("d"), parsedFile: true }],
    limited = native.nativeBatch(initial, last, 2),
    limitedOracle = original({ defaultFileList: initial, maxCount: 2 });
  limitedOracle.ref.current.onBatchStart(last);
  assert.deepEqual(limited.changes, []);
  assert.deepEqual(limited.effects, []);
  assert.deepEqual(limitedOracle.changes, []);
  assert.deepEqual(limited.fileList, limitedOracle.files());
  assert.deepEqual(
    limited.fileList.map((entry) => entry.uid),
    ["a", "b"],
  );
});

test("success/progress/error/removed callbacks match real Upload closures and ignore absent files", async () => {
  for (const kind of ["success", "progress", "error"])
    for (const exists of [false, true]) {
      const uploadFile = file("a"),
        list = exists ? [uploadFile] : [],
        error = new Error("network"),
        xhr = { transport: "xhr" },
        oracle = original({ fileList: list }),
        args = {
          success: ['{"ok":true}', uploadFile, xhr],
          progress: [{ percent: 31.25 }, uploadFile],
          error: [error, { failed: true }, uploadFile],
        }[kind];
      oracle.ref.current[{ success: "onSuccess", progress: "onProgress", error: "onError" }[kind]](
        ...args,
      );
      let actual;
      if (kind === "success") actual = native.nativeSuccess(list, ...args);
      else if (kind === "progress") actual = native.nativeProgress(list, ...args);
      else actual = native.nativeError(list, ...args);
      assert.deepEqual(actual.fileList, oracle.files());
      assert.deepEqual(actual.changes, oracle.changes);
    }
  for (const resolved of [false, undefined, null, true]) {
    const current = [file("a"), file("b")],
      expected = current.map((item) => ({ ...item })),
      oracle = original({ fileList: expected, onRemove: () => resolved }),
      actual = native.nativeRemove(current, current[0], resolved);
    oracle.remove(expected[0]);
    await Promise.resolve();
    assert.deepEqual(actual.fileList, oracle.files());
    assert.deepEqual(actual.effects, oracle.effects);
    assert.equal(current[0].status, resolved === false ? undefined : "removed");
  }
  const frozen = Object.freeze({ ...file("a") });
  assert.doesNotThrow(() => native.nativeRemove([frozen], frozen, true));
  assert.equal(frozen.status, undefined);
});

let progressContract;
function loadProgressContract() {
  progressContract ??= build({
    absWorkingDir: root,
    stdin: {
      contents: `export {createUploadProgress} from "./components/upload/progress.ts";
export {createUploadContents} from "./components/upload/content-client.ts";
export {registerProgressParent,readProgressParameters} from "./components/progress/parent.ts";
export {Models} from "./internal/browser/runtime/models.ts";
export {readComputed} from "./internal/browser/shared/computed.ts";`,
      resolveDir: root,
      sourcefile: "upload-progress-contract.ts",
    },
    bundle: true,
    format: "esm",
    target: "es2022",
    write: false,
  }).then(
    (bundle) =>
      import(
        `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
      ),
  );
  return progressContract;
}
function progressParameters(overrides = {}) {
  return {
    bright: false,
    color: "",
    colorKind: "",
    colors: [],
    customFormat: false,
    customRounded: 0,
    gapDegree: 0,
    gapPlacement: "",
    gradientDirection: "",
    gradientFrom: "#1677ff",
    gradientTo: "#1677ff",
    hasGap: false,
    hasGradientDirection: false,
    hasSizeHeight: false,
    hasSizeWidth: false,
    hasStrokeWidth: false,
    hasSuccess: false,
    infoAlign: "end",
    infoPosition: "outer",
    legacyWidth: 120,
    linecap: "round",
    percent: 17,
    railColor: "",
    rounding: "",
    rtl: false,
    showInfo: true,
    sizeHeight: 0,
    sizeKind: "undefined",
    sizePreset: "",
    sizeWidth: 0,
    sizeWidthIsString: false,
    sizeWidthText: "",
    status: "",
    stepsCount: 0,
    stepsGap: 2,
    stepsKind: "undefined",
    stops: [],
    strokeWidth: 0,
    successColor: "",
    successPercent: 0,
    type: "line",
    ...overrides,
  };
}

test("Upload Progress plans preserve actual original child type, complete static props and last-spread percent", () => {
  const find = (element, type) => {
    if (!react.isValidElement(element)) return;
    if (element.type === type) return element;
    const children =
      element.type === "CSSMotion" && typeof element.props.children === "function"
        ? element.props.children({ className: "", style: undefined })
        : element.props.children;
    for (const child of react.Children.toArray(children)) {
      const match = find(child, type);
      if (match) return match;
    }
  };
  for (const progress of [
    undefined,
    {},
    {
      type: "circle",
      percent: 78,
      success: { percent: 21, strokeColor: "green" },
      showInfo: true,
      size: [80, 9],
      strokeWidth: 4,
      strokeColor: { from: "red", to: "blue" },
      steps: { count: 6, gap: 3 },
      rounding: Math.floor,
    },
  ]) {
    const item = { uid: "progress", name: "p", percent: 31, status: "uploading" },
      props = { fileList: [item], ...(progress === undefined ? {} : { progress }) },
      oracle = original(props, { showProgress: true }),
      child = find(oracle.rows()[0].node, "Progress"),
      actual = native.nativePrepare(props, { showProgress: true }).items[0].progressProps;
    assert.equal(child.type, "Progress");
    const expected = Object.fromEntries(
      Object.entries(child.props).filter(([, value]) => typeof value !== "function"),
    );
    assert.deepEqual(actual, expected);
    assert.equal(actual.percent, progress?.percent ?? item.percent);
    assert.equal(actual.type, progress?.type ?? "line");
  }
  assert.equal(native.nativeProgressProps({ uid: "x" }, {}), null);
});

test("actual Progress Success.Bind drives renderer input and stale derived parameters stay pending", async (t) => {
  const {
      createUploadProgress,
      createUploadContents,
      registerProgressParent,
      readProgressParameters,
      Models,
      readComputed,
    } = await loadProgressContract(),
    signal = new AbortController(),
    root = { id: "upload-root", isConnected: true },
    child = { id: "real-progress", dataset: { antgoComponent: "progress" }, isConnected: true },
    requests = [],
    models = new Models([{ name: "success", codec: { kind: "number" }, initial: 20 }]),
    config = {
      contents: [],
      renderer: { version: "progress-v1", binding: {}, roles: [], progress: true },
    },
    plan = { renderCalls: [] },
    context = {
      models,
      events: {
        afterCommit: (run) => run(),
        cancel() {},
        request(_root, _event, _binding, data, current) {
          return new Promise((resolve) => requests.push({ data, current, resolve }));
        },
      },
      report(error) {
        throw error;
      },
    };
  let progress;
  const contents = createUploadContents({
    root,
    publicID: "upload",
    config,
    context,
    signal: signal.signal,
    files: () => [],
    disabled: () => false,
    listType: () => "text",
    commit: (run) => run(),
    repaint() {},
    progress: () => progress,
  });
  progress = createUploadProgress({
    root,
    config,
    context,
    contents: () => contents,
    repaint: () => contents.sync(plan, "theme"),
  });
  const parent = registerProgressParent(child, {
      percent: () => 55,
      frame: (parameters) => progress.frame("p", child, parameters),
    }),
    parameters = progressParameters({ rounding: "custom", stepsKind: "number", stepsCount: 5 }),
    progressConfig = { parameters, successBinding: { model: "success", path: [] } },
    read = () => readProgressParameters(child, context, progressConfig),
    unsubscribe = models.subscribe(read, [progressConfig.successBinding]);
  t.after(() => {
    unsubscribe();
    parent.dispose();
    signal.abort();
  });
  assert.equal(read().parent.pending, true);
  assert.equal(requests.length, 1);
  assert.equal(readComputed(requests[0].data.context).progress[0].parameters.successPercent, 20);
  models.set("success", 40);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].current(), false);
  const input = readComputed(requests[1].data.context).progress[0];
  assert.equal(input.parameters.percent, 55);
  assert.equal(input.parameters.successPercent, 40);
  assert.throws(
    () =>
      progress.prepare([
        {
          uid: "p",
          parameters: { ...input.parameters, percent: 54 },
          semantics: { key: "static", classNames: {}, styles: [] },
          baseClass: "",
        },
      ]),
    /actual input/,
  );
  progress.prepare([
    {
      uid: "p",
      parameters: { ...input.parameters, customRounded: 3 },
      semantics: { key: "static", classNames: { root: "provider" }, styles: [] },
      baseClass: "base",
    },
  ])();
  const result = read();
  assert.equal(result.parent.pending, false);
  assert.equal(result.parameters.customRounded, 3);
  assert.equal(result.parameters.percent, 55);
  assert.equal(result.parameters.successPercent, 40);
  assert.equal(
    progress.inputs()[0].parameters.customRounded,
    0,
    "derived output never becomes another input/store",
  );
  assert.equal(result.parent.semantics.classNames.root, "provider");
  for (const request of requests) request.resolve();
});

test("Progress format bridge reuses its actual Go host and follows real showInfo gate", async () => {
  const { createUploadProgress } = await loadProgressContract(),
    host = { draft: "preserved", isConnected: true },
    root = {},
    child = { isConnected: true },
    description = { source: "format-source", role: "progressFormat", rich: true },
    content = {
      description: () => description,
      values: () => ({
        p: {
          progressFormat: native.node("AntgoUploadContent", {
            source: description.source,
            role: description.role,
          }),
        },
      }),
      node: () => host,
      signature: () => description.source,
    },
    config = { renderer: { roles: ["progressFormat"], progress: true } },
    bridge = createUploadProgress({
      root,
      config,
      context: { events: { afterCommit() {} } },
      contents: () => content,
      repaint() {},
    }),
    parameters = progressParameters({ customFormat: true });
  assert.strictEqual(bridge.frame("p", child, parameters).format.node, host);
  assert.deepEqual(bridge.calls(), [{ uid: "p", role: "progressFormat" }]);
  const saved = bridge.checkpoint();
  assert.strictEqual(bridge.frame("p", child, { ...parameters, percent: 63 }).format.node, host);
  assert.equal(host.draft, "preserved");
  bridge.frame("p", child, { ...parameters, showInfo: false });
  assert.deepEqual(bridge.calls(), []);
  saved();
  assert.deepEqual(bridge.calls(), [{ uid: "p", role: "progressFormat" }]);
  bridge.release("p", child);
  assert.deepEqual(bridge.inputs(), []);
});

let refContract;
function loadRefContract() {
  refContract ??= build({
    absWorkingDir: root,
    nodePaths: [path.join(root, "tools/web/node_modules")],
    stdin: {
      contents: `export {createUploadRef,applyUploadResult} from "./components/upload/ref-client.ts";
export {registerUpload} from "./components/upload/control.ts";
export {Models} from "./internal/browser/runtime/models.ts";
export {Events} from "./internal/browser/runtime/events.ts";
export {computedValue,readComputed} from "./internal/browser/shared/computed.ts";
export {logicalValue,storedValue} from "./internal/browser/shared/sparse.ts";
export {projectFile} from "./components/upload/metadata.ts";`,
      resolveDir: root,
      sourcefile: "upload-ref-contract.ts",
    },
    bundle: true,
    format: "esm",
    target: "es2022",
    write: false,
  }).then(
    (bundle) =>
      import(
        `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
      ),
  );
  return refContract;
}

async function refEnvironment(t, bound = false) {
  const api = await loadRefContract(),
    previous = Object.getOwnPropertyDescriptor(globalThis, "XMLHttpRequest");
  class XHR {
    readyState = 4;
    status = 200;
    statusText = "OK";
    responseURL = "/real";
  }
  Object.defineProperty(globalThis, "XMLHttpRequest", { configurable: true, value: XHR });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "XMLHttpRequest", previous);
    else delete globalThis.XMLHttpRequest;
  });
  const file = Object.assign(new File(["real"], "file.txt"), { uid: "f" }),
    root = {
      id: "ref-root",
      dataset: { antgoComponent: "upload" },
      isConnected: true,
      focus() {
        throw Error("later commit failed");
      },
    },
    listCodec = { kind: "array", items: { kind: "value" } },
    elementCodec = {
      kind: "object",
      properties: {
        id: { kind: "string" },
        root: { kind: "string" },
        component: { kind: "string" },
      },
    },
    initial = [api.projectFile(native.file2Obj(file), root.id)],
    models = new api.Models([
      { name: "source", codec: listCodec, initial: api.storedValue(listCodec, initial) },
      { name: "captured", codec: listCodec, initial: [] },
      { name: "later", codec: listCodec, initial: [] },
      {
        name: "element",
        codec: elementCodec,
        initial: { id: "old", root: "old", component: "old" },
      },
    ]),
    themes = { graph: {}, resources: new Set(), prepare: () => ({}) },
    callbacks = [],
    events = new api.Events(
      {},
      models,
      (error) => {
        throw error;
      },
      themes,
      () => () => {},
    ),
    context = { models, events },
    fileCaps = new Map([["f", file]]),
    xhrCaps = new Map(),
    config = {
      controlled: bound,
      binding: bound ? { model: "source", path: [] } : undefined,
      valueCodec: listCodec,
      fileList: api.computedValue(initial),
    };
  let inner = structuredClone(initial),
    alive = true;
  const current = () => (bound ? api.logicalValue(listCodec, models.get("source")) : inner),
    apply = (result) =>
      api.applyUploadResult(result, {
        root,
        config,
        context,
        write: (next) => {
          inner = next;
        },
        change: (info) => events.afterCommit(() => callbacks.push(info)),
      }),
    refs = api.createUploadRef({
      root,
      publicID: "ref",
      config,
      context,
      files: current,
      maximum: () => undefined,
      file(uid) {
        const result = fileCaps.get(uid);
        if (!result) throw Error("missing browser File");
        return result;
      },
      xhr(uid) {
        const result = xhrCaps.get(uid);
        if (!result) throw Error("missing completed XHR");
        return result;
      },
      valid: () => alive,
      commit: apply,
      checkpoint() {
        const saved = structuredClone(inner);
        return () => {
          inner = saved;
        };
      },
    });
  const unregister = api.registerUpload(root, { refs });
  t.after(unregister);
  return {
    ...api,
    XHR,
    root,
    file,
    models,
    events,
    listCodec,
    elementCodec,
    refs,
    config,
    current,
    callbacks,
    fileCaps,
    xhrCaps,
    setAlive: (value) => {
      alive = value;
    },
  };
}

test("Upload Ref callbacks match original four methods with lossless response/error/progress values", async (t) => {
  const env = await refEnvironment(t),
    selector = { owner: "ref", uid: "f" },
    oracle = original({ defaultFileList: [native.file2Obj(env.file)] }),
    projection = env.refs.project(),
    project = (files) => files.map((file) => env.projectFile(file, env.root.id));
  const run = (data, invoke) => {
    invoke();
    const change = projection.prepare(data, env.models);
    change.commit();
    assert.deepEqual(projection.read({ kind: "file-list" }, env.models), project(oracle.files()));
    assert.deepEqual(env.current(), project(oracle.files()));
  };
  run({ action: "batch-start", batch: [{ file: selector, parsedFile: selector }] }, () =>
    oracle.ref.current.onBatchStart([{ file: env.file, parsedFile: env.file }]),
  );
  for (const value of [undefined, null, 0, -0]) {
    run({ action: "progress", file: selector, event: { percent: env.computedValue(value) } }, () =>
      oracle.rcNode.props.onProgress({ percent: value }, env.file),
    );
    run({ action: "success", file: selector, response: env.computedValue(value) }, () =>
      oracle.rcNode.props.onSuccess(value, env.file),
    );
    run(
      {
        action: "error",
        file: selector,
        error: env.computedValue(value),
        response: env.computedValue(value),
      },
      () => oracle.rcNode.props.onError(value, value, env.file),
    );
  }
  run({ action: "progress", file: selector, event: {} }, () =>
    oracle.rcNode.props.onProgress({}, env.file),
  );
});

test("Upload File/XHR selectors require real owner capabilities and removed files stay native no-ops", async (t) => {
  const env = await refEnvironment(t),
    projection = env.refs.project(),
    success = { action: "success", file: { owner: "ref", uid: "f" } };
  assert.throws(
    () => projection.prepare({ ...success, file: { owner: "other", uid: "f" } }, env.models),
    /owner mismatch/,
  );
  env.fileCaps.clear();
  assert.throws(() => projection.prepare(success, env.models), /missing browser File/);
  env.fileCaps.set("f", env.file);
  assert.throws(
    () => projection.prepare({ ...success, xhr: { owner: "other", uid: "f" } }, env.models),
    /owner mismatch/,
  );
  assert.throws(
    () => projection.prepare({ ...success, xhr: { owner: "ref", uid: "f" } }, env.models),
    /missing completed XHR/,
  );
  const xhr = new env.XHR();
  env.xhrCaps.set("f", xhr);
  projection.prepare({ ...success, xhr: { owner: "ref", uid: "f" } }, env.models).commit();
  assert.deepEqual(env.current()[0].xhr, {
    kind: "xml-http-request",
    readyState: 4,
    status: 200,
    statusText: "OK",
    responseURL: "/real",
  });
  const absent = { owner: "ref", uid: "removed" },
    count = env.callbacks.length;
  for (const data of [
    { action: "success", file: absent, xhr: absent },
    { action: "error", file: absent },
    { action: "progress", file: absent, event: {} },
  ])
    assert.doesNotThrow(() => projection.prepare(data, env.models).commit());
  assert.equal(env.callbacks.length, count);
  const change = projection.prepare(success, env.models);
  env.setAlive(false);
  assert.throws(() => change.commit(), /no longer mounted/);
});

test("Upload mutations, Capture and model patch share one ordered transaction and rollback", async (t) => {
  for (const bound of [false, true]) {
    const env = await refEnvironment(t, bound),
      selector = { owner: "ref", uid: "f" },
      commands = [
        {
          type: "upload.control",
          target: env.root.id,
          data: { action: "progress", file: selector, event: { percent: env.computedValue(37) } },
        },
        {
          type: "upload.read",
          target: env.root.id,
          data: { query: { kind: "file-list" }, destination: "captured", result: env.listCodec },
        },
        {
          type: "upload.read",
          target: env.root.id,
          data: {
            query: { kind: "native-element" },
            destination: "element",
            result: env.elementCodec,
          },
        },
        {
          type: "model.patch",
          target: "element",
          data: { path: ["root"], value: "patched-after-capture", merge: false },
        },
        {
          type: "upload.control",
          target: env.root.id,
          data: { action: "success", file: selector, response: env.computedValue(null) },
        },
        {
          type: "upload.read",
          target: env.root.id,
          data: { query: { kind: "file-list" }, destination: "later", result: env.listCodec },
        },
      ],
      lookup = (id) => (id === env.root.id ? env.root : null);
    const plan = env.events.operations(commands, env.models, lookup),
      publication = env.events.publication(),
      batch = env.models.batch();
    assert.equal(env.current()[0].percent, 0);
    assert.equal(env.callbacks.length, 0);
    plan.commit();
    batch.commit();
    publication.commit();
    assert.equal(env.logicalValue(env.listCodec, env.models.get("captured"))[0].percent, 37);
    assert.equal(env.logicalValue(env.listCodec, env.models.get("later"))[0].status, "done");
    assert.deepEqual(env.models.get("element"), {
      id: env.root.id,
      root: "patched-after-capture",
      component: "upload",
    });
    const saved = env.models.snapshot(),
      list = structuredClone(env.current()),
      before = env.callbacks.length,
      failing = env.events.operations(
        [...commands, { type: "component.focus", target: env.root.id, data: null }],
        env.models,
        lookup,
      ),
      failedPublication = env.events.publication(),
      failedBatch = env.models.batch();
    assert.throws(() => failing.commit(), /later commit failed/);
    env.models.restore(saved);
    failedBatch.rollback();
    failing.rollback();
    failedPublication.rollback();
    assert.deepEqual(env.current(), list);
    assert.equal(env.callbacks.length, before);
    assert.equal(env.models.get("element").id, env.root.id);
    if (bound) {
      const versions = env.models.snapshotVersions(),
        value = env.storedValue(env.listCodec, [{ ...env.current()[0], percent: 99 }]);
      env.models.set("source", value);
      const stale = env.events.operations([commands[0]], env.models, lookup, versions);
      stale.commit();
      assert.equal(env.current()[0].percent, 99);
      assert.equal(env.callbacks.length, before);
    }
  }
});

test("Upload controlled Ref setters keep parent values as the actual locked controlled hook does", async (t) => {
  const env = await refEnvironment(t);
  env.config.controlled = true;
  const before = structuredClone(env.current()),
    projection = env.refs.project();
  projection
    .prepare(
      { action: "success", file: { owner: "ref", uid: "f" }, response: env.computedValue(0) },
      env.models,
    )
    .commit();
  assert.deepEqual(env.current(), before);
  assert.deepEqual(projection.read({ kind: "file-list" }, env.models), before);
  assert.equal(env.callbacks.length, 1);
  const file = require.resolve("@rc-component/util/lib/hooks/useControlledState"),
    module = { exports: {} };
  let inner = before;
  new Function("module", "exports", "require", readFileSync(file, "utf8"))(
    module,
    module.exports,
    (name) => {
      if (name === "react")
        return {
          useState: () => [
            inner,
            (next) => {
              inner = next;
            },
          ],
        };
      if (name === "./useLayoutEffect") return { __esModule: true, default() {} };
      return createRequire(file)(name);
    },
  );
  const controlled = module.exports.default(before, before),
    next = [{ ...before[0], status: "done" }];
  controlled[1](next);
  assert.strictEqual(module.exports.default(before, before)[0], before);
  assert.strictEqual(module.exports.default(before, undefined)[0], next);
  const pending = projection.prepare(
    { action: "success", file: { owner: "ref", uid: "f" } },
    env.models,
  );
  env.setAlive(false);
  assert.throws(() => pending.commit(), /no longer mounted/);
});

let previewContract;
function loadPreviewContract() {
  previewContract ??= build({
    absWorkingDir: root,
    stdin: {
      contents: `export {previewFile} from "./components/upload/preview-file.ts";
export {createThumbnails} from "./components/upload/thumbnails.ts";
export {projectFile} from "./components/upload/metadata.ts";
export {computedValue,readComputed} from "./internal/browser/shared/computed.ts";`,
      resolveDir: root,
      sourcefile: "upload-preview-contract.ts",
    },
    bundle: true,
    format: "esm",
    target: "es2022",
    write: false,
  }).then(
    (bundle) =>
      import(
        `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
      ),
  );
  return previewContract;
}

test("image predicate expression drives original icon/img branches without evaluating synthetic prototypes", () => {
  const expression = {
    op: "get",
    args: [
      { op: "get", args: [{ op: "value" }, { op: "literal", value: "flags" }] },
      { op: "literal", value: "image" },
    ],
  };
  assert.doesNotThrow(() =>
    native.nativePrepare({ listType: "picture", fileList: [], isImageUrlResolve: expression }),
  );
  const find = (element, predicate) => {
    if (!react.isValidElement(element)) return;
    if (predicate(element)) return element;
    for (const child of react.Children.toArray(element.props.children)) {
      const result = find(child, predicate);
      if (result) return result;
    }
  };
  for (const listType of ["picture", "picture-card", "picture-circle"])
    for (const image of [false, true]) {
      const row = {
          uid: "image",
          name: "image.txt",
          type: image ? "text/plain" : "image/png",
          status: "done",
          url: "/asset.txt",
          thumbUrl: "/thumbnail.txt",
          flags: { image },
        },
        oracle = original({ listType, fileList: [row], isImageUrl: (file) => file.flags.image }),
        actual = native.nativePrepare({ listType, fileList: [row], isImageUrlResolve: expression })
          .items[0],
        thumbnail = find(
          oracle.rows()[0].node,
          (node) => node.type === "a" && node.props.className.includes("list-item-thumbnail"),
        ),
        expected = oracle.normalize(thumbnail);
      assert.equal(actual.icon.type, "a");
      assert.equal(actual.icon.props.children.type, image ? "img" : "FileOutlined");
      assert.deepEqual(actual.icon, expected);
      if (image) assert.equal(actual.icon.props.children.props.src, row.thumbUrl);
      else assert.match(actual.icon.props.className, /list-item-file/);
    }
});

test("preview endpoint transports real File/Blob and accepts only JSON string results", async (t) => {
  const { previewFile, readComputed } = await loadPreviewContract(),
    source = { url: "/preview", headers: { "X-Preview": "yes" }, withCredentials: true },
    signal = new AbortController(),
    metadata = { uid: "preview", name: "row.txt", absent: undefined, negative: -0 };
  let responseValue = "/thumb.png",
    current;
  const fetcher = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, source.url);
    assert.equal(options.method, "POST");
    assert.strictEqual(options.headers, source.headers);
    assert.strictEqual(options.signal, signal.signal);
    assert.equal(options.credentials, "include");
    assert.ok(options.body instanceof FormData);
    const sent = options.body.get("file");
    assert.ok(sent instanceof Blob);
    assert.deepEqual(await sent.arrayBuffer(), await current.arrayBuffer());
    if (current instanceof File) assert.strictEqual(sent, current);
    else
      assert.equal(
        current instanceof File,
        false,
        "a Blob is never given a fabricated File identity",
      );
    assert.deepEqual(readComputed(JSON.parse(options.body.get("metadata")).file), metadata);
    return Response.json(responseValue);
  });
  for (const input of [new File(["real"], "actual.txt"), new Blob([new Uint8Array([0, 255])])]) {
    current = input;
    assert.equal(await previewFile(source, input, metadata, signal.signal), "/thumb.png");
    responseValue = "";
    assert.equal(await previewFile(source, input, metadata, signal.signal), "");
    responseValue = "/thumb.png";
  }
  responseValue = 0;
  await assert.rejects(previewFile(source, current, metadata, signal.signal), /JSON string/);
  let errorBodyCanceled = 0;
  fetcher.mock.mockImplementation(
    async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode("still streaming"));
          },
          cancel() {
            errorBodyCanceled++;
          },
        }),
        { status: 422 },
      ),
  );
  await assert.rejects(previewFile(source, current, metadata, signal.signal), /422/);
  assert.equal(errorBodyCanceled, 1, "a non-2xx response cancels its still-open body");
  fetcher.mock.mockImplementation(
    (_url, options) =>
      new Promise((_resolve, reject) =>
        options.signal.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true },
        ),
      ),
  );
  const aborted = assert.rejects(previewFile(source, current, metadata, signal.signal), {
    name: "AbortError",
  });
  signal.abort();
  await aborted;
});

test("slow preview follows original progress/success object replacement and cancels owned HTTP only", async (t) => {
  const { createThumbnails, projectFile } = await loadPreviewContract(),
    root = { id: "preview-owner" },
    signal = new AbortController(),
    requests = [],
    errors = [],
    originalFile = Object.assign(new File(["old"], "original.png", { type: "image/png" }), {
      uid: "p",
    }),
    parsedFile = Object.assign(new File(["new"], "parsed.png", { type: "image/png" }), {
      uid: "p",
    }),
    source = { url: "/preview", headers: {}, withCredentials: false },
    previous = Object.getOwnPropertyDescriptor(globalThis, "XMLHttpRequest");
  Object.defineProperty(globalThis, "XMLHttpRequest", { configurable: true, value: class {} });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "XMLHttpRequest", previous);
    else delete globalThis.XMLHttpRequest;
  });
  t.mock.method(
    globalThis,
    "fetch",
    (_url, options) =>
      new Promise((resolve, reject) => {
        const request = { file: options.body.get("file"), resolve, reject, signal: options.signal };
        options.signal.addEventListener(
          "abort",
          () => reject(new DOMException("Canceled", "AbortError")),
          { once: true },
        );
        requests.push(request);
      }),
  );
  const projection = (rows) => rows.map((row) => projectFile(row, root.id));
  let state = projection(native.nativeBatch([], [{ file: originalFile, parsedFile }]).fileList),
    expected = original({ fileList: [] });
  expected.ref.current.onBatchStart([{ file: originalFile, parsedFile }]);
  const previews = [],
    effect = (items) => {
      const effects = [],
        view = original(
          {
            listType: "picture",
            fileList: items,
            previewFile: (file) => new Promise((resolve) => previews.push({ file, resolve })),
          },
          { effects },
        );
      effects.length = 0;
      view.list();
      effects[0]();
    };
  effect(expected.files());
  const thumbnails = createThumbnails({
    root,
    signal: signal.signal,
    files: () => state,
    write: (next) => {
      state = next;
    },
    commit: (run) => run(),
    previewFile: source,
    report: (error) => errors.push(error),
  });
  thumbnails.adopt([originalFile]);
  thumbnails.sync("picture", true);
  state = projection(native.nativeProgress(state, { percent: 10 }, originalFile).fileList);
  expected = original({ fileList: expected.files() });
  expected.rcNode.props.onProgress({ percent: 10 }, originalFile);
  effect(expected.files());
  thumbnails.sync("picture", true);
  state = projection(native.nativeSuccess(state, { ok: true }, parsedFile).fileList);
  expected = original({ fileList: expected.files() });
  expected.rcNode.props.onSuccess({ ok: true }, parsedFile);
  effect(expected.files());
  thumbnails.adopt([parsedFile]);
  thumbnails.sync("picture", true);
  assert.deepEqual(
    requests.map((request) => request.file),
    previews.map((preview) => preview.file),
  );
  assert.deepEqual(
    previews.map((preview) => preview.file),
    [originalFile, originalFile, parsedFile],
  );
  assert.ok(requests[0].signal.aborted && requests[1].signal.aborted);
  previews[0].resolve("/stale.png");
  previews[1].resolve("/stale-progress.png");
  previews[2].resolve("/latest.png");
  requests[2].resolve(Response.json("/latest.png"));
  await new Promise(setImmediate);
  assert.equal(state[0].thumbUrl, "/latest.png");
  assert.equal(expected.files()[0].thumbUrl, "/latest.png");
  assert.equal(requests[2].signal.aborted, true, "settlement releases the HTTP controller");
  state = projection(native.nativeProgress(state, { percent: 20 }, parsedFile).fileList);
  thumbnails.sync("picture", true);
  const externalAbort = new DOMException("External abort", "AbortError");
  requests[3].reject(externalAbort);
  await new Promise(setImmediate);
  assert.strictEqual(errors.pop(), externalAbort);
  assert.equal(state[0].thumbUrl, "");
  state = projection(native.nativeProgress(state, { percent: 30 }, parsedFile).fileList);
  thumbnails.sync("picture", true);
  state = [];
  thumbnails.sync("picture", true);
  await new Promise(setImmediate);
  assert.equal(requests[4].signal.aborted, true);
  assert.deepEqual(errors, []);
  state = projection([native.file2Obj(parsedFile)]);
  thumbnails.adopt([parsedFile]);
  thumbnails.sync("picture", true);
  signal.abort();
  await new Promise(setImmediate);
  assert.equal(requests[5].signal.aborted, true);
  assert.deepEqual(errors, []);
});

let customRequestContract;
function loadCustomRequestContract() {
  customRequestContract ??= build({
    absWorkingDir: root,
    stdin: {
      contents: `export {createUploadProcessing} from "./components/upload/processing.ts";
export {createCustomRequest} from "./components/upload/custom-request.ts";
export {computedValue,readComputed} from "./internal/browser/shared/computed.ts";`,
      resolveDir: root,
      sourcefile: "upload-custom-request-contract.ts",
    },
    bundle: true,
    format: "esm",
    target: "es2022",
    write: false,
  }).then(
    (bundle) =>
      import(
        `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
      ),
  );
  return customRequestContract;
}

test("native post/abort preserve original callbacks, request table, and actual defaultRequest", (t) => {
  function run(useNative) {
    const origin = Object.assign(new File(["old"], "origin.txt"), { uid: "u" }),
      parsed = Object.assign(new File(["new"], "parsed.txt"), { uid: "u" }),
      processed = { origin, parsedFile: parsed, action: "/upload", data: { n: 0 } },
      reqs = Object.create(null),
      calls = [];
    let options;
    const props = {
        ...RcUpload.defaultProps,
        onStart(file) {
          assert.strictEqual(file, origin);
          calls.push("start");
        },
        customRequest(current, info) {
          calls.push("request");
          options = current;
          assert.strictEqual(
            info.defaultRequest,
            useNative ? native.nativeRequest : require("@rc-component/upload/lib/request").default,
          );
          assert.strictEqual(current.file, parsed);
          return { abort: () => calls.push("abort:u") };
        },
        onProgress(event, file) {
          assert.strictEqual(file, parsed);
          calls.push(["progress", event]);
        },
        onSuccess(body, file, xhr) {
          assert.strictEqual(file, parsed);
          calls.push(["success", body, xhr]);
        },
        onError(error, body, file) {
          assert.strictEqual(file, parsed);
          calls.push(["error", error, body]);
        },
      },
      uploader = new AjaxUploader(props);
    uploader._isMounted = true;
    uploader.reqs = reqs;
    if (useNative) native.nativePost(props, processed, reqs);
    else uploader.post(processed);
    assert.deepEqual(calls, ["start", "request"]);
    assert.ok(reqs.u);
    options.onProgress({});
    options.onSuccess(0, undefined);
    assert.equal(Object.hasOwn(reqs, "u"), false);
    options.onError("later", null);
    options.onProgress({ percent: 40 });
    reqs.a = { abort: () => calls.push("abort:a") };
    reqs.b = { abort: () => calls.push("abort:b") };
    if (useNative) {
      native.nativeAbort(reqs, "a");
      native.nativeAbort(reqs);
    } else {
      uploader.abort("a");
      uploader.abort();
    }
    assert.deepEqual(Object.keys(reqs), []);
    if (useNative) native.nativePost(props, processed, reqs, false);
    else {
      uploader._isMounted = false;
      uploader.post(processed);
    }
    return calls;
  }
  assert.deepEqual(run(true), run(false));
  const prior = Object.getOwnPropertyDescriptor(globalThis, "XMLHttpRequest"),
    transport = transportHarness(),
    reqs = Object.create(null),
    file = Object.assign(new File(["bytes"], "default.txt"), { uid: "d" });
  Object.defineProperty(globalThis, "XMLHttpRequest", {
    configurable: true,
    value: transport.XMLHttpRequest,
  });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, "XMLHttpRequest", prior);
    else delete globalThis.XMLHttpRequest;
  });
  native.nativePost(
    { name: "file" },
    { origin: file, parsedFile: file, action: "/default", data: {} },
    reqs,
  );
  assert.deepEqual(transport.calls[0], ["open", "post", "/default", true]);
  assert.ok(reqs.d, "the original defaultRequest runs even when onStart is omitted");
  native.nativeAbort(reqs, "d");
  assert.deepEqual(transport.calls.at(-1), ["abort"]);
});

test("request plans use their effective processor and abort only their independent query", async () => {
  const { createUploadProcessing, readComputed } = await loadCustomRequestContract(),
    requests = [],
    canceled = [],
    jobs = [],
    owner = new AbortController(),
    binding = { marker: "effective-provider" },
    processing = createUploadProcessing({
      root: { isConnected: true },
      publicID: "custom-owner",
      signal: owner.signal,
      config: {
        processor: { version: "local" },
        requestProcessor: { version: "effective", request: true, binding },
      },
      context: {
        events: {
          request(_root, _name, actualBinding, data, current, token) {
            assert.strictEqual(actualBinding, binding);
            return new Promise((resolve) => requests.push({ data, current, token, resolve }));
          },
          cancel(_root, name, token) {
            assert.equal(name, "upload.process");
            canceled.push(token);
          },
        },
      },
    }),
    file = { uid: "p", name: "parsed.txt" },
    options = { action: "/xhr", filename: "file", data: undefined },
    signal = new AbortController(),
    pending = processing.request(file, options, signal.signal),
    data = { version: "effective", request: requests[0].token, uid: "p", kind: "request" };
  assert.deepEqual(readComputed(requests[0].data.options), options);
  assert.equal(requests[0].data.version, "effective");
  for (const requestPlan of [
    { mode: "default", source: { url: "/x", headers: {}, withCredentials: false } },
    { mode: "stream" },
  ])
    assert.throws(
      () => processing.prepare({ ...data, requestPlan }, () => {}),
      /invalid custom request plan/,
    );
  processing
    .prepare({ ...data, requestPlan: { mode: "default" } }, (job) => jobs.push(job))
    .commit();
  assert.equal(requests[0].current(), true);
  for (const job of jobs) job();
  assert.deepEqual(await pending, { mode: "default" });
  signal.abort();
  assert.deepEqual(canceled, [], "settled requests remove their abort listener");
  requests[0].resolve();
  const nextSignal = new AbortController(),
    aborted = assert.rejects(processing.request(file, options, nextSignal.signal), {
      name: "AbortError",
    });
  nextSignal.abort();
  await aborted;
  assert.deepEqual(canceled, [requests[1].token]);
  assert.equal(requests[1].current(), false);
  requests[1].resolve();
  processing.dispose();
});

test("custom stream splits UTF8 frames, keeps missing percent and forwards every callback", async (t) => {
  const { createCustomRequest, computedValue, readComputed } = await loadCustomRequestContract(),
    file = Object.assign(new File([new Uint8Array([0, 255])], "parsed.txt"), { uid: "stream" }),
    source = { url: "/stream", headers: { "X-Stream": "yes" }, withCredentials: true },
    frames = [
      { type: "progress" },
      { type: "progress", percent: computedValue(undefined) },
      { type: "progress", percent: computedValue(-0) },
      { type: "success", body: computedValue("中文 😀") },
      { type: "error", error: computedValue("retry"), body: computedValue(null) },
      { type: "success", body: computedValue(0) },
    ],
    bytes = new TextEncoder().encode(frames.map((frame) => JSON.stringify(frame)).join("\n")),
    calls = [],
    reports = [],
    owner = new AbortController();
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, source.url);
    assert.strictEqual(init.headers, source.headers);
    assert.equal(init.credentials, "include");
    assert.equal(init.method, "POST");
    assert.strictEqual(init.body.get("file"), file);
    const metadata = JSON.parse(init.body.get("metadata"));
    assert.equal(readComputed(metadata.file).uid, "stream");
    const options = readComputed(metadata.options);
    assert.deepEqual(Object.keys(options), [
      "action",
      "filename",
      "data",
      "headers",
      "withCredentials",
      "method",
    ]);
    assert.equal(Object.hasOwn(options, "file"), false);
    return new Response(
      new ReadableStream({
        start(controller) {
          for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
          controller.close();
        },
      }),
    );
  });
  const custom = createCustomRequest({
    owner: "stream-owner",
    signal: owner.signal,
    processing: { request: async () => ({ mode: "stream", source }) },
    report: (error) => reports.push(error),
  });
  custom(
    {
      file,
      action: "/unused",
      filename: "file",
      method: "post",
      onProgress: (event) => calls.push(["progress", event]),
      onSuccess: (body, xhr) => calls.push(["success", body, xhr]),
      onError: (error, body) => calls.push(["error", error, body]),
    },
    {
      defaultRequest() {
        throw Error("stream must not run defaultRequest");
      },
    },
  );
  await new Promise(setImmediate);
  assert.equal(calls.length, 6);
  assert.deepEqual(calls[0], ["progress", {}]);
  assert.deepEqual(calls[1], ["progress", { percent: undefined }]);
  assert.ok(Object.is(calls[2][1].percent, -0));
  assert.deepEqual(calls.slice(3), [
    ["success", "中文 😀", undefined],
    ["error", "retry", null],
    ["success", 0, undefined],
  ]);
  assert.deepEqual(reports, []);
  owner.abort();
});

test("custom request default delegation, adapter errors, EOF and owner abort preserve callback semantics", async (t) => {
  const { createCustomRequest, computedValue } = await loadCustomRequestContract(),
    file = Object.assign(new File(["bytes"], "parsed.txt"), { uid: "resource" }),
    owner = new AbortController(),
    calls = [],
    reports = [],
    options = {
      file,
      action: "/original",
      filename: "file",
      method: "post",
      onSuccess: (body) => calls.push(["success", body]),
      onError: (error, body) => calls.push(["error", error, body]),
    };
  let delegatedAbort = 0,
    delegatedOptions;
  const customDefault = createCustomRequest({
    owner: "o",
    signal: owner.signal,
    processing: { request: async () => ({ mode: "default" }) },
    report: (error) => reports.push(error),
  });
  const defaultInfo = {
      defaultRequest(actual) {
        delegatedOptions = actual;
        assert.strictEqual(actual.file, options.file);
        assert.equal(actual.action, options.action);
        assert.equal(actual.filename, options.filename);
        assert.equal(actual.method, options.method);
        return { abort: () => delegatedAbort++ };
      },
    },
    handle = customDefault(options, defaultInfo);
  await new Promise(setImmediate);
  handle.abort();
  assert.equal(delegatedAbort, 1);
  customDefault(options, defaultInfo);
  await new Promise(setImmediate);
  delegatedOptions.onSuccess(0, undefined);
  assert.deepEqual(calls.pop(), ["success", 0]);
  customDefault(options, defaultInfo);
  await new Promise(setImmediate);
  delegatedOptions.onError("default failure", null);
  assert.deepEqual(calls.pop(), ["error", "default failure", null]);
  customDefault(options, defaultInfo);
  await new Promise(setImmediate);
  owner.abort();
  assert.equal(
    delegatedAbort,
    2,
    "owner abort only cancels the remaining in-flight default delegate",
  );
  const source = { url: "/stream", headers: {}, withCredentials: false },
    streamOwner = new AbortController(),
    custom = createCustomRequest({
      owner: "o",
      signal: streamOwner.signal,
      processing: { request: async () => ({ mode: "stream", source }) },
      report: (error) => reports.push(error),
    }),
    fetcher = t.mock.method(globalThis, "fetch", async () => new Response(""));
  custom(options, {});
  await new Promise(setImmediate);
  assert.deepEqual(calls, [], "EOF never invents success");
  let invalidCanceled = 0;
  for (const body of [
    "{bad}\n",
    `${JSON.stringify({ type: "success", percent: computedValue(20) })}\n`,
    `${JSON.stringify({ type: "success", body: { kind: "number", number: "bad" } })}\n`,
  ]) {
    fetcher.mock.mockImplementation(
      async () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(new TextEncoder().encode(body));
            },
            cancel() {
              invalidCanceled++;
            },
          }),
        ),
    );
    custom(options, {});
    await new Promise(setImmediate);
    const callback = calls.pop();
    assert.equal(callback[0], "error");
    assert.ok(callback[1] instanceof Error);
    assert.equal(callback[2], undefined);
  }
  assert.equal(invalidCanceled, 3, "invalid frames cancel their still-open body reader");
  fetcher.mock.mockImplementation(async () => new Response("failed", { status: 503 }));
  custom(options, {});
  await new Promise(setImmediate);
  assert.match(calls.pop()[1].message, /503/);
  const networkError = Error("stream network failure");
  fetcher.mock.mockImplementation(async () => {
    throw networkError;
  });
  custom(options, {});
  await new Promise(setImmediate);
  assert.deepEqual(calls.pop(), ["error", networkError, undefined]);
  let canceled = 0,
    fetchSignal;
  fetcher.mock.mockImplementation(async (_url, init) => {
    fetchSignal = init.signal;
    return new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              `${JSON.stringify({ type: "success", body: computedValue("done") })}\n`,
            ),
          );
        },
        cancel() {
          canceled++;
        },
      }),
    );
  });
  const reqs = Object.create(null);
  native.nativePost(
    { customRequest: custom, onSuccess: (body) => calls.push(["success", body]) },
    { origin: file, parsedFile: file, action: "/ignored", data: {} },
    reqs,
  );
  await new Promise(setImmediate);
  assert.deepEqual(calls.pop(), ["success", "done"]);
  assert.equal(Object.hasOwn(reqs, "resource"), false);
  streamOwner.abort();
  await new Promise(setImmediate);
  assert.equal(canceled, 1);
  assert.equal(fetchSignal.aborted, true);
  assert.deepEqual(calls, []);
  assert.deepEqual(reports, []);
  owner.abort();
});

let transformContract;
function loadTransformContract() {
  transformContract ??= build({
    absWorkingDir: root,
    stdin: {
      contents: `export {createUploadProcessing} from "./components/upload/processing.ts";
export {transformFile} from "./components/upload/transform-file.ts";
export {computedValue,readComputed} from "./internal/browser/shared/computed.ts";`,
      resolveDir: root,
      sourcefile: "upload-transform-contract.ts",
    },
    bundle: true,
    format: "esm",
    target: "es2022",
    write: false,
  }).then(
    (bundle) =>
      import(
        `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
      ),
  );
  return transformContract;
}

test("transform processor requires an explicit skip or source and publishes only after commit", async () => {
  const { createUploadProcessing, readComputed } = await loadTransformContract(),
    requests = [],
    jobs = [],
    signal = new AbortController(),
    metadata = { uid: "transform", name: "original.txt" },
    batch = [metadata, { name: "later.txt" }],
    source = { url: "/transform", headers: {}, withCredentials: false },
    processing = createUploadProcessing({
      root: { isConnected: true },
      publicID: "transform-owner",
      config: { processor: { version: "transform-v1", binding: {}, transform: true } },
      context: {
        events: {
          request(_root, _name, _binding, data, current) {
            return new Promise((resolve) => requests.push({ data, current, resolve }));
          },
        },
      },
      signal: signal.signal,
    }),
    skipped = processing.transform(metadata, batch),
    converted = processing.transform(metadata, batch),
    response = (index, fields) => ({
      version: "transform-v1",
      request: requests[index].data.request,
      uid: metadata.uid,
      kind: "transform",
      ...fields,
    });
  assert.equal(requests[0].data.kind, "transform");
  assert.deepEqual(requests[0].data.fileList.map(readComputed), batch);
  for (const invalid of [
    { skip: true, transform: source },
    { skip: false },
    { transform: source },
    { skip: false, transform: source, action: "/upload" },
  ])
    assert.throws(() => processing.prepare(response(0, invalid), () => {}), /transform processor/);
  processing.prepare(response(0, { skip: true }), (job) => jobs.push(job)).commit();
  processing
    .prepare(response(1, { skip: false, transform: source }), (job) => jobs.push(job))
    .commit();
  assert.ok(requests.every((request) => request.current()));
  for (const job of jobs) job();
  assert.equal(await skipped, undefined);
  assert.strictEqual(await converted, source);
  for (const request of requests) request.resolve();
  processing.dispose();
});

test("transform helper sends original multipart bytes, preserves File options, and propagates HTTP/abort", async (t) => {
  const { transformFile, computedValue, readComputed } = await loadTransformContract(),
    original = new File([new Uint8Array([0, 255, 65])], "original.txt", {
      type: "text/plain",
      lastModified: 123,
    }),
    metadata = { uid: "t", name: original.name, absent: undefined, negative: -0 },
    batch = [metadata, { name: "later.txt" }],
    signal = new AbortController(),
    descriptor = {
      url: "/transform-bytes",
      headers: { "X-Transform": "explicit" },
      withCredentials: false,
    },
    calls = [],
    convertedBytes = new Uint8Array([0, 128, 255, 66]);
  const fetcher = t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    assert.equal(url, descriptor.url);
    assert.equal(options.method, "POST");
    assert.strictEqual(options.headers, descriptor.headers);
    assert.strictEqual(options.signal, signal.signal);
    assert.ok(options.body instanceof FormData);
    assert.deepEqual([...options.body.keys()], ["file", "metadata"]);
    assert.strictEqual(options.body.get("file"), original);
    const sent = JSON.parse(options.body.get("metadata"));
    assert.deepEqual(readComputed(sent.file), metadata);
    assert.deepEqual(sent.fileList.map(readComputed), batch);
    return new Response(new Blob([convertedBytes], { type: "application/octet-stream" }));
  });
  const blob = await transformFile(descriptor, original, metadata, batch, signal.signal);
  assert.ok(blob instanceof Blob && !(blob instanceof File));
  assert.deepEqual(new Uint8Array(await blob.arrayBuffer()), convertedBytes);
  assert.equal(calls[0].options.credentials, "same-origin");
  for (const lastModified of [undefined, null, 456]) {
    const before = Date.now(),
      source = {
        ...descriptor,
        withCredentials: true,
        file: {
          name: "converted.dat",
          type: "TEXT/PLAIN",
          lastModified: computedValue(lastModified),
        },
      },
      file = await transformFile(source, original, metadata, batch, signal.signal);
    assert.ok(file instanceof File);
    assert.equal(file.name, "converted.dat");
    assert.equal(file.type, "text/plain");
    if (lastModified === undefined)
      assert.ok(file.lastModified >= before && file.lastModified <= Date.now());
    else assert.equal(file.lastModified, lastModified === null ? 0 : lastModified);
    assert.deepEqual(new Uint8Array(await file.arrayBuffer()), convertedBytes);
    assert.equal(calls.at(-1).options.credentials, "include");
  }
  const count = calls.length;
  await assert.rejects(
    transformFile(
      { ...descriptor, file: { name: "bad", type: "", lastModified: computedValue("bad") } },
      original,
      metadata,
      batch,
      signal.signal,
    ),
    /lastModified requires a number or null/,
  );
  assert.equal(calls.length, count, "invalid File options fail before sending bytes");
  fetcher.mock.mockImplementation(async () => new Response("failed", { status: 422 }));
  await assert.rejects(transformFile(descriptor, original, metadata, batch, signal.signal), /422/);
  fetcher.mock.mockImplementation(
    (_url, options) =>
      new Promise((_resolve, reject) => {
        assert.strictEqual(options.signal, signal.signal);
        options.signal.addEventListener(
          "abort",
          () => reject(new DOMException("Aborted", "AbortError")),
          { once: true },
        );
      }),
  );
  const aborted = assert.rejects(
    transformFile(descriptor, original, metadata, batch, signal.signal),
    { name: "AbortError" },
  );
  signal.abort();
  await aborted;
});

test("transformed Blob/File bytes follow original rc parsing while action/data receive the original File", async () => {
  const transformed = new Uint8Array([0, 255, 128, 42]);
  async function run(useNative, asFile) {
    const source = Object.assign(new File(["original"], "source.txt", { type: "text/plain" }), {
        uid: "original",
      }),
      output = asFile
        ? new File([transformed], "new.bin", { type: "application/custom", lastModified: 456 })
        : new Blob([transformed], { type: "application/blob" }),
      files = [source],
      trace = [],
      props = {
        ...RcUpload.defaultProps,
        beforeUpload: async () => output,
        action(file) {
          assert.strictEqual(file, source);
          trace.push("action");
          return "/upload";
        },
        data(file) {
          assert.strictEqual(file, source);
          trace.push("data");
          return { from: file.name };
        },
      },
      result = useNative
        ? await native.nativeProcessFile(props, source, files)
        : await new AjaxUploader(props).processFile(source, files);
    assert.strictEqual(result.origin, source);
    assert.equal(result.parsedFile === output, asFile);
    assert.deepEqual(new Uint8Array(await result.parsedFile.arrayBuffer()), transformed);
    return {
      name: result.parsedFile.name,
      type: result.parsedFile.type,
      uid: result.parsedFile.uid,
      action: result.action,
      data: result.data,
      trace,
    };
  }
  for (const asFile of [false, true]) {
    const actual = await run(true, asFile);
    assert.deepEqual(actual, await run(false, asFile));
    assert.equal(actual.name, asFile ? "new.bin" : "source.txt");
    assert.equal(actual.type, asFile ? "application/custom" : "text/plain");
  }
});

test("async action/data processors preserve original file order and reject either request failure", async () => {
  const bundle = await build({
      absWorkingDir: root,
      entryPoints: ["components/upload/processing.ts"],
      bundle: true,
      format: "esm",
      target: "es2022",
      write: false,
    }),
    { createUploadProcessing } = await import(
      `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
    );
  async function run(useNative, fail) {
    const source = Object.assign(new File(["request"], "request.txt"), { uid: "request" }),
      files = [source],
      queued = [],
      trace = [],
      jobs = [],
      failure = Error(`failed ${fail}`),
      signal = new AbortController();
    let notify, releaseBefore;
    const processing = createUploadProcessing({
        root: { isConnected: true },
        publicID: "request-owner",
        config: { processor: { version: "v2", binding: {}, action: true, data: true } },
        context: {
          events: {
            request(_root, name, _binding, data, current, channel) {
              assert.equal(name, "upload.process");
              assert.equal(channel, data.request);
              assert.equal(data.file.object.fields.uid.scalar, source.uid);
              return new Promise((resolve, reject) => {
                const request = { data, current, resolve, reject };
                if (notify) {
                  const deliver = notify;
                  notify = undefined;
                  deliver(request);
                } else queued.push(request);
              });
            },
          },
        },
        signal: signal.signal,
      }),
      next = () =>
        queued.length
          ? Promise.resolve(queued.shift())
          : new Promise((resolve) => {
              notify = resolve;
            }),
      metadata = () => ({ uid: source.uid, name: source.name }),
      props = {
        ...RcUpload.defaultProps,
        beforeUpload(file, list) {
          assert.strictEqual(file, source);
          assert.strictEqual(list, files);
          trace.push("before");
          return new Promise((resolve) => {
            releaseBefore = resolve;
          });
        },
        action(file) {
          assert.strictEqual(file, source);
          trace.push("action");
          return processing.action(metadata());
        },
        data(file) {
          assert.strictEqual(file, source);
          trace.push("data");
          return processing.data(metadata());
        },
      },
      pending = useNative
        ? native.nativeProcessFile(props, source, files)
        : new AjaxUploader(props).processFile(source, files),
      observed = pending.then(
        (result) => ({ result }),
        (error) => ({ error }),
      );
    assert.deepEqual(trace, ["before"]);
    releaseBefore(undefined);
    for (const kind of ["action", "data"]) {
      const request = await next(),
        response = { ...request.data, uid: source.uid };
      delete response.owner;
      delete response.file;
      assert.equal(request.data.kind, kind);
      assert.equal(request.current(), true);
      assert.deepEqual(
        trace,
        kind === "action" ? ["before", "action"] : ["before", "action", "data"],
      );
      if (fail === kind) {
        request.reject(failure);
        assert.strictEqual((await observed).error, failure);
        break;
      }
      if (kind === "action") {
        assert.throws(
          () => processing.prepare({ ...response, action: "/go", allow: true }, () => {}),
          /requires only action/,
        );
        response.action = "/go";
      } else {
        assert.throws(
          () => processing.prepare({ ...response, data: { kind: "null" } }, () => {}),
          /requires an object/,
        );
        response.data = {
          kind: "object",
          object: {
            fields: {
              token: { kind: "string", scalar: "go" },
              absent: { kind: "undefined" },
              minus: { kind: "number", number: "-0" },
            },
          },
        };
      }
      processing.prepare(response, (job) => jobs.push(job)).commit();
      assert.equal(request.current(), true, "the HTTP decision waits for publication");
      for (const job of jobs.splice(0)) job();
      request.resolve();
    }
    const outcome = await observed;
    processing.dispose();
    if (fail) return { rejected: outcome.error === failure, trace };
    assert.equal(outcome.result.action, "/go");
    assert.equal(outcome.result.data.token, "go");
    assert.equal(Object.hasOwn(outcome.result.data, "absent"), true);
    assert.equal(outcome.result.data.absent, undefined);
    assert.ok(Object.is(outcome.result.data.minus, -0));
    return { action: outcome.result.action, data: outcome.result.data, trace };
  }
  for (const failure of [undefined, "action", "data"])
    assert.deepEqual(await run(true, failure), await run(false, failure));
});

test("processor requests stay independent and resolve only after committed decisions", async () => {
  const bundle = await build({
      absWorkingDir: root,
      entryPoints: ["components/upload/processing.ts"],
      bundle: true,
      format: "esm",
      target: "es2022",
      write: false,
    }),
    { createUploadProcessing } = await import(
      `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
    ),
    requests = [],
    signal = new AbortController(),
    owner = { isConnected: true },
    processing = createUploadProcessing({
      root: owner,
      publicID: "upload-owner",
      config: { processor: { version: "v1", binding: {}, before: true, remove: true } },
      context: {
        events: {
          request(root, name, _binding, data, current, channel) {
            assert.strictEqual(root, owner);
            assert.equal(name, "upload.process");
            return new Promise((resolve, reject) => {
              requests.push({ data, current, channel, resolve, reject });
            });
          },
        },
      },
      signal: signal.signal,
    }),
    files = [file("a"), file("b")],
    beforeA = processing.before(files[0], files),
    beforeB = processing.before(files[1], files),
    removing = processing.remove(files[0]),
    jobs = [],
    response = (index, fields) => ({
      version: "v1",
      request: requests[index].data.request,
      uid: index === 1 ? "b" : "a",
      kind: index === 2 ? "remove" : "before",
      ...fields,
    }),
    flush = () => {
      for (const job of jobs.splice(0)) job();
    };
  assert.equal(new Set(requests.map((request) => request.channel)).size, 3);
  assert.ok(requests.every((request) => request.current()));
  assert.equal(requests[0].data.owner, "upload-owner");
  assert.ok(Array.isArray(requests[0].data.fileList), "the Go []File codec receives an array");
  assert.equal(Object.hasOwn(requests[2].data, "fileList"), false);
  assert.throws(
    () => processing.prepare(response(0, { version: "wrong", decision: "keep" }), jobs.push),
    /identity mismatch/,
  );
  assert.throws(
    () => processing.prepare(response(0, { decision: "keep", allow: true }), jobs.push),
    /requires only a decision/,
  );
  const rollback = processing.prepare(response(0, { decision: "keep" }), (job) => jobs.push(job));
  rollback.commit();
  assert.equal(requests[0].current(), true);
  rollback.rollback();
  flush();
  assert.equal(requests[0].current(), true, "a rolled back decision retains its pending Promise");
  processing.prepare(response(0, { decision: "keep" }), (job) => jobs.push(job)).commit();
  processing.prepare(response(1, { decision: "ignore" }), (job) => jobs.push(job)).commit();
  processing.prepare(response(2, { allow: false }), (job) => jobs.push(job)).commit();
  assert.ok(requests.every((request) => request.current()));
  flush();
  assert.deepEqual(await Promise.all([beforeA, beforeB, removing]), ["keep", "ignore", false]);
  assert.ok(requests.every((request) => !request.current()));
  for (const request of requests) request.resolve();

  const missing = assert.rejects(processing.before(files[0], files), /omitted its decision/);
  requests[3].resolve();
  await missing;
  const error = Error("request rejected"),
    failed = assert.rejects(processing.remove(files[0]), (actual) => actual === error);
  requests[4].reject(error);
  await failed;
  const aborted = assert.rejects(processing.before(files[0], files), { name: "AbortError" });
  signal.abort();
  await aborted;
  assert.equal(requests[5].current(), false);
  processing.prepare(response(5, { decision: "upload" }), (job) => jobs.push(job)).commit();
  assert.equal(jobs.length, 0);
  requests[5].resolve();
  processing.dispose();
});

test("uploadFiles assigns each uid just before processing and awaits the original parallel chain", async () => {
  function deferred() {
    let resolve;
    const promise = new Promise((done) => {
      resolve = done;
    });
    return { promise, resolve };
  }
  async function run(useNative) {
    const files = [new File(["a"], "a.txt"), new File(["b"], "b.txt")],
      before = files.map(deferred),
      action = files.map(deferred),
      data = files.map(deferred),
      batch = deferred(),
      trace = [],
      calls = [],
      props = {
        ...RcUpload.defaultProps,
        beforeUpload(file, list) {
          const index = files.indexOf(file);
          assert.ok(index >= 0);
          calls.push({ name: file.name, uids: list.map((item) => Object.hasOwn(item, "uid")) });
          trace.push(`before:${index}`);
          return before[index].promise;
        },
        action(file) {
          const index = files.indexOf(file);
          trace.push(`action:${index}`);
          return action[index].promise;
        },
        data(file) {
          const index = files.indexOf(file);
          trace.push(`data:${index}`);
          return data[index].promise;
        },
        onBatchStart: batch.resolve,
      },
      uploader = new AjaxUploader(props);
    uploader.post = () => {};
    const pending = useNative ? native.nativeProcessFiles(props, files) : batch.promise;
    if (!useNative) uploader.uploadFiles(files);
    assert.deepEqual(trace, ["before:0", "before:1"]);
    assert.deepEqual(
      calls.map((call) => call.uids),
      [
        [true, false],
        [true, true],
      ],
    );
    before[1].resolve(undefined);
    await Promise.resolve();
    assert.deepEqual(trace, ["before:0", "before:1", "action:1"]);
    before[0].resolve(undefined);
    await Promise.resolve();
    action[0].resolve("/a");
    await Promise.resolve();
    action[1].resolve("/b");
    await Promise.resolve();
    assert.deepEqual(trace, ["before:0", "before:1", "action:1", "action:0", "data:0", "data:1"]);
    data[1].resolve({ index: 1 });
    data[0].resolve({ index: 0 });
    const result = await pending,
      origins = result.map((entry) => entry.origin ?? entry.file);
    assert.deepEqual(origins, files, "completion order does not reorder the original batch");
    assert.ok(result.every((entry, index) => entry.parsedFile === files[index]));
    assert.ok(files.every((file) => typeof file.uid === "string"));
    assert.notEqual(files[0].uid, files[1].uid);
    if (useNative) {
      assert.deepEqual(
        result.map((entry) => entry.action),
        ["/a", "/b"],
      );
      assert.deepEqual(
        result.map((entry) => entry.data),
        [{ index: 0 }, { index: 1 }],
      );
    }
    return { calls, trace, names: origins.map((file) => file.name) };
  }
  assert.deepEqual(await run(true), await run(false));
});

test("async metadata decisions and rejection follow original BeforeUpload and rc processing", async () => {
  async function run(useNative, decision) {
    const source = Object.assign(new File(["async"], "async.txt"), { uid: "async" }),
      files = [source],
      trace = [];
    let resolve, reject;
    const promise = new Promise((done, fail) => {
        resolve = done;
        reject = fail;
      }),
      beforeUpload = () => promise,
      oracle = original({ beforeUpload }),
      props = {
        ...RcUpload.defaultProps,
        beforeUpload: useNative
          ? (file, list) => native.nativeBeforeUpload(file, list, beforeUpload)
          : oracle.rcNode.props.beforeUpload,
        action() {
          trace.push("action");
          return "/upload";
        },
        data() {
          trace.push("data");
          return {};
        },
      },
      pending = useNative
        ? native.nativeProcessFile(props, source, files)
        : new AjaxUploader(props).processFile(source, files);
    await Promise.resolve();
    assert.deepEqual(trace, [], "the original request waits for the async decision");
    if (decision === "reject") reject(Error("async veto"));
    else if (decision === "keep") resolve(false);
    else if (decision === "ignore") resolve(useNative ? native.LIST_IGNORE : oracle.ignore);
    else resolve(undefined);
    const processed = await pending,
      batch = [{ file: processed.origin, parsedFile: processed.parsedFile }],
      actual = useNative ? native.nativeBatch([], batch) : undefined;
    if (!useNative) oracle.ref.current.onBatchStart(batch);
    const summarize = (file) => ({ uid: file.uid, name: file.name, status: file.status });
    return {
      parsed: processed.parsedFile !== null,
      files: (actual?.fileList ?? oracle.files()).map(summarize),
      changes: (actual?.changes ?? oracle.changes).map((change) => ({
        file: summarize(change.file),
        fileList: change.fileList.map(summarize),
      })),
      trace,
    };
  }
  for (const decision of ["upload", "keep", "ignore", "reject"]) {
    const actual = await run(true, decision),
      expected = await run(false, decision);
    assert.deepEqual(actual, expected, decision);
    assert.equal(actual.parsed, decision === "upload");
    assert.equal(actual.files.length, decision === "ignore" ? 0 : 1);
    assert.deepEqual(actual.trace, decision === "upload" ? ["action", "data"] : []);
    if (actual.files.length)
      assert.equal(actual.files[0].status, decision === "upload" ? "uploading" : undefined);
  }
});

test("before false, LIST_IGNORE, native process and accept/select/drop keep pinned transport behavior", async () => {
  for (const decision of [false, undefined, "ignored-transform"]) {
    const source = Object.assign(
        new File(["data"], "a.txt", { type: "text/plain", lastModified: 123 }),
        { uid: "a" },
      ),
      oracle = original({ beforeUpload: () => decision }),
      actual = await native.nativeBeforeUpload(source, [source], () => decision),
      expected = await oracle.rcNode.props.beforeUpload(source, [source]);
    assert.strictEqual(actual, expected);
  }
  const a = Object.assign(new File(["a"], "a.txt"), { uid: "a" }),
    b = Object.assign(new File(["a"], "a.txt"), { uid: "a" }),
    oracle = original({ beforeUpload: () => oracle.ignore });
  assert.equal(await native.nativeBeforeUpload(a, [a], () => native.LIST_IGNORE), false);
  assert.equal(await oracle.rcNode.props.beforeUpload(b, [b]), false);
  const batch = native.nativeBatch([], [{ file: a, parsedFile: null }]);
  oracle.ref.current.onBatchStart([{ file: b, parsedFile: null }]);
  assert.deepEqual(batch.fileList, oracle.files());
  assert.equal(batch.changes.length, 0);
  for (const beforeUpload of [
    () => false,
    () => Promise.reject(Error("veto")),
    () => "changed",
    undefined,
  ]) {
    const props = { ...RcUpload.defaultProps, beforeUpload, action: "/upload", data: { meta: 0 } },
      uploader = new AjaxUploader(props),
      file = Object.assign(new File(["a"], "a.txt", { type: "text/plain" }), { uid: "u" }),
      expected = await uploader.processFile(file, [file]),
      actual = await native.nativeProcessFile(props, file, [file]);
    assert.equal(actual.action, expected.action);
    assert.deepEqual(actual.data, expected.data);
    assert.strictEqual(actual.origin, file);
    assert.equal(actual.parsedFile === null, expected.parsedFile === null);
    if (actual.parsedFile) {
      assert.equal(actual.parsedFile.uid, expected.parsedFile.uid);
      assert.equal(await actual.parsedFile.text(), await expected.parsedFile.text());
    }
  }
  const originalAccept = require("@rc-component/upload/lib/attr-accept").default;
  for (const accept of [undefined, "image/*", ".jpg,.png", "*/*", "text/plain"])
    for (const file of [
      { name: "A.JPEG", type: "image/jpeg" },
      { name: "a.txt", type: "text/plain" },
      { name: "x", type: "" },
    ])
      assert.equal(native.nativeAccept(file, accept), originalAccept(file, accept));
  const props = { ...RcUpload.defaultProps, accept: "image/*", multiple: false },
    files = [file("one"), { ...file("two"), type: "image/png" }],
    uploader = new AjaxUploader(props);
  let selected;
  uploader.uploadFiles = (files) => {
    selected = files;
  };
  uploader.reset = () => {};
  uploader.onChange({ target: { files } });
  assert.deepEqual(native.nativeSelectFiles(props, files), { files: selected, reset: true });
  await uploader.onDataTransferFiles({ files, items: [] });
  assert.deepEqual(await native.nativeTransferFiles(props, { files, items: [] }), selected);
  assert.strictEqual(
    selected[0],
    files[0],
    "native multiple=false drop uses the first unfiltered file",
  );
});

test("paste uses the document listener lifecycle and synchronously prevents file defaults even when disabled", async () => {
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document"),
    listeners = new Set(),
    calls = [],
    document = {
      addEventListener(type, listener) {
        calls.push(["add", type]);
        listeners.add(listener);
      },
      removeEventListener(type, listener) {
        calls.push(["remove", type]);
        listeners.delete(listener);
      },
    },
    lifecycle = new AjaxUploader({ ...RcUpload.defaultProps, pastable: true, disabled: true });
  let aborted = 0;
  lifecycle.abort = () => aborted++;
  Object.defineProperty(globalThis, "document", { configurable: true, value: document });
  try {
    lifecycle.componentDidMount();
    assert.equal(listeners.has(lifecycle.onFilePaste), true);
    lifecycle.props = { ...lifecycle.props, disabled: false };
    lifecycle.componentDidUpdate({ pastable: true, disabled: true });
    assert.equal(calls.length, 1);
    lifecycle.props = { ...lifecycle.props, pastable: false };
    lifecycle.componentDidUpdate({ pastable: true });
    assert.equal(listeners.size, 0);
    lifecycle.props = { ...lifecycle.props, pastable: true };
    lifecycle.componentDidUpdate({ pastable: false });
    assert.equal(listeners.has(lifecycle.onFilePaste), true);
    lifecycle.componentWillUnmount();
    assert.equal(listeners.size, 0);
    assert.equal(aborted, 1);
    assert.equal(lifecycle._isMounted, false);
    assert.deepEqual(calls, [
      ["add", "paste"],
      ["remove", "paste"],
      ["add", "paste"],
      ["remove", "paste"],
    ]);
  } finally {
    if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
    else delete globalThis.document;
  }
  const image = new File(["png"], "paste.png", { type: "image/png" });
  for (const entry of [
    { pastable: true, disabled: true, files: [image], items: [], prevented: true },
    { pastable: true, disabled: false, files: [image], items: [], prevented: true },
    { pastable: false, files: [image], items: [], prevented: false },
    { pastable: true, type: "drop", files: [image], items: [], prevented: false },
    { pastable: true, files: [], items: [{ kind: "string" }], prevented: false },
    { pastable: true, files: [], items: [{ kind: "file" }], prevented: true },
    { pastable: true, files: [image], items: [], filter: () => false, prevented: true },
  ]) {
    const props = {
        ...RcUpload.defaultProps,
        pastable: entry.pastable,
        disabled: entry.disabled,
        multiple: true,
        accept: { format: "image/*", filter: entry.filter },
      },
      clipboardData = { files: entry.files, items: entry.items },
      uploader = new AjaxUploader(props);
    let expected = [],
      originalPrevented = false,
      nativePrevented = false;
    uploader.uploadFiles = (files) => {
      expected = files;
    };
    const actualPromise = native.nativePaste(props, {
        type: entry.type ?? "paste",
        clipboardData,
        preventDefault() {
          nativePrevented = true;
        },
      }),
      expectedPromise = uploader.onFilePaste({
        type: entry.type ?? "paste",
        clipboardData,
        preventDefault() {
          originalPrevented = true;
        },
      });
    assert.equal(nativePrevented, entry.prevented, "preventDefault must run before awaiting paste");
    assert.equal(nativePrevented, originalPrevented);
    const actual = await actualPromise;
    await expectedPromise;
    assert.deepEqual(actual, expected);
    if (entry.disabled) assert.strictEqual(actual[0], image);
    assert.equal(Object.hasOwn(image, "uid"), false);
  }
});

test("directory transfer retains original traversal, filter timing and relative paths", async () => {
  function fixture() {
    const observations = [],
      a = new File(["a"], "a.txt", { type: "text/plain" }),
      b = new File(["b"], "b.txt", { type: "text/plain" }),
      image = new File(["png"], "bad.png", { type: "image/png" });
    Object.defineProperty(b, "webkitRelativePath", { value: "keep/b.txt" });
    const fileEntry = (file, fullPath) => ({
        isFile: true,
        fullPath,
        file: (callback) => callback(file),
      }),
      directory = (batches) => ({
        isDirectory: true,
        createReader() {
          let index = 0;
          return { readEntries: (callback) => callback(batches[index++] ?? []) };
        },
      }),
      nested = directory([[fileEntry(b, "/root/nested/b.txt")]]),
      top = directory([[fileEntry(a, "/root/a.txt"), nested], [fileEntry(image, "/root/bad.png")]]),
      props = {
        ...RcUpload.defaultProps,
        directory: true,
        multiple: false,
        accept: {
          format: ".txt",
          filter(file) {
            observations.push({
              name: file.name,
              hasUID: Object.hasOwn(file, "uid"),
              relativePath: file.webkitRelativePath ?? "",
            });
            return file.type === "text/plain";
          },
        },
      };
    return {
      props,
      observations,
      transfer: { items: [{ kind: "file", webkitGetAsEntry: () => top }] },
    };
  }
  const actualFixture = fixture(),
    expectedFixture = fixture(),
    uploader = new AjaxUploader(expectedFixture.props);
  let expected = [],
    actualExists = false,
    originalExists = false;
  uploader.uploadFiles = (files) => {
    expected = files;
  };
  const pending = native.nativeTransferFiles(actualFixture.props, actualFixture.transfer, () => {
      actualExists = true;
    }),
    expectedPending = uploader.onDataTransferFiles(expectedFixture.transfer, () => {
      originalExists = true;
    });
  assert.equal(actualExists, true);
  assert.equal(originalExists, true);
  const actual = await pending;
  await expectedPending;
  assert.deepEqual(actualFixture.observations, expectedFixture.observations);
  assert.deepEqual(actualFixture.observations, [
    { name: "a.txt", hasUID: false, relativePath: "" },
    { name: "bad.png", hasUID: false, relativePath: "" },
    { name: "b.txt", hasUID: false, relativePath: "keep/b.txt" },
  ]);
  const project = (files) => files.map((file) => [file.name, file.webkitRelativePath]);
  assert.deepEqual(project(actual), project(expected));
  assert.deepEqual(project(actual), [
    ["a.txt", "root/a.txt"],
    ["b.txt", "keep/b.txt"],
  ]);
  assert.equal(actual.length, 2, "directory transfer does not apply the single-file truncation");
  assert.equal(Object.getOwnPropertyDescriptor(actual[0], "webkitRelativePath").writable, false);
});

test("processFile reads per-file action and data after their preceding async stage", async () => {
  const deferred = () => {
    let resolve;
    const promise = new Promise((done) => {
      resolve = done;
    });
    return { promise, resolve };
  };
  async function run(useNative) {
    const source = Object.assign(new File(["original"], "source.txt"), { uid: "original" }),
      transformed = new File(["changed"], "transformed.txt"),
      files = [source],
      before = deferred(),
      action = deferred(),
      data = deferred(),
      trace = [],
      props = {
        ...RcUpload.defaultProps,
        beforeUpload(file, list) {
          assert.strictEqual(file, source);
          assert.strictEqual(list, files);
          trace.push("before");
          return before.promise;
        },
        action() {
          throw Error("stale action");
        },
        data() {
          throw Error("stale data");
        },
      },
      uploader = new AjaxUploader(props),
      pending = useNative
        ? native.nativeProcessFile(props, source, files)
        : uploader.processFile(source, files);
    assert.deepEqual(trace, ["before"]);
    props.action = (file) => {
      assert.strictEqual(file, source);
      trace.push("action");
      return action.promise;
    };
    before.resolve(transformed);
    await Promise.resolve();
    assert.deepEqual(trace, ["before", "action"]);
    props.data = (file) => {
      assert.strictEqual(file, source);
      trace.push("data");
      return data.promise;
    };
    action.resolve(`/upload/${source.name}`);
    await Promise.resolve();
    assert.deepEqual(trace, ["before", "action", "data"]);
    data.resolve({ originalName: source.name });
    const result = await pending;
    assert.strictEqual(result.origin, source);
    assert.strictEqual(result.parsedFile, transformed);
    assert.equal(transformed.uid, source.uid);
    return {
      trace,
      action: result.action,
      data: result.data,
      text: await result.parsedFile.text(),
    };
  }
  assert.deepEqual(await run(true), await run(false));
  for (const rejected of ["before", "action", "data"]) {
    const traces = [];
    for (const useNative of [false, true]) {
      const trace = [],
        source = Object.assign(new File(["a"], "a.txt"), { uid: "a" }),
        props = { ...RcUpload.defaultProps };
      for (const stage of ["before", "action", "data"])
        props[stage === "before" ? "beforeUpload" : stage] = (file) => {
          trace.push(stage);
          if (stage === rejected) return Promise.reject(Error(stage));
          return stage === "before" ? file : stage === "action" ? "/upload" : {};
        };
      const pending = useNative
        ? native.nativeProcessFile(props, source, [source])
        : new AjaxUploader(props).processFile(source, [source]);
      if (rejected === "before") assert.equal((await pending).parsedFile, null);
      else await assert.rejects(pending, { message: rejected });
      traces.push(trace);
    }
    assert.deepEqual(traces[1], traces[0]);
    assert.deepEqual(
      traces[0],
      ["before", "action", "data"].slice(0, ["before", "action", "data"].indexOf(rejected) + 1),
    );
  }
});

test("Capture preserves the rc input prop while React DOM omits false and renders true as empty", () => {
  const server = require("react-dom/server");
  for (const capture of [undefined, null, false, true, "user", "environment", "false"]) {
    const props = { capture, pastable: true },
      oracle = original(props),
      originalInput = oracle.rc().props.children[0],
      plan = native.nativePrepare(props),
      actualMarkup = server.renderToStaticMarkup(react.createElement("input", plan.inputProps)),
      expectedMarkup = server.renderToStaticMarkup(originalInput);
    assert.equal(originalInput.type, "input");
    assert.equal(plan.inputProps.capture, originalInput.props.capture);
    assert.equal(Object.hasOwn(plan.inputProps, "capture"), capture != null);
    assert.equal(plan.rc.pastable, oracle.rcNode.props.pastable);
    assert.equal(plan.rc.pastable, true);
    assert.equal(actualMarkup, expectedMarkup);
    if (capture === false || capture == null) assert.doesNotMatch(actualMarkup, /\scapture=/);
    else assert.match(actualMarkup, new RegExp(` capture="${capture === true ? "" : capture}"`));
  }
});

test("prepared scalar results preserve original function/static icon fallback and Extra presence", () => {
  const source = { ...file("content"), status: "done", url: "/content.png" };
  for (const value of [undefined, null, false, true, "", 0, -0, "custom"])
    for (const functionalPreview of [false, true]) {
      const roles = ["icon", "removeIcon", "downloadIcon", "extra"],
        observed = [],
        callback = (role) => () => {
          observed.push({ uid: source.uid, role });
          return value;
        };
      if (functionalPreview) roles.push("previewIcon");
      const oracle = original({
          listType: "picture-card",
          defaultFileList: [source],
          iconRender: callback("icon"),
          showUploadList: {
            showDownloadIcon: true,
            removeIcon: callback("removeIcon"),
            downloadIcon: callback("downloadIcon"),
            extra: callback("extra"),
            previewIcon: functionalPreview ? callback("previewIcon") : value,
          },
        }),
        row = oracle.rows()[0].node.props.children,
        plan = native.nativePrepare(
          {
            listType: "picture-card",
            defaultFileList: [source],
            contentRoles: roles,
            showUploadList: { showDownloadIcon: true, previewIcon: value },
          },
          { contents: { content: Object.fromEntries(roles.map((role) => [role, value])) } },
        ),
        actual = plan.items[0],
        [icon, filename, , actions] = row.props.children,
        [preview, download, remove] = actions.props.children;
      assert.deepEqual(plan.renderCalls, observed);
      assert.deepEqual(plan.pendingContents, []);
      assert.deepEqual(actual.icon, oracle.normalize(icon));
      assert.deepEqual(actual.extra, oracle.normalize(filename.props.children[1]));
      assert.deepEqual(actual.previewLink.children, oracle.normalize(preview.props.children));
      for (const [role, button] of [
        ["remove", remove],
        ["download", download],
      ]) {
        const buttonProps = cleanProps(button.props);
        if (Object.hasOwn(button.props, "children")) buttonProps.children = button.props.children;
        assert.deepEqual(actual[`${role}ButtonProps`], oracle.normalize(buttonProps));
      }
      if (!value) {
        assert.equal(actual.removeButtonProps.icon.type, "DeleteOutlined");
        assert.equal(actual.downloadButtonProps.icon.type, "DownloadOutlined");
        if (functionalPreview) assert.strictEqual(actual.previewLink.children, value);
        else assert.equal(actual.previewLink.children.type, "EyeOutlined");
      }
    }
});

test("renderCalls use real row gates and order, pending slots never become default content", () => {
  const roles = ["icon", "removeIcon", "downloadIcon", "extra", "previewIcon", "item"],
    files = [
      {
        ...file("done"),
        status: "done",
        url: "/done.png",
        remove: true,
        download: true,
        preview: true,
      },
      {
        ...file("uploading"),
        status: "uploading",
        url: "/uploading.png",
        remove: false,
        download: true,
        preview: true,
      },
      { ...file("error"), status: "error", remove: true, download: true, preview: true },
    ],
    get = (key) => ({ op: "get", args: [{ op: "value" }, { op: "literal", value: key }] }),
    props = {
      listType: "picture-card",
      defaultFileList: files,
      contentRoles: roles,
      showRemoveIconResolve: get("remove"),
      showDownloadIconResolve: get("download"),
      showPreviewIconResolve: get("preview"),
    },
    observed = [],
    invoke = (role) => (file) => {
      observed.push({ uid: file.uid, role });
      return react.createElement("AntgoUploadContent", { source: `${file.uid}-${role}`, role });
    },
    oracle = original({
      listType: "picture-card",
      defaultFileList: files,
      iconRender: invoke("icon"),
      itemRender: (origin, file) => {
        invoke("item")(file);
        return origin;
      },
      showUploadList: {
        showRemoveIcon: (file) => file.remove,
        showDownloadIcon: (file) => file.download,
        showPreviewIcon: (file) => file.preview,
        removeIcon: invoke("removeIcon"),
        downloadIcon: invoke("downloadIcon"),
        previewIcon: invoke("previewIcon"),
        extra: invoke("extra"),
      },
    });
  oracle.rows();
  const pending = native.nativePrepare(props);
  assert.deepEqual(pending.renderCalls, observed);
  assert.deepEqual(pending.pendingContents, observed);
  assert.equal(pending.items[0].icon.props.children.type, "AntgoUploadPending");
  assert.equal(pending.items[0].removeButtonProps.icon.type, "AntgoUploadPending");
  assert.equal(pending.items[0].itemContent.type, "AntgoUploadPending");
  assert.equal(pending.prototypeRemoveButtonProps.icon.type, "DeleteOutlined");
  assert.equal(pending.prototypeDownloadButtonProps.icon.type, "DownloadOutlined");
  const contents = Object.fromEntries(
      files.map((file) => [
        file.uid,
        Object.fromEntries(
          roles.map((role) => [
            role,
            native.node("AntgoUploadContent", { source: `${file.uid}-${role}`, role }),
          ]),
        ),
      ]),
    ),
    actual = native.nativePrepare(props, { contents });
  assert.deepEqual(actual.renderCalls, observed);
  assert.deepEqual(actual.pendingContents, []);
  assert.equal(actual.items[0].extra.type, "span");
  assert.equal(actual.items[0].extra.props.children.type, "AntgoUploadContent");
  assert.equal(actual.items[0].previewLink.children.type, "AntgoUploadContent");
  assert.equal(actual.items[0].removeButtonProps.icon.type, "AntgoUploadContent");
  assert.equal(actual.items[0].itemContent.type, "AntgoUploadContent");
  assert.equal(actual.items[1].actions, null);
  assert.equal(actual.items[2].tooltipTitle, locale.uploadError);
  assert.equal(actual.items[0].structure.props.children.type, "div");
  assert.deepEqual(native.nativePrepare({ ...props, showUploadList: false }).renderCalls, []);
  assert.throws(
    () => native.nativePrepare(props, { contents: { done: { icon: { kind: "view" } } } }),
    /prepared content/,
  );
});

test("action icon click executes original default action before the custom element callback", () => {
  for (const throws of [false, true]) {
    const observed = [],
      actual = [],
      event = { type: "click" },
      source = { ...file("action"), status: "done" },
      oracle = original({
        defaultFileList: [source],
        onDownload: () => {
          observed.push("download");
          if (throws) throw Error("action failed");
        },
        showUploadList: {
          showDownloadIcon: true,
          downloadIcon: react.createElement("span", {
            onClick: (received) => observed.push(received),
          }),
        },
      }),
      download = oracle.rows()[0].node.props.children.props.children[2].props.children[0],
      icon = native.node("AntgoUploadContent", {
        source: "action-download",
        role: "downloadIcon",
        onClick: (received) => actual.push(received),
      }),
      click = () =>
        native.nativeActionClick(icon, event, () => {
          actual.push("download");
          if (throws) throw Error("action failed");
        });
    if (throws) {
      assert.throws(() => download.props.onClick(event), /action failed/);
      assert.throws(click, /action failed/);
    } else {
      download.props.onClick(event);
      click();
      assert.strictEqual(actual[1], event);
    }
    assert.deepEqual(actual, observed);
  }
});

test("picture plans keep actual append motion, thumbnail nodes and action order", () => {
  const server = require("react-dom/server"),
    CSSMotion = require("@rc-component/motion").default,
    files = [
      { ...file("uploading"), status: "uploading" },
      { ...file("image"), status: "done", thumbUrl: "data:image/png;base64,AA", url: "/image.png" },
      { ...file("document"), status: "error", url: "/document.pdf" },
    ];
  for (const listType of ["text", "picture", "picture-card", "picture-circle"])
    for (const showUploadList of [
      true,
      { showPreviewIcon: true, showDownloadIcon: true, showRemoveIcon: true },
    ]) {
      const props = { listType, showUploadList, children: "pick", defaultFileList: files },
        oracle = original(props),
        plan = native.nativePrepare(props),
        list = oracle.list(),
        card = listType === "picture-card" || listType === "picture-circle";
      assert.equal(plan.listType, listType);
      assert.equal(oracle.root.type, "span");
      if (card) {
        assert.strictEqual(oracle.root.props.children, oracle.listNode);
        assert.equal(oracle.listNode.props.appendAction.type, "div");
        assert.equal(plan.triggerPlacement, "list");
        const append = list.props.children[1];
        assert.equal(append.type, "CSSMotion");
        assert.equal(append.props.forceRender, true);
        assert.equal(plan.list.appendAction.type, "CSSMotion");
        for (const key of ["forceRender", "visible", "motionName", "motionDeadline"])
          assert.equal(plan.list.appendAction.props[key], append.props[key]);
        let rendered;
        server.renderToStaticMarkup(
          react.createElement(CSSMotion, append.props, (motion) => {
            rendered = append.props.children(motion);
            return null;
          }),
        );
        assert.equal(plan.trigger.className, rendered.props.className);
        assert.deepEqual(plan.trigger.style, rendered.props.style);
        assert.deepEqual(plan.list.appendAction.props.children.props.style, rendered.props.style);
        assert.match(plan.list.motionName, /-animate-inline$/);
      } else {
        assert.equal(plan.triggerPlacement, "root");
        assert.equal(plan.list.appendAction, null);
        assert.equal(plan.trigger.className, oracle.root.props.children[0].props.className);
        assert.match(plan.list.motionName, /-animate$/);
      }
      oracle.rows().forEach((row, index) => {
        const wrapped = row.node.props.children,
          dom = wrapped.type === "Tooltip" ? wrapped.props.children : wrapped,
          [icon, , regularActions, cardActions] = dom.props.children,
          actions = cardActions || regularActions || null,
          actual = plan.items[index],
          actionNodes = actions ? react.Children.toArray(actions.props.children) : [];
        assert.equal(dom.type, "div");
        assert.deepEqual(actual.icon, oracle.normalize(icon));
        assert.equal(actual.actions?.tag ?? null, actions?.type ?? null);
        const order = actionNodes.map((node) => {
          if (node.type === "a") return "preview";
          assert.equal(node.type, "Button");
          return node.props.title === locale.downloadFile ? "download" : "remove";
        });
        assert.deepEqual(actual.actionOrder, order);
        const preview = actionNodes.find((node) => node.type === "a");
        assert.equal(actual.previewLink?.tag ?? null, preview?.type ?? null);
        if (preview) {
          assert.equal(actual.previewLink.href, preview.props.href);
          assert.equal(actual.previewLink["aria-label"], locale.previewFile);
        }
        for (const [role, title] of [
          ["download", locale.downloadFile],
          ["remove", locale.removeFile],
        ]) {
          const button = actionNodes.find((node) => node.props.title === title);
          if (!button) continue;
          assert.equal(button.type, "Button");
          assert.deepEqual(
            actual[`${role}ButtonProps`],
            oracle.normalize(cleanProps(button.props)),
          );
        }
        if (card && index === 0) {
          assert.equal(actual.actions, null);
          assert.deepEqual(actual.actionOrder, []);
          assert.equal(actual.icon.props.children, locale.uploading);
        }
        if (listType !== "text" && index === 1) {
          assert.equal(actual.icon.type, "a");
          assert.equal(actual.icon.props.children.type, "img");
          assert.equal(actual.icon.props.children.props.src, files[1].thumbUrl);
          assert.equal(actual.icon.props.href, files[1].url);
        }
      });
      assert.equal(plan.prototypeDownloadButtonProps.disabled, false);
      assert.equal(plan.prototypeDownloadButtonProps.icon.type, "DownloadOutlined");
    }
  for (const listType of ["picture-card", "picture-circle"]) {
    const props = { listType },
      oracle = original(props),
      append = oracle.list().props.children[1],
      plan = native.nativePrepare(props);
    assert.equal(plan.triggerPlacement, "list");
    assert.equal(plan.list.appendAction.props.visible, false);
    assert.equal(plan.list.appendAction.props.forceRender, true);
    let hidden;
    server.renderToStaticMarkup(
      react.createElement(CSSMotion, append.props, (motion) => {
        hidden = append.props.children(motion);
        return null;
      }),
    );
    assert.deepEqual(plan.trigger.style, hidden.props.style);
    assert.equal(plan.trigger.style.display, "none");
    const noList = native.nativePrepare({ ...props, showUploadList: false });
    assert.equal(noList.triggerPlacement, "root");
    assert.equal(noList.list.enabled, false);
    assert.equal(noList.list.appendAction, null);
    const dragger = native.nativePrepare({ ...props, children: "pick" }, { dragger: true });
    assert.equal(dragger.triggerPlacement, "root");
    assert.equal(dragger.list.appendAction, null);
  }
  const downloadOracle = original({ disabled: true, showUploadList: { showDownloadIcon: true } }),
    prototype = downloadOracle.prototype({ ...file("prototype"), status: "done" }),
    originalDownload = prototype.node.props.children.props.children[2].props.children[0],
    empty = native.nativePrepare({ disabled: true, showUploadList: false });
  assert.equal(originalDownload.type, "Button");
  assert.deepEqual(
    empty.prototypeDownloadButtonProps,
    downloadOracle.normalize(cleanProps(originalDownload.props)),
  );
});

test("thumbnail effect preserves original host gating, empty values and async update timing", async () => {
  for (const listType of ["text", "picture", "picture-card", "picture-circle"]) {
    const origin = new File(["image"], "image.png", { type: "image/png" }),
      blob = new Blob(["image"], { type: "image/png" }),
      initial = [
        { ...file("file"), originFileObj: origin },
        { ...file("blob"), originFileObj: blob },
        { ...file("empty"), originFileObj: origin, thumbUrl: "" },
        { ...file("null"), originFileObj: origin, thumbUrl: null },
        { ...file("ready"), originFileObj: origin, thumbUrl: "/ready.png" },
        { ...file("metadata"), originFileObj: { kind: "file", uid: "metadata" } },
      ],
      actual = initial.map((file) => ({ ...file })),
      expected = initial.map((file) => ({ ...file })),
      effects = [],
      calls = { native: [], original: [] },
      updates = { native: 0, original: 0 },
      preview = (which) => (file) => {
        calls[which].push(file);
        return Promise.resolve(file === blob ? "" : "data:image/png;base64,AA");
      },
      oracle = original(
        { listType, defaultFileList: expected, previewFile: preview("original") },
        { effects, onUpdate: () => updates.original++ },
      );
    effects.length = 0;
    oracle.list();
    assert.equal(effects.length, 2);
    effects[0]();
    native.nativePreviewThumbnails(listType, actual, preview("native"), () => updates.native++);
    assert.deepEqual(actual, expected);
    assert.deepEqual(calls.native, calls.original);
    assert.equal(updates.native, 0);
    await Promise.resolve();
    assert.deepEqual(actual, expected);
    assert.deepEqual(updates.native, updates.original);
    if (listType !== "text") {
      assert.deepEqual(calls.native, [origin, blob]);
      assert.equal(actual[0].thumbUrl, "data:image/png;base64,AA");
      assert.equal(actual[1].thumbUrl, "");
      assert.equal(updates.native, 2);
    }
  }
});

test("previewImage preserves original reader/canvas/URL work with injected platform capabilities", async () => {
  function platform(nativeStyle, width, height) {
    const trace = [],
      canvas = {
        style: {
          set cssText(value) {
            assert.equal(nativeStyle, false, "native preview must not write an inline style");
            trace.push(["style", value]);
          },
        },
        getContext(type) {
          trace.push(["context", type]);
          return { drawImage: (image, ...args) => trace.push(["draw", image.src, ...args]) };
        },
        toDataURL() {
          trace.push(["dataURL", this.width, this.height]);
          return "data:image/png;base64,canvas";
        },
      },
      document = {
        createElement(tag) {
          trace.push(["create", tag]);
          return canvas;
        },
        body: {
          appendChild(node) {
            assert.strictEqual(node, canvas);
            trace.push(["append"]);
          },
          removeChild(node) {
            assert.strictEqual(node, canvas);
            trace.push(["remove"]);
          },
        },
      },
      URL = {
        createObjectURL(file) {
          trace.push(["objectURL", file.type]);
          return "blob:preview";
        },
        revokeObjectURL(url) {
          trace.push(["revoke", url]);
        },
      },
      Image = class {
        width = width;
        height = height;
        set src(value) {
          this.value = value;
          trace.push(["image", value, this.crossOrigin]);
          queueMicrotask(() => this.onload());
        }
        get src() {
          return this.value;
        }
      },
      FileReader = class {
        readAsDataURL(file) {
          trace.push(["read", file.type]);
          this.result = `data:${file.type};base64,reader`;
          queueMicrotask(() => this.onload());
        }
      },
      host = {
        createCanvas: () => document.createElement("canvas"),
        createImage: () => new Image(),
        createReader: () => new FileReader(),
        createObjectURL: (file) => URL.createObjectURL(file),
        revokeObjectURL: (url) => URL.revokeObjectURL(url),
      },
      style = (node, cssText) => {
        assert.strictEqual(node, canvas);
        trace.push(["style", cssText]);
      },
      module = { exports: {} };
    new Function(
      "module",
      "exports",
      "require",
      "document",
      "Image",
      "FileReader",
      "window",
      readFileSync(path.join(antd, "lib/upload/utils.js"), "utf8"),
    )(module, module.exports, require, document, Image, FileReader, { URL });
    return { trace, document, host, style, preview: module.exports.previewImage };
  }
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  try {
    for (const [type, width, height] of [
      ["text/plain", 1, 1],
      ["", 1, 1],
      ["image/gif", 100, 50],
      ["image/svg+xml", 50, 100],
      ["image/png", 100, 50],
      ["image/png", 50, 100],
      ["image/png", 100, 100],
    ]) {
      const actual = platform(true, width, height),
        expected = platform(false, width, height),
        file = new File(["image"], "image", { type });
      globalThis.document = actual.document;
      assert.equal(
        await native.nativePreviewImage(file, actual.style, actual.host),
        await expected.preview(file),
      );
      assert.deepEqual(actual.trace, expected.trace);
    }
    assert.throws(
      () => native.nativePreviewImage(new Blob(), undefined, {}),
      /capabilities required/,
    );
  } finally {
    if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
    else delete globalThis.document;
  }
  for (const file of [
    { type: "image/png", url: "/file.txt" },
    { type: "text/plain", thumbUrl: "data:image/png;base64,AA" },
    { url: "/FILE.AVIF?download=1" },
    { name: "file.pdf" },
    { url: "data:text/plain;base64,AA" },
    { url: "/no-extension" },
  ])
    assert.equal(native.isImageUrl(file), originalUtils.isImageUrl(file));
});

test("SSR plan uses actual select/Dragger, rc input, list and text row prop layers", () => {
  for (const dragger of [false, true])
    for (const disabled of [false, true]) {
      const files = [
          { ...file("done"), status: "done", url: "/file?a&b", linkProps: { download: "x" } },
          { ...file("busy"), status: "uploading", percent: 25 },
          { ...file("error"), status: "error", response: "server message" },
        ],
        props = {
          children: "Upload",
          fileList: files,
          style: { margin: 2 },
          height: 0,
          classNames: { root: "root", trigger: "trigger", item: "item", list: "list" },
          styles: { root: { color: "red" }, trigger: { padding: 0 }, item: { marginTop: 1 } },
          showUploadList: { showDownloadIcon: true },
        },
        context = {
          dragger,
          disabled,
          direction: "rtl",
          prefixCls: "sample-upload",
          rootPrefixCls: "root",
          hashClass: "hash",
          cssVarClass: "vars",
          component: { className: "provider", style: { margin: 1, color: "blue" } },
        },
        oracle = original(props, context),
        actual = native.nativePrepare(props, context),
        rc = oracle.rc(),
        rows = oracle.rows(),
        list = oracle.list();
      assert.equal(oracle.root.type, "span");
      assert.equal(rc.type, "span");
      assert.equal(rc.props.children[0].type, "input");
      assert.equal(rc.props.children[0].props.type, "file");
      assert.equal(list.type, "div");
      assert.deepEqual(cleanProps(actual.root), {
        tag: "span",
        ...cleanProps(oracle.root.props),
        styleOrder: Object.keys(oracle.root.props.style ?? {}),
      });
      assert.deepEqual(actual.inputProps, cleanProps(rc.props.children[0].props));
      assert.equal(actual.list.className, list.props.className);
      assert.equal(actual.trigger.className, oracle.root.props.children[0].props.className);
      assert.deepEqual(actual.trigger.style, oracle.root.props.children[0].props.style);
      assert.deepEqual(
        actual.trigger.styleOrder,
        Object.keys(oracle.root.props.children[0].props.style ?? {}),
      );
      assert.equal(actual.rc.role, rc.props.role);
      assert.equal(actual.rc.tabIndex, rc.props.tabIndex);
      assert.equal(actual.rc.accept, oracle.rcNode.props.accept);
      assert.equal(actual.rc.multiple, oracle.rcNode.props.multiple);
      if (dragger) {
        assert.equal(actual.dragContainer.type, "div");
        assert.equal(actual.dragContainer.props.className, `${context.prefixCls}-drag-container`);
        assert.deepEqual(actual.dragContainer, oracle.normalize(rc.props.children[1]));
      }
      rows.forEach((row, index) => {
        const plan = actual.items[index],
          wrapped = row.node.props.children,
          error = wrapped.type === "Tooltip",
          dom = error ? wrapped.props.children : wrapped;
        assert.equal(row.node.type, "div");
        assert.equal(dom.type, "div");
        assert.equal(plan.rootClass, row.node.props.className);
        assert.equal(plan.className, dom.props.className);
        assert.deepEqual(plan.style, dom.props.style);
        assert.equal(plan.iconName, index === 1 ? "LoadingOutlined" : "PaperClipOutlined");
        assert.equal(plan.nameProps.tag, dom.props.children[1].type);
        assert.equal(plan.displayName, files[index].name);
        assert.equal(plan.tooltipTitle, error ? wrapped.props.title : undefined);
        const actionSpan = dom.props.children[2],
          remove = actionSpan.props.children[1];
        if (remove) {
          assert.equal(remove.type, "Button");
          assert.deepEqual(plan.removeButtonProps, oracle.normalize(cleanProps(remove.props)));
        } else assert.equal(plan.removeButtonProps, null);
        assert.equal(plan.showProgress, false);
        if (index === 1) {
          assert.equal(plan.progressProps.type, "line");
          assert.equal(plan.progressProps.percent, 25);
          assert.deepEqual(plan.progressProps.size, [-1, 2]);
          assert.equal(plan.progressProps.showInfo, false);
        }
      });
    }
  const props = { children: 0, fileList: [], disabled: false },
    plan = native.nativePrepare(props);
  assert.ok(plan.trigger.className.includes("-hidden"));
  assert.equal(plan.inputProps.id, undefined);
  const explicit = native.nativePrepare(
    { children: true, fileList: [{ ...file("u"), status: "uploading", percent: 0 }], progress: {} },
    { showProgress: true },
  );
  assert.equal(explicit.items[0].showProgress, true);
  assert.equal(Object.hasOwn(explicit.items[0].progressProps, "size"), false);
});

function transportHarness() {
  let live;
  const calls = [],
    xhr = {
      status: 200,
      responseText: '{"ok":true}',
      upload: {},
      withCredentials: false,
      open: (...args) => calls.push(["open", ...args]),
      setRequestHeader: (...args) => calls.push(["header", ...args]),
      send: (body) => calls.push(["send", body]),
      abort: () => calls.push(["abort"]),
    },
    FormData = class {
      constructor() {
        this.parts = [];
      }
      append(...args) {
        this.parts.push(args);
      }
    },
    Request = class {
      constructor() {
        Object.assign(this, xhr);
        live = this;
      }
    };
  return {
    calls,
    get xhr() {
      return live;
    },
    FormData,
    XMLHttpRequest: Request,
  };
}
test("nativeRequest is original XHR/FormData, including array parts, header suppression and error bodies", async () => {
  const bundle = await build({
    absWorkingDir: root,
    entryPoints: ["components/upload/native_gen.mjs"],
    bundle: true,
    format: "iife",
    globalName: "U",
    target: "es2020",
    write: false,
  });
  for (const status of [200, 204, 400]) {
    const expected = transportHarness(),
      actual = transportHarness(),
      eventsA = [],
      eventsB = [],
      file = new File(["bytes"], "name.txt"),
      options = (events) => ({
        file,
        filename: "file",
        action: "/upload",
        method: "POST",
        data: { list: [0, "x"], plain: "value" },
        headers: { "X-Requested-With": null, "X-Custom": "yes" },
        withCredentials: true,
        onProgress: (event) => events.push(["progress", event.percent]),
        onSuccess: (body, xhr) => events.push(["success", body, xhr.status]),
        onError: (error, body) => events.push(["error", error.status, body]),
      }),
      source = readFileSync(path.join(rc, "lib/request.js"), "utf8"),
      module = { exports: {} };
    new Function("module", "exports", "XMLHttpRequest", "FormData", "Blob", source)(
      module,
      module.exports,
      expected.XMLHttpRequest,
      expected.FormData,
      Blob,
    );
    const run = runInNewContext(`${bundle.outputFiles[0].text};U.nativeRequest`, {
        XMLHttpRequest: actual.XMLHttpRequest,
        FormData: actual.FormData,
        Blob,
        File,
      }),
      abortA = module.exports.default(options(eventsA)),
      abortB = run(options(eventsB));
    expected.xhr.status = actual.xhr.status = status;
    expected.xhr.upload.onprogress({ loaded: 1, total: 4 });
    actual.xhr.upload.onprogress({ loaded: 1, total: 4 });
    expected.xhr.onload();
    actual.xhr.onload();
    abortA.abort();
    abortB.abort();
    assert.deepEqual(JSON.parse(JSON.stringify(eventsB)), eventsA);
    assert.equal(actual.xhr.withCredentials, true);
    assert.deepEqual(
      actual.calls.map((call) => call[0]),
      expected.calls.map((call) => call[0]),
    );
    assert.deepEqual(
      actual.calls.find((call) => call[0] === "send")[1].parts,
      expected.calls.find((call) => call[0] === "send")[1].parts,
    );
    assert.deepEqual(
      actual.calls.filter((call) => call[0] === "header"),
      [["header", "X-Custom", "yes"]],
    );
  }
});

test("Go preview capability and custom icon references use original row roles and Button icon props", () => {
  const files = [{ ...file("a"), status: "done" }],
    iconProps = { className: "go-icon", source: "go-remove" },
    props = {
      children: true,
      fileList: files,
      hasPreview: true,
      showUploadList: { removeIcon: native.node("svg", iconProps) },
    },
    plan = native.nativePrepare(props),
    oracle = original({
      ...props,
      onPreview: () => {},
      showUploadList: { removeIcon: react.createElement("svg", iconProps) },
    }),
    row = oracle.rows()[0],
    dom = row.node.props.children,
    remove = dom.props.children[2].props.children[1];
  assert.equal(dom.props.children[1].type, "span");
  assert.equal(plan.items[0].nameProps.role, dom.props.children[1].props.role);
  assert.equal(plan.items[0].nameProps.role, "button");
  assert.equal(plan.items[0].nameProps.tabIndex, 0);
  assert.equal(remove.type, "Button");
  assert.deepEqual(plan.items[0].removeButtonProps, oracle.normalize(cleanProps(remove.props)));
  assert.equal(plan.items[0].removeButtonProps.icon.type, "svg");
  assert.equal(plan.items[0].removeButtonProps.icon.props.source, "go-remove");
  assert.equal(Object.hasOwn(plan.semanticProps, "onPreview"), false);
});

test("empty and hidden lists prepare original remove/progress prototypes without changing the fileList", () => {
  for (const showUploadList of [undefined, false])
    for (const progress of [undefined, {}, { size: [80, 5], showInfo: false }]) {
      const props = { children: true, fileList: [], showUploadList, progress },
        context = {
          component: {
            progress: progress === undefined ? undefined : { strokeColor: "red", showInfo: true },
          },
        },
        plan = native.nativePrepare(props, context),
        oracle = original({ ...props, showUploadList: true }, { ...context, showProgress: true }),
        row = oracle.prototype({ ...file("prototype"), name: "", status: "uploading", percent: 0 }),
        dom = row.node.props.children,
        remove = dom.props.children[2].props.children[1];
      assert.equal(remove.type, "Button");
      assert.deepEqual(plan.prototypeRemoveButtonProps, oracle.normalize(cleanProps(remove.props)));
      const motion = dom.props.children[4];
      assert.equal(motion.type, "CSSMotion");
      const progressContainer = motion.props.children({ className: "", style: undefined }),
        progressNode = progressContainer.props.children;
      assert.equal(progressContainer.type, "div");
      assert.equal(progressNode.type, "Progress");
      assert.deepEqual(plan.prototypeProgressProps, cleanProps(progressNode.props));
      assert.equal(plan.prototypeProgressProps.type, "line");
      assert.equal(plan.prototypeProgressProps.percent, 0);
      assert.deepEqual(plan.fileList, []);
      assert.deepEqual(plan.items, []);
      assert.equal(plan.list.enabled, showUploadList !== false);
      if (progress === undefined) assert.deepEqual(plan.prototypeProgressProps.size, [-1, 2]);
      else if (Object.keys(progress).length === 0)
        assert.equal(Object.hasOwn(plan.prototypeProgressProps, "size"), false);
    }
  const disabled = native.nativePrepare({ children: true, fileList: [] }, { disabled: true });
  assert.equal(disabled.prototypeRemoveButtonProps.disabled, true);
  assert.deepEqual(disabled.items, []);
});

test("UID and lossless SSR share native clock, preserve default-file presence and exclude runtime capabilities", async () => {
  const bundle = await build({
      absWorkingDir: root,
      stdin: {
        contents:
          'export {prepare} from "./components/upload/ssr.ts";export {computedValue,readComputed} from "./internal/browser/shared/computed.ts";',
        resolveDir: root,
      },
      bundle: true,
      format: "iife",
      globalName: "U",
      target: "es2020",
      write: false,
    }),
    prepare = runInNewContext(`${bundle.outputFiles[0].text};s=>U.prepare(JSON.parse(s))`),
    result = prepare(
      JSON.stringify({
        props: {
          kind: "object",
          object: {
            fields: {
              children: { kind: "boolean", scalar: true },
              defaultFileList: {
                kind: "array",
                array: {
                  length: 1,
                  items: {
                    0: {
                      kind: "object",
                      object: {
                        fields: {
                          uid: { kind: "string", scalar: "u" },
                          name: { kind: "string", scalar: "f" },
                          status: { kind: "string", scalar: "error" },
                          percent: { kind: "number", number: "-0" },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
    );
  assert.equal(result.object.fields.root.object.fields.tag.scalar, "span");
  assert.equal(result.object.fields.inputProps.object.fields.type.scalar, "file");
  const row = result.object.fields.items.array.items[0].object.fields;
  assert.equal(row.status.scalar, "error");
  assert.equal(row.progressProps.object.fields.percent.number, "-0");
  assert.equal(row.showProgress.scalar, false);
  const roles = ["icon", "extra", "previewIcon", "removeIcon", "downloadIcon", "item"],
    prepareContent = runInNewContext(
      `${bundle.outputFiles[0].text};s=>{const p=JSON.parse(s);return U.readComputed(U.prepare({props:U.computedValue(p.props),context:U.computedValue(p.context)}))}`,
    ),
    input = {
      props: {
        listType: "picture-card",
        children: true,
        contentRoles: roles,
        defaultFileList: [{ uid: "u", name: "f", status: "done", url: "/f.png" }],
        showUploadList: { showDownloadIcon: true },
        showRemoveIconResolve: { op: "literal", value: true },
      },
      context: {
        contents: {
          u: Object.fromEntries(
            roles.map((role) => [
              role,
              native.node("AntgoUploadContent", { source: `u-${role}`, role }),
            ]),
          ),
        },
      },
    },
    contentPlan = prepareContent(JSON.stringify(input));
  assert.equal(contentPlan.pendingContents.length, 0);
  assert.equal(contentPlan.renderCalls.length, 6);
  assert.equal(contentPlan.items[0].extra.props.children.props.source, "u-extra");
  assert.equal(contentPlan.items[0].previewLink.children.props.source, "u-previewIcon");
  assert.equal(contentPlan.items[0].itemContent.type, "AntgoUploadContent");
  const fullPlan = native.nativePrepare(input.props, input.context);
  assert.equal(fullPlan.items[0].structure.props.children.type, "div");
  assert.equal(Object.hasOwn(contentPlan.items[0], "structure"), false);
  const uidBundle = await build({
      absWorkingDir: root,
      entryPoints: ["components/upload/native_gen.mjs"],
      bundle: true,
      format: "iife",
      globalName: "U",
      target: "es2020",
      write: false,
    }),
    Clock = class extends Date {
      constructor(...args) {
        super(...(args.length ? args : [1700000000000]));
      }
      static now() {
        return 1700000000000;
      }
    },
    generate = runInNewContext(`${uidBundle.outputFiles[0].text};U.nativeUid`, { Date: Clock }),
    module = { exports: {} };
  new Function("module", "exports", "Date", readFileSync(path.join(rc, "lib/uid.js"), "utf8"))(
    module,
    module.exports,
    Clock,
  );
  assert.equal(generate(), module.exports.default());
  assert.equal(generate(), module.exports.default());
});

test("manual directory upload preserves path and timestamp on the actual change file", () => {
  const file = Object.assign(new File(["report"], "report.txt", { lastModified: 1234567890000 }), {
    uid: "dir-1",
  });
  Object.defineProperty(file, "webkitRelativePath", { value: "project/docs/report.txt" });
  const batch = [{ file, parsedFile: null }],
    originalUpload = original({});
  originalUpload.ref.current.onBatchStart(batch);
  const actual = native.nativeBatch([], batch).changes[0].file;
  for (const result of [actual, originalUpload.changes[0].file]) {
    assert.equal(result.webkitRelativePath, file.webkitRelativePath);
    assert.equal(result.lastModified, file.lastModified);
  }
  for (const [url, want] of [
    ["/a.png?redirect=/b.txt", true],
    ["/a.txt#/b.png", false],
  ]) {
    assert.equal(originalUtils.isImageUrl({ url }), want);
    assert.equal(native.isImageUrl({ url }), want);
  }
});

test("invalid linkProps JSON leaves the file link usable", () => {
  const input = {
    children: "Upload",
    fileList: [{ ...file("safe"), url: "/asset.txt", status: "done", linkProps: "{invalid" }],
  };
  const item = native.nativePrepare(input).items[0];
  assert.equal(item.nameProps.tag, "a");
  assert.equal(item.nameProps.href, "/asset.txt");
  assert.equal(item.displayName, input.fileList[0].name);
});
