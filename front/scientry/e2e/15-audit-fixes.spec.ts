import { randomBytes } from "node:crypto"
import { readFile } from "node:fs/promises"
import { expect, test } from "@playwright/test"
import { addProject, describeE2E, loginAs, newProject, post, recordsPath, uniqueName } from "./helpers"

describeE2E("Audit fixes", () => {
  test("a project and a model with & and é in the name open by click and by link", async ({ page }) => {
    const name = uniqueName("e2e_A&é")
    await newProject(page, [], name, "Donnée & un")

    await page.goto("/projects")
    await page.getByPlaceholder(/search/i).first().fill(name)
    await page.getByRole("main").getByRole("link", { name }).first().click()
    await page.getByRole("main").getByRole("link", { name: /Donnée & un/ }).first().click()
    const tabs = page.getByRole("navigation", { name: "Model sections" })
    for (const tab of ["protocols", "images", "records"]) {
      await tabs.getByRole("link", { name: new RegExp(`^${tab}`, "i") }).click()
      await expect(page).toHaveURL(new RegExp(`/${tab}$`))
    }

    await page.getByRole("button", { name: "Add Record" }).click()
    await page.getByRole("dialog").locator('[data-field="sid"] input').fill("S1")
    await page.getByRole("dialog").getByRole("button", { name: "Create record" }).click()
    await expect(page.getByRole("button", { name: "View S1" })).toBeVisible()
    await page.reload()
    await expect(page.getByRole("button", { name: "View S1" })).toBeVisible()
  })

  test("records with / % & ? # or a space in the id can be edited and deleted", async ({ page }) => {
    const projectId = await newProject(page, [{ key: "note", type: "text" }])
    const ids = ["a/b", "50% & é", "x?y#z"]
    for (const sid of ids) await post(page, recordsPath(projectId), { sid })

    await page.goto(recordsPath(projectId))
    for (const [i, sid] of ids.entries()) {
      await page.getByRole("button", { name: `Edit ${sid}`, exact: true }).click()
      const form = page.getByRole("dialog")
      await form.locator('[data-field="note"] input').fill(`note ${i}`)
      await form.getByRole("button", { name: "Save changes" }).click()
      await expect(page.getByText(`note ${i}`, { exact: true })).toBeVisible()

      await page.getByRole("button", { name: `Delete ${sid}`, exact: true }).click()
      await page.getByRole("alertdialog").getByRole("button", { name: "Delete record" }).click()
      await expect(page.getByRole("button", { name: `Delete ${sid}`, exact: true })).toHaveCount(0)
      await expect(page.getByRole("button", { name: /^View / })).toHaveCount(ids.length - 1 - i)
    }
  })

  test("a 12 MB protocol comes back unchanged", async ({ page }) => {
    const projectId = await newProject(page)
    const file = randomBytes(12 * 1024 * 1024)

    await page.goto(`/projects/${projectId}/models/sample/upload/protocols`)
    await expect(page.getByText("0 files selected")).toBeVisible()
    await page
      .locator('input[type="file"]')
      .setInputFiles({ name: "big.bin", mimeType: "application/octet-stream", buffer: file })
    await page.getByRole("button", { name: "Upload", exact: true }).click()
    await expect(page).toHaveURL(/\/models\/sample\/protocols$/, { timeout: 30_000 })

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Download", exact: true }).click(),
    ])
    expect(file.equals(await readFile(await download.path()))).toBe(true)
  })

  test("editing one field keeps the number 007, and the history shows only that field", async ({ page }) => {
    const projectId = await newProject(page, [
      { key: "amount", type: "number" },
      { key: "note", type: "text" },
    ])
    await post(page, recordsPath(projectId), { sid: "S1", amount: "007", note: "before" })

    await page.goto(recordsPath(projectId))
    await page.getByRole("button", { name: "Edit S1" }).click()
    const form = page.getByRole("dialog")
    await form.locator('[data-field="note"] input').fill("  after  ")
    await form.getByRole("button", { name: "Save changes" }).click()
    await expect(page.getByRole("cell", { name: "after", exact: true })).toBeVisible()
    await expect(page.getByRole("cell", { name: "007", exact: true })).toBeVisible()

    await page.goto(`/projects/${projectId}`)
    await page.getByRole("tab", { name: "Activity" }).click()
    await page.getByRole("button", { name: "View Changes" }).first().click()
    const changes = page.getByRole("dialog")
    await expect(changes.getByText("note", { exact: true })).toBeVisible()
    await expect(changes.getByText("amount", { exact: true })).toHaveCount(0)
  })

  test("sorting by a column with two values shows every record once over all pages", async ({ page }) => {
    const projectId = await newProject(page, [{ key: "kind", type: "select", choices: ["A", "B"] }])
    for (let i = 0; i < 60; i++) {
      await post(page, recordsPath(projectId), { sid: `R${i}`, kind: i % 2 ? "A" : "B" })
    }

    await page.goto(`${recordsPath(projectId)}?limit=20`)
    await page.getByRole("button", { name: /sort by kind/i }).click()
    await expect(page.getByRole("cell", { name: "B", exact: true })).toHaveCount(0)

    const ids = () =>
      page.getByRole("button", { name: /^View R/ }).evaluateAll((b) => b.map((x) => x.getAttribute("aria-label")))
    const seen = new Set<string | null>()
    for (let n = 0; n < 3; n++) {
      if (n) await page.getByRole("button", { name: "Next", exact: true }).click()
      // 20 rows, and none of them was on a page before
      await expect.poll(async () => (await ids()).filter((id) => !seen.has(id)).length).toBe(20)
      for (const id of await ids()) seen.add(id)
    }
    expect(seen.size).toBe(60)
  })

  test("the dates of the history filter are days in the browser's time zone", async ({ browser }) => {
    // a zone where it is another day than in UTC at this moment
    const timezoneId = new Date().getUTCHours() < 11 ? "Pacific/Pago_Pago" : "Pacific/Kiritimati"
    const day = (n: number) =>
      new Intl.DateTimeFormat("sv-SE", { timeZone: timezoneId }).format(Date.now() + n * 86_400_000)
    const context = await browser.newContext({ timezoneId })
    const page = await context.newPage()
    const projectId = await newProject(page)

    await page.goto(`/projects/${projectId}`)
    await page.getByRole("tab", { name: "Activity" }).click()
    const entries = page.getByRole("button", { name: "View Changes" })
    await expect(entries.first()).toBeVisible()
    const dates = page.locator('input[type="date"]')
    await dates.first().fill(day(1))
    await expect(entries).toHaveCount(0)
    await dates.last().fill(day(0))
    await dates.first().fill(day(0))
    await expect(entries.first()).toBeVisible()
    await context.close()
  })

  test("renaming an attribute moves the values of the records to the new name", async ({ page }) => {
    const projectId = await newProject(page, [{ key: "colour", type: "text" }])
    await post(page, recordsPath(projectId), { sid: "S1", colour: "blue" })

    await page.goto(`/projects/${projectId}/models/sample`)
    await page.getByRole("button", { name: "Model actions" }).click()
    await page.getByRole("menuitem", { name: "Edit model" }).click()
    const form = page.getByRole("dialog")
    await form.getByText(/enable override mode/i).click()
    await form.locator("#attr-key-1").fill("hue")
    await expect(form.getByText(/moves the values stored under "colour" to the new name/)).toBeVisible()
    await form.getByRole("button", { name: "Update Model" }).click()
    await expect(form).toBeHidden()

    await page.goto(recordsPath(projectId))
    await expect(page.getByRole("columnheader", { name: /hue/i })).toBeVisible()
    await expect(page.getByRole("columnheader", { name: /colour/i })).toHaveCount(0)
    await expect(page.getByRole("cell", { name: "blue", exact: true })).toBeVisible()
  })

  test("a chart shows options that look like HTML or CSS as text, each in its own colour", async ({ page }) => {
    const options = ["a;b", "</style><b>x", '"quoted"']
    const projectId = await newProject(page, [{ key: "kind", type: "select", choices: options }])
    for (const [i, kind] of options.entries()) await post(page, recordsPath(projectId), { sid: `S${i}`, kind })

    await page.goto(recordsPath(projectId))
    await page.getByRole("button", { name: "Chart", exact: true }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByRole("combobox").first().click()
    await page.getByRole("option", { name: /kind/i }).click()
    await dialog.getByRole("button", { name: "Generate Chart" }).click()

    const chart = page.locator('[data-slot="chart"]').first()
    for (const name of options) await expect(chart.locator("svg").first()).toContainText(name)
    await expect(chart.locator("b")).toHaveCount(0)
    // the bars are drawn a moment after their labels
    const colours = () =>
      chart
        .locator(".recharts-bar-rectangle path")
        .evaluateAll((bars) => new Set(bars.map((bar) => getComputedStyle(bar).fill)).size)
    await expect.poll(colours).toBe(options.length)
  })

  test("an old value that no longer fits does not block a change of another field", async ({ page }) => {
    const code = { key: "code", type: "text" }
    const note = { key: "note", type: "text" }
    const projectId = await newProject(page, [code, note])
    await post(page, recordsPath(projectId), { sid: "S1", code: "old" })
    const sid = { key: "sid", type: "text", required: true }
    const fields = [sid, { ...code, regex: "^[A-Z]{2}-\\d+$" }, note]
    await post(page, `/projects/${projectId}/models/sample`, { name: "sample", fields, id_format: ["sid"], override: true }, "PUT")

    await page.goto(recordsPath(projectId))
    await page.getByRole("button", { name: "Edit S1" }).click()
    const form = page.getByRole("dialog")
    await form.locator('[data-field="note"] input').fill("changed")
    await form.locator('[data-field="code"] input').fill("new")
    await form.getByRole("button", { name: "Save changes" }).click()
    await expect(form.getByText(/does not match required pattern/)).toBeVisible()
    await form.locator('[data-field="code"] input').fill("old")
    await form.getByRole("button", { name: "Save changes" }).click()
    await expect(page.getByRole("cell", { name: "changed", exact: true })).toBeVisible()
  })

  test("an export updates the same record, also with a date in its id that has no zeros", async ({ page }) => {
    await loginAs(page)
    const field = (key: string, type = "text", required = false) => ({ key, type, required })
    const fields = [field("who", "text", true), field("day", "date", true), field("strand"), field("note")]
    const projectId = await addProject(page, [{ name: "sample", description: "", fields, id_format: ["who", "day"] }])
    await post(page, recordsPath(projectId), { who: "P1", day: "2024-1-5", strand: "+", note: "first" })

    await page.goto(recordsPath(projectId))
    await page.getByRole("button", { name: "Export", exact: true }).click()
    const sheet = page.getByRole("dialog")
    const download = page.waitForEvent("download")
    await sheet.getByRole("button", { name: "Export TSV" }).click()
    const file = (await readFile(await (await download).path())).toString()
    expect(file).toContain("P1\t2024-1-5\t+\tfirst")

    await page.getByRole("button", { name: "Import", exact: true }).click()
    const buffer = Buffer.from(file.replace("first", "corrected"))
    await sheet.locator("#tsv-file-input").setInputFiles({ name: "e.tsv", mimeType: "text/tab-separated-values", buffer })
    for (let i = 0; i < 2; i++) await sheet.getByRole("button", { name: "Next" }).click()
    await sheet.getByRole("radio", { name: /update/i }).click()
    await sheet.getByRole("button", { name: "Next" }).click()
    await sheet.getByRole("button", { name: "Upload" }).click()
    await expect(sheet.getByText("Import complete")).toBeVisible()
    await sheet.getByRole("button", { name: "Done" }).click()
    await expect(page.getByRole("cell", { name: "corrected", exact: true })).toBeVisible()
    await expect(page.getByRole("button", { name: /^View / })).toHaveCount(1)

    await page.getByRole("button", { name: "Edit P1_2024-1-5" }).click()
    await expect(sheet.locator('[data-field="day"] input')).toHaveValue("2024-1-5")
  })

  test("shortcuts do nothing behind a dialog, and closing it gives the focus back", async ({ page }) => {
    const projectId = await newProject(page)
    await post(page, recordsPath(projectId), { sid: "S1" })

    await page.goto(recordsPath(projectId))
    const button = page.getByRole("button", { name: "Delete S1", exact: true })
    await button.click()
    const question = page.getByRole("alertdialog")
    await expect(question).toBeVisible()
    await page.keyboard.press("n")
    await page.keyboard.press("Escape")
    await expect(question).toBeHidden()
    await expect(button).toBeFocused()
    await page.keyboard.press("n")
    await expect(page.getByRole("dialog", { name: /add record/i })).toBeVisible()
  })

  test("an admin sets a new password for a user", async ({ page }) => {
    const name = uniqueName("e2e_user")
    await loginAs(page)
    await post(page, "/users", { name, password: "first-password", role: "researcher", projects: [] })

    await page.goto("/admin/users")
    await page.getByRole("button", { name: `Edit user ${name}` }).click()
    const form = page.getByRole("dialog")
    await form.getByLabel("New password").fill("short")
    await form.getByRole("button", { name: "Update User" }).click()
    await expect(form.getByText(/at least 8 characters/)).toBeVisible()
    await form.getByLabel("New password").fill("second-password")
    await form.getByRole("button", { name: "Update User" }).click()
    await expect(form).toBeHidden()

    const login = (password: string) => page.request.post("/api/auth/login", { data: { name, password } })
    expect((await login("first-password")).status()).toBe(400)
    expect((await login("second-password")).status()).toBe(200)
  })
})
