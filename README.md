# dark-pattern-detector

A Chrome extension that flags manipulative design while you shop and names the cognitive bias each pattern exploits. Detection runs locally with rules. An AI model, [Jev](https://developers.cloudflare.com/ai/models/typesafe/jev/), can give a second opinion when you click for it.

## Results

Measured on labelled text from real websites that the rules weren't tuned on (31 Dec 2026):

| | First rules | Current rules | Current rules + Jev |
|---|---|---|---|
| Shop texts: dark patterns found | 31% | 84% | **94%** |
| Shop texts: flags that were right | 99% | 99.7% | 99.4% |
| Web pages: urgency or scarcity caught | 27% | 63% | **83%** |
| Web pages: flags matching the labels | 90% | **86%** | 71% |

- **Data:** 1,023 [shop](https://huggingface.co/datasets/SAN45/dark_patterns.csv) [texts](https://huggingface.co/datasets/RachitD15673/dark_patterns) and 787 [hand-labelled web pages](https://huggingface.co/datasets/WIPI/deceptive_patterns_manual_annotations) from Hugging Face.
- **Trade-off:** Jev finds more, but raises more false alarms on whole pages. So it only runs on a click, and its flags are always "Likely".
- **Limits:** the numbers cover urgency, scarcity and confirmshaming in English. Some results from the pages were seen before Jev was adjusted, and Jev may know these public datasets from training.
- **Test shop:** 100% precision and recall in English and German. That's a regression check, not accuracy, because the shop and the detector have the same author.
- **Real German shops:** on 10 homepages, nothing reached "confirmed". See the [field check](fieldcheck/FINDINGS.md).

Methods, results per pattern and commands: [eval/README.md](eval/README.md).

## Install

Open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and choose the `extension/` folder. The popup turns warnings on and off and lists what was found. Click a tag on the page to see the bias and the evidence.

## What it detects

| Pattern | Flagged when it sees | "Confirmed" when |
|---|---|---|
| Fake urgency | A timer that counts down; "Limited time only", "Nur bis 30.11." | The timer restarts after a reload |
| Scarcity / popularity | "Only 3 left", "20 people are viewing", "Someone in Dublin just bought …" | The stock number changes between visits |
| Pre-ticked add-on | Insurance, express or newsletter boxes that are ticked from the start | Always |
| Drip pricing | A fee that the previous step's total didn't have | Always |
| Confirmshaming | "No thanks, I prefer paying full price" | Never, it's a wording judgement |
| Unverified "was" price | Struck-through prices, "statt", "UVP" | Three or more products share the same unexplained discount |

Everything else is marked "Likely". The rules cover English and German.

## Second check with Jev

**Check this page with Jev** in the popup sends up to 150 short texts that the rules didn't flag to TypeSafe. It needs your own API key, which is stored unencrypted on your computer.

Nothing leaves the browser without that click, and text fields are never read. Other page text is sent as it appears, so don't use it on private pages such as your mail.

## What's in this repo

| Folder | |
|---|---|
| `extension/` | The extension |
| [`eval/`](eval/README.md) | Accuracy measurements |
| [`test-shop/`](test-shop/README.md) | A shop with dark patterns you can switch on and off, for tests and the study |
| [`fieldcheck/`](fieldcheck/FINDINGS.md) | A run on real German shops |
| `study/` | Drafts for a user study: [protocol](study/PROTOCOL.md), [consent](study/CONSENT.md), [debrief](study/DEBRIEF.md) |
