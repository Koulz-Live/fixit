# Fixit Platform

Fixit is a governed, multi-tenant furniture-care marketplace and artisan operating platform for repair, assembly and fitted installation.

Clients can submit guided photos of furniture, purchased kitchen or bedroom units and the surrounding room. An OpenAI language model drafts a structured work card, a site checklist and an unpriced bill of materials. An artisan must physically validate measurements, parts, substrate, services, fixings, scope, safety and price before sending the client an official quotation. Accepted work flows through evidence milestones, invoicing, double-entry accounting and exportable management reports.

## Technology

- React 19 and TypeScript
- Vite 7
- React Router
- Axios
- Supabase Authentication and PostgreSQL with row-level security
- Node.js Vercel Functions
- Vercel hosting
- OpenAI Responses API (server-side integration boundary)

## Local development

Copy `.env.example` to `.env.local`, provide the Supabase publishable key, then run:

```bash
pnpm install
pnpm dev
```

The browser application runs through Vite. In deployed environments, requests under `/api/*` are handled by authenticated Vercel Node functions.

## Build

```bash
pnpm build
```

The build type-checks the React application and Node API functions before producing the static application in `dist/`.

GitHub runs the same build, the sample-data test and a package check on every pull request (`.github/workflows/checks.yml`).

## Backups

See [ops/backup](ops/backup/README.md) for the encrypted export and the restore test.

## Supabase

The database baseline is stored in `supabase/migrations/202608040001_fixit_platform.sql`. Apply it to project `uxzqadvbywtzbmsbmugb` with the Supabase CLI or dashboard before using authenticated workspaces.

Required Vercel environment variables are documented in `.env.example`. `OPENAI_API_KEY` is server-only and must never use the `VITE_` prefix.
