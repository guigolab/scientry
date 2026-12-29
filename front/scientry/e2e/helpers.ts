/**
 * Shared E2E helpers. All flows skip unless `E2E_BASE_URL` is set so local sandboxes
 * without a running stack stay green via unit/contract tests alone.
 *
 * CI should set `E2E_REQUIRED=1`: then a missing `E2E_BASE_URL`, credential or fixture
 * FAILS the run instead of silently skipping (see `skipOrFail`). See e2e/README.md.
 */

import { expect, type Page, test } from "@playwright/test"

export const E2E_ENABLED = Boolean(process.env.E2E_BASE_URL)
export const E2E_REQUIRED = process.env.E2E_REQUIRED === "1"

/** `test.skip(condition, reason)` locally; a hard failure when `E2E_REQUIRED=1`. */
export function skipOrFail(condition: boolean, reason: string): void {
  if (!condition) return
  if (E2E_REQUIRED) throw new Error(`E2E_REQUIRED=1 but: ${reason}`)
  test.skip(true, reason)
}

export const creds = {
  admin: {
    name: process.env.E2E_ADMIN_USER ?? "admin",
    password: process.env.E2E_ADMIN_PASSWORD ?? "",
  },
  projectManager: {
    name: process.env.E2E_PM_USER ?? "",
    password: process.env.E2E_PM_PASSWORD ?? "",
  },
  dataManager: {
    name: process.env.E2E_DM_USER ?? "",
    password: process.env.E2E_DM_PASSWORD ?? "",
  },
  researcher: {
    name: process.env.E2E_RESEARCHER_USER ?? "",
    password: process.env.E2E_RESEARCHER_PASSWORD ?? "",
  },
}

export const fixtures = {
  projectId: process.env.E2E_PROJECT_ID ?? "",
  modelName: process.env.E2E_MODEL_NAME ?? "",
  /** A second project the PM is NOT a member of; `targetUser` is a member of it. */
  otherProjectId: process.env.E2E_OTHER_PROJECT_ID ?? "",
  /** Researcher that belongs to projectId AND otherProjectId (edited by the PM in the hidden-membership test). */
  targetUser: process.env.E2E_TARGET_USER ?? "",
  /** Model in projectId with attributes `sample_id` (text, identifier) and `tags` (multi select: alpha, beta, gamma). */
  multiModelName: process.env.E2E_MULTI_MODEL_NAME ?? "",
}

/** Unique, greppable suffix for data created by a run (`e2e_` prefix). The random part keeps parallel tests apart. */
export const uniqueName = (prefix = "e2e"): string => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Skip the whole describe when the live stack is not configured. */
export function describeE2E(
  title: string,
  build: () => void
): void {
  test.describe(title, () => {
    if (E2E_REQUIRED && !E2E_ENABLED) {
      test("E2E stack is configured", () => {
        throw new Error("E2E_REQUIRED=1 but E2E_BASE_URL is not set")
      })
      return
    }
    test.skip(!E2E_ENABLED, "Set E2E_BASE_URL (and credentials) to run Playwright flows")
    build()
  })
}

export async function loginAs(
  page: Page,
  role: keyof typeof creds = "admin"
): Promise<void> {
  const { name, password } = creds[role]
  skipOrFail(!name || !password, `Missing credentials for role ${role}`)

  await page.goto("/login")
  await page.getByLabel(/name|username/i).fill(name)
  await page.getByLabel(/password/i).fill(password)
  await page.getByRole("button", { name: /sign in|log in/i }).click()
  await expect(page).not.toHaveURL(/\/login/)
}

/** Signs out through the sidebar user menu (the trigger shows the user name). */
export async function logout(page: Page, userName: string): Promise<void> {
  await page.getByRole("button", { name: new RegExp(userName, "i") }).first().click()
  await page.getByRole("menuitem", { name: /sign out/i }).click()
  await expect(page).toHaveURL(/\/login/)
}

export type Model = {
  name: string
  fields: { key: string; type: string; choices?: string[]; [option: string]: unknown }[]
  [option: string]: unknown
}

export const recordsPath = (projectId: string, model = "sample") =>
  `/projects/${encodeURIComponent(projectId)}/models/${encodeURIComponent(model)}/records`

/** Writes something through the API with the signed-in browser session (cookies + CSRF header). */
export async function post(page: Page, path: string, data: object, method = "POST"): Promise<void> {
  const csrf = (await page.context().cookies()).find((c) => c.name === "csrf_access_token")?.value ?? ""
  const r = await page.request.fetch(`/api${path}`, { method, data, headers: { "X-CSRF-TOKEN": csrf } })
  expect(r.ok(), await r.text()).toBe(true)
}

/** Creates a project with these models as the signed-in user. */
export async function addProject(page: Page, models: Model[], name = uniqueName()): Promise<string> {
  await post(page, "/projects", { name, version: "1", description: "", models })
  return `${name}_1`
}

/** Signs in as admin and creates a project with one model whose record id is the attribute `sid`. */
export async function newProject(page: Page, attributes: Model["fields"] = [], name = uniqueName(), model = "sample") {
  await loginAs(page)
  const fields = [{ key: "sid", type: "text", required: true }, ...attributes.map((a) => ({ required: false, ...a }))]
  return addProject(page, [{ name: model, description: "", fields, id_format: ["sid"] }], name)
}
