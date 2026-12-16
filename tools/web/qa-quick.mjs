import { pathToFileURL } from "node:url";
import { main } from "./qa.mjs";

// Reuse generation, collection, journaling and failure handling from the normal
// runner. Only the explicitly labelled development selection differs.
export function quickMain(argv) {
  return main(["component", ...argv], { quick: true });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  quickMain(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(error.message);
      process.exitCode = 1;
    },
  );
