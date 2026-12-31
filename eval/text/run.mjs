// Accuracy of the text rules on labelled text from real websites (see fetch.mjs for the sets).
// Runs the extension's own detect.js in Chrome, so it measures what the extension does.
//
// Usage: node eval/text/run.mjs [mathur:dev|mathur:test|wipi|wipi:dev|wipi:test] [--detect path/to/detect.js] [--misses] [--save file]
//        --jev also asks TypeSafe's Jev model about every text (TYPESAFE_API_KEY) and scores it alone and with the rules.

import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ask } from "./jev.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../..");
const puppeteer = createRequire(import.meta.url)(process.env.PUPPETEER_CORE || "puppeteer-core");
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const set = args.find((a) => /^(mathur|wipi)/.test(a)) || "mathur:test";
const detectJs = readFileSync(opt("--detect") || join(root, "extension/detect.js"), "utf8");
const [name, split] = set.split(":");
const data = JSON.parse(readFileSync(join(here, "data", name + ".json"), "utf8"));

// Each page is a list of { text, label }. In mathur every text stands alone. Everything is shown as a button, because
// neither set says reliably what was clickable (wipi's roles are guessed from screenshots) and confirmshaming
// is only looked for on things you can click.
// wipi:test leaves out the first 374 pages, which were used to cut Jev's false alarms.
const JEV_DEV_PAGES = 374;
const pages = name === "wipi"
  ? data.slice(split === "test" ? JEV_DEV_PAGES : 0, split === "dev" ? JEV_DEV_PAGES : undefined).map((p) => p.items)
  : data.filter((x) => x.split === split).map((x) => [x]);

// Runs in the page. A countdown only counts as one when it's seen ticking, which a dataset of still text
// can't show. So texts labelled as pressure that contain a running time are shown one second earlier first.
function flag(items) {
  const RUNNING = /\d+\s*:\s*\d{2}(?:\s*:\s*\d{2})*|\d+\s*(?:minutes?|mins?|m|seconds?|secs?|s)\b(?:\W*\d+\s*(?:seconds?|secs?|s)\b)?/i;
  const earlier = (t) => t.replace(RUNNING, (m) => m.replace(/\d+(?=\D*$)/, (n) => String(+n + 1).padStart(n.length, "0")));
  sessionStorage.clear();
  document.body.replaceChildren();
  const els = items.map((it) => {
    const el = document.createElement("button");
    el.textContent = it.label === "urgency" || it.label === "pressure" ? earlier(it.text) : it.text;
    document.body.append(el);
    return el;
  });
  const state = DPD.newState();
  DPD.scan(state, null);
  els.forEach((el, i) => { if (el.textContent !== items[i].text) el.textContent = items[i].text; });
  const out = items.map(() => []);
  for (const f of DPD.scan(state, null)) {
    const i = els.findIndex((el) => el === f.el || el.contains(f.el));
    if (i >= 0 && !out[i].includes(f.pattern)) out[i].push(f.pattern);
  }
  return out;
}

const server = createServer((_q, res) => res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><body></body>"));
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true, args: (process.env.CHROME_ARGS || "").split(" ").filter(Boolean),
});
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.evaluate(detectJs + "\n;globalThis.DPD = DPD;");
const flags = [];
for (let i = 0; i < pages.length; i += 100) {
  flags.push(...await page.evaluate(`((ps) => ps.map(${flag.toString()}))(${JSON.stringify(pages.slice(i, i + 100))})`));
}
await browser.close();
server.close();

// ---------- scoring ----------
const TEXT = ["urgency", "scarcity", "confirmshaming"];
const all = pages.flatMap((p, i) => p.map((it, j) => ({ ...it, page: i, flags: flags[i][j].filter((f) => TEXT.includes(f)) })));
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + "%" : "–");
const f1 = (tp, fp, fn) => (tp ? ((200 * tp) / (2 * tp + fp + fn)).toFixed(1) + "%" : "–");
const line = (n, tp, fp, fn) => ({ pattern: n, tp, fp, fn, precision: pct(tp, tp + fp), recall: pct(tp, tp + fn), f1: f1(tp, fp, fn) });

function score(items) {
  const report = {};
  if (name === "mathur") {
    // Is a dark pattern flagged at all? "other" (types the rules don't claim) is left out here and shown apart.
    const known = items.filter((x) => x.label !== "other");
    const tp = known.filter((x) => x.label !== "none" && x.flags.length), fn = known.filter((x) => x.label !== "none" && !x.flags.length);
    const fp = known.filter((x) => x.label === "none" && x.flags.length), tn = known.filter((x) => x.label === "none" && !x.flags.length);
    report.any = { ...line("any", tp.length, fp.length, fn.length), accuracy: pct(tp.length + tn.length, known.length), falseAlarms: pct(fp.length, fp.length + tn.length) };
    report.rightType = pct(tp.filter((x) => x.flags.includes(x.label)).length, tp.length);
    report.byType = {};
    for (const x of items.filter((y) => y.label !== "none")) {
      const r = (report.byType[x.type] ||= { claimed: x.label !== "other", n: 0, flagged: 0 });
      r.n++; if (x.flags.length) r.flagged++;
    }
    for (const r of Object.values(report.byType)) r.recall = pct(r.flagged, r.n);
    if (args.includes("--misses")) report.examples = { missed: fn.map((x) => `${x.type}: ${x.text}`), falseAlarms: fp.map((x) => `${x.flags}: ${x.text}`) };
  } else {
    // Urgency and scarcity share one label here. Counted per element and per page, because the labels also cover
    // fragments of a banner ("DAYS", "this product.").
    const kinds = { pressure: ["urgency", "scarcity"], confirmshaming: ["confirmshaming"] };
    for (const [k, pats] of Object.entries(kinds)) {
      const hit = (x) => x.flags.some((f) => pats.includes(f));
      const n = (a, t, h) => a.filter((x) => (x.label === k) === t && hit(x) === h).length;
      const by = pages.map((_, i) => items.filter((x) => x.page === i));
      const pg = by.map((xs) => [xs.some((x) => x.label === k), xs.some(hit)]);
      const pn = (t, h) => pg.filter((p) => p[0] === t && p[1] === h).length;
      report[k] = { element: line(k, n(items, true, true), n(items, false, true), n(items, true, false)), page: line(k, pn(true, true), pn(false, true), pn(true, false)) };
      if (args.includes("--misses")) report[k].examples = {
        falseAlarms: items.filter((x) => x.label !== k && hit(x)).map((x) => `${x.flags} (labelled ${x.raw}): ${x.text}`),
        missed: items.filter((x) => x.label === k && !hit(x)).map((x) => x.text) };
    }
  }
  return report;
}

const report = { set, date: new Date().toISOString().slice(0, 10), items: all.length, rules: score(all) };
if (args.includes("--jev")) {
  const { answers, ...stats } = await ask([...new Set(all.map((x) => x.text))], join(here, "data", "jev.json"));
  const jev = (x) => answers[x.text].filter((f) => TEXT.includes(f));
  report.jevModel = stats;
  report.jev = score(all.map((x) => ({ ...x, flags: jev(x) })));
  report.rulesOrJev = score(all.map((x) => ({ ...x, flags: [...new Set([...x.flags, ...jev(x)])] })));
}
console.log(JSON.stringify(report, null, 1));
const save = opt("--save");
if (save) writeFileSync(save, JSON.stringify(report, null, 1) + "\n");
