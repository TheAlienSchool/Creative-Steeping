# The Reflecting Pool: developer brief

Proposal only. No application code has been written or changed. Companion files: `TREATMENT.md` (what and why), `RESEARCH-REVIEW.md` (evidence), `points-of-awareness.xlsx` (currency test), `facet-theatre.html` and `points-of-awareness.html` (standalone prototypes, not part of the site). December 10, 2026, updated December 11. Paths are relative to `steeping-v5-laboratory\` unless stated.

## 1. In plain words

Build `creativesteeping.com/mirror` as a second self-guided room beside `/steep`: the same school, a different vessel. Ship one pool, test it with people, then ship six more.

## 2. Route and shape

| Option | Verdict |
|---|---|
| Static page at `public/mirror/index.html` plus a rewrite | **Recommended.** Matches `/steep`, no framework change, loads without the portal bundle. |
| React route inside `src/App.jsx` | No. Adds weight to a very large file and ties the course to portal releases. |
| New Next.js app (`the-steeping-space`, or the Navigator specification) | No. Not deployed today, and nothing here needs a server render. |

Proposed addition to `vercel.json`, placed before the catch-all:

```json
{ "source": "/mirror", "destination": "/mirror/index.html" }
```

Hold `<meta name="robots" content="noindex">` until Kamau releases it.

Unlike `/steep` (about 730 KB in one file, half of it embedded fonts), keep source split and readable, authored in this repository. ROOM reports that generating a page outside the repository once overwrote a sound repair.

```
public/mirror/index.html     frames and styles
public/mirror/content.js     seven pools, practice cards, care note, cohort block, glossary strings
public/mirror/pool.js        surface, turn, fold, water check-in, mirrorball, points
public/mirror/glossary.js    one list of words and plain meanings, from the guide's Glossary
public/mirror/support.html   The Echo: find a voice near you
public/mirror/support-lines.json   checked numbers, source and date for each
public/mirror/media/         resized posters
public/shared/               sound, deck, timers, fonts (see section 3)
```

## 3. Carryover and new

### Carryover from `public/steep/index.html`

| Module or part | Action | Change for `/mirror` |
|---|---|---|
| Fonts (DM Sans, Atkinson Hyperlegible) | Extract as WOFF2 files, cached | None |
| Frame deck: `fit`, builds, navigation, `#/{id}/{n}` hashes | Extract | Pools instead of days |
| Reader mode, text size, keyboard and touch input | Extract | None |
| `Sonnet` engine, `Mixer` | Extract engine; reuse mixer | Add a "water" scene and own mix key; keystroke sound on its own channel; each fader sits after the limiter and every echo send; scenes trim a person's setting and never overwrite it (ROOM) |
| Timers (Active Pause) | Extract | Named "The Settling" |
| Presenter console | Reuse for live pools only | None |
| `?selftest`, `?still` | Carry | Add surface and reduced-motion checks |
| Mosaic Map PNG export | Reuse the export method | Draws the mirrorball |
| Theme variables | Reuse the pattern | New values below; keep a light paper theme |
| Science card | Reuse layout | "What the study found / What the water shows / Today's turn" |

### Do not carry

- `Store` and its key `steeping-room-v1`: day-based, and it only fills.
- Steeper codes (`?s=`).
- `SharedCup`: needs a backend, and sharing starts switched on. If anything like it is ever added, it starts off.
- Hand-written dates and links, copy that says "today" or "tomorrow", frames that only work inside Google Meet.

### New

| Part | What it does |
|---|---|
| Settling surface | Typed words mirrored on water; ripple while active, still after a short pause |
| Turn | Same prompt from a second angle |
| Fold card | "If this happens... then I will..." |
| Water check-in | Four optional states, one practice each |
| Mirrorball | One facet per Point of Awareness, in hexagonal rings (section 4A); list view; save as picture |
| Pool file | Save my pages to a file; Open my saved file |
| Offering | Optional note to Kamau (section 4) |
| Care note | Shown before pool 1 and before any eyes-closed or hard-memory step; one tap away everywhere. Not hidden in a footer or collapsed by default |
| Support line | Shown on hard prompts |
| Practice cards | Static, optional, labeled Practice card. No tokens, ranks, or completion state |
| Points of Awareness | Section 4A |
| Glossary windows | Section 4B |
| Title windows | Section 4C |
| The Echo | Section 4D |
| See-saw fold card | The if-then step drawn as a see-saw; the two inputs are ordinary labeled fields; still under reduced motion |

### From the Navigator, not built

Accounts, passwords, machine learning, language analysis, AI companion, community features, lead capture, passive-revenue funnels, "Mirror Neuron Engagement", any score or computed profile of a person.

### When to extract shared files

Extract after the Room's self-guided work is merged and its source is in the repository. Do it as its own change, with `/steep?selftest` clean before and after. Do not copy modules into `/mirror` "for now": two copies of the sound engine will drift.

## 4. Data

Device-local by default. Nothing leaves the device unless the person presses a button that says so.

```json
{
  "v": 1,
  "pools": {
    "1": {
      "opened": "2027-01-01",
      "intention": "fold | mend | illuminate | null",
      "water": "adrift | eddying | bracing | still | null",
      "reflect": "", "turn": "",
      "fold": { "if": "", "then": "" },
      "facet": "", "seam": false
    }
  },
  "prefs": { "theme": "deep", "textStep": 0, "motion": "system", "sound": false }
}
```

- Key: `reflecting-pool-v1`. Version the schema and write a migration test from the start.
- No depth, progress score, streak, or visit count.
- **Storage can vanish.** Safari deletes script-writable storage after seven days of Safari use without interaction ([WebKit](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)); a weekly course will meet this. Ship "Save my pages to a file" and "Open my saved file" in phase 1, and say plainly where the words live. Opened files are data: parse as JSON, check the schema, render as text, never as HTML.
- "Forget this device" removes everything, after one plain confirmation.
- No analytics on written words, water states, or intentions.
- **Offering.** Phase 1: "Copy my offering" and an email option, no network request and no Send button. Later: use whatever the Room builds. The copy never says that only Kamau reads it (administrators, anyone with the service key, and provider request records make that untrue). It names what is stored and how to ask for removal. Sam's review confirms that the public key can insert and cannot read, and that abuse is rate-limited.
- **Camera and microphone:** not requested.

### 4A. Points of Awareness

```json
{ "points": [ { "id": "k3", "pool": "1 | ... | 7 | life", "movement": "reflect | reorient | reimagine | null",
                "noticed": "", "did": "", "on": "2027-01-05 | null" } ] }
```

- Number shown: `points.length`. Full rings: `Math.floor((Math.sqrt(9 + 12 * n) - 3) / 6)`. Next ring at `3 * (r + 1) * (r + 2)`.
- Visitor line, in Kamau's words: *A point is as simple as one point. It is yours to collect: a reflectable collectable earned at your own pace, and your currency only clears with your cache.*
- Nothing is derived from dates. No streak, rate, rank, expiry, or lock. `on` is for the person's memory and may be empty.
- The room never expires or clears a point. Because a browser can (see *Storage can vanish* above), ship *Keep a copy* and *Bring back a copy* with the first release, and call `navigator.storage.persist()` where it exists.
- Working study: `points-of-awareness.html`.
- After a point is saved, show one question from the chosen movement. It never blocks the next action.
- A person may delete their own points; the system never does.
- Test: the same lines entered over a day or a year give the same number and rings.
- Included in "Save my pages to a file".

### 4B. Glossary windows

- Source: `glossary.js` (word, plain meaning, one more line, source note). One list for the whole room.
- A practice word is a real `button` with a dotted underline, never hover only. It opens a small window on click, tap, Enter, or Space.
- WCAG 1.4.13: dismissible with Escape, hoverable, stays until dismissed. Focus returns to the word.
- First meeting of a word in a pool may open its window as an invitation; it never opens twice by itself.
- "Collecting" a word is the person's choice: a window offers *Add what I noticed*, which starts a Point of Awareness.

### 4C. Title windows

```html
<figure class="work">
  <span aria-hidden="true">◇</span><span class="sr-only">Book:</span>
  <figcaption><cite>The Gifts of Imperfection</cite><br>Brené Brown · 2010</figcaption>
</figure>
```

- Marks: ◇ book or study, ♪ song, ▷ film. The glyph is decorative; hidden text names the kind.
- No quotation marks around titles. `cite` is upright and large, not italic, on screen.
- External links open the maker's own page or an official upload, with the destination named.

### 4D. The Echo (find a voice near you)

- Static page, works offline after first load, no network call for the lookup.
- Country guess from `navigator.language` and the time zone name only; a country picker is always visible. No geolocation.
- `support-lines.json`: `{ "country", "name", "call", "text", "hours", "source", "checked" }`. A country that is not listed shows the world directory and "your local emergency number". Never a guessed number.
- Starting entries, read December 10, 2026: United States 988 call and text ([source](https://988lifeline.org/)); Canada 988 call and text ([source](https://988.ca/)); United Kingdom and Ireland 116 123 ([Samaritans](https://www.samaritans.org/how-we-can-help/contact-samaritan/)); European Union emergency 112 ([source](https://digital-strategy.ec.europa.eu/en/policies/112)); world directory [findahelpline.com](https://findahelpline.com).
- Release gate: every entry checked within 90 days, with an owner named. Sam and Marcus review.
- Reachable from every care note, from the footer, and from the Steeping Room if Kamau chooses.

## 5. Behaviour notes

**Settling surface**
- The input is an ordinary labeled `textarea`. The reflection is a separate decorative layer, `aria-hidden`, flipped vertically as water would show it.
- Three visual states: stirring, settling, still. Stillness unlocks nothing and is not timed, stored, or praised.
- CSS transforms or one small canvas. Stop the animation loop when still or off screen; cap at 30 frames a second.
- Reduced motion: a still reflection from the start.

**Turn:** a real button; focus moves to the new prompt; the first answer stays visible.

**Mirrorball:** SVG, not WebGL. Rotation pauses on request and by default under reduced motion. The list view carries the same content.

**Posters:** the originals are 4.4 to 8.6 MB PNG files. Export WebP or AVIF at display size, at most 150 KB each, with written descriptions. Read the originals only; do not change that folder.

**Colors (verify contrast):** `--pool:#0A0F12; --water:#101A1F; --light:#F7F6F2; --silver:#9A9893; --gold:#C9A24A;` Gold marks only what the person chose to mend or keep, always with a second cue besides color.

## 6. Accessibility

WCAG 2.2 AA on every surface (build plan section 11.4). Keyboard-only path through a whole pool, visible focus, targets of at least 24 by 24 pixels, announcements for timer start and end, no information by color, motion, or sound alone, 200 percent text without loss, reflow at 320 pixels (the Room's scaled stage needs reader mode as the default on phones), sound off until chosen, no flashing.

## 7. Performance budget

| Item | Budget |
|---|---|
| First load, transferred | 500 KB |
| HTML and CSS | 100 KB |
| JavaScript | 80 KB |
| Fonts | 120 KB |
| One poster | 150 KB, loaded when near |
| Lighthouse (mobile) | Performance 85 or more, Accessibility 95 or more, layout shift under 0.1 |
| Typing | No visible lag on a mid-range phone with the surface running |

No third-party scripts.

## 8. Copy gates

A small script, run with the release gate, that reads every visitor string and fails on:

1. Contractions.
2. A practice word used before its plain partner, or missing from the glossary.
3. A title of a work wrapped in quotation marks, or a helpline number that is not in `support-lines.json`.
4. "Mirror neurons" outside an approved list of sentences. No string may have them do, cause, or prove anything. No feature, field, or file is named for them.
5. A number presented as a research finding without a source id from `RESEARCH-REVIEW.md`.
6. "streak", "missed", "unlock", "score", "XP", "token".
7. An exploratory idea (a formula, a metaphysical term) printed as a finding. It carries "we are exploring" or similar.

A person still reads the copy. The script only catches slips.

## 9. Phases

No deploy during live session hours. Run the section 11.4 gate before each release.

| Phase | Build | Accept when |
|---|---|---|
| 0 Ground | Decisions in `TREATMENT.md` section 10; copy for pool 1; QWP council | Kamau has answered; Jordan and Sam have signed the strings and data map |
| 1 Shared floor | Extract fonts, deck, sound, timers | `/steep?selftest` all clear; Room looks and sounds the same on 320, 375, 1280 |
| 2 One pool | Route, pool 1, surface, check-in, turn, fold, points, glossary and title windows, The Echo, save and open file | Keyboard and reduced-motion walks complete; no network requests after load; budgets met; saved file restores on a second browser |
| 3 Live trial | Console and cohort block; run pool 1 with a small group | Participants can say what the pool was for in their own words; fixes logged |
| 4 Six more | Pools 2 to 7, mirrorball, posters | Each pool passes `?selftest`; mirrorball list matches the drawing |
| 5 Offering | Send, if still wanted | Sam's checks in section 4 pass; consent is explicit; Supabase advisors clean |

If a cohort must start before phase 1 can happen, build phase 2 with its own small deck and no sound, and add sound when the shared engine exists.

## 10. Open risks

- The Room's sound engine and frame code are changing now (ROOM); confirm interfaces after that merge.
- Written reflections can open hard memories with no one present. The care note, support line, easy exit, and small-seam guidance are requirements, elevated where the step is harder.
- The course text is `MIRRORBALL-GUIDE-REVISED.md`, approved December 11. Build strings from it. The laid-out edition is rebuilt from it with `python build-guide.py`.
- A static page cannot restrict access. If the course is paid, that is a separate design.
