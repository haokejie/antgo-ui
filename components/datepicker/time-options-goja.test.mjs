import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(new URL("../../tools/web/package.json", import.meta.url));
const { build } = require("esbuild");
test("Goja evaluates disabled-time expressions for both single and ranged clocks", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "antgo-time-options-"));
  try {
    const program = path.join(directory, "program.js");
    await build({
      stdin: {
        contents: `import {timeOptions} from './logic';
const date={kind:'local-datetime',civil:{year:2026,month:11,day:12,hour:9,minute:30,second:0,millisecond:0}};
const raw={disabledTime:{hours:{op:'literal',value:[1,3]}}};
const single=timeOptions(raw);
const calls=[];
const range=timeOptions(raw,(range,info)=>{calls.push([range,info.from.civil.day]);return {range,from:info.from};});
globalThis.callbackResults=[single.disabledTime(date).disabledHours(),range.disabledTime(date,'end',{from:date}).disabledHours(),calls];`,
        resolveDir: fileURLToPath(new URL(".", import.meta.url)),
        loader: "ts",
      },
      bundle: true,
      platform: "neutral",
      format: "iife",
      target: "es2020",
      outfile: program,
    });
    const runner = path.join(directory, "probe.go");
    await writeFile(
      runner,
      `package main
import("encoding/json";"log";"os";"github.com/dop251/goja")
func main(){source,e:=os.ReadFile(os.Args[1]);if e!=nil{log.Fatal(e)};vm:=goja.New();if _,e=vm.RunString(string(source));e!=nil{log.Fatal(e)};if e=json.NewEncoder(os.Stdout).Encode(vm.Get("callbackResults").Export());e!=nil{log.Fatal(e)}}
`,
    );
    const result = spawnSync("go", ["run", runner, program], {
      cwd: fileURLToPath(new URL("../../", import.meta.url)),
      encoding: "utf8",
      timeout: 20000,
    });
    assert.equal(result.status, 0, result.error?.message ?? result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), [[1, 3], [1, 3], [["end", 12]]]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
