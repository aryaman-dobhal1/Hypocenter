import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";

/** Answers USGS realtime feed requests with a fixture whose times are shifted to "now". */
export async function mockFeed(page: Page) {
  const raw = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures/feed.json"), "utf8"));
  const shift = Date.now() - raw.metadata.generated;
  raw.metadata.generated += shift;
  for (const f of raw.features) {
    f.properties.time += shift;
    f.properties.updated += shift;
  }
  await page.route(/earthquake\.usgs\.gov\/earthquakes\/feed\//, (r) => r.fulfill({ json: raw, headers: { "access-control-allow-origin": "*" } }));
}

/** Collects uncaught page errors (console noise from WebGL in software rendering is ignored). */
export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** Skips the time machine intro. */
export async function enterTimeMachine(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /enter the time machine/i }).click({ timeout: 60_000 });
  await page.getByRole("complementary", { name: "Explore controls" }).waitFor();
}
