// STEEPING POST :: the guard's shared pieces (Build Plan §4.1, §5.3, §6.8)
//
// The guard stands between the visitor and Steeping Post (the Apps Script). It confirms who is
// asking, decides the address itself (never from the request), signs what it forwards, and
// falls back to Resend for sign-in when Steeping Post cannot answer in time.
//
// Everything here is plain Web APIs (fetch, crypto.subtle, TextEncoder), so the same file runs
// in Supabase's Deno runtime and in this repository's Node tests (steeping-post.test.ts).

const enc = new TextEncoder();

const toBase64 = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

async function hmac(keyBytes: Uint8Array, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toBase64(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

// Same characters, compared in the same time whether they differ early or late.
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// ── Signing what goes to Steeping Post ──────────────────────────────────────
// Steeping Post recomputes HMAC-SHA256("ts.payload", POST_SECRET) and accepts the request only
// when it matches and the time is within five minutes (Code.gs, verify_).
export async function signEnvelope(secret: string, payload: string, ts = String(Date.now())) {
  return { ts, sig: await hmac(enc.encode(secret), `${ts}.${payload}`), payload };
}

export type PostAnswer = { ok: boolean; reason?: string; [k: string]: unknown };

// Sends one signed request. Apps Script answers a POST with a redirect, which fetch follows.
export async function sendToPost(url: string, secret: string, data: Record<string, unknown>, timeoutMs: number): Promise<PostAnswer> {
  if (!url || !secret) throw new Error('Steeping Post secrets are not set');
  // A fresh nonce in every request lets Steeping Post refuse a replayed copy (Code.gs, firstTimeSeen_).
  const envelope = await signEnvelope(secret, JSON.stringify({ ...data, nonce: crypto.randomUUID() }));
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(envelope),
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) return { ok: false, reason: 'unreachable' };
  return await res.json();
}

// ── What a visitor may ask for ──────────────────────────────────────────────
export const LETTER_DAYS = [5, 15, 22, 90];
export const STEEPS = ['Essence', 'Mosaic', 'Summits', 'Mirror', 'Labyrinth', 'Conclave', 'Crown Jewels'];
const ASKS: Record<string, string[]> = {
  letter: ['home', 'later'],
  line: ['status', 'join', 'take', 'leave'],
};

// Turns a visitor's request into what Steeping Post receives, or null when it is not a request
// we carry. The address is always the signed-in visitor's own confirmed address.
export function visitorRequest(input: unknown, email: string): Record<string, unknown> | null {
  if (!input || typeof input !== 'object' || !email) return null;
  const { stream, kind, body, days, steep } = input as Record<string, unknown>;
  if (typeof stream !== 'string' || typeof kind !== 'string' || !ASKS[stream]?.includes(kind)) return null;
  const out: Record<string, unknown> = { stream, kind, to: email };
  if (stream === 'letter') {
    const text = String(body ?? '').trim().slice(0, 6000);
    if (!text) return null;
    out.body = text;
    if (kind === 'later') {
      if (!LETTER_DAYS.includes(Number(days))) return null;
      out.days = Number(days);
    }
    if (typeof steep === 'string' && STEEPS.includes(steep)) out.steep = steep;
  }
  return out;
}

// ── Supabase's Send Email Hook (after December 10) ──────────────────────────
// Supabase signs each hook call the Standard Webhooks way: HMAC-SHA256 of "id.timestamp.body"
// with the hook secret (shown once in the dashboard as "v1,whsec_<base64>").
export async function verifyHook(secret: string, headers: Headers, body: string, now = Date.now()): Promise<boolean> {
  const id = headers.get('webhook-id');
  const timestamp = headers.get('webhook-timestamp');
  const signatures = headers.get('webhook-signature');
  if (!id || !timestamp || !signatures || !secret) return false;
  if (!(Math.abs(now / 1000 - Number(timestamp)) <= 5 * 60)) return false;
  const key = fromBase64(secret.replace(/^v1,/, '').replace(/^whsec_/, ''));
  const expected = await hmac(key, `${id}.${timestamp}.${body}`);
  return signatures.split(' ').some((s) => sameText(s.replace(/^v1,/, ''), expected));
}

const SIGN_IN_KINDS = ['magiclink', 'signup', 'recovery', 'invite'];

type HookBody = {
  user?: { email?: string };
  email_data?: { token?: string; token_hash?: string; redirect_to?: string; email_action_type?: string };
};

// The sign-in email's contents: who it goes to, the six-digit code, and the link.
export function signInRequest(hook: HookBody, supabaseUrl: string) {
  const to = hook.user?.email;
  const d = hook.email_data;
  // Email change and reauthentication are not offered on the site yet; they need their own
  // messages (two addresses; a code without a link), so the hook does not carry them.
  if (!to || !d?.token_hash || !d.email_action_type || !SIGN_IN_KINDS.includes(d.email_action_type)) return null;
  const link = `${supabaseUrl}/auth/v1/verify?token=${encodeURIComponent(d.token_hash)}` +
    `&type=${encodeURIComponent(d.email_action_type)}&redirect_to=${encodeURIComponent(d.redirect_to || 'https://creativesteeping.com')}`;
  return { stream: 'auth', to, code: d.token || '', link, action: d.email_action_type };
}

// The backup sender. The words match Steeping Post's sign-in letter (Mail.gs, signInHtml_).
export async function sendSignInViaResend(apiKey: string, from: string, s: { to: string; code: string; link: string; action: string }) {
  const what = s.action === 'signup' ? 'confirm your email' : s.action === 'email_change' ? 'confirm your new email' : 'sign in';
  const subject = s.action === 'signup' ? 'Confirm your email for Creative Steeping'
    : s.action === 'recovery' ? 'Your way back in to Creative Steeping' : 'Your way in to Creative Steeping';
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const html = `<div style="font-family:Georgia,serif;font-size:17px;line-height:1.7;max-width:560px">` +
    `<p>You asked to ${what} at Creative Steeping.</p><p><i>Your way in is here. Take a breath if you like.</i></p>` +
    (s.code ? `<p>To ${what}, enter this code at creativesteeping.com:</p><p style="font-family:Courier New,monospace;font-size:28px;letter-spacing:8px">${esc(s.code)}</p><p>Or press the button below. Both work for one hour.</p>` : `<p>Press the button below to ${what}. It works for one hour.</p>`) +
    `<p><a href="${esc(s.link)}">[ ${what.toUpperCase()} ]</a></p>` +
    `<p style="font-size:15px;color:#777">If you did not ask for this, you can let this email go. Your account stays just as it is.</p>` +
    `<p style="font-family:Courier New,monospace;font-size:11px;letter-spacing:2px;color:#777">CREÅTIVE STEEPING · <a href="https://creativesteeping.com/privacy" style="color:#777">PRIVACY POLICY</a></p></div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to: [s.to], subject, html, reply_to: 'connect@thealienschool.com' }),
    signal: AbortSignal.timeout(8000),
  });
  return res.ok;
}
