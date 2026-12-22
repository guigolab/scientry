import { expect, test } from "@playwright/test"
import { describeE2E, fixtures, loginAs, skipOrFail } from "./helpers"

describeE2E("Flow 8 — File upload", () => {
  test("admin can open protocol upload page", async ({ page }) => {
    skipOrFail(!fixtures.projectId || !fixtures.modelName, "Set E2E_PROJECT_ID and E2E_MODEL_NAME")
    await loginAs(page, "admin")
    await page.goto(
      `/projects/${fixtures.projectId}/models/${fixtures.modelName}/upload/protocols`
    )
    await expect(
      page.getByText(/upload|protocol|drop|choose file/i).first()
    ).toBeVisible({ timeout: 15_000 })
  })
})
