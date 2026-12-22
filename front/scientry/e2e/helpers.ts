/**
 * Shared E2E helpers. All flows skip unless `E2E_BASE_URL` is set so CI/local
 * sandboxes without a running stack stay green via unit/contract tests alone.
 */

import { expect, type Page, test } from "@playwright/test"

export const E2E_ENABLED = Boolean(process.env.E2E_BASE_URL)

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
}

/** Skip the whole describe when the live stack is not configured. */
export function describeE2E(
  title: string,
  build: () => void
): void {
  test.describe(title, () => {
    test.skip(!E2E_ENABLED, "Set E2E_BASE_URL (and credentials) to run Playwright flows")
    build()
  })
}

export async function loginAs(
  page: Page,
  role: keyof typeof creds = "admin"
): Promise<void> {
  const { name, password } = creds[role]
  test.skip(!name || !password, `Missing credentials for role ${role}`)

  await page.goto("/login")
  await page.getByLabel(/name|username/i).fill(name)
  await page.getByLabel(/password/i).fill(password)
  await page.getByRole("button", { name: /sign in|log in/i }).click()
  await expect(page).not.toHaveURL(/\/login/)
}
