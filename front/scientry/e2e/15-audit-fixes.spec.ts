import { randomBytes } from "node:crypto"
import { readFile, utimes, writeFile } from "node:fs/promises"
import { expect, test, type Locator, type Route } from "@playwright/test"
import { addProject, describeE2E, loginAs, newProject, post, recordsPath, uniqueName } from "./helpers"

describeE2E("Audit fixes", () => {
  test("numbers and dates change only by typing, and text that is none does not erase them", async ({ page }) => {
    const projectId = await newProject(page, [
      { key: "amount", type: "number" },
      { key: "day", type: "date" },
    ])
    await post(page, recordsPath(projectId), { sid: "S1", amount: 12.5, day: "2024-01-15" })
    const stored = async () => {
      const { amount, day } = await (await page.request.get(`/api${recordsPath(projectId)}/S1`)).json()
      return [amount, day]
    }
    const scrollAndPressDown = async (input: Locator) => {
      const before = await input.inputValue()
      await input.click()
      await page.mouse.wheel(0, 300)
      await input.press("ArrowDown")
      await expect(input).toHaveValue(before)
    }

    await page.goto(recordsPath(projectId))
    await page.getByRole("button", { name: "Edit in grid" }).click()
    const amount = page.getByLabel("amount for S1")
    const day = page.getByLabel("day for S1")
    await scrollAndPressDown(amount)
    await scrollAndPressDown(day)
    await amount.fill("7 ml")
    await expect(page.getByText("amount is not a valid number")).toBeVisible()
    await day.fill("2024-0")
    await expect(page.getByText(/day is not a valid date/)).toBeVisible()
    expect(await stored()).toEqual([12.5, "2024-01-15"])
    await page.getByRole("button", { name: "Done" }).click()
    await page.getByRole("button", { name: "Leave" }).click()

    await page.getByRole("button", { name: "Edit S1" }).click()
    const form = page.getByRole("dialog")
    const field = form.locator('[data-field="amount"] input')
    await scrollAndPressDown(field)
    await field.fill("1,5")
    await form.getByRole("button", { name: "Save changes" }).click()
    await expect(form.getByText("1,5 is not a valid number")).toBeVisible()
    await field.fill("1.5")
    await form.getByRole("button", { name: "Save changes" }).click()
    await expect(form).toBeHidden()
    expect(await stored()).toEqual([1.5, "2024-01-15"])
  })

  test("the grid says Saved only when everything in the row is stored", async ({ page }) => {
    const projectId = await newProject(page, [
      { key: "amount", type: "number" },
      { key: "note", type: "text" },
    ])
    await post(page, recordsPath(projectId), { sid: "S1", amount: 7 })
    const stored = async () => (await (await page.request.get(`/api${recordsPath(projectId)}/S1`)).json()).note

    await page.goto(recordsPath(projectId))
    await page.getByRole("button", { name: "Edit in grid" }).click()
    const grid = page.getByRole("dialog", { name: /^Editing/ })
    const amount = grid.getByLabel("amount for S1")
    const note = grid.getByLabel("note for S1")
    const done = async (answer: string) => {
      await grid.getByRole("button", { name: "Done" }).click()
      await page.getByRole("alertdialog").getByRole("button", { name: answer }).click()
    }

    // a refused value stays open while another cell and a new row are saved
    await amount.fill("7 ml")
    await expect(grid.getByLabel(/Save failed/)).toBeVisible()
    await note.fill("blue")
    await expect.poll(stored).toBe("blue")
    await grid.getByRole("button", { name: "Add Record" }).click()
    await grid.getByLabel("sid for new record").fill("S2")
    await grid.getByRole("button", { name: "Save new record" }).click()
    await expect(grid.getByLabel("note for S2")).toBeVisible()
    await expect(amount).toHaveValue("7 ml")
    await expect(grid.getByLabel(/Save failed/)).toBeVisible()
    await done("Stay")
    await amount.fill("8")
    await expect(grid.getByLabel("Saved")).toHaveCount(2)

    // typing goes on while the save before is still on its way
    const held: Route[] = []
    await page.route(/\/records\/S1$/, (route) => (route.request().method() === "PUT" ? void held.push(route) : route.continue()))
    const letGo = async () => {
      await expect.poll(() => held.length).toBe(1)
      await Promise.all([page.waitForResponse(/\/records\/S1$/), held.pop()?.continue()])
    }
    await note.fill("1:1")
    await expect.poll(() => held.length).toBe(1)
    await note.fill("1:10")
    await page.waitForTimeout(800) // the newer text waits: sent now, it could arrive before the older one
    await letGo()
    await done("Stay")
    await letGo()
    await expect(grid.getByLabel("Saved")).toHaveCount(2)
    expect(await stored()).toBe("1:10")
  })

  test("a login that runs out keeps typed text: sign in in another tab, then save", async ({ page, context }) => {
    const projectId = await newProject(page)
    await page.goto(recordsPath(projectId))
    await page.getByRole("button", { name: "Add Record" }).click()
    const form = page.getByRole("dialog")
    await form.locator('[data-field="sid"] input').fill("S1")
    await context.clearCookies()
    await form.getByRole("button", { name: "Create record" }).click()
    await expect(page.getByText(/Your login has run out/)).toBeVisible()

    const tab = await context.newPage()
    await loginAs(tab)
    await form.getByRole("button", { name: "Create record" }).click()
    await expect(page.getByRole("button", { name: "View S1" })).toBeVisible()

    // the same on pages: chosen files, and a new project, which asks the server while it is typed
    await tab.goto(`/projects/${projectId}/models/sample/upload/protocols`)
    await tab.locator('input[type="file"]').setInputFiles({ name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("a") })
    const project = await context.newPage()
    await project.goto("/projects/new")
    await project.getByLabel("Project Name").fill("typed before")
    await context.clearCookies()
    await tab.getByRole("button", { name: "Upload", exact: true }).click()
    await expect(tab.getByText(/Your login has run out/)).toBeVisible()
    await Promise.all([project.waitForResponse((r) => r.status() === 401), project.getByLabel("Project Version").fill("1")])
    await project.waitForTimeout(500) // a page that leaves needs a moment
    await expect(project.getByLabel("Project Name")).toHaveValue(/typed/)
    await expect(tab.getByText("1 file selected")).toBeVisible()
  })

  test("a corrected file can be chosen again, before and after a failed import", async ({ page }, testInfo) => {
    const projectId = await newProject(page, [{ key: "amount", type: "number" }])
    await page.goto(recordsPath(projectId))
    await page.getByRole("button", { name: "Import", exact: true }).click()
    const sheet = page.getByRole("dialog")
    const file = testInfo.outputPath("amounts.tsv")
    let minutes = 0
    const choose = async (amount: string) => {
      await writeFile(file, `sid\tamount\nS1\t${amount}\n`)
      await utimes(file, new Date(), new Date(2024, 0, 1, 0, ++minutes)) // the browser compares whole seconds
      const [picker] = await Promise.all([page.waitForEvent("filechooser"), sheet.locator('label[for="tsv-file-input"]').click()])
      await picker.setFiles(file)
      await expect(sheet.getByText("Found 2 columns")).toBeVisible()
    }
    const upload = async () => {
      for (let i = 0; i < 3; i++) await sheet.getByRole("button", { name: "Next" }).click()
      await sheet.getByRole("button", { name: "Upload" }).click()
    }

    await choose("one")
    await choose("two")
    await upload()
    await expect(sheet.getByText(/amount is not a valid number/)).toBeVisible()
    await expect(sheet.getByText(/go back and choose it again/)).toBeVisible()
    for (let i = 0; i < 3; i++) await sheet.getByRole("button", { name: "Back" }).click()
    await choose("2")
    await upload()
    await expect(sheet.getByText("Import complete")).toBeVisible()
  })

  test("a project and a model with & and é in the name open by click and by link", async ({ page }) => {
    const name = uniqueName("e2e_A&é")
    const projectId = await newProject(page, [], name, "Donnée & un")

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

    // the server does not know the name in other letters: say so instead of showing a model without records
    await page.goto(recordsPath(projectId, "donnée & un"))
    await expect(page.getByText("Model not found")).toBeVisible()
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
