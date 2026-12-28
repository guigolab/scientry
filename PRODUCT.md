# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Research groups in life-science labs (e.g. CRG). Usage is evenly mixed across four roles, none dominant:

- **Data managers** enter, edit and bulk-import (TSV) records for the models assigned to them.
- **Project managers** set up projects, define models and their attributes, link models, and check data completeness.
- **Researchers** have read-only access: they find records, follow links between models, look at charts, export.
- **Admins** manage users and roles and read the audit log.

## Product Purpose

Scientry replaces error-prone lab spreadsheets with structured, validated, traceable data. A **project** contains **models** (spreadsheet-like schemas); a **model** contains **records** (rows) and has its own **attributes** (columns: input, number, select, date) plus **protocol** files and **images**. Models reference each other like foreign keys, so a record in one model can point to a record in another. Success: data goes in validated, relationships stay intact, and every change is attributable in the audit log.

## Positioning

A spreadsheet's flexibility with a database's integrity: user-defined schemas per project, typed and validated entry, cross-model references, role-scoped access and a full audit trail, self-hosted (Docker Compose, Flask + MongoDB).

## Operating Context

- Lab desktops and laptops; entry often happens in bursts, from TSV exports of instruments or older spreadsheets.
- Scale is small: under 10 models per project, a few thousand records per model.
- Projects can be archived (read-only).

## Capabilities and Constraints

- Frontend: Next.js 16 / React 19, Tailwind v4, shadcn/Radix components (must be kept), d3 + recharts, SWR, react-hook-form + zod.
- Light and dark themes are both required and first-class.
- Roles: Admin, Project Manager, Data Manager, Researcher; UI must gate actions per role.
- Features: projects CRUD/archive, model CRUD with attributes and links, records table with inline/sheet editing, TSV import/export, link (reference) upload, protocols and images per model, charts (distribution, trend), audit log with diffs, user management.

## Brand Commitments

- No institutional logo or brand asset is binding.
- Nothing toy-like or gamified: it holds research data.

## Evidence on Hand

No real customer data, testimonials or screenshots are committed. Mockups use synthetic, labelled lab data.

## Product Principles

1. Structure is visible: the project → model → record hierarchy and model-to-model links are always legible.
2. Entry is fast and safe: validation happens at the field, before save.
3. Every change is traceable to a person and a moment.
4. Each role sees what it can do, never dead buttons.
