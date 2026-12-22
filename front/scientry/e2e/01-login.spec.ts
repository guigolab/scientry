import { expect, test } from "@playwright/test"
import { describeE2E, loginAs } from "./helpers"

describeE2E("Flow 1 — Login", () => {
  test("admin can sign in and land on the dashboard", async ({ page }) => {
    await loginAs(page, "admin")
    await expect(page).toHaveURL(/\/($|\?)/)
    await expect(
      page.getByText(/welcome|dashboard|projects/i).first()
    ).toBeVisible()
  })
})
