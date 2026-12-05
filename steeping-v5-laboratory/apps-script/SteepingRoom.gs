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
  COL_CODE: 'Steeper code',
  COL_SENT: 'Room link sent',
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
    if (PropertiesService.getScriptProperties().getProperty('ROOM_AUTO_SEND') === 'on') sendPending_(false);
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

function headers_(sh) { return sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(h => String(h).trim()); }

function colIndex_(sh, name) { const i = headers_(sh).indexOf(name); return i < 0 ? 0 : i + 1; }

function ensureColumn_(sh, name) {
  const found = colIndex_(sh, name); if (found) return found;
  const col = sh.getLastColumn() + 1;
  sh.getRange(1, col).setValue(name).setFontWeight('bold');
  return col;
}

function readRows_() {
  const sh = sheet_(), values = sh.getDataRange().getValues(), H = values[0].map(h => String(h).trim());
  const at = name => H.indexOf(name);
  const iName = at('Name'), iEmail = at('Email'), iCode = at(ROOM.COL_CODE), iSent = at(ROOM.COL_SENT);
  const truthy = v => v === true || (v !== false && String(v).trim() !== '' && !/^(false|no|0)$/i.test(String(v).trim()));
  return values.slice(1).map((v, k) => ({
    row: k + 2,
    name: iName >= 0 ? v[iName] : '',
    email: iEmail >= 0 ? String(v[iEmail]).trim() : '',
    code: iCode >= 0 ? String(v[iCode]).trim() : '',
    sent: iSent >= 0 ? v[iSent] : '',
    days: ROOM.DAYS.map(d => d[0]).filter(label => at(label) >= 0 && truthy(v[at(label)])),
  })).filter(r => r.email);
}

function serviceKey_() {
  const k = PropertiesService.getScriptProperties().getProperty('SUPABASE_SERVICE_KEY');
  if (!k) throw new Error('Add the Script Property SUPABASE_SERVICE_KEY first (Project Settings → Script Properties).');
  return k.trim();
}
