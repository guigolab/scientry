import { expect, type Page, test } from "@playwright/test"
import { creds, describeE2E, fixtures, loginAs, skipOrFail, uniqueName } from "./helpers"

/** The list shows ten users, the newest first: only the search finds an older one for sure. */
async function findUser(page: Page, name: string) {
  await page.goto("/admin/users")
  await page.getByPlaceholder("Search by name...").fill(name)
}

describeE2E("User management as project manager", () => {
  test("PM can create a data manager (and is not offered admin)", async ({ page }) => {
    await loginAs(page, "projectManager")
    await page.goto("/admin/users")
    await page.getByRole("button", { name: /add user/i }).click()
    const dialog = page.getByRole("dialog")
    await expect(dialog.getByRole("radio", { name: /data manager/i })).toBeVisible()
    await expect(dialog.getByRole("radio", { name: /researcher/i })).toBeVisible()
    await expect(dialog.getByRole("radio", { name: /^admin/i })).toHaveCount(0)

    const name = uniqueName("e2e_dm")
    await dialog.getByLabel("Username").fill(name)
    await dialog.getByLabel("Password").fill(`pw-${name}`)
    await dialog.getByRole("radio", { name: /data manager/i }).click()
    await dialog.getByRole("button", { name: /create user/i }).click()
    await expect(dialog).toBeHidden()
    await expect(page.getByRole("row", { name: new RegExp(name) })).toContainText(/data manager/i)
  })

  test("PM editing a user keeps memberships in projects the PM does not manage", async ({ page }) => {
    skipOrFail(
      !fixtures.targetUser || !fixtures.otherProjectId || !fixtures.projectId,
      "Set E2E_TARGET_USER, E2E_PROJECT_ID and E2E_OTHER_PROJECT_ID"
    )
    const row = (p: typeof page) => p.getByRole("row", { name: new RegExp(fixtures.targetUser) })

    await loginAs(page, "projectManager")
    await findUser(page, fixtures.targetUser)
    await page.getByRole("button", { name: `Edit user ${fixtures.targetUser}` }).click()
    const dialog = page.getByRole("dialog")
    // The PM only sees their own project; toggle it off and on to make the form dirty, then save.
    const own = dialog.getByRole("checkbox", { name: fixtures.projectId, exact: true })
    await own.click()
    await own.click()
    await expect(dialog.getByRole("checkbox", { name: fixtures.otherProjectId, exact: true })).toHaveCount(0)
    await dialog.getByRole("button", { name: /update user/i }).click()
    await expect(dialog).toBeHidden()

    // The admin view must still list the project the PM could not see.
    await page.context().clearCookies()
    await loginAs(page, "admin")
    await findUser(page, fixtures.targetUser)
    await expect(row(page)).toContainText(fixtures.otherProjectId)
    await expect(row(page)).toContainText(fixtures.projectId)
  })

  test("PM sees a data manager's role selected when editing them", async ({ page }) => {
    skipOrFail(!creds.dataManager.name, "Set E2E_DM_USER")
    await loginAs(page, "projectManager")
    await findUser(page, creds.dataManager.name)
    await page.getByRole("button", { name: `Edit user ${creds.dataManager.name}`, exact: true }).click()
    await expect(page.getByRole("dialog").getByRole("radio", { name: /data manager/i })).toBeChecked()
  })
})

describeE2E("User management is closed to data managers and researchers", () => {
  for (const persona of ["dataManager", "researcher"] as const) {
    test(`${persona} cannot open /admin/users`, async ({ page }) => {
      await loginAs(page, persona)
      await page.goto("/admin/users")
      await expect(page).toHaveURL(/\/unauthorized/)
    })
  }
})
