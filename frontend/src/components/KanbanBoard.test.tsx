import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import { initialData, type BoardData } from "@/lib/kanban";
import { installFakeApi } from "@/test/fakeApi";

const renderBoard = async (board?: BoardData) => {
  const api = installFakeApi({ signedIn: true, board });
  render(<KanbanBoard onLogout={() => {}} />);
  await screen.findAllByTestId(/column-/);
  return api;
};

const getFirstColumn = () => screen.getAllByTestId(/column-/i)[0];

const lastSave = async (api: { saves: BoardData[] }) => {
  await waitFor(() => expect(api.saves.length).toBeGreaterThan(0));
  return api.saves[api.saves.length - 1];
};

describe("KanbanBoard", () => {
  it("shows a loading state, then the board from the API", async () => {
    const board = structuredClone(initialData);
    board.columns[0].title = "From server";
    installFakeApi({ signedIn: true, board });
    render(<KanbanBoard onLogout={() => {}} />);

    expect(screen.getByText("Loading board...")).toBeInTheDocument();
    expect(await screen.findAllByTestId(/column-/i)).toHaveLength(5);
    expect(within(getFirstColumn()).getByLabelText("Column title")).toHaveValue(
      "From server"
    );
  });

  it("renames a column and saves it", async () => {
    const api = await renderBoard();
    const input = within(getFirstColumn()).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name");
    expect(input).toHaveValue("New Name");
    await waitFor(() => expect(api.board.columns[0].title).toBe("New Name"));
  });

  it("adds and removes a card and saves both", async () => {
    const api = await renderBoard();
    const column = getFirstColumn();
    await userEvent.click(within(column).getByRole("button", { name: /add a card/i }));
    await userEvent.type(within(column).getByPlaceholderText(/card title/i), "New card");
    await userEvent.type(within(column).getByPlaceholderText(/details/i), "Notes");
    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    expect(within(column).getByText("New card")).toBeInTheDocument();
    const added = await lastSave(api);
    const newId = added.columns[0].cardIds[2];
    expect(added.cards[newId]).toEqual({ id: newId, title: "New card", details: "Notes" });

    await userEvent.click(
      within(column).getByRole("button", { name: "Delete New card" })
    );
    expect(within(column).queryByText("New card")).not.toBeInTheDocument();
    await waitFor(() => expect(api.board.cards[newId]).toBeUndefined());
    expect(api.board.columns[0].cardIds).toEqual(["card-1", "card-2"]);
  });

  it("edits a card and saves it", async () => {
    const api = await renderBoard();
    await userEvent.click(
      screen.getByRole("button", { name: "Edit Align roadmap themes" })
    );
    const titleInput = screen.getByLabelText("Edit title");
    const detailsInput = screen.getByLabelText("Edit details");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Updated title");
    await userEvent.clear(detailsInput);
    await userEvent.type(detailsInput, "Updated details");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    const card = screen.getByTestId("card-card-1");
    expect(within(card).getByText("Updated title")).toBeInTheDocument();
    expect(within(card).getByText("Updated details")).toBeInTheDocument();
    expect(screen.queryByLabelText("Edit title")).not.toBeInTheDocument();
    expect((await lastSave(api)).cards["card-1"]).toEqual({
      id: "card-1",
      title: "Updated title",
      details: "Updated details",
    });
  });

  it("cancels a card edit without changes or saves", async () => {
    const api = await renderBoard();
    await userEvent.click(
      screen.getByRole("button", { name: "Edit Align roadmap themes" })
    );
    const titleInput = screen.getByLabelText("Edit title");
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Discarded");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    const card = screen.getByTestId("card-card-1");
    expect(within(card).getByText("Align roadmap themes")).toBeInTheDocument();
    expect(screen.queryByText("Discarded")).not.toBeInTheDocument();
    expect(api.saves).toHaveLength(0);
  });

  it("does not save a card with an empty title", async () => {
    const api = await renderBoard();
    await userEvent.click(
      screen.getByRole("button", { name: "Edit Align roadmap themes" })
    );
    await userEvent.clear(screen.getByLabelText("Edit title"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByLabelText("Edit title")).toBeInTheDocument();
    expect(api.saves).toHaveLength(0);
  });

  it("sends saves in order even when an earlier request is slow", async () => {
    const api = await renderBoard();
    const fakeFetch = vi.mocked(fetch).getMockImplementation()!;
    let firstPut = true;
    vi.mocked(fetch).mockImplementation(async (url, init) => {
      if (init?.method === "PUT" && firstPut) {
        firstPut = false;
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
      return fakeFetch(url as string, init);
    });

    const input = within(getFirstColumn()).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "Abc");

    await waitFor(() => expect(api.saves.map((b) => b.columns[0].title)).toContain("Abc"));
    expect(api.saves.map((b) => b.columns[0].title)).toEqual(["", "A", "Ab", "Abc"]);
    expect(api.board.columns[0].title).toBe("Abc");
  });

  it("shows a board updated by the AI without saving it again", async () => {
    const api = await renderBoard();
    const board = structuredClone(initialData);
    board.cards["card-1"].title = "Changed by AI";
    board.columns[0].cardIds = ["card-2"];
    board.columns[4].cardIds.push("card-1");
    api.chatReply = { message: "Moved and renamed.", board };

    await userEvent.click(screen.getByRole("button", { name: /^AI Assistant/ }));
    await userEvent.type(screen.getByLabelText("Message"), "Do it");
    await userEvent.click(screen.getByRole("button", { name: "Send" }));

    const done = await screen.findByTestId("column-col-done");
    expect(await within(done).findByText("Changed by AI")).toBeInTheDocument();
    expect(within(getFirstColumn()).queryByText("Changed by AI")).not.toBeInTheDocument();
    expect(api.saves).toHaveLength(0);
  });

  it("calls onLogout from the Log out button", async () => {
    installFakeApi({ signedIn: true });
    const onLogout = vi.fn();
    render(<KanbanBoard onLogout={onLogout} />);
    await userEvent.click(await screen.findByRole("button", { name: "Log out" }));
    expect(onLogout).toHaveBeenCalledOnce();
  });
});
