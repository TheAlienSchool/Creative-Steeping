/**
 * STEEPING POST :: settings
 * CREÅTIVE STEEPING :: Build Plan §4 and §5.3
 *
 * Everything you may want to adjust lives in this file. Secrets and sheet IDs are not
 * written here: they live in Project Settings → Script Properties (see README.md).
 */

// ── Script Properties (set by hand, never committed) ────────────────────────
//   POST_SECRET      the shared secret, same value as STEEPING_POST_SECRET in Supabase
//   LOG_SALT         a second random value, used only to scramble addresses in logs
//   SEALED_SHEET_ID  "Steeping Post · Sealed": addresses, waiting letters, the Line. Shared with nobody.
//   PUBLIC_SHEET_ID  "Steeping Post · Public": only what the site displays
//   STEWARD_EMAIL    where health alerts go (your own address)
const PROPS = PropertiesService.getScriptProperties();
const prop_ = (name) => {
  const v = PROPS.getProperty(name);
  if (!v) throw new Error('Script Property missing: ' + name + '. See README.md, step 3.');
  return v;
};

// ── How the mail reads ──────────────────────────────────────────────────────
const SENDER_NAME = 'Creative Steeping';
const REPLY_TO = 'connect@thealienschool.com';
const SITE = 'https://creativesteeping.com';

// ── The daily mail budget (Build Plan §4.2) ─────────────────────────────────
// A free Gmail account can send to about 100 people a day. Sign-in keeps a reserve
// that no other stream may touch; every other stream has its own ceiling.
const SIGN_IN_RESERVE = 30;
const STREAM_CAPS = {
  auth: 100,   // limited only by the account itself; the guard falls back to Resend when it runs out
  letter: 30,  // letters home and letters to a later self
  rhythm: 25,  // Open Steeps reminders (a later phase)
  notes: 10,   // Steeping Notes releases and confirmations (a later phase)
  invite: 5,   // invitations from the Line
};

// ── Letters ─────────────────────────────────────────────────────────────────
const LETTER_DAYS = [5, 15, 22, 90];       // the waiting times a visitor can choose
const LETTER_MAX_CHARS = 6000;
const LETTERS_PER_VISITOR = 3;             // at most 3 letters from one address within six hours, so one address cannot use the day's post

// ── The Line (Build Plan §4.3) ──────────────────────────────────────────────
const SEAT_HOLD_DAYS = 3;                  // how long an invitation stays open
const LETTERS_PER_SEAT_PER_DAY = 0.25;     // a seated visitor sends about one letter every 4 days
const SEATS_GROWTH_DIVISOR = 7;            // open a seventh of the measured room each morning, so growth stays gentle
const HEADROOM_WINDOW_DAYS = 14;           // headroom is measured over the last 14 days
const WAIT_ALERT_DAYS = 14;                // tell the steward when the average wait passes this...
const WAIT_ALERT_RUN = 7;                  // ...for this many mornings in a row
const FALLBACK_ALERT_PER_HOUR = 3;         // tell the steward when sign-in falls back this often in an hour

// The seven steeps, so a letter can say where it was written.
const STEEPS = ['Essence', 'Mosaic', 'Summits', 'Mirror', 'Labyrinth', 'Conclave', 'Crown Jewels'];

// ── Sheet tabs and their columns ────────────────────────────────────────────
// The Sealed file holds people; the Public file holds only numbers the site may show.
const TABS = {
  letters: ['Id', 'To', 'Ready on', 'Body', 'Set on', 'Steep'],
  line:    ['Id', 'Email', 'Joined', 'Invited', 'Expires', 'Status', 'Lapses'],
  seats:   ['Visitor', 'Seat', 'Seated', 'Waited days'],
  log:     ['When', 'Stream', 'Visitor'],
  health:  ['Day', 'Waiting', 'Average wait (days)', 'Seats opened', 'Letters delivered', 'Sign-in fallbacks'],
  public:  ['Updated', 'Waiting', 'Average wait (days)', 'Seats filled'],
};
