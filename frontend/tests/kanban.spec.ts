import { expect, test, type Page } from "@playwright/test";
import { signInToBoard } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signInToBoard(page);
});

// Wait until no board save is in flight, then reload from the server
const reloadAfterSave = async (page: Page) => {
  await page.waitForLoadState("networkidle");
  await page.reload();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
};

test("loads the kanban board", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("adds a card and it persists", async ({ page }) => {
  const firstColumn = page.getByTestId("column-col-backlog");
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Playwright card");
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();

  await reloadAfterSave(page);
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();
  await expect(firstColumn.getByText("Added via e2e.")).toBeVisible();
});

test("moves a card between columns and it persists", async ({ page }) => {
  const card = page.getByTestId("card-card-1");
  const targetColumn = page.getByTestId("column-col-review");
  const cardBox = await card.boundingBox();
  const columnBox = await targetColumn.boundingBox();
  if (!cardBox || !columnBox) {
    throw new Error("Unable to resolve drag coordinates.");
  }

  await page.mouse.move(
    cardBox.x + cardBox.width / 2,
    cardBox.y + cardBox.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    columnBox.x + columnBox.width / 2,
    columnBox.y + 120,
    { steps: 12 }
  );
  await page.mouse.up();
  await expect(targetColumn.getByTestId("card-card-1")).toBeVisible();

  await reloadAfterSave(page);
  await expect(targetColumn.getByTestId("card-card-1")).toBeVisible();
  await expect(page.getByTestId("column-col-backlog").getByTestId("card-card-1")).toHaveCount(0);
});

test("edits a card and it persists", async ({ page }) => {
  const card = page.getByTestId("card-card-1");
  await card.getByRole("button", { name: "Edit Align roadmap themes", exact: true }).click();
  await card.getByLabel("Edit title").fill("Edited in e2e");
  await card.getByLabel("Edit details").fill("New details.");
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByText("Edited in e2e")).toBeVisible();

  await reloadAfterSave(page);
  await expect(card.getByText("Edited in e2e")).toBeVisible();
  await expect(card.getByText("New details.")).toBeVisible();
});

test("renames a column and it persists", async ({ page }) => {
  const column = page.getByTestId("column-col-backlog");
  await column.getByLabel("Column title").fill("Ideas");
  await expect(page.locator("header").getByText("Ideas")).toBeVisible();

  await reloadAfterSave(page);
  await expect(column.getByLabel("Column title")).toHaveValue("Ideas");
});

test("removes a card and it persists", async ({ page }) => {
  await page.getByRole("button", { name: "Delete Align roadmap themes", exact: true }).click();
  await expect(page.getByTestId("card-card-1")).toHaveCount(0);

  await reloadAfterSave(page);
  await expect(page.getByTestId("card-card-1")).toHaveCount(0);
});

test("restores the default board for the next test", async ({ page }) => {
  await expect(page.getByTestId("card-card-1")).toBeVisible();
  await expect(page.getByTestId("column-col-backlog").getByLabel("Column title")).toHaveValue("Backlog");
});
