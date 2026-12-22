import { expect, test, type Page } from "@playwright/test"
import { describeE2E, fixtures, loginAs, skipOrFail, uniqueName } from "./helpers"

const projectUrl = () => `/projects/${fixtures.projectId}`

async function openNewModelForm(page: Page) {
  await page.goto(`${projectUrl()}?action=new-model`)
  const sheet = page.getByRole("dialog")
  await expect(sheet.getByText(/create new model/i)).toBeVisible()
  return sheet
}

/** Creates a model with one text attribute used as the identifier, optionally under `parent`. */
async function createModel(page: Page, name: string, parent?: string) {
  const sheet = await openNewModelForm(page)
  await sheet.getByLabel("Model Name").fill(name)
  if (parent) {
    await sheet.getByLabel("Reference Model (optional)").click()
    await page.getByRole("option", { name: parent, exact: true }).click()
  }
  await sheet.getByRole("button", { name: "Add", exact: true }).click()
  await sheet.getByLabel("Attribute Name").fill("label")
  await sheet.getByRole("checkbox", { name: "label", exact: true }).click()
  await sheet.getByRole("button", { name: /create model/i }).click()
  await expect(sheet).toBeHidden()
}

async function deleteModel(page: Page, name: string) {
  await page.goto(`${projectUrl()}/models/${name}`)
  await page.getByRole("button", { name: "Model actions" }).click()
  await page.getByRole("menuitem", { name: /delete model/i }).click()
  await page.getByLabel(/to confirm/i).fill(name)
  await page.getByRole("button", { name: "Delete model" }).click()
  await expect(page).not.toHaveURL(new RegExp(`/models/${name}`))
}

describeE2E("Model builder", () => {
  test.beforeEach(() => skipOrFail(!fixtures.projectId, "Set E2E_PROJECT_ID"))

  test("removing the parent on edit clears it", async ({ page }) => {
    await loginAs(page, "admin")
    const parent = uniqueName("e2e_par")
    const child = uniqueName("e2e_chd")
    await createModel(page, parent)
    try {
      await createModel(page, child, parent)

      const editChild = async () => {
        await page.goto(`${projectUrl()}/models/${child}`)
        await page.getByRole("button", { name: "Model actions" }).click()
        await page.getByRole("menuitem", { name: /edit model/i }).click()
        return page.getByRole("dialog")
      }

      let sheet = await editChild()
      await expect(sheet.getByLabel("Reference Model (optional)")).toContainText(parent)
      await sheet.getByLabel("Reference Model (optional)").click()
      await page.getByRole("option", { name: "None", exact: true }).click()
      await sheet.getByRole("button", { name: /update model/i }).click()
      await expect(sheet).toBeHidden()

      sheet = await editChild()
      await expect(sheet.getByLabel("Reference Model (optional)")).toContainText("None")
    } finally {
      await deleteModel(page, parent) // cascades to the child
    }
  })

  test("duplicate and reserved attribute names are blocked inline", async ({ page }) => {
    await loginAs(page, "admin")
    const sheet = await openNewModelForm(page)
    await sheet.getByLabel("Model Name").fill(uniqueName("e2e_bad"))
    await sheet.getByRole("button", { name: "Add", exact: true }).click()
    await sheet.getByLabel("Attribute Name").fill("item_id")
    await expect(sheet.getByText(/reserved name/i).first()).toBeVisible()
    await expect(sheet.getByRole("button", { name: /create model/i })).toBeDisabled()

    await sheet.getByLabel("Attribute Name").fill("sample")
    await sheet.getByRole("button", { name: "Add", exact: true }).click()
    await sheet.getByLabel("Attribute Name").nth(1).fill("sample")
    await expect(sheet.getByText(/used more than once/i).first()).toBeVisible()
    await expect(sheet.getByRole("button", { name: /create model/i })).toBeDisabled()
  })

  test("select options accept Enter and model names accept spaces while typing", async ({ page }) => {
    await loginAs(page, "admin")
    const sheet = await openNewModelForm(page)
    await sheet.getByLabel("Model Name").pressSequentially("my model")
    await expect(sheet.getByLabel("Model Name")).toHaveValue("my model")
    await sheet.getByRole("button", { name: "Add", exact: true }).click()
    await sheet.getByRole("combobox").filter({ hasText: /text/i }).first().click()
    await page.getByRole("option", { name: "Select", exact: true }).click()
    const options = sheet.getByPlaceholder(/option 1/i)
    await options.pressSequentially("first\nsecond")
    await expect(options).toHaveValue("first\nsecond")
  })
})
