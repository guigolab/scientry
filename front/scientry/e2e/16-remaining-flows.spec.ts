import { readFile } from "node:fs/promises"
import { expect, test, type Download, type Locator, type Page, type Route } from "@playwright/test"
import { addProject, creds, describeE2E, loginAs, logout, newProject, post, recordsPath, uniqueName, type Model } from "./helpers"

/** The controls that no other file clicks. Data: donor <- sample <- assay, with one value of every attribute type. */
const LAB: Model[] = [
  {
    name: "donor",
    description: "Who gave the sample",
    fields: [
      { key: "did", type: "text", required: true },
      { key: "sex", type: "select", choices: ["F", "M"], required: false },
    ],
    id_format: ["did"],
  },
  {
    name: "sample",
    description: "",
    reference_model: "donor",
    inherit_reference_id: true,
    fields: [
      { key: "sid", type: "text", required: true },
      { key: "note", type: "text", required: false },
      { key: "kind", type: "select", choices: ["blood", "tissue"], required: false },
      { key: "tags", type: "select", multi: true, choices: ["a", "b"], required: false },
      { key: "taken", type: "date", required: false },
      { key: "amount", type: "number", required: false },
    ],
    id_format: ["sid"],
  },
  {
    name: "assay",
    description: "",
    reference_model: "sample",
    inherit_reference_id: true,
    fields: [{ key: "aid", type: "text", required: true }],
    id_format: ["aid"],
  },
]

const SAMPLES = [
  { reference_id: "D1", sid: "S1", note: "Alpha one", kind: "blood", tags: ["a", "b"], taken: "2025-01-15", amount: 5 },
  { reference_id: "D1", sid: "S2", note: "alpha two", kind: "tissue", tags: ["b"], taken: "2025-02-10", amount: 10 },
  { reference_id: "D2", sid: "S3", note: "Beta", kind: "blood", tags: ["a"], taken: "2025-02-20", amount: 15 },
  { reference_id: "D2", sid: "S4" },
]

async function labProject(page: Page): Promise<string> {
  await loginAs(page)
  const projectId = await addProject(page, LAB)
  await post(page, recordsPath(projectId, "donor"), { did: "D1", sex: "F" })
  await post(page, recordsPath(projectId, "donor"), { did: "D2", sex: "M" })
  for (const sample of SAMPLES) await post(page, recordsPath(projectId), sample)
  await post(page, recordsPath(projectId, "assay"), { reference_id: "D1_S1", aid: "A1" })
  return projectId
}

/** The ids of the records in the table, in their order. */
const ids = (page: Page) =>
  page
    .getByRole("button", { name: /^View / })
    .evaluateAll((buttons) => buttons.map((b) => b.getAttribute("aria-label")?.replace("View ", "")))

const pick = async (page: Page, box: Locator, option: string | RegExp) => {
  await box.click()
  await page.getByRole("option", { name: option, exact: typeof option === "string" }).click()
}

const saved = async (page: Page, click: Promise<void>, download = page.waitForEvent("download")): Promise<Download> =>
  (await Promise.all([download, click]))[0]

const text = async (download: Download) => (await readFile(await download.path())).toString()

const button = (box: Page | Locator, name: string | RegExp) => box.getByRole("button", { name, exact: true })

/** One pixel. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
)

/** The four samples in the table, and how to filter them. */
async function filters(page: Page) {
  await page.goto(recordsPath(await labProject(page)))
  await expect(button(page, "View D1_S1")).toBeVisible()
  const box = page.getByRole("dialog")
  return {
    box,
    choose: async (field: RegExp, rule?: string) => {
      await button(page, "Add Filter").click()
      await pick(page, box.getByRole("combobox").first(), field)
      if (rule) await pick(page, box.getByRole("combobox").nth(1), rule)
    },
    apply: async (chip: RegExp, expected: string[]) => {
      await button(box, "Apply").click()
      await expect(page.getByRole("button", { name: chip }).first()).toBeVisible()
      await expect.poll(async () => (await ids(page)).sort()).toEqual(expected)
    },
    clear: async () => {
      await button(page, "Clear Filters").click()
      await expect.poll(async () => (await ids(page)).length).toBe(4)
    },
  }
}

const down = (route: Route) => route.fulfill({ status: 500, json: { message: "the server is down" } })

describeE2E("Remaining flows", () => {
  test("every filter rule for texts and numbers finds the right records", async ({ page }) => {
    const { box, choose, apply, clear } = await filters(page)
    for (const [rule, value, expected] of [
      ["Contains", "ALPHA", ["D1_S1", "D1_S2"]],
      ["Contains (case-sensitive)", "alpha", ["D1_S2"]],
      ["Equals", "beta", ["D2_S3"]],
      ["Equals (case-sensitive)", "beta", []],
      ["Starts with", "alpha", ["D1_S1", "D1_S2"]],
      ["Starts with (case-sensitive)", "Alpha", ["D1_S1"]],
      ["Ends with", "ONE", ["D1_S1"]],
      ["Ends with (case-sensitive)", "two", ["D1_S2"]],
    ] as const) {
      await choose(/^note$/i, rule)
      await box.getByPlaceholder("Enter filter value").fill(value)
      await apply(/^Edit filter Note/i, [...expected])
      await clear()
    }
    for (const [rule, expected] of [
      ["Equals", ["D1_S2"]],
      ["Greater than", ["D2_S3"]],
      ["Greater than or equal", ["D1_S2", "D2_S3"]],
      ["Less than", ["D1_S1"]],
      ["Less than or equal", ["D1_S1", "D1_S2"]],
    ] as const) {
      await choose(/^amount$/i, rule)
      await box.getByPlaceholder("Enter number").fill("10")
      await apply(/^Edit filter Amount/i, [...expected])
      await clear()
    }
  })

  test("filters by list, parent and date: combined, edited, removed, and kept in the address", async ({ page }) => {
    const { box, choose, apply, clear } = await filters(page)
    for (const [field, rule, values, expected] of [
      [/^kind$/i, "Is any of", ["blood"], ["D1_S1", "D2_S3"]],
      [/^kind$/i, "Is none of", ["blood"], ["D1_S2", "D2_S4"]],
      [/^tags$/i, "Contains all of", ["a", "b"], ["D1_S1"]],
    ] as const) {
      await choose(field, rule)
      for (const value of values) await box.getByRole("checkbox", { name: value, exact: true }).click()
      await apply(/^Edit filter (Kind|Tags)/i, [...expected])
      await clear()
    }

    await choose(/reference id/i)
    await box.getByRole("combobox").nth(1).click()
    await page.getByPlaceholder("Type to search...").fill("D1")
    await button(page, "D1").last().click()
    await apply(/^Edit filter donor: D1/i, ["D1_S1", "D1_S2"])

    // a second filter on top, then the address opens the same view, and a chip can be edited and removed
    await choose(/^taken$/i)
    await box.locator('input[type="date"]').first().fill("2025-02-01")
    await box.locator('input[type="date"]').last().fill("2025-02-28")
    await apply(/^Edit filter Taken/i, ["D1_S2"])
    await expect(page).toHaveURL(/taken__gte=2025-02-01/)
    await page.reload()
    await expect.poll(() => ids(page)).toEqual(["D1_S2"])
    await page.getByRole("button", { name: /^Edit filter Taken/i }).click()
    await box.locator('input[type="date"]').first().fill("2025-01-01")
    await apply(/^Edit filter Taken/i, ["D1_S1", "D1_S2"])
    await page.getByRole("button", { name: /^Remove filter donor/i }).click()
    await expect.poll(async () => (await ids(page)).sort()).toEqual(["D1_S1", "D1_S2", "D2_S3"])
    await clear()

    // one date is enough
    await choose(/^taken$/i)
    await box.locator('input[type="date"]').first().fill("2025-02-01")
    await apply(/^Edit filter Taken/i, ["D1_S2", "D2_S3"])
    await page.getByRole("button", { name: /^Edit filter Taken/i }).click()
    await expect(box.locator('input[type="date"]').first()).toHaveValue("2025-02-01")
    await button(box, "Cancel").click()
  })

  test("export: chosen attributes of the parents, only the filtered or the ticked records", async ({ page }) => {
    const projectId = await labProject(page)
    await page.goto(`${recordsPath(projectId, "assay")}`)
    await button(page, "Export").click()
    const dialog = page.getByRole("dialog")
    await button(dialog, "All Fields").click()
    await dialog.getByRole("tab", { name: /sample/ }).click()
    await dialog.getByRole("checkbox", { name: "tags" }).click()
    await expect(dialog.getByText("assay.sample.field")).toBeVisible()
    const chain = (await text(await saved(page, button(dialog, "Export TSV").click()))).trim().split("\r\n")
    expect(chain[0].split("\t")).toEqual(expect.arrayContaining(["aid", "assay.sample.note", "assay.sample.donor.sex"]))
    expect(chain[0]).not.toContain("tags")
    expect(chain).toHaveLength(2)
    expect(chain[1]).toContain("Alpha one")

    await page.goto(`${recordsPath(projectId)}?kind__in=blood`)
    await expect.poll(async () => (await ids(page)).length).toBe(2)
    for (const [onlyFiltered, rows] of [[true, 2], [false, 4]] as const) {
      await button(page, "Export").click()
      const filters = dialog.getByRole("checkbox", { name: "Apply current filters" })
      if (!onlyFiltered) await filters.click()
      const file = await text(await saved(page, button(dialog, "Export TSV").click()))
      expect(file.trim().split("\n")).toHaveLength(rows + 1)
      await expect(dialog).toBeHidden()
    }

    await page.getByRole("checkbox", { name: "Select all records on this page" }).click()
    await expect(page.getByText("2 selected")).toBeVisible()
    await page.getByRole("checkbox", { name: "Select D2_S3" }).click()
    const ticked = await text(await saved(page, button(page, "Export").first().click()))
    expect(ticked).toContain("S1")
    expect(ticked).not.toContain("S3")
  })

  test("pages: rows per page, page number, back, and a long page scrolls to its last record", async ({ page }) => {
    const projectId = await newProject(page)
    const tsv = ["sid", ...Array.from({ length: 120 }, (_, i) => `R${String(i).padStart(3, "0")}`)].join("\n")
    await page.goto(recordsPath(projectId))
    await button(page, "Import TSV").click()
    const sheet = page.getByRole("dialog")
    await sheet.locator("#tsv-file-input").setInputFiles({ name: "r.tsv", mimeType: "text/tab-separated-values", buffer: Buffer.from(tsv) })
    for (let i = 0; i < 3; i++) await button(sheet, "Next").click()
    await button(sheet, "Back").click()
    await sheet.getByRole("radio", { name: /update/i }).click()
    await button(sheet, "Next").click()
    await button(sheet, "Upload").click()
    await expect(sheet.getByText("Import complete")).toBeVisible()
    await button(sheet, "Done").click()

    await button(page, "Sort by sid").click()
    await expect(button(page, "View R000")).toBeVisible()
    await pick(page, page.getByLabel("Rows per page"), "25")
    const number = page.getByRole("spinbutton")
    await number.fill("5")
    await number.press("Enter")
    await expect.poll(async () => (await ids(page))[0]).toBe("R100")
    await expect(page.getByText("Showing 101 to 120 of 120 records")).toBeVisible()
    await button(page, "Previous").click()
    await expect.poll(async () => (await ids(page))[0]).toBe("R075")
    await number.fill("99")
    await number.blur()
    await expect.poll(async () => (await ids(page))[0]).toBe("R100")

    await pick(page, page.getByLabel("Rows per page"), "500")
    await expect(button(page, "View R000")).toBeVisible()
    await page.locator("table").evaluate((table) => table.parentElement?.scrollTo(0, 1e6))
    await expect(button(page, "View R119")).toBeVisible()
    await button(page, "Sort by created date").click()
    await expect(page).toHaveURL(/sort_column=created/)
  })

  test("the grid: edits of every type, a new row, delete, more rows on scroll, leaving with unsaved rows", async ({ page }) => {
    const projectId = await labProject(page)
    for (let i = 0; i < 55; i++) await post(page, recordsPath(projectId), { reference_id: "D2", sid: `X${i}` })
    await page.goto(recordsPath(projectId))
    await button(page, "Edit in grid").click()
    const grid = page.getByRole("dialog", { name: /^Editing sample/ })
    await expect(grid.getByText("Showing 50 of 59 records")).toBeVisible()
    await grid.locator("table").evaluate((table) => {
      for (let el = table.parentElement; el; el = el.parentElement) el.scrollTo(0, 1e6)
    })
    await expect(grid.getByText("Showing 59 of 59 records")).toBeVisible()

    await grid.getByLabel("note for D2_S4", { exact: true }).fill("from the grid")
    await grid.getByLabel("kind for D2_S4").selectOption("tissue")
    await grid.getByLabel("tags for D2_S4").fill("a, b")
    await grid.getByLabel("taken for D2_S4").fill("2025-03-01")
    await grid.getByLabel("amount for D2_S4").fill("1.5")
    const row = grid.getByRole("row").filter({ has: page.getByRole("button", { name: "Delete D2_S4", exact: true }) })
    await expect(row.getByLabel("Saved")).toBeVisible()

    await button(grid, "Add Record").click()
    await button(grid, "Save new record").click()
    await expect(grid.getByLabel(/Save failed/)).toBeVisible()
    await button(grid, "Done").click()
    const leave = page.getByRole("alertdialog")
    await button(leave, "Stay").click()
    await button(grid, "Discard new record").click()
    await button(grid, "Add Record").click()
    await grid.getByLabel("donor reference ID").fill("D1")
    await grid.getByLabel("sid for new record").fill("S9")
    await button(grid, "Save new record").click()
    await expect(button(grid, "Discard new record")).toHaveCount(0)

    await button(grid, "Delete D1_S1").click()
    const question = page.getByRole("alertdialog")
    await expect(question.getByText(/assay/)).toBeVisible()
    await button(question, "Delete record").click()
    await expect(button(grid, "Delete D1_S1")).toHaveCount(0)
    await button(grid, "Add Record").click()
    await button(grid, "Done").click()
    await button(leave, "Leave").click()

    await page.getByLabel("Keyword search").fill("D2_S4")
    const cells = page.getByRole("row").filter({ has: page.getByRole("button", { name: "View D2_S4", exact: true }) })
    for (const value of ["from the grid", "tissue", "a, b", "2025-03-01", "1.5"]) {
      await expect(cells.getByRole("cell", { name: value, exact: true })).toBeVisible()
    }
    await page.goto(recordsPath(projectId, "assay"))
    await expect(page.getByText("This model has no records yet")).toBeVisible()
  })

  test("the record form of a child model: parent, every type, view, link to the parent", async ({ page }) => {
    const projectId = await labProject(page)
    await page.goto(recordsPath(projectId))
    await button(page, "Add Record").click()
    const form = page.getByRole("dialog")
    await button(form, "Create record").click()
    await expect(form.getByText("Reference record is required")).toBeVisible()
    await form.locator('[data-field="reference_id"]').getByRole("combobox").click()
    await page.getByPlaceholder("Type to search...").fill("d2")
    await button(page, "D2").last().click()
    await form.locator('[data-field="sid"] input').fill("S5")
    await expect(form.getByText("D2_S5")).toBeVisible()
    await form.locator('[data-field="note"] input').fill("typed")
    await pick(page, form.locator('[data-field="kind"]').getByRole("combobox"), "blood")
    await form.getByRole("checkbox", { name: "a", exact: true }).click()
    await form.getByRole("checkbox", { name: "b", exact: true }).click()
    await form.getByRole("checkbox", { name: "a", exact: true }).click()
    await form.locator('[data-field="taken"] input').fill("2025-04-02")
    await form.locator('[data-field="amount"] input').fill("2.50")
    await button(form, "Create record").click()
    await expect(form).toBeHidden()

    await button(page, "View D2_S5").click()
    const view = page.getByRole("dialog")
    for (const value of ["D2", "S5", "typed", "blood", "b", "2025-04-02", "2.50"]) {
      await expect(view.getByText(value, { exact: true })).toBeVisible()
    }
    await page.keyboard.press("Escape")
    await button(page, "Edit D2_S5").click()
    await form.locator('[data-field="note"] input').fill("not saved")
    await button(form, "Cancel").click()
    await expect(page.getByText("not saved")).toHaveCount(0)

    await button(page, "D1").first().click()
    await expect(page).toHaveURL(/\/donor\/records\?q=D1$/)
    await expect.poll(() => ids(page)).toEqual(["D1"])
    await page.goBack()
    await expect(button(page, "View D2_S5")).toBeVisible()
  })

  test("deleting parents: the question names the children, and they are gone afterwards", async ({ page }) => {
    const projectId = await labProject(page)
    const question = page.getByRole("alertdialog")
    await page.goto(recordsPath(projectId, "donor"))
    await button(page, "Delete D1").click()
    await expect(question.getByText(/sample/)).toBeVisible()
    await button(question, "Delete record").click()
    await expect.poll(() => ids(page)).toEqual(["D2"])
    await page.goto(recordsPath(projectId))
    await expect.poll(async () => (await ids(page)).sort()).toEqual(["D2_S3", "D2_S4"])
    await page.goto(recordsPath(projectId, "assay"))
    await expect(page.getByText("This model has no records yet")).toBeVisible()

    await page.goto(recordsPath(projectId, "donor"))
    await button(page, "More record actions").click()
    await page.getByRole("menuitem", { name: /Delete all records/ }).click()
    await expect(question.getByRole("button", { name: /^Delete/ })).toBeDisabled()
    await question.getByRole("textbox").fill((await question.getByRole("textbox").getAttribute("placeholder")) ?? "")
    await question.getByRole("button", { name: /^Delete/ }).click()
    await expect(page.getByText("This model has no records yet")).toBeVisible()
    await page.goto(recordsPath(projectId))
    await expect(page.getByText("This model has no records yet")).toBeVisible()
  })

  test("charts of the records page: date as a trend, with the filters or without, picture, close", async ({ page }) => {
    const projectId = await labProject(page)
    await page.goto(`${recordsPath(projectId)}?kind__in=blood`)
    const dialog = page.getByRole("dialog")
    const chart = async (field: RegExp, type?: string, allRecords = false) => {
      await button(page, "Chart").click()
      await pick(page, dialog.getByRole("combobox").first(), field)
      if (type) await pick(page, dialog.getByRole("combobox").nth(1), type)
      if (allRecords) await dialog.getByRole("checkbox").click()
      await button(dialog, "Generate Chart").click()
      await expect(dialog).toBeHidden()
    }
    await chart(/taken/i)
    await expect(page.getByText("taken — monthly trend")).toBeVisible()
    await expect(page.getByText("Respects active filters")).toBeVisible()
    const picture = await saved(page, button(page, "Download").first().click())
    expect((await readFile(await picture.path())).subarray(1, 4).toString()).toBe("PNG")
    await chart(/^kind/i, "Pie", true)
    await expect(page.locator('[data-slot="chart"]').first()).toContainText("tissue")
    await chart(/reference id/i, "Doughnut")
    await expect(page.getByRole("button", { name: "Dismiss chart" })).toHaveCount(3)
    await button(page, "Dismiss chart").first().click()
    await expect(page.getByRole("button", { name: "Dismiss chart" })).toHaveCount(2)
    await button(page, "Chart").click()
    await button(dialog, "Cancel").click()
    await expect(dialog).toBeHidden()
  })

  test("the model page: charts, TSV header, links between the models", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"])
    const projectId = await labProject(page)
    await page.goto(`/projects/${projectId}/models/sample`)
    const chart = page.locator('[data-slot="chart"]')
    await expect(page.getByText("kind — distribution")).toBeVisible()
    await button(page, "Pie").click()
    await expect(chart.locator(".recharts-pie-sector").first()).toBeVisible()
    await button(page, "Bar").click()
    await expect(chart.locator(".recharts-bar-rectangle").first()).toBeVisible()
    await pick(page, page.getByRole("main").getByRole("combobox").first(), /taken/)
    await expect(page.getByText("taken — monthly trend")).toBeVisible()
    await button(page, "Copy TSV header").click()
    await expect(page.getByText("TSV header copied")).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("sid\tnote\tkind\ttags\ttaken\tamount")

    const main = page.getByRole("main")
    await main.getByRole("link", { name: "donor", exact: true }).last().click()
    await expect(page).toHaveURL(/\/models\/donor$/)
    await main.getByRole("link", { name: "sample", exact: true }).last().click()
    await expect(page).toHaveURL(/\/models\/sample$/)
    await main.getByTitle("Child model assay").click()
    await expect(page).toHaveURL(/\/models\/assay$/)
    // records, but no attribute that a chart can show
    await expect(page.getByText(/no select or date attribute/i)).toBeVisible()
    await main.getByTitle("Parent model donor").click()
    await expect(page).toHaveURL(/\/models\/donor$/)
  })

  test("the model editor: every option, attributes and options from a file, discard, delete", async ({ page }) => {
    const projectId = await labProject(page)
    const tsv = { name: "a.tsv", mimeType: "text/tab-separated-values", buffer: Buffer.from("run\tplate\n1\tP1\n2\tP2\n3\tP1\n") }
    await page.goto(`/projects/${projectId}`)
    await button(page, "New Model").click()
    const form = page.getByRole("dialog")
    await form.getByLabel(/Model Name/).fill("library")
    await form.getByLabel("Description").first().fill("Sequenced pools")
    await pick(page, form.getByLabel(/Reference Model/), "sample")
    await form.getByRole("checkbox", { name: "Inherit reference ID" }).click()
    await form.locator('input[type="file"]').first().setInputFiles(tsv)
    await expect(form.locator("#attr-key-1")).toHaveValue("plate")
    await pick(page, form.getByRole("combobox").nth(2), "Select")
    await form.locator('input[type="file"]').last().setInputFiles(tsv)
    await expect(form.getByPlaceholder(/Option 1/)).toHaveValue("P1\nP2")
    await form.getByRole("checkbox", { name: "Allow multiple selections" }).click()
    await form.getByRole("checkbox", { name: "Required" }).first().click()
    await button(form, "Add").click()
    await form.locator("#attr-key-2").fill("code")
    await form.getByPlaceholder("e.g., ^[A-Z0-9]+$").last().fill("([")
    await expect(button(form, "Create Model")).toBeDisabled()
    await form.getByPlaceholder("e.g., ^[A-Z0-9]+$").last().fill("^[A-Z]+$")
    await button(form, "Delete attribute 3").click()
    const inId = form.getByRole("checkbox", { name: "run", exact: true })
    await inId.click()
    await expect(form.getByText("sid_run")).toBeVisible()
    await inId.click()
    await inId.click()
    await button(form, "Cancel").click()
    const question = page.getByRole("alertdialog")
    await button(question, "Keep editing").click()
    await button(form, "Create Model").click()
    await expect(form).toBeHidden()

    await page.getByRole("main").getByRole("link", { name: /library/ }).first().click()
    await expect(page.getByText("{sample}_{run}").first()).toBeVisible()
    await button(page, "Model actions").click()
    await page.getByRole("menuitem", { name: "Edit model" }).click()
    await form.getByLabel("Description").first().fill("lost")
    await page.keyboard.press("Escape")
    await button(question, "Discard").click()
    await expect(page.getByText("lost")).toHaveCount(0)

    await button(page, "Model actions").click()
    await page.getByRole("menuitem", { name: "Delete model" }).click()
    await question.getByRole("textbox").fill("library")
    await question.getByRole("button", { name: /^Delete/ }).click()
    await expect(page).toHaveURL(new RegExp(`/projects/${projectId}$`))
    await expect(page.getByRole("main").getByRole("link", { name: /library/ })).toHaveCount(0)

    // sample has records and a child model: the override mode says so
    await page.goto(`/projects/${projectId}/models/sample`)
    await button(page, "Model actions").click()
    await page.getByRole("menuitem", { name: "Edit model" }).click()
    await button(form, "Enable override mode").click()
    await expect(form.getByText(/Existing records:\s*4/)).toBeVisible()
    await expect(form.getByText(/Dependent models:\s*1\s*\(assay\)/)).toBeVisible()
    await expect(form.getByText(/Related records in dependents:\s*1/)).toBeVisible()
    await button(form, "Return to controlled mode").click()
    await expect(form.locator("#attr-key-0")).toBeDisabled()
  })

  test("the project page: model map, history, archive, unarchive, delete", async ({ page }) => {
    const projectId = await labProject(page)
    for (let i = 0; i < 25; i++) await post(page, recordsPath(projectId, "donor"), { did: `E${i}` })
    await page.goto(`/projects/${projectId}`)
    const node = page.getByRole("button", { name: /^sample, 4 records/ })
    await node.click()
    await expect(node).toHaveAttribute("aria-pressed", "true")
    await page.getByRole("link", { name: "Open 4 records" }).click()
    await expect(page).toHaveURL(/\/sample\/records$/)
    await page.goBack()
    await node.dblclick()
    await expect(page).toHaveURL(/\/models\/sample$/)
    await page.goBack()

    await page.getByRole("tab", { name: "Activity" }).click()
    const entries = page.getByRole("button", { name: "View Changes" })
    const before = await entries.count()
    await button(page, "Load more").click()
    await expect.poll(() => entries.count()).toBeGreaterThan(before)
    await pick(page, page.getByLabel("Document Type"), "Project")
    await expect(entries).toHaveCount(1)
    await pick(page, page.getByLabel("Action"), /^delete$/i)
    await expect(page.getByText("No activity recorded yet")).toBeVisible()

    const question = page.getByRole("alertdialog")
    await button(page, "Archive").click()
    await button(question, "Cancel").click()
    await button(page, "Archive").click()
    await button(question, "Archive project").click()
    await expect(button(page, "New Model")).toBeDisabled()
    await page.goto(recordsPath(projectId))
    await expect(button(page, "Add Record")).toBeDisabled()
    await page.goto(`/projects/${projectId}`)
    await button(page, "Unarchive").click()
    await button(question, "Unarchive project").click()
    await expect(button(page, "New Model")).toBeEnabled()
    await button(page, "Archive").click()
    await button(question, "Archive project").click()
    await button(page, "Delete").click()
    await question.getByRole("textbox").fill(projectId)
    await question.getByRole("button", { name: /^Delete/ }).click()
    await expect(page).toHaveURL(/\/projects$/)
    expect((await page.request.get(`/api/projects/${projectId}`)).status()).toBe(404)
  })

  test("the project form: a chain of models, rename and delete of a parent, a copy from a template", async ({ page }) => {
    await loginAs(page)
    const name = uniqueName()
    await page.goto("/")
    await button(page, "New Project").click()
    const addModel = async (open: string, model: string, parent?: string) => {
      await button(page, open).click()
      const form = page.getByRole("dialog")
      await form.getByLabel(/Model Name/).fill(model)
      if (parent) await pick(page, form.getByLabel(/Reference Model/), parent)
      await button(form, "Add").click()
      await form.locator("#attr-key-0").fill("code")
      await form.getByRole("checkbox", { name: "code", exact: true }).click()
      await button(form, "Create Model").click()
      await expect(form).toBeHidden()
    }
    await page.getByPlaceholder(/Enter project name/).fill(name)
    await page.getByPlaceholder(/1.0.0/).fill("1")
    await page.getByLabel("Project Description").fill("made in the form")
    await expect(page.getByText(`Project ID: ${name}_1`)).toBeVisible()
    await addModel("Add Your First Model", "root")
    await addModel("Add Another Model", "middle", "root")
    await addModel("Add Another Model", "leaf", "middle")

    await button(page, "Edit middle").click()
    const form = page.getByRole("dialog")
    await form.getByLabel(/Model Name/).fill("centre")
    await button(form, "Update Model").click()
    await button(page, "Delete root").click()
    await button(page.getByRole("alertdialog"), "Delete").click()
    await button(page, "Create Project").click()
    await expect(page).toHaveURL(/\/projects$/)
    const parents = async (id: string) =>
      (await (await page.request.get(`/api/projects/${id}/schema`)).json()).models.map((m: Model) => [m.name, m.reference_model ?? null])
    expect(await parents(`${name}_1`)).toEqual([["centre", null], ["leaf", "centre"]])

    await page.getByLabel("Search projects").fill(name)
    await expect(page.getByRole("link", { name: "Use as template" })).toHaveCount(1)
    await page.getByRole("link", { name: "Use as template" }).click()
    await expect(page.getByText("Cloned from template")).toBeVisible()
    await page.getByPlaceholder(/Enter project name/).fill(name)
    await page.getByPlaceholder(/1.0.0/).fill("1")
    await expect(page.getByText(/already exists!/)).toBeVisible()
    await page.getByPlaceholder(/1.0.0/).fill("2")
    await expect(page.getByText(`Project ID: ${name}_2`)).toBeVisible()
    await button(page, "Create Project").click()
    await expect(page).toHaveURL(/\/projects$/)
    expect(await parents(`${name}_2`)).toEqual([["centre", null], ["leaf", "centre"]])
  })

  test("the project list and the project picker: search, pages, archived", async ({ page }) => {
    await loginAs(page)
    const name = uniqueName()
    for (let i = 10; i < 22; i++) await post(page, "/projects", { name: `${name}n${i}`, version: "1", description: "", models: [LAB[0]] })
    await post(page, `/projects/${name}n10_1/archive`, {}, "PATCH")

    await page.goto("/projects")
    const cards = page.getByRole("main").getByRole("link", { name: new RegExp(name) })
    const search = page.getByLabel("Search projects")
    await search.fill(name)
    await expect(page.getByText("Showing 1 to 10 of 11 projects")).toBeVisible()
    await button(page, "Next").click()
    await expect(cards).toHaveCount(1)
    await button(page, "Previous").click()
    await expect(cards).toHaveCount(10)
    await page.getByRole("tab", { name: "Archived" }).click()
    await expect(cards).toHaveCount(1)
    await search.fill(`${name}nothing`)
    await button(page, "Clear search").click()
    await expect(search).toHaveValue("")

    await page.getByRole("combobox").first().click()
    await page.getByPlaceholder("Search project...").fill(`${name}n15`)
    await page.getByRole("button", { name: `${name}n15_1` }).click()
    await expect(page).toHaveURL(new RegExp(`/projects/${name}n15_1$`))
    await page.getByRole("link", { name: /^donor/ }).first().click()
    await expect(page).toHaveURL(/\/models\/donor$/)
    await page.getByRole("combobox").first().click()
    await button(page, "All Projects").click()
    await expect(page).toHaveURL(/\/projects$/)
  })

  test("images: choose, name, remove, upload, pages, search, preview, download, zip, delete", async ({ page }) => {
    const projectId = await newProject(page)
    await page.goto(`/projects/${projectId}/models/sample/images`)
    await button(page, "Upload your first image").click()
    const choose = async (names: string[]) => {
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button(page, "Choose files").click()])
      await chooser.setFiles(names.map((n) => ({ name: n, mimeType: "image/png", buffer: Buffer.concat([PNG, Buffer.from(n)]) })))
    }
    await choose(Array.from({ length: 14 }, (_, i) => `gel${i + 10}.png`))
    await expect(page.getByText("14 files selected")).toBeVisible()
    await button(page, "Remove gel23.png").click()
    const names = page.getByLabel("Name", { exact: true })
    await names.nth(1).fill("gel10")
    await expect(page.getByText("Duplicate name in this upload")).toHaveCount(2)
    await expect(button(page, "Upload")).toBeDisabled()
    await names.nth(1).fill("second gel")
    await page.getByLabel(/Description/).nth(1).fill("western blot")
    await button(page, "Upload").click()
    await expect(page.getByText("Showing 1 to 12 of 13 images")).toBeVisible()
    await button(page, "Next").click()
    await expect(page.getByText("Showing 13 to 13 of 13 images")).toBeVisible()
    await button(page, "Previous").click()
    await pick(page, page.getByRole("main").getByRole("combobox").last(), "24")
    await expect(page.getByText("Showing 1 to 13 of 13 images")).toBeVisible()

    const zip = await readFile(await (await saved(page, button(page, "Download all as zip").click())).path())
    expect(zip.toString("latin1").split("PK\x01\x02")).toHaveLength(14)

    const search = page.getByLabel("Search images")
    await search.fill("nothing like this")
    await button(page, "Clear search").click()
    await search.fill("second")
    await expect(page.getByText("Showing 1 to 1 of 1 images")).toBeVisible()
    await page.getByRole("img", { name: "second gel" }).click()
    const preview = page.getByRole("dialog")
    await expect(preview.getByText("western blot")).toBeVisible()
    await expect.poll(() => preview.getByRole("img", { name: "second gel" }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1)
    const file = await readFile(await (await saved(page, button(preview, "Download").click())).path())
    expect(file.subarray(PNG.length).toString()).toBe("gel11.png")
    await page.keyboard.press("Escape")

    await page.getByRole("button", { name: /^Delete second gel/ }).click()
    await button(page.getByRole("alertdialog"), "Delete").click()
    await expect(page.getByText("No results found")).toBeVisible()
    await expect(page.getByRole("navigation", { name: "Model sections" }).getByRole("link", { name: /Images 12/ })).toBeVisible()

    await button(page, "Upload Images").click()
    await choose(["gel10.png"])
    await expect(page.getByText('"gel10" already exists')).toBeVisible()
    await button(page, "Cancel").click()
    await expect(page).toHaveURL(/\/images$/)
  })

  test("a PDF opens in the page, another file is only offered as a download", async ({ page }) => {
    const projectId = await newProject(page)
    await page.goto(`/projects/${projectId}/models/sample/protocols`)
    await button(page, "Upload your first protocol").click()
    await page.locator('input[type="file"]').setInputFiles([
      { name: "steps.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") },
      { name: "page.html", mimeType: "text/html", buffer: Buffer.from("<script>1</script>") },
    ])
    await button(page, "Upload").click()
    await expect(page.getByText("Showing 1 to 2 of 2 protocols")).toBeVisible()
    await expect(button(page, "Preview page")).toBeDisabled()
    await button(page, "Preview steps").click()
    const address = (await page.getByRole("dialog").locator("iframe").getAttribute("src")) ?? ""
    const headers = (await page.request.get(address)).headers()
    expect(headers["content-type"]).toContain("application/pdf")
    expect(headers["content-disposition"]).toMatch(/^inline/)
  })

  test("users: a taken name, projects, search, pages, delete", async ({ page }) => {
    const projectId = await newProject(page)
    const name = uniqueName("e2e_user")
    for (let i = 10; i < 21; i++) await post(page, "/users", { name: `${name}n${i}`, password: "first-password", role: "researcher", projects: [] })
    await page.goto("/admin/users")
    await button(page, "Add User").click()
    const form = page.getByRole("dialog")
    await form.getByLabel("Username").fill(`${name}n10`)
    await form.getByLabel("Password").fill("first-password")
    await expect(form.getByText("Username already taken")).toBeVisible()
    await form.getByLabel("Username").fill(name)
    await form.getByRole("radio", { name: /Data Manager/ }).click()
    await form.getByRole("checkbox", { name: projectId, exact: true }).click()
    await button(form, "Create User").click()
    await expect(form).toBeHidden()

    const search = page.getByLabel("Search users")
    const rows = page.getByRole("button", { name: /^Edit user/ })
    await search.fill(name)
    await expect(page.getByText("Showing 1 to 10 of 12 users")).toBeVisible()
    await button(page, "Next").click()
    await expect(rows).toHaveCount(2)
    await button(page, "Previous").click()
    await expect(rows).toHaveCount(10)
    await expect(page.getByRole("row", { name: new RegExp(`${name} Data Manager ${projectId}`) })).toBeVisible()
    await button(page, `Delete user ${name}`).click()
    await button(page.getByRole("alertdialog"), "Delete user").click()
    await expect(page.getByRole("alertdialog")).toBeHidden()  // the search box is emptied before it closes
    await search.fill(name)
    await expect(page.getByText("Showing 1 to 10 of 11 users")).toBeVisible()
    await search.fill(`${name}nobody`)
    await button(page, "Clear search").click()
    await expect(rows.first()).toBeVisible()
  })

  test("the history page: every filter, more entries on scroll, link to the thing", async ({ page }) => {
    const projectId = await labProject(page)
    for (let i = 0; i < 30; i++) await post(page, recordsPath(projectId, "donor"), { did: `H${i}` })
    await page.goto("/admin/audit-logs")
    const entries = page.getByRole("button", { name: "View Changes" })
    await pick(page, page.getByLabel("Project", { exact: true }), projectId)
    const first = await entries.count()
    await page.mouse.move(700, 500)
    await expect
      .poll(async () => {
        await page.mouse.wheel(0, 5000)
        return entries.count()
      })
      .toBeGreaterThan(first || 20)
    await pick(page, page.getByLabel("Document Type"), "Record")
    await pick(page, page.getByLabel("Action"), "Create")
    await pick(page, page.getByLabel("User"), creds.admin.name)
    await page.getByLabel("Search by document ID").fill("H29")
    await expect(entries).toHaveCount(1)
    await page.getByLabel("From").fill("2020-01-01")
    await page.getByLabel("To", { exact: true }).fill("2020-01-02")
    await expect(page.getByText("No audit logs found")).toBeVisible()
    await page.getByLabel("To", { exact: true }).fill("")
    await page.getByRole("main").getByRole("link", { name: "H29" }).click()
    await expect.poll(() => ids(page)).toContain("H29")
  })

  test("a slow answer for an old filter does not replace the newer one", async ({ page }) => {
    const projectId = await labProject(page)
    await page.goto(`/projects/${projectId}`)
    await page.getByRole("tab", { name: "Activity" }).click()
    const badges = page.getByRole("main").getByText(/^(project|model|record)$/)
    await expect(badges.first()).toBeVisible()
    await page.route(/audit-logs\?.*document_type=record/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500))
      await route.continue()
    })
    const late = page.waitForResponse(/document_type=record/)
    await pick(page, page.getByLabel("Document Type"), "Record")
    await pick(page, page.getByLabel("Document Type"), "Project")
    await expect(badges).toHaveText(["project"])
    await late
    await page.waitForTimeout(300)
    await expect(badges).toHaveText(["project"])
  })

  test("the start page, the guide, the New menu, the theme and the old addresses", async ({ page }) => {
    const projectId = await labProject(page)
    const goTo = async (link: Locator, url: RegExp) => {
      await page.goto("/")
      await link.click()
      await expect(page).toHaveURL(url)
    }
    const main = page.getByRole("main")
    await goTo(main.getByRole("link", { name: /projects$/ }).first(), /\/projects$/)
    await goTo(main.getByRole("link", { name: "View all", exact: true }), /\/projects$/)
    await goTo(main.locator(`a[href$="/projects/${projectId}"]`), new RegExp(`/projects/${projectId}$`))
    await goTo(main.getByRole("link", { name: "Open audit logs" }), /\/admin\/audit-logs$/)
    await goTo(main.getByRole("link", { name: "Open user management" }), /\/admin\/users$/)
    await goTo(page.getByRole("link", { name: /Documentation|Docs|Guide/ }).first(), /\/docs$/)
    await button(page, "Defining Models").click()
    await expect(page.getByText(/free-text data/)).toBeVisible()

    const dark = page.locator("html.dark")
    await button(page, "Switch to dark theme").click()
    await expect(dark).toHaveCount(1)
    await page.reload()
    await button(page, "Switch to light theme").click()
    await expect(dark).toHaveCount(0)

    for (const [item, check] of [
      ["New Record", () => expect(page.getByRole("dialog", { name: /Add record/ })).toBeVisible()],
      ["Import from TSV", () => expect(page.getByRole("dialog").getByText(/Drop a .tsv file here/)).toBeVisible()],
      ["Upload Images", () => expect(page).toHaveURL(/\/upload\/images$/)],
      ["Upload Protocol", () => expect(page).toHaveURL(/\/upload\/protocols$/)],
      ["New Model", () => expect(page.getByRole("dialog", { name: "Create New Model" })).toBeVisible()],
      ["New Project", () => expect(page).toHaveURL(/\/projects\/new$/)],
    ] as const) {
      await page.goto(`/projects/${projectId}/models/sample`)
      await button(page, "New").click()
      await page.getByRole("menuitem", { name: item }).click()
      await check()
    }

    for (const [old, now] of [
      ["/users", "/admin/users"],
      ["/audit-logs", "/admin/audit-logs"],
      ["/project-form", "/projects/new"],
      [`/projects/${projectId}/sample`, `/projects/${projectId}/models/sample`],
      [`/projects/${projectId}/sample/records?q=S1`, `/projects/${projectId}/models/sample/records?q=S1`],
      [`/projects/${projectId}/sample/images`, `/projects/${projectId}/models/sample/images`],
    ]) {
      await page.goto(old)
      expect(page.url().endsWith(now), page.url()).toBe(true)
    }
    await logout(page, creds.admin.name)

    await page.setViewportSize({ width: 390, height: 844 })
    await loginAs(page)
    await button(page, "Toggle Sidebar").first().click()
    await page.getByRole("dialog").getByRole("link", { name: "Projects", exact: true }).click()
    await expect(page).toHaveURL(/\/projects$/)
    await expect(page.getByRole("dialog")).toBeHidden() // the menu does not stay over the page
  })

  test("two people change the same record at the same time: both changes stay", async ({ page, browser }) => {
    const projectId = await labProject(page)
    const other = await (await browser.newContext()).newPage()
    await loginAs(other)
    for (const p of [page, other]) {
      await p.goto(recordsPath(projectId))
      await button(p, "Edit D1_S2").click()
    }
    const change = async (p: Page, key: string, value: string) => {
      await p.getByRole("dialog").locator(`[data-field="${key}"] input`).fill(value)
      await button(p.getByRole("dialog"), "Save changes").click()
      await expect(p.getByRole("dialog")).toBeHidden()
    }
    await change(page, "note", "from one")
    await change(other, "amount", "77")
    await expect(other.getByRole("cell", { name: "from one", exact: true })).toBeVisible()

    // deleted by one while the other still has it open
    await button(page, "Edit D1_S1").click()
    await button(other, "Delete D1_S1").click()
    await button(other.getByRole("alertdialog"), "Delete record").click()
    await expect(button(other, "View D1_S1")).toHaveCount(0)
    await page.getByRole("dialog").locator('[data-field="note"] input').fill("too late")
    await button(page.getByRole("dialog"), "Save changes").click()
    await expect(page.getByText(/not found|does not exist/i).first()).toBeVisible()
    await other.context().close()
  })

  test("what cannot be loaded says so, is not asked for again and again, and comes with Try again", async ({ page }) => {
    const projectId = await labProject(page)
    const project = `/projects/${projectId}`
    const main = page.getByRole("main")
    const entries = page.getByRole("button", { name: "View Changes" })
    for (const [address, request, what, there, first] of [
      ["/", "**/api/lookup", "stats", main.getByText(/records you can see/)],
      ["/projects", "**/api/projects?*", "the projects", main.getByText(projectId).first()],
      [project, `**/api${project}/lookup?detail=true`, "this project", button(main, "New Model")],
      [project, `**/api${project}/audit-logs?*`, "the activity", entries.first(), () => page.getByRole("tab", { name: "Activity" }).click()],
      [recordsPath(projectId, "donor"), "**/models/donor/records?*", "the records", button(main, "View D1")],
      [`${project}/models/donor/images`, "**/models/donor/links?*", "the images", main.getByText("No images yet")],
      ["/admin/users", "**/api/users?*", "the users", button(main, `Edit user ${creds.admin.name}`), () => page.getByLabel("Search users").fill(creds.admin.name)],
      ["/admin/audit-logs", "**/api/audit-logs?*", "the audit logs", entries.first(), () => pick(page, page.getByLabel("Document Type"), "Project")],
    ] as [string, string, string, Locator, (() => Promise<void>)?][]) {
      let asked = 0
      await page.route(request, (route) => (asked++, down(route)))
      await page.goto(address)
      await first?.()
      await expect(page.getByText(`Couldn't load ${what}`), address).toBeVisible()
      const before = asked
      await page.waitForTimeout(400)
      expect(asked, address).toBe(before)
      await page.unroute(request)
      await button(page, "Try again").click()
      await expect(there, address).toBeVisible()
    }
  })

  test("a short network failure: an open form stays, no delete without its warning, no sign-out", async ({ page }) => {
    const projectId = await labProject(page)
    const project = `**/api/projects/${projectId}`
    let answer = () => {}
    const slow = new Promise<void>((done) => (answer = done))
    await page.route(`${project}/schema`, async (route) => (await slow, route.continue()))
    await page.goto(recordsPath(projectId))
    await button(page, "Add Record").click()
    const note = page.getByRole("dialog").locator('[data-field="note"] input')
    await note.fill("half typed")
    answer() // the first refresh of the project arrives while somebody types
    await page.waitForTimeout(2100) // the same question within two seconds is answered from memory
    await expect(note).toHaveValue("half typed")
    await page.unrouteAll()
    for (const address of [project, `${project}/schema`]) await page.route(address, (route) => route.abort())
    await page.evaluate(() => ["offline", "online"].forEach((change) => dispatchEvent(new Event(change))))
    await expect(page.getByText("Could not reach the server. Check your connection and try again.")).toHaveCount(1)
    await expect(note).toHaveValue("half typed")
    await page.unrouteAll()
    await page.keyboard.press("Escape")

    await page.route("**/related_records?*", down)
    await button(page, "Delete D1_S1").click()
    await expect(page.getByText("the server is down")).toBeVisible()
    await expect(page.getByRole("alertdialog")).toHaveCount(0)
    await page.unrouteAll()

    await page.route(`${project}/lookup`, down)
    await page.reload()
    await button(page, "Model actions").click()
    for (const action of ["Edit model", "Delete model"])
      await expect(page.getByRole("menuitem", { name: action })).toHaveAttribute("aria-disabled", "true")
    await page.unrouteAll()

    let checks = 0
    await page.route("**/api/auth/login", (route) => (++checks === 1 ? route.abort() : route.continue()))
    await page.reload()
    await expect(button(page, "View D1_S1")).toBeVisible()
    expect(checks).toBeLessThan(5)
  })
})
