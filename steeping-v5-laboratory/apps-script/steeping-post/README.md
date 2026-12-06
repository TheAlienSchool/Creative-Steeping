# Steeping Post :: the morning walkthrough

Steeping Post is Creative Steeping's post office: a Google Apps Script, running from its own Gmail account, that sends letters a visitor writes to themselves, keeps the Line (the waiting list for a seat), and later sends sign-in emails. The design is in `docs/THE-STEEPING-ARC-BUILD-PLAN.md` §4 and §5.3; what to prepare beforehand is in `docs/STEEPING-POST-PREPARATION.md`.

**Nothing here touches the live site.** The site does not call Steeping Post until Phase 3 adds the letter buttons, and sign-in keeps using Supabase's own email until we switch on the sign-in email hook (Supabase's setting that hands sign-in emails to us) after December 10.

## What is in this folder

| File | What it holds |
|---|---|
| `Config.gs` | Every number you may want to adjust: the daily budget per stream, letter waiting times, the seat hold, the alert thresholds. |
| `Ledger.gs` | The Sheets, the daily budget, scrambled addresses, and the measured headroom that opens seats. |
| `Code.gs` | Requests from the guard, letters, the Line, the morning post, `setup()` and `testAll()`. |
| `Mail.gs` | The emails themselves: letter home, letter to a later self, invitation, sign-in, steward note. |
| `appsscript.json` | Time zone (New York), permissions, and web app settings. |
| `.clasp.json.example` | Copy to `.clasp.json` and paste the script ID (step 4). `.clasp.json` stays on your machine. |

The guard (the two Supabase functions that check each request before it reaches the script) lives in `supabase/functions/post` (letters and the Line, for signed-in visitors) and `supabase/functions/post-signin-hook` (sign-in, after December 10), sharing `supabase/functions/_shared/steeping-post.ts`. Its tests run with `npm test`.

## The walkthrough

Signed in to the **Steeping Post Gmail account** in your browser for every step.

### 1. Two Sheets (5 min)
At [sheets.google.com](https://sheets.google.com), create two blank spreadsheets:
- **Steeping Post · Sealed**: share it with nobody.
- **Steeping Post · Public**: also private for now; the site reads its numbers through the script, not the Sheet.

From each address bar, copy the ID: the long part between `/d/` and `/edit`. Keep both IDs for step 3. You do not need to create tabs or columns: `setup()` makes them.

### 2. The Apps Script project (2 min)
At [script.google.com](https://script.google.com) → **New project**. Rename it **Steeping Post**. Then **Project Settings** (gear icon) → copy the **Script ID**.

### 3. Script Properties (5 min)
Still in **Project Settings** → **Script Properties** → **Add script property**, five times:

| Property | Value |
|---|---|
| `POST_SECRET` | a new random value (PowerShell command below). Keep this window open: the same value goes to Supabase in step 8. |
| `LOG_SALT` | a second, different random value |
| `SEALED_SHEET_ID` | the Sealed Sheet's ID |
| `PUBLIC_SHEET_ID` | the Public Sheet's ID |
| `STEWARD_EMAIL` | your own address, for health notes |

```powershell
[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }) -as [byte[]])
```

### 4. Send the code with clasp (Claude runs it, you sign in) (10 min)
Claude copies `.clasp.json.example` to `.clasp.json` with your Script ID, then runs:

```powershell
npx @google/clasp login
```

A Google sign-in opens: choose the **Steeping Post** account and allow. Then:

```powershell
npx @google/clasp push
```

Back in the editor, refresh: the four `.gs` files appear.

### 5. Run `setup()` and approve (5 min)
In the editor, choose `setup` in the function menu → **Run**. Google shows *"Google has not verified this app"*, because it is your own private script: **Advanced → Go to Steeping Post (unsafe) → Allow**. This is Google's standard wording for your own private script. It asks to manage your spreadsheets, send email as you, run on a schedule, and manage your Gmail. The Gmail permission is used for one thing: each morning, copies of sent mail older than a day move to the trash, so no letter's words or sign-in link stay in the Sent folder.

`setup()` checks the five properties, makes the tabs (Letters, Line, Seats, Log, Health in Sealed; Public in Public), and installs **one** daily trigger: `morningPost` at 7am New York time. That one trigger does the morning in order: records how many letters yesterday's allowance left unused, delivers ready letters, opens seats, writes the Health row, and checks the wait.

### 6. Run `testAll()` (5 min)
Choose `testAll` → **Run**. The log shows PASS lines for: a signed request accepted, a forged one refused, a stale one refused, a letter home sent, a ready letter delivered and deleted, and your seat. Two letters arrive in your inbox. Read them as a visitor would.

The first run seats you: **Seat 1 is the host's**, and you keep it.

### 7. Deploy as a web app (5 min)
**Deploy → New deployment →** type **Web app**. *Execute as:* **Me**. *Who has access:* **Anyone**. **Deploy**, then copy the **Web app URL** (it ends in `/exec`).

"Anyone" is safe here: the script refuses every request that is not signed with `POST_SECRET`, and the only thing it shows unsigned is the Line's public numbers (`/exec?view=line`): how many are waiting, the average wait, seats filled. No addresses.

### 8. Supabase secrets (5 min)
Supabase → steeperverse-ledger → **Edge Functions → Secrets** → add:

| Secret | Value |
|---|---|
| `STEEPING_POST_URL` | the Web app URL from step 7 |
| `STEEPING_POST_SECRET` | the same value as `POST_SECRET` |
| `RESEND_API_KEY` | from Resend (for the sign-in backup, after December 10) |

### 9. Deploy the guard (Claude) (5 min)
Claude deploys `post` and `post-signin-hook`. Neither does anything until something calls it: `post` waits for Phase 3's buttons, and `post-signin-hook` waits for the Send Email Hook (after December 10).

### 10. One real round trip (10 min)
Together: a signed request from the guard to the script, with your session, asking for your Line status (`{ "stream": "line", "kind": "status" }`). It answers `seated: true, seat: 1`.

## When something needs adjusting

- **Numbers** (budget, seat hold, alerts): change `Config.gs`, then `npx @google/clasp push`. The web app picks up pushed code only after **Deploy → Manage deployments → Edit → Version: New version**.
- **A secret is exposed**: make a new value, put it in both `POST_SECRET` and `STEEPING_POST_SECRET` within the same few minutes.
- **Keep `LOG_SALT` as it is.** Seats are recognised by the scrambled address, so a new salt would forget every seat. Change it only together with clearing the Seats tab, and tell seated visitors first.
- **Before switching on the sign-in hook (after December 10)**: turn on CAPTCHA in Supabase → Authentication → Attack Protection, so nobody can use the sign-in form to send floods of mail under our name. Keep Supabase's email change setting off until the site offers it.
- **The Health tab** has one row per morning: people waiting, average wait, seats opened, letters delivered, sign-in fallbacks.

## Decisions written into the code (yours to change)

1. **A lapsed invitation** moves its person to the end of the Line once. A second lapse removes their row; they are welcome to join again at any time. Nobody is emailed about a lapse.
2. **Opening seats before there is history.** On the first mornings nothing has been sent yet, so the full letter allowance counts as unused, and up to 5 seats open each day. After that, seats open only from the measured room of the last 14 days.
3. **The wait estimate is left blank** until seats have actually opened: with no history there is no honest number, and the site says so.
4. **A letter home on a full day** waits in the Sealed file and goes out first the next morning, rather than being refused. Its words are deleted when it is sent.
5. **At most 3 letters from one address within six hours.**
6. **Visitors choose a waiting time** (5, 15, 22 or 90 days) and the script sets the date, rather than the site sending a date. This is a small change from the plan's sketch, made so nobody can set a letter for an arbitrary day.
