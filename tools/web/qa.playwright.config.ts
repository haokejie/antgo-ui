import { defineConfig } from "@playwright/test";
import { acceptanceConfig } from "./qa-config.mjs";

if (!process.env.ANTGO_QA_OPTIONS) throw Error("Use the qa:component/shared/full entry point");
export default defineConfig(acceptanceConfig(JSON.parse(process.env.ANTGO_QA_OPTIONS)));
