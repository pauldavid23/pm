import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChatWidget } from "@/components/ChatWidget";
import { initialData } from "@/lib/kanban";
import { installFakeApi } from "@/test/fakeApi";

const openAssistant = () =>
  userEvent.click(screen.getByRole("button", { name: /^AI Assistant/ }));

const renderWidget = async () => {
  const api = installFakeApi({ signedIn: true });
  const onBoardUpdate = vi.fn();
  render(<ChatWidget onBoardUpdate={onBoardUpdate} />);
  await openAssistant();
  return { api, onBoardUpdate };
};

const sendMessage = async (text: string) => {
  await userEvent.type(screen.getByLabelText("Message"), text);
  await userEvent.click(screen.getByRole("button", { name: "Send" }));
};

describe("ChatWidget", () => {
  it("sends a message and shows the reply", async () => {
    const { api } = await renderWidget();
    api.chatReply = { message: "You have 8 cards.", board: null };
    await sendMessage("How many cards?");

    expect(screen.getByTestId("chat-user")).toHaveTextContent("How many cards?");
    expect(await screen.findByText("You have 8 cards.")).toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toHaveValue("");
    expect(api.chatRequests).toEqual([{ message: "How many cards?", history: [] }]);
  });

  it("sends the conversation history with follow-up messages", async () => {
    const { api } = await renderWidget();
    api.chatReply = { message: "First answer", board: null };
    await sendMessage("First question");
    await screen.findByText("First answer");

    api.chatReply = { message: "Second answer", board: null };
    await sendMessage("Second question");
    await screen.findByText("Second answer");

    expect(api.chatRequests[1]).toEqual({
      message: "Second question",
      history: [
        { role: "user", content: "First question" },
        { role: "assistant", content: "First answer" },
      ],
    });
  });

  it("sends with Enter and adds a new line with Shift+Enter", async () => {
    const { api } = await renderWidget();
    const input = screen.getByLabelText("Message");
    await userEvent.type(input, "line one{Shift>}{Enter}{/Shift}line two");
    expect(input).toHaveValue("line one\nline two");
    expect(api.chatRequests).toHaveLength(0);

    await userEvent.type(input, "{Enter}");
    expect(api.chatRequests[0].message).toBe("line one\nline two");
  });

  it("does not send an empty message", async () => {
    const { api } = await renderWidget();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Message"), "   {Enter}");
    expect(api.chatRequests).toHaveLength(0);
  });

  it("shows a thinking indicator and blocks sending while waiting", async () => {
    const { api } = await renderWidget();
    let release = () => {};
    api.chatGate = new Promise<void>((resolve) => (release = resolve));
    await sendMessage("Slow question");

    expect(screen.getByRole("status", { name: "Thinking" })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Message"), "Another");
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();

    release();
    expect(await screen.findByTestId("chat-assistant")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(api.chatRequests).toHaveLength(1);
  });

  it("types the reply out gradually, then shows the suggestions", async () => {
    const { api } = await renderWidget();
    const message = "This reply is long enough to take a moment to type out.";
    api.chatReply = { message, board: null };
    await sendMessage("Hi");

    const reply = await screen.findByTestId("chat-assistant");
    const partial = reply.textContent!;
    expect(partial.length).toBeLessThan(message.length);
    expect(message.startsWith(partial)).toBe(true);
    expect(screen.queryByText("Try asking")).not.toBeInTheDocument();

    expect(await screen.findByText("Try asking", {}, { timeout: 4000 })).toBeInTheDocument();
    expect(reply).toHaveTextContent(message);
  });

  it("passes an updated board to onBoardUpdate", async () => {
    const { api, onBoardUpdate } = await renderWidget();
    const board = structuredClone(initialData);
    board.cards["card-1"].title = "Changed by AI";
    api.chatReply = { message: "Updated.", board };
    await sendMessage("Rename card 1");

    await screen.findByText("Updated.");
    expect(onBoardUpdate).toHaveBeenCalledWith(board);
  });

  it("does not call onBoardUpdate for a message-only reply", async () => {
    const { onBoardUpdate } = await renderWidget();
    await sendMessage("Hi");
    await screen.findByText("Hello!");
    expect(onBoardUpdate).not.toHaveBeenCalled();
  });

  it("shows an error when the request fails", async () => {
    const { api } = await renderWidget();
    api.chatStatus = 500;
    await sendMessage("Hi");
    expect(
      await screen.findByText("Something went wrong. Please try again.")
    ).toBeInTheDocument();
    expect(screen.queryByTestId("chat-assistant")).not.toBeInTheDocument();
  });

  it("sends a clicked suggestion and brings the suggestions back after the reply", async () => {
    const { api } = await renderWidget();
    let release = () => {};
    api.chatGate = new Promise<void>((resolve) => (release = resolve));
    const question = { name: "What is in progress right now?" };
    await userEvent.click(screen.getByRole("button", question));
    expect(api.chatRequests[0].message).toBe(question.name);
    expect(screen.queryByText("Try asking")).not.toBeInTheDocument();

    release();
    const reply = await screen.findByTestId("chat-assistant");
    const suggestion = await screen.findByRole("button", question);
    expect(
      reply.compareDocumentPosition(suggestion) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    await userEvent.click(suggestion);
    expect(api.chatRequests).toHaveLength(2);
  });

  it("stays read after a page refresh", async () => {
    await renderWidget();
    cleanup();
    render(<ChatWidget onBoardUpdate={vi.fn()} />);
    expect(screen.getByRole("button", { name: "AI Assistant" })).toBeInTheDocument();
    expect(screen.queryByTestId("chat-unread")).not.toBeInTheDocument();
  });

  it("starts closed and opens from the AI Assistant button", async () => {
    installFakeApi({ signedIn: true });
    render(<ChatWidget onBoardUpdate={vi.fn()} />);
    expect(screen.queryByLabelText("Message")).not.toBeInTheDocument();
    await openAssistant();
    expect(screen.getByLabelText("Message")).toBeInTheDocument();
  });

  it("shows an unread badge until the chat is first opened", async () => {
    installFakeApi({ signedIn: true });
    render(<ChatWidget onBoardUpdate={vi.fn()} />);
    expect(screen.getByTestId("chat-unread")).toHaveTextContent("1");
    expect(
      screen.getByRole("button", { name: "AI Assistant, 1 unread message" })
    ).toBeInTheDocument();

    await openAssistant();
    expect(screen.getByText("Hi, how may I help you?")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(screen.getByRole("button", { name: "AI Assistant" })).toBeInTheDocument();
    expect(screen.queryByTestId("chat-unread")).not.toBeInTheDocument();
  });

  it("keeps the conversation when hidden and reopened", async () => {
    await renderWidget();
    await sendMessage("Hi");
    await screen.findByText("Hello!");

    await userEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(screen.queryByLabelText("Message")).not.toBeInTheDocument();
    await openAssistant();
    expect(screen.getByTestId("chat-user")).toHaveTextContent("Hi");
    expect(screen.getByTestId("chat-assistant")).toHaveTextContent("Hello!");
  });
});
