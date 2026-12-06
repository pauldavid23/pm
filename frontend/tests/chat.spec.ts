import { expect, test } from "@playwright/test";
import { initialData } from "../src/lib/kanban";
import { signInToBoard } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signInToBoard(page);
});

test("chat reply with a board update refreshes the board (mocked AI)", async ({ page }) => {
  const board = structuredClone(initialData);
  board.cards["card-new"] = { id: "card-new", title: "Card from AI", details: "Mocked." };
  board.columns[3].cardIds.push("card-new");
  let request: unknown;
  await page.route("**/api/chat", async (route) => {
    request = route.request().postDataJSON();
    await route.fulfill({ json: { message: "Added a card to Review.", board } });
  });

  const sidebar = page.getByRole("complementary", { name: "AI assistant" });
  await sidebar.getByLabel("Message").fill("Add a card to Review");
  await sidebar.getByRole("button", { name: "Send" }).click();

  await expect(sidebar.getByText("Added a card to Review.")).toBeVisible();
  await expect(page.getByTestId("column-col-review").getByText("Card from AI")).toBeVisible();
  expect(request).toEqual({ message: "Add a card to Review", history: [] });
});

test("sidebar can be hidden and reopened", async ({ page }) => {
  const sidebar = page.getByRole("complementary", { name: "AI assistant" });
  await sidebar.getByRole("button", { name: "Hide" }).click();
  await expect(sidebar).toHaveCount(0);
  await page.getByRole("button", { name: "AI Assistant" }).click();
  await expect(page.getByRole("complementary", { name: "AI assistant" })).toBeVisible();
});

test("real AI creates a card that persists", async ({ page }) => {
  const sidebar = page.getByRole("complementary", { name: "AI assistant" });
  await sidebar
    .getByLabel("Message")
    .fill("Add a card titled 'E2E AI card' to the Review column.");
  await sidebar.getByRole("button", { name: "Send" }).click();

  await expect(sidebar.getByText("Thinking...")).toBeVisible();
  const review = page.getByTestId("column-col-review");
  await expect(review.getByText("E2E AI card")).toBeVisible({ timeout: 60_000 });
  await expect(sidebar.getByTestId("chat-assistant")).toBeVisible();

  await page.reload();
  await expect(review.getByText("E2E AI card")).toBeVisible();
});
