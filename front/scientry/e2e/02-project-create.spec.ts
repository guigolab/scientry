import { expect, test } from "@playwright/test"
import { describeE2E, loginAs } from "./helpers"

describeE2E("Flow 2 — Project create", () => {
  test("admin opens /projects/new and can submit a unique project", async ({
    page,
  }) => {
    await loginAs(page, "admin")
    const suffix = Date.now().toString(36)
    await page.goto("/projects/new")
    await page.getByLabel(/^name$/i).fill(`e2e_${suffix}`)
    await page.getByLabel(/version/i).fill("1")
    await page.getByRole("button", { name: /create project|save|submit/i }).click()
    await expect(page).toHaveURL(/\/projects\/e2e_/, { timeout: 30_000 })
  })
})
