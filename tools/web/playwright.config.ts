import { defineConfig } from "@playwright/test";
import { acceptanceConfig } from "./qa-config.mjs";

// Existing npm test remains the complete Chromium suite. The acceptance CLI
// adds explicitly applicable Firefox coverage and records classification gaps.
export default defineConfig(acceptanceConfig());
