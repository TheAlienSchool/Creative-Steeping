/**
 * STEEPING POST :: the letters themselves
 * Every email shares one frame (frame_), so letters, invitations and sign-in read as one voice.
 * Language follows docs/WAYFINDING-LANGUAGE.md: plain words first, "we", no contractions.
 * Letters open in the body (somatic) and close with an open door (invitational).
 */

const esc_ = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const prettyDate_ = (d) => Utilities.formatDate(new Date(d), 'America/New_York', 'MMMM d');
const paragraphs_ = (text) => esc_(text).split(/\n{2,}/).map((p) => '<p style="margin:0 0 14px">' + p.replace(/\n/g, '<br>') + '</p>').join('');

function frame_(inner, button) {
  const btn = button
    ? '<p style="margin:28px 0 0"><a href="' + esc_(button.href) + '" style="display:inline-block;padding:12px 18px;border:1px solid #b8892f;color:#b8892f;text-decoration:none;font-family:Courier New,monospace;letter-spacing:2px;font-size:13px">' + esc_(button.label) + '</a></p>'
    : '';
  return '<div style="background:#0d0d0d;padding:32px 16px">' +
    '<div style="max-width:560px;margin:0 auto;background:#141414;color:#e8e4da;padding:36px 32px;font-family:Georgia,serif;font-size:17px;line-height:1.7">' +
    inner + btn +
    '<p style="margin:36px 0 0;font-family:Courier New,monospace;font-size:11px;letter-spacing:2px;color:#8a857a">CREÅTIVE STEEPING · ' +
    '<a href="' + SITE + '/privacy" style="color:#8a857a">PRIVACY POLICY</a></p>' +
    '</div></div>';
}

// A letter home, sent at the end of a Sage exchange.
function homeLetterHtml_(body, steep) {
  return frame_(
    '<p style="margin:0 0 20px;font-style:italic">Before you read, your shoulders are welcome to drop.</p>' +
    '<p style="margin:0 0 20px">' + (steep ? 'Today, in the ' + esc_(steep) + ', you wrote this:' : 'Today you wrote this:') + '</p>' +
    '<blockquote style="margin:0 0 20px;padding-left:16px;border-left:2px solid #b8892f">' + paragraphs_(body) + '</blockquote>' +
    '<p style="margin:0">You asked us to send this home. We set it aside so it can change while you live. We call this steeping.</p>',
    { href: SITE, label: '[ RETURN TO CREATIVE STEEPING ]' });
}

// A letter to a later self, on the day the visitor chose (or a home letter that waited for the morning post).
function laterLetterHtml_(body, setOn, steep) {
  const days = Math.max(0, Math.round((Date.now() - new Date(setOn)) / DAY_MS));
  const when = days === 0 ? 'Earlier today' : days === 1 ? 'Yesterday' : days + ' days ago';
  return frame_(
    '<p style="margin:0 0 20px;font-style:italic">Before you read, your shoulders are welcome to drop.</p>' +
    '<p style="margin:0 0 20px">' + when + (steep ? ', in the ' + esc_(steep) : '') + ', you wrote this:</p>' +
    '<blockquote style="margin:0 0 20px;padding-left:16px;border-left:2px solid #b8892f">' + paragraphs_(body) + '</blockquote>' +
    '<p style="margin:0">It has been resting since, and you may feel different now. Read it as you are today.</p>',
    { href: SITE, label: '[ RETURN TO CREATIVE STEEPING ]' });
}

// An invitation from the Line.
function invitationHtml_(joined, expires) {
  return frame_(
    '<p style="margin:0 0 20px">Your seat at Steeping Post is ready.</p>' +
    '<p style="margin:0 0 20px">You joined the waiting list, which we call the Line, on ' + prettyDate_(joined) + '. Steeping Post sends a limited number of letters each day, so every letter arrives with care, and today there is room for you.</p>' +
    '<p style="margin:0 0 20px">We are holding your seat until ' + prettyDate_(expires) + '. Sign in with this email address and take it when you are ready. If the date passes, you move to the end of the Line, and you are welcome back any time.</p>' +
    '<p style="margin:0">With a seat, you can send your words home to yourself and write letters to a later self. The practice itself stays open to you with or without a seat.</p>',
    { href: SITE + '/?post=seat', label: '[ TAKE MY SEAT ]' });
}

// Sign-in (after December 10). The code and the link both work; the code helps when a mail
// scanner at work opens links before the visitor does.
function signInSubject_(action) {
  if (action === 'signup') return 'Confirm your email for Creative Steeping';
  if (action === 'recovery') return 'Your way back in to Creative Steeping';
  if (action === 'email_change') return 'Confirm your new email for Creative Steeping';
  return 'Your way in to Creative Steeping';
}
function signInHtml_(code, link, action) {
  const what = action === 'signup' ? 'confirm your email' : action === 'email_change' ? 'confirm your new email' : 'sign in';
  return frame_(
    '<p style="margin:0 0 20px">You asked to ' + what + ' at Creative Steeping.</p>' +
    '<p style="margin:0 0 20px;font-style:italic">Your way in is here. Take a breath if you like.</p>' +
    (code ? '<p style="margin:0 0 8px">To ' + what + ', enter this code at creativesteeping.com:</p>' +
      '<p style="margin:0 0 20px;font-family:Courier New,monospace;font-size:28px;letter-spacing:8px;color:#b8892f">' + esc_(code) + '</p>' +
      '<p style="margin:0 0 20px">Or press the button below. Both work for one hour.</p>'
      : '<p style="margin:0 0 20px">Press the button below to ' + what + '. It works for one hour.</p>') +
    '<p style="margin:0;font-size:15px;color:#8a857a">If you did not ask for this, you can let this email go. Your account stays just as it is.</p>',
    { href: link, label: '[ ' + what.toUpperCase() + ' ]' });
}

// A short note to the steward (Kamau).
function stewardHtml_(text) {
  return frame_('<p style="margin:0">' + esc_(text) + '</p>', { href: 'https://docs.google.com/spreadsheets/d/' + prop_('SEALED_SHEET_ID'), label: '[ OPEN THE SEALED SHEET ]' });
}
