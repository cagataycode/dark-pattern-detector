// Downloads the labelled text used by eval/text/run.mjs from Hugging Face into eval/text/data/ (not committed)
// and writes one normalised file per set.
//
//   mathur   1,818 dark patterns from about 11,000 shopping sites (Mathur et al. 2019), hf: SAN45/dark_patterns.csv
//            plus ordinary shop text as negatives (Yada et al. 2022), hf: RachitD15673/dark_patterns
//            Split in half by wording: "Only 3 left" and "Only 7 left" always land in the same half.
//            Rules are tuned on `dev` only; `test` is for reporting.
//   wipi     1,161 web pages, every element labelled by hand (Nayak et al., CCS 2025),
//            hf: WIPI/deceptive_patterns_manual_annotations. Never used for tuning.
//
// Usage: HYPARQUET=/path/to/node_modules/hyparquet/src/hyparquet.js node eval/text/fetch.mjs

import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "data");
mkdirSync(out, { recursive: true });

async function get(url) {
  for (let i = 0; ; i++) {
    const r = await fetch(url);
    if (r.ok) return r;
    if (i === 5) throw new Error(`${r.status} for ${url}`);
    await new Promise((ok) => setTimeout(ok, 2000 * 2 ** i));
  }
}
const file = async (ds, f) => (await get(`https://huggingface.co/datasets/${ds}/resolve/main/${f}`)).text();

function csv(text) {
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const clean = (s) => s.replace(/\s+/g, " ").trim();
const template = (s) => clean(s).toLowerCase().replace(/\d+/g, "#").replace(/[^\p{L}#%€$£ ]/gu, "").replace(/\s+/g, " ").trim();
const half = (t) => (createHash("sha256").update(t).digest()[0] % 2 ? "test" : "dev");

// ---------- mathur ----------
// What the detector claims to catch from text alone. The other types need the page or the flow around them.
const TYPES = {
  "Countdown Timer": "urgency", "Limited-time Message": "urgency",
  "Low-stock Message": "scarcity", "High-demand Message": "scarcity", "Activity Notification": "scarcity",
  "Confirmshaming": "confirmshaming",
};
const seen = new Set();
const mathur = [];
const add = (text, label, type) => {
  const t = template(text);
  if (!t || seen.has(t)) return;
  seen.add(t);
  mathur.push({ text: clean(text), label, type, split: half(t) });
};
for (const r of csv(await file("SAN45/dark_patterns.csv", "dark_patterns.csv"))) {
  add(r["Pattern String"], TYPES[r["Pattern Type"]] || "other", r["Pattern Type"]);
}
for (const f of ["train", "test", "validation"]) {
  for (const r of csv(await file("RachitD15673/dark_patterns", f + ".csv"))) if (r.target === "0") add(r.text, "none", "ordinary text");
}
writeFileSync(join(out, "mathur.json"), JSON.stringify(mathur));

// ---------- wipi ----------
const DS = "WIPI/deceptive_patterns_manual_annotations";
const wipi = [];
const cells = (s) => s.trim().split("\n").map((l) => l.split('"|"').map((c) => c.trim().replace(/^"|"$/g, "")));
// Their OCR puts spaces around punctuation: "No , thanks", "15 %".
const glue = (s) => clean(s).replace(/ ([,.!?%:;)])/g, "$1").replace(/([($€£]) (?=\d)/g, "$1").replace(/ ' ?(?=(s|t|re|ll|d|m)\b)/g, "'");
// This set is only published as parquet, hence the one dependency (npm i hyparquet).
const { parquetReadObjects } = await import(process.env.HYPARQUET || "hyparquet");
const parquet = await (await get(`https://huggingface.co/datasets/${DS}/resolve/main/data/data-00000-of-00001.parquet`)).arrayBuffer();
for (const row of await parquetReadObjects({ file: parquet })) {
  const o = cells(row.output);
  wipi.push({
    site: row.site_name.replace(/\.csv$/, ""),
    items: cells(row.input).map((c, i) => ({
      text: glue(c[0]), role: c[1],
      label: { "fake-scarcity-fake-urgency": "pressure", confirmshaming: "confirmshaming" }[o[i][1]] || "none",
      raw: o[i][1],
    })).filter((x) => x.text),
  });
}
writeFileSync(join(out, "wipi.json"), JSON.stringify(wipi));

const count = (a, k) => a.reduce((n, x) => ((n[x[k]] = (n[x[k]] || 0) + 1), n), {});
for (const s of ["dev", "test"]) console.log("mathur", s, count(mathur.filter((x) => x.split === s), "label"));
console.log("wipi", wipi.length, "pages", count(wipi.flatMap((p) => p.items), "label"));
