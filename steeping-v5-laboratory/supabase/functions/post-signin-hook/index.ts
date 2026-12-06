// THE GUARD :: post-signin-hook (Build Plan §6.8, switched on after December 10)
// Supabase calls this instead of sending its own sign-in email (Authentication → Hooks →
// Send Email Hook). We ask Steeping Post to send it, and if Steeping Post has not answered
// within 3.5 seconds, or its daily allowance is spent, Resend sends it instead. Either way the
// visitor gets in; each fallback is reported to Steeping Post's Health tab.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   SEND_EMAIL_HOOK_SECRET  shown once when the hook is created ("v1,whsec_...")
//   STEEPING_POST_URL, STEEPING_POST_SECRET  as for the `post` function
//   RESEND_API_KEY          from resend.com
//   RESEND_FROM             optional; defaults to "Creative Steeping <post@thealienschool.com>"
//
// Supabase signs this call itself, so config.toml sets verify_jwt = false for this function.

import { sendToPost, verifyHook, signInRequest, sendSignInViaResend } from '../_shared/steeping-post.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const hookError = (message: string, status = 500) =>
  new Response(JSON.stringify({ error: { http_code: status, message } }), { status, headers: { 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  const raw = await req.text();
  if (!(await verifyHook(env('SEND_EMAIL_HOOK_SECRET'), req.headers, raw))) return hookError('unsigned', 401);

  const mail = signInRequest(JSON.parse(raw), env('SUPABASE_URL'));
  if (!mail) return hookError('unreadable hook payload', 400);

  // First choice: Steeping Post, given 3.5 seconds.
  try {
    const result = await sendToPost(env('STEEPING_POST_URL'), env('STEEPING_POST_SECRET'), mail, 3500);
    if (result.ok) return new Response('{}', { headers: { 'content-type': 'application/json' } });
  } catch (err) {
    console.warn('steeping-post did not answer in time', String(err));
  }

  // Backup: Resend.
  const sent = await sendSignInViaResend(env('RESEND_API_KEY'), env('RESEND_FROM') || 'Creative Steeping <post@thealienschool.com>', mail)
    .catch(() => false);
  // Tell Steeping Post's Health tab (best effort; it may be the reason we are here).
  await sendToPost(env('STEEPING_POST_URL'), env('STEEPING_POST_SECRET'), { stream: 'health', kind: 'fallback' }, 2000).catch(() => null);

  if (!sent) return hookError('sign-in email could not be sent');
  return new Response('{}', { headers: { 'content-type': 'application/json' } });
});
