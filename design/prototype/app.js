// Scientry · Lab Tape prototype. Vanilla JS, hash routing, no build step.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmt = (n) => n.toLocaleString("en-US");
const icon = (n, cls = "") => `<i data-lucide="${n}" class="i ${cls}"></i>`;
const M = Object.fromEntries(MODELS.map((m) => [m.name, m]));
const P = Object.fromEntries(PROJECTS.map((p) => [p.id, p]));
const U = Object.fromEntries(USERS.map((u) => [u.initials, u]));

const S = {
  role: localGet("role") || "admin", theme: localGet("theme") || "light",
  sel: null, editing: false, sheet: null, step: 0, focus: null, pinned: null, sort: ["collected", "desc"],
  filters: [{ k: "tissue", op: "is", v: "caudal fin" }, { k: "dpa", op: "≥", v: "7" }], chart: "tissue", auditOpen: new Set([0]),
  dashFilter: "all",
};
function localGet(k) { try { return localStorage.getItem("sci-" + k); } catch { return null; } }
function localSet(k, v) { try { localStorage.setItem("sci-" + k, v); } catch {} }

const can = {
  editData: () => ["admin", "project_manager", "data_manager"].includes(S.role),
  editSchema: () => ["admin", "project_manager"].includes(S.role),
  users: () => ["admin", "project_manager"].includes(S.role),
  audit: () => S.role === "admin",
};
const me = () => ({ admin: U.ER, project_manager: U.MR, data_manager: U.JC, researcher: U.PG })[S.role];
const readOnly = (why = ROLE_LABEL[S.role]) => `<span class="locked">${icon("lock")} Read-only · ${why}</span>`;

const tape = (m, { size = "", count = false, i = null, id = null } = {}) => {
  const mm = typeof m === "string" ? M[m] : m;
  return `<span class="tape ${size} ${mm.tape === "white" ? "white" : ""} ${i !== null ? "unroll" : ""}" style="--c:var(--t-${mm.tape});${i !== null ? `--i:${i}` : ""}">${esc(mm.label)}${count ? ` <span class="mono">${fmt(mm.records)}</span>` : ""}${id ? ` <span class="mono">${esc(id)}</span>` : ""}</span>`;
};
const stamp = (who, when) => `<span class="stamp"><b>${who}</b>${esc(when)}</span>`;
const children = (name) => MODELS.filter((m) => m.parent === name);
const lineage = (name) => { const up = []; let c = M[name]; while (c && c.parent) { c = M[c.parent]; up.unshift(c.name); } return up; };
const descend = (name) => children(name).flatMap((c) => [c.name, ...descend(c.name)]);

/* ---------------- shell ---------------- */
function shell(route, body) {
  const inProject = route.project;
  const p = inProject ? P[route.project] : null;
  return `
  <div class="app" id="app">
    <aside class="rail" aria-label="Main navigation">
      <a class="brand" href="#/"><span class="mark">${["yellow", "pink", "blue", "green"].map((t) => `<i style="--c:var(--t-${t})"></i>`).join("")}</span>scientry</a>
      <button class="switch" data-act="cmd" data-q="project:">
        <span style="min-width:0"><span style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${p ? esc(p.name) : "All projects"}</span><small>${p ? `${p.version} · ${p.archived ? "Archived" : "Active"}` : `${PROJECTS.length} projects`}</small></span>${icon("chevrons-up-down")}
      </button>
      <nav class="nav">
        <div class="nav-sec cap">Workspace</div>
        <a href="#/" class="${route.name === "dash" ? "on" : ""}">${icon("layout-dashboard")}Dashboard</a>
        <a href="#/projects" class="${route.name === "projects" || route.name === "new" ? "on" : ""}">${icon("folders")}Projects<span class="n">${PROJECTS.length}</span></a>
      </nav>
      ${p ? `<nav class="nav">
        <div class="nav-sec cap">Project</div>
        <a href="#/p/${p.id}" class="${route.name === "project" && !route.tab ? "on" : ""}">${icon("network")}Overview</a>
        <a href="#/p/${p.id}/activity" class="${route.tab === "activity" ? "on" : ""}">${icon("history")}Activity</a>
      </nav>
      <nav class="nav">
        <div class="nav-sec cap">Models · ${MODELS.length}</div>
        ${MODELS.map((m) => `<a href="#/p/${p.id}/m/${m.name}" class="${route.model === m.name ? "on" : ""}"><span class="swatch" style="--c:var(--t-${m.tape})"></span>${m.label}<span class="n">${fmt(m.records)}</span></a>`).join("")}
      </nav>` : ""}
      ${can.users() ? `<nav class="nav">
        <div class="nav-sec cap">Admin</div>
        <a href="#/admin/users" class="${route.name === "users" ? "on" : ""}">${icon("users")}Users</a>
        ${can.audit() ? `<a href="#/admin/audit" class="${route.name === "audit" ? "on" : ""}">${icon("scroll-text")}Audit log</a>` : ""}
      </nav>` : ""}
      <div class="rail-foot">
        <div class="nav-sec cap" title="Prototype only: preview each role">Preview as</div>
        <div class="role" role="group" aria-label="Preview role">${["admin", "project_manager", "data_manager", "researcher"].map((r) => `<button data-role="${r}" class="${S.role === r ? "on" : ""}" title="${ROLE_LABEL[r]}">${{ admin: "Adm", project_manager: "PM", data_manager: "DM", researcher: "Res" }[r]}</button>`).join("")}</div>
        <div class="me"><span class="av">${me().initials}</span><span style="min-width:0">${me().name}<small>${ROLE_LABEL[S.role]}</small></span>
          <button class="iconbtn" data-act="theme" aria-label="Toggle theme" style="margin-left:auto">${icon(S.theme === "dark" ? "sun" : "moon")}</button>
          <a class="iconbtn" href="#/login" aria-label="Sign out">${icon("log-out")}</a></div>
      </div>
    </aside>
    <div class="main">
      <div class="top">
        <button class="iconbtn menu-btn" data-act="nav" aria-label="Open navigation">${icon("menu")}</button>
        <div class="crumbs">${crumbs(route)}</div>
        <button class="search" data-act="cmd">${icon("search")}<span>Search records, models, people</span><kbd>⌘K</kbd></button>
      </div>
      ${p && p.archived ? `<div class="chip warn" style="margin:16px 28px 0;height:auto;padding:10px 12px">${icon("archive")} This project is archived and read-only.</div>` : ""}
      <main class="page" id="page">${body}</main>
    </div>
  </div>`;
}
function crumbs(r) {
  const sep = icon("chevron-right");
  const bits = [];
  if (["projects", "new", "project", "model"].includes(r.name)) bits.push(`<a href="#/projects">Projects</a>`);
  if (r.project) bits.push(r.name === "project" ? `<b>${esc(P[r.project].name)}</b>` : `<a href="#/p/${r.project}">${esc(P[r.project].name)}</a>`);
  if (r.model) bits.push(`<b>${M[r.model].label}</b>`);
  if (r.name === "dash") bits.push("<b>Dashboard</b>");
  if (r.name === "new") bits.push("<b>New project</b>");
  if (r.name === "users") bits.push("Admin", "<b>Users</b>");
  if (r.name === "audit") bits.push("Admin", "<b>Audit log</b>");
  return bits.join(sep);
}

/* ---------------- dashboard ---------------- */
function stackBar(models, total) {
  if (!models.length) return `<span class="mute" style="font-size:12px">No models yet</span>`;
  return `<div class="stack" role="img" aria-label="Records per model">${models.map((m, i) => `<i style="--c:var(--t-${m.tape});--i:${i};flex:${Math.max(m.records / total, 0.02)}" title="${m.label}: ${fmt(m.records)}"></i>`).join("")}</div>`;
}
function projRow(p) {
  const total = p.models.reduce((a, m) => a + m.records, 0);
  return `<a class="prow" href="#/p/${p.id === "zebrafish_regen_v2" ? p.id : "zebrafish_regen_v2"}">
    <div><h3>${esc(p.name)} <span class="chip">${p.version}</span>${p.archived ? `<span class="chip warn">Archived</span>` : ""}</h3>
      <div class="mute" style="font-size:12px;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.description || "No description")}</div></div>
    <div>${stackBar(p.models, total)}<div class="stack-key">${p.models.slice(0, 4).map((m) => `<span style="display:inline-flex;gap:5px;align-items:center"><span class="swatch" style="--c:var(--t-${m.tape});width:14px;height:8px"></span>${m.label}</span>`).join("")}${p.models.length > 4 ? `<span>+${p.models.length - 4}</span>` : ""}</div></div>
    <div class="num mono hide-md" style="text-align:right">${fmt(total)}<div class="mute" style="font-family:var(--f-ui);font-size:12px">${p.models.length} models</div></div>
    <div class="hide-md">${stamp(p.created_by, p.created)}</div>
    <span class="mute">${icon("chevron-right")}</span></a>`;
}
function feed(items, { diffs = false } = {}) {
  let day = null;
  return items.map((e, idx) => {
    const verb = { create: "created", update: "edited", delete: "deleted", upload: "uploaded", archive: "archived" }[e.action];
    const where = e.model ? tape(e.model, { size: "sm" }) : `<span class="chip">${e.type}</span>`;
    const dayHead = e.day !== day ? `<div class="day cap">${(day = e.day)}</div>` : "";
    const open = S.auditOpen.has(idx);
    return `${dayHead}<div class="ev"><span class="av light">${e.who}</span>
      <div style="min-width:0"><p><b>${U[e.who].name}</b> ${e.action === "upload" && e.type === "record" ? `imported <span class="mono">${esc(e.id.replace(/^\d+ records from /, ""))}</span> into ${where}` : `${verb} ${e.type === "file_link" ? "file" : e.type} <span class="mono">${esc(e.id)}</span>${e.model ? ` in ${where}` : ""}`}${e.meta ? ` <span class="chip ok">${e.meta}</span>` : ""}</p>
      ${diffs && e.diff ? `<button class="btn ghost sm" data-act="diff" data-i="${idx}" style="margin-top:4px;margin-left:-8px">${icon(open ? "chevron-down" : "chevron-right")}${open ? "Hide" : "Show"} ${e.diff.length} change${e.diff.length > 1 ? "s" : ""}</button>
        ${open ? `<div class="diff">${e.diff.map(([k, a, b]) => `<span class="k">${k}</span><span>${a !== null && a !== "" ? `<del>${esc(a)}</del> ` : ""}${b !== null ? `<ins>${esc(b || "∅")}</ins>` : ""}</span>`).join("")}</div>` : ""}` : ""}</div>
      <span class="when">${e.when}</span></div>`;
  }).join("");
}
function dashboard() {
  const mine = S.role === "admin" ? PROJECTS : PROJECTS.filter((p) => me().projects.includes(p.id) || p.created_by === me().initials);
  const visible = mine.filter((p) => S.dashFilter === "all" || (S.dashFilter === "archived") === p.archived);
  const total = mine.reduce((a, p) => a + p.models.reduce((b, m) => b + m.records, 0), 0);
  return `
  <div class="head"><div><h1>Good afternoon, ${me().name.split(".")[0][0].toUpperCase() + me().name.split(".")[0].slice(1)}</h1>
    <div class="sub">${ROLE_LABEL[S.role]} · ${mine.length} projects · <span class="mono">${fmt(total)}</span> records you can see</div></div>
    <div class="acts">${can.editSchema() ? `<a class="btn pri" href="#/projects/new">${icon("plus")}New project</a>` : ""}</div></div>
  <div class="grid2">
    <div style="display:flex;flex-direction:column;gap:20px;min-width:0">
      <section class="panel"><div class="ph"><h2>Your projects</h2><span class="mute" style="font-size:12px">bars show records per model</span>
        <div class="r"><div class="seg">${["all", "active", "archived"].map((f) => `<button data-dash="${f}" class="${S.dashFilter === f ? "on" : ""}">${f[0].toUpperCase() + f.slice(1)}</button>`).join("")}</div></div></div>
        ${visible.map(projRow).join("") || `<div class="empty">${icon("folder-open")}<h3>No projects here</h3><p>${can.editSchema() ? "Create one to start." : "Ask a project manager to add you to a project."}</p></div>`}</section>
      <section class="panel"><div class="ph"><h2>Jump back in</h2><span class="mute" style="font-size:12px">models you opened recently</span></div>
        <div style="display:flex;gap:12px;padding:16px;flex-wrap:wrap">${["tissue_sample", "rna_extraction", "imaging_session"].map((n, i) => `<a href="#/p/zebrafish_regen_v2/m/${n}" class="panel" style="padding:12px 14px;display:flex;flex-direction:column;gap:8px;flex:1;min-width:180px">${tape(n, { i })}<span class="mute" style="font-size:12px">Zebrafish regeneration atlas</span><span class="mono">${fmt(M[n].records)} records</span></a>`).join("")}</div></section>
    </div>
    <section class="panel"><div class="ph"><h2>Recent changes</h2><div class="r">${can.audit() ? `<a class="btn ghost sm" href="#/admin/audit">Audit log ${icon("arrow-right")}</a>` : ""}</div></div>
      <div class="feed">${feed(AUDIT.slice(0, 7))}</div></section>
  </div>`;
}

/* ---------------- projects ---------------- */
function projects(q) {
  const arch = q.get("view") === "archived";
  const list = PROJECTS.filter((p) => p.archived === arch);
  return `
  <div class="head"><div><h1>Projects</h1><div class="sub">${PROJECTS.filter((p) => !p.archived).length} active · ${PROJECTS.filter((p) => p.archived).length} archived</div></div>
    <div class="acts">${can.editSchema() ? `<a class="btn pri" href="#/projects/new">${icon("plus")}New project</a>` : ""}</div></div>
  <section class="panel">
    <div class="ph"><div class="search" style="margin:0;width:280px;height:32px">${icon("search")}<input class="input" style="border:0;height:30px;padding:0;background:none" placeholder="Filter by name or ID"></div>
      <div class="seg"><button class="${arch ? "" : "on"}" data-go="#/projects">Active</button><button class="${arch ? "on" : ""}" data-go="#/projects?view=archived">Archived</button></div>
      <div class="r mute" style="font-size:12px">Name · models and records · created</div></div>
    ${list.map((p) => projRow(p).replace(`<span class="mute">${icon("chevron-right")}</span>`, can.editSchema() ? `<button class="iconbtn" style="color:var(--mute)" title="Use as template" data-go="#/projects/new?template=${p.id}">${icon("copy")}</button>` : `<span class="mute">${icon("chevron-right")}</span>`)).join("")}
  </section>`;
}

function newProject(q) {
  const tpl = q.get("template");
  const name = S.np?.name ?? (tpl ? P[tpl].name : ""), ver = S.np?.ver ?? (tpl ? "v3" : "v1");
  const pid = `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_")}_${ver}`;
  const clash = PROJECTS.some((p) => p.name.toLowerCase() === name.trim().toLowerCase() && p.version === ver);
  const short = name.trim().length > 0 && name.trim().length < 3;
  const models = tpl === "zebrafish_regen_v2" ? MODELS : [];
  if (!can.editSchema()) return `<div class="empty">${icon("lock")}<h3>Only project managers and admins can create projects</h3></div>`;
  return `
  <div class="head"><div><h1>New project</h1><div class="sub">Name it, then define the models it will hold. You can add models later.</div></div></div>
  ${tpl ? `<div class="chip ok" style="height:auto;padding:10px 12px;margin-bottom:20px">${icon("copy")} Models copied from ${esc(P[tpl].name)} ${P[tpl].version}. Records are not copied.</div>` : ""}
  <div class="grid2" style="grid-template-columns:minmax(0,1fr) minmax(0,1.2fr)">
    <section class="panel"><div class="ph"><h2>Project</h2></div><div style="padding:16px;display:flex;flex-direction:column;gap:16px">
      <div style="display:grid;grid-template-columns:1fr 110px;gap:12px">
        <div class="field"><label><span class="mark ${short || clash ? "bad" : name ? "ok" : "req"}"></span>Name</label><input class="input ${short || clash ? "bad" : ""}" id="np-name" value="${esc(name)}" placeholder="e.g. Zebrafish regeneration atlas"></div>
        <div class="field"><label><span class="mark ${ver ? "ok" : "req"}"></span>Version</label><input class="input" id="np-ver" value="${esc(ver)}"></div>
      </div>
      <div class="idprev">${icon("tag")}<span class="mute">Project ID</span><span class="mono">${name ? esc(pid) : "—"}</span>
        <span style="margin-left:auto">${clash ? `<span class="chip bad">Already exists</span>` : short ? `<span class="chip bad">At least 3 characters</span>` : name ? `<span class="chip ok">Available</span>` : ""}</span></div>
      <div class="field"><label>Description <span class="mute" style="font-weight:400">optional</span></label><textarea class="input" rows="4" placeholder="What is this project for?"></textarea></div>
    </div></section>
    <section class="panel"><div class="ph"><h2>Models</h2><span class="mute" style="font-size:12px">${models.length ? `${models.length} models · ${models.filter((m) => !m.parent).length} roots` : ""}</span>
      <div class="r"><button class="btn sm" data-sheet="model-new">${icon("plus")}Add model</button></div></div>
      ${models.length ? `<div>${models.map((m, i) => `<div class="mrow" style="--c:var(--t-${m.tape})"><div style="display:flex;gap:10px;align-items:center;padding-left:${lineage(m.name).length * 18}px">${lineage(m.name).length ? `<span class="mute">${icon("corner-down-right")}</span>` : ""}${tape(m, { i })}</div>
        <div class="facts"><span><b>${m.fields.length}</b> attributes</span><span class="mono">${m.id_format.map((f) => `{${f}}`).join("_")}</span></div>
        <div style="display:flex;gap:4px"><span class="chip ok">${icon("check")}Valid</span><button class="iconbtn" style="color:var(--mute)" data-sheet="model-edit" data-m="${m.name}" aria-label="Edit">${icon("pencil")}</button></div></div>`).join("")}</div>`
      : `<div class="empty">${icon("network")}<h3>No models yet</h3><p>A model is like a spreadsheet: you define its columns, then records are its rows.</p><button class="btn pri" data-sheet="model-new">${icon("plus")}Add first model</button></div>`}
    </section>
  </div>
  <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:20px"><a class="btn" href="#/projects">Cancel</a><button class="btn pri" ${!name || clash || short ? "disabled" : ""} data-toast="Project created">Create project</button></div>`;
}

/* ---------------- project overview + model map ---------------- */
function project(r) {
  const p = P[r.project];
  const total = MODELS.reduce((a, m) => a + m.records, 0);
  const head = `
  <div class="head"><div><h1>${esc(p.name)}</h1>
    <div class="sub"><span class="chip">${p.version}</span><span class="chip ok">Active</span>${MODELS.length} models · <span class="mono">${fmt(total)}</span> records · ${p.members} members · last change ${stamp("MR", "4 min ago")}</div></div>
    <div class="acts">${can.editSchema() ? `<button class="btn ghost">${icon("archive")}Archive</button>` : ""}${can.editData() ? `<button class="btn" data-sheet="import">${icon("upload")}Import TSV</button>` : ""}${can.editSchema() ? `<button class="btn pri" data-sheet="model-new">${icon("plus")}New model</button>` : !can.editData() ? readOnly() : ""}</div></div>
  <div class="tabs"><a href="#/p/${p.id}" class="${r.tab ? "" : "on"}">${icon("network")}Overview</a><a href="#/p/${p.id}/activity" class="${r.tab === "activity" ? "on" : ""}">${icon("history")}Activity<span class="n">${AUDIT.length}</span></a></div>`;
  if (r.tab === "activity") return head + `<section class="panel"><div class="ph"><h2>Project activity</h2><div class="r"><div class="seg"><button class="on">All</button><button>Records</button><button>Models</button><button>Files</button></div></div></div><div class="feed">${feed(AUDIT, { diffs: true })}</div></section>`;
  return head + `
  <div class="grid2">
    <section class="panel"><div class="ph"><h2>Model map</h2><span class="mute" style="font-size:12px">Hover a model to trace its lineage · click to pin · double-click to open</span></div>
      <div class="map" id="map"><svg id="edges" aria-hidden="true"></svg>
        ${MODELS.map((m) => `<div class="node" style="align-items:center" data-node="${m.name}" tabindex="0" role="button" aria-label="${m.label}, ${m.records} records">${tape(m, { size: "lg" })}<span class="meta">${fmt(m.records)} rec · ${m.fields.length} attr</span></div>`).join("")}
        <div class="map-tip" id="tip"></div>
        
      </div></section>
    <section class="panel"><div class="ph"><h2>Models</h2><span class="r mute" style="font-size:12px">records · attributes · files · last change</span></div>
      ${MODELS.map((m, i) => `<a class="mrow" href="#/p/${p.id}/m/${m.name}" data-hover="${m.name}" style="--c:var(--t-${m.tape})">
        <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-start">${tape(m, { i })}<span class="parent">${m.parent ? `${icon("corner-left-up")}from ${M[m.parent].label}` : "Root model"}</span></div>
        <div class="facts"><span><b>${fmt(m.records)}</b> rec</span><span><b>${m.fields.length}</b> attr</span><span><b>${fmt(m.protocols + m.images)}</b> files</span></div>
        ${stamp(...m.updated)}</a>`).join("")}
    </section>
  </div>`;
}
function layoutMap() {
  const map = $("#map"); if (!map) return;
  const W = map.clientWidth, H = map.clientHeight;
  // tree layout: depth → x, leaf order → y
  const rows = []; const pos = {};
  const place = (name, d) => { const kids = children(name); if (!kids.length) { pos[name] = { d, r: rows.push(name) - 1 }; return pos[name].r; }
    const rs = kids.map((k) => place(k.name, d + 1)); pos[name] = { d, r: (Math.min(...rs) + Math.max(...rs)) / 2 }; return pos[name].r; };
  MODELS.filter((m) => !m.parent).forEach((m) => place(m.name, 0));
  const maxD = Math.max(...Object.values(pos).map((p) => p.d)), n = rows.length;
  // top-down: depth -> y, leaf order -> x
  const xy = (name) => ({ x: ((pos[name].r + 0.5) / n) * W, y: 44 + (pos[name].d / Math.max(maxD, 1)) * (H - 100) });
  const hh = {};
  $$(".node", map).forEach((el) => { const { x, y } = xy(el.dataset.node), hw = el.offsetWidth / 2; el.style.left = Math.min(Math.max(x, hw + 8), W - hw - 8) + "px"; el.style.top = y + "px"; hh[el.dataset.node] = el.offsetHeight / 2; });
  const svg = $("#edges");
  svg.innerHTML = MODELS.filter((m) => m.parent).map((m) => {
    const cx = (n) => parseFloat($(`[data-node="${n}"]`, map).style.left); const a = { ...xy(m.parent), x: cx(m.parent) }, b = { ...xy(m.name), x: cx(m.name) }, ay = a.y + hh[m.parent] + 2, by = b.y - hh[m.name] - 2, mid = (ay + by) / 2;
    return `<path class="edge" data-edge="${m.name}" data-from="${m.parent}" style="--d:${pos[m.name].d}" stroke="var(--t-${M[m.parent].tape})" d="M${a.x} ${ay} C ${a.x} ${mid}, ${b.x} ${mid}, ${b.x} ${by}"/>`;
  }).join("");
  $$("path.edge", svg).forEach((p) => p.style.setProperty("--len", Math.ceil(p.getTotalLength())));
  focusMap(S.pinned);
}
function focusMap(name) {
  const map = $("#map"); if (!map) return;
  const tip = $("#tip");
  map.classList.toggle("has-focus", !!name);
  const set = name ? new Set([name, ...lineage(name), ...descend(name)]) : new Set();
  $$(".node", map).forEach((el) => { el.classList.toggle("lineage", set.has(el.dataset.node)); el.classList.toggle("focus", el.dataset.node === name); });
  $$("path.edge", map).forEach((el) => el.classList.toggle("lineage", set.has(el.dataset.edge) && set.has(el.dataset.from)));
  if (name) { const m = M[name];
    tip.innerHTML = `${tape(m)}<p class="mute" style="font-size:12px">${esc(m.description)}</p>
      <dl class="kv" style="font-size:12px"><dt>Parent</dt><dd>${m.parent ? M[m.parent].label : "—"}</dd><dt>Children</dt><dd>${children(name).map((c) => c.label).join(", ") || "—"}</dd><dt>ID</dt><dd class="mono">${m.inherit ? "{parent}_" : ""}${m.id_format.map((f) => `{${f}}`).join("_")}</dd><dt>Last</dt><dd>${stamp(...m.updated)}</dd></dl>
      <a class="btn pri sm" href="#/p/zebrafish_regen_v2/m/${name}">Open ${fmt(m.records)} records ${icon("arrow-right")}</a>`;
    window.lucide && lucide.createIcons(); }
}

/* ---------------- model page ---------------- */
function modelHead(r) {
  const m = M[r.model], up = lineage(m.name), kids = children(m.name), base = `#/p/${r.project}/m/${m.name}`;
  return `
  <div class="head"><div>
    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:10px">${up.map((u) => `<a href="#/p/${r.project}/m/${u}" title="Parent model">${tape(u, { size: "sm" })}</a>${icon("chevron-right", "mute")}`).join("")}${tape(m, { size: "lg", i: 0 })}
      ${kids.length ? `${icon("chevron-right", "mute")}${kids.map((k) => `<a href="#/p/${r.project}/m/${k.name}" title="Child model">${tape(k, { size: "sm" })}</a>`).join("")}` : ""}</div>
    <div class="sub">${esc(m.description)} · ${m.fields.length} attributes · ID <span class="mono">${m.inherit ? `{${M[m.parent].name}}_` : ""}${m.id_format.map((f) => `{${f}}`).join("_")}</span></div></div>
    <div class="acts">${can.editSchema() ? `<button class="btn" data-sheet="model-edit" data-m="${m.name}">${icon("pencil")}Edit model</button>` : ""}
      ${can.editData() ? `<button class="btn" data-sheet="import">${icon("upload")}Import</button><button class="btn" data-sheet="export">${icon("download")}Export</button><button class="btn pri" data-sheet="record-new">${icon("plus")}Add record</button>` : `<button class="btn" data-sheet="export">${icon("download")}Export</button>${readOnly()}`}</div></div>
  <div class="tabs">
    <a href="${base}" class="${!r.tab ? "on" : ""}">${icon("table")}Records<span class="n">${fmt(m.records)}</span></a>
    <a href="${base}/schema" class="${r.tab === "schema" ? "on" : ""}">${icon("list-tree")}Schema<span class="n">${m.fields.length}</span></a>
    <a href="${base}/charts" class="${r.tab === "charts" ? "on" : ""}">${icon("chart-column")}Charts</a>
    <a href="${base}/protocols" class="${r.tab === "protocols" ? "on" : ""}">${icon("file-text")}Protocols<span class="n">${m.protocols}</span></a>
    <a href="${base}/images" class="${r.tab === "images" ? "on" : ""}">${icon("image")}Images<span class="n">${fmt(m.images)}</span></a>
  </div>`;
}
function cell(f, v) {
  if (v === null || v === "" || v === undefined) return `<span class="mute" title="${f.required ? "Missing required value" : "Empty"}" style="display:inline-flex;gap:6px;align-items:center"><span class="mark ${f.required ? "bad" : ""}"></span>—</span>`;
  if (f.type === "number") return `<span class="mono">${v}</span>`;
  if (f.type === "date") return `<span class="mono">${v}</span>`;
  return esc(v);
}
function records(r) {
  const m = M[r.model];
  if (m.name !== "tissue_sample") return modelHead(r) + `<section class="panel"><div class="empty">${icon("table")}<h3>${fmt(m.records)} ${m.label} records</h3><p>The prototype fills in records for Tissue sample only.</p><a class="btn pri" href="#/p/${r.project}/m/tissue_sample">Open Tissue sample</a></div></section>`;
  const fields = m.fields;
  let rows = RECORDS.filter((x) => S.filters.every((f) => f.k === "tissue" ? x.tissue === f.v : f.k === "dpa" ? x.dpa >= +f.v : true));
  const [sk, sd] = S.sort; rows = [...rows].sort((a, b) => (a[sk] > b[sk] ? 1 : -1) * (sd === "asc" ? 1 : -1));
  const sel = RECORDS.find((x) => x.item_id === S.sel);
  const th = (k, label) => `<th><button data-sort="${k}">${label}${S.sort[0] === k ? icon(S.sort[1] === "asc" ? "arrow-up" : "arrow-down") : ""}</button></th>`;
  return modelHead(r) + `
  <div class="with-side ${sel ? "open" : ""}" style="--c:var(--t-${m.tape})">
    <section class="panel" style="min-width:0">
      <div class="ph">
        <div class="search" style="margin:0;width:240px;height:32px">${icon("search")}<input class="input" style="border:0;height:30px;padding:0;background:none" placeholder="Search text fields"></div>
        ${S.filters.map((f, i) => `<span class="chip">${f.k} <b>${f.op}</b> ${esc(f.v)}<button data-unfilter="${i}" aria-label="Remove filter">${icon("x")}</button></span>`).join("")}
        <button class="btn ghost sm">${icon("list-filter")}Add filter</button>
        ${S.filters.length ? `<button class="btn ghost sm" data-act="clearf">Clear</button>` : ""}
        <div class="r mute" style="font-size:12px"><span class="mono">${fmt(S.filters.length ? 1184 : m.records)}</span>&nbsp;of ${fmt(m.records)}</div></div>
      <div class="scroll-x" style="max-height:calc(100vh - 330px)">
        <table class="tbl"><thead><tr><th class="frozen">ID</th><th>${tape("specimen", { size: "sm" })}</th>${fields.map((f) => th(f.key, f.key)).join("")}<th>Last change</th></tr></thead>
        <tbody>${rows.slice(0, 25).map((x) => `<tr class="row-link ${x.item_id === S.sel ? "sel" : ""}" data-rec="${x.item_id}">
          <td class="frozen mono" style="font-weight:600">${esc(x.item_id)}</td>
          <td><span class="mono ink2">${esc(x.reference_id)}</span></td>
          ${fields.map((f) => `<td data-k="${f.key}">${cell(f, x[f.key])}</td>`).join("")}
          <td>${stamp(x.by, x.when)}</td></tr>`).join("") || `<tr><td colspan="9"><div class="empty">${icon("search-x")}<h3>No records match these filters</h3><button class="btn" data-act="clearf">Clear filters</button></div></td></tr>`}</tbody></table></div>
      <div class="ph" style="border-top:1px solid var(--line);border-bottom:0">
        <span class="mute" style="font-size:12px">Showing 1–25 of <span class="mono">1,184</span></span>
        <div class="r"><select class="input" style="width:auto;height:28px;font-size:12px"><option>25 per page</option><option>50</option><option>100</option><option>500</option></select>
          <div class="seg"><button>${icon("chevron-left")}</button><button class="on">1</button><button>2</button><button>3</button><button>…</button><button>48</button><button>${icon("chevron-right")}</button></div></div></div>
    </section>
    <div class="side">${sel ? inspector(m, sel) : ""}</div>
  </div>`;
}
function inspector(m, x) {
  const ed = S.editing;
  return `<section class="panel" aria-label="Record ${esc(x.item_id)}">
    <div class="ph">${tape(m, { size: "sm" })}<span class="mono" style="font-weight:600;overflow:hidden;text-overflow:ellipsis">${esc(x.item_id)}</span>
      <div class="r"><button class="iconbtn" style="color:var(--mute)" data-act="close" aria-label="Close">${icon("x")}</button></div></div>
    <div class="body">
      <div><div class="cap mute" style="margin-bottom:6px">Parent</div>
        <a href="#/p/zebrafish_regen_v2/m/specimen" style="display:flex;gap:8px;align-items:center">${tape("specimen", { size: "sm" })}<span class="mono">${esc(x.reference_id)}</span>${icon("arrow-up-right", "mute")}</a></div>
      <div><div class="cap mute" style="margin-bottom:8px">Values</div>
        ${ed ? `<div style="display:flex;flex-direction:column;gap:12px">${m.fields.map((f) => fieldInput(f, x[f.key])).join("")}</div>`
          : `<dl class="kv">${m.fields.map((f) => { const v = x[f.key]; const st = v === null || v === "" ? (f.required ? "bad" : "") : "ok";
            return `<dt><span class="mark ${st}"></span>${f.key}</dt><dd>${v === null || v === "" ? `<span class="mute">${f.required ? "missing, required" : "empty"}</span>` : f.type === "text" || f.type === "select" ? esc(v) : `<span class="mono">${v}</span>`}</dd>`; }).join("")}</dl>`}</div>
      <div><div class="cap mute" style="margin-bottom:8px">Children</div>
        <div style="display:flex;flex-direction:column;gap:8px">${children(m.name).map((c) => `<a href="#/p/zebrafish_regen_v2/m/${c.name}" style="display:flex;gap:8px;align-items:center">${tape(c, { size: "sm" })}<span class="mono">${x.children[c.name] || 0}</span><span class="mute">record${x.children[c.name] === 1 ? "" : "s"}</span>${icon("arrow-right", "mute")}</a>`).join("")}</div></div>
      <div><div class="cap mute" style="margin-bottom:8px">History</div>
        <div class="feed" style="border:1px solid var(--line);border-radius:8px">${x.item_id === RECORDS[0].item_id ? feed([AUDIT[0]], { diffs: true }) : `<div class="ev"><span class="av light">${x.by}</span><p>${U[x.by].name} created this record</p><span class="when">${x.when}</span></div>`}</div></div>
    </div>
    <div class="ph" style="border-top:1px solid var(--line);border-bottom:0">${can.editData()
      ? ed ? `<button class="btn ghost" data-act="cancel">Cancel</button><div class="r"><button class="btn pri" data-act="save">${icon("check")}Save</button></div>`
        : `<button class="btn" data-act="edit">${icon("pencil")}Edit</button><div class="r"><button class="btn danger" data-act="del">${icon("trash-2")}Delete</button></div>`
      : readOnly()}</div>
  </section>`;
}
function fieldInput(f, v) {
  const st = v === null || v === "" || v === undefined ? (f.required ? "req" : "") : "ok";
  const ctl = f.type === "select" && f.multi ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${f.choices.map((c, i) => `<label class="chip"><input type="checkbox" ${i < 2 ? "checked" : ""}> ${c}</label>`).join("")}</div>`
    : f.type === "select" ? `<select class="input" data-f="${f.key}">${!v ? "<option value=''>Choose…</option>" : ""}${f.choices.map((c) => `<option ${c === v ? "selected" : ""}>${c}</option>`).join("")}</select>`
    : `<input class="input ${f.type !== "text" ? "mono" : ""}" data-f="${f.key}" type="${f.type === "number" ? "text" : f.type}" inputmode="${f.type === "number" ? "decimal" : "text"}" value="${esc(v ?? "")}" ${f.regex ? `data-re="${esc(f.regex)}"` : ""}>`;
  return `<div class="field"><label><span class="mark ${st}" data-mark="${f.key}"></span>${f.key}${f.required ? "" : ` <span class="mute" style="font-weight:400">optional</span>`}</label>${ctl}${f.description ? `<span class="hint">${esc(f.description)}</span>` : ""}<span class="err" data-err="${f.key}"></span></div>`;
}

function schema(r) {
  const m = M[r.model];
  return modelHead(r) + `
  <div class="grid2">
    <section class="panel"><div class="ph"><h2>Attributes</h2><div class="r"><button class="btn sm" data-toast="TSV header copied">${icon("clipboard")}Copy TSV header</button></div></div>
      <div class="scroll-x"><table class="tbl"><thead><tr><th>Attribute</th><th>Type</th><th>Required</th><th>Rules</th></tr></thead><tbody>
      ${m.fields.map((f) => `<tr><td><span class="mono" style="font-weight:600">${f.key}</span>${m.id_format.includes(f.key) ? ` <span class="chip" title="Part of the record ID">${icon("key-round")}ID</span>` : ""}${f.description ? `<div class="mute" style="font-size:12px;white-space:normal">${esc(f.description)}</div>` : ""}</td>
        <td><span class="chip">${icon({ text: "type", number: "hash", date: "calendar", select: "list" }[f.type])}${f.type}${f.multi ? " · multi" : ""}</span></td>
        <td><span class="mark ${f.required ? "ok" : ""}" title="${f.required ? "Required" : "Optional"}"></span></td>
        <td style="white-space:normal">${f.choices ? f.choices.map((c) => `<span class="chip" style="margin:2px">${esc(c)}</span>`).join("") : f.regex ? `<code class="mono">${esc(f.regex)}</code>` : `<span class="mute">—</span>`}</td></tr>`).join("")}</tbody></table></div>
      <div style="padding:16px;border-top:1px solid var(--line)"><div class="cap mute" style="margin-bottom:8px">Record ID</div>
        <div class="idfmt" style="--c:var(--t-${M[m.parent]?.tape || "white"})">${m.inherit ? `<span class="tok inh">{${m.parent}}</span>_` : ""}${m.id_format.map((f) => `<span class="tok">{${f}}</span>`).join("_")}<span class="mute" style="margin-left:auto;font-family:var(--f-ui);font-size:12px">e.g. ${esc(RECORDS[0].item_id)}</span></div></div>
    </section>
    <section class="panel"><div class="ph"><h2>Relationships</h2></div>
      <div style="padding:16px;display:flex;flex-direction:column;gap:18px">
        <div><div class="cap mute" style="margin-bottom:8px">References (parent)</div>${m.parent ? `<a href="#/p/${r.project}/m/${m.parent}" class="mrow" style="--c:var(--t-${M[m.parent].tape});border:1px solid var(--line);border-radius:8px">${tape(m.parent)}<span class="facts">each ${m.label} points to one ${M[m.parent].label}</span>${icon("arrow-up-right", "mute")}</a>` : `<span class="mute">Root model, no parent</span>`}</div>
        <div><div class="cap mute" style="margin-bottom:8px">Referenced by (children)</div><div style="display:flex;flex-direction:column;gap:8px">${children(m.name).map((c) => `<a href="#/p/${r.project}/m/${c.name}" class="mrow" style="--c:var(--t-${c.tape});border:1px solid var(--line);border-radius:8px">${tape(c, { count: true })}<span class="facts">points to ${m.label}</span>${icon("arrow-right", "mute")}</a>`).join("") || `<span class="mute">No models reference this one.</span>`}</div></div>
      </div></section>
  </div>`;
}

function charts(r) {
  const m = M[r.model], f = m.fields.find((x) => x.key === S.chart) || m.fields[0];
  const counts = {}; RECORDS.forEach((x) => { const k = x[f.key] ?? "∅"; counts[k] = (counts[k] || 0) + 1; });
  const ent = Object.entries(counts).sort((a, b) => b[1] - a[1]); const max = Math.max(...ent.map((e) => e[1]));
  const scale = m.records / RECORDS.length;
  const dateChart = () => { const pts = [12, 30, 22, 48, 41, 64, 58, 90, 72, 110, 96, 128]; const w = 640, h = 200, mx = Math.max(...pts);
    const xy = pts.map((v, i) => [i * (w / (pts.length - 1)), h - (v / mx) * (h - 20)]);
    return `<svg viewBox="0 0 ${w} ${h + 24}" width="100%" style="max-height:260px" role="img" aria-label="Records per month">
      <path d="M0 ${h} ${xy.map(([x, y]) => `L${x} ${y}`).join(" ")} L${w} ${h} Z" fill="var(--t-${m.tape})" opacity=".25"/>
      <path d="M${xy.map(([x, y]) => `${x} ${y}`).join(" L")}" fill="none" stroke="var(--t-${m.tape})" stroke-width="2.5"/>
      ${["Jan", "Mar", "May", "Jul", "Sep", "Nov"].map((t, i) => `<text x="${i * 2 * (w / 11)}" y="${h + 18}" font-size="11" fill="var(--mute)" font-family="JetBrains Mono">${t}</text>`).join("")}</svg>`; };
  return modelHead(r) + `
  <section class="panel"><div class="ph"><h2>Distribution</h2>
    <div class="seg">${m.fields.filter((x) => x.type === "select" || x.type === "date").map((x) => `<button data-chart="${x.key}" class="${x.key === f.key ? "on" : ""}">${x.key}</button>`).join("")}</div>
    <div class="r"><label class="chip"><input type="checkbox" checked> Use current filters</label><button class="btn sm">${icon("download")}PNG</button></div></div>
    ${f.type === "date" ? `<div class="area">${dateChart()}</div>` : `<div class="bars">${ent.map(([k, v], i) => `<div class="bar-row" style="--c:var(--t-${m.tape});--i:${i}"><span>${esc(k)}</span><div class="track"><div class="fill" style="width:${(v / max) * 100}%"></div></div><span class="mono" style="text-align:right">${fmt(Math.round(v * scale))}</span></div>`).join("")}</div>`}
  </section>`;
}

function files(r, kind) {
  const list = FILES[kind];
  return modelHead(r) + `
  <section class="panel"><div class="ph"><div class="search" style="margin:0;width:240px;height:32px">${icon("search")}<input class="input" style="border:0;height:30px;padding:0;background:none" placeholder="Search ${kind}"></div>
    <div class="r"><button class="btn sm">${icon("archive")}Download all (.zip)</button></div></div>
    ${can.editData() ? `<div style="padding:16px 16px 0"><div class="drop">${icon(kind === "images" ? "image-plus" : "file-plus")}<b style="color:var(--ink)">Drop ${kind} here or browse</b><span style="font-size:12px">Each file needs a unique name. ${kind === "images" ? "PNG, JPG, TIFF." : "PDF, DOCX, any document."}</span></div></div>` : ""}
    <div class="files">${list.map((f, i) => `<article class="file">
      <div class="thumb">${kind === "images" ? `<div style="position:absolute;inset:0;background:radial-gradient(ellipse 40% 26% at ${30 + (i * 13) % 40}% ${40 + (i * 7) % 25}%,rgba(120,255,140,.9),transparent 70%),radial-gradient(ellipse 30% 50% at ${60 - (i * 5) % 20}% 60%,rgba(60,200,90,.55),transparent 70%),#050806"></div><span class="chip" style="position:absolute;left:8px;bottom:8px;background:rgba(0,0,0,.55);color:#cfe;border:0">synthetic</span>` : `<span class="ext">.${f.ext}</span>`}</div>
      <div class="info"><b title="${esc(f.name)}">${esc(f.name)}</b><span class="mute" style="font-size:12px;min-height:18px">${esc(f.desc || "No description")}</span>
        <div style="display:flex;align-items:center;gap:6px;margin-top:4px">${stamp(f.by, f.date)}<span style="margin-left:auto"></span><button class="iconbtn" style="color:var(--mute);width:28px;height:28px" aria-label="Download">${icon("download")}</button>${can.editData() ? `<button class="iconbtn" style="color:var(--mute);width:28px;height:28px" aria-label="Delete">${icon("trash-2")}</button>` : ""}</div></div></article>`).join("")}</div>
  </section>`;
}

/* ---------------- admin ---------------- */
function users() {
  if (!can.users()) return `<div class="empty">${icon("lock")}<h3>Only admins and project managers can manage users</h3></div>`;
  return `
  <div class="head"><div><h1>Users</h1><div class="sub">${USERS.length} people · ${Object.keys(ROLE_LABEL).map((r) => `${USERS.filter((u) => u.role === r).length} ${ROLE_LABEL[r].toLowerCase()}${USERS.filter((u) => u.role === r).length === 1 ? "" : "s"}`).join(" · ")}</div></div>
    <div class="acts"><button class="btn pri" data-sheet="user-new">${icon("user-plus")}Add user</button></div></div>
  <section class="panel"><div class="ph"><div class="search" style="margin:0;width:260px;height:32px">${icon("search")}<input class="input" style="border:0;height:30px;padding:0;background:none" placeholder="Search people"></div>
    <div class="seg"><button class="on">All</button>${Object.keys(ROLE_LABEL).map((r) => `<button>${ROLE_LABEL[r]}</button>`).join("")}</div></div>
    <div class="scroll-x"><table class="tbl"><thead><tr><th>Person</th><th>Role</th><th>Projects</th><th></th></tr></thead><tbody>
    ${USERS.map((u) => `<tr><td><span style="display:inline-flex;gap:10px;align-items:center"><span class="av light">${u.initials}</span><b>${u.name}</b>${u.initials === me().initials ? `<span class="chip">You</span>` : ""}</span></td>
      <td><span class="chip ${u.role === "admin" ? "warn" : ""}">${ROLE_LABEL[u.role]}</span></td>
      <td style="white-space:normal">${u.role === "admin" ? `<span class="mute">All projects</span>` : u.projects.map((p) => `<span class="chip" style="margin:2px">${esc(P[p].name)}</span>`).join("")}</td>
      <td class="num"><button class="btn ghost sm" data-sheet="user-edit" data-u="${u.initials}" ${S.role === "project_manager" && u.role === "admin" ? "disabled title='Project managers cannot edit admins'" : ""}>${icon("pencil")}Edit</button>${S.role === "admin" && u.initials !== me().initials ? `<button class="iconbtn" style="color:var(--mute);display:inline-grid" aria-label="Delete ${u.name}">${icon("trash-2")}</button>` : ""}</td></tr>`).join("")}</tbody></table></div></section>`;
}
function audit() {
  if (!can.audit()) return `<div class="empty">${icon("lock")}<h3>The audit log is for admins</h3></div>`;
  return `
  <div class="head"><div><h1>Audit log</h1><div class="sub">Every create, edit, delete, upload and archive, with who and when.</div></div>
    <div class="acts"><button class="btn">${icon("download")}Export CSV</button></div></div>
  <section class="panel"><div class="ph" style="gap:8px">
    <div class="seg"><button class="on">All</button><button>Records</button><button>Models</button><button>Projects</button><button>Files</button></div>
    <select class="input" style="width:auto;height:30px"><option>Any action</option><option>Created</option><option>Edited</option><option>Deleted</option><option>Uploaded</option><option>Archived</option></select>
    <select class="input" style="width:auto;height:30px"><option>Anyone</option>${USERS.map((u) => `<option>${u.name}</option>`)}</select>
    <select class="input" style="width:auto;height:30px"><option>All projects</option>${PROJECTS.map((p) => `<option>${p.name}</option>`)}</select>
    <input class="input mono" style="width:150px;height:30px" placeholder="Document ID">
    <div class="r"><input class="input mono" type="date" style="width:auto;height:30px" value="2026-12-01"><span class="mute">→</span><input class="input mono" type="date" style="width:auto;height:30px" value="2026-12-22"></div></div>
    <div class="feed">${feed(AUDIT, { diffs: true })}</div>
    <div class="empty" style="padding:20px">${icon("loader")}<span style="font-size:12px">Loading older entries as you scroll</span></div></section>`;
}
function login() {
  const strips = MODELS.concat(MODELS.slice(0, 3));
  return `<div class="login">
    <div class="art" aria-hidden="false"><div class="roll" aria-hidden="true">${strips.map((m, i) => `<span class="tape lg unroll" style="--c:var(--t-${m.tape});--i:${i};width:${50 + ((i * 37) % 45)}%;margin-left:${(i * 53) % 18}%">${m.label} <span class="mono">${fmt(m.records)}</span></span>`).join("")}</div>
      <a class="brand" style="position:relative" href="#/"><span class="mark">${["yellow", "pink", "blue", "green"].map((t) => `<i style="--c:var(--t-${t})"></i>`).join("")}</span>scientry</a>
      <p>Lab data with structure: projects hold models, models hold records, and every change is signed and dated.</p></div>
    <form class="form" data-act="login"><h1 style="font-size:var(--s-3);font-weight:800;letter-spacing:-.02em">Sign in</h1>
      <div class="field"><label>Username</label><input class="input" autocomplete="username" value="marta.r"></div>
      <div class="field"><label>Password</label><input class="input" type="password" autocomplete="current-password"><span class="err" id="lerr"></span></div>
      <button class="btn pri" style="height:40px;justify-content:center">Sign in</button>
      <p class="mute" style="font-size:12px">No account? Ask your project manager or an admin.</p></form></div>`;
}

/* ---------------- sheets ---------------- */
function sheet() {
  if (!S.sheet) return "";
  const [kind, arg] = S.sheet;
  const wrap = (title, body, foot, wide = false, sub = "") => `<div class="scrim" data-act="closesheet"></div><aside class="sheet ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <header>${sub}<h2>${title}</h2><button class="iconbtn" style="margin-left:auto;color:var(--mute)" data-act="closesheet" aria-label="Close">${icon("x")}</button></header>${body}<footer>${foot}</footer></aside>`;
  if (kind === "record-new") {
    const m = M.tissue_sample;
    return wrap(`New record`, `<div class="body">
      <div class="group"><h3 class="cap mute">Parent ${tape("specimen", { size: "sm" })}</h3>
        <div class="field"><label><span class="mark ok"></span>Specimen</label><div class="search" style="width:100%;margin:0">${icon("search")}<input class="input mono" style="border:0;padding:0;background:none" value="fli1-EGFP_1204"></div>
        <div class="panel" style="padding:4px">${["fli1-EGFP_1204 · F · 6 mpf · fin amputation", "fli1-EGFP_1203 · M · 6 mpf · fin amputation", "fli1-EGFP_1202 · F · 6 mpf · none"].map((t, i) => `<div style="padding:7px 10px;border-radius:6px;${i === 0 ? "background:var(--sunk)" : ""}" class="mono">${t}</div>`).join("")}</div></div></div>
      <div class="group"><h3 class="cap mute">Values</h3>${m.fields.map((f) => fieldInput(f, f.key === "collected" ? "2026-12-22" : null)).join("")}</div></div>`,
      `<div class="idprev" style="flex:1;padding:8px 12px">${tape("tissue_sample", { size: "sm" })}<span class="mono" id="idprev">fli1-EGFP_1204_{tissue}_{dpa}</span></div><div class="r"><button class="btn" data-act="closesheet">Cancel</button><button class="btn pri" data-act="saverec">Save record</button></div>`, false, tape("tissue_sample", { size: "sm" }));
  }
  if (kind === "import") {
    const steps = ["File", "Columns", "Parent", "Conflicts", "Check"];
    const st = S.step;
    const bodies = [
      `<div class="drop" style="padding:44px">${icon("file-spreadsheet")}<b style="color:var(--ink)">tissue_dec22.tsv</b><span style="font-size:12px">124 rows · 8 columns · 31 KB</span><button class="btn sm">Choose another file</button></div>
       <div class="field"><label>Import into</label><div>${tape("tissue_sample", { count: true })}</div></div>`,
      `<p class="mute">Columns were matched by name. Check the ones marked.</p><div class="mapping">${[["tissue", "Tissue", "ok"], ["dpa", "DPA", "ok"], ["weight_mg", "weight (mg)", "ok"], ["fixative", "Fixative", "ok"], ["collected", "date_collected", "warn"], ["notes", "—", ""]].map(([a, b, s]) => `<span class="mono" style="font-weight:600">${a}</span>${icon("arrow-left", "mute")}<select class="input mono" style="height:30px"><option>${b}</option></select>${s === "warn" ? `<span class="chip warn">guessed</span>` : s ? `<span class="mark ok"></span>` : `<span class="mark"></span>`}`).join("")}</div>`,
      `<p class="mute">Each row must point to a ${M.specimen.label}. Pick the column that holds its ID.</p><div class="field"><label>${tape("specimen", { size: "sm" })} ID column</label><select class="input mono"><option>specimen_id</option></select><span class="hint">122 of 124 IDs found in Specimen. 2 not found: rows 44, 87.</span></div>`,
      `<p class="mute">4 rows have an ID that already exists.</p>${["Skip them, keep what is there", "Update them with the file's values"].map((t, i) => `<label class="panel" style="padding:12px 14px;display:flex;gap:10px;align-items:center"><input type="radio" name="conf" ${i === 0 ? "checked" : ""}> ${t}</label>`).join("")}`,
      `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">${[["118", "new records", "ok"], ["4", "skipped", ""], ["2", "rows blocked", "bad"]].map(([n, l, s]) => `<div class="panel" style="padding:14px"><div class="mono" style="font-size:var(--s-3);font-weight:600;color:${s ? `var(--${s})` : "inherit"}">${n}</div><span class="mute">${l}</span></div>`).join("")}</div>
       <div class="panel"><div class="ph"><h2>Blocked rows</h2></div><table class="tbl"><tbody><tr><td class="mono">row 44</td><td>Specimen <span class="mono">fli1-EGFP_0991</span> not found</td></tr><tr><td class="mono">row 87</td><td><span class="mono">weight_mg</span> “2,4” is not a number</td></tr></tbody></table></div>
       <p class="mute" style="font-size:12px">Blocked rows are left out. Fix them in the file and import again; nothing else is affected.</p>`,
    ];
    return wrap("Import records from TSV", `<div class="steps">${steps.map((s, i) => `<button class="${i < st ? "done" : i === st ? "on" : ""}" data-step="${i}"><span class="k">${i < st ? "✓" : i + 1}</span>${s}</button>`).join("")}</div><div class="body">${bodies[st]}</div>`,
      `<button class="btn" data-step="${Math.max(st - 1, 0)}" ${st === 0 ? "disabled" : ""}>Back</button><div class="r">${st < 4 ? `<button class="btn pri" data-step="${st + 1}">Next ${icon("arrow-right")}</button>` : `<button class="btn pri" data-toast="118 records imported into Tissue sample" data-act="closesheet">Import 118 records</button>`}</div>`, true);
  }
  if (kind === "export") {
    const chain = [...lineage("tissue_sample"), "tissue_sample"];
    return wrap("Export to TSV", `<div class="body"><p class="mute">Include columns from the parent models too. Each record carries its parents' values.</p>
      <div style="display:flex;flex-direction:column;gap:10px">${chain.map((n) => `<div class="panel"><div class="ph">${tape(n, { size: "sm" })}<div class="r"><button class="btn ghost sm">All</button><button class="btn ghost sm">None</button></div></div>
        <div style="padding:12px 16px;display:flex;flex-wrap:wrap;gap:6px">${M[n].fields.map((f) => `<label class="chip"><input type="checkbox" ${n === "tissue_sample" || f.key === "line_name" ? "checked" : ""}> ${f.key}</label>`).join("")}</div></div>`).join("")}</div>
      <label class="chip" style="height:auto;padding:10px 12px"><input type="checkbox" checked> Apply current filters (tissue is caudal fin, dpa ≥ 7): 1,184 records</label></div>`,
      `<div class="r"><button class="btn" data-act="closesheet">Cancel</button><button class="btn pri" data-toast="tissue_sample.tsv downloaded" data-act="closesheet">${icon("download")}Download TSV</button></div>`);
  }
  if (kind.startsWith("model")) {
    const m = kind === "model-edit" ? M[arg] : { name: "", label: "New model", tape: TAPES[MODELS.length % 8], parent: null, fields: [{ key: "sample_id", type: "text", required: true }], id_format: ["sample_id"], records: 0 };
    const locked = m.records > 0 && !S.unlock;
    const banned = m.name ? new Set([m.name, ...descend(m.name)]) : new Set();
    return wrap(kind === "model-edit" ? `Edit model` : "New model", `<div class="body">
      ${m.records > 0 ? `<div class="chip ${locked ? "" : "warn"}" style="height:auto;padding:12px;align-items:flex-start;white-space:normal">${icon(locked ? "lock" : "triangle-alert")}<span>${locked ? `This model has <b class="mono">${fmt(m.records)}</b> records and ${descend(m.name).length} dependent models. Structure is locked; descriptions stay editable.` : `Structure unlocked. Renaming or removing attributes changes ${fmt(m.records)} existing records.`}</span>
        <button class="btn sm" style="margin-left:auto" data-act="unlock">${locked ? "Unlock structure" : "Lock again"}</button></div>` : ""}
      <div class="group"><h3 class="cap mute">Model</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div class="field"><label><span class="mark ${m.name ? "ok" : "req"}"></span>Name</label><input class="input mono" value="${esc(m.name)}" placeholder="e.g. tissue_sample" ${locked ? "disabled" : ""}></div>
        <div class="field"><label>Tape</label><div style="display:flex;gap:6px;align-items:center;height:34px">${TAPES.map((t) => `<span class="swatch" style="--c:var(--t-${t});width:26px;height:16px;${t === m.tape ? "outline:2px solid var(--ink);outline-offset:2px" : "opacity:.8"}"></span>`).join("")}</div></div></div>
        <div class="field"><label>Description</label><input class="input" value="${esc(m.description || "")}"></div></div>
      <div class="group"><h3 class="cap mute">References</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="chip" style="${!m.parent ? "outline:2px solid var(--ink)" : ""}">No parent</button>${MODELS.map((o) => `<button ${banned.has(o.name) || locked ? "disabled" : ""} title="${banned.has(o.name) ? "Would create a loop" : ""}" style="${banned.has(o.name) ? "opacity:.3;cursor:not-allowed" : ""};${o.name === m.parent ? "outline:2px solid var(--ink);outline-offset:2px" : ""}">${tape(o, { size: "sm" })}</button>`).join("")}</div>
        <label class="chip" style="align-self:flex-start"><input type="checkbox" ${m.inherit ? "checked" : ""} ${locked ? "disabled" : ""}> Start record IDs with the parent's ID</label></div>
      <div class="group"><h3 class="cap mute" style="display:flex;width:100%">Attributes<span style="margin-left:auto;display:flex;gap:6px;text-transform:none;letter-spacing:0"><button class="btn sm" ${locked ? "disabled" : ""}>${icon("file-input")}From TSV header</button><button class="btn sm" ${locked ? "disabled" : ""}>${icon("plus")}Add</button></span></h3>
        ${m.fields.map((f) => `<div class="attr"><span class="grip">${icon("grip-vertical")}</span><input class="input mono" value="${f.key}" ${locked ? "disabled" : ""}>
          <select class="input" ${locked ? "disabled" : ""}>${["text", "number", "date", "select"].map((t) => `<option ${t === f.type ? "selected" : ""}>${t}</option>`).join("")}</select>
          <input class="input hide-sm ${f.regex ? "mono" : ""}" value="${esc(f.choices ? f.choices.join(", ") : f.regex || f.description || "")}" placeholder="${f.type === "select" ? "Options" : "Regex or description"}">
          <span style="display:flex;gap:4px;align-items:center"><label class="chip" title="Required"><input type="checkbox" ${f.required ? "checked" : ""} ${locked ? "disabled" : ""}>Req</label><button class="iconbtn" style="color:var(--mute)" ${locked ? "disabled" : ""} aria-label="Remove ${f.key}">${icon("trash-2")}</button></span></div>`).join("")}</div>
      <div class="group"><h3 class="cap mute">Record ID</h3><p class="mute" style="font-size:12px">Click attributes to build the ID. It must be unique per record.</p>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${m.fields.map((f) => `<button class="chip" style="${m.id_format.includes(f.key) ? "background:var(--ink);color:var(--ground)" : ""}">${f.key}</button>`).join("")}</div>
        <div class="idfmt" style="--c:var(--t-${M[m.parent]?.tape || "white"})">${m.inherit ? `<span class="tok inh">{${m.parent}}</span>_` : ""}${m.id_format.map((f) => `<span class="tok">{${f}}</span>`).join("_")}</div></div>
      <div class="group"><h3 class="cap mute">Checks</h3>${[["Name is unique in the project", 1], ["No reference loop", 1], ["Every select has options", 1], ["Record ID has at least one attribute", 1]].map(([t]) => `<div style="display:flex;gap:8px;align-items:center"><span class="mark ok"></span>${t}</div>`).join("")}</div></div>`,
      `<button class="btn danger" ${kind === "model-edit" ? "" : "hidden"}>${icon("trash-2")}Delete model</button><div class="r"><button class="btn" data-act="closesheet">Cancel</button><button class="btn pri" data-act="closesheet" data-toast="Model saved">Save model</button></div>`, true, tape(m, { size: "sm" }));
  }
  if (kind.startsWith("user")) {
    const u = kind === "user-edit" ? U[arg] : { name: "", role: "researcher", projects: [] };
    const allowed = S.role === "admin" ? Object.keys(ROLE_LABEL) : ["data_manager", "researcher"];
    return wrap(kind === "user-edit" ? `Edit ${u.name}` : "Add user", `<div class="body">
      <div class="group"><h3 class="cap mute">Sign-in</h3>
        <div class="field"><label><span class="mark ${u.name ? "ok" : "req"}"></span>Username</label><input class="input mono" value="${esc(u.name)}" placeholder="firstname.l">${!u.name ? `<span class="hint">Checked for availability as you type.</span>` : ""}</div>
        <div class="field"><label>${kind === "user-new" ? `<span class="mark req"></span>Password` : "New password <span class='mute' style='font-weight:400'>leave blank to keep</span>"}</label><input class="input" type="password"></div></div>
      <div class="group"><h3 class="cap mute">Role</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">${Object.keys(ROLE_LABEL).map((r) => `<label class="panel" style="padding:12px;display:flex;gap:10px;align-items:flex-start;${allowed.includes(r) ? "" : "opacity:.4"};${u.role === r ? "border-color:var(--ink)" : ""}"><input type="radio" name="role" ${u.role === r ? "checked" : ""} ${allowed.includes(r) ? "" : "disabled"} style="margin-top:3px"><span><b>${ROLE_LABEL[r]}</b><span class="mute" style="display:block;font-size:12px">${allowed.includes(r) ? ROLE_HINT[r] : "Only admins can assign this role."}</span></span></label>`).join("")}</div></div>
      <div class="group"><h3 class="cap mute">Projects</h3>${PROJECTS.filter((p) => S.role === "admin" || me().projects.includes(p.id)).map((p) => `<label style="display:flex;gap:10px;align-items:center"><input type="checkbox" ${u.projects.includes(p.id) ? "checked" : ""}> ${esc(p.name)} <span class="chip">${p.version}</span>${p.archived ? `<span class="chip warn">Archived</span>` : ""}</label>`).join("")}</div></div>`,
      `<div class="r"><button class="btn" data-act="closesheet">Cancel</button><button class="btn pri" data-act="closesheet" data-toast="User saved">Save user</button></div>`);
  }
  return "";
}

/* ---------------- command palette ---------------- */
function cmd() {
  if (!S.cmd) return "";
  const q = (S.cmdq || "").toLowerCase();
  const hit = (s) => !q || s.toLowerCase().includes(q.replace("project:", ""));
  const groups = [
    ["Projects", PROJECTS.filter((p) => hit(p.name)).map((p) => [`#/p/zebrafish_regen_v2`, `${icon("folder")}${esc(p.name)} <span class="chip">${p.version}</span>`])],
    ["Models", q.startsWith("project:") ? [] : MODELS.filter((m) => hit(m.label)).map((m) => [`#/p/zebrafish_regen_v2/m/${m.name}`, `${tape(m, { size: "sm" })}<span class="mute mono" style="margin-left:auto">${fmt(m.records)}</span>`])],
    ["Records", q.length > 2 && !q.startsWith("project:") ? RECORDS.filter((r) => r.item_id.toLowerCase().includes(q)).slice(0, 5).map((r) => [`#/p/zebrafish_regen_v2/m/tissue_sample?rec=${r.item_id}`, `${tape("tissue_sample", { size: "sm" })}<span class="mono">${r.item_id}</span>`]) : []],
    ["Actions", q.startsWith("project:") ? [] : [["#/p/zebrafish_regen_v2/m/tissue_sample?sheet=record-new", `${icon("plus")}New record`], ["#/p/zebrafish_regen_v2/m/tissue_sample?sheet=import", `${icon("upload")}Import TSV`], ["#/projects/new", `${icon("folder-plus")}New project`]].filter(([, l]) => hit(l.replace(/<[^>]+>/g, "")))],
  ].filter(([, items]) => items.length);
  return `<div class="scrim" data-act="closecmd" style="z-index:60"></div><div class="cmd" role="dialog" aria-label="Search">
    <input id="cmdq" placeholder="Search projects, models, record IDs…" value="${esc(S.cmdq || "")}" autocomplete="off">
    <div class="res">${groups.map(([g, items]) => `<div class="grp cap">${g}</div>${items.map(([href, label], i) => `<a href="${href}" data-act="closecmd">${label}</a>`).join("")}`).join("") || `<div class="empty" style="padding:24px">Nothing matches “${esc(q)}”.</div>`}</div></div>`;
}

/* ---------------- router & events ---------------- */
function parse() {
  const [path, qs] = (location.hash.slice(1) || "/").split("?");
  const q = new URLSearchParams(qs || ""); const seg = path.split("/").filter(Boolean);
  if (seg[0] === "login") return { name: "login", q };
  if (seg[0] === "projects") return { name: seg[1] === "new" ? "new" : "projects", q };
  if (seg[0] === "admin") return { name: seg[1] === "audit" ? "audit" : "users", q };
  if (seg[0] === "p") return seg[2] === "m" ? { name: "model", project: seg[1], model: seg[3], tab: seg[4] === "files" ? seg[5] : seg[4], q } : { name: "project", project: seg[1], tab: seg[2], q };
  return { name: "dash", q };
}
function view(r) {
  switch (r.name) {
    case "login": return login();
    case "projects": return projects(r.q);
    case "new": return newProject(r.q);
    case "project": return project(r);
    case "model": return r.tab === "schema" ? schema(r) : r.tab === "charts" ? charts(r) : r.tab === "protocols" || r.tab === "images" ? files(r, r.tab) : records(r);
    case "users": return users();
    case "audit": return audit();
    default: return dashboard();
  }
}
let lastRoute = "";
function render(transition = false) {
  const r = parse();
  if (r.q.get("rec")) S.sel = r.q.get("rec");
  if (r.q.get("sheet")) { S.sheet = [r.q.get("sheet")]; S.step = 0; history.replaceState(null, "", location.hash.split("?")[0]); }
  const routeKey = location.hash.split("?")[0];
  const paint = () => {
    document.documentElement.dataset.theme = S.theme;
    $("#root").innerHTML = (r.name === "login" ? view(r) : shell(r, view(r))) + sheet() + cmd() + (S.toast ? `<div class="toast">${icon("check")}${esc(S.toast)}</div>` : "");
    window.lucide && lucide.createIcons();
    layoutMap();
    const ci = $("#cmdq"); if (ci) { ci.focus(); ci.setSelectionRange(ci.value.length, ci.value.length); }
  };
  const changed = routeKey !== lastRoute; lastRoute = routeKey;
  if (transition && changed && document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(paint); else paint();
  if (changed) window.scrollTo(0, 0);
}
function toast(t) { S.toast = t; render(); clearTimeout(toast.t); toast.t = setTimeout(() => { S.toast = null; render(); }, 2600); }

addEventListener("hashchange", () => { S.cmd = false; S.editing = false; if (!location.hash.includes("tissue_sample")) S.sel = null; render(true); });
addEventListener("resize", () => layoutMap());
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-act],[data-role],[data-sheet],[data-step],[data-sort],[data-unfilter],[data-chart],[data-go],[data-rec],[data-dash],[data-toast],[data-node]");
  if (!t) return;
  const d = t.dataset;
  if (d.toast && !d.act) { e.preventDefault(); return toast(d.toast); }
  if (d.role) { S.role = d.role; localSet("role", d.role); S.editing = false; return render(); }
  if (d.dash) { S.dashFilter = d.dash; return render(); }
  if (d.go) { e.preventDefault(); location.hash = d.go; return; }
  if (d.sheet) { e.preventDefault(); S.sheet = [d.sheet, d.m || d.u]; S.step = 0; S.unlock = false; return render(); }
  if (d.step !== undefined) { S.step = +d.step; return render(); }
  if (d.sort) { S.sort = [d.sort, S.sort[0] === d.sort && S.sort[1] === "asc" ? "desc" : "asc"]; return render(); }
  if (d.unfilter !== undefined) { S.filters.splice(+d.unfilter, 1); return render(); }
  if (d.chart) { S.chart = d.chart; return render(); }
  if (d.node) { S.pinned = S.pinned === d.node ? null : d.node; return focusMap(S.pinned); }
  if (d.rec) { S.sel = S.sel === d.rec ? null : d.rec; S.editing = false; return render(); }
  switch (d.act) {
    case "theme": S.theme = S.theme === "dark" ? "light" : "dark"; localSet("theme", S.theme); return render();
    case "nav": return $("#app").classList.toggle("nav-open");
    case "cmd": S.cmd = true; S.cmdq = d.q || ""; return render();
    case "closecmd": S.cmd = false; if (t.tagName !== "A") render(); return;
    case "closesheet": S.sheet = null; if (d.toast) return toast(d.toast); return render();
    case "close": S.sel = null; S.editing = false; return render();
    case "edit": S.editing = true; return render();
    case "cancel": S.editing = false; return render();
    case "save": { S.editing = false; render(); $$(`tr.sel td[data-k]`).slice(2, 4).forEach((c) => c.classList.add("flash")); return toast("Record saved"); }
    case "saverec": S.sheet = null; return toast("Record fli1-EGFP_1204_fin_7dpa created");
    case "del": return toast("Deleting asks for confirmation and lists 2 child records first");
    case "clearf": S.filters = []; return render();
    case "unlock": S.unlock = !S.unlock; return render();
    case "diff": { const i = +d.i; S.auditOpen.has(i) ? S.auditOpen.delete(i) : S.auditOpen.add(i); return render(); }
  }
});
document.addEventListener("dblclick", (e) => { const n = e.target.closest("[data-node]"); if (n) location.hash = `#/p/zebrafish_regen_v2/m/${n.dataset.node}`; });
document.addEventListener("mouseover", (e) => { const n = e.target.closest("[data-node],[data-hover]"); if (!$("#map")) return; focusMap(n ? n.dataset.node || n.dataset.hover : S.pinned); });
document.addEventListener("focusin", (e) => { const n = e.target.closest("[data-node]"); if (n) focusMap(n.dataset.node); });
document.addEventListener("submit", (e) => { e.preventDefault(); const pw = $("input[type=password]"); if (!pw.value) { $("#lerr").textContent = "Enter your password."; pw.classList.add("bad"); pw.focus(); return; } location.hash = "#/"; });
document.addEventListener("input", (e) => {
  if (e.target.id === "cmdq") { S.cmdq = e.target.value; const pos = e.target.selectionStart; render(); const c = $("#cmdq"); c.setSelectionRange(pos, pos); return; }
  if (e.target.id === "np-name" || e.target.id === "np-ver") { S.np = { name: $("#np-name").value, ver: $("#np-ver").value }; const id = e.target.id, pos = e.target.selectionStart; render(); const el = $("#" + id); el.focus(); el.setSelectionRange(pos, pos); return; }
  const f = e.target.dataset.f; if (!f) return;
  const v = e.target.value.trim(), re = e.target.dataset.re, mark = $(`[data-mark="${f}"]`), err = $(`[data-err="${f}"]`);
  const field = M.tissue_sample.fields.find((x) => x.key === f);
  let msg = "";
  if (!v && field?.required) msg = "Required.";
  else if (v && field?.type === "number" && isNaN(+v.replace(",", "."))) msg = "Use a number, e.g. 2.41";
  else if (v && field?.type === "number" && v.includes(",")) msg = "Use a dot for decimals: " + v.replace(",", ".");
  else if (v && re && !new RegExp(re).test(v)) msg = "Doesn't match the pattern " + re;
  mark.className = "mark " + (msg ? "bad" : v ? "ok" : field?.required ? "req" : ""); err.textContent = msg; e.target.classList.toggle("bad", !!msg);
  const tissue = $('[data-f="tissue"]')?.value, dpa = $('[data-f="dpa"]')?.value;
  const p = $("#idprev"); if (p) p.textContent = `fli1-EGFP_1204_${tissue ? { "caudal fin": "fin", heart: "heart", retina: "ret", liver: "liv" }[tissue] || tissue : "{tissue}"}_${dpa ? dpa + "dpa" : "{dpa}"}`;
});
document.addEventListener("change", (e) => { if (e.target.dataset.f) e.target.dispatchEvent(new Event("input", { bubbles: true })); });
document.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); S.cmd = !S.cmd; S.cmdq = ""; return render(); }
  if (e.key === "Escape") { if (S.cmd) S.cmd = false; else if (S.sheet) S.sheet = null; else if (S.sel) { S.sel = null; S.editing = false; } else return; return render(); }
  if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); S.cmd = true; S.cmdq = ""; render(); }
  if (e.key === "Enter" && document.activeElement.dataset?.node) location.hash = `#/p/zebrafish_regen_v2/m/${document.activeElement.dataset.node}`;
});
render();
