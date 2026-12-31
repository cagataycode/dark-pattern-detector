// Asks TypeSafe's Jev (a decision model that answers with probabilities, not text) which pattern a shop text uses.
// Answers are cached in a file, so a repeated run costs nothing. Changing the question starts a new one.
//
// Needs TYPESAFE_API_KEY. The texts come from public datasets; nothing else is sent.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const { DPD_JEV } = vm.runInNewContext(readFileSync(join(here, "../../extension/jev.js"), "utf8") + "\n;({ DPD_JEV })", {});

async function one(text) {
  for (let i = 0; ; i++) {
    const t0 = performance.now();
    const r = await fetch(DPD_JEV.URL, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.TYPESAFE_API_KEY}` },
      body: JSON.stringify(DPD_JEV.request(text)),
    });
    if (r.ok) {
      const j = await r.json();
      return { choice: j.answers.tactic.choice, p: j.answers.tactic.probabilities, ms: performance.now() - t0, model: j.model, tokens: j.usage.input_tokens };
    }
    const body = await r.text();
    if (i === 5 || !(r.status === 429 || r.status >= 500)) throw new Error(`Jev ${r.status}: ${body.slice(0, 300)}`);
    await new Promise((ok) => setTimeout(ok, 1000 * 2 ** i));
  }
}

export async function ask(texts, file) {
  const question = JSON.stringify(DPD_JEV.QUESTION);
  const old = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const cache = old.question === question ? old.answers : {};
  const asked = texts.filter(DPD_JEV.worthAsking); // the rest never leaves the browser in the extension either
  const todo = asked.filter((t) => !cache[t]);
  const save = () => writeFileSync(file, JSON.stringify({ question, answers: cache }));
  let next = 0;
  try {
    await Promise.all(Array.from({ length: 16 }, async () => {
      while (next < todo.length) { const t = todo[next++]; cache[t] = await one(t); }
    }));
  } finally { save(); }
  const got = asked.map((t) => cache[t]);
  const verdict = (t) => {
    const v = DPD_JEV.worthAsking(t) && DPD_JEV.verdict({ choice: cache[t].choice, probabilities: cache[t].p });
    return v ? [v.pattern] : [];
  };
  const ms = got.map((g) => g.ms).sort((a, b) => a - b);
  return {
    answers: Object.fromEntries(texts.map((t) => [t, verdict(t)])),
    model: got[0].model, asked: asked.length, of: texts.length, medianMs: Math.round(ms[ms.length >> 1]), tokens: got.reduce((n, g) => n + g.tokens, 0),
  };
}
