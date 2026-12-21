import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromiumTags, firefoxFiles, smokeTag } from "./qa-policy.mjs";

const toolsDir = path.dirname(fileURLToPath(import.meta.url));
export function acceptanceConfig(options = {}) {
  const files = options.files ?? ["*.spec.ts"];
  const output = options.output ?? path.join(os.tmpdir(), `antgo-playwright-${process.pid}`);
  const port = process.env.ANTGO_QA_PORT ?? "8090";
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535)
    throw Error("ANTGO_QA_PORT must be an integer from 1 to 65535");
  const address = `127.0.0.1:${port}`;
  const baseURL = options.baseURL ?? `http://${address}`;
  // Direct Playwright invocations do not have an acceptance CLI build.
  const binary = process.platform === "win32" ? ".\\docs.exe" : "./docs";
  const launch = options.serverDir
    ? binary
    : "asdf current golang && go version && go -C ../.. tool antgo generate && go run ../../cmd/docs";
  const projects = [];
  for (const browserName of options.browsers ?? ["chromium"]) {
    const eligible =
      browserName === "chromium" ? files : files.filter((file) => firefoxFiles.has(file));
    if (!eligible.length) continue;
    const smoke = `${browserName}-smoke`;
    projects.push({
      name: smoke,
      testMatch: [...new Set(["foundation.spec.ts", ...eligible])],
      grep: smokeTag,
      grepInvert: browserName === "firefox" ? chromiumTags : undefined,
      use: { browserName },
    });
    if (!options.smokeOnly)
      projects.push({
        name: browserName,
        dependencies: [smoke],
        testMatch: eligible,
        grepInvert: browserName === "firefox" ? [smokeTag, chromiumTags] : smokeTag,
        use: { browserName },
      });
  }
  if (!projects.length) throw Error("No browser project has classified tests for this scope");
  return {
    testDir: path.resolve(toolsDir, "../../tests/browser"),
    fullyParallel: true,
    forbidOnly: true,
    retries: 0,
    workers: options.workers ?? 2,
    outputDir: path.join(output, "artifacts"),
    reporter: options.reporter ?? "list",
    projects,
    use: {
      headless: true,
      baseURL,
      locale: "zh-CN",
      timezoneId: "Asia/Shanghai",
      viewport: { width: 1440, height: 1000 },
      trace: "retain-on-failure",
      screenshot: "only-on-failure",
    },
    webServer: options.baseURL
      ? undefined
      : {
          command: `${launch} -addr ${address}`,
          cwd: options.serverDir ?? toolsDir,
          url: baseURL,
          reuseExistingServer: false,
        },
  };
}
