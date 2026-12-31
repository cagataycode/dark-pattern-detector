// Sends texts to Jev, one request each, for a content script that the user asked to check.
importScripts("jev.js");

async function askOne(text, key) {
  for (let i = 0; ; i++) {
    const r = await fetch(DPD_JEV.URL, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + key },
      body: JSON.stringify(DPD_JEV.request(text)),
      signal: AbortSignal.timeout(10000),
    });
    if (r.ok) return DPD_JEV.verdict((await r.json()).answers.tactic);
    if (i < 2 && (r.status === 429 || r.status >= 500)) { await new Promise((ok) => setTimeout(ok, 700 * 2 ** i)); continue; }
    const why = await r.json().then((j) => j.detail && j.detail.message).catch(() => null);
    throw new Error(r.status === 401 || r.status === 403 ? "TypeSafe didn't accept the API key." : why || `Jev answered with error ${r.status}.`);
  }
}

async function askAll(texts) {
  const { jevKey } = await chrome.storage.local.get("jevKey");
  if (!jevKey) throw new Error("Add your TypeSafe API key first.");
  const verdicts = new Array(texts.length);
  let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < texts.length) { const i = next++; verdicts[i] = await askOne(texts[i], jevKey); }
  }));
  return verdicts;
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!msg || msg.type !== "dpd:ask" || sender.id !== chrome.runtime.id) return;
  askAll(msg.texts).then((verdicts) => reply({ verdicts }), (e) => reply({ error: String(e.message || e) }));
  return true; // the reply comes later
});
