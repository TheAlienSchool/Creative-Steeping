# The Steeping Room after December 10

Written December 10, 2026; section 10 added after Kamau's second round. Branch: `claude/steeping-room-self-guided`. **Status, December 11:** sections 1 to 10 were merged to `main` on December 10 and are live at `creativesteeping.com/steep`. The offerings table is not applied, and offerings stay off. Section 11 is not live until it is merged.

## 1. What changed, in plain words

The room at `creativesteeping.com/steep` is one page with two modes.

| | Guided (live Open Steep week) | Self-guided (always on) |
|---|---|---|
| Dates, times, Google Meet, Register | Shown | Not shown |
| Days | Marked Today, Steeped, Tomorrow by date | All open, any order. A card says "Opened" when this device has opened that day |
| Observation frames | "Raise hand" in Google Meet | The offering |
| Active Pause | Inside each day | Inside each day, and on its own at `/steep?pause` or `/steep/pause` |
| Steeper code sent to the database | Yes, for attendance | No |
| Shared cup keystroke count | Sent, with the existing off switch | Same |

Guided mode keeps its dates, links and flow. What a visitor will notice there: a "Bowls" slider in the reading view, and on Day 04 the new research wording, its citation and the line before mirror gazing (section 8). The sound engine changed in both modes (section 5).

## 2. How the room chooses a mode

The block `WEEKS`, near the top of the script in `steeping-v5-laboratory/public/steep/index.html`, lists each live week. The room is guided from `guidedFrom` through the end of the last day, New York time. At midnight it becomes self-guided by itself. A page already open stays as it was until reloaded.

| Address ending | What it does |
|---|---|
| `?room=self` or `?room=guided` | Chooses the mode by hand, for preview |
| `?date=2026-12-11` | Previews the room as it will be on that date |
| `?week=2026-12` | Chooses a week, including an unlisted one |
| `?pause` or `?pause&day=04` | Opens the Active Pause on its own, with that day's question |
| `?mode=read#/d03` | Opens the reading view at Day 03 (good for course links) |

## 3. Running a future Open Steep week

1. In `WEEKS`, copy the December block and add it after the last one. Set `id`, `guidedFrom` (the day the room should start showing the week), eight `days`, `start`, `end`, `register`, and `meet` (leave blank to keep the link in email only, because the page is public). Set `pauseOnHome: true`.
2. Update by hand what the block does not cover:
   - "Live from the Gamelatron Studio" on the Day 03 and Day 04 arrival slides.
   - The three dated lines on the Day 08 invitation slide (December 11, December 12, January 11). Each one leaves the page after its date; add the new ones and their dates in `dropPastEvents`.
   - Presenter notes that mention December.
3. In `steeping-v5-laboratory/apps-script/SteepingRoom.gs`, update `ROOM.DAYS` and `ROOM.MEET_URL`, push the script, then run `setupSteepingRoom()`. Check the registration sheet for the new week, because the "Room link sent" and "Reminders sent" columns still hold December's marks.
4. Decide about the shared cup. Its eight rows keep adding up across weeks. To start empty, save a copy first, then run in the Supabase SQL editor: `delete from public.pour_log; update public.room_cup set pours = 0, depth = 0, writers = 0;` This deletes the December counts for good.
5. Attendance (`steep_presence`) records the day number, not the week. Export December's attendance before a second week, or a returning Steeper's days will mix.
6. Preview with `?date=` set inside the new week, and again with a date after it.

I tested the block with an invented March 2027 week in the browser: dates, times, meeting button and register link followed it.

## 4. What you need to do by hand

**Today, December 10 (the last live session has ended)**

1. Listen once with headphones: type quickly with Bowls and Volume at full, then at zero. Then review, commit, merge to `main` and let Vercel deploy. The room stays guided until midnight New York time and becomes self-guided by itself.
2. In the Apps Script editor, run `pauseRoomLinks()`. Otherwise a new registration still receives the live-week email. The reminders stop by themselves after today.
3. **Registration form:** `creativesteeping.com/opensteeps` shows a registration app whose code is not in this repository. Close the form to new answers, or replace its text with: "The live week is complete. The Steeping Room is open at creativesteeping.com/steep." I did not change or delete anything there.

**When you choose**

4. The ten-minute `syncSteepingRoom` trigger keeps running (codes and attendance). To stop it, delete it on the Apps Script Triggers page.
5. **The source of the room.** The page appears to be built from a file that is not in this repository (it carries a build stamp, and no builder is here). If you build it again from that source, today's changes will be lost. Either add these changes to that source, or make this file the source. This already happened once: the December 4 sound tune-up (commits `48e3887` and `79be35f`) was overwritten that evening (commit `9537031`). It is restored here, and could be lost the same way again.

## 5. Bowls and sound

**Why the slider did not hold:** scenes and "Follow frames" replaced your Bowls setting; the reading view (the phone view) had no Bowls control; echoes already sounding continued after the slider moved; a compressor after the slider evened out its changes.

**Now:** keystrokes have their own channel, and the Bowls control is the last step in it, after the echoes and the limiter. Scenes adjust around your setting and never replace it. Measured by rendering the sound silently in the browser (level of the keystrokes alone, in dB; lower is quieter):

| Bowls setting | Live page before | Now |
|---|---|---|
| 0 | -116.6 (silent) | -120.4 (silent) |
| 0.25, 0.5, 1.0, 1.5 (fast typing) | -21.0, -15.4, -12.9, -12.1 | -24.2, -18.1, -12.1, -8.6 |
| Lowered to 0 just after typing, next second | -23.3 (still ringing) | -110.9 (silent) |
| 0, then a scene applied | -15.6 (sound returned) | -119.4 (silent) |

The chime that ends an Active Pause stays outside the Bowls control, so a silent keyboard still hears the pause end. Mute and Volume silence it.

### The December 4 tune-up, restored

| Restored | What it does |
|---|---|
| Rumble filter at 26 Hz, then a peak limiter at -4 dB with its hidden volume lift cancelled | Replaces the compressor that pumped |
| Soft ceiling at -0.3 dB below full scale | Bends overshoots in place of clipping |
| Room echo of 5.5 seconds that darkens and fades out fully | The old one was cut off while still audible |
| Tape echo with soft saturation, feedback 0.55, gentle wow | Pitch wobble falls from about 43 cents to about 3 (calculated) |
| Seamless ocean and wind loops; breathing that follows each level | No loop click; the drone is silent at depth zero |
| Bowl strikes that start and end at true zero, and soften as many ring together | No clicks; dense typing stays controlled |
| Summits and Labyrinth pitches on the scale | As tuned on December 4 |
| Sound wakes again after a phone locks | As tuned on December 4 |

**Kept from later work:** the mixing desk, the heartbeat, the always-present soundscape and its levels, the space control, and Meet tune with its own compression.

**Left out, and why**

- **The December 4 loudness.** That version was about 9 dB quieter than the page you have presented with since. I kept today's loudness (normal typing: -17.4 before this restore, -17.9 after). For the quieter level, set `DESK_LIFT` to `1` in `index.html`.
- **A limit of 96 sounding voices.** This page never had it. It belongs to the portal's sound engine, which still has it.
- **The vapor sweep change (`085439c`).** Portal only; the room has no vapor sweep.

**One difference from December 4:** keystrokes and soundscape each have their own limiter, so that Bowls can come last. The shared ceiling catches their sum. At Bowls 1.5, full volume, space at maximum and very fast typing, the peak is -0.3 dB, no sample clips, and about 4 samples in 100 are gently shaped by the ceiling.

## 6. The offering

**Before this change,** the raised hand sent nothing. It asked people to press Raise hand in Google Meet.

**Now, in self-guided mode:** "Sitting is a complete way to be here" comes first. Then two optional boxes (an observation from practice, an inquiry from journey), an optional name or email, and an unticked box that lets you quote the words without a name. No steeper code or identity is attached.

**Until you switch it on:** words are saved on the device only. The Steeper can copy them, or open an email to `thoughts@thealienschool.com` (set by `offeringsEmail` in `CONFIG`). Please confirm that address.

**To switch on collection**

1. Read `steeping-v5-laboratory/supabase/migrations/20261210_steeping_room_offerings.sql`. It has not been run anywhere, including a test database.
2. Run it in the Supabase SQL editor.
3. Test: `select public.make_offering('01', 'test offering', '');` should answer `received`. Then delete that row.
4. In `index.html`, in `CONFIG.features`, change `"offerings": false` to `true`. Deploy.
5. Send one offering from the live page and find it in the `offerings` table.
6. Read the table on a day you choose each week. Nothing notifies you.

**Who can read it:** you, and anyone with database administrator access or the service key. The page says "Kamau reads them there", never "only Kamau". Supabase keeps ordinary request records, including internet addresses. Removal on request is a one-line command at the end of the SQL file.

**Spam:** words only (web addresses are refused), length limits, repeated words kept once, a hidden trap field, 30 an hour and 150 a day for the whole room. A determined script could fill that allowance and block others for the day. If that happens, add a human check (Cloudflare Turnstile through an Edge Function).

## 7. Guided and self-guided: the options

| Option | Good for | Cost |
|---|---|---|
| A. One page, mode by date (built) | One source for the workbook; nothing to remember on the last day | Each week needs the small hand edits in section 3 |
| B. Two pages (`/steep` and a frozen live copy) | Freedom to design each | Every correction made twice; they drift apart |
| C. Self-guided only; hold live weeks entirely in Meet | Simplest | Loses the dated room, reminders and attendance |

**Recommendation: A.**

**Following along with an online course**

- Simplest, available now: the course lesson links to `?room=self&mode=read#/d03` or `?pause&day=03`. The course platform holds the dates and your teaching. The room holds the practice. `?room=self` keeps the link self-guided even during a live week.
- A paced group you teach live: add a week block with `listed: false` and share `?week=id`. Only people with the link see its dates. The page is public, so treat this as quiet, not private.
- Later, if a course runs for weeks: add "save my pages to a file". Some browsers clear a site's stored data after a quiet stretch.

## 8. Decisions for you

1. **Offering collection:** switch on, or stay with copy and email? Recommend switching on after you have read the SQL.
2. **The Workbook:** self-guided mode no longer says "Join three or more and The Workbook is yours", because there is nothing to count. If self-guided Steepers should receive it, say how.
3. **Registration:** recommend closing the form and pointing to the room.
4. **Shared cup in self-guided mode:** recommend keeping it, with the existing "Keeping my count here" switch.
5. **Loudness:** keep today's level, or return to the quieter December 4 level (section 5).

**Day 04, done as you ruled**

- The science card now reads: "...showed measurable gains in health and wellbeing. Averaged across 146 studies the gain is small, and it is real: fertile ground to explore on your own page (Frattaroli, 2006)." The full citation is in the sources slide and the reading view. The verbatim quote and the workbook text are unchanged. The study figures were checked on PubMed (146 randomized studies, average effect r = .075).
- A boxed line, "Before you begin", now sits above the mirror gazing exercise in both modes and the reading view: "Keep the room well lit. Stop whenever you like; looking away is part of the practice. If looking becomes distressing, stop, and write without the mirror."

## 9. What was and was not checked

**Checked in the desktop app's browser, with database writes stubbed or turned off:** guided before and at 11:59 pm December 10, self-guided at 12:00 am (clock faked); the address overrides; every slide in both modes with the built-in self-check (189 frames, no layout problems); the sound by silent rendering, plus a live engine run at zero volume with scenes and Meet tune; the offering with the keyboard, and its sent, offline, link and full answers (network faked); the standalone pause from start to "Pause complete"; a day's pause; the reading view and the pause at phone width (375 pixels, buttons at least 44 pixels tall); the presenter console in both modes; no console errors.

**Not checked:** listening by ear; a real phone, Safari or iOS; a screen reader; reduced-motion settings; touch swipes; the email and copy buttons with real text; the SQL; the `/steep/pause` address, which needs Vercel; Apps Script; animations in a visible window (the test browser was hidden).

## 10. After the second round of rulings

**`/steep` itself did not change in this round.** What the Reflecting Pool work now offers the Room, for you to choose:

| Offer | Where in the Room | Note |
|---|---|---|
| Support lines beyond one country | Day 04 "Before you begin" box and the offering screen | Suggested: "If something heavy rises, pause and reach for someone you trust. In the United States and Canada you can call or text 988; in the United Kingdom and Ireland, 116 123; elsewhere, findahelpline.com." Recommended, since mirror gazing can distress |
| Title marks (◇ ♪ ▷, no quotation marks) | Science cards, sources slide, reading view | Verbatim study quotes keep their quotation marks |
| Glossary windows | Practice words in the frames and reading view | Build once in `/mirror`, then share |
| Points of Awareness | Not proposed for the Room yet | The Room's cup already counts key presses; two counts on one page would blur |

The support lines were read on December 10, 2026. Recheck them before each live week.

## 11. Support lines (December 11)

Kamau asked for the support line wherever it safeguards someone's experience. It now stands in these places, in both modes:

| Place | What appears |
|---|---|
| Day 04, mirror gazing (slide and reading view) | Added inside "Before you begin" |
| Day 05, before obstacles are written down (slide and reading view) | A new "Choose gently" box, then the support lines |
| The offering screen | "An offering is not a crisis line", then the support lines |
| The Active Pause on its own | Under the note beneath the writing page |
| End of the reading view | "Care and support" |

The words: "If something heavy rises, pause and reach for someone you trust. In the United States and Canada you can call or text 988. In the United Kingdom and Ireland you can call 116 123. Anywhere else, findahelpline.com lists free helplines. In immediate danger, call your local emergency number."

* The numbers were read on their own pages December 11, 2026. Recheck them before each live week.
* Everything except the offering and pause lines is added by one block in the page, `paintCare()`, with the words in `SUPPORT`. **This page has no builder in this repository: carry that block into its source before the next rebuild, or the lines will be lost.**
* The build stamp is now `20261211-support-lines`, so you can tell which page is live.
* Checked locally: the page's own self-check passed all 189 frames in both modes, with no console errors; the new lines were viewed on a wide screen and a phone width.


## 12. After the live week: survey, manual and update email (December 11)

Kamau asked for one package for the 21 registrants. Built on branch `claude/open-steeps-reflect`; nothing is live until he says yes.

| Piece | Where | What it does |
|---|---|---|
| The survey, *Your Shape in Steam* | `public/opensteeps/reflect/index.html` | Nine questions over the night window; the steam gathers as the Steeper goes and settles into a picture they may keep. Drafts stay on the device. |
| Its database door | `supabase/migrations/20261211_open_steeps_reflections.sql` | A closed `reflections` table and `make_reflection()`. One row per steeper code (latest answers win); unnamed answers carry no code. Not yet applied. |
| The instruction manual | `public/opensteeps/index.html` | What is CREÅTIVE STEEPING, the science of steeping, from steam to practice, how to steep, Steep with Kamau (Polychart), onward links. |
| Registration, asleep | `public/opensteeps/register.html` | The old registration page, `noindex`. To wake it for a new week: copy it back over `index.html` (or point the `/opensteeps` rewrite at it) once the Apps Script registration app has its new dates. |
| The Room's link | `public/steep/index.html` | "Tell Kamau what stayed with you" on Day 08's Onward slide and at the end of the reading view. No steeper code travels with it. Build stamp `20261211-reflect-link`. Carried into the Room's source, the claude.ai artifact "The Steeping Room :: Open Steeps", on December 11: the whole live page was published there, so it also holds the December 10 and 11 changes. |
| Short address and QR | `vercel.json`, `docs/open-steeps-reflect/` | `creativesteeping.com/with-kamau` redirects to the booking section; QR in SVG and PNG, terracotta on bone, decoded and checked. |
| The update email | `apps-script/SteepingRoom.gs` | `sendUpdatePreview()` to your own inbox, then `sendUpdateNow()` ten at a time, one email per code, with the *Eight Teas, One Steam* picture inline and the Workbook attached. |
| The ledger tab | `apps-script/SteepingRoom.gs` | `refreshReflections()` fills "Research and Enhancement Ledger" each sync, as plain text so nothing typed can run as a formula. |

**Repair made on the way:** the script read day headings with `String(h)`. A heading the sheet stores as a date reads as a full date to a script, so no day matched "Thu, Dec 3" and reminders and attendance marks stayed empty. `label_()` now reads a date heading the way the sheet shows it, and the script warns in its log when no day column matches.

**Before sending the email**
1. Upload `TheBackstory/CREATIVE STEEPING_The Workbook (email size).pdf` (5.6 MB; all 31 pages checked against the 10.8 MB original, text identical) to Drive.
2. In the Apps Script project: Project Settings :: Script Properties :: add `WORKBOOK_FILE_ID` with that file's id.
3. Paste the new `SteepingRoom.gs`, run `pauseRoomLinks()`, close the registration form.
4. Run `sendUpdatePreview()` and read it in Gmail, light and dark.
5. On Kamau's yes, run `sendUpdateNow()` until no rows are left.
