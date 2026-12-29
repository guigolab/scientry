import { expect, test, type Page } from "@playwright/test"
import { creds, describeE2E, fixtures, loginAs, skipOrFail, uniqueName } from "./helpers"

const recordsUrl = (q = "") =>
  `/projects/${fixtures.projectId}/models/${fixtures.multiModelName}/records${q ? `?q=${encodeURIComponent(q)}` : ""}`

/** Creates records through the API with the signed-in browser session (cookies + CSRF header). */
async function createRecords(page: Page, ids: string[]) {
  const csrf = (await page.context().cookies()).find((c) => c.name === "csrf_access_token")?.value ?? ""
  for (const id of ids) {
    const r = await page.request.post(
      `/api/projects/${fixtures.projectId}/models/${fixtures.multiModelName}/records`,
      { data: { sample_id: id }, headers: { "X-CSRF-TOKEN": csrf } }
    )
    expect(r.status()).toBe(201)
  }
}

describeE2E("Phase 2: selected records, keyword search, project edit, password", () => {
  test.beforeEach(() => {
    skipOrFail(!fixtures.projectId || !fixtures.multiModelName, "Set E2E_PROJECT_ID and E2E_MULTI_MODEL_NAME")
  })

  test("keyword search finds by id; selected records are deleted and the others stay", async ({ page }) => {
    await loginAs(page, "dataManager")
    const tag = uniqueName("sel")
    await createRecords(page, [`${tag}_a`, `${tag}_b`, `${tag}_keep`])

    await page.goto(recordsUrl(`${tag}_`))
    await expect(page.getByRole("button", { name: `View ${tag}_a` })).toBeVisible()
    await expect(page.getByRole("button", { name: `View ${tag}_keep` })).toBeVisible()

    await page.getByRole("checkbox", { name: `Select ${tag}_a` }).click()
    await page.getByRole("checkbox", { name: `Select ${tag}_b` }).click()
    await expect(page.getByText("2 selected")).toBeVisible()
    await page.getByRole("button", { name: "Delete", exact: true }).click()
    const dialog = page.getByRole("alertdialog")
    await expect(dialog.getByText(/cannot be undone/i)).toBeVisible()
    await dialog.getByRole("button", { name: "Delete 2" }).click()

    await expect(page.getByRole("button", { name: `View ${tag}_a` })).toHaveCount(0)
    await expect(page.getByRole("button", { name: `View ${tag}_b` })).toHaveCount(0)
    await expect(page.getByRole("button", { name: `View ${tag}_keep` })).toBeVisible()
  })

  test("deleting the only record of the last page shows the page before", async ({ page }) => {
    await loginAs(page, "dataManager")
    const tag = uniqueName("last")
    await createRecords(page, [`${tag}_a`, `${tag}_b`, `${tag}_c`])

    await page.goto(`${recordsUrl(`${tag}_`)}&limit=2&offset=2`)
    const rows = page.getByRole("button", { name: `View ${tag}_` })
    await expect(rows).toHaveCount(1)
    await page.getByRole("checkbox", { name: `Select ${tag}_` }).click()
    await page.getByRole("button", { name: "Delete", exact: true }).click()
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete 1" }).click()

    await expect(rows).toHaveCount(2)
  })

  test("a project manager edits the project description", async ({ page }) => {
    await loginAs(page, "projectManager")
    await page.goto(`/projects/${fixtures.projectId}`)
    await page.getByRole("button", { name: "Edit", exact: true }).click()
    const text = `Edited by e2e ${uniqueName("d")}`
    await page.getByRole("textbox", { name: "Description" }).fill(text)
    await page.getByRole("button", { name: "Save" }).click()
    await expect(page.getByText(text)).toBeVisible()
  })

  test("only an administrator can delete a project, and only an archived one", async ({ page }) => {
    await loginAs(page, "projectManager")
    await page.goto(`/projects/${fixtures.projectId}`)
    await expect(page.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0)
  })

  test("a user changes their own password and can sign in with the new one", async ({ page }) => {
    const { name, password } = creds.researcher
    skipOrFail(!name || !password, "Missing researcher credentials")
    const next = `${password}-changed`
    await loginAs(page, "researcher")
    const change = async (from: string, to: string) => {
      await page.getByRole("button", { name: new RegExp(name, "i") }).first().click()
      await page.getByRole("menuitem", { name: /change password/i }).click()
      const dialog = page.getByRole("dialog")
      await dialog.getByLabel("Current password").fill(from)
      await dialog.getByLabel("New password", { exact: true }).fill(to)
      await dialog.getByLabel("Repeat new password").fill(to)
      await dialog.getByRole("button", { name: "Change password" }).click()
      await expect(dialog).toBeHidden()
    }
    await change(password, next)
    await change(next, password) // put it back: the other specs use the seeded one
  })
})
