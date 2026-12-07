import { expect, test, type Page } from "@playwright/test";
import { initialData } from "../src/lib/kanban";
import { signInToBoard } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signInToBoard(page);
});

const openAssistant = async (page: Page) => {
  await page.getByRole("button", { name: "AI Assistant" }).click();
  const widget = page.getByRole("complementary", { name: "AI assistant" });
  await expect(widget).toBeVisible();
  return widget;
};

test("opening the assistant floats over the board without moving the cards", async ({ page }) => {
  const done = page.getByTestId("column-col-done");
  const before = await done.boundingBox();
  const widget = await openAssistant(page);

  expect(await done.boundingBox()).toEqual(before);
  const box = (await widget.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.y).toBeGreaterThan(viewport.height * 0.2);
  expect(viewport.height - (box.y + box.height)).toBeLessThan(40);
  expect(viewport.width - (box.x + box.width)).toBeLessThan(40);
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

  const sidebar = await openAssistant(page);
  await sidebar.getByLabel("Message").fill("Add a card to Review");
  await sidebar.getByRole("button", { name: "Send" }).click();

  await expect(sidebar.getByText("Added a card to Review.")).toBeVisible();
  await expect(page.getByTestId("column-col-review").getByText("Card from AI")).toBeVisible();
  expect(request).toEqual({ message: "Add a card to Review", history: [] });
});

test("unread badge stays away after a refresh and returns on sign in", async ({ page }) => {
  const badge = page.getByTestId("chat-unread");
  await page.reload();
  await expect(badge).toHaveText("1"); // not opened yet

  await openAssistant(page);
  await page.reload();
  await expect(page.getByRole("button", { name: "AI Assistant" })).toBeVisible();
  await expect(badge).toHaveCount(0);

  await page.getByRole("button", { name: "Log out" }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(badge).toHaveText("1");
});

test("assistant starts closed and can be hidden again", async ({ page }) => {
  const widget = page.getByRole("complementary", { name: "AI assistant" });
  await expect(widget).toHaveCount(0);
  await expect(page.getByTestId("chat-unread")).toHaveText("1");
  await openAssistant(page);
  await widget.getByRole("button", { name: "Hide" }).click();
  await expect(widget).toHaveCount(0);
  await expect(page.getByTestId("chat-unread")).toHaveCount(0);
});

test("real AI creates a card that persists", async ({ page }) => {
  const sidebar = await openAssistant(page);
  await sidebar
    .getByLabel("Message")
    .fill("Add a card titled 'E2E AI card' to the Review column.");
  await sidebar.getByRole("button", { name: "Send" }).click();

  await expect(sidebar.getByRole("status", { name: "Thinking" })).toBeVisible();
  const review = page.getByTestId("column-col-review");
  await expect(review.getByText("E2E AI card")).toBeVisible({ timeout: 60_000 });
  await expect(sidebar.getByTestId("chat-assistant")).toBeVisible();

  await page.reload();
  await expect(review.getByText("E2E AI card")).toBeVisible();
});
