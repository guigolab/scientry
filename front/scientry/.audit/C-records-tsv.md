# Workstream C — Records core + TSV (Phases 4–5) + Phase 10 filter/a11y (records-touching)

**Audit date:** 2026-08-16  
**Auditor role:** Adversarial re-verification (read-only; code + backend helpers, not prior self-reports)  
**Sources:** `NEXTJS_MIGRATION_MASTER_PLAN.md` Phase 4–5, D-13→D-18 / D-22 / D-23, §22.4; implementation under `front/scientry/`  
**Method:** Cite live `file:line`. Treat checklist green as a hypothesis until confirmed. Do not edit the master plan.

**Legend:** 🟢 met · 🟡 residual / stretch / partial · 🔴 fail · ⚫ dropped with recorded reason

---

## Executive verdict

**Phases 4–5 acceptance criteria are met.** Records create/validate/delete/bulk-delete, table scale (server paging + in-page TanStack Virtual), frozen columns, TSV import wizard (incl. ref-column gate + SKIP/UPDATE + progress + result parse), and TSV export (chain fields + apply filters) are present and wired to real API helpers.

Phase 10 pieces that touch records (D-22/D-23, URL-synced filters, empty states, `aria-sort`, `FieldLabel`/`humanizeKey`, phone guards) are also present.

Residuals are polish/stretch only — none block a Phase 4–5 “done” call:
1. URL filter sync is shareable + reload-safe, but not bidirectional on browser back/forward without remount.
2. TSV “progress” is **upload-byte** progress (XHR), not server row-processing progress after the body is received.
3. `getColumnValues` / other TSV utils exist but are unused by the Next model form (Vue used `getColumnValues` to fill select choices) — Phase 5 scope note, not an import/export acceptance failure.

Prior repo audit (`NEXTJS_MIGRATION_AUDIT_REPORT.md` Phase 4) claimed TanStack Virtual was **not** built; that claim is **stale**. Virtualization is live (`records/page.tsx` + `@tanstack/react-virtual`).

---

## Data-logic items (D-13 → D-18, D-22, D-23)

| ID | Item | Status | Evidence |
|---|---|---|---|
| D-13 | `getRelatedRecords` | 🟢 | `lib/api.ts:471-485` — GET `.../records/{id}/related_records`; comment explicitly avoids POST quirk #5 |
| D-14 | `deleteRecords` (bulk) | 🟢 | `lib/api.ts:488-494`; UI Level-3 typed confirm `bulk-delete-records-modal.tsx:50-50,89-99` |
| D-15 | `getModelFieldStats` | 🟢 | Correct path `lib/api.ts:239-256`; filter pickers merge stats + choices `records/page.tsx:591-626` |
| D-16 | `getRecordStats` arbitrary filters | ⚫ | Implemented `lib/api.ts` (~214–230); charts/filters use `getModelFieldStats`. Unused surface, not a records AC |
| D-17 | `downloadRecordsTsv` | 🟢 | `lib/api.ts:588-635` — `format=tsv`, `fields=`, blob → `{modelName}_report.tsv` |
| D-18 | `uploadRecordsTsv` | 🟢 | `lib/api.ts:517-578` — multipart `file`/`map`/`referenceFields`/`behaviour`, XHR + `onProgress`, 1h timeout |
| D-22 | Case-insensitive filter ops in UI | 🟢 | Defaults + full string op set `lib/filter-operators.ts:10-32`; UI `records/page.tsx:943-947`; global search uses `__icontains` `298-302` |
| D-23 | List ops `nin` / `all` | 🟢 | UI `listQueryOperators` `filter-operators.ts:44-50`, `records/page.tsx:968-972`; URL/API join `records-filter-url.ts:70-74,118-124`; backend split `server/helpers/data.py:79-92` |

---

## Phase 4 — Acceptance criteria

| Criterion (master plan) | Status | Evidence |
|---|---|---|
| Create record with all field types, validation, reference selection | 🟢 | Sheet + RHF/zod `record-form-sheet.tsx:4-6,55-130,185-188`; text/number/date/select/multi `309+`; `ReferenceRecordSelect` `274-285` / `reference-record-select.tsx:28-47` (paged `getRecords` search — allowed alternative to `stats/reference_id`) |
| Regex / required block submit with clear message | 🟢 | Required `fieldZodSchema` `59-64`; regex `99-112`; date ISO `77-85`; errors rendered under fields |
| Deleting parent states how many children removed | 🟢 | `getRelatedRecords` + totals `records/page.tsx:718-735`; copy `record-delete-modal.tsx:77-81`. Same pattern in edit modal `records-edit-modal.tsx:285+,596` |
| Table responsive on 50k+ model | 🟢 | Server `offset`/`limit` + page-size `[25,50,100,500]` + jump-to-page `records/page.tsx:120,758-775,1407-1456`; in-page virtualizer when `records.length > 30` `125-128,674-682`. Hybrid paging + windowing (plan §24 #3 allows classic paging; virtualization exceeds minimum) |
| Every mutation toasts + refreshes table | 🟢 | `notify.success` / `notify.error` on create/update `record-form-sheet.tsx:227-236`; delete `744-747`; bulk `751-755`; import `247-250`; `refreshAfterMutation` → `fetchRecords` + SWR lookup mutate `342-345` |

### Phase 4 scope checklist (beyond ACs)

| Scope item | Status | Evidence |
|---|---|---|
| Live `item_id` preview (+ advisory note) | 🟢 | `previewItemId` `record-form-sheet.tsx:150-162,294-306`; toast surfaces server message which includes `item_id` (`records_service.py:159`) |
| Record delete replaces dead button / `window.confirm` | 🟢 | `RecordDeleteModal`; edit-modal unsaved exit uses `AlertDialog` state `records-edit-modal.tsx:306-320` (no `window.confirm`) |
| Bulk delete-all typed confirmation | 🟢 | `bulk-delete-records-modal.tsx:50,89-99` |
| Reference-ID filter autocomplete | 🟢 | `records/page.tsx:920-930` |
| Frozen reference + id-format columns | 🟢 | `628-638,1188-1219,1299+` sticky left + header |
| Field stats → filter value pickers | 🟢 | `591-626` |

---

## Phase 5 — Acceptance criteria

| Criterion (master plan) | Status | Evidence |
|---|---|---|
| 10k-row import shows real progress + Created/Skipped/Updated | 🟢 / 🟡 | Progress bar wired to XHR upload `uploadRecordsTsv` `lib/api.ts:544-549` + UI `tsv-import-sheet.tsx:330-336`; result parse `66-69,307-325`. **🟡:** progress is bytes-uploaded, not server-side row processing after upload completes — still meets “progress bar” scope; stretch interpretation of “real progress” for long server work is partial |
| `UPDATE` updates matching records | 🟢 | Behaviour step `107,466-486`; sent as multipart `243`; backend `upload_service.py` UPDATE path |
| Model with `reference_model` refuses import until reference columns chosen | 🟢 | Steps include `reference` when `hasReference` `94-99`; `canProceed("reference")` requires `referenceFields.length > 0` `218-221`; submit guard `229` |
| Export with filters → filtered rows + selected columns incl. reference-chain | 🟢 | Apply-filters toggle `tsv-export-modal.tsx:318-326,171-174`; `filterParams` from records page passed as `activeFilters`; dot-notation paths `157-165`; `downloadRecordsTsv` forwards filters `597-602` |

### Phase 5 scope checklist

| Scope item | Status | Evidence |
|---|---|---|
| Multi-step wizard: file → map → ref → behaviour → preflight → upload | 🟢 | `tsv-import-sheet.tsx:53,78-81,94-99` |
| Auto-map exact then case-insensitive partial | 🟢 | `tsv-utils.ts:98-135` |
| Pre-flight warn unmapped required + regex sample | 🟢 | Missing required blocks Upload `524-533,568`; sample regex/choices warnings `165-216,540-551` (warn-only, as scoped) |
| TSV utils port | 🟡 | `readTsvHeader` / `autoMatchColumns` used by import; `getColumnValues`/`parseTSV`/`generateTSV`/`validateTSVHeaders` exported but **unused** in Next. Vue model form fills select `choices` via `getColumnValues` (`client/.../ModelFormSidebar.vue`); Next `model-form-sidebar.tsx:190-214` only imports headers as field keys. Not an import/export AC fail; Phase 5 scope item 5 incomplete |

---

## Phase 10 — Records-touching filter / a11y / UX

| Item | Status | Evidence |
|---|---|---|
| §22.4 typed filter builder | 🟢 | Text / select / number / date / reference panels `records/page.tsx:917-1048` |
| Case-insensitive default + exact option (D-22) | 🟢 | `DEFAULT_TEXT_OPERATOR = "icontains"`; case-sensitive ops labeled in `stringQueryOperators` |
| `nin` / `all` (D-23) | 🟢 | See data-logic table |
| Editable filter chips (not only removable) | 🟢 | `editFilterChip` `458-485`; chip edit button `1095-1114` with `aria-label` |
| URL-synchronised filter state | 🟢 / 🟡 | Parse on mount `137,185-189`; write-back `261-288` via `buildRecordsSearchParams`. **🟡:** no `searchParams → state` rehydrate on browser history navigation without remount — share + reload work; back/forward may desync until remount |
| Empty states (no data / no results / no permission) | 🟢 | `1141-1173` |
| `aria-sort` on sortable headers | 🟢 | Frozen / scrollable / created `1194-1258` |
| Filter chip / icon buttons have accessible names | 🟢 | Edit/remove chips `1101,1110`; sort buttons `1206,1239`; keyword search `1129` |
| `FieldLabel` + `humanizeKey` | 🟢 | `field-label.tsx:20-55`; `humanize.ts:5-16`; table headers `1211,1241`; form `317` |
| Phone guard on records table | 🟢 | `isPhone` → EmptyState `1175-1182`; breakpoints `use-breakpoints.ts:26-27,46` (`width < 768`) |
| Phone guard on TSV import | 🟢 | `tsv-import-sheet.tsx:92,269-277` |

---

## Feature matrix vs historical Part II §6.6 (adversarial delta)

Master-plan Part II still lists many 🔴/🟡 rows for Next records; **code has moved on**. Current status:

| Feature | Current | Notes |
|---|---|---|
| Typed filters + chips + clear | 🟢 | |
| Global search debounce | 🟢 | 400ms `records/page.tsx:190` |
| Reference-ID autocomplete | 🟢 | Was plain text; now `ReferenceRecordSelect` |
| Frozen columns | 🟢 | |
| Virtual scrolling / scale | 🟢 | Page window + TanStack Virtual (stale audit said 🟡/missing) |
| Add record form | 🟢 | |
| Delete + related count | 🟢 | |
| Bulk delete | 🟢 | |
| TSV import / export | 🟢 | |
| Permission / archived gating | 🟢 | `Gated` on write actions `796-851` |

---

## Risks / adversarial notes (non-blocking)

1. **Upload progress ≠ processing progress** for large TSV after XHR completes — UI can sit at 100% while Flask processes rows.
2. **URL history**: one-way sync after mount; deep-link/share/reload OK.
3. **Model-form select-from-TSV-column** not ported (`getColumnValues` dead) — adjacent to Phase 5 utilities, outside records import AC.
4. **E2E coverage is shallow** for this workstream (`e2e/04-record-create.spec.ts`, `06-tsv-import.spec.ts`, `07-tsv-export.spec.ts` mainly open deep-links). Runtime 10k-row / UPDATE / export-filter equivalence not proven in automation here.
5. **Related-count message** aggregates totals across child models into one number and lists model names (`record-delete-modal.tsx:77-81`) — matches plan wording; not per-model breakdown.

---

## Verdict summary

| Phase / slice | Verdict |
|---|---|
| Phase 4 Records core | 🟢 **Pass** |
| Phase 5 TSV | 🟢 **Pass** (🟡 progress semantics + unused utils) |
| Phase 10 records filter/a11y | 🟢 **Pass** (🟡 URL back/forward) |
| Blocking defects found | **None** |

**Workstream C recommendation:** Treat Phases 4–5 as complete for cutover. Track residuals as optional polish (URL bidirectional sync, processing-phase TSV progress, wire `getColumnValues` into model form select import if Vue parity for that sub-feature is desired).
