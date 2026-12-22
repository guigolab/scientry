import { expect, test } from "@playwright/test"
import { describeE2E, loginAs } from "./helpers"

describeE2E("Flow 2 — Project create", () => {
  test("admin opens /projects/new and can submit a unique project", async ({
    page,
  }) => {
    await loginAs(page, "admin")
    const suffix = Date.now().toString(36)
    await page.goto("/projects/new")
    await page.getByLabel("Project Name").fill(`e2e_${suffix}`)
    await page.getByLabel("Project Version").fill("1")
    // a project needs at least one model
    await page.getByRole("button", { name: "Add Your First Model" }).click()
    const sheet = page.getByRole("dialog")
    await sheet.getByLabel("Model Name").fill("sample")
    await sheet.getByRole("button", { name: "Add", exact: true }).click()
    await sheet.getByLabel("Attribute Name").fill("label")
    await sheet.getByRole("checkbox", { name: "label", exact: true }).click()
    await sheet.getByRole("button", { name: /(add|save|create) model/i }).click()
    await expect(sheet).toBeHidden()
    await page.getByRole("button", { name: "Create Project" }).click()
    // creating a project lands on the project list
    await expect(page).toHaveURL(/\/projects$/, { timeout: 30_000 })
    await expect(page.getByText(`e2e_${suffix}`).first()).toBeVisible()
  })
})
