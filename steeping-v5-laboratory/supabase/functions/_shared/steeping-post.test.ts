// Tests for the guard's shared pieces. The signing test recomputes the signature with Node's own
// crypto, which uses the same HMAC-SHA256 and base64 as Apps Script's
// Utilities.computeHmacSha256Signature + Utilities.base64Encode in Code.gs (verify_).
import { createHmac } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { signEnvelope, verifyHook, visitorRequest, signInRequest } from './steeping-post.ts';

describe('signEnvelope', () => {
  it('signs "ts.payload" the way Steeping Post checks it', async () => {
    const env = await signEnvelope('a-shared-secret', '{"stream":"line"}', '1765000000000');
    const expected = createHmac('sha256', 'a-shared-secret').update('1765000000000.{"stream":"line"}').digest('base64');
    expect(env.sig).toBe(expected);
    expect(env.payload).toBe('{"stream":"line"}');
  });
});

describe('visitorRequest', () => {
  const me = 'steeper@example.com';
  it('always uses the session address, never one from the request', () => {
    expect(visitorRequest({ stream: 'line', kind: 'join', to: 'someone@else.com' }, me)).toEqual({ stream: 'line', kind: 'join', to: me });
  });
  it('carries a later letter only with a waiting time the practice offers', () => {
    expect(visitorRequest({ stream: 'letter', kind: 'later', body: 'hi', days: 15 }, me)).toMatchObject({ days: 15, body: 'hi' });
    expect(visitorRequest({ stream: 'letter', kind: 'later', body: 'hi', days: 3 }, me)).toBeNull();
  });
  it('refuses empty letters and unknown requests', () => {
    expect(visitorRequest({ stream: 'letter', kind: 'home', body: '   ' }, me)).toBeNull();
    expect(visitorRequest({ stream: 'auth', kind: 'x' }, me)).toBeNull();
    expect(visitorRequest({ stream: 'line', kind: 'delete-everyone' }, me)).toBeNull();
    expect(visitorRequest(null, me)).toBeNull();
  });
  it('keeps the steep only when it is one of the seven, and trims long letters', () => {
    expect(visitorRequest({ stream: 'letter', kind: 'home', body: 'x', steep: 'Labyrinth' }, me)).toMatchObject({ steep: 'Labyrinth' });
    expect(visitorRequest({ stream: 'letter', kind: 'home', body: 'x', steep: '<b>' }, me)).not.toHaveProperty('steep');
    expect((visitorRequest({ stream: 'letter', kind: 'home', body: 'y'.repeat(9000) }, me)!.body as string).length).toBe(6000);
  });
});

describe('verifyHook (Standard Webhooks)', () => {
  const keyB64 = Buffer.from('hook-key-bytes-for-testing-only!').toString('base64');
  const secret = `v1,whsec_${keyB64}`;
  const body = '{"user":{"email":"a@b.c"}}';
  const now = 1765000000000;
  const ts = String(now / 1000);
  const sig = createHmac('sha256', Buffer.from(keyB64, 'base64')).update(`msg_1.${ts}.${body}`).digest('base64');
  const headers = (s: string, t = ts) => new Headers({ 'webhook-id': 'msg_1', 'webhook-timestamp': t, 'webhook-signature': s });

  it('accepts a call Supabase signed', async () => {
    expect(await verifyHook(secret, headers(`v1,${sig}`), body, now)).toBe(true);
    expect(await verifyHook(secret, headers(`v1,old v1,${sig}`), body, now)).toBe(true);
  });
  it('refuses a changed body, a wrong signature, or an old call', async () => {
    expect(await verifyHook(secret, headers(`v1,${sig}`), body + ' ', now)).toBe(false);
    expect(await verifyHook(secret, headers('v1,AAAA'), body, now)).toBe(false);
    expect(await verifyHook(secret, headers(`v1,${sig}`), body, now + 10 * 60e3)).toBe(false);
  });
});

describe('signInRequest', () => {
  it('builds the code and the link from the hook', () => {
    const s = signInRequest({ user: { email: 'a@b.c' }, email_data: { token: '123456', token_hash: 'th', email_action_type: 'magiclink', redirect_to: 'https://creativesteeping.com/' } }, 'https://x.supabase.co');
    expect(s).toEqual({
      stream: 'auth', to: 'a@b.c', code: '123456', action: 'magiclink',
      link: 'https://x.supabase.co/auth/v1/verify?token=th&type=magiclink&redirect_to=https%3A%2F%2Fcreativesteeping.com%2F',
    });
  });
  it('returns null when the hook is missing what we need', () => {
    expect(signInRequest({ user: {} }, 'https://x.supabase.co')).toBeNull();
  });
  it('does not carry email changes or reauthentication, which the site does not offer yet', () => {
    const hook = (t: string) => ({ user: { email: 'a@b.c' }, email_data: { token: '1', token_hash: 'th', email_action_type: t } });
    expect(signInRequest(hook('email_change'), 'https://x.supabase.co')).toBeNull();
    expect(signInRequest(hook('reauthentication'), 'https://x.supabase.co')).toBeNull();
  });
});
