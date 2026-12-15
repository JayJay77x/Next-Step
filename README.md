# NextStep

A calm, responsive productivity workspace for turning big goals into manageable next steps.

## Run locally or in Replit

- Node.js 20 or newer
- `npm install`
- `npm run dev` starts the API and Vite (preview on port 5173)
- `npm run build` builds the static frontend into `dist/`
- `npm start` serves the production build and API together on `PORT` (default 3000)

The development server binds to `0.0.0.0`; Vite proxies `/api` to the Express server. For Replit, use the Node.js template, run `npm run dev`, and expose port 5173 for development. For deployment, build and run `npm start`. Set `DATA_DIR` to persistent storage (for example, Replit's persistent disk) so the SQLite database survives redeploys. The default database path is `data/nextstep.sqlite` and is gitignored.

## Features

- Responsive overview, daily focus, upcoming deadlines, and project completion.
- Create, edit, and delete projects; create, prioritize, schedule, complete, and reopen tasks.
- Planner groupings for today, tomorrow, this week, later, and overdue tasks.
- Progress analytics, a seven-day completion chart, and milestone counts.
- Search, light/dark mode, private accounts, and server-persisted workspace data.
- Server-side AI goal breakdown when configured, with an explicitly labeled built-in template fallback otherwise.

## Accounts and data

Accounts use scrypt password hashing and opaque, HTTP-only, SameSite cookies. Each account's tasks/projects are stored separately in SQLite. Use HTTPS in production; the server sets Secure session cookies when `NODE_ENV=production`. SQLite is suitable for a small single-instance deployment. For multi-instance/high-traffic production, use managed PostgreSQL and a shared session store instead. Keep `DATA_DIR` on persistent storage and back up the SQLite database.

## AI planner configuration

The goal planner calls an OpenAI-compatible chat completions endpoint from the server only. Configure these server environment variables:

- `AI_API_KEY` (required to enable AI)
- `AI_BASE_URL` (optional; defaults to `https://api.openai.com/v1`)
- `AI_MODEL` (optional; defaults to `gpt-4o-mini`)

Without `AI_API_KEY`, the application does not pretend AI is active; it presents a clearly marked built-in starter plan. Never put provider credentials in Vite/browser environment variables or commit secrets.
