import { expect, test } from "@playwright/test"
import { describeE2E, loginAs, skipOrFail } from "./helpers"

describeE2E("Flow 9 — User admin", () => {
  test("admin can open /admin/users", async ({ page }) => {
    await loginAs(page, "admin")
    await page.goto("/admin/users")
    await expect(page.getByText(/users/i).first()).toBeVisible()
    await expect(
      page.getByRole("button", { name: /new user|add user|create/i }).first()
    ).toBeVisible()
  })
})

describeE2E("Role matrix — researcher write gating", () => {
  test("researcher has no QuickActions New menu on a model page", async ({
    page,
  }) => {
    const projectId = process.env.E2E_PROJECT_ID
    const modelName = process.env.E2E_MODEL_NAME
    skipOrFail(!projectId || !modelName, "Set E2E_PROJECT_ID and E2E_MODEL_NAME")
    skipOrFail(
      !process.env.E2E_RESEARCHER_USER || !process.env.E2E_RESEARCHER_PASSWORD,
      "Set E2E_RESEARCHER_USER / E2E_RESEARCHER_PASSWORD"
    )

    await loginAs(page, "researcher")
    await page.goto(`/projects/${projectId}/models/${modelName}/records`)
    await expect(page.getByRole("button", { name: /^new$/i })).toHaveCount(0)
  })
})
