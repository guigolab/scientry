#!/usr/bin/env node
/**
 * Soft-skip Playwright on Node < 20 (Next 16 / Playwright engines).
 * Exit 0 so local/CI sandboxes on Node 18 stay green.
 */
const major = Number(process.versions.node.split(".")[0])
if (major < 20) {
  if (process.env.E2E_REQUIRED === "1") {
    console.error(`E2E_REQUIRED=1 but Node ${process.version} is too old for Playwright (needs >= 20).`)
    process.exit(1)
  }
  console.log(
    `Skipping Playwright (needs Node >= 20; current ${process.version}). See e2e/README.md`
  )
  process.exit(0)
}

const { spawnSync } = require("node:child_process")
const result = spawnSync("npx", ["playwright", "test", ...process.argv.slice(2)], {
  stdio: "inherit",
  shell: process.platform === "win32",
})
process.exit(result.status ?? 1)
