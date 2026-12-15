# NextStep

A calm, responsive productivity workspace for turning big goals into manageable next steps.

## Run locally (Replit or a local machine)

- Node.js 20 or newer
- `npm install`
- `npm run dev` (Vite listens on `0.0.0.0`)
- `npm run build` to create the static production bundle in `dist/`
- `npm run preview` to serve the production build

In Replit, use the Node.js template and run `npm run dev`. The Vite development server binds to all interfaces for the Replit preview.

## What's implemented

- Responsive overview dashboard with today's focus, upcoming steps, project progress, and task completion.
- Create projects and tasks; set task date and priority; complete/reopen tasks; delete projects (and their associated tasks).
- Planner views for today, tomorrow, this week, later, and overdue tasks.
- Progress summary, a seven-day completion chart, and transparent milestone counts.
- Search across task titles and project names, light/dark mode, and browser-local persistence.
- Goal-to-steps planning uses a built-in, rules-based template. The app does **not** connect to an AI model or claim that generated steps are AI-generated.

## Data, security, and deployment boundary

This initial implementation stores workspace state in the current browser's `localStorage`. There is no server, shared database, account system, or authentication, so data is not synced across browsers or users. Do not enter sensitive information. A real AI integration, authentication, and shared database require a trusted backend and configured provider credentials; no API key is included in client code. The Vite build can be deployed as a static site, but a production multi-user service needs that backend layer.
