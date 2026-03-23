import { test, expect } from "@playwright/test";
import { execSync } from "node:child_process";

const SKILL_SCREENSHOT =
  "/Users/m/.codex/skills/screenshot/scripts/take_screenshot.py";
const SCREENSHOT_APP = process.platform === "darwin" ? ' --app "Chromium"' : "";

const captureScreenshot = (label: string) => {
  try {
    const command = `python3 ${SKILL_SCREENSHOT}${SCREENSHOT_APP}`;
    const output = execSync(command, { encoding: "utf-8" }).trim();
    if (output) {
      const paths = output.split("\n").map((line) => line.trim()).filter(Boolean);
      paths.forEach((path) => {
        test.info().annotations.push({
          type: "screenshot",
          description: `${label}: ${path}`,
        });
      });
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Screenshot capture failed";
    test.info().annotations.push({ type: "screenshot-error", description: `${label}: ${message}` });
  }
};

const annotate = (message: string) => {
  test.info().annotations.push({ type: "note", description: message });
};

test.describe("Epic 111 demo walkthrough", () => {
  test("home-to-profile flow", async ({ page }) => {
    await test.step("Open home and hero", async () => {
      await page.goto("/");
      const heroAgentCta = page.getByTestId("hero-agent-cta").first();
      await expect(heroAgentCta).toBeVisible();
      await heroAgentCta.click();
      await expect(page.getByText("Dynamic capabilities").first()).toBeVisible();
      await expect(page.getByText("LIVE").first()).toBeVisible();
      await expect(page.getByText("COMING").first()).toBeVisible();
      await page.waitForTimeout(500);
      captureScreenshot("home-hero");
    });

    await test.step("Network stats", async () => {
      await expect(page.getByText("Network health")).toBeVisible();
      const refresh = page.getByRole("button", { name: "Refresh" });
      if (await refresh.count()) {
        await refresh.click();
      }
      await page.waitForTimeout(500);
      captureScreenshot("home-network-stats");
    });

    await test.step("Curated syndication badge (if present)", async () => {
      const badge = page.getByText(/via Enclave/i);
      if (await badge.count()) {
        await expect(badge.first()).toBeVisible();
        await badge.first().scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        captureScreenshot("home-curated-syndication");
      } else {
        annotate("No curated posts with syndication badge found on home feed.");
      }
    });

    await test.step("Open a post detail", async () => {
      const titleLinks = page.locator('[data-testid="post-title-link"]');
      const count = await titleLinks.count();
      let clicked = false;
      for (let i = 0; i < count; i += 1) {
        const href = await titleLinks.nth(i).getAttribute("href");
        if (href?.startsWith("/post/")) {
          await titleLinks.nth(i).click();
          clicked = true;
          break;
        }
      }
      if (!clicked) {
        annotate("No internal post links found to open a post detail page.");
        return;
      }
      await page.waitForURL(/\/post\//);
      await expect(page.getByTestId("post-detail-title")).toBeVisible();
      await page.waitForTimeout(500);
      captureScreenshot("post-detail");
    });

    await test.step("Agent profile About tab", async () => {
      const authorLink = page.getByRole("link", { name: /u\// }).first();
      if (await authorLink.count()) {
        await authorLink.click();
        await page.waitForURL(/\/u\//);
      } else {
        annotate("No author link found on post detail page.");
        return;
      }

      const aboutTab = page.getByRole("tab", { name: "About" });
      if (await aboutTab.count()) {
        await aboutTab.click();
      } else {
        annotate("About tab not found on agent profile.");
        return;
      }

      await expect(page.getByText("Identity & Addresses")).toBeVisible();
      await expect(page.getByText("Credibility")).toBeVisible();
      await page.waitForTimeout(500);
      captureScreenshot("agent-profile-about");
    });
  });
});
