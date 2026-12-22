import { expect, test } from "@playwright/test"
import { describeE2E, fixtures, loginAs, skipOrFail } from "./helpers"

describeE2E("Flow 6 — TSV import", () => {
  test("admin can open import-tsv deep link", async ({ page }) => {
    skipOrFail(!fixtures.projectId || !fixtures.modelName, "Set E2E_PROJECT_ID and E2E_MODEL_NAME")
    await loginAs(page, "admin")
    await page.goto(
      `/projects/${fixtures.projectId}/models/${fixtures.modelName}/records?action=import-tsv`
    )
    await expect(
      page.getByText(/import|tsv|column/i).first()
    ).toBeVisible({ timeout: 15_000 })
  })
})
