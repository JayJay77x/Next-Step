# NextStep

A calm, local-first productivity workspace for turning goals into manageable next steps.

## Run locally

```bash
npm install
npm run dev
```

Vite binds to `0.0.0.0`, so this also works in Replit and hosted development environments. For a production build:

```bash
npm run build
npm run preview
```

## Features

- Overview dashboard with today's focus, deadlines, projects, and completion progress.
- Create, edit, and delete projects; add tasks with a project, deadline, and priority.
- Daily task list with today/upcoming/completed filters, search, and completion controls.
- A local, deterministic goal-to-steps starter planner. It runs entirely in the browser and is not a hosted AI integration.
- Weekly progress chart and per-project completion analytics.
- Light/dark themes and responsive navigation.
- Data and theme preference persist in browser `localStorage` on this device.

## Architecture and limitations

This repository started without an application framework, backend, database, auth, or AI provider. NextStep uses React, TypeScript, and Vite with browser storage; no secrets or user data are sent to a server. Data does not sync between devices and there are no user accounts. The task breakdown produces a useful generic outline locally; it does not call an AI model. A backend, secure authentication, shared database, and configured model provider would be required for those capabilities.

## Deploy to Vercel

Import the GitHub repository in Vercel. The project uses the Vite preset, `npm run build`, and `dist` as its output directory. No environment variables are required. The Vercel project is configured for Vite with `npm run build` and `dist`. To enable deployments from this GitHub repository, connect GitHub under Vercel Login Connections and link the repository in the project's Git settings.
