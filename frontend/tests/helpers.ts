import { expect, type Page } from "@playwright/test";
import { initialData } from "../src/lib/kanban";

export const signIn = async (page: Page, password = "password") => {
  await page.goto("/");
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
};

// Signs in and resets the saved board to the default, so tests start from a known state
export const signInToBoard = async (page: Page) => {
  await signIn(page);
  await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
  const response = await page.request.put("/api/board", { data: initialData });
  expect(response.ok()).toBe(true);
  await page.reload();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
};
