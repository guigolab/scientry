// Synthetic demo data for the prototype. Shapes follow front/scientry/types/index.ts.
const TAPES = ["yellow", "orange", "pink", "violet", "blue", "teal", "green", "white"];

const USERS = [
  { name: "emilio.r", initials: "ER", role: "admin", projects: [] },
  { name: "marta.r", initials: "MR", role: "project_manager", projects: ["zebrafish_regen_v2", "axolotl_blastema_v1"] },
  { name: "jordi.c", initials: "JC", role: "data_manager", projects: ["zebrafish_regen_v2"] },
  { name: "anna.l", initials: "AL", role: "data_manager", projects: ["zebrafish_regen_v2", "organoid_screen_v3"] },
  { name: "sofia.b", initials: "SB", role: "data_manager", projects: ["zebrafish_regen_v2", "mouse_cortex_sn_v1"] },
  { name: "pau.g", initials: "PG", role: "researcher", projects: ["zebrafish_regen_v2", "axolotl_blastema_v1", "organoid_screen_v3"] },
  { name: "lucia.m", initials: "LM", role: "researcher", projects: ["organoid_screen_v3"] },
  { name: "oriol.f", initials: "OF", role: "project_manager", projects: ["organoid_screen_v3", "soil_microbiome_v1"] },
  { name: "nuria.v", initials: "NV", role: "researcher", projects: ["mouse_cortex_sn_v1"] },
];
const ROLE_LABEL = { admin: "Admin", project_manager: "Project manager", data_manager: "Data manager", researcher: "Researcher" };
const ROLE_HINT = {
  admin: "Everything, including users and the audit log.",
  project_manager: "Creates projects; edits schema and data in assigned projects.",
  data_manager: "Creates and edits records in assigned projects.",
  researcher: "Reads and exports data in assigned projects.",
};

const MODELS = [
  { name: "fish_line", label: "Fish line", tape: "yellow", parent: null, records: 48, protocols: 3, images: 0, updated: ["AL", "12 Dec"],
    description: "Transgenic and wild-type lines kept in the facility.",
    fields: [
      { key: "line_name", type: "text", required: true, description: "Allele or transgene shorthand", regex: "^[a-z0-9:()-]+$" },
      { key: "genotype", type: "select", required: true, choices: ["wt", "het", "hom"] },
      { key: "background", type: "select", required: true, choices: ["AB", "TU", "WIK"] },
      { key: "transgene", type: "text", required: false },
      { key: "origin_lab", type: "text", required: false },
    ], id_format: ["line_name"] },
  { name: "specimen", label: "Specimen", tape: "orange", parent: "fish_line", inherit: true, records: 1204, protocols: 2, images: 0, updated: ["MR", "today"],
    description: "Individual fish taken from a line.",
    fields: [
      { key: "specimen_no", type: "number", required: true, description: "Running number per line" },
      { key: "sex", type: "select", required: true, choices: ["F", "M"] },
      { key: "age_mpf", type: "number", required: true, description: "Months post fertilisation" },
      { key: "injury", type: "select", required: true, choices: ["none", "fin amputation", "cryoinjury", "retina lesion"] },
      { key: "collected", type: "date", required: true },
    ], id_format: ["specimen_no"] },
  { name: "tissue_sample", label: "Tissue sample", tape: "pink", parent: "specimen", inherit: true, records: 3611, protocols: 4, images: 186, updated: ["MR", "4 min"],
    description: "Dissected tissue, one row per piece.",
    fields: [
      { key: "tissue", type: "select", required: true, choices: ["caudal fin", "heart", "retina", "liver"] },
      { key: "dpa", type: "number", required: true, description: "Days post amputation or injury" },
      { key: "weight_mg", type: "number", required: false, regex: "^\\d+(\\.\\d{1,2})?$" },
      { key: "fixative", type: "select", required: true, choices: ["PFA 4%", "RNAlater", "none"] },
      { key: "collected", type: "date", required: true },
      { key: "notes", type: "text", required: false },
    ], id_format: ["tissue", "dpa"] },
  { name: "rna_extraction", label: "RNA extraction", tape: "violet", parent: "tissue_sample", inherit: true, records: 2980, protocols: 2, images: 0, updated: ["JC", "2 h"],
    description: "Total RNA isolated from a tissue sample.",
    fields: [
      { key: "extract_no", type: "text", required: true },
      { key: "kit", type: "select", required: true, choices: ["RNeasy Micro", "Direct-zol", "TRIzol"] },
      { key: "conc_ng_ul", type: "number", required: true },
      { key: "rin", type: "number", required: false },
      { key: "extracted", type: "date", required: true },
    ], id_format: ["extract_no"] },
  { name: "library_prep", label: "Library prep", tape: "blue", parent: "rna_extraction", inherit: true, records: 2740, protocols: 1, images: 0, updated: ["JC", "18 Dec"],
    description: "Sequencing libraries.",
    fields: [
      { key: "lib_no", type: "text", required: true },
      { key: "kit", type: "select", required: true, choices: ["Smart-seq3", "TruSeq Stranded", "NEBNext Ultra II"] },
      { key: "index", type: "text", required: true, regex: "^[ACGT]{8}$" },
      { key: "insert_bp", type: "number", required: false },
    ], id_format: ["lib_no"] },
  { name: "sequencing_run", label: "Sequencing run", tape: "teal", parent: null, records: 36, protocols: 1, images: 0, updated: ["SB", "9 Dec"],
    description: "Runs on the CNAG and in-house instruments.",
    fields: [
      { key: "run_id", type: "text", required: true },
      { key: "instrument", type: "select", required: true, choices: ["NovaSeq 6000", "NextSeq 2000"] },
      { key: "flowcell", type: "text", required: true },
      { key: "run_date", type: "date", required: true },
    ], id_format: ["run_id"] },
  { name: "imaging_session", label: "Imaging session", tape: "green", parent: "specimen", inherit: true, records: 412, protocols: 2, images: 1240, updated: ["AL", "20 Dec"],
    description: "Live and fixed imaging of a specimen.",
    fields: [
      { key: "session_no", type: "number", required: true },
      { key: "microscope", type: "select", required: true, choices: ["Zeiss LSM 980", "Leica SP8", "Nikon Ti2"] },
      { key: "channels", type: "select", multi: true, required: true, choices: ["GFP", "mCherry", "DAPI", "Brightfield"] },
      { key: "magnification", type: "select", required: true, choices: ["10x", "20x", "40x", "63x"] },
      { key: "imaged", type: "date", required: true },
    ], id_format: ["session_no"] },
];

const PROJECTS = [
  { id: "zebrafish_regen_v2", name: "Zebrafish regeneration atlas", version: "v2", archived: false, created_by: "MR", created: "3 Mar 2026",
    description: "Fin, heart and retina regeneration across transgenic lines, from fish to sequencing.", members: 6,
    models: MODELS.map((m) => ({ tape: m.tape, label: m.label, records: m.records })) },
  { id: "axolotl_blastema_v1", name: "Axolotl limb blastema", version: "v1", archived: false, created_by: "MR", created: "11 Jun 2026",
    description: "Blastema cell states after limb amputation.", members: 3,
    models: [{ tape: "yellow", label: "Animal", records: 64 }, { tape: "orange", label: "Amputation", records: 128 }, { tape: "pink", label: "Biopsy", records: 512 }, { tape: "violet", label: "scRNA library", records: 96 }] },
  { id: "organoid_screen_v3", name: "Organoid drug screen", version: "v3", archived: false, created_by: "OF", created: "2 Sep 2026",
    description: "Intestinal organoids against a 384-compound panel.", members: 5,
    models: [{ tape: "blue", label: "Organoid line", records: 12 }, { tape: "teal", label: "Plate", records: 220 }, { tape: "green", label: "Well", records: 8448 }, { tape: "yellow", label: "Compound", records: 384 }, { tape: "pink", label: "Readout", records: 8448 }] },
  { id: "mouse_cortex_sn_v1", name: "Mouse cortex snRNA-seq", version: "v1", archived: false, created_by: "ER", created: "19 Nov 2026",
    description: "", members: 2, models: [] },
  { id: "soil_microbiome_v1", name: "Soil microbiome survey", version: "v1", archived: true, created_by: "OF", created: "14 Feb 2025",
    description: "Montseny transect, 2024 season. Closed.", members: 4,
    models: [{ tape: "green", label: "Site", records: 40 }, { tape: "orange", label: "Core", records: 480 }, { tape: "violet", label: "Extraction", records: 470 }] },
];

// deterministic pseudo-random
let _s = 7;
const rnd = () => ((_s = (_s * 16807) % 2147483647) / 2147483647);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const LINES = ["fli1-EGFP", "myl7-mCherry", "wt-AB", "tp53-M214K", "sox10-GFP"];
const WHO = ["MR", "JC", "AL", "SB"];

function tissueRecords(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const line = pick(LINES), sp = String(1204 - Math.floor(i / 3)).padStart(4, "0");
    const tissue = pick(["caudal fin", "caudal fin", "heart", "retina", "liver"]);
    const dpa = pick([0, 1, 3, 7, 14, 30]);
    const short = { "caudal fin": "fin", heart: "heart", retina: "ret", liver: "liv" }[tissue];
    const day = 22 - Math.floor(i / 6);
    out.push({
      item_id: `${line}_${sp}_${short}_${dpa}dpa`, reference_id: `${line}_${sp}`,
      tissue, dpa, weight_mg: i === 1 ? null : +(0.4 + rnd() * 4.6).toFixed(2), fixative: pick(["PFA 4%", "RNAlater", "RNAlater", "none"]),
      collected: `2026-12-${String(Math.max(day, 1)).padStart(2, "0")}`, notes: i % 7 === 0 ? "regrowth uneven" : "",
      by: pick(WHO), when: i === 0 ? "4 min" : i < 6 ? `${i * 2} h` : `${Math.max(day, 1)} Dec`,
      children: { rna_extraction: i % 4 === 3 ? 0 : 1 + (i % 2), imaging_session: 0 },
    });
  }
  return out;
}
const RECORDS = tissueRecords(60);

const AUDIT = [
  { day: "Today", who: "MR", action: "update", type: "record", model: "tissue_sample", id: "fli1-EGFP_1204_fin_7dpa", when: "13:21",
    diff: [["weight_mg", "2.14", "2.41"], ["notes", "", "regrowth uneven"]] },
  { day: "Today", who: "MR", action: "create", type: "record", model: "specimen", id: "fli1-EGFP_1204", when: "12:58",
    diff: [["sex", null, "F"], ["age_mpf", null, "6"], ["injury", null, "fin amputation"]] },
  { day: "Today", who: "JC", action: "upload", type: "record", model: "rna_extraction", id: "120 records from rna_dec22.tsv", when: "11:02", meta: "120 created · 4 skipped" },
  { day: "Today", who: "AL", action: "upload", type: "file_link", model: "imaging_session", id: "fin_7dpa_lsm980_0412.czi", when: "09:40" },
  { day: "Yesterday", who: "MR", action: "update", type: "model", model: "imaging_session", id: "imaging_session", when: "17:12",
    diff: [["fields.channels.choices", "GFP, mCherry, DAPI", "GFP, mCherry, DAPI, Brightfield"]] },
  { day: "Yesterday", who: "SB", action: "delete", type: "record", model: "specimen", id: "wt-AB_0098", when: "15:30",
    diff: [["sex", "M", null], ["age_mpf", "4", null]] },
  { day: "Yesterday", who: "ER", action: "update", type: "project", model: null, id: "zebrafish_regen_v2", when: "10:05",
    diff: [["description", "Fin and heart regeneration…", "Fin, heart and retina regeneration…"]] },
  { day: "20 Dec", who: "AL", action: "create", type: "model", model: "imaging_session", id: "imaging_session", when: "16:44" },
  { day: "20 Dec", who: "OF", action: "archive", type: "project", model: null, id: "soil_microbiome_v1", when: "09:15" },
];

const FILES = {
  protocols: [
    { name: "Tissue dissection SOP v4", ext: "pdf", by: "MR", date: "2 Nov", desc: "Fin, heart and retina dissection with timings." },
    { name: "PFA fixation", ext: "docx", by: "AL", date: "18 Oct", desc: "4% PFA overnight at 4 °C." },
    { name: "RNAlater storage", ext: "pdf", by: "JC", date: "5 Oct", desc: "" },
    { name: "Weighing on XS205", ext: "pdf", by: "SB", date: "1 Sep", desc: "Balance calibration and tare." },
  ],
  images: Array.from({ length: 8 }, (_, i) => ({ name: `fin_${[0, 1, 3, 7, 7, 14, 30, 30][i]}dpa_${String(400 + i * 3).padStart(4, "0")}.png`, by: pick(WHO), date: `${20 - i} Dec`, desc: i % 3 ? "LSM 980, GFP" : "" })),
};
