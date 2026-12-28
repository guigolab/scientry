// Seeds the fixtures the e2e specs expect (see README.md). Safe to re-run: "already exists" answers are ignored.
//   SEED_ADMIN_USER=... SEED_ADMIN_PASSWORD=... node e2e/seed.mjs      (API defaults to http://127.0.0.1:5010/api)
// Test-only values: never point this at a production API.
const API = process.env.SEED_API ?? "http://127.0.0.1:5010/api"
const adminUser = process.env.SEED_ADMIN_USER
const adminPassword = process.env.SEED_ADMIN_PASSWORD
if (!adminUser || !adminPassword) throw new Error("Set SEED_ADMIN_USER and SEED_ADMIN_PASSWORD")

const PASSWORD = process.env.SEED_PASSWORD ?? "e2e-test-password"
const MAIN = "e2e_main_1"
const OTHER = "e2e_other_1"
let cookie = ""
let csrf = ""

async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie, "X-CSRF-TOKEN": csrf } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  if (path === "/auth/login" && res.ok) {
    const cookies = res.headers.getSetCookie().map((c) => c.split(";")[0])
    cookie = cookies.join("; ")
    csrf = cookies.find((c) => c.startsWith("csrf_access_token="))?.split("=")[1] ?? ""
  }
  return { ok: res.ok, status: res.status, text }
}

async function must(method, path, body, okStatuses = []) {
  const r = await call(method, path, body)
  if (r.ok || okStatuses.includes(r.status)) return r
  throw new Error(`${method} ${path} -> ${r.status} ${r.text}`)
}

const text = (key, extra = {}) => ({ key, type: "text", required: true, ...extra })
const project = (name, models) => ({ name, version: "1", description: "E2E fixture project", models })
const sample = { name: "sample", fields: [text("sample_id"), text("notes", { required: false })], id_format: ["sample_id"] }
const multi = {
  name: "multi",
  fields: [text("sample_id"), { key: "tags", type: "select", multi: true, required: false, choices: ["alpha", "beta", "gamma"] }],
  id_format: ["sample_id"],
}

// the server answers before its first-admin bootstrap has finished: retry the login for a while
for (let attempt = 0; ; attempt++) {
  const r = await call("POST", "/auth/login", { name: adminUser, password: adminPassword })
  if (r.ok) break
  if (attempt >= 30) throw new Error(`login failed after ${attempt} tries: ${r.status} ${r.text}`)
  await new Promise((resolve) => setTimeout(resolve, 2000))
}
// 400/409 = already seeded (create_project returns an error when the id exists)
await must("POST", "/projects", project("e2e_main", [sample, multi]), [400, 409])
await must("POST", "/projects", project("e2e_other", [sample]), [400, 409])

const users = [
  ["e2e_pm", "project_manager", [MAIN]],
  ["e2e_dm", "data_manager", [MAIN]],
  ["e2e_researcher", "researcher", [MAIN]],
  ["e2e_target", "researcher", [MAIN, OTHER]],
]
for (const [name, role, projects] of users) {
  await must("POST", "/users", { name, password: PASSWORD, role, projects }, [400, 409])
}

await must("POST", `/projects/${MAIN}/models/sample/records`, { sample_id: "seed_1", notes: "seed record" }, [400, 409])

console.log(`export E2E_ADMIN_USER=${adminUser} E2E_ADMIN_PASSWORD=<admin password>
export E2E_PM_USER=e2e_pm E2E_PM_PASSWORD=${PASSWORD}
export E2E_DM_USER=e2e_dm E2E_DM_PASSWORD=${PASSWORD}
export E2E_RESEARCHER_USER=e2e_researcher E2E_RESEARCHER_PASSWORD=${PASSWORD}
export E2E_TARGET_USER=e2e_target
export E2E_PROJECT_ID=${MAIN} E2E_OTHER_PROJECT_ID=${OTHER} E2E_MODEL_NAME=sample E2E_MULTI_MODEL_NAME=multi`)
