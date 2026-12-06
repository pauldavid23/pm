import { expect, test } from "@playwright/test";
import { signIn, signInToBoard } from "./helpers";

test("shows the login form when signed out", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
});

test("signs in with one click using the prefilled credentials", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Username")).toHaveValue("user");
  await expect(page.getByLabel("Password")).toHaveValue("password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("rejects wrong credentials", async ({ page }) => {
  await signIn(page, "wrong");
  await expect(page.getByText("Invalid username or password")).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
});

test("signs in, stays signed in on reload, and signs out", async ({ page }) => {
  await signInToBoard(page);

  await page.reload();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});
