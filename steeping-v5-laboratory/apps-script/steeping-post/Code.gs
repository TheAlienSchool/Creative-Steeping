/**
 * STEEPING POST :: the post office
 * CREÅTIVE STEEPING :: Build Plan §4 (architecture, budget, the Line) and §5.3 (letters)
 *
 * Steeping Post sends Creative Steeping's mail from its own Google account:
 *   - letters a visitor sends home to themselves, or to a later self (5, 15, 22 or 90 days)
 *   - invitations from the Line, when a seat opens
 *   - sign-in emails, once sign-in moves here (after December 10, plan §6.8)
 *
 * Nobody reaches this script directly. Every request comes from the guard (the Supabase Edge
 * Functions `post` and `post-signin-hook`), which confirms who is asking and signs the request
 * with POST_SECRET. The script checks that signature before it does anything.
 *
 * Setup, triggers and testing: README.md in this folder.
 */

// ── Requests from the guard ─────────────────────────────────────────────────

function doPost(e) {
  try {
    const env = JSON.parse(e.postData.contents);
    if (!verify_(env)) return json_({ ok: false });
    const d = JSON.parse(env.payload);
    if (!firstTimeSeen_(d.nonce)) return json_({ ok: false });

    // Sign-in and health reports go first and quickly: a visitor at the door never waits
    // behind letters or the morning post. They touch only their own counters.
    if (d.stream === 'auth') return json_(sendSignIn_(d));
    if (d.stream === 'health' && d.kind === 'fallback') return json_(recordFallback_());

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) return json_({ ok: false, reason: 'busy' });
    try { return json_(route_(d)); } finally { lock.releaseLock(); }
  } catch (err) {
    console.error('doPost: ' + (err && err.name)); // the name only, so no address reaches the logs
    return json_({ ok: false, reason: 'error' });
  }
}

// Each request from the guard carries a random nonce; a copy replayed within six minutes is refused.
function firstTimeSeen_(nonce) {
  if (!nonce || typeof nonce !== 'string') return false;
  const cache = CacheService.getScriptCache();
  if (cache.get('N_' + nonce)) return false;
  cache.put('N_' + nonce, '1', 360);
  return true;
}

function route_(d) {
  if (d.stream === 'letter' && d.kind === 'home') return sendHomeLetter_(d);
  if (d.stream === 'letter' && d.kind === 'later') return sealLetter_(d);
  if (d.stream === 'line' && d.kind === 'status') return lineStatus_(d.to);
  if (d.stream === 'line' && d.kind === 'join') return joinLine_(d.to);
  if (d.stream === 'line' && d.kind === 'take') return takeSeat_(d.to);
  if (d.stream === 'line' && d.kind === 'leave') return leave_(d.to);
  return { ok: false };
}

// The guard's signature: HMAC-SHA256 of "ts.payload" with POST_SECRET, a five-minute window,
// and a compare that takes the same time whether the first or the last character differs.
function verify_(env) {
  if (!env || !env.ts || !env.sig || typeof env.payload !== 'string') return false;
  if (!(Math.abs(Date.now() - Number(env.ts)) <= 5 * 60e3)) return false; // also refuses a ts that is not a number
  const mac = Utilities.base64Encode(Utilities.computeHmacSha256Signature(env.ts + '.' + env.payload, prop_('POST_SECRET')));
  const sig = String(env.sig);
  if (mac.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < mac.length; i++) diff |= mac.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff === 0;
}

// The site may read the Line's public numbers (no addresses): /exec?view=line
// The numbers are cached for five minutes, so many visitors asking at once cost one read of the Sheet.
function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.view === 'line') {
      const cache = CacheService.getScriptCache();
      const hit = cache.get('PUBLIC_NUMBERS');
      if (hit) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
      const text = JSON.stringify(publicNumbers_());
      cache.put('PUBLIC_NUMBERS', text, 300);
      return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.JSON);
    }
    return json_({ ok: true, service: 'Steeping Post' });
  } catch (err) {
    return json_({ ok: false });
  }
}

const json_ = (o) => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);

// ── Letters (plan §5.3) ─────────────────────────────────────────────────────

// A letter home goes out now. If today's post is full, it waits in the Sealed file and goes
// out tomorrow morning, first in line; its words are deleted the moment it is sent.
function sendHomeLetter_(d) {
  const body = cleanBody_(d.body);
  if (!body) return { ok: false };
  if (!isSeated_(d.to)) return { ok: false, reason: 'line', line: lineStatus_(d.to) };
  if (!withinVisitorLimit_(d.to)) return { ok: false, reason: 'rest' };
  if (budget_('letter')) {
    MailApp.sendEmail({ to: d.to, subject: 'Your words from today, sent home', htmlBody: homeLetterHtml_(body, steepName_(d.steep)), name: SENDER_NAME, replyTo: REPLY_TO });
    logSend_('letter', d.to);
    return { ok: true, sent: true };
  }
  sealed_('Letters').appendRow([Utilities.getUuid(), d.to, new Date(), body, new Date(), steepName_(d.steep)]);
  return { ok: true, sent: false, deliverOn: dayKey_(new Date(Date.now() + DAY_MS)) };
}

// A letter to a later self waits in the Sealed file until its ready date.
function sealLetter_(d) {
  const days = Number(d.days);
  const body = cleanBody_(d.body);
  if (LETTER_DAYS.indexOf(days) === -1 || !body) return { ok: false };
  if (!isSeated_(d.to)) return { ok: false, reason: 'line', line: lineStatus_(d.to) };
  if (!withinVisitorLimit_(d.to)) return { ok: false, reason: 'rest' };
  const readyOn = new Date(Date.now() + days * DAY_MS);
  sealed_('Letters').appendRow([Utilities.getUuid(), d.to, readyOn, body, new Date(), steepName_(d.steep)]);
  return { ok: true, deliverOn: dayKey_(readyOn) };
}

// Each morning: send every letter whose ready date has arrived, oldest first, while the day's
// letter budget lasts. The rest wait for tomorrow. A sent letter's row is deleted.
function deliverReadyLetters_() {
  const sh = sealed_('Letters');
  const rows = sh.getDataRange().getValues();
  const now = new Date();
  const ready = [];
  for (let r = 1; r < rows.length; r++) if (new Date(rows[r][2]) <= now) ready.push(r);
  ready.sort((a, b) => new Date(rows[a][2]) - new Date(rows[b][2]));

  // Sent rows are deleted even if a later send fails, so no letter goes out twice
  // and no letter's words stay after it has arrived.
  const sent = [];
  try {
    for (const r of ready) {
      if (!budget_('letter')) break;
      const [, to, , body, setOn, steep] = rows[r];
      MailApp.sendEmail({ to, subject: 'Your letter to yourself has arrived', htmlBody: laterLetterHtml_(body, setOn, steep), name: SENDER_NAME, replyTo: REPLY_TO });
      sent.push(r);
      logSend_('letter', to);
    }
  } finally {
    sent.sort((a, b) => b - a).forEach((r) => sh.deleteRow(r + 1));
  }
  return sent.length;
}

const cleanBody_ = (b) => String(b || '').trim().slice(0, LETTER_MAX_CHARS);
const steepName_ = (s) => (STEEPS.indexOf(s) === -1 ? '' : s);

function withinVisitorLimit_(email) {
  const cache = CacheService.getScriptCache();
  const key = 'L_' + scramble_(email);
  const n = Number(cache.get(key) || 0);
  if (n >= LETTERS_PER_VISITOR) return false;
  cache.put(key, String(n + 1), 21600); // six hours
  return true;
}

// ── The Line (plan §4.3) ────────────────────────────────────────────────────
// The Line is ordered by the date each person joined. A row holds the address, dates and status.

function lineRows_() {
  const sh = sealed_('Line');
  const rows = sh.getDataRange().getValues();
  const list = [];
  for (let r = 1; r < rows.length; r++) {
    list.push({ row: r + 1, id: rows[r][0], email: String(rows[r][1]).toLowerCase(), joined: new Date(rows[r][2]),
      invited: rows[r][3], expires: rows[r][4], status: rows[r][5], lapses: Number(rows[r][6] || 0) });
  }
  list.sort((a, b) => a.joined - b.joined);
  return { sh, list };
}

function seatOf_(email) {
  const v = scramble_(email);
  const rows = sealed_('Seats').getDataRange().getValues();
  for (let r = 1; r < rows.length; r++) if (rows[r][0] === v) return { row: r + 1, seat: rows[r][1], waited: rows[r][3] };
  return null;
}
const isSeated_ = (email) => !!seatOf_(email);

// What the visitor sees: their seat, or their place in the Line and an honest estimate.
function lineStatus_(email) {
  const seat = seatOf_(email);
  if (seat) return { ok: true, seated: true, seat: seat.seat, waitedDays: seat.waited };
  const { list } = lineRows_();
  const waiting = list.filter((x) => x.status === 'waiting');
  const me = list.find((x) => x.email === String(email).toLowerCase());
  if (!me) return { ok: true, seated: false, inLine: false, waiting: waiting.length, seatsOpenToday: seatsLeftToday_() };
  if (me.status === 'invited' && new Date(me.expires) >= new Date()) return { ok: true, seated: false, inLine: true, invited: true, expires: dayKey_(new Date(me.expires)) };
  if (me.status === 'invited') return { ok: true, seated: false, inLine: true, lapsed: true }; // moves to the end of the Line at 7am
  const place = waiting.indexOf(me) + 1;
  return { ok: true, seated: false, inLine: true, place, joined: dayKey_(me.joined), estimateDays: estimateDays_(place) };
}

// Join: seated visitors stay seated; someone already in the Line keeps their place. When nobody
// is waiting and today still has an open seat, the visitor is seated at once, with no email.
function joinLine_(email) {
  const status = lineStatus_(email);
  if (status.seated || status.inLine) return status;
  if (status.waiting === 0 && seatsLeftToday_() > 0) {
    seat_(email, new Date());
    PROPS.setProperty('SEATS_OPENED_' + dayKey_(), String(seatsOpenedToday_() + 1));
    return lineStatus_(email);
  }
  sealed_('Line').appendRow([Utilities.getUuid(), String(email).toLowerCase(), new Date(), '', '', 'waiting', 0]);
  refreshPublic_();
  return lineStatus_(email);
}

// Take a seat from an invitation, while it is still held.
function takeSeat_(email) {
  const { sh, list } = lineRows_();
  const me = list.find((x) => x.email === String(email).toLowerCase());
  if (!me || me.status !== 'invited' || new Date(me.expires) < new Date()) return lineStatus_(email);
  seat_(email, me.joined);
  sh.deleteRow(me.row);
  refreshPublic_();
  return lineStatus_(email);
}

// Leave: the visitor's Line row or seat is deleted. Letters already waiting still arrive.
function leave_(email) {
  const { sh, list } = lineRows_();
  const me = list.find((x) => x.email === String(email).toLowerCase());
  if (me) sh.deleteRow(me.row);
  const seat = seatOf_(email);
  if (seat) sealed_('Seats').deleteRow(seat.row);
  refreshPublic_();
  return { ok: true, left: true };
}

function seat_(email, joined) {
  const n = Number(PROPS.getProperty('SEAT_COUNTER') || 0) + 1;
  PROPS.setProperty('SEAT_COUNTER', String(n));
  const waited = Math.max(0, Math.round((Date.now() - new Date(joined)) / DAY_MS));
  sealed_('Seats').appendRow([scramble_(email), n, new Date(), waited]);
}

const seatsOpenedToday_ = () => Number(PROPS.getProperty('SEATS_OPENED_' + dayKey_()) || 0);
const seatsLeftToday_ = () => Math.max(0, Number(PROPS.getProperty('SEATS_TODAY') || 0) - seatsOpenedToday_());

// Morning: measure the room, let lapsed invitations pass on, and invite the next people.
// An invitation not taken within 3 days moves its person to the end of the Line once;
// a second lapse removes the row (they are welcome to join again any time).
function openSeats_() {
  const toOpen = seatsToOpenToday_();
  PROPS.setProperty('SEATS_TODAY', String(toOpen));
  const { sh, list } = lineRows_();
  const now = new Date();

  const remove = [];
  list.filter((x) => x.status === 'invited' && new Date(x.expires) < now).forEach((x) => {
    if (x.lapses >= 1) { remove.push(x.row); return; }
    sh.getRange(x.row, 3, 1, 5).setValues([[now, '', '', 'waiting', 1]]);
    x.joined = now; x.status = 'waiting';
  });

  let opened = 0;
  const waiting = list.filter((x) => x.status === 'waiting' && remove.indexOf(x.row) === -1).sort((a, b) => a.joined - b.joined);
  for (const x of waiting) {
    if (opened >= toOpen || !budget_('invite')) break;
    const expires = new Date(Date.now() + SEAT_HOLD_DAYS * DAY_MS);
    MailApp.sendEmail({ to: x.email, subject: 'Your seat at Steeping Post is ready', htmlBody: invitationHtml_(x.joined, expires), name: SENDER_NAME, replyTo: REPLY_TO });
    logSend_('invite', x.email);
    sh.getRange(x.row, 4, 1, 3).setValues([[now, expires, 'invited']]);
    opened++;
  }
  PROPS.setProperty('SEATS_OPENED_' + dayKey_(), String(opened));
  remove.sort((a, b) => b - a).forEach((r) => sh.deleteRow(r));
  return opened;
}

// An honest estimate: places ahead, divided by the seats actually opened per day over the last
// two weeks. With no seats opened yet, there is no honest number, so we say so (null).
function estimateDays_(place) {
  const rows = sealed_('Health').getDataRange().getValues().slice(1).slice(-HEADROOM_WINDOW_DAYS);
  const perDay = rows.length ? rows.reduce((a, r) => a + Number(r[3] || 0), 0) / rows.length : 0;
  return perDay > 0 ? Math.ceil(place / perDay) : null;
}

function averageWait_() {
  const rows = sealed_('Seats').getDataRange().getValues().slice(1).slice(-30);
  return rows.length ? Math.round(rows.reduce((a, r) => a + Number(r[3] || 0), 0) / rows.length) : null; // no seats yet: no number
}

// ── Sign-in (plan §6.8, switched on after December 10) ──────────────────────

function sendSignIn_(d) {
  if (!budget_('auth')) return { ok: false, reason: 'quota' };
  MailApp.sendEmail({ to: d.to, subject: signInSubject_(d.action), htmlBody: signInHtml_(d.code, d.link, d.action), name: SENDER_NAME, replyTo: REPLY_TO });
  logSend_('auth', d.to);
  return { ok: true };
}

// The guard reports each time sign-in went out through Resend instead. Three in an hour tells the steward.
function recordFallback_() {
  const day = 'USED_fallback_' + dayKey_();
  PROPS.setProperty(day, String(Number(PROPS.getProperty(day) || 0) + 1));
  const cache = CacheService.getScriptCache();
  const hour = 'FB_' + Utilities.formatDate(new Date(), 'America/New_York', 'yyyyMMddHH');
  const n = Number(cache.get(hour) || 0) + 1;
  cache.put(hour, String(n), 3600);
  if (n === FALLBACK_ALERT_PER_HOUR) {
    MailApp.sendEmail({ to: prop_('STEWARD_EMAIL'), subject: 'Steeping Post: sign-in is using the backup sender', htmlBody: stewardHtml_(
      'Sign-in emails went out through Resend ' + n + ' times in the last hour, because Steeping Post did not answer in time or its daily allowance ran out. Visitors are still getting in. Please open the Log and Health tabs in the Sealed Sheet today.'), name: SENDER_NAME });
  }
  return { ok: true };
}

// ── The morning post: one trigger at 7am New York time ──────────────────────

function morningPost() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000); // visitors' requests wait a moment while the morning post runs
  try { morningPostLocked_(); } finally { lock.releaseLock(); }
  clearSentFolder_();
}

function morningPostLocked_() {
  recordHeadroom_();
  forgetOldCounters_();
  const lettersSent = deliverReadyLetters_();
  const opened = openSeats_();
  const yesterday = dayKey_(new Date(Date.now() - DAY_MS));
  const { list } = lineRows_();
  sealed_('Health').appendRow([dayKey_(), list.filter((x) => x.status === 'waiting').length, averageWait_() || 0, opened,
    lettersSent, Number(PROPS.getProperty('USED_fallback_' + yesterday) || 0)]);
  refreshPublic_();
  checkWait_();
}

// Gmail keeps a copy of every sent email. Each morning, copies older than a day go to the trash,
// which Gmail empties after 30 days, so a letter's words and a sign-in link do not stay on.
function clearSentFolder_() {
  GmailApp.search('in:sent older_than:1d', 0, 100).forEach((t) => t.moveToTrash());
}

// When the average wait stays above 14 days for a week, it is time to widen the door.
function checkWait_() {
  const rows = sealed_('Health').getDataRange().getValues().slice(1).slice(-WAIT_ALERT_RUN);
  if (rows.length < WAIT_ALERT_RUN || rows.some((r) => Number(r[2]) <= WAIT_ALERT_DAYS)) return;
  const last = PROPS.getProperty('WAIT_ALERT_SENT');
  if (last && Date.now() - Number(last) < 7 * DAY_MS) return;
  MailApp.sendEmail({ to: prop_('STEWARD_EMAIL'), subject: 'Steeping Post: the wait for a seat has been long for a week', htmlBody: stewardHtml_(
    'For ' + WAIT_ALERT_RUN + ' mornings the average wait for a seat has been more than ' + WAIT_ALERT_DAYS + ' days. ' +
    'Visitors see the real wait on the site. It may be time to add capacity, for example a paid Resend plan or a Google Workspace sender. The Health tab has the numbers.'), name: SENDER_NAME });
  PROPS.setProperty('WAIT_ALERT_SENT', String(Date.now()));
}

// The Public file holds only numbers: how many are waiting, the average wait, seats filled.
function publicNumbers_() {
  const { list } = lineRows_();
  return { ok: true, waiting: list.filter((x) => x.status === 'waiting').length, averageWaitDays: averageWait_(),
    seatsFilled: Number(PROPS.getProperty('SEAT_COUNTER') || 0), seatsOpenToday: seatsLeftToday_() };
}
function refreshPublic_() {
  const n = publicNumbers_();
  const sh = publicTab_();
  sh.getRange(2, 1, 1, 4).setValues([[new Date(), n.waiting, n.averageWaitDays, n.seatsFilled]]);
}

// ── Setup and tests (run from the editor) ───────────────────────────────────

// Run once: checks the Script Properties, creates every tab, and installs the 7am trigger.
function setup() {
  ['POST_SECRET', 'LOG_SALT', 'SEALED_SHEET_ID', 'PUBLIC_SHEET_ID', 'STEWARD_EMAIL'].forEach(prop_);
  ['Letters', 'Line', 'Seats', 'Log', 'Health'].forEach(sealed_);
  refreshPublic_();
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'morningPost').forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('morningPost').timeBased().atHour(7).everyDays(1).inTimezone('America/New_York').create();
  console.log('Steeping Post is set up. Mail left today on this account: ' + MailApp.getRemainingDailyQuota());
}

// Run from the editor to check the pieces. Sends two emails, both to STEWARD_EMAIL.
// The first run seats you at Steeping Post, so the first seat is the host's, and you keep it.
function testAll() {
  const me = prop_('STEWARD_EMAIL');
  const sign = (payload, ts) => Utilities.base64Encode(Utilities.computeHmacSha256Signature(ts + '.' + payload, prop_('POST_SECRET')));
  const ts = String(Date.now());
  const payload = JSON.stringify({ stream: 'line', kind: 'status', to: me });
  const check = (name, ok) => console.log((ok ? 'PASS  ' : 'FAIL  ') + name);

  check('a signed request is accepted', verify_({ ts, payload, sig: sign(payload, ts) }));
  check('a forged request is refused', !verify_({ ts, payload, sig: sign(payload + 'x', ts) }));
  const old = String(Date.now() - 10 * 60e3);
  check('a stale request is refused', !verify_({ ts: old, payload, sig: sign(payload, old) }));

  if (!isSeated_(me)) seat_(me, new Date());
  check('a seated visitor can send a letter home', sendHomeLetter_({ to: me, body: 'A test letter home from testAll().', steep: 'Essence' }).ok);
  sealed_('Letters').appendRow([Utilities.getUuid(), me, new Date(Date.now() - 60e3), 'A test letter to a later self from testAll().', new Date(Date.now() - 15 * DAY_MS), 'Labyrinth']);
  const before = sealed_('Letters').getLastRow();
  deliverReadyLetters_();
  check('a ready letter is delivered and its row deleted', sealed_('Letters').getLastRow() < before);
  check('you hold a seat', isSeated_(me));
  console.log('Public numbers: ' + JSON.stringify(publicNumbers_()));
}
