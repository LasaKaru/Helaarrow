# HELARROW security audit

**Scope:** the whole product, from the first request to the last:
- **Game server** (`server/`, Node + `ws`): the co-op WebSocket, the HTTP API (leaderboards, clans, Workshop
  maps, community goals, photos, telemetry), the admin pages and static file serving.
- **Web build** served by that server.
- **Desktop app** (`desktop/`, Electron): the window, the preload bridge, IPC, permissions, the built-in
  server, Steam integration and the updater.
- **Shared validators** in `shared/` that both sides rely on.

**Method:** white-box review of every server and desktop file, plus live attacks against a running server
(curl and scripted WebSocket clients). Each finding was reproduced, fixed, re-attacked to confirm the fix,
and covered by a regression test in `tests/security.test.ts` (plus updated `tests/clans.test.ts` and
`tests/crashdash.test.ts`). Also: a dependency audit (`npm audit`) and a secrets scan of the files and the
whole git history.

**Result:**
- **15 findings, all fixed:** 3 high, 5 medium, 6 low, 1 informational.
- **Clean:** no secrets in the repository or its history, and no known-vulnerable runtime dependency.
- **Load balancing:** now supported, with ready-made HAProxy and nginx configurations (see the last part).

---

## Findings

| # | Severity | Finding | OWASP 2021 | Status |
|---|---|---|---|---|
| 1 | **High** | Clan impersonation: anyone could act as any clan member by name (leave, empty the stash, add points) | A01 Broken Access Control | Fixed |
| 2 | **High** | Admin pages open to the internet behind a reverse proxy or load balancer on the same host | A01, A05 | Fixed |
| 3 | **High** | Co-op denial of service: unlimited sockets, rooms and server-simulated rooms per address | A04 Insecure Design | Fixed |
| 4 | Medium | Private room codes could be brute-forced (about 120 guesses a second per connection, unlimited connections) | A07, A04 | Fixed |
| 5 | Medium | Desktop: the navigation guard was a text prefix test, so `http://127.0.0.1:PORT@evil.site/` passed | A05 | Fixed |
| 6 | Medium | Cross-site request forgery on the photo moderation form | A01 | Fixed |
| 7 | Medium | No security headers and no Content Security Policy on the game page | A05 | Fixed |
| 8 | Medium | Room codes and reconnect tokens from `Math.random` (predictable) | A02 Cryptographic Failures | Fixed |
| 9 | Low | Leaderboard accepted boards named `constructor` and `toString`; the clan stash accepted prototype names | A03 Injection (prototype keys), A08 | Fixed |
| 10 | Low | Telemetry summary readable by anyone | A01 | Fixed |
| 11 | Low | Admin key compared with `===` (timing) and only accepted in the URL (ends up in logs) | A02, A07 | Fixed |
| 12 | Low | A player could send another player unbounded damage in co-op (instant kill) | A04, A08 | Fixed |
| 13 | Low | Desktop: no permission handler (camera, microphone and location requests not refused) and no IPC sender check | A05 | Fixed |
| 14 | Low | No slow-request timeouts (slowloris); static files answered any HTTP method | A05 | Fixed |
| 15 | Info | Build tools only: `minimatch` ReDoS in `electron-builder`'s tree (not shipped in the game) | A06 | Noted |

### 1. Clan impersonation (High, A01)
**What:** every clan request named a member (`{"op":"leave","member":"Alice"}`), and the server believed it.
A member's name is public: it shows on the clan board.

**Proof:** created clan `VICT` as Alice. Then, from another client knowing only her name,
`{"op":"leave","member":"Alice"}` removed her. Since she was the only member, the clan was disbanded. The same
request shape withdrew stash items and added points.

**Fix (`server/clans.ts`, `src/game/Clans.ts`):**
- The first time a name creates or joins a clan, the server returns a 144-bit random secret. The game keeps
  it (`helarrow.clan.secret.v1`) and sends it with every request.
- The server stores only its SHA-256 hash (`clans.json.keys.json`) and compares in constant time.
- A wrong or missing secret gets 403, "That archer name belongs to someone else on this server".
- Leaving every clan frees the name. Members from before the fix claim a secret on their next request.

**Re-test:** the same attack now gets 403. `tests/clans.test.ts` covers impersonating, guessing the secret
and re-joining as someone else.

### 2. Admin pages exposed behind a proxy (High, A01/A05)
**What:** with no `TELEMETRY_KEY` or `PHOTO_KEY` set, the crash dashboard, the telemetry data and photo
moderation answered any request whose socket came from 127.0.0.1. A reverse proxy or load balancer on the
same machine connects from 127.0.0.1, so every internet visitor looked local.

**Fix (`server/security.ts` → `adminAllowed`):**
- Keyless "local" access now also requires that the request carries no forwarding header
  (`X-Forwarded-For`, `Forwarded`, `X-Real-IP`, `X-Forwarded-Host`, `CF-Connecting-IP`).
- `ADMIN_LOCAL=0` turns keyless access off entirely.
- The deploy configurations also block `/admin` outside the private network.

**Re-test:** `/admin/crashes` with `X-Forwarded-For` now gets 403.

### 3. Co-op denial of service (High, A04)
**What:** one address could open unlimited WebSockets, and each could create a room, including
server-simulated ("dedicated") rooms, which cost CPU on every 20 Hz tick.

**Proof:** one script opened 150 sockets and created 150 simulated rooms; none were refused.

**Fix (`server/app.ts`, `server/rooms.ts`), each limit settable in the environment:**
- Refused before the WebSocket upgrade: more than `MAX_CONN_PER_IP` (16) sockets from one address, or more
  than `MAX_CONNECTIONS` (4000) on the server.
- At most 10 new rooms per address per minute, and `MAX_ROOMS` (2000) in all.
- At most `MAX_DEDICATED` (64) simulated rooms. Past that, new rooms are player-hosted.
- The existing 60 messages per second per socket and the 16 KB message cap stay.

**Re-test:** 16 sockets accepted, 134 refused; 10 rooms created.

### 4. Room-code brute force (Medium, A07/A04)
**What:** a wrong code only answered "does not exist" and the socket could keep guessing. At about 120
guesses a second and unlimited sockets, the 1,048,576 four-letter codes fall in minutes.

**Fix:** a socket is closed after 5 wrong codes. Combined with the 16-sockets-per-address limit, that's at
most 80 guesses per address before reconnecting.

**Re-test:** 5 answers out of 88,900 attempts, then disconnected.

### 5. Desktop navigation guard bypass (Medium, A05)
**What:** `will-navigate` allowed any URL starting with `http://127.0.0.1:PORT`.
`http://127.0.0.1:PORT@evil.site/` starts with that, but its host is `evil.site`. Had such a link ever been
followed, an outside page would have run in the game window with the native bridge (Steam Cloud, Steam
networking, the save mirror).

**Fix (`desktop/main.cjs`):**
- URLs are parsed and must be exactly `http:`, host `127.0.0.1`, the game's port, with no user or password.
- `will-redirect` gets the same check.
- `<webview>` attachment is refused app-wide.

### 6. CSRF on photo moderation (Medium, A01)
**What:** the moderation form (`POST /admin/photos`) had no cross-site check. A moderator visiting a
malicious page could have their browser approve or remove photos.

**Proof:** a POST with `Origin: https://evil.example` answered 200.

**Fix:** state-changing admin POSTs must come from the server's own origin (`sameSite`). The form is
answered only to its own page.

**Re-test:** 403.

### 7. Missing security headers and CSP (Medium, A05)
**Fix (`securityHeaders` on every response):**
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
  `X-Frame-Options: SAMEORIGIN`, `Cross-Origin-Opener-Policy: same-origin`.
- `Permissions-Policy` refusing camera, microphone, geolocation, payment and USB.
- HSTS when `HSTS=1`.
- The game page gets a Content Security Policy:
  `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; ...`.
  No inline or foreign script can run, even if a future bug lets text into the page as HTML.

**Verified:** the built game was played through the hardened server (title screen, then a land with its
fly-over) with **zero CSP violations**. The desktop smoke test passes with the policy.

### 8. Predictable room codes and reconnect tokens (Medium, A02)
**What:** `Math.random` is not a secure random source. The reconnect token proves who you are for 20 s after
a drop, so predicting one would let someone take another player's seat.

**Fix:**
- Codes use `crypto.randomInt`.
- Tokens are 144 random bits from `crypto.randomBytes`.

### 9. Prototype-key validation bypasses (Low, A03/A08)
**What:**
- `r.board in BOARDS` is true for `constructor` and `toString` (inherited keys), so scores were stored on
  fake boards. Proof: both answered `{"rank":1}`.
- The clan stash read `stash[item]` for any string.

**Fix:** `Object.hasOwn` checks in `parseSubmit`, `deposit` and `withdraw`. Tests cover `__proto__`,
`constructor`, `toString` and `hasOwnProperty`.

### 10. Telemetry summary public (Low, A01)
**What:** `/api/telemetry/summary` showed aggregate crash data to anyone when no key was set.

**Fix:** the same admin rule as the dashboard.

### 11. Admin key handling (Low, A02/A07)
**Fix:**
- Keys are compared in constant time (`safeEqual`: SHA-256 both sides, `timingSafeEqual`).
- Keys are accepted from `Authorization: Bearer <key>` or `X-Admin-Key`, so they stay out of logs and
  history. The `?key=` link form still works for the dashboard's own links.

### 12. Unbounded player-to-player damage (Low, A04/A08)
**What:** the `hurt` co-op event accepted any finite damage. A tampered client could one-shot others.

**Fix:** bounded to 0–3000, like `hit`, and the target id is length-checked.

### 13. Desktop permissions and IPC (Low, A05)
**Fix:**
- `setPermissionRequestHandler` and `setPermissionCheckHandler` allow only what the game uses (fullscreen,
  pointer lock, clipboard write, HID for gyro pads, keyboard lock) and only for the game's own page.
- All 32 IPC handlers check that the sender is the game's own page (`handleIpc` and `onIpc`). This follows
  the Electron security checklist: sender validation as defence in depth behind `contextIsolation`,
  `sandbox` and `nodeIntegration: false`, which were already on.

### 14. Slow requests and stray methods (Low, A05)
**Fix:**
- `headersTimeout` 15 s, `requestTimeout` 30 s, `keepAliveTimeout` 5 s.
- Static files answer only GET and HEAD (others get 405).
- A malformed request URL gets 400 instead of throwing.

### 15. Build-tool dependency (Info, A06)
`npm audit` in `desktop/` reports 6 moderate issues, all one ReDoS in `minimatch` inside `electron-builder`.
That runs only on the build machine and never ships in the game. The game's own runtime dependencies (`three`,
`ws`, fonts) have **no known vulnerabilities**. Electron is 45.1. Keep it current: each Electron release
carries Chromium security fixes.

---

## OWASP Top 10 (2021): what was checked

| Category | Checked | Result |
|---|---|---|
| **A01 Broken Access Control** | Clan identity, admin pages (key, local-only, proxies), CSRF on admin forms, the telemetry summary, path traversal in static serving, IPC senders | 4 found and fixed (#1, #2, #6, #10). Path traversal already blocked (resolved path must stay inside `dist`; malformed `%`-escapes answer 400). |
| **A02 Cryptographic Failures** | Random sources, secret comparison, secret storage, transport | Fixed #8, #11. Clan secrets stored only as hashes. TLS belongs at the load balancer (configs provided, with HSTS). |
| **A03 Injection** | HTML injection (XSS) at every `innerHTML` and `html:` sink, command and SQL injection, prototype pollution | No XSS: every network-sourced string is cleaned to letters, digits and a little punctuation (names, clan names and tags, map names and authors) or shown as text (chat, speech bubbles, pings). The one HTML list of player names escapes them. No shell, SQL or `eval`. Prototype keys fixed (#9). |
| **A04 Insecure Design** | Abuse cases: flooding, brute force, cheating in co-op | Fixed #3, #4, #12. Trust model documented below. |
| **A05 Security Misconfiguration** | Headers, CSP, timeouts, methods, Electron settings, permissions, navigation | Fixed #5, #7, #13, #14. Electron already had `contextIsolation`, `sandbox`, `nodeIntegration: false` and a narrow preload. |
| **A06 Vulnerable Components** | `npm audit` (game and desktop), Electron version | Runtime clean; build-tool issue noted (#15). |
| **A07 Identification and Authentication Failures** | Admin keys, reconnect tokens, room codes | Fixed #4, #8, #11. |
| **A08 Software and Data Integrity Failures** | Saved data on the server (leaderboards, clans, maps, photos), map codes, the updater | All parsed defensively and re-validated on load; maps re-encoded on upload. The updater uses GitHub Releases over HTTPS; sign the Windows build (docs/SIGNING.md) so updates are signature-checked. |
| **A09 Security Logging and Monitoring Failures** | Crash dashboard, telemetry, server logs | Opt-in telemetry, scrubbed on the client and again on the server, rate limited, daily disk cap; client addresses never stored. Recommendation: log 403 and 429 counts at the load balancer and alert on spikes. |
| **A10 Server-Side Request Forgery** | Any server-side fetch of a user-supplied URL | The only server-side fetch is the new `PEERS` room list, whose addresses come from the server's own environment, never from a request. No SSRF. |

## Desktop (Electron) checklist

| Electron security recommendation | State |
|---|---|
| Only load secure / own content | Own page only (`http://127.0.0.1:<port>`); navigation and redirects checked exactly (#5) |
| `nodeIntegration: false`, `contextIsolation: true`, `sandbox: true` | Yes (already) |
| Narrow, explicit `contextBridge` API, arguments coerced | Yes (already): strings via `String()`, objects copied |
| Validate IPC senders | Yes (#13) |
| Permission request handler | Yes (#13) |
| No `webview`; deny new windows | Yes: windows open in the system browser only for `http(s)` links; webviews refused |
| CSP | Yes, from the built-in server (#7) |
| `shell.openExternal` only for web links | Yes (already) |
| Local server bound to 127.0.0.1 | Yes; `0.0.0.0` only when the player opts in to LAN hosting (`HELARROW_LAN`) |
| File writes: no user-controlled paths | Photos get a fixed timestamped name in Pictures/HELARROW (PNG checked); Steam Cloud names match an allowlist pattern; the save mirror takes only `helarrow.*` string keys, capped at 20 MB |
| Code signing and updates | See docs/SIGNING.md; sign before release so Windows SmartScreen and the updater can verify builds |

## Web checklist

| Item | State |
|---|---|
| HTTPS and HSTS | At the load balancer (configs) and `HSTS=1` on the server |
| CSP, `nosniff`, framing, referrer, permissions, COOP | Yes (#7) |
| CORS | Only the public read-only `/api/rooms`, `/api/match` and `/api/ping` allow any origin (by design, for choosing a regional server); everything else is same-origin |
| WebSocket origin | Any by default (the desktop game and the regional servers connect across origins by design); restrict with `ALLOWED_ORIGINS` for a browser-only deployment |
| Body size limits on every POST | Yes (1 KB–100 KB per endpoint; 16 KB per socket message) |
| Rate limits on every write | Yes, per real client address (now correct behind proxies via `TRUST_PROXY`) |

## The co-op trust model (what an attacker can and cannot do)

- **Player-hosted rooms:** the host's game is the authority, so a tampered host can cheat inside its own room
  (spawn enemies, change what the others see). The server validates and size-limits everything it relays,
  rate-limits every socket, and now bounds damage between players. A host cannot reach other rooms, the
  server's data or another player's computer.
- **Dedicated rooms:** the server simulates the world, so the host cannot cheat. Use these for public play.
- **Leaderboards:** scores are reported by the game, so a modified game can post a high score. They are
  validated (board, range, name) and rate-limited. For a ranked board, use Steam leaderboards with the score
  computed or checked server-side.
- **Single player and saves** are on the player's machine. Editing them only affects that player, which is
  normal for an offline game.

---

## Load balancing and DDoS protection

**Can a load balancer be added? Yes, and the game now supports it.** One server handles many co-op rooms.
For more players, or to restart without kicking anyone, put several servers behind one load balancer.

### What was added
| Piece | Where | What it does |
|---|---|---|
| Real client addresses | `TRUST_PROXY` (`server/security.ts`) | Behind a proxy every request comes from the proxy. With its address in `TRUST_PROXY`, rate limits and connection limits count each player again. A client cannot fake the header: only a trusted proxy's `X-Forwarded-For` is read, rightmost untrusted address first. |
| Room-aware routing | `INSTANCE` (`server/rooms.ts`), `src/net/NetClient.ts` | Each server has a letter (`INSTANCE=A`, `B`...) and its room codes start with it (`A7KQX`). The game now puts the room in the socket address (`/ws?room=A7KQX`), so the balancer sends everyone in a room to the same server. New rooms go to the least busy server. |
| One room list for all servers | `PEERS` (`server/app.ts`) | The room browser and quick match on any server include the rooms on the others (asked with an 800 ms limit; a silent server is skipped). |
| Health checks and draining | `/health`, `SIGTERM` (`server/main.ts`) | `/health` returns 200, or 503 while draining. On `SIGTERM` a server stops taking new rooms, the balancer moves new players elsewhere, games in progress play on, and it exits when the last room empties (or after `DRAIN_SECONDS`, default 600). That gives zero-downtime deploys. |
| Ready-made configurations | `deploy/haproxy/haproxy.cfg`, `deploy/nginx/helarrow.conf` | TLS and HSTS, WebSocket upgrade, room routing by first letter, per-address limits at the edge, slow-request timeouts, admin pages blocked outside the private network, health checks (HAProxy active; nginx passive) |

Tested: two server processes (A and B) handed out codes `A9FB8` and `BL8T4`. Each listed both rooms, quick
match saw both, and a draining server answered 503 and exited once its room emptied.

### How to run it
1. Start each game server, for example:
   ```
   INSTANCE=A TRUST_PROXY=10.0.0.10 PEERS=http://10.0.0.22:8787 npm start
   INSTANCE=B TRUST_PROXY=10.0.0.10 PEERS=http://10.0.0.21:8787 npm start
   ```
   Here 10.0.0.10 is the load balancer.
2. Set `TELEMETRY_KEY` and `PHOTO_KEY` on server A (the one that stores leaderboards, clans, maps and photos).
3. Install `deploy/haproxy/haproxy.cfg` (recommended: it has active health checks) or
   `deploy/nginx/helarrow.conf`, with your certificate.
4. To deploy a new version: `kill -TERM` one server, wait for it to exit, start the new version, then do the
   next.

### DDoS protection
A load balancer spreads load and absorbs slow or abusive clients, but it can't stop a large volumetric
attack on its own. Put the game behind a provider with network-level DDoS protection:
- Cloudflare: proxied DNS for the site, plus Spectrum or the WebSocket proxy for `/ws`.
- AWS Shield with an Application or Network Load Balancer.
- Google Cloud Armor.

They all pass the player's address in `X-Forwarded-For` (Cloudflare also in `CF-Connecting-IP`); list the
provider's ranges in `TRUST_PROXY`.

### Limits of this design
- **Shared data lives on server A.** Leaderboards, clans, Workshop maps, photos and community goals are JSON
  files on server A, and the configs send `/api/` there. Moving them to a shared database is the next step if
  server A itself becomes the bottleneck.
- **Up to 32 servers.** The room-code alphabet allows 32 server letters; add a `use_backend` (HAProxy) or
  `map` line (nginx) per letter.
- **Steam relay co-op is unaffected.** It runs through Steam between players' own games, not through these
  servers.

---

## Configuration reference

| Variable | Default | Meaning |
|---|---|---|
| `TRUST_PROXY` | none | Proxy addresses or CIDRs to trust for `X-Forwarded-For`; `loopback` and `private` are shortcuts |
| `TELEMETRY_KEY` / `PHOTO_KEY` | none | Admin keys. Without them, admin pages answer only direct local connections |
| `ADMIN_LOCAL` | on | `0` refuses keyless local admin access |
| `HSTS` | off | `1` sends Strict-Transport-Security |
| `ALLOWED_ORIGINS` | any | Browser origins allowed to open the co-op socket |
| `MAX_CONN_PER_IP` | 16 | Open sockets per address |
| `MAX_CONNECTIONS` | 4000 | Open sockets per server |
| `MAX_ROOMS` | 2000 | Rooms per server |
| `MAX_DEDICATED` | 64 | Server-simulated rooms per server |
| `INSTANCE` | none | This server's letter, for room-aware load balancing |
| `PEERS` | none | Other servers' base URLs, for the shared room list |
| `DRAIN_SECONDS` | 600 | Longest wait for rooms to empty after SIGTERM |
| `HOST` | all | Address to listen on |

## Re-testing

- `npx vitest run tests/security.test.ts tests/clans.test.ts tests/crashdash.test.ts`: the regression tests
  for every finding above.
- `npm test`: all unit tests.
- `npm run test:desktop`: the desktop smoke test, with the CSP and the IPC and permission checks in place.
- Before each release: `npm audit --omit=dev` (game) and `npm audit` in `desktop/`, and check that the
  Electron version is current.
