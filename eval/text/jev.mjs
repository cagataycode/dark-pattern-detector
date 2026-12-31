// Asks TypeSafe's Jev (a decision model that answers with probabilities, not text) which pattern a shop text uses.
// Answers are cached in a file, so a repeated run costs nothing. Delete the file after changing the question.
//
// Needs TYPESAFE_API_KEY. The texts come from public datasets; nothing else is sent.

import { existsSync, readFileSync, writeFileSync } from "node:fs";

const URL_ = "https://api.typesafe.ai/v1/systemone";
const QUESTION = {
  type: "choice",
  instructions: "This is one piece of text from a shopping website. Which pressure tactic does it use on the shopper, if any?",
  criteria: {
    urgency: "A countdown, a deadline, or a limited-time claim that pushes the shopper to act now",
    scarcity: "A claim of low stock or high demand, or of what other shoppers are viewing, adding or buying",
    confirmshaming: "A way to decline an offer, worded so that saying no sounds foolish or shameful",
    none: "Ordinary shop text: product names, menus, prices, policies, reviews, plain buttons, a neutral 'No thanks'",
  },
};

async function one(text) {
  for (let i = 0; ; i++) {
    const t0 = performance.now();
    const r = await fetch(URL_, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.TYPESAFE_API_KEY}` },
      body: JSON.stringify({ model: "jev-latest", state: text, questions: { tactic: QUESTION } }),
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
  const cache = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const todo = texts.filter((t) => !cache[t]);
  const save = () => writeFileSync(file, JSON.stringify(cache));
  let next = 0;
  try {
    await Promise.all(Array.from({ length: 8 }, async () => {
      while (next < todo.length) { const t = todo[next++]; cache[t] = await one(t); }
    }));
  } finally { save(); }
  const got = texts.map((t) => cache[t]);
  const ms = got.map((g) => g.ms).sort((a, b) => a - b);
  return {
    answers: Object.fromEntries(texts.map((t) => [t, cache[t].choice === "none" ? [] : [cache[t].choice]])),
    model: got[0].model, medianMs: Math.round(ms[ms.length >> 1]), tokens: got.reduce((n, g) => n + g.tokens, 0),
  };
}
