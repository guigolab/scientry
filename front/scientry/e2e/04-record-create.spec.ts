import { expect, test } from "@playwright/test"
import { describeE2E, fixtures, loginAs, skipOrFail } from "./helpers"

describeE2E("Flow 4 — Record create", () => {
  test("admin can open new-record action on records page", async ({ page }) => {
    skipOrFail(!fixtures.projectId || !fixtures.modelName, "Set E2E_PROJECT_ID and E2E_MODEL_NAME")
    await loginAs(page, "admin")
    await page.goto(
      `/projects/${fixtures.projectId}/models/${fixtures.modelName}/records?action=new-record`
    )
    await expect(
      page.getByRole("dialog").or(page.getByText(/new record|create record/i).first())
    ).toBeVisible({ timeout: 15_000 })
  })
})
