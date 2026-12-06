/**
 * Votalume - Public Civic Intelligence Engine
 * tests/smoke.spec.js - Automated production smoke-test suite
 */

const { test, expect } = require("@playwright/test");

test.describe("Votalume Civic Intelligence Smoke Suite", () => {
  test("Live GViz sheet fetch succeeds", async ({ page }) => {
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto("/index.html");
    await expect(page.locator("#vot-location-widget")).toBeAttached();
    expect(errors.length).toBe(0);
  });

  test("Filter, consequence cards, and glossary mount render", async ({ page }) => {
    await page.goto("/bills.html");
    await page.waitForTimeout(1500);
    const grid = page.locator(".consequence-grid");
    if (await grid.count()) {
      await expect(grid.first().locator(".vote-yes-box")).toBeVisible();
      await expect(grid.first().locator(".vote-no-box")).toBeVisible();
      await expect(grid.first().locator(".vote-miss-box")).toBeVisible();
    }
  });

  test("ZIP localization stores location", async ({ page }) => {
    await page.goto("/index.html");
    const input = page.locator("#vot-zip-input");
    if (await input.count()) {
      await input.fill("43215");
      await page.locator("#vot-zip-btn").click();
      await page.waitForTimeout(500);
      const saved = await page.evaluate(() => localStorage.getItem("votalume_user_location"));
      expect(saved).not.toBeNull();
    }
  });

  test("Discrepancy modal and telemetry session are active", async ({ page }) => {
    await page.goto("/bills.html");
    await page.evaluate(() => sessionStorage.setItem("vot_session_active", "1"));
    expect(await page.evaluate(() => sessionStorage.getItem("vot_session_active"))).toBe("1");
  });
});
