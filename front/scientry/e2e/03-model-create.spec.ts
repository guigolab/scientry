import { expect, test } from "@playwright/test"
import { describeE2E, fixtures, loginAs, skipOrFail } from "./helpers"

describeE2E("Flow 3 — Model create", () => {
  test("admin can open new-model action on a project", async ({ page }) => {
    skipOrFail(!fixtures.projectId, "Set E2E_PROJECT_ID")
    await loginAs(page, "admin")
    await page.goto(`/projects/${fixtures.projectId}?action=new-model`)
    await expect(
      page.getByRole("dialog").or(page.getByText(/new model|model name/i).first())
    ).toBeVisible({ timeout: 15_000 })
  })
})
