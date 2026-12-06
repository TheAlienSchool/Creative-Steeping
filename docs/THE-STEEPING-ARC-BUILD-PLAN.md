# THE STEEPING ARC :: Build Plan

*Creative Steeping as a story that continues after the tab closes.*
Drafted 2026-12-04. Internal document: architecture is named plainly here so that it never has to be named on the surface.

**Language.** Every visitor-facing line, every email, every Note and every name in the code follows [`WAYFINDING-LANGUAGE.md`](WAYFINDING-LANGUAGE.md): interpretable, traceable, teachable. Plain words first, then the practice name. The poetry lives in the coursework; the wayfinding around it is clear enough to teach.

---

## 1. The premise

Today, creativesteeping.com is a beautiful room that forgets its guest. Everything a visitor makes lives in one browser, and nothing reaches them once they leave. The portal is already a world; it is not yet a **story**, because a story needs time to pass and something to return.

The Steeping Arc makes time the material. The visitor is the leaf. Every system below answers one question: *what happens to the leaf while it steeps?*

```
 THRESHOLD ──► STEEP ──► AFTERLIGHT ──► THE CHEST ──► THE LETTER ──► RETURN
 "Who do I      Sage,      a session       thoughts set     what ripened    the room
  think I am?"  vessels,   that dissolves  aside to ripen   comes back      remembers,
                the room   unless kept                      by mail         the cup deepens
```

**Patience × Procrastination = Steeping** stops being a tagline and becomes the core mechanic: the right amount of waiting is a verb.

---

## 2. What we already learned (and keep)

| Source | What it proved | Carried into the Arc as |
|---|---|---|
| **/afterlight** | Typing as an instrument. `alt+↵` *captures* a line as an authored insight. Sessions are held 24 hours, then disintegrate melodically. The Afterthought drawer hands back plain text. | **Impermanence by default, keeping by gesture.** The capture gesture becomes the doorway into the Tea Chest (§5.2). |
| **/steep** (the Steeping Room) | A day-by-day journey through the steeps (D01 to D08). A presenter console over `BroadcastChannel`. A ritual protocol: *Raise :: Speak :: Lower*. The cup darkens with minutes in the room. "You were there, and you are also here." | **Shared time is a ritual, not a feed.** The room learns to receive offerings from participants (§5.5) and to remember the previous day. |
| **/opensteeps** | Registration through Apps Script inside an iframe: seamless, free, owned. | **Apps Script is the post office.** One dedicated account, Steeping Post. |
| **Incubator Camp** (`MARS INCUBATOR/apps-script/Code.gs`) | Sealed versus panel *files* (a real privacy boundary), double opt-in, one mail per address per day, honeypot, quota floor. | Copied as the house pattern for every list and every letter. |
| **The portal** | Wayfinding (seven steeps), five Sage modes, the codex, `computeVesselResonance()`, the Yixing patina counter, the vapor field, the shared Sonnet instrument. | Every new system *speaks through* these. No parallel engines. |

### From immersive journaling
- **Morning Pages / 750 Words:** the blank page with a gentle quota. *Keep:* a soft daily threshold ("three lines is a steep"). *Drop:* word-count pressure.
- **Day One's "On This Day":** the past returning on its anniversary. *Keep:* resurfacing; it becomes the Letter.
- **Bullet-journal migration:** reviewing what you carried forward. *Keep:* the weekly pour (§5.7).

### From games (as principles, never as borrowed worlds)
- **Ideas that need time before they change you.** Some narrative games hold a thought in a cabinet for in-game hours before it is internalized. *Keep:* the Tea Chest. A thought set to steep cannot be opened until it ripens.
- **Anonymous companionship.** Games where you never learn the other traveler's name, only see their traces: a sign left, a path worn. *Keep:* Across Oceans (§5.6). Traces of other steepers, never identities.
- **The real-time clock.** Worlds that run on the player's actual calendar, so returning on a different day finds a different world. *Keep:* time-of-day attunement already exists in the Sage; extend it to seasons and the Open Steeps calendar.
- **The daily shared ritual with a spoiler-free keepsake.** One puzzle a day for everyone, and a shareable artifact that reveals nothing private. *Keep:* the daily invocation and a "steep card" image that carries the shape of a session, never its words.

### From life optimization (inverted)
- **Habit stacking and implementation intentions:** "after my first cup, I steep." *Keep:* let visitors name *when* they steep, and send the invitation at that moment.
- **Spaced repetition:** resurfacing at widening intervals. *Keep:* ripening times of 5, 15, 22 and 90 days (the existing timers, extended).
- **The weekly review.** *Keep:* the Sunday Pour.
- **What we refuse:** streaks that break, points, leaderboards, loss aversion. **Returns, not streaks.** The Yixing pot never cracks for being left on the shelf.

---

## 3. Rules of play

These are design laws. Every feature is checked against them before it ships.

1. **Returns, not streaks.** Nothing is lost by being away. Absence is part of steeping.
2. **Impermanent by default, kept by gesture.** Words dissolve unless the visitor chooses to keep them.
3. **Nothing leaves the device without a gesture.** Local first. Syncing, mailing and offering are each an explicit act, named in plain words at the moment of acting.
4. **Traces, never identities.** Other steepers appear as light, sound and single anonymous words.
5. **Time is the material.** Things ripen. Ripening cannot be rushed.
6. **One grammar.** `[ BRACKETS ]` always mean *you can act*. Labels never wear brackets.
7. **Body first.** Every new surface opens in the somatic register (VesselVerse Session Primer).
8. **One instrument.** All sound goes through `useSonnetEngine` and its mastering chain. Never connect to `ctx.destination`.

---

## 4. Architecture

```
                         ┌──────────────────────── VISITOR'S DEVICE ─────────────────────────┐
                         │  localStorage (default home of everything)                         │
                         │  steeping_historical_score · steeping_chest · yixing_sessions ...  │
                         └──────┬──────────────────────────────┬──────────────────────────────┘
                                │ gesture: sync (signed in)     │ gesture: send / offer / subscribe
                                ▼                               ▼
              ┌──────────────────────────────┐    ┌───────────────────────────────────┐
              │ SUPABASE  (identity, practice)│    │ EDGE FUNCTION  `post`  (the guard) │
              │ auth · steeper_profiles ·     │◄───┤ verifies JWT or Standard-Webhooks  │
              │ steeping_ledgers · chest      │    │ signs body with HMAC, rate limits  │
              │ Send Email Hook ─────────────────►│ falls back to Resend               │
              └──────────────────────────────┘    └──────────────┬────────────────────┘
                                                                  │ signed POST
                                                                  ▼
                                    ┌──────────────────────────────────────────────────────┐
                                    │ APPS SCRIPT :: STEEPING POST (dedicated Google acct) │
                                    │ letters · notes · offerings · open steeps rhythm      │
                                    │ SEALED file (addresses, letters)  PUBLIC file (feeds) │
                                    │ doGet feeds → notes.json, oceans.json, calendar.json  │
                                    └──────────────────────────────────────────────────────┘
```

**The boundary:** Supabase holds *who someone is and their practice*. Apps Script holds *letters, rhythm, editorial and the collective layer*. The guard holds the secrets.

### 4.1 Why the guard exists
- An Apps Script web app cannot read request headers, so it cannot verify Supabase's webhook signature, and a browser cannot hold a secret.
- So: browser → guard (verifies who is asking) → Apps Script (verifies the guard). Anonymous visitors use double opt-in instead (Incubator Camp pattern).

### 4.2 Mail budget (free Gmail: about 100 recipients a day)

| Stream | Daily ceiling | Notes |
|---|---|---|
| Sign-in links and codes | reserve **30** | Fallback to Resend (100/day free) when below reserve |
| Letters (home, later self) | 30 | Queue overflow to the next morning |
| Open Steeps rhythm | 25 | Only registered participants |
| Notes release, confirmations | 10 | Above ~40 subscribers, Notes move to Resend Broadcasts or Substack |
| Invitations from the Line | 5 | Opens new seats each morning (§4.3) |

Implemented as one function, `budget_(stream)`, reading `MailApp.getRemainingDailyQuota()` and a per-stream counter in `PropertiesService`.

### 4.3 The Velvet Rope :: a post office that knows its limits

**The idea.** Steeping Post can carry about 100 letters a day. Rather than hide that limit, the post office holds it openly and graciously, the way a beloved small restaurant holds its door: a real number of seats, a warm line, an honest wait, and a welcome worth waiting for. Over time, the Line can become part of the lore.

**Four promises the rope keeps.**
1. **The practice is always open.** The portal, the Sage, the vessels, the Chest and Notes on the site are available to every visitor, signed in or signed out, with or without a seat. The rope holds only the mail-based features: letters to your later self, Take your steep home, and the Sunday Pour.
2. **Signing in always works.** Sign-in codes have their own reserve and their own fallback (Resend). A visitor at the door is never asked to wait for the key.
3. **Every number is true.** Seats, place in line and waiting days come from the real ledger. The rope reflects actual capacity, so the scarcity is real and the wait is honest. (Dr. Sarah Goldstein holds the veto here: no invented urgency, countdowns or fear of missing out.)
4. **Waiting is a gift, never a rejection.** A visitor in the Line receives a place number, the date they joined, an honest estimate, and something to do while they wait.

**How it lives for the visitor.**

> *"Steeping Post sends a limited number of letters each day, so every letter arrives with care. All seats are taken for now. You are number 12 in the Line. Based on the last two weeks, a seat usually opens within 6 days. While you wait, everything on the site is yours to use, and the Chest keeps your thoughts right here on this device. We will write to you once, when your seat is ready."*

When a seat opens:

> *"Your seat at Steeping Post is ready. You joined the Line on December 4 as number 12. Your seat is held for 3 days. [ TAKE MY SEAT ]"*

And a keepsake, once seated: *"Seat 143 · waited 6 days."* shown quietly in the visitor's Chest.

**When a day's letters run out** (for seated visitors): the letter waits for tomorrow's post and the visitor sees it plainly: *"Today's post is full. Your letter goes out tomorrow morning, first in line."*

**How it maintains itself** (one morning trigger, after letters are delivered):

```js
// Morning, after deliverReadyLetters(): measure real capacity, then open that many seats.
// Seats open only from headroom the post office has actually had over the last 14 days.
function openSeats() {
  const P = PropertiesService.getScriptProperties();
  const line  = tab_(SEALED_ID, 'Line',  ['Id', 'Email', 'Joined', 'Invited', 'Expires', 'Status']);
  const seats = tab_(SEALED_ID, 'Seats', ['Id', 'Email', 'Seat', 'Seated', 'Waited days']);

  // Headroom: the average number of letter slots left unused per day, over the last 14 days.
  const unused  = JSON.parse(P.getProperty('UNUSED_LETTER_SLOTS_14D') || '[]');
  const average = unused.length ? unused.reduce((a, b) => a + b, 0) / unused.length : 0;
  const LETTERS_PER_SEAT_PER_DAY = 0.25;                       // one letter every ~4 days per seated visitor
  // Seats the headroom could carry, opened a seventh at a time so growth stays gentle; at most 5 invitations a day.
  const toOpen = Math.min(Math.floor(average / LETTERS_PER_SEAT_PER_DAY / 7), 5);

  const rows = line.getDataRange().getValues();
  expireUnclaimed_(line, rows);                                // an unclaimed invitation passes to the next person after 3 days
  let opened = 0;
  for (let r = 1; r < rows.length && opened < toOpen; r++) {
    if (rows[r][5] !== 'waiting' || !budget_('invite')) continue;
    sendInvitation_(rows[r]);                                  // one email, plain subject: 'Your seat at Steeping Post is ready'
    line.getRange(r + 1, 4, 1, 3).setValues([[new Date(), new Date(Date.now() + 3 * 864e5), 'invited']]);
    opened++;
  }
  writeHealth_({ lineLength: countWaiting_(rows), averageWaitDays: averageWait_(seats), opened });
}
```

`doGet?view=line&id=…` answers the visitor's place and estimate from the same ledger, so the site and the email always agree.

**The rope tells us when to widen the door.** The `Health` tab tracks line length and average wait. When the average wait passes **14 days** for a week, Steeping Post emails the steward (you): it is time to add capacity (a paid Resend tier or a Google Workspace sender) and let the Line move faster. The rope stays a choice of hospitality, never a bottleneck by neglect.

**Data stance.** The Line and Seats tabs live in the **Sealed** file. A Line row holds only the address, dates and status. A visitor can leave the Line at any time, and their row is deleted.

---

## 5. Systems

Each system: **the story** (what the visitor lives), **the build** (code), **done when** (acceptance).

### 5.1 The Steep Clock :: one primitive for ripening

**Story.** A visitor can set something aside for a number of days they choose: a thought, a letter, a vessel. While it waits, they can see it, see the date it will be ready, and watch that date come closer. On that date it becomes available to them again. The visitor meets this in plain words first, then learns its name: *we call this steeping, and the day it is ready, the day it is ripe.*

> On screen: *"Set this aside for 15 days. On December 19 it comes back to you here. We call this steeping."*

**Build.** A pure module (`src/steepClock.js`) used everywhere, so ripening behaves identically in the Chest, Letters and vessels.

```js
// src/steepClock.js :: time is the material
export const STEEP_TIMES = { short: 5, medium: 15, long: 22, season: 90 }; // days (echoes the 5M/15M/22M timers)
const DAY = 864e5;

export function setToSteep(item, days, now = Date.now()) {
  return { ...item, steepedAt: now, readyAt: now + days * DAY, state: 'steeping' };
}

// How close an item is to its ready date: 0 on the day it was set aside, 1 on the ready date.
// Eased, so the colour changes slowly at first and faster near the end.
export function readiness(item, now = Date.now()) {
  if (!item?.readyAt) return 1;
  const t = Math.min(1, Math.max(0, (now - item.steepedAt) / (item.readyAt - item.steepedAt)));
  return t * t * (3 - 2 * t); // smoothstep
}

export const isReady = (item, now = Date.now()) => now >= item.readyAt;

// Liquor colour for any steeping surface: pale leaf → deep amber, taken from the mode's accent.
export function liquor(accentHex, r) {
  const n = parseInt(accentHex.slice(1), 16);
  const mix = (c) => Math.round(c * (0.25 + 0.75 * r));
  return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}
```

**Done when:** unit tests cover set, readiness at 0, 50 and 100 percent, and the liquor colour at both ends.

### 5.2 The Tea Chest :: captured thoughts that ripen

**Story, step by step, as the visitor lives it.**
1. **Keep a line.** While writing in the Sage, the Ledger or Afterlight, the visitor presses **Alt + Enter**, or the **Set aside** button. The first time, a short line explains: *"This keeps what you just wrote. Choose how long it rests before it comes back to you."*
2. **Choose the time.** Four choices, each with its date written out: 5 days, 15 days, 22 days, 90 days.
3. **See it waiting.** The kept line now rests in **the Chest** as a small tin. Beneath each tin: *"Ready on December 19."* The tin grows warmer in colour as that day comes closer, so the visitor can see time passing.
4. **Open it.** On or after the ready date, the tin shows *"Ready to open."* Opening it plays the Ping bell and shows two things: the visitor's own words, and a short reflection from the Sage written for this moment.
5. **Notice the change.** The reflection names where the visitor was when they wrote the line and where they are now. *"You wrote this while in the Labyrinth. You are opening it in the Summits."* That difference is the story, and the visitor can read it plainly.
6. **Keep it.** An opened tin stays in the Chest to reread whenever the visitor likes.

**Build.**

```js
// src/useTeaChest.jsx
import { useState, useCallback, useEffect } from 'react';
import { setToSteep, isReady } from './steepClock';

const KEY = 'steeping_chest';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };

export function useTeaChest({ currentSteep, onReady }) {
  const [tins, setTins] = useState(load);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(tins)); } catch { /* private mode */ } }, [tins]);

  const setDown = useCallback((text, days, origin) => {
    const tin = setToSteep({ id: crypto.randomUUID(), text, origin, steepAtSetting: currentSteep }, days);
    setTins((t) => [tin, ...t]);
    return tin;
  }, [currentSteep]);

  // open(): a tin opens on or after its ready date, and the opening moment happens once.
  // After that it stays in the Chest, readable any time (state 'opened').
  // The Sage reflection and the Ping run outside the state updater, so React's StrictMode rings the bell once.
  const open = useCallback((id) => {
    const tin = tins.find((x) => x.id === id);
    if (!tin || !isReady(tin) || tin.state === 'opened') return;
    const opened = { ...tin, state: 'opened', openedAt: Date.now(), steepAtOpening: currentSteep };
    setTins((t) => t.map((x) => (x.id === id ? opened : x)));
    onReady?.(opened);                           // Sage composes the crossing; the instrument plays the Ping
  }, [tins, currentSteep, onReady]);

  return { tins, setDown, open, readyCount: tins.filter((t) => t.state !== 'opened' && isReady(t)).length };
}
```

The reflection reuses `useSageWayfinding`'s layers: a new **Ripening layer** sits beside the transition message, keyed `steepAtSetting → steepAtOpening` (49 pairs, with a universal fallback, the same pattern as the 35 Mode × Steep positions).

**Done when:** a tin set in one steep and opened in another shows the crossing line; a tin before its ready date shows that date and stays closed; an opened tin can be reread; everything works signed out; every on-screen line passes the three tests in `WAYFINDING-LANGUAGE.md`.

### 5.3 The Letter :: what ripened comes back by mail

Two kinds, one pipeline.

- **Take your steep home.** At the end of a Sage exchange: `[ SEND THIS TO MYSELF ]`. Their words and the Sage's reply arrive as a letter within a minute.
- **A letter to your later self.** Written in the portal and set to 5, 15, 22 or 90 days. It arrives by email on the day the visitor chose. Optionally a Tea Chest tin can be *posted* instead of opened in place.

**Data stance.** A home letter is never stored: sent, then a scrambled log line. A later-self letter waits in the **Sealed** file until delivery, then its body is deleted. The sealed row keeps only: id, scrambled address, ready date, sent flag.

**Build :: browser side** (signed-in visitors go through the guard, so a letter can only ever go to the visitor's own confirmed address).

```js
// src/steepingPost.js
import { supabase } from './supabaseClient';

export async function sendLetter({ kind, body, readyAt }) {
  const { data, error } = await supabase.functions.invoke('post', {
    body: { stream: 'letter', kind, body: body.slice(0, 6000), readyAt },
  });
  if (error) throw error;          // the UI answers in the invitational register, never with an error code
  return data;                      // { ok, deliverOn }
}
```

**Build :: the guard** (`supabase/functions/post/index.ts`).

```ts
import { createClient } from 'npm:@supabase/supabase-js@2';

const POST_URL = Deno.env.get('STEEPING_POST_URL')!;      // Apps Script /exec
const SECRET   = Deno.env.get('STEEPING_POST_SECRET')!;   // shared with Script Properties
const enc = new TextEncoder();

async function sign(ts: string, payload: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, enc.encode(`${ts}.${payload}`));
  return btoa(String.fromCharCode(...new Uint8Array(mac)));
}

Deno.serve(async (req) => {
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email_confirmed_at) return new Response('unauthorized', { status: 401 });

  const { stream, kind, body, readyAt } = await req.json();
  if (stream !== 'letter' || !['home', 'later'].includes(kind)) return new Response('bad request', { status: 400 });

  // The address always comes from the session, never from the request.
  const payload = JSON.stringify({ stream, kind, to: user.email, body: String(body).slice(0, 6000), readyAt });
  const ts = String(Date.now());
  const res = await fetch(POST_URL, {
    method: 'POST',
    body: JSON.stringify({ ts, sig: await sign(ts, payload), payload }),
    redirect: 'follow',                        // Apps Script answers POST with a redirect
    signal: AbortSignal.timeout(8000),
  });
  return new Response(await res.text(), { headers: { 'content-type': 'application/json' } });
});
```

**Build :: Steeping Post** (Apps Script, `steeping-post/Code.gs`, saved in this repo and pushed with `clasp`). Helpers not shown here (`json_`, `tab_`, `budget_`, `logSend_`, `landing_`, the HTML templates) follow `MARS INCUBATOR/apps-script/Code.gs`.

```js
const P = PropertiesService.getScriptProperties();
const SEALED_ID = P.getProperty('SEALED_SHEET_ID');   // addresses, waiting letters :: shared with nobody
const PUBLIC_ID = P.getProperty('PUBLIC_SHEET_ID');   // feeds :: notes, oceans, calendar
const SECRET    = P.getProperty('POST_SECRET');

function doPost(e) {
  const env = JSON.parse(e.postData.contents);
  if (!verify_(env)) return json_({ ok: false });
  const d = JSON.parse(env.payload);
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    if (d.stream === 'letter' && d.kind === 'home')  return json_(sendHomeLetter_(d));
    if (d.stream === 'letter' && d.kind === 'later') return json_(sealLetter_(d));
    if (d.stream === 'auth')                         return json_(sendSignIn_(d));
    return json_({ ok: false });
  } finally { lock.releaseLock(); }
}

// The guard's signature, a five-minute window, and a constant-time compare.
function verify_(env) {
  if (!env || !env.ts || Math.abs(Date.now() - Number(env.ts)) > 5 * 60e3) return false;
  const mac = Utilities.base64Encode(Utilities.computeHmacSha256Signature(env.ts + '.' + env.payload, SECRET));
  if (mac.length !== String(env.sig).length) return false;
  let diff = 0; for (let i = 0; i < mac.length; i++) diff |= mac.charCodeAt(i) ^ env.sig.charCodeAt(i);
  return diff === 0;
}

function sealLetter_(d) {
  const sh = tab_(SEALED_ID, 'Letters', ['Id', 'To', 'Ready on', 'Body', 'Sent']);
  sh.appendRow([Utilities.getUuid(), d.to, new Date(d.readyAt), d.body, '']);
  return { ok: true, deliverOn: new Date(d.readyAt).toDateString() };
}

// Runs every morning at 7am (time-driven trigger). Sends each letter whose ready date has arrived,
// while the day's letter budget lasts; the rest wait in line for tomorrow (§4.3). A sent letter is deleted.
function deliverReadyLetters() {
  const sh = tab_(SEALED_ID, 'Letters', ['Id', 'To', 'Ready on', 'Body', 'Sent']);
  const rows = sh.getDataRange().getValues();
  for (let r = rows.length - 1; r >= 1; r--) {
    const [id, to, readyOn, body, sent] = rows[r];
    if (sent || new Date(readyOn) > new Date() || !budget_('letter')) continue;
    MailApp.sendEmail({ to, subject: 'Your letter to yourself has arrived', htmlBody: letterHtml_(body, readyOn), name: 'Creative Steeping', replyTo: 'connect@thealienschool.com' });
    logSend_('letter', to);                       // scrambled address only
    sh.deleteRow(r + 1);                          // the letter leaves the archive the moment it arrives
  }
}

const scramble_ = (email) => Utilities.base64EncodeWebSafe(
  Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(email).toLowerCase() + P.getProperty('LOG_SALT'))).slice(0, 16);
```

**Letter voice** (sample copy, somatic opening, invitational close):

> *Before you read, let your shoulders drop.*
> Fifteen days ago, in the Labyrinth, you wrote this:
> — *their words* —
> It has been steeping since. You may be somewhere else now.
> **[ RETURN TO THE STEEP ]**

**Done when:** a signed-in visitor can send a home letter and set a later letter; the sealed file holds no body after delivery; a forged or stale request is refused; quota below reserve defers to the next morning.

### 5.4 Steeping Notes :: from Google Doc to the Registry

**Story.** Notes arrive like issues of a field journal. Readers can subscribe; each new Note arrives by mail with its first paragraph and a door back in.

**Today.** 3,071 lines of JSX in `RegistrySteepingNotes.jsx`; every Note is a code change.

**Build.** A *block grammar* you can write in a Google Doc, compiled by Apps Script to JSON, rendered by the existing `IssueHeader`, `PullQuote` and `SongbookGlossaryItem` components. Bespoke interactive Notes (the Yixing pot, the Trivium exercises) stay as code and register by id.

Doc conventions:

| In the Doc | Becomes |
|---|---|
| Title / Subtitle styles | `IssueHeader` title and italic accent |
| First table (2 columns) | metadata: designation, source, kicker, mode, steep |
| Heading 2 | `SectionLabel` |
| A paragraph starting `>> ` | `PullQuote` |
| `{{Zisha clay :: purple clay unique to …}}` | `SongbookGlossaryItem` |
| A line `[[yixing]]` | embeds the bespoke interactive block by id |
| Inline image | `HeroImage` with its alt text as caption |

```js
// steeping-post/Notes.gs :: compile one Doc into a Note
function compileNote_(docId) {
  const doc = DocumentApp.openById(docId), body = doc.getBody(), blocks = [];
  body.getParagraphs().forEach((p) => {
    const text = p.getText().trim(); if (!text) return;
    const h = p.getHeading();
    if (h === DocumentApp.ParagraphHeading.HEADING2) return blocks.push({ t: 'label', text });
    if (text.startsWith('>> '))  return blocks.push({ t: 'pull', text: text.slice(3) });
    const embed = text.match(/^\[\[([a-z0-9-]+)\]\]$/);
    if (embed) return blocks.push({ t: 'embed', id: embed[1] });
    blocks.push({ t: 'p', runs: glossaryRuns_(text) });
  });
  return { id: slug_(doc.getName()), title: doc.getName(), meta: metaTable_(body), blocks, compiledAt: new Date().toISOString() };
}

const glossaryRuns_ = (text) => text.split(/(\{\{[^}]+\}\})/).filter(Boolean).map((s) => {
  const m = s.match(/^\{\{(.+?)\s*::\s*(.+)\}\}$/);
  return m ? { term: m[1], def: m[2] } : { text: s };
});

// Public feed, cached for ten minutes so the portal never waits on Docs.
function doGet(e) {
  if (e.parameter.feed === 'notes') {
    const c = CacheService.getScriptCache(), hit = c.get('notes');
    if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
    const out = JSON.stringify(publishedNotes_());   // only rows marked Published in the PUBLIC file
    c.put('notes', out, 600);
    return ContentService.createTextOutput(out).setMimeType(ContentService.MimeType.JSON);
  }
  return landing_(e);   // confirm / unsubscribe pages, Incubator Camp style
}
```

Portal side: `useNotesFeed()` fetches the feed, keeps the last copy in `localStorage`, and falls back to a snapshot bundled at build time (`scripts/build-notes.mjs`, beside `build-codex`), so Notes render instantly and offline. New Notes also feed the codex, so the Sage can quote them.

**Subscriptions:** double opt-in, one confirmation per address per day, honeypot, unsubscribe link and `List-Unsubscribe` header (Incubator Camp pattern, `Subscribers` tab in the Sealed file).

**Done when:** a Doc marked Published appears in the Registry within ten minutes with glossary terms and an embedded bespoke block; the Registry still opens offline; one existing Note is migrated to a Doc as the proof.

### 5.5 The Steeping Room learns to receive

**Story.** During Open Steeps, participants on their own phones can offer a single word to the room. Words rise as steam on the presented tab. *Raise :: Speak :: Lower* gains a silent fourth gesture: *Offer.* The next day, the room opens with yesterday's words settling as leaves: "You were there, and you are also here."

**Build.**
- `steep/offer.html`: a minimal phone page (one field, one `[ OFFER ]` button, honeypot), posting to Steeping Post with the day id. Anonymous, one word, 24 characters.
- Apps Script appends to `Offerings` in the PUBLIC file with `Approved` defaulting to **TRUE during a live session** (the host sees them first in the console window) and FALSE otherwise.
- The room polls `?feed=room&day=d04` every 15 seconds while presenting and releases new words through the existing steam animation and a Ping. The presenter console (already on `BroadcastChannel`) gets `[ HOLD ]` to withhold a word before it rises.
- Rhythm emails for registrants: the morning invocation (the day's steep and the Meet link) and a short harvest after (the room's words, no names).

**Done when:** a word offered from a phone rises in the presented room within 20 seconds; the host can hold a word; the next day opens with the previous day's leaves.

### 5.6 Across Oceans :: the collective constellation

**Story.** "This is how we steep together across oceans" becomes literal. On the threshold and in the Constellation, approved one-word offerings from the last 72 hours appear as faint stars, each placed by the hour it was offered so the sky turns with the planet. Hovering a star plays its steep's signature; it never shows who, or where.

**Build.** `?feed=oceans` (approved, last 72 hours, word plus steep plus UTC hour only) rendered by `Constellation.jsx`; stars brighten with the existing resonance score. Moderation is a checkbox column you tick in the Sheet.

**Done when:** an approved word appears within ten minutes; unapproved words never leave the Sheet; the feed contains no identifying field.

### 5.7 Return :: patina, the Sunday Pour, and remembering

- **Patina instead of points.** Generalize the Yixing pot: each vessel accumulates patina from returns (log scale, never decays). Patina feeds the hexagon glow alongside `computeVesselResonance()`. A vessel visited thirty times looks *used*, the way a beloved pot does.
  ```js
  export const patina = (returns) => Math.min(1, Math.log1p(returns) / Math.log1p(40)); // 40 returns ≈ fully seasoned
  ```
- **The Sunday Pour** (opt-in, signed in, synced): a short weekly letter reflecting the week's steeps back (which steeps drew them, what ripened, one line they wrote), composed from aggregates by the existing `computeObserverPatterns()`. Never a score.
- **Sync as a gesture.** `[ CARRY MY PRACTICE ]` moves the local ledger and chest into Supabase (`steeping_ledgers`, a new `chest` table, row-level security keyed to `auth.uid()`), so a new phone does not erase a practice.

---

## 6. Phase 0 :: Foundations, as designed by the QWP council

Phase 0 was designed in council with the QWP archetypes (§11). Each fix names the **lead lens**, the **voices that shaped it**, the decision, and the gate it must pass. The code locations were confirmed against the repository on 2026-12-04.

### 6.0 The council's verdict on order
- **Sam Okafor** (privacy) and **Maya Patel** (QA): *the bypass goes first, alone, in its own commit.* It is a trust breach, not a polish item.
- **Phoenix Reed** (launch): Open Steeps runs **December 3 to 10, 12:30 to 1:30 pm ET**. Nothing deploys between 11:30 am and 2:00 pm ET on those days. Sign-in changes (6.8) wait until after **December 10**, so a participant never meets a changed door mid-series.
- **Dr. Amara Patel** (wellness) and **Dr. Sarah Goldstein** (attention): every Phase 0 change must *remove* friction or noise; none may add a new prompt, badge or notification.
- **Jennings Nakamura** (vision): Phase 0 ships as one felt change, "the house was tidied before guests arrive", not eight visible features.

### 6.1 Close the side door :: the test-email bypass
**Lead:** Sam Okafor. **Shaped by:** Maya Patel, Marcus Williams.
`src/useAuth.jsx:86-100` signs anyone in on three hard-coded addresses and grants **inneractive**, which `useTier.jsx` maps to L3 (cohort). Decision: development-only, and never at the top tier.

```js
// useAuth.jsx :: test steepers exist only on a developer's machine
const DEV_STEEPERS = import.meta.env.DEV ? {
  'test@noemail.steep': { id: 'test-2', email: 'test@noemail.steep', access_tier: 'engaged' },
} : {};
```
Real addresses (including personal ones) are removed from the source entirely; cohort testing uses a real cohort account. **Gate:** a production build contains none of the three strings (`grep` in `dist/`); a unit test asserts the map is empty when `DEV` is false.

### 6.2 The Tide Line :: the phone's bottom chrome
**Lead:** Elle Rosewood. **Shaped by:** Zara Kim (motion), Kenji Tanaka (negative space), Marcus Williams (touch), Dr. Sarah Goldstein.
Today the Sonic Awareness and Active Pause bars take about a seventh of a phone screen, and only `.portal-screen` reserves space for them (`App.css` 904), so on the threshold they cover the testimonials. Decision: on screens under 769px they become **one 44px pill**, bottom right, marked `∴` (the Afterlight glyph). Tapping it opens both controls as a sheet. The pill **recedes while the visitor scrolls** and **returns after 1.2 s of stillness**: the chrome breathes with the reader instead of sitting on them. Every scroll container reserves its height.

```css
/* App.css :: the Tide Line (phones) */
@media (max-width: 768px) {
  :root { --tide: calc(56px + env(safe-area-inset-bottom)); }
  .threshold-screen, .portal-screen { padding-bottom: calc(var(--tide) + var(--space-md)) !important; }
  .tide-pill { position: fixed; right: 16px; bottom: calc(12px + env(safe-area-inset-bottom));
               min-width: 44px; min-height: 44px; transition: transform .6s cubic-bezier(.16,1,.3,1), opacity .6s; }
  .tide-pill[data-receded='true'] { transform: translateY(140%); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) { .tide-pill { transition: none; } }
```
**Gate:** at 375 and 414 widths, no text sits under the pill at any scroll position; the pill is reachable by keyboard and announced as "Sound and pause controls".

### 6.3 The name at the door :: wordmark on phones
**Lead:** Maya Chen. **Shaped by:** Isabella Chen (brand).
The wordmark is absent from the phone threshold. Decision: always present, scaled with `clamp()`, and the overlapping micro-tagline ("A journey to the essence of your flavor") moves beneath it rather than behind it. **Gate:** identical lockup at 375, 800, 1280.

### 6.4 The matrix holds its shape :: mid-width hexagons
**Lead:** Alex Rodriguez. **Shaped by:** David Santos (structure), Jordan Rivera (cross-device QA).
Between 769 and 1024px `.vessel-matrix` switches to two columns while `.hex-vessel` stays a fixed 280 × 320px, and the parallax layer pushes the right column out of view. Decision: tiles size to their column, the hexagon's 7:8 ratio is kept by `aspect-ratio`, and parallax is capped so it can never carry a tile past the viewport edge.

```css
.vessel-matrix { grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr)); }
.hex-vessel    { width: clamp(220px, 100%, 300px); height: auto; aspect-ratio: 7 / 8; }
```
```js
// App.jsx parallax :: horizontal drift never exceeds the gutter
const drift = Math.max(-gutter, Math.min(gutter, rawDrift));
```
**Gate:** all eight vessels fully visible at 768, 800, 900, 1024 and 1280.

### 6.5 One grammar :: brackets mean you can act
**Lead:** Jordan Blake. **Shaped by:** Maya Chen (typography), David Santos.
`[ sage essayist ]` (App.jsx 1302) wears brackets but does nothing; `[ LOCATE YOUR SELF ]` beneath it is the real button; `SONIC AWARENESS` adds brackets only when open (App.jsx 2215). Decision, written into the design tokens:

| Element | Form | Example |
|---|---|---|
| Action | `[ VERB PHRASE ]`, mono, accent | `[ LOCATE YOUR SELF ]` |
| Label | small caps, mono, `--t2`, no brackets | `SAGE ESSAYIST` |
| State | italic serif, quiet | *something is arriving* |

A lint-style check (`scripts/check-brackets.mjs`) flags any bracketed string in JSX that is not inside a `button`, `a` or `role="button"`. **Gate:** zero findings.

### 6.6 Every vessel can be reached :: keyboard and screen reader
**Lead:** Marcus Williams. **Shaped by:** Alex Chen (accessibility QA), David Santos.
`.hex-vessel` (App.jsx 1505) is a click-only `div`. Decision: each tile is a real control in a **roving-tabindex grid**. One Tab enters the matrix and arrow keys move between vessels, so a keyboard visitor walks the matrix the way an eye does.

```jsx
<div role="grid" aria-label="The vessels" className="vessel-matrix" onKeyDown={moveFocusByArrow}>
  {vessels.map((vessel, i) => (
    <div key={vessel.num} role="gridcell">
      <div className="hex-vessel" role="button" tabIndex={i === focusIndex ? 0 : -1}
           aria-disabled={isLocked || undefined}
           aria-label={`Vessel ${vessel.num}, ${vessel.title}${isLocked ? ', still steeping' : ''}`}
           onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openVessel(vessel); } }}
           onClick={() => openVessel(vessel)} />
    </div>
  ))}
</div>
```
Focus ring: a 2px `--acc` outline offset 6px, drawn outside the clip path by the parent cell. The Hexagong instrument's always-refocusing input (`Hexagong.jsx` 377-385) announces "Press Escape to leave the instrument" on entry, so its intentional focus hold is never a trap. **Gate:** an axe-core pass with zero serious findings, and a keyboard-only walk from threshold to an opened vessel.

### 6.7 The turn between two questions
**Lead:** Jordan Blake. **Shaped by:** Dr. Amara Patel, Zara Kim, the Sonnet engine.
"Who do I think I am?" and "Where do you find your self?" arrive back to back. Decision: the portal *answers* first. The visitor's name rises alone, the instrument holds one breath (a low drone swell through `openVoice`, about 4 s, inhale-length), and only on the exhale does the second question appear. The first question is about identity, the second about location; the breath is the travel between them. Reduced-motion visitors get the same order with no movement. **Gate:** copy read against the Session Primer (no beautiful fog); the breath measured below −18 dBFS peak through the mastering chain.

### 6.8 Sign-in that arrives :: Steeping Post, phase zero
**Lead:** Sam Okafor. **Shaped by:** Luna Park (monitoring), Isabella Chen (templates), Phoenix Reed (timing).
Supabase Send Email Hook → guard → Steeping Post, with Resend fallback (§4, §5.3). Decisions added by the council:
- The hook waits **3.5 s** for Apps Script, then falls back; every fallback writes one line to a `Health` tab, and three fallbacks in an hour email the host (Luna Park).
- The email carries a **six-digit code and the link** (`verifyOtp` field in `AuthOverlay.jsx`), so office mail scanners that pre-open links never burn a visitor's way in.
- The template is one shared component with the Letters (Isabella Chen), opening in the somatic register.
- Ships **after December 10** (Phoenix Reed).

**Gate:** sign-in for an outside address arrives within 60 seconds by both routes (Apps Script, and forced fallback); the profile row is created; advisors clean.

---

## 7. Data map

| Data | Lives in | Leaves the device when | Kept for |
|---|---|---|---|
| Sage exchanges, ledger, chest, patina | localStorage | Visitor taps `[ CARRY MY PRACTICE ]` | Until they clear it |
| Synced practice | Supabase, row-level security | — | Until account deletion |
| Home letter body | nowhere | Visitor taps `[ SEND THIS TO MYSELF ]` | Not kept |
| Later-self letter body | Sealed Sheet | Visitor sets the letter | Deleted on delivery |
| Subscriber addresses | Sealed Sheet | Double opt-in | Until unsubscribe |
| Offerings (one word) | Public Sheet | Visitor taps `[ OFFER ]` | 72 hours on the sky; archived without identifiers |
| Send log | Sealed Sheet | — | Scrambled address, stream, time only |
| Secrets | Supabase secrets, Script Properties | never | Rotated each season |

The Privacy Policy page gains a plain-language version of this table.

---

## 8. Phases

| Phase | Ships | Depends on | QWP lead → council | Size |
|---|---|---|---|---|
| **0 :: Foundations** | §6 in full: bypass closed, Tide Line, wordmark, matrix, bracket grammar, keyboard vessels, the turn, sign-in through Steeping Post | — | Sam Okafor → Elle Rosewood, Marcus Williams, Jordan Blake, Alex Rodriguez | 2 to 3 sessions |
| **1 :: Notes** | Block grammar, compiler, feed, Registry rendering, subscriptions, one Note migrated | 0 | Jordan Blake → Maya Chen, Isabella Chen, Aria Vasquez, Alex Rodriguez | 3 sessions |
| **2 :: The Chest** | `steepClock`, `useTeaChest`, Ripening layer in the Sage, capture gesture in Sage and Ledger | — (local only) | Elle Rosewood → Zara Kim, River Thompson, Dr. Sarah Goldstein | 2 sessions |
| **3 :: Letters** | Home letter, later-self letter, daily delivery trigger, Chest tins can be posted | 0, 2 | Sam Okafor → Isabella Chen, Jordan Blake, Dr. Amara Patel | 2 sessions |
| **4 :: The Room receives** | Offer page, room feed, console hold, rhythm emails | 0 | Casey Morgan → Phoenix Reed, Zara Kim, Luna Park | 2 sessions, before the next Open Steeps run |
| **5 :: Across Oceans** | Oceans feed, Constellation stars, moderation column | 4 | Theo Patterson → River Thompson, Casey Morgan, Sam Okafor | 1 session |
| **6 :: Return** | Patina, sync, the Sunday Pour | 0, 2 | Dr. Amara Patel → Theo Patterson, Sam Okafor, Dr. Sarah Goldstein | 2 to 3 sessions |

Every phase closes through the **QA gate** (§11.4), held by Maya Patel with Alex Chen and Jordan Rivera, and opens only with Jennings Nakamura's vision check: *does this phase make the story continue after the tab closes?*

Phase 2 can run beside Phase 1, since the Chest is local and touches different files.

---

## 9. Verification, every phase

The full gate, its commands and its owners are in §11.4. In brief:

- Unit tests for every pure module (`steepClock`, block compiler parity, patina).
- Apps Script: a `testAll()` function in the editor that exercises verify, seal, deliver and feeds against a test Sheet.
- Browser checks at 375, 800 and 1280 widths, keyboard-only pass, and reduced-motion pass.
- Sound: any new cue goes through `openVoice`; measure peaks with the harness pattern from the December tune-up.
- Editorial: every visitor-facing string read against the VesselVerse Session Primer (registers, no internal architecture exposure, no premature naming, no beautiful fog).
- Supabase advisors clean after each migration.

---

## 10. Open decisions

1. **The Steeping Post account name**, and the reply-to address (`connect@thealienschool.com` today).
2. **Ripening choices:** 5, 15, 22, 90 days, or other numbers with meaning in the practice.
3. **Moderation during Open Steeps:** auto-approve in session, or always held for the host.
4. **The steep card:** whether a shareable, wordless image of a session belongs in the practice at all.
5. **Notes at scale:** when the list passes about 40 readers, Resend Broadcasts or Substack for release mail.
6. **The Line:** the seat-hold window (3 days proposed), and whether the keepsake *"Seat 143 · waited 6 days"* belongs in the Chest.

---

## 11. QWP :: the collective, deployed as agents

Quiet Warrior Productions (`TheBackstory/QWP_Team_Structure.md`, `TheBackstory/QWP_Quality_Assurance_Department.md`) is a collective of **archetypes**: each one a way of seeing. Here each becomes a **lens an agent wears**. The main Claude Code session builds; QWP agents design with it before, review after, and hold the gates. Their biographies are characterization for the lens, not credentials to publish; nothing in them appears on creativesteeping.com.

### 11.1 Roster :: lens, deployment, phases

| Archetype | Lens on the Arc | Deployed as | Active in |
|---|---|---|---|
| **Jennings Nakamura** · creative direction | Is the story continuing after the tab closes? | Vision check, opening and closing each phase | all |
| **Elle Rosewood** · experience design | Every gesture a conscious choice; the arc of a session | Council lead for felt flows | 0, 2, 4 |
| **Maya Chen** · visual design | Typography, the bracket grammar, the lockup | Council + reviewer on CSS and tokens | 0, 1, 5 |
| **David Santos** · UX architecture | Structure, findability, the matrix | Reviewer on navigation and grids | 0, 1 |
| **Zara Kim** · motion | Breath-paced motion, reduced-motion parity | Reviewer on animation and timing | 0, 2, 4 |
| **River Thompson** · creative technology | Canvas, WebGL, the liquor and the sky | Builder's pair for visual systems | 2, 5 |
| **Alex Rodriguez** · frontend | Performance, React correctness, bundle weight | Reviewer on every diff | all |
| **Sam Okafor** · backend and privacy | The guard, the sealed files, the data map | Lead for anything that leaves the device | 0, 3, 5, 6 |
| **Luna Park** · operations | Monitoring, fallbacks, quotas | Reviewer on Steeping Post and Edge Functions | 0, 4 |
| **Dr. Amara Patel** · wellness strategy | Well-being over dependency | Council voice; Phase 6 lead | 0, 3, 6 |
| **Jordan Blake** · content | The Session Primer, individual voice, no conformity | Lead for every visitor-facing string | 0, 1, 3 |
| **Casey Morgan** · community | Collective pause without social-media patterns | Lead for shared rituals | 4, 5 |
| **Kenji Tanaka** · minimalism | Negative space, restraint | Council voice on any new surface | 0, 2 |
| **Dr. Sarah Goldstein** · attention | Ripening over dopamine; no compulsion loops | Veto on notification, streak or reward patterns | 0, 2, 6 |
| **Marcus Williams** · accessibility | Pause available to every nervous system | Lead for keyboard, screen reader, touch | 0, all gates |
| **Isabella Chen** · brand curation | One voice across site, letters and room | Reviewer on templates and emails | 0, 1, 3 |
| **Theo Patterson** · data visualization | Trustworthy, unhurried displays | Lead for patina and the sky | 5, 6 |
| **Aria Vasquez** · growth | Growth by genuine recommendation | Reviewer on subscriptions and the steep card | 1, 3 |
| **Phoenix Reed** · launch | Timing against the practice calendar | Release windows and freeze periods | all |
| **Maya Patel** · VP of QA | The gate itself | QA gate owner | all |
| **Alex Chen** · testing operations | Lighthouse, axe-core, performance budgets | Automated gate runner | all |
| **Jordan Rivera** · frontend QA | Cross-browser, animation, responsive | Device matrix runner | all |

### 11.2 The loop, every phase

```
  VISION (Jennings) ──► COUNCIL ──► BUILD ──► REVIEW ──► QA GATE ──► WINDOW (Phoenix) ──► SHIP
                        3-5 lenses   main      lenses     Maya Patel   no deploys in      push
                        in parallel  session   chosen by  Alex Chen    session hours
                        read-only              the diff   Jordan Rivera
```

1. **Council (read-only, parallel).** The phase lead and three or four voices each read the relevant files and return a short brief: risks, decisions, one sentence of visitor-facing intent. The main session merges them into the phase design (as §6 does for Phase 0).
2. **Build.** The main session writes the code. QWP agents do not write to the repository, so two writers never collide.
3. **Review.** Reviewers are chosen by what the diff touches: CSS → Maya Chen and Zara Kim; JSX → Alex Rodriguez and Marcus Williams; Apps Script or Edge Functions → Sam Okafor and Luna Park; strings → Jordan Blake. Each returns findings ranked by severity, verified against the code.
4. **QA gate** (§11.4). Automated first, then the device matrix.
5. **Window.** Phoenix Reed checks the practice calendar; nothing ships inside a live session or the hour around it.

**Cost discipline.** The council meets once at the start of a phase, not for every edit. Reviewers are summoned by the diff, never the whole roster. A typical phase uses about eight agent runs.

### 11.3 How the council shaped Phase 0
§6 is the council's output: Sam Okafor and Maya Patel moved the bypass to the front; Phoenix Reed set the December 10 line for sign-in changes; Elle Rosewood, Zara Kim and Kenji Tanaka turned the phone bar into the Tide Line; Marcus Williams chose a roving-tabindex grid over a flat tab order; Jordan Blake wrote the bracket grammar and the turn between the two questions; Dr. Sarah Goldstein's rule (no new prompts, badges or notifications in Phase 0) is the phase's boundary.

**The council in session (2026-12-04).** Five agents read the code and briefed Phase 0. What their reading changed:
- **Sam Okafor** found a fourth door: the Observatory button was keyed to a personal address (`App.jsx`). It now appears in development, or on a device where the steward has opened `/?steward` once; it reads only that device's own local data. Production builds also clear any old test session left in a visitor's browser.
- **Marcus Williams** chose a list of tiles with a roving tabindex over `role="grid"` (an auto-fit grid has no stable rows), drew the focus ring on the cell outside the hexagon's clip, and found a second trap: the Hexagong pulled focus back on every blur. It now lets Tab and real controls lead away, announces itself on arrival, and has a visible **[ LEAVE ] · Esc** for touch screens.
- **Elle Rosewood** found a silent mistake at the door: a name of one or two letters did nothing. Any name now opens the steep. During the breath, a tap or key shortens it to about a second; it never skips it.
- **Alex Rodriguez** traced the 800px clipping to fixed 280×320 tiles and an unclamped 25px drift, and the "missing" wordmark to a cycle that showed the name for about 1.5 of every 22 seconds. Tiles now fit their column at 7:8; drift is `min(24px, 2vw)`, zero on touch and reduced motion; the name holds still on phones. He also moved the archive read out of the per-tile loop.
- **Jordan Blake** inventoried 228 bracketed strings. Phase 0 brings the threshold, portal and Hexagong into the grammar (`npm run check:brackets`); the rest of the site, and the plain-word renames for sign-in (`[ SIGN IN ]` for `[ ESTABLISH PRESENCE ]`), follow after December 10. Glossary rows to add: Tide Line, Locate your self, Sage essayist, Archive.

### 11.4 The QA gate, translated to this stack
The QA Department's protocols were written for a Next.js project (port 3000, `.next`). The portal is **Vite + React**, so the gate is translated, and two of the original steps are retired:
- `npm audit fix --force` is **not** part of the gate: it can install breaking major versions without review. Audits are read, and upgrades are made deliberately.
- Deleting `node_modules` and the lockfile is a last resort for a broken install, not a routine step; the lockfile is what makes builds repeatable.

| Check | Command or method | Pass |
|---|---|---|
| Unit and engine tests | `npm test -- --run` | all green |
| Lint | `npm run lint:gate` | no file gains an error over `scripts/lint-baseline.json` (190 older errors recorded Dec 5, 2026; run `node scripts/lint-gate.mjs --update` after cleaning a file so the baseline steps down) |
| Production build | `npm run build` (includes `build-codex`) | succeeds |
| Bracket grammar | `node scripts/check-brackets.mjs` | zero findings |
| Accessibility | axe-core through Playwright on threshold, portal, one vessel, Notes | zero serious or critical |
| Performance | Lighthouse CI on threshold and portal (mobile profile) | Performance ≥ 85, Accessibility ≥ 95, CLS < 0.1 |
| Device matrix | Playwright at 320, 375, 800, 1024, 1280; Chrome, Firefox, WebKit | no clipped or covered content |
| Keyboard walk | threshold → portal → vessel → back, keyboard only | completes |
| Reduced motion | the same walk with `prefers-reduced-motion: reduce` | no essential motion |
| Sound | tune-up harness on any new cue | 0% clipped samples |
| Editorial | Jordan Blake's read against the Session Primer | no anti-patterns |
| Data | Sam Okafor's read against the data map (§7); Supabase advisors | matches; clean |

**Standard:** WCAG 2.2 **AA** is required on every surface; AAA contrast is the aim for body text, as the Team Structure sets out, wherever the palette allows.

### 11.5 Making the agents real
Each archetype becomes a Claude Code agent definition in `Creative Steeping/.claude/agents/`, read-only by default. Example:

```markdown
---
name: qwp-marcus-williams
description: Accessibility lens for Creative Steeping. Use after any change to JSX, CSS or interaction, and in Phase councils. Reviews keyboard, screen reader, touch and motion access.
tools: Read, Grep, Glob, Bash
model: sonnet
---
You are the accessibility lens of the QWP collective: "pause should be available to every nervous system."
Review only what you are given. For each finding: the file and line, who is shut out and how, and the smallest fix.
Check: real controls (button, link, role and tabindex), visible focus, accessible names that do not expose internal
architecture, touch targets of at least 44px, reduced-motion parity, and no keyboard traps.
Do not edit files. Rank findings most severe first. Say plainly when you find nothing.
```

**Created (2026-12-04)** in `Creative Steeping/.claude/agents/`, because Phase 0 needs them: `qwp-sam-okafor`, `qwp-marcus-williams`, `qwp-jordan-blake`, `qwp-alex-rodriguez`, `qwp-elle-rosewood`, and `qwp-maya-patel` (the gate runner, allowed to run the §11.4 commands). Every agent reads `docs/WAYFINDING-LANGUAGE.md` and holds any visitor-facing words it proposes to the three tests. Jordan Blake keeps the guide and its glossary. The remaining archetypes are created when their phase begins.
