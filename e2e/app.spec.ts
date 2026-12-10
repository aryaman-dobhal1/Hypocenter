import { expect, test } from "@playwright/test";
import { enterTimeMachine, mockFeed, trackErrors } from "./helpers";

test.describe("routes", () => {
  for (const [path, heading] of [
    ["/archive", /investigations|archive/i],
    ["/analytics", /analytics|fifty years/i],
    ["/learn", /learn/i],
    ["/about", /about the data/i],
  ] as const) {
    test(`${path} renders without errors`, async ({ page }) => {
      const errors = trackErrors(page);
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
      expect(errors).toEqual([]);
    });
  }
});

test("time machine: intro, On this day, select an event", async ({ page }) => {
  const errors = trackErrors(page);
  await enterTimeMachine(page);
  await page.getByRole("button", { name: /on this day/i }).click();
  const first = page.getByRole("complementary", { name: "Explore controls" }).locator("ul li button").first();
  await first.waitFor({ timeout: 60_000 });
  await first.click();
  await expect(page.getByRole("button", { name: "Close details" })).toBeVisible();
  await expect(page.getByText("Origin time")).toBeVisible();
  expect(errors).toEqual([]);
});

test("time machine: marker styles and share link", async ({ page }) => {
  await page.goto("/?t=2011-04-10&span=31&style=density");
  await expect(page.getByRole("radio", { name: "Density" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("11 Mar 2011 to 11 Apr 2011").first()).toBeVisible();
  await page.getByRole("radio", { name: "Energy" }).click();
  await expect(page.getByRole("radio", { name: "Energy" })).toHaveAttribute("aria-checked", "true");
});

test("live: feed, tabs, selection and explore link", async ({ page }) => {
  const errors = trackErrors(page);
  await mockFeed(page);
  await page.goto("/live");
  const feed = page.getByRole("complementary", { name: "Live activity" });
  await expect(feed.getByText("Hihifo, Tonga")).toBeVisible();
  await expect(feed.getByText("Pāhala, Hawaii")).toBeVisible();

  await feed.getByRole("radio", { name: "Largest" }).click();
  await expect(feed.locator("ol li").first()).toContainText("Tonga");

  await feed.getByRole("radio", { name: "Significant" }).click();
  await expect(feed.locator("ol li")).toHaveCount(1);

  await feed.getByRole("radio", { name: "Nearest" }).click();
  await expect(feed.getByRole("button", { name: /use my location/i })).toBeVisible();

  await feed.getByRole("radio", { name: "Newest" }).click();
  await feed.getByText("Hihifo, Tonga").click();
  const explore = feed.getByRole("link", { name: /explore this earthquake/i });
  await expect(explore).toHaveAttribute("href", "/event?id=us7000e2e1");
  expect(errors).toEqual([]);
});

test("live: a watched place is kept across visits", async ({ page }) => {
  await mockFeed(page);
  await page.goto("/live");
  const controls = page.getByRole("complementary", { name: "Live feed controls" });
  await controls.getByRole("button", { name: "Add place" }).click();
  await controls.getByLabel("Place or coordinates").fill("-16.5, -173.5");
  await controls.getByRole("button", { name: "Watch this place" }).click();
  await expect(controls.getByText(/1 within 250 km/)).toBeVisible();
  await page.reload();
  await expect(controls.getByText(/1 within 250 km/)).toBeVisible();
});

test("event page: shows the USGS record", async ({ page }) => {
  await page.route(/fdsnws\/event\/1\/query\?format=geojson&eventid=/, (r) =>
    r.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: {
        id: "us7000e2e1",
        properties: { time: Date.UTC(2026, 0, 2), updated: Date.UTC(2026, 0, 3), mag: 6.4, magType: "mww", place: "95 km SSE of Hihifo, Tonga", status: "reviewed", tsunami: 0, alert: "green", mmi: 5.1, felt: 12, cdi: 4, sig: 650, net: "us", products: {} },
        geometry: { coordinates: [-173.6, -16.9, 210] },
      },
    }),
  );
  await page.goto("/event?id=us7000e2e1");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hihifo, Tonga");
  await expect(page.getByText("PAGER green").first()).toBeVisible();
  await expect(page.getByText(/nearest plate boundary/)).toBeVisible();
});

test("learn: the quiz scores an answer", async ({ page }) => {
  await page.goto("/learn#quiz");
  const quiz = page.locator("#quiz");
  await quiz.getByRole("group", { name: "Answers" }).getByRole("button").first().click();
  await expect(quiz.getByText(/^(Right|Not quite)\./)).toBeVisible();
  await quiz.getByRole("button", { name: "Next question" }).click();
  await expect(quiz.getByText("Question 2 of 8")).toBeVisible();
});

/** Waits until every year of the catalogue has loaded (Discovery and Detective need all of it). */
async function waitForCatalogue(page: import("@playwright/test").Page) {
  await page.waitForFunction(() => document.querySelector("[role=status].sr-only")?.textContent === "Earthquake catalogue loaded.", null, { timeout: 180_000 });
}

test("time machine: heat style and plate motion", async ({ page }) => {
  const errors = trackErrors(page);
  await page.goto("/?style=heat");
  await expect(page.getByRole("radio", { name: "Heat" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByLabel(/Heat colour scale/)).toBeVisible();
  await page.getByRole("switch", { name: /Plate motion/ }).click();
  await expect(page.getByText(/arrow pairs show how the two plates move/)).toBeVisible();
  expect(errors).toEqual([]);
});

test("time machine: Discover explains a pick", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = trackErrors(page);
  await enterTimeMachine(page);
  await waitForCatalogue(page);
  await page.getByRole("button", { name: "Discover" }).click();
  await page.getByRole("button", { name: "Show me something notable" }).click({ timeout: 60_000 });
  await expect(page.getByRole("link", { name: "Open the USGS record" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Show me another" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("time machine: a Detective case can be solved", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = trackErrors(page);
  await enterTimeMachine(page);
  await waitForCatalogue(page);
  await page.getByRole("button", { name: "Detective cases" }).click();
  await page.getByRole("button", { name: /The western edge of South America/ }).click();
  const panel = page.getByRole("complementary", { name: /Detective case/ });
  await expect(panel.getByRole("heading", { name: "The western edge of South America" })).toBeFocused();
  for (const action of ["Fly to South America", "Colour by depth", "Open the Andes cross-section", "Show plates and motion"]) {
    await panel.getByRole("button", { name: action }).click();
  }
  await expect(panel.getByText("Mean convergence rate")).toBeVisible();
  await panel.getByRole("button", { name: /Nazca plate is sinking/ }).click();
  await expect(panel.getByText(/^Correct\./)).toBeVisible();
  expect(errors).toEqual([]);
});
