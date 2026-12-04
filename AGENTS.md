# Repository Guidelines

## Project Structure & Module Organization

TOYVERSE is a TypeScript/Next.js monorepo with three workspaces:
- `apps/customer` (`@toyverse/customer`): Customer Storefront running on `http://localhost:3000`.
- `apps/admin` (`@toyverse/admin`): Admin Portal & Backend API running on `http://localhost:3001`, backed by PostgreSQL at `127.0.0.1:5433/toyverse` (`apps/admin/prisma/`).
- `packages/contracts` (`@toyverse/contracts`): Shared TypeScript contracts between Customer and Admin/API.
- `src/data/data.json`: Read-only catalog source (do not overwrite).
- `public/`: Static images and brand assets.
- `exports/postgresql/`: Local Excel exports (gitignored).

## Build, Test, and Development Commands

Run from repository root (use `npm.cmd` in Windows PowerShell):
- `npm.cmd run dev` — Start Customer Storefront (`3000`)
- `npm.cmd run dev:admin` — Start Admin Portal & Backend API (`3001`)
- `npm.cmd run typecheck` — TypeScript check across all 3 workspaces
- `npm.cmd run build` — Production build across all 3 workspaces
- `npm.cmd run db:sync-and-export` — Sync catalog fields and export PostgreSQL snapshot to `.xlsx`
- `npm.cmd run db:export-xlsx` — Export PostgreSQL snapshot to `.xlsx` without syncing

## Domain & Security Invariants

- Currency is VND; standard shipping is `30.000₫`, free from `999.000₫` (never `499K`).
- No 30-day return promise, no Pre-order flow, and never infer unit cost from selling price.
- Orders require confirmed FIFO lots (`sourceDocumentReference` not starting with `SAMPLE-`, `costConfirmedAt` set); order status and payment reconciliation (COD / VietQR manual reconciliation) are strictly independent.
- Passwords require a minimum of 8 characters; required form fields must display `*`.
- Never commit `.env`, `.env.*`, passwords, session tokens, or files under `exports/`.
