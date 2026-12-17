import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "../.."),
  bundle = await build({
    absWorkingDir: root,
    nodePaths: [path.join(root, "tools/web/node_modules")],
    entryPoints: ["components/upload/thumbnails.ts"],
    bundle: true,
    format: "esm",
    platform: "node",
    write: false,
  }),
  { createThumbnails } = await import(
    `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`
  ),
  flush = () => new Promise((resolve) => setImmediate(resolve));

async function environment(run) {
  const names = ["document", "Image", "FileReader", "HTMLStyleElement", "URL"],
    saved = new Map(names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)])),
    sheets = new Map(),
    canvases = [],
    images = [],
    readers = [],
    created = [],
    revoked = [],
    liveURLs = new Set();
  class Style {
    dataset = {};
    sheet = {};
    remove() {
      if (sheets.get(this.id) === this) sheets.delete(this.id);
    }
  }
  class Canvas {
    constructor() {
      this.index = canvases.push(this);
      this.isConnected = false;
      this.style = new Proxy({}, { set: () => assert.fail("preview wrote an inline style") });
    }
    getContext() {
      return { drawImage() {} };
    }
    toDataURL() {
      return `data:image/png;base64,thumbnail-${this.index}`;
    }
    remove() {
      this.isConnected = false;
    }
  }
  class Image {
    width = 100;
    height = 50;
    constructor() {
      images.push(this);
    }
    removeAttribute(name) {
      assert.equal(name, "src");
      this.src = "";
    }
    complete() {
      assert.equal(typeof this.onload, "function");
      this.onload();
    }
  }
  class FileReader {
    static LOADING = 1;
    constructor() {
      readers.push(this);
    }
    readAsDataURL() {
      this.readyState = FileReader.LOADING;
    }
    abort() {
      this.aborted = true;
      this.readyState = 2;
    }
  }
  Object.assign(globalThis, {
    HTMLStyleElement: Style,
    Image,
    FileReader,
    URL: {
      createObjectURL(file) {
        assert.ok(file instanceof File);
        const url = `blob:coordinator-${created.length + 1}`;
        created.push(url);
        liveURLs.add(url);
        return url;
      },
      revokeObjectURL(url) {
        revoked.push(url);
        liveURLs.delete(url);
      },
    },
    document: {
      getElementById: (id) =>
        id === "antgo-config" ? { nonce: "thumbnail-nonce" } : sheets.get(id),
      createElement: (tag) => {
        if (tag === "canvas") return new Canvas();
        assert.equal(tag, "style");
        return new Style();
      },
      head: { append: (style) => sheets.set(style.id, style) },
      body: {
        appendChild(canvas) {
          assert.ok(canvas instanceof Canvas);
          canvas.isConnected = true;
        },
        removeChild: (canvas) => canvas.remove(),
      },
    },
  });
  const controller = new AbortController(),
    owner = { id: "upload-thumbnails-root" };
  let files = [],
    writes = 0;
  const coordinator = createThumbnails({
    root: owner,
    signal: controller.signal,
    files: () => files,
    commit: (action) => action(),
    write(next) {
      files = next;
      writes++;
    },
  });
  function adopt(uid = "picture", type = "image/png") {
    const file = Object.assign(new File(["real image bytes"], `${uid}.png`, { type }), { uid });
    files.push({
      uid,
      name: file.name,
      type,
      percent: 0,
      originFileObj: { kind: "file", owner: owner.id, uid },
    });
    coordinator.adopt([file]);
    return file;
  }
  function clean() {
    assert.equal(sheets.size, 0);
    assert.equal(liveURLs.size, 0);
    assert.ok(canvases.every((canvas) => !canvas.isConnected));
    assert.ok(images.every((image) => image.onload === null && image.onerror === null));
    assert.ok(readers.every((reader) => reader.onload === null && reader.onerror === null));
    assert.deepEqual([...revoked].sort(), [...created].sort());
  }
  try {
    await run({
      coordinator,
      controller,
      adopt,
      images,
      canvases,
      readers,
      sheets,
      clean,
      get files() {
        return files;
      },
      set files(next) {
        files = next;
      },
      get writes() {
        return writes;
      },
    });
  } finally {
    coordinator.dispose();
    for (const [name, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  }
}

test("pending thumbnail cannot replace an explicit empty thumbnail on changed metadata", async () => {
  await environment(async (fixture) => {
    fixture.adopt();
    fixture.coordinator.sync("picture", true);
    assert.equal(fixture.images.length, 1);
    assert.equal(fixture.files[0].thumbUrl, "");
    assert.ok([...fixture.sheets.values()].every((style) => style.nonce === "thumbnail-nonce"));
    fixture.files = [{ ...fixture.files[0], name: "replacement.png", percent: 20, thumbUrl: "" }];
    fixture.coordinator.sync("picture", true);
    assert.equal(fixture.images.length, 1);
    fixture.images[0].complete();
    await flush();
    assert.equal(fixture.files[0].thumbUrl, "");
    assert.equal(fixture.files[0].name, "replacement.png");
    assert.equal(fixture.writes, 1);
    fixture.clean();
  });
});

test("rebuilt progress metadata can preview concurrently and only its latest result publishes", async () => {
  await environment(async (fixture) => {
    fixture.adopt();
    fixture.coordinator.sync("picture-card", true);
    fixture.files = [{ ...fixture.files[0], percent: 30, thumbUrl: undefined }];
    fixture.coordinator.sync("picture-card", true);
    assert.equal(fixture.images.length, 2);
    assert.equal(fixture.canvases.filter((canvas) => canvas.isConnected).length, 2);
    fixture.files = fixture.files.map((file) => ({ ...file }));
    fixture.coordinator.sync("picture-card", true);
    assert.equal(fixture.images.length, 2, "equivalent metadata must retain the pending epoch");
    fixture.images[1].complete();
    await flush();
    assert.equal(fixture.files[0].thumbUrl, "data:image/png;base64,thumbnail-2");
    assert.equal(fixture.files[0].percent, 30);
    fixture.images[0].complete();
    await flush();
    assert.equal(fixture.files[0].thumbUrl, "data:image/png;base64,thumbnail-2");
    assert.equal(fixture.writes, 3);
    fixture.clean();
  });
});

test("removing origin metadata does not reuse the retained browser File capability", async () => {
  await environment(async (fixture) => {
    fixture.adopt();
    fixture.coordinator.sync("picture-circle", true);
    const { originFileObj: _origin, thumbUrl: _thumb, ...replacement } = fixture.files[0];
    fixture.files = [replacement];
    fixture.coordinator.sync("picture-circle", true);
    assert.equal(fixture.images.length, 1);
    fixture.images[0].complete();
    await flush();
    assert.equal(Object.hasOwn(fixture.files[0], "thumbUrl"), false);
    assert.equal(Object.hasOwn(fixture.files[0], "originFileObj"), false);
    assert.equal(fixture.writes, 1);
    fixture.clean();
  });
});

test("disposing the owner releases pending image, reader, canvas, nonce style and URL resources", async () => {
  await environment(async (fixture) => {
    fixture.adopt("png");
    fixture.adopt("svg", "image/svg+xml");
    fixture.coordinator.sync("picture", true);
    assert.equal(fixture.images.length, 2);
    assert.equal(fixture.readers.length, 1);
    assert.equal(fixture.sheets.size, 2);
    fixture.controller.abort();
    fixture.coordinator.dispose();
    assert.equal(fixture.readers[0].aborted, true);
    assert.equal(fixture.readers[0].onabort, null);
    fixture.clean();
    fixture.coordinator.sync("picture", true);
    assert.equal(fixture.images.length, 2);
    assert.equal(fixture.writes, 1);
  });
});

test("a decode error settles thumbnail work and releases the canvas, URL and stylesheet", async () => {
  await environment(async (fixture) => {
    fixture.adopt();
    fixture.coordinator.sync("picture", true);
    assert.equal(fixture.images.length, 1);
    assert.equal(fixture.canvases[0].isConnected, true);
    fixture.images[0].onerror();
    await flush();
    assert.equal(fixture.files[0].thumbUrl, "");
    fixture.clean();
  });
});
