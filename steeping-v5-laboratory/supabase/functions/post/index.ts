// THE GUARD :: post (Build Plan §4.1, §5.3)
// A signed-in visitor's letters and place in the Line pass through here on their way to
// Steeping Post. The guard checks the visitor's session, takes the address from that session,
// and signs the request so Steeping Post knows it came from us.
//
// Secrets (Supabase → Edge Functions → Secrets):
//   STEEPING_POST_URL     the Apps Script web app address, ending in /exec
//   STEEPING_POST_SECRET  the same value as POST_SECRET in the script's properties

import { createClient } from 'npm:@supabase/supabase-js@2';
import { sendToPost, visitorRequest } from '../_shared/steeping-post.ts';

// localhost stays while Phase 3 is built and tested; remove it once letters ship.
const ORIGINS = ['https://creativesteeping.com', 'https://www.creativesteeping.com', 'http://localhost:5173'];
const cors = (req: Request) => ({
  'Access-Control-Allow-Origin': ORIGINS.includes(req.headers.get('origin') ?? '') ? req.headers.get('origin')! : ORIGINS[0],
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Vary': 'Origin',
});
const answer = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'content-type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return answer(req, { ok: false }, 405);

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /i, '');
  if (!token) return answer(req, { ok: false, reason: 'signin' }, 401);
  // The anon key is also a valid JWT, so the user lookup is what proves a signed-in visitor.
  const { data: { user } } = await supabase.auth.getUser(token);
  if (!user?.email || !user.email_confirmed_at) return answer(req, { ok: false, reason: 'signin' }, 401);

  if (Number(req.headers.get('content-length') ?? 0) > 16_000) return answer(req, { ok: false }, 413);
  let input: unknown;
  try { input = await req.json(); } catch { return answer(req, { ok: false }, 400); }
  const data = visitorRequest(input, user.email);
  if (!data) return answer(req, { ok: false }, 400);

  try {
    const result = await sendToPost(Deno.env.get('STEEPING_POST_URL')!, Deno.env.get('STEEPING_POST_SECRET')!, data, 8000);
    return answer(req, result);
  } catch (err) {
    console.error('steeping-post unreachable', String(err));
    return answer(req, { ok: false, reason: 'unreachable' }, 503);
  }
});
