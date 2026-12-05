# Frontend

Next.js 16 (App Router) + React 19 + Tailwind CSS 4 single-board Kanban. Built as a static export (`output: "export"` in `next.config.ts`) and served by the FastAPI backend at `/` (see root `Dockerfile`). Board state is still in memory and resets on reload.

## Structure

- `src/app/layout.tsx` - root layout, loads fonts (Space Grotesk display, Manrope body) and `globals.css`.
- `src/app/page.tsx` - client page: checks `/api/me`, shows `LoginForm` when signed out, `KanbanBoard` when signed in.
- `src/lib/api.ts` - backend calls (`getMe`, `login`, `logout`).
- `src/app/globals.css` - Tailwind import and CSS variables for the color scheme (`--accent-yellow`, `--primary-blue`, `--secondary-purple`, `--navy-dark`, `--gray-text`, plus surface/stroke/shadow).
- `src/lib/kanban.ts` - types (`Card`, `Column`, `BoardData`), `initialData` (5 columns, 8 cards), `moveCard` (pure reorder/move logic for drag and drop), `createId`.
- `src/components/KanbanBoard.tsx` - client component owning board state; handles drag (dnd-kit `DndContext`, `DragOverlay`), column rename, add, edit and delete card; header has a Log out button (`onLogout` prop).
- `src/components/KanbanColumn.tsx` - droppable column with editable title input, sortable card list, `NewCardForm`.
- `src/components/KanbanCard.tsx` - sortable card with Edit (inline title/details form; drag disabled while editing) and Remove buttons.
- `src/components/KanbanCardPreview.tsx` - card rendered in the drag overlay.
- `src/components/LoginForm.tsx` - username/password form; shows an error on bad credentials.
- `src/components/NewCardForm.tsx` - toggleable add-card form (title required, details optional).

## Data shape

```ts
BoardData = { columns: { id, title, cardIds: string[] }[], cards: Record<string, { id, title, details }> }
```

Column order is the array order; card order within a column is `cardIds` order.

## Tests

- Unit (Vitest + Testing Library, jsdom): `src/**/*.test.ts(x)`; run `npm test`.
- E2E (Playwright, Chromium): `tests/*.spec.ts`; run `npm run test:e2e` against the running container (http://localhost:8000; override with `BASE_URL`). Start it first with `scripts/start`.
- Cards have `role="button"` from dnd-kit and an accessible name that includes their child button labels, so use `exact: true` when locating buttons by name.
- Next.js renders an empty `role="alert"` route announcer, so locate error messages by text, not by the alert role.
- E2E tests sign in via `tests/helpers.ts`; page tests (`src/app/page.test.tsx`) stub `fetch` with a small fake of the auth API.

## Known gaps

- No persistence (board state is in memory).
