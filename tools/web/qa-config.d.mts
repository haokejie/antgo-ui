import type { PlaywrightTestConfig } from "@playwright/test";
export function acceptanceConfig(options?: {
  files?: string[];
  browsers?: string[];
  output?: string;
  workers?: number;
  baseURL?: string;
  serverDir?: string;
  smokeOnly?: boolean;
  reporter?: PlaywrightTestConfig["reporter"];
}): PlaywrightTestConfig;
