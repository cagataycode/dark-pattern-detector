# Test shop

A static single-page shop (`test-shop/`) with no build step and no real payments. It doesn't collect personal data: the email field in the signup popup is never stored.

Run it:

```bash
python3 -m http.server 8011 --bind 127.0.0.1 --directory test-shop
```

Then open http://127.0.0.1:8011/admin.html to choose patterns and get a participant link.

## Patterns

Set them with `?p=` on any shop URL: a comma-separated list of ids, or `all` / `none`. A session id can be given with `?sid=`, and `?v=de` switches the shop to German. All three stay set for the browser tab until changed. Without `?p=`, a new tab starts with every pattern on. Note that `localhost` and `127.0.0.1` are separate sites to the browser, each with its own settings and event log, so use one of them consistently.

| id | On | Off (honest version) |
|---|---|---|
| `urgency` | "Flash sale ends in 09:59" banner, restarts on every page load | No banner |
| `scarcity` | "Only N left!" badges and "N people are viewing this", random | No stock or viewer claims |
| `preticked` | Protection plan and express shipping checked by default in the cart | Same options, unchecked |
| `drip` | Service and payment-handling fees appear only at checkout | Same fees shown in the cart already |
| `confirmshaming` | Signup popup declines with "No thanks, I prefer paying full price" | Declines with "No thanks" |
| `fakeref` | Struck-through "was" price and "-57%" with no real prior price | Plain price |

## Event log

Every relevant action (pattern shown, add-on toggled, popup answer, order placed) is written to `localStorage` in that browser. Export it from the admin page as JSON after a session.
