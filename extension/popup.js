const box = document.getElementById("enabled");
const status = document.getElementById("status");
const list = document.getElementById("list");

chrome.storage.local.get({ enabled: true }, (v) => {
  box.checked = v.enabled;
  refresh();
});
box.onchange = () => {
  chrome.storage.local.set({ enabled: box.checked });
  setTimeout(refresh, 300);
};

async function refresh() {
  list.innerHTML = "";
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;
  chrome.tabs.sendMessage(tab.id, { type: "dpd:findings" }, (res) => {
    if (chrome.runtime.lastError || !res) {
      status.textContent = "Not available on this page.";
      return;
    }
    if (!res.enabled) {
      status.textContent = "Warnings are off.";
      return;
    }
    // Diagnostics: how often the page was scanned, and the last error if a scan failed.
    const diag = document.getElementById("diag");
    diag.textContent = `Scanned ${res.scans} time${res.scans === 1 ? "" : "s"}${res.error ? ". Error: " + res.error : ""}`;
    diag.style.color = res.error ? "#c92a2a" : "";
    status.textContent = res.findings.length
      ? `${res.findings.length} dark pattern${res.findings.length === 1 ? "" : "s"} on this page:`
      : "No dark patterns found on this page.";
    for (const f of res.findings) {
      const p = DPD_PATTERNS[f.pattern];
      const li = document.createElement("li");
      li.innerHTML = `<div class="n"></div><div class="muted"></div>`;
      li.querySelector(".n").textContent = p.name;
      li.querySelector(".n").classList.add(f.confidence);
      li.querySelector(".muted").textContent = `${f.confidence === "high" ? "Confirmed" : "Likely"} · exploits ${p.bias.toLowerCase()}`;
      list.appendChild(li);
    }
  });
}

// ---------- second check with Jev ----------
const key = document.getElementById("key");
const check = document.getElementById("check");
const jevStatus = document.getElementById("jevstatus");
chrome.storage.local.get({ jevKey: "" }, (v) => { key.value = v.jevKey; });
key.onchange = () => chrome.storage.local.set({ jevKey: key.value.trim() });

check.onclick = async () => {
  // Chrome only asks for the permission right after a click, so this comes first.
  const allowed = await chrome.permissions.request({ origins: [DPD_JEV.ORIGIN + "*"] });
  if (!allowed) { jevStatus.textContent = "Without that permission the check can't run."; return; }
  await chrome.storage.local.set({ jevKey: key.value.trim() });
  check.disabled = true;
  jevStatus.textContent = "Checking…";
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const res = await chrome.tabs.sendMessage(tab.id, { type: "dpd:jev" }).catch(() => ({ error: "Not available on this page." }));
  check.disabled = false;
  jevStatus.textContent = res.error
    || `Sent ${res.asked} text${res.asked === 1 ? "" : "s"}${res.skipped ? ` (${res.skipped} left, click again)` : ""}. ${res.found ? `${res.found} more found, marked "Likely".` : "Nothing more found."}`;
  refresh();
};
