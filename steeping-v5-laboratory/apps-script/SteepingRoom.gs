/**
 * THE STEEPING ROOM :: steeper codes and personal room links
 * CREÅTIVE STEEPING :: Open Steeps, December 3–10, 2026
 *
 * Add this as a NEW file in the Apps Script project bound to "Open Steeps · Registrations".
 * Your existing registration code stays as it is. This file only adds.
 *
 * What it does
 *   1. Gives every registered steeper a private steeper code, written to a new
 *      "Steeper code" column, and records it in Supabase (open_steeps_steepers).
 *      Supabase keeps only a keyed fingerprint of the email, never the address.
 *   2. Emails each steeper a personal link: creativesteeping.com/steep?s=CODE
 *      The room keeps the code in their browser, removes it from the address bar,
 *      and logs each day they steep, ready for rewards when they join the platform.
 *   3. Every ten minutes, new registrations get a code and, once you switch it on,
 *      their room link. Nothing to change in your registration code.
 *   4. One hour before each steep (11:30 am ET), each steeper who chose that day
 *      receives a short reminder with the Meet link and their room link.
 *   5. An "Attendance" tab fills itself from the room: who steeped which day,
 *      for how long, and how deep their cup went.
 *
 * Updating from the first version: paste this whole file over the old one and save.
 * The ten-minute sync already installed picks up the new work on its next run.
 * Run sendReminderPreview() to see today's reminder in your own inbox.
 *
 * One-time setup (about three minutes)
 *   A. Project Settings (gear icon) → Script Properties → Add property:
 *        SUPABASE_SERVICE_KEY = the secret key from Supabase
 *        (Supabase → steeperverse-ledger → Project Settings → API Keys → Secret keys,
 *         or the legacy service_role key). Keep it here only.
 *   B. Run setupSteepingRoom() once and approve the permissions Google shows.
 *      It adds the two columns, gives the 15 current steepers their codes,
 *      and installs the ten-minute sync. It sends no email.
 *   C. Run sendRoomLinkPreview(). One email arrives in your own inbox, built
 *      from the first registration. Read it, open the link.
 *   D. When /steep is live on creativesteeping.com, run sendRoomLinksNow().
 *      Every steeper receives their link once, and new registrations receive
 *      theirs automatically from then on.
 */

const ROOM = {
  SHEET: 'Registrations',
  SUPABASE_URL: 'https://xrryuzvfwuedzxdoknwi.supabase.co',
  ROOM_URL: 'https://creativesteeping.com/steep',
  FROM_NAME: 'KzA :: Creative Steeping',
  MEET_URL: 'https://meet.google.com/jjo-rcbt-mpy',
  REMIND_FROM: '11:25', REMIND_UNTIL: '12:25',          // Eastern time window for the one-hour reminder
  COL_REMIND: 'Reminders sent',
  ATTENDANCE: 'Attendance',
  COL_CODE: 'Steeper code',
  COL_SENT: 'Room link sent',
  // the update after the live week (December 2026): Room, Workbook, survey
  REFLECT_URL: 'https://creativesteeping.com/opensteeps/reflect',
  ART_URL: 'https://creativesteeping.com/opensteeps/eight-teas.jpg',
  COL_UPDATE: 'Update sent',
  LEDGER: 'Research and Enhancement Ledger',
  DAYS: [
    ['Thu, Dec 3', '2026-12-03', '01', 'Essence of My Being'],
    ['Fri, Dec 4', '2026-12-04', '02', 'Mosaic of Experience'],
    ['Sat, Dec 5', '2026-12-05', '03', 'Summits of Aspiration'],
    ['Sun, Dec 6', '2026-12-06', '04', 'Mirror of Self-Perception'],
    ['Mon, Dec 7', '2026-12-07', '05', 'Labyrinth of Challenges'],
    ['Tue, Dec 8', '2026-12-08', '06', 'Conclave of Voices'],
    ['Wed, Dec 9', '2026-12-09', '07', 'Crown Jewels of Individuality'],
    ['Thu, Dec 10', '2026-12-10', '08', 'The Journey Forward'],
  ],
};

/* ------------------------------------------------------------------ setup */

function setupSteepingRoom() {
  serviceKey_();                                   // stops here, with a clear message, if the key is missing
  const sh = sheet_();
  ensureColumn_(sh, ROOM.COL_CODE);
  ensureColumn_(sh, ROOM.COL_SENT);
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'syncSteepingRoom')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('syncSteepingRoom').timeBased().everyMinutes(10).create();
  const n = assignCodes_();
  console.log(`Setup complete :: ${n} new steeper codes :: ten-minute sync installed :: room links are waiting for sendRoomLinksNow().`);
}

/* ------------------------------------------------------------------ the ten-minute sync */

function syncSteepingRoom() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;
  try {
    assignCodes_();
    const P = PropertiesService.getScriptProperties();
    if (P.getProperty('ROOM_AUTO_SEND') === 'on') sendPending_(false);
    if (P.getProperty('ROOM_REMINDERS') !== 'off') { try { sendHourReminders_(false); } catch (e) { console.warn('Reminders held :: ' + e.message); } }
    try { refreshAttendance(); } catch (e) { console.warn('Attendance held :: ' + e.message); }
    try { refreshReflections(); } catch (e) { console.warn('Ledger held :: ' + e.message); }
  } finally { lock.releaseLock(); }
}

/* ------------------------------------------------------------------ sending */

function sendRoomLinkPreview() {
  const rows = readRows_().filter(r => r.code);
  if (!rows.length) throw new Error('Run setupSteepingRoom() first, so codes exist.');
  const me = Session.getEffectiveUser().getEmail();
  const mail = buildEmail_(rows[0]);
  MailApp.sendEmail({ to: me, subject: '[Preview] ' + mail.subject, htmlBody: mail.html, body: mail.text, name: ROOM.FROM_NAME });
  console.log(`Preview sent to ${me}, built from ${rows[0].name}'s registration.`);
}

function sendRoomLinksNow() {
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    assignCodes_();
    const n = sendPending_(true);
    PropertiesService.getScriptProperties().setProperty('ROOM_AUTO_SEND', 'on');
    console.log(`${n} room links sent. New registrations now receive theirs within ten minutes.`);
  } finally { lock.releaseLock(); }
}

function pauseRoomLinks() {
  PropertiesService.getScriptProperties().setProperty('ROOM_AUTO_SEND', 'off');
  console.log('Automatic room links paused. Codes keep flowing to Supabase.');
}

function sendPending_(verbose) {
  const sh = sheet_(), sentCol = colIndex_(sh, ROOM.COL_SENT);
  let n = 0;
  const rows = readRows_(), done = new Set(rows.filter(r => r.sent && r.code).map(r => r.code));
  rows.forEach(r => {
    if (!r.code || r.sent || !r.email) return;
    if (done.has(r.code)) { sh.getRange(r.row, sentCol).setValue('Same steeper as an earlier row'); return; }   // one email per steeper, even after a second registration
    if (MailApp.getRemainingDailyQuota() < 2) { console.warn('Daily email quota reached; the rest send on the next run.'); return; }
    try {
      const mail = buildEmail_(r);
      MailApp.sendEmail({ to: r.email, subject: mail.subject, htmlBody: mail.html, body: mail.text, name: ROOM.FROM_NAME });
      sh.getRange(r.row, sentCol).setValue(new Date());
      done.add(r.code); n++;
      if (verbose) console.log(`Sent :: ${r.name}`);
    } catch (e) { console.warn(`Held for the next run :: ${r.name} :: ${e.message}`); }
  });
  return n;
}

/* ------------------------------------------------------------------ codes */

function assignCodes_() {
  const sh = sheet_(), codeCol = ensureColumn_(sh, ROOM.COL_CODE);
  ensureColumn_(sh, ROOM.COL_SENT);
  let n = 0;
  readRows_().forEach(r => {
    if (r.code || !r.email) return;
    try {
      const fresh = 'os' + Utilities.getUuid().replace(/-/g, '').slice(0, 14);
      const code = registerSteeper_(fresh, r.email);   // returns the existing code if this email registered before
      sh.getRange(r.row, codeCol).setValue(code);
      n++;
    } catch (e) { console.warn(`Code held for the next run :: ${r.name} :: ${e.message}`); }
  });
  return n;
}

function registerSteeper_(code, email) {
  const key = serviceKey_();
  const headers = { apikey: key };
  if (/^eyJ/.test(key)) headers.Authorization = 'Bearer ' + key;   // the legacy service_role key also travels as a bearer token
  const res = UrlFetchApp.fetch(ROOM.SUPABASE_URL + '/rest/v1/rpc/register_steeper', {
    method: 'post', contentType: 'application/json', headers,
    payload: JSON.stringify({ p_code: code, p_email: String(email).trim() }),
    muteHttpExceptions: true,
  });
  if (res.getResponseCode() !== 200) throw new Error(`Supabase ${res.getResponseCode()} :: ${res.getContentText().slice(0, 160)}`);
  return JSON.parse(res.getContentText());
}


/* ------------------------------------------------------------------ the one-hour reminder */

function todaysDay_() {
  const today = Utilities.formatDate(new Date(), 'America/New_York', 'yyyy-MM-dd');
  return ROOM.DAYS.find(d => d[1] === today) || null;
}

function sendHourReminders_(force) {
  const day = todaysDay_(); if (!day) return 0;
  const now = Utilities.formatDate(new Date(), 'America/New_York', 'HH:mm');
  if (!force && (now < ROOM.REMIND_FROM || now >= ROOM.REMIND_UNTIL)) return 0;
  const sh = sheet_(), col = ensureColumn_(sh, ROOM.COL_REMIND);
  const rows = readRows_(), done = new Set();
  let n = 0;
  rows.forEach(r => {
    if (!r.code || !r.days.includes(day[0])) return;
    const had = r.remind;
    if (had.split(',').map(x => x.trim()).includes(day[2]) || done.has(r.code)) return;
    if (MailApp.getRemainingDailyQuota() < 2) return;
    try {
      const m = buildReminder_(r, day);
      MailApp.sendEmail({ to: r.email, subject: m.subject, htmlBody: m.html, body: m.text, name: ROOM.FROM_NAME });
      sh.getRange(r.row, col).setValue(had ? had + ', ' + day[2] : day[2]);
      done.add(r.code); n++;
    } catch (e) { console.warn(`Reminder held :: ${r.name} :: ${e.message}`); }
  });
  if (n) console.log(`${n} reminders sent for Day ${day[2]}.`);
  return n;
}

function sendReminderPreview() {
  const day = todaysDay_() || ROOM.DAYS[2];
  const r = readRows_().find(x => x.code);
  if (!r) throw new Error('Run setupSteepingRoom() first, so codes exist.');
  const m = buildReminder_(r, day), me = Session.getEffectiveUser().getEmail();
  MailApp.sendEmail({ to: me, subject: '[Preview] ' + m.subject, htmlBody: m.html, body: m.text, name: ROOM.FROM_NAME });
  console.log(`Reminder preview for Day ${day[2]} sent to ${me}.`);
}

function pauseReminders() { PropertiesService.getScriptProperties().setProperty('ROOM_REMINDERS', 'off'); console.log('Reminders paused.'); }
function resumeReminders() { PropertiesService.getScriptProperties().setProperty('ROOM_REMINDERS', 'on'); console.log('Reminders on.'); }

function buildReminder_(r, day) {
  const link = `${ROOM.ROOM_URL}?s=${encodeURIComponent(r.code)}`;
  const first = String(r.name || '').trim().split(/\s+/)[0] || 'Steeper';
  const subject = `In one hour :: Day ${day[2]} :: ${day[3]}`;
  const text = [
    `Hi ${first},`, '',
    `Day ${day[2]} :: ${day[3]} begins at 12:30 pm ET, one hour from now.`, '',
    `Google Meet :: ${ROOM.MEET_URL}`,
    `Your Steeping Room :: ${link}`, '',
    'A cup of tea and a journal make good company for this one.', '',
    'Happy Steeping.', 'KzA',
  ].join('\n');
  const btn = (href, label, fill) => `<a href="${href}" style="display:inline-block;margin:0 10px 12px 0;${fill ? 'background:#B35A3C;color:#F7F6F2;' : 'border:1px solid #B35A3C;color:#8E4229;'}text-decoration:none;font:600 16px Arial,sans-serif;padding:14px 24px;border-radius:999px">${label}</a>`;
  const html = `
<div style="background:#ECEBE6;padding:32px 16px;font-family:'Atkinson Hyperlegible',Verdana,Arial,sans-serif;color:#0B0B0B">
 <div style="max-width:560px;margin:0 auto;background:#F7F6F2;border:1px solid #C9C7C0;border-radius:14px;padding:36px 32px">
  <p style="margin:0 0 22px;font:600 12px/1.4 Arial,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#B35A3C">In one hour :: Day ${day[2]}</p>
  <p style="margin:0 0 16px;font-size:20px;line-height:1.5">Hi ${first.replace(/</g, '&lt;')},</p>
  <p style="margin:0 0 26px;font-size:22px;line-height:1.45"><b>${day[3]}</b> begins at 12:30 pm ET.</p>
  <p style="margin:0 0 14px">${btn(ROOM.MEET_URL, 'Join on Google Meet', true)}${btn(link, 'Enter The Steeping Room', false)}</p>
  <p style="margin:8px 0 0;font-size:18px;line-height:1.55;color:#3A3A3C">A cup of tea and a journal make good company for this one.</p>
  <p style="margin:26px 0 0;font-size:18px;line-height:1.5">Happy Steeping.<br>KzA</p>
 </div>
</div>`;
  return { subject, text, html };
}

/* ------------------------------------------------------------------ the attendance tab */

function refreshAttendance() {
  const key = serviceKey_(), headers = { apikey: key };
  if (/^eyJ/.test(key)) headers.Authorization = 'Bearer ' + key;
  const res = UrlFetchApp.fetch(ROOM.SUPABASE_URL + '/rest/v1/steep_presence?select=code,day,minutes,peak_infusion,last_seen', { headers, muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error(`Supabase ${res.getResponseCode()}`);
  const pres = JSON.parse(res.getContentText());
  const byCode = {};
  pres.forEach(p => { (byCode[p.code] = byCode[p.code] || {})[p.day] = p; });
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  const seen = new Set(), out = [];
  readRows_().forEach(r => {
    if (!r.code || seen.has(r.code)) return; seen.add(r.code);
    const days = byCode[r.code] || {};
    const cells = ROOM.DAYS.map(d => { const p = days[d[2]]; return p ? `${Math.max(1, p.minutes)} min :: ${ROMAN[Math.max(0, Math.min(6, p.peak_infusion - 1))]}` : (r.days.includes(d[0]) ? 'chosen' : ''); });
    const last = Object.values(days).map(p => p.last_seen).sort().pop();
    out.push([r.name, Object.keys(days).length, ...cells, last ? new Date(last) : '']);
  });
  out.sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(ROOM.ATTENDANCE) || ss.insertSheet(ROOM.ATTENDANCE);
  const head = ['Steeper', 'Days steeped', ...ROOM.DAYS.map(d => `Day ${d[2]} :: ${d[0]}`), 'Last seen in the room'];
  sh.clearContents();
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
  if (out.length) { out.forEach(row => { row[0] = plain_(row[0]); }); sh.getRange(2, 1, out.length, head.length).setValues(out); }
  sh.getRange(out.length + 3, 1).setValue(`Updated ${Utilities.formatDate(new Date(), 'America/New_York', 'EEE MMM d, h:mm a')} ET :: "chosen" marks a registered day without a room visit :: minutes and the deepest infusion come from the room`);
  sh.setFrozenRows(1);
}

/* ------------------------------------------------------------------ the email */

function buildEmail_(r) {
  const link = `${ROOM.ROOM_URL}?s=${encodeURIComponent(r.code)}`;
  const first = String(r.name || '').trim().split(/\s+/)[0] || 'Steeper';
  const today = Utilities.formatDate(new Date(), 'America/New_York', 'yyyy-MM-dd');
  const ahead = ROOM.DAYS.filter(d => d[1] >= today && r.days.includes(d[0]));
  const next = ROOM.DAYS.find(d => d[1] >= today);
  const dayLines = ahead.length
    ? ahead.map(d => `Day ${d[2]} :: ${d[3]} :: ${d[0]}`)
    : (next ? [`Day ${next[2]} :: ${next[3]} :: ${next[0]}`] : []);
  const lead = ahead.length ? 'Your steeps ahead' : 'The next steep';
  const subject = 'Your room for Open Steeps :: The Steeping Room';

  const text = [
    `Hi ${first},`,
    '',
    'Your personal room for CREÅTIVE STEEPING :: Open Steeps is ready.',
    link,
    '',
    'This link opens The Steeping Room on your own screen while we steep together on Google Meet. Your cup keeps each day you steep, and on Day 08 your sky holds one star for each of them.',
    '',
    'Your words stay on your device. The room shares only a count of keystrokes with the room’s cup.',
    '',
    dayLines.length ? `${lead} :: 12:30–1:30 pm ET` : '',
    ...dayLines,
    '',
    'Å Discovery Worth Steeping In.',
    'Happy Steeping.',
    'KzA',
  ].join('\n');

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `
<div style="background:#ECEBE6;padding:32px 16px;font-family:'Atkinson Hyperlegible',Verdana,Arial,sans-serif;color:#0B0B0B">
 <div style="max-width:560px;margin:0 auto;background:#F7F6F2;border:1px solid #C9C7C0;border-radius:14px;padding:36px 32px">
  <p style="margin:0 0 22px;font:600 12px/1.4 Arial,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#B35A3C">CRE&Aring;TIVE STEEPING :: Open Steeps</p>
  <p style="margin:0 0 16px;font-size:20px;line-height:1.5">Hi ${esc(first)},</p>
  <p style="margin:0 0 26px;font-size:20px;line-height:1.5">Your personal room is ready.</p>
  <p style="margin:0 0 28px"><a href="${link}" style="display:inline-block;background:#B35A3C;color:#F7F6F2;text-decoration:none;font:600 17px Arial,sans-serif;letter-spacing:.04em;padding:16px 28px;border-radius:999px">Enter The Steeping Room &rarr;</a></p>
  <p style="margin:0 0 16px;font-size:18px;line-height:1.55;color:#3A3A3C">This link opens The Steeping Room on your own screen while we steep together on Google Meet. Your cup keeps each day you steep, and on Day 08 your sky holds one star for each of them.</p>
  <p style="margin:0 0 26px;font-size:18px;line-height:1.55;color:#3A3A3C">Your words stay on your device. The room shares only a count of keystrokes with the room&rsquo;s cup.</p>
  ${dayLines.length ? `<p style="margin:0 0 10px;font:600 12px Arial,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#B35A3C">${lead} :: 12:30&ndash;1:30 pm ET</p>
  ${dayLines.map(l => `<p style="margin:0;padding:10px 0;border-top:1px solid #C9C7C0;font-size:17px;line-height:1.4">${esc(l)}</p>`).join('')}` : ''}
  <p style="margin:30px 0 0;font-size:18px;line-height:1.5">&Aring; Discovery Worth Steeping In.<br>Happy Steeping.<br>KzA</p>
  <p style="margin:26px 0 0;font-size:13px;line-height:1.5;color:#9A9893">This link is yours alone. If the button misbehaves, paste this into your browser: ${esc(link)}</p>
 </div>
</div>`;
  return { subject, text, html };
}

/* ------------------------------------------------------------------ sheet helpers */

function sheet_() {
  const sh = SpreadsheetApp.getActive().getSheetByName(ROOM.SHEET);
  if (!sh) throw new Error(`No tab named "${ROOM.SHEET}".`);
  return sh;
}

// a heading the sheet stores as a date reads as "Thu Dec 03 2026 ..." to a script; label_ gives back the "Thu, Dec 3" the sheet shows
function label_(h) {
  if (h instanceof Date) return Utilities.formatDate(h, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'EEE, MMM d');
  return String(h).trim();
}

function headers_(sh) { return sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(label_); }

function colIndex_(sh, name) { const i = headers_(sh).indexOf(name); return i < 0 ? 0 : i + 1; }

function ensureColumn_(sh, name) {
  const found = colIndex_(sh, name); if (found) return found;
  const col = sh.getLastColumn() + 1;
  sh.getRange(1, col).setValue(name).setFontWeight('bold');
  return col;
}

function readRows_() {
  const sh = sheet_(), values = sh.getDataRange().getValues(), H = values[0].map(label_);
  if (!ROOM.DAYS.some(d => H.includes(d[0]))) console.warn('No day columns matched ' + ROOM.DAYS.map(d => d[0]).join(' | ') + ' :: chosen days, reminders and attendance marks will be empty.');
  const at = name => H.indexOf(name);
  const iName = at('Name'), iEmail = at('Email'), iCode = at(ROOM.COL_CODE), iSent = at(ROOM.COL_SENT), iRem = at(ROOM.COL_REMIND), iUpd = at(ROOM.COL_UPDATE);
  const truthy = v => v === true || (v !== false && String(v).trim() !== '' && !/^(false|no|0)$/i.test(String(v).trim()));
  return values.slice(1).map((v, k) => ({
    row: k + 2,
    name: iName >= 0 ? v[iName] : '',
    email: iEmail >= 0 ? String(v[iEmail]).trim() : '',
    code: iCode >= 0 ? String(v[iCode]).trim() : '',
    sent: iSent >= 0 ? v[iSent] : '',
    remind: iRem >= 0 ? String(v[iRem] || '') : '',
    update: iUpd >= 0 ? String(v[iUpd] || '') : '',
    days: ROOM.DAYS.map(d => d[0]).filter(label => at(label) >= 0 && truthy(v[at(label)])),
  })).filter(r => r.email);
}

function serviceKey_() {
  const k = PropertiesService.getScriptProperties().getProperty('SUPABASE_SERVICE_KEY');
  if (!k) throw new Error('Add the Script Property SUPABASE_SERVICE_KEY first (Project Settings → Script Properties).');
  return k.trim();
}


/* ------------------------------------------------------------------ the update after the live week :: Room, Workbook, survey */
/*
 * Before sending
 *   1. Upload the email-size Workbook to Drive and add its file id as the Script Property WORKBOOK_FILE_ID.
 *   2. Run sendUpdatePreview(). One email arrives in your own inbox, built from the first registration.
 *   3. When you have said yes, run sendUpdateNow(). It sends to up to ten Steepers each run, one email per
 *      steeper code, and marks "Update sent". Run it again for the next ten; it never sends twice to one code.
 */

function sendUpdatePreview() {
  const r = readRows_().find(x => x.code);
  if (!r) throw new Error('Run setupSteepingRoom() first, so codes exist.');
  const me = Session.getEffectiveUser().getEmail(), parts = updateParts_();
  const m = buildUpdate_(r);
  MailApp.sendEmail({ to: me, subject: '[Preview] ' + m.subject, htmlBody: m.html, body: m.text, name: ROOM.FROM_NAME,
    inlineImages: { art: parts.art }, attachments: parts.workbook ? [parts.workbook] : [] });
  console.log(`Preview sent to ${me}, built from ${r.name}'s registration.${parts.workbook ? '' : ' No Workbook attached: add WORKBOOK_FILE_ID first.'}`);
}

function sendUpdateNow(limit) {
  limit = limit || 10;
  const lock = LockService.getScriptLock(); lock.waitLock(30000);
  try {
    const parts = updateParts_();
    if (!parts.workbook) throw new Error('Add the Script Property WORKBOOK_FILE_ID (the email-size Workbook) before sending.');
    const sh = sheet_(), col = ensureColumn_(sh, ROOM.COL_UPDATE);
    const rows = readRows_(), done = new Set(rows.filter(r => r.code && r.update).map(r => r.code));
    let n = 0, held = 0;
    for (const r of rows) {
      if (n >= limit) break;
      if (!r.code || !r.email || r.update) continue;
      if (done.has(r.code)) { sh.getRange(r.row, col).setValue('Same steeper as an earlier row'); continue; }
      if (MailApp.getRemainingDailyQuota() < 2) { console.warn('Daily email quota reached; run again tomorrow.'); break; }
      const row = () => rowOfCode_(sh, r.code) || r.row;        // found again by code before each write, in case the sheet was sorted
      sh.getRange(row(), col).setValue('sending'); SpreadsheetApp.flush();   // marked first, so a stopped run never sends twice
      try {
        const m = buildUpdate_(r);
        MailApp.sendEmail({ to: r.email, subject: m.subject, htmlBody: m.html, body: m.text, name: ROOM.FROM_NAME,
          inlineImages: { art: parts.art }, attachments: [parts.workbook] });
      } catch (e) { sh.getRange(row(), col).setValue(''); held++; console.warn(`Held :: ${r.name} :: ${e.message}`); continue; }
      // sent: from here on the row is never cleared; if this write fails it stays "sending" and is never sent again
      done.add(r.code); n++;
      try { sh.getRange(row(), col).setValue(new Date()); } catch (e) { console.warn(`Sent to ${r.name}, date not written :: ${e.message}`); }
    }
    const left = readRows_().filter(r => r.code && r.email && !r.update).length;
    console.log(`${n} updates sent :: ${held} held :: ${left} rows still to send. A row marked "sending" stopped mid-run: check that inbox before clearing it.`);
  } finally { lock.releaseLock(); }
}

function updateParts_() {
  const res = UrlFetchApp.fetch(ROOM.ART_URL, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('The email picture did not load from ' + ROOM.ART_URL);
  const art = res.getBlob().setName('eight-teas.jpg');
  const id = PropertiesService.getScriptProperties().getProperty('WORKBOOK_FILE_ID');
  let workbook = null;
  if (id) {
    workbook = DriveApp.getFileById(id.trim()).getBlob().setName('CREATIVE STEEPING_The Workbook.pdf');
    if (workbook.getBytes().length > 8 * 1024 * 1024) throw new Error('The Workbook is over 8 MB. Use the email-size copy.');
  }
  return { art, workbook };
}

function buildUpdate_(r) {
  const room = `${ROOM.ROOM_URL}?s=${encodeURIComponent(r.code)}`;
  const reflect = `${ROOM.REFLECT_URL}?s=${encodeURIComponent(r.code)}`;
  const first = String(r.name || '').trim().split(/\s+/)[0] || 'Steeper';
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const subject = 'The Steeping Room remains available, and a gift for you';
  // Kamau's words are kept exactly as he wrote them
  const L = {
    thanks: 'Thank you for choosing to steep into 2027 with us. Even if you missed our sessions, your intentionality is valued and The Steeping Room remains available for your experience.',
    days: 'All eight days of the guided practice are there, in any order, at any hour.',
    gift: 'It is attached, a gift to carry the practice forward.',
    stayed: 'Five minutes of reflection of the value and challenges of your experience provide great insights for the many steepers to come into this practice. This link is connected to your registration and will point you directly to the survey.',
    share: 'I thank you for being willing to share.',
  };
  const text = [
    `Hi ${first},`, '',
    L.thanks, '',
    L.days, `Enter The Steeping Room :: ${room}`, '',
    'The Workbook is yours. ' + L.gift, '',
    'What stayed with you? ' + L.stayed, `Share what stayed :: ${reflect}`, '',
    L.share, '',
    'The Steeping Room is open.', 'Å Discovery Worth Steeping In.', 'Happy Steeping.', 'KzA',
  ].join('\n');
  const btn = (href, label) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 8px"><tr><td bgcolor="#8E4229" style="border-radius:999px"><a href="${href}" style="display:inline-block;padding:14px 26px;font:600 16px Arial,sans-serif;color:#F7F6F2;text-decoration:none;border-radius:999px">${label}</a></td></tr></table>
  <p style="margin:0 0 26px;font-size:14px;line-height:1.5;color:#3A3A3C">Or open: <a href="${href}" style="color:#8E4229;word-break:break-all">${esc(href)}</a></p>`;
  const P = s => `<p style="margin:0 0 18px;font-size:18px;line-height:1.6;color:#0B0B0B">${s}</p>`;
  const html = `<!DOCTYPE html><html lang="en"><head><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"></head>
<body style="margin:0;padding:0;background:#ECEBE6">
<div style="background:#ECEBE6;padding:28px 12px;font-family:'Atkinson Hyperlegible',Verdana,Arial,sans-serif;color:#0B0B0B">
 <div style="max-width:600px;margin:0 auto;background:#F7F6F2;border:1px solid #C9C7C0;border-radius:14px;overflow:hidden">
  <img src="cid:art" width="600" height="450" alt="Eight Teas, One Steam" style="display:block;width:100%;max-width:600px;height:auto;border:0;background:#ECEBE6">
  <div style="padding:30px 30px 34px">
   <p style="margin:0 0 20px;font:600 12px/1.4 Arial,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#8E4229">CRE&Aring;TIVE STEEPING :: Open Steeps</p>
   ${P(`Hi ${esc(first)},`)}
   ${P(esc(L.thanks))}
   ${P(esc(L.days))}
   ${btn(room, 'Enter The Steeping Room')}
   ${P(`<b>The Workbook is yours.</b> ${esc(L.gift)}`)}
   ${P(`<b>What stayed with you?</b> ${esc(L.stayed)}`)}
   ${btn(reflect, 'Share what stayed')}
   ${P(esc(L.share))}
   <p style="margin:26px 0 0;font-size:18px;line-height:1.6">The Steeping Room is open.<br>&Aring; Discovery Worth Steeping In.<br>Happy Steeping.<br>KzA</p>
   <p style="margin:26px 0 0;font-size:13px;line-height:1.5;color:#3A3A3C">These links are yours alone; they connect to your registration.</p>
  </div>
 </div>
</div></body></html>`;
  return { subject, text, html };
}

/* ------------------------------------------------------------------ the ledger tab :: survey answers, as plain text */

function refreshReflections() {
  const key = serviceKey_(), headers = { apikey: key };
  if (/^eyJ/.test(key)) headers.Authorization = 'Bearer ' + key;
  const res = UrlFetchApp.fetch(ROOM.SUPABASE_URL + '/rest/v1/reflections?select=*&order=updated_at.desc', { headers, muteHttpExceptions: true });
  if (res.getResponseCode() === 404) return;                     // the reflections table is not applied yet
  if (res.getResponseCode() !== 200) throw new Error(`Supabase ${res.getResponseCode()}`);
  const rows = JSON.parse(res.getContentText());
  const names = {}; readRows_().forEach(r => { if (r.code && !names[r.code]) names[r.code] = r.name; });
  const STEEPED = { live: 'Live on Google Meet', room: 'On my own in The Steeping Room', both: 'Both live and via The Steeping Room', full: 'Registered, days were full' };
  const AHEAD = { 'open-steeps': 'Another Open Steeps series', 'listeners-path': "Insights from The Listener's Path", kamau: 'Time and guidance with Kamau', room: 'Journeying with The Steeping Room' };
  const QUOTE = { private: 'Keep private', unnamed: 'Quote without name', named: 'Quote with name' };
  const tz = 'America/New_York', when = s => Utilities.formatDate(new Date(s), tz, 'yyyy-MM-dd HH:mm');
  const head = ['Received', 'From', 'How they steeped', 'Days', 'What they learned', 'Qualities that stayed', 'Helped and stood in the way', 'What can improve', 'Looking forward to', 'Would share', 'What makes this so', 'May quote'];
  const out = rows.map(x => [
    when(x.updated_at),
    x.code ? (names[x.code] || 'Registered Steeper') : (x.signature ? x.signature + ' (signed)' : 'Unnamed'),
    STEEPED[x.steeped] || '', (x.days || []).map(d => 'Day ' + d).join(', '),
    x.learned, x.qualities, x.arrival, x.improve,
    (x.ahead || []).map(a => AHEAD[a] || a).join(', '),
    { yes: 'Yes', perhaps: 'Perhaps', 'not-yet': 'Not yet' }[x.share] || '', x.share_why, QUOTE[x.quote] || '',
  ].map(plain_));
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(ROOM.LEDGER) || ss.insertSheet(ROOM.LEDGER);
  sh.clearContents();
  sh.getRange(1, 1, Math.max(2, out.length + 3), head.length).setNumberFormat('@');   // plain text: nothing typed can run as a formula
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
  if (out.length) sh.getRange(2, 1, out.length, head.length).setValues(out).setWrap(true).setVerticalAlignment('top');
  sh.getRange(out.length + 3, 1).setValue(`Updated ${Utilities.formatDate(new Date(), tz, 'EEE MMM d, h:mm a')} ET :: one row per registration (latest answers) and one per unnamed answer :: removal on request: see the end of supabase/migrations/20261211_open_steeps_reflections.sql`);
  sh.setFrozenRows(1);
}

function rowOfCode_(sh, code) {
  const c = colIndex_(sh, ROOM.COL_CODE); if (!c) return 0;
  const vals = sh.getRange(2, c, Math.max(1, sh.getLastRow() - 1), 1).getValues();
  const i = vals.findIndex(v => String(v[0]) === code);
  return i >= 0 ? i + 2 : 0;
}

// a value that starts like a formula is kept as text
function plain_(v) {
  const s = v == null ? '' : String(v);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}
