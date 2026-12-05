import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";

const getFirstColumn = () => screen.getAllByTestId(/column-/i)[0];

describe("KanbanBoard", () => {
  it("renders five columns", () => {
    render(<KanbanBoard onLogout={() => {}} />);
    expect(screen.getAllByTestId(/column-/i)).toHaveLength(5);
  });

  it("renames a column", async () => {
    render(<KanbanBoard onLogout={() => {}} />);
    const column = getFirstColumn();
    const input = within(column).getByLabelText("Column title");
    await userEvent.clear(input);
    await userEvent.type(input, "New Name");
    expect(input).toHaveValue("New Name");
  });

  it("adds and removes a card", async () => {
    render(<KanbanBoard onLogout={() => {}} />);
    const column = getFirstColumn();
    const addButton = within(column).getByRole("button", {
      name: /add a card/i,
    });
    await userEvent.click(addButton);

    const titleInput = within(column).getByPlaceholderText(/card title/i);
    await userEvent.type(titleInput, "New card");
    const detailsInput = within(column).getByPlaceholderText(/details/i);
    await userEvent.type(detailsInput, "Notes");

    await userEvent.click(within(column).getByRole("button", { name: /add card/i }));

    expect(within(column).getByText("New card")).toBeInTheDocument();

    const deleteButton = within(column).getByRole("button", {
      name: /delete new card/i,
    });
    await userEvent.click(deleteButton);

    expect(within(column).queryByText("New card")).not.toBeInTheDocument();
  });

  it("edits a card", async () => {
    render(<KanbanBoard onLogout={() => {}} />);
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
  });

  it("cancels a card edit without changes", async () => {
    render(<KanbanBoard onLogout={() => {}} />);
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
  });

  it("does not save a card with an empty title", async () => {
    render(<KanbanBoard onLogout={() => {}} />);
    await userEvent.click(
      screen.getByRole("button", { name: "Edit Align roadmap themes" })
    );
    await userEvent.clear(screen.getByLabelText("Edit title"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByLabelText("Edit title")).toBeInTheDocument();
  });
});
