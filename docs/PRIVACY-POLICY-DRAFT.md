# Privacy Policy :: draft for review

**Status:** draft, December 5, 2026. Nothing here is live. The live text is in `steeping-v5-laboratory/src/App.jsx` (search `{/* PRIVACY POLICY */}`), dated January 2025.
**Built from:** a read of the code by Sam Okafor (QWP, privacy lens), the data map in `THE-STEEPING-ARC-BUILD-PLAN.md` §7, and the Steeping Post code waiting in `apps-script/steeping-post/`.
**Not legal advice.** This makes the policy true to the code. If Creative Steeping serves visitors in places with specific privacy laws (the EU and UK, California), a short review by someone qualified is worth it before publishing.

---

## Part 1 :: Decisions before publishing (for Kamau)

The current policy promises more privacy than the code keeps. Each item below can be resolved either by **changing the code** to match the promise or by **changing the words** to match the code. The draft in Part 2 is written for the recommendation in each row; brackets mark the sentences that change if you choose otherwise.

| # | What the code does today | Current policy says | Recommendation |
|---|---|---|---|
| 1 | When a signed-in visitor belongs to a Steeping Circle, the **full text of each Sage question** is saved to Supabase (`membrane_pings`) with their account id, where circle members can see it (`App.jsx` `handleAskSage`, `useSteepingCircles.jsx` `broadcastPing`). The code comment calls this anonymous; it is not. | Sage conversations "are never transmitted" | **Change the code**: send only the matched topic, never the question text. A one-line change; keeps the circle's sense of presence without carrying anyone's words. |
| 2 | For signed-in visitors above the Nomad tier, the Hexagong scratchpad autosaves **while they type**, along with time spent, keystroke count and ink-stroke count (`GuidedJourneyModule.jsx`, `steeping_ledgers`). | Only the scratchpad text is saved | **Change the words** (Part 2 says it plainly). The metrics serve the visitor's own dashboard. |
| 3 | There are **no passwords**: sign-in is by emailed link or code. | "secure password hash", "encrypted password" | Change the words. |
| 4 | Payments go through **Stripe's** page; Stripe holds card and billing details. We keep only the visitor's tier. | "We do not collect payment information" | Change the words: we never see the card; Stripe does. |
| 5 | Open Steeps registrations (name, email) live in a Google Sheet; reminders and room links go out by Gmail. Cohort applications (email and a written answer) go to Supabase and are copied into a Google Sheet. | "We do not collect your name"; email used "solely to authenticate" | Change the words. |
| 6 | The Steeping Room shares **keystroke counts** (never words) with the room's shared cup, on by default with a visible switch; counts are kept 30 days. A visitor who arrived by their personal room link also sends their steeper code and minutes present every 4 minutes. | Not mentioned | Change the words, and **set a retention** for presence rows (suggest: delete 90 days after the run ends). |
| 7 | No stated retention for: the Open Steeps Sheet, `steep_presence`, Seats and Health tabs (Steeping Post). | Not mentioned | Decide: suggest Open Steeps rows kept 1 year then deleted; Seats kept while the visitor holds the seat; Health keeps counts only, so it can stay. |
| 8 | Account deletion: whether every table removes a visitor's rows when the account is deleted is **not verifiable from the repo** (no migrations for several tables). The Open Steeps code link survives deletion (`on delete set null`) with its email fingerprint. | "deleting your account removes it entirely" | Verify the foreign keys in Supabase before promising; Part 2 promises deletion on request within 30 days, which is true regardless. |

**Two code issues found on the way (not privacy wording, worth a ticket each):**
- `supabase/functions/create-checkout-session` trusts the `user_id` in the request body. A visitor could start a checkout that upgrades someone else's profile (they would pay for it, but it should be tied to the session).
- `supabase/functions/stripe-webhook` reads `session.line_items`, which Stripe does not include in the event by default, so the tier may always fall back to the default.

---

## Part 2 :: The policy, in Creative Steeping's voice

> Written to `docs/WAYFINDING-LANGUAGE.md`: plain words first, "we", no contractions, and every section ends with what you can do.

### Privacy Policy
*Effective [date of publishing] · creativesteeping.com*

### In short
Your practice is yours. Most of what you do here stays on your own device. Some things leave it, only when they need to: to sign you in, to keep your writing safe in your account, to send you letters you ask for, and to let a room of people steep together. This page names each one, where it goes, and how long it stays.

### What stays on your device
Your browser keeps most of your practice in its own storage on your device: how many times you have visited, your practice archive and steep scores, your Sage exchanges, drawings you make in the vessels, your reading lens choice, your timers and sound settings, and the Steeping Room's record of the days you joined.

We do not receive any of this. Clearing your browser's storage for creativesteeping.com removes it.

### What leaves your device, and why

**Signing in.** You sign in with your email address. We send you a link and a six-digit code; there is no password. Your address is kept by Supabase, the service that runs our accounts and database.

**Your writing in the vessels.** If you are signed in with a membership above Nomad, what you write in a vessel's writing space is saved to your account as you type, so it is waiting when you return. With it we save how long you spent, how many keys you pressed, and how many ink strokes you made, so your dashboard can show your practice back to you. Only your own signed-in session can read these.

**Steeping Circles.** If you join a Circle, the members see moments of presence from one another: that someone opened a vessel, or asked the Sage about a theme. [We share the theme only, never the words of your question.] [*If decision 1 goes the other way:* The words of your Sage questions are shared with your Circle while you are a member.]

**The Steeping Room and its shared cup.** In the Steeping Room, each key you press while writing adds to the room's shared cup, so everyone can see the room steeping together. Only the count of key presses is shared, never your words, and the counts are deleted after 30 days. The switch beside the writing pad turns sharing off. If you came in through your personal room link, the room also notes which days you steeped and for how long, so we can honor attendance.

**Open Steeps registration.** When you register for Open Steeps, your name and email are kept in a Google Sheet so we can send your room link and a reminder before each steep. We keep a scrambled form of your address, not the address itself, in our database. [Registrations are deleted one year after the run.]

**The Open Steeps survey.** If you answer the survey at creativesteeping.com/opensteeps/reflect, your answers go to our private research and enhancement ledger: a table in our database and a tab in the Open Steeps Google Sheet, where Kamau reads them. If you came by your emailed link and choose "Me", your answers are joined to your registration; choose "unnamed" and the link is never sent. You choose whether Kamau may quote you, and with or without your name. Until you press Send, your answers stay on your device. Write to thoughts@thealienschool.com and we remove them. [Survey answers are kept for one year after the run, unless you agreed to be quoted.]

**Applying to a cohort.** When you apply to a cohort, your email and your written answer are saved and copied to a Google Sheet so we can read and reply to them.

**Payments.** Payment happens on Stripe's secure page. Stripe receives your card and billing details; we never see them. We keep only the membership you chose.

**Steeping Post** (opening soon). Steeping Post is our own post office. It sends letters you write to yourself, and it keeps a short waiting list, called the Line, when the day's post is full.
- A letter you send home goes out at once, or the next morning if the day's post is full. Its words are deleted as soon as it is sent.
- A letter to a later self waits until the day you chose (5, 15, 22 or 90 days), then is sent and deleted.
- While you are in the Line, we keep your email address, the day you joined, and your place. Leave the Line at any time and your row is deleted.
- When you hold a seat, we keep a scrambled form of your address, your seat number and the day you were seated.
- Our record of sent mail holds only a scrambled form of each address, the kind of email, and the time.
- Until a letter is sent, it is kept with your email address so it can reach you. Leaving the Line or your seat does not cancel letters already waiting; ask us and we delete them.
- Gmail keeps a copy of each sent email. Each morning, copies older than a day are moved to the trash, which empties after 30 days.
- These records live in a Google Sheet that is shared with nobody.

### Who helps us
We use a small number of services, each only for its task:
- **Supabase** (supabase.com): accounts, sign-in and our database.
- **Vercel** (vercel.com): hosts the site. Like any web host, it keeps standard request logs (IP address, browser type, time).
- **Stripe** (stripe.com): payments.
- **Google** (Sheets, Gmail, Calendar, Meet): Open Steeps registrations and reminders, Steeping Post's letters, and the session calendar.
- **Resend** (resend.com): a backup sender for sign-in emails, used only when our own post office cannot send in time.

We do not run advertising, tracking pixels or third-party analytics, and we never sell or rent anything about you.

### How long we keep things
| What | Kept for |
|---|---|
| Your practice on your device | Until you clear it |
| Your account and saved writing | Until you delete your account or ask us to |
| Shared cup counts | 30 days |
| A letter's words | Until the letter is sent; Gmail's sent copy, at most 31 days |
| Your place in the Line | Until you are seated or leave |
| Open Steeps registration | [One year after the run] |
| Open Steeps survey answers | [One year after the run; quoted lines as long as they are quoted] |
| Records of sent mail | Scrambled addresses only |

### Your choices
- Turn off sharing in the Steeping Room with the switch beside the writing pad.
- Clear your device's practice through your browser's settings for creativesteeping.com.
- Ask us to see, correct or delete anything we hold about you, including your account, your saved writing, your Open Steeps registration, your place in the Line and your seat. We answer within 30 days.

### Contact
Write to thoughts@thealienschool.com with any privacy question or request.
THE ÅLIËN SCÖÕL for Creative Thinking

---

## Part 3 :: Publishing it

When you have settled Part 1:
1. Claude makes the code change for decision 1 (if chosen) and the retention jobs for decisions 6 and 7.
2. Jordan Blake reads the final text against the language standard; Sam Okafor checks every sentence against the code once more.
3. The panel in `App.jsx` takes the new sections. It opens from the footer, the menu, and `creativesteeping.com/privacy`.
4. Steeping Post's emails already link to `/privacy` in their footer.
