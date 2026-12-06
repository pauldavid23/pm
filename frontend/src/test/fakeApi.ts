import type { ChatMessage, ChatReply } from "@/lib/api";
import { initialData, type BoardData } from "@/lib/kanban";

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

// Minimal in-memory fake of the backend API, installed as global fetch
export const installFakeApi = ({ signedIn = false, board = initialData } = {}) => {
  const api = {
    signedIn,
    board: structuredClone(board) as BoardData,
    saves: [] as BoardData[],
    chatRequests: [] as { message: string; history: ChatMessage[] }[],
    chatReply: { message: "Hello!", board: null } as ChatReply,
    chatStatus: 200,
    // replace with an unresolved promise to hold the chat reply
    chatGate: Promise.resolve(),
  };

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (url === "/api/login") {
        const { username, password } = JSON.parse(init!.body as string);
        api.signedIn = username === "user" && password === "password";
        return api.signedIn ? json(200, { username }) : json(401, {});
      }
      if (url === "/api/logout") {
        api.signedIn = false;
        return json(200, { ok: true });
      }
      if (!api.signedIn) {
        return json(401, {});
      }
      if (url === "/api/me") {
        return json(200, { username: "user" });
      }
      if (url === "/api/board" && method === "GET") {
        return json(200, api.board);
      }
      if (url === "/api/board" && method === "PUT") {
        api.board = JSON.parse(init!.body as string);
        api.saves.push(api.board);
        return json(200, api.board);
      }
      if (url === "/api/chat" && method === "POST") {
        api.chatRequests.push(JSON.parse(init!.body as string));
        await api.chatGate;
        if (api.chatStatus === 200 && api.chatReply.board) {
          api.board = api.chatReply.board;
        }
        return json(api.chatStatus, api.chatReply);
      }
      throw new Error(`Unexpected fetch: ${method} ${url}`);
    })
  );

  return api;
};
