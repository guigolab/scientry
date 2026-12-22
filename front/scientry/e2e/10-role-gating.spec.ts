import { expect, test, type Page } from "@playwright/test"
import { creds, describeE2E, fixtures, loginAs, logout, skipOrFail } from "./helpers"

type Persona = "admin" | "projectManager" | "dataManager" | "researcher"
const ROLE_LABEL: Record<Persona, RegExp> = {
  admin: /admin/i,
  projectManager: /project manager/i,
  dataManager: /data manager/i,
  researcher: /researcher/i,
}
const PERSONAS = Object.keys(ROLE_LABEL) as Persona[]

const recordsUrl = () => `/projects/${fixtures.projectId}/models/${fixtures.modelName}/records`

function needModel() {
  skipOrFail(!fixtures.projectId || !fixtures.modelName, "Set E2E_PROJECT_ID and E2E_MODEL_NAME")
}

async function expectNoSheet(page: Page) {
  // Deep links are consumed on load; give the effect time to run, then assert nothing opened.
  await page.waitForLoadState("networkidle")
  await expect(page.getByRole("dialog")).toHaveCount(0)
}

describeE2E("Login, logout and landing page per role", () => {
  for (const persona of PERSONAS) {
    test(`${persona} lands on the dashboard showing their role, then signs out`, async ({ page }) => {
      await loginAs(page, persona)
      await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible()
      await expect(page.getByText(ROLE_LABEL[persona]).first()).toBeVisible()
      await logout(page, creds[persona].name)
      // A protected page must bounce back to the login form once signed out.
      await page.goto("/projects")
      await expect(page).toHaveURL(/\/login/)
    })
  }

  test("wrong password shows an inline error and stays on /login", async ({ page }) => {
    await page.goto("/login")
    await page.getByLabel("Username").fill(creds.admin.name || "admin")
    await page.getByLabel("Password").fill("definitely-wrong-password")
    await page.getByRole("button", { name: /sign in/i }).click()
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByText(/invalid|incorrect|wrong|unauthor|failed/i).first()).toBeVisible()
  })
})

describeE2E("/projects/new is limited to admin and project manager", () => {
  for (const persona of ["admin", "projectManager"] as const) {
    test(`${persona} can open the create-project page`, async ({ page }) => {
      await loginAs(page, persona)
      await page.goto("/projects/new")
      await expect(page.getByRole("heading", { name: "Create Project" })).toBeVisible()
    })
  }
  for (const persona of ["dataManager", "researcher"] as const) {
    test(`${persona} is sent to /unauthorized`, async ({ page }) => {
      await loginAs(page, persona)
      await page.goto("/projects/new")
      await expect(page).toHaveURL(/\/unauthorized/)
      await expect(page.getByText(/don.t have access/i).first()).toBeVisible()
    })
  }
})

describeE2E("Write controls and ?action= deep links on a model", () => {
  test("researcher sees no write controls and the deep links do nothing", async ({ page }) => {
    needModel()
    await loginAs(page, "researcher")
    await page.goto(recordsUrl())
    for (const name of [/^add record$/i, /^import$/i, /^edit in grid$/i]) {
      await expect(page.getByRole("button", { name })).toHaveCount(0)
    }
    await page.goto(`${recordsUrl()}?action=new-record`)
    await expectNoSheet(page)
    await page.goto(`${recordsUrl()}?action=import-tsv`)
    await expectNoSheet(page)
    await page.goto(`/projects/${fixtures.projectId}?action=new-model`)
    await expectNoSheet(page)
    await expect(page.getByRole("button", { name: /^new model$/i })).toHaveCount(0)
  })

  test("data manager can add records and import but cannot create models", async ({ page }) => {
    needModel()
    await loginAs(page, "dataManager")
    await page.goto(`${recordsUrl()}?action=new-record`)
    await expect(page.getByRole("dialog")).toBeVisible()
    await expect(page.getByRole("button", { name: /create record/i })).toBeVisible()
    await page.goto(`${recordsUrl()}?action=import-tsv`)
    await expect(page.getByRole("dialog").getByText(/import records from tsv/i)).toBeVisible()
    await page.goto(`/projects/${fixtures.projectId}?action=new-model`)
    await expectNoSheet(page)
    await expect(page.getByRole("button", { name: /^new model$/i })).toHaveCount(0)
  })

  test("project manager of the project can create models", async ({ page }) => {
    skipOrFail(!fixtures.projectId, "Set E2E_PROJECT_ID")
    await loginAs(page, "projectManager")
    await page.goto(`/projects/${fixtures.projectId}?action=new-model`)
    await expect(page.getByRole("dialog").getByText(/create new model/i)).toBeVisible()
  })

  test("legacy Vue .../records/edit URL lands on the records page", async ({ page }) => {
    needModel()
    await loginAs(page, "admin")
    await page.goto(`/projects/${fixtures.projectId}/models/${fixtures.modelName}/records/edit`)
    await expect(page).toHaveURL(/\/records(\?|$)/)
    await expect(page.getByRole("button", { name: /^add record$/i })).toBeVisible()
  })
})
