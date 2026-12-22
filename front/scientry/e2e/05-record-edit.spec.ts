import { expect, test } from "@playwright/test"
import { describeE2E, fixtures, loginAs, skipOrFail } from "./helpers"

describeE2E("Flow 5 — Record edit", () => {
  test("admin can open a record row for edit when data exists", async ({
    page,
  }) => {
    skipOrFail(!fixtures.projectId || !fixtures.modelName, "Set E2E_PROJECT_ID and E2E_MODEL_NAME")
    await loginAs(page, "admin")
    await page.goto(
      `/projects/${fixtures.projectId}/models/${fixtures.modelName}/records`
    )
    const row = page.locator("table tbody tr").first()
    skipOrFail((await row.count()) === 0, "No records seeded for edit flow")
    await row.click()
    await expect(
      page.getByRole("dialog").or(page.getByText(/edit record|save/i).first())
    ).toBeVisible({ timeout: 15_000 })
  })
})
