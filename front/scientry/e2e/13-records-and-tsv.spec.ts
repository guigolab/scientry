import { expect, test, type Page } from "@playwright/test"
import { describeE2E, fixtures, loginAs, skipOrFail, uniqueName } from "./helpers"

const recordsUrl = () => `/projects/${fixtures.projectId}/models/${fixtures.multiModelName}/records`

function needMultiModel() {
  skipOrFail(
    !fixtures.projectId || !fixtures.multiModelName,
    "Set E2E_PROJECT_ID and E2E_MULTI_MODEL_NAME (model with sample_id + multi-select tags)"
  )
}

async function chooseTsv(page: Page, content: string) {
  await page.goto(`${recordsUrl()}?action=import-tsv`)
  const sheet = page.getByRole("dialog")
  await sheet.locator("#tsv-file-input").setInputFiles({
    name: "e2e.tsv",
    mimeType: "text/tab-separated-values",
    buffer: Buffer.from(content),
  })
  return sheet
}

async function walkToUpload(sheet: ReturnType<Page["getByRole"]>) {
  // file -> mapping -> behaviour -> preflight (the model has no parent)
  for (let i = 0; i < 3; i++) await sheet.getByRole("button", { name: "Next" }).click()
  await sheet.getByRole("button", { name: "Upload" }).click()
}

describeE2E("TSV import and multi-select records", () => {
  test.beforeEach(() => needMultiModel())

  test("a blank header cell does not crash the wizard", async ({ page }) => {
    await loginAs(page, "dataManager")
    const sheet = await chooseTsv(page, "sample_id\t\ttags\nx\t\talpha\n")
    await expect(sheet.getByText(/empty header cell/i)).toBeVisible()
    await sheet.getByRole("button", { name: "Next" }).click()
    await expect(sheet.getByText(/map model fields/i)).toBeVisible()
  })

  test("duplicate headers are reported and block the import", async ({ page }) => {
    await loginAs(page, "dataManager")
    const sheet = await chooseTsv(page, "sample_id\ttags\ttags\nx\talpha\talpha\n")
    await expect(sheet.getByText(/duplicate column header/i)).toBeVisible()
    await expect(sheet.getByRole("button", { name: "Next" })).toBeDisabled()
  })

  test("a failing import shows a persistent result panel, not only a toast", async ({ page }) => {
    await loginAs(page, "dataManager")
    const ok = uniqueName("e2e_ok")
    const sheet = await chooseTsv(page, `sample_id\ttags\n${ok}\talpha\n${uniqueName("e2e_bad")}\tnot-a-choice\n`)
    await walkToUpload(sheet)
    await expect(sheet.getByRole("alert").filter({ hasText: /import failed/i })).toBeVisible()
    // Still there after the toast would have gone.
    await page.waitForTimeout(6_000)
    await expect(sheet.getByRole("alert").filter({ hasText: /import failed/i })).toBeVisible()
  })

  test("an imported multi-select value survives editing the record", async ({ page }) => {
    await loginAs(page, "dataManager")
    const id = uniqueName("e2e_multi")
    const sheet = await chooseTsv(page, `sample_id\ttags\n${id}\talpha,beta\n`)
    await walkToUpload(sheet)
    await expect(sheet.getByText(/import complete/i)).toBeVisible({ timeout: 30_000 })
    await sheet.getByRole("button", { name: "Done" }).click()

    await page.getByRole("button", { name: `Edit ${id}` }).click()
    const form = page.getByRole("dialog")
    await expect(form.getByRole("checkbox", { name: "alpha" })).toBeChecked()
    await expect(form.getByRole("checkbox", { name: "beta" })).toBeChecked()
    await expect(form.getByRole("checkbox", { name: "gamma" })).not.toBeChecked()
    await form.getByRole("checkbox", { name: "gamma" }).click()
    await form.getByRole("button", { name: /save changes/i }).click()
    await expect(form).toBeHidden()

    await page.getByRole("button", { name: `Edit ${id}` }).click()
    for (const tag of ["alpha", "beta", "gamma"]) {
      await expect(page.getByRole("dialog").getByRole("checkbox", { name: tag })).toBeChecked()
    }
  })
})
