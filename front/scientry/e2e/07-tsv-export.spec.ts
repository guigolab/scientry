import { expect, test } from "@playwright/test"
import { describeE2E, fixtures, loginAs, skipOrFail } from "./helpers"

describeE2E("Flow 7 — TSV export", () => {
  test("admin sees export control on records toolbar", async ({ page }) => {
    skipOrFail(!fixtures.projectId || !fixtures.modelName, "Set E2E_PROJECT_ID and E2E_MODEL_NAME")
    await loginAs(page, "admin")
    await page.goto(
      `/projects/${fixtures.projectId}/models/${fixtures.modelName}/records`
    )
    await expect(
      page.getByRole("button", { name: /export/i }).first()
    ).toBeVisible({ timeout: 15_000 })
  })
})
