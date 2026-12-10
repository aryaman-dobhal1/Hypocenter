import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { enterTimeMachine, mockFeed } from "./helpers";

// WCAG 2.1 A/AA checks on each page with axe-core. The WebGL canvas is a labelled image and is excluded;
// everything drawn over it is checked.
async function audit(page: import("@playwright/test").Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).exclude("canvas").analyze();
  return r.violations.map((v) => `${v.impact} ${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

test("time machine has no WCAG A/AA violations", async ({ page }) => {
  await enterTimeMachine(page);
  await page.waitForTimeout(1500);
  expect(await audit(page)).toEqual([]);
});

test("live page has no WCAG A/AA violations", async ({ page }) => {
  await mockFeed(page);
  await page.goto("/live");
  await page.getByRole("complementary", { name: "Live activity" }).getByText("Hihifo, Tonga").waitFor();
  expect(await audit(page)).toEqual([]);
});

for (const path of ["/archive", "/archive/tohoku-2011", "/analytics", "/learn", "/about"]) {
  test(`${path} has no WCAG A/AA violations`, async ({ page }) => {
    await page.goto(path);
    await page.getByRole("heading", { level: 1 }).waitFor();
    await page.waitForTimeout(800);
    expect(await audit(page)).toEqual([]);
  });
}

test("Detective, Discover and heat legend have no WCAG A/AA violations", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/?style=heat");
  await page.getByRole("complementary", { name: "Explore controls" }).waitFor();
  await page.waitForFunction(() => document.querySelector("[role=status].sr-only")?.textContent === "Earthquake catalogue loaded.", null, { timeout: 180_000 });
  await page.getByRole("button", { name: "Discover" }).click();
  await page.getByRole("button", { name: "Show me something notable" }).click({ timeout: 60_000 });
  await page.getByRole("button", { name: "Detective cases" }).click();
  await page.getByRole("button", { name: /The deepest earthquakes on Earth/ }).click();
  const panel = page.getByRole("complementary", { name: /Detective case/ });
  for (const action of ["Show only events deeper than 300 km", "Open the Tonga cross-section", "Show plates and motion"]) await panel.getByRole("button", { name: action }).click();
  await panel.getByRole("group").getByRole("button").first().click();
  await page.waitForTimeout(800);
  expect(await audit(page)).toEqual([]);
});
