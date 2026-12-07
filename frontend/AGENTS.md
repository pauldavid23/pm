# Frontend

Next.js 16 (App Router) + React 19 + Tailwind CSS 4 single-board Kanban. Built as a static export (`output: "export"` in `next.config.ts`) and served by the FastAPI backend at `/` (see root `Dockerfile`). The board is loaded from and saved to the backend (`/api/board`).

## Structure

- `src/app/layout.tsx` - root layout, loads fonts (Space Grotesk display, Manrope body) and `globals.css`.
- `src/app/page.tsx` - client page: checks `/api/me`, shows `LoginForm` when signed out, `KanbanBoard` when signed in.
- `src/lib/api.ts` - backend calls (`getMe`, `login`, `logout`, `getBoard`, `saveBoard`, `sendChat`).
- `src/app/globals.css` - Tailwind import and CSS variables for the color scheme (`--accent-yellow`, `--primary-blue`, `--secondary-purple`, `--navy-dark`, `--gray-text`, plus surface/stroke/shadow).
- `src/lib/kanban.ts` - types (`Card`, `Column`, `BoardData`), `initialData` (5 columns, 8 cards; used by tests, the server owns the real default board), `moveCard` (pure reorder/move logic for drag and drop), `createId`.
- `src/components/KanbanBoard.tsx` - client component owning board state. Loads the board on mount; every change goes through `update`, which sets state and queues a full-board `saveBoard` (saves run one at a time so they reach the server in order). Also handles drag (dnd-kit `DndContext`, `DragOverlay`), column rename, add, edit and delete card; header has a Log out button (`onLogout` prop).
- `src/components/ChatWidget.tsx` - floating AI chat window (bottom right, fixed position, height capped at 520px / 75vh) that opens over the board without moving it. Starts closed behind an AI Assistant button with a red "1" unread badge (for the built-in greeting; cleared on first open and remembered in localStorage across reloads, back after a new sign in). Suggested questions show after the last message whenever no reply is pending or being typed out. Bouncing dots (`.chat-dot` in `globals.css`) show while waiting, and replies are revealed gradually (`typedLength`; a visual effect only, the API does not stream); Hide closes it and the conversation is kept. Keeps the conversation in state and sends it as `history` to `/api/chat`; when a reply includes a board it calls `onBoardUpdate` (the board sets state without re-saving, since the server already saved it).
- `src/components/KanbanColumn.tsx` - droppable column with editable title input, sortable card list, `NewCardForm`.
- `src/components/KanbanCard.tsx` - sortable card; Edit (inline title/details form; drag disabled while editing) and Remove buttons sit in a row under the text.
- `src/components/KanbanCardPreview.tsx` - card rendered in the drag overlay.
- `src/components/LoginForm.tsx` - username/password form, prefilled with the test account (`user` / `password`) since the app is for testing only; shows an error on bad credentials.
- `src/components/NewCardForm.tsx` - toggleable add-card form (title required, details optional).

## Data shape

```ts
BoardData = { columns: { id, title, cardIds: string[] }[], cards: Record<string, { id, title, details }> }
```

Column order is the array order; card order within a column is `cardIds` order.

## Tests

- Unit (Vitest + Testing Library, jsdom): `src/**/*.test.ts(x)`; run `npm test`. `src/test/fakeApi.ts` installs an in-memory fake of the backend as global `fetch` (set `chatReply`, `chatStatus`, `chatGate` to control `/api/chat`).
- E2E (Playwright, Chromium): `tests/*.spec.ts`; run with `scripts/test-e2e.sh` / `scripts	est-e2e.ps1`, which start a separate test copy of the app (compose project `pm-test`, port 8001, own database volume), run Playwright against it, then remove it. Extra arguments go to Playwright. Default `baseURL` is port 8001, so never point `BASE_URL` at the real app on 8000.
- Cards have `role="button"` from dnd-kit and an accessible name that includes their child button labels, so in Playwright use `exact: true` when locating buttons by name (Testing Library string names are already exact).
- Next.js renders an empty `role="alert"` route announcer, so locate error messages by text, not by the alert role.
- E2E tests sign in via `tests/helpers.ts`, which also resets the user's saved board to the default (fine on the test copy). Tests run with one worker since they share that board. `tests/chat.spec.ts` includes one test that calls the real AI.

