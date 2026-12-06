/**
 * STEEPING POST :: the ledger
 * Sheets, the daily mail budget, scrambled logs and the measured headroom.
 */

// Today's date in New York time, as 2026-12-11. Every daily counter is keyed by it.
const dayKey_ = (d) => Utilities.formatDate(d || new Date(), 'America/New_York', 'yyyy-MM-dd');
const DAY_MS = 864e5;

// A tab in one of the two files, created with its header row the first time it is asked for.
function tab_(fileId, name, header) {
  const ss = SpreadsheetApp.openById(fileId);
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(header);
    sh.setFrozenRows(1);
  }
  return sh;
}
const sealed_ = (name) => tab_(prop_('SEALED_SHEET_ID'), name, TABS[name.toLowerCase()]);
const publicTab_ = () => tab_(prop_('PUBLIC_SHEET_ID'), 'Public', TABS.public);

// ── The daily budget ────────────────────────────────────────────────────────
// budget_(stream) answers "may this stream send one more email today?" and, when yes, counts it.
// Every stream except sign-in stops while the account's remaining allowance is at or below the
// sign-in reserve, so a visitor at the door never waits for a letter to go out.
function budget_(stream) {
  const remaining = MailApp.getRemainingDailyQuota();
  if (remaining <= 0) return false;
  if (stream !== 'auth' && remaining <= SIGN_IN_RESERVE) return false;
  if (!(stream in STREAM_CAPS) || used_(stream) >= STREAM_CAPS[stream]) return false;
  const key = 'USED_' + stream + '_' + dayKey_();
  PROPS.setProperty(key, String(used_(stream) + 1));
  return true;
}
const used_ = (stream, day) => Number(PROPS.getProperty('USED_' + stream + '_' + (day || dayKey_())) || 0);

// Daily counters older than the headroom window are removed each morning.
function forgetOldCounters_() {
  const oldest = dayKey_(new Date(Date.now() - (HEADROOM_WINDOW_DAYS + 1) * DAY_MS));
  Object.keys(PROPS.getProperties())
    .filter((k) => /^(USED_\w+|SEATS_OPENED)_\d{4}-\d{2}-\d{2}$/.test(k) && k.slice(-10) < oldest)
    .forEach((k) => PROPS.deleteProperty(k));
}

// ── Scrambled addresses ─────────────────────────────────────────────────────
// Logs and Seats keep a scrambled form of each address: the same address always scrambles
// the same way, so we can count and recognise it, but the address cannot be read back from it.
const scramble_ = (email) => Utilities.base64EncodeWebSafe(
  Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(email).trim().toLowerCase() + prop_('LOG_SALT'))
).slice(0, 16);

function logSend_(stream, email) {
  sealed_('Log').appendRow([new Date(), stream, scramble_(email)]);
}

// ── Measured headroom (Build Plan §4.3) ─────────────────────────────────────
// Each morning, yesterday's unused letter slots join a 14-day record. Seats open only from
// this measured room, so every seat the Line offers is one the post office can truly carry.
function recordHeadroom_() {
  const yesterday = dayKey_(new Date(Date.now() - DAY_MS));
  if (PROPS.getProperty('HEADROOM_RECORDED') === yesterday) return;
  const unused = JSON.parse(PROPS.getProperty('UNUSED_LETTER_SLOTS_14D') || '[]');
  unused.push(Math.max(0, STREAM_CAPS.letter - used_('letter', yesterday)));
  PROPS.setProperty('UNUSED_LETTER_SLOTS_14D', JSON.stringify(unused.slice(-HEADROOM_WINDOW_DAYS)));
  PROPS.setProperty('HEADROOM_RECORDED', yesterday);
}

// The average number of letter slots left unused per day. Before any day has been recorded,
// nothing has been sent, so the whole letter allowance counts as unused.
function averageHeadroom_() {
  const unused = JSON.parse(PROPS.getProperty('UNUSED_LETTER_SLOTS_14D') || '[]');
  return unused.length ? unused.reduce((a, b) => a + b, 0) / unused.length : STREAM_CAPS.letter;
}

// How many seats the measured room allows us to open today (at most 5, the invitation budget).
function seatsToOpenToday_() {
  const carryable = averageHeadroom_() / LETTERS_PER_SEAT_PER_DAY;
  return Math.min(Math.floor(carryable / SEATS_GROWTH_DIVISOR), STREAM_CAPS.invite);
}
