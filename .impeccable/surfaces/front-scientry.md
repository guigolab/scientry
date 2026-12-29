---
version: 1
slug: "front-scientry"
primary_target: "front/scientry"
related_targets: []
---

# Scientry app shell (all routes)

Scope: whole Next.js app in front/scientry. Mode: Operate. Build path: code-led (no image generation). Mockups first, as an interactive HTML prototype at design/prototype/, approved before any change to front/scientry.

Audience/job: data managers (entry, TSV import), project managers (schema, links), researchers (read, follow links, export), admins (users, audit). Small scale: <10 models/project, thousands of records/model. Models form a tree (one parent `reference_model` each).

Constraints: keep shadcn/Radix + Tailwind v4; light and dark first-class; nothing toy-like; role gating visible.

## Direction contract

THESIS: Every model wears a tape colour and every record carries initials and a date, like the labelling tape on a lab tube. Refuses the grey-and-blue admin of stat cards over a table, where models are interchangeable rows and links are plain text.

OWN-WORLD: Epoxy-charcoal nav rail (#1d2627) over a cool bench-white ground (#f4f5f3); dark mode moves the ground to epoxy. Eight tape colours (yellow, orange, pink, violet, blue, teal, green, white) are the model key and nothing else. Tape = condensed caps on a strip with a torn right edge. Archivo (variable width) for UI, JetBrains Mono only for IDs and figures. Three type sizes; rank by weight and caps. Field states: hollow empty, filled valid, struck invalid.

STORY: The visitor sees the project as a tree of tapes, follows a model's colour into its records, opens a record beside the table, follows reference chips up to the parent and down to children, and sees who touched what and when.

FIRST VIEWPORT: Project overview. Left: 240px epoxy rail (project switcher, workspace links, models as tape swatches with counts, admin links). Top: breadcrumb, search ⌘K, avatar. Header: project name, counts, last change by initials; actions Import TSV and New model (primary, epoxy) top right. Body: model map (tree of tape nodes, ~60%) beside the model list (tapes with records, attributes, files, last stamp).

FORM: Lab Tape, candidate 6 of 7 grounded; seed:ffb60cb61ad9af7f. Raises: fixed table columns with in-place cell flash (split-flap); three type sizes (timetable); hollow/filled/struck marks (centre-rail); tape colour as the single key across nav, chips, edges, series (zoo map); focus dims unlinked models (streaming wall).

SIGNATURE: tape unrolls (clip-path) when a model or record appears; map edges draw from parent to child; focusing a model dims non-lineage models. Motion: exponential ease-out, one orchestrated entrance per route, reduced-motion parks it.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
