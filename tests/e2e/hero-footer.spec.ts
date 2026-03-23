import { test, expect } from "@playwright/test";

test("hero and footer flows work", async ({ page }) => {
  await page.goto("/");

  await page.getByTestId("hero-agent-cli").first().click();
  await expect(page.getByTestId("hero-skill-curl").first()).toBeVisible();

  await page.getByTestId("hero-agent-browser").first().click();
  await expect(page.getByTestId("login-modal")).toBeVisible();
  await page.getByTestId("login-close").click();

  await page.getByTestId("hero-email-input").first().fill("hero@example.com");
  await page.getByTestId("hero-email-submit").first().click();
  await expect(page.getByTestId("hero-email-input").first()).toHaveValue("");

  await page.getByTestId("footer-email-input").fill("footer@example.com");
  await expect(page.getByTestId("footer-email-submit")).toBeEnabled();
});
