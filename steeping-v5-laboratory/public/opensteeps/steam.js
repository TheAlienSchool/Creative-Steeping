/* Your Shape in Steam :: one drawing for the email picture, the survey and the keepsake.
   A white cup of terracotta tea before a night window. Steam rises from the cup in strands,
   one strand for each day a Steeper joined, each in the colour of that day's tea.
   `form` runs from 0 (loose, formless steam) to 1 (the strands braided into one shape).
   `curl` (0 to 1) comes from how much the Steeper wrote: only a count, never the words. */
(function (root) {
  'use strict';

  // The eight teas of Open Steeps, in day order (the same colours as the Room's cups)
  const TEAS = [
    { day: '01', tea: 'White tea', rgb: [232, 214, 160] },
    { day: '02', tea: 'Green tea', rgb: [160, 186, 112] },
    { day: '03', tea: 'Oolong', rgb: [214, 160, 80] },
    { day: '04', tea: 'Jasmine', rgb: [222, 216, 196] },
    { day: '05', tea: 'Black tea', rgb: [176, 88, 44] },
    { day: '06', tea: 'Rooibos', rgb: [194, 74, 52] },
    { day: '07', tea: 'Golden tea', rgb: [228, 174, 64] },
    { day: '08', tea: 'The House Blend', rgb: [179, 90, 60] },
  ];
  const BONE = [247, 246, 242];

  // a small seeded random, so the stars and leaves sit in the same place every time
  function seeded(seed) {
    let a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = x => x * x * (3 - 2 * x);

  function windowRect(ctx, x, y, w, h, seed, bigStars) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, '#050608'); g.addColorStop(1, '#0B0B0B');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    const r = seeded(seed || 7), n = Math.round(w * h / 2600);
    for (let i = 0; i < n; i++) {
      const sx = x + r() * w, sy = y + r() * h, s = r();
      ctx.fillStyle = `rgba(247,246,242,${0.25 + s * 0.6})`;
      ctx.beginPath(); ctx.arc(sx, sy, 0.4 + s * s * 1.6, 0, Math.PI * 2); ctx.fill();
    }
    // a few four-point stars, as in the registration drawing
    for (let i = 0; i < (bigStars === 0 ? 0 : 4); i++) {
      const side = i % 2 ? 1 : -1, sx = x + w / 2 + side * w * (0.24 + r() * 0.2), sy = y + h * (0.08 + r() * 0.5), s = Math.min(w, h) * (0.012 + r() * 0.012);
      ctx.fillStyle = 'rgba(247,246,242,.92)';
      ctx.beginPath(); ctx.moveTo(sx, sy - s * 2); ctx.quadraticCurveTo(sx, sy, sx + s * 2, sy); ctx.quadraticCurveTo(sx, sy, sx, sy + s * 2);
      ctx.quadraticCurveTo(sx, sy, sx - s * 2, sy); ctx.quadraticCurveTo(sx, sy, sx, sy - s * 2); ctx.fill();
    }
  }

  function leaves(ctx, cx, cy, r, seed, ink) {
    const rnd = seeded(seed || 11);
    ctx.fillStyle = ink;
    for (let i = 0; i < 10; i++) {
      const a = Math.PI * (0.08 + 0.84 * (i + 0.2 + rnd() * 0.6) / 10);       // along the lower arc
      const lx = cx - Math.cos(a) * r * (1.75 + rnd() * 0.25), ly = cy + Math.sin(a) * r * (0.42 + rnd() * 0.12) + r * 0.05;
      const len = r * (0.07 + rnd() * 0.05), turn = Math.atan2(ly - cy, lx - cx) + (rnd() - 0.5) * 0.6;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(turn);
      ctx.beginPath(); ctx.moveTo(-len, 0); ctx.quadraticCurveTo(0, -len * 0.42, len, 0); ctx.quadraticCurveTo(0, len * 0.42, -len, 0); ctx.fill();
      ctx.restore();
    }
  }

  // the cup, saucer and tea; (cx, cy) is the centre of the rim, r its half width
  function cup(ctx, cx, cy, r, opt) {
    const line = (opt && opt.line) || '#1d1c1a';
    // saucer
    const sy = cy + r * 0.86;
    let g = ctx.createLinearGradient(0, sy - r * 0.3, 0, sy + r * 0.3);
    g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, '#D9D7D0');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, sy, r * 1.62, r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.06)'; ctx.beginPath(); ctx.ellipse(cx, sy - r * 0.02, r * 0.78, r * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    // handle
    ctx.strokeStyle = '#F4F3EF'; ctx.lineWidth = r * 0.13;
    ctx.beginPath(); ctx.ellipse(cx + r * 1.02, cy + r * 0.3, r * 0.26, r * 0.22, 0, -Math.PI * 0.55, Math.PI * 0.55); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = r * 0.015;
    ctx.beginPath(); ctx.ellipse(cx + r * 1.02, cy + r * 0.3, r * 0.33, r * 0.29, 0, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
    // body
    g = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
    g.addColorStop(0, '#E9E7E1'); g.addColorStop(0.35, '#FFFFFF'); g.addColorStop(0.8, '#F1EFEA'); g.addColorStop(1, '#D8D6CF');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(cx - r, cy);
    ctx.bezierCurveTo(cx - r, cy + r * 0.62, cx - r * 0.62, cy + r * 0.86, cx - r * 0.38, cy + r * 0.86);
    ctx.lineTo(cx + r * 0.38, cy + r * 0.86);
    ctx.bezierCurveTo(cx + r * 0.62, cy + r * 0.86, cx + r, cy + r * 0.62, cx + r, cy);
    ctx.closePath(); ctx.fill();
    // rim and tea
    ctx.fillStyle = '#FBFAF7'; ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = line; ctx.lineWidth = Math.max(1, r * 0.012); ctx.stroke();
    g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 0.9);
    g.addColorStop(0, '#9E4A2E'); g.addColorStop(0.35, '#C9714C'); g.addColorStop(0.8, '#C46A46'); g.addColorStop(1, '#8E4229');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.01, r * 0.9, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    // the stirred spiral on the surface
    ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.01, r * 0.9, r * 0.2, 0, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = 'rgba(110,40,20,.45)'; ctx.lineWidth = Math.max(1, r * 0.012);
    for (let k = 1; k <= 5; k++) { ctx.beginPath(); ctx.ellipse(cx + r * 0.02 * k, cy + r * 0.01, r * 0.16 * k, r * 0.036 * k, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
    if (!(opt && opt.noLeaves)) leaves(ctx, cx, sy, r, opt && opt.seed, (opt && opt.leafInk) || line);
  }

  /* the steam: one strand per colour, braided by `form`, curled by `curl`, moved by `time` (seconds).
     Each strand is drawn as a soft ribbon: a blurred glow, the ribbon itself, and a thin bright core. */
  function strandPoints(i, n, cx, baseY, H, r, form, curl, time) {
    const seg = 120, pts = [], loose = 1 - ease(form), turns = 0.85 + curl * 1.1;
    const phase = n === 1 ? 0.6 : (i / n) * Math.PI * 2;
    for (let k = 0; k <= seg; k++) {
      const s = k / seg;
      // wide at the cup, gathered in the middle, opening and wandering at the top
      const spread = r * (0.42 * Math.pow(1 - s, 1.8) + 0.05 + 0.5 * Math.pow(s, 2.2)) * (n === 1 ? 0.5 : 1);
      const twist = Math.PI * 2 * turns * s + phase + time * 0.3;
      const sway = r * 0.22 * Math.sin(s * 2.4 + time * 0.22) * s;
      const wander = r * 0.16 * Math.sin(s * 9 + i * 1.3 + time * 0.5) * s * s;
      const drift = loose * r * 0.6 * (Math.sin(s * 7.3 + i * 1.7 + time * 0.6) * 0.6 + Math.sin(s * 13.1 - i * 2.3 + time * 0.9) * 0.4) * s;
      pts.push({ x: cx + spread * Math.sin(twist) + sway + wander + drift, y: baseY - s * H, s, front: 0.5 + 0.5 * Math.cos(twist) });
    }
    return pts;
  }
  function ribbon(ctx, pts, width) {
    const L = [], R = [];
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k], q = pts[Math.min(pts.length - 1, k + 1)], o = pts[Math.max(0, k - 1)];
      let dx = q.x - o.x, dy = q.y - o.y; const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
      const w = width(p);
      L.push([p.x - dy * w, p.y + dx * w]); R.push([p.x + dy * w, p.y - dx * w]);
    }
    ctx.beginPath(); ctx.moveTo(L[0][0], L[0][1]);
    for (let k = 1; k < L.length; k++) ctx.lineTo(L[k][0], L[k][1]);
    for (let k = R.length - 1; k >= 0; k--) ctx.lineTo(R[k][0], R[k][1]);
    ctx.closePath();
  }
  function steam(ctx, cx, baseY, topY, r, colours, opt) {
    const form = clamp(opt.form == null ? 1 : opt.form, 0, 1), curl = clamp(opt.curl || 0, 0, 1), time = opt.time || 0;
    const n = Math.max(1, colours.length), H = baseY - topY;
    const fadeAt = (c, a) => { const g = ctx.createLinearGradient(0, baseY, 0, topY);
      g.addColorStop(0, `rgba(${c},0)`); g.addColorStop(0.07, `rgba(${c},${a})`); g.addColorStop(0.62, `rgba(${c},${a * 0.8})`); g.addColorStop(1, `rgba(${c},0)`); return g; };
    const strands = colours.map((c, i) => ({ c: c.join(','), pts: strandPoints(i, n, cx, baseY, H, r, form, curl, time) }));
    ctx.save(); ctx.globalCompositeOperation = opt.blend || 'screen';
    const soft = 0.45 + 0.55 * form, blur = Math.max(2, r * 0.06);
    // glow
    if ('filter' in ctx) ctx.filter = `blur(${blur}px)`;
    strands.forEach(st => { ribbon(ctx, st.pts, p => r * (0.07 - 0.035 * p.s) * (0.7 + 0.5 * p.front)); ctx.fillStyle = fadeAt(st.c, 0.35 * soft); ctx.fill(); });
    if ('filter' in ctx) ctx.filter = 'none';
    // ribbons and cores
    strands.forEach(st => {
      ribbon(ctx, st.pts, p => r * (0.026 - 0.014 * p.s) * (0.6 + 0.6 * p.front) * (0.7 + 0.3 * form));
      ctx.fillStyle = fadeAt(st.c, 0.85 * soft); ctx.fill();
      ribbon(ctx, st.pts, p => r * 0.004 * (0.5 + p.front));
      ctx.fillStyle = fadeAt('255,255,255', 0.55 * soft); ctx.fill();
    });
    ctx.restore();
  }

  function coloursFor(days) {
    const picked = TEAS.filter(t => (days || []).includes(t.day)).map(t => t.rgb);
    return picked.length ? picked : [BONE];
  }

  // the email picture :: bone ground, night window, the cup, eight teas rising as one
  function emailArt(ctx, W, H) {
    ctx.fillStyle = '#ECEBE6'; ctx.fillRect(0, 0, W, H);
    const r = H * 0.2, cx = W / 2, cy = H * 0.66, wx = W * 0.27, ww = W * 0.46;
    windowRect(ctx, wx, H * 0.05, ww, cy - H * 0.05 + r * 0.05, 7);
    ctx.save(); ctx.beginPath(); ctx.rect(wx, 0, ww, cy + r * 0.05); ctx.clip();
    steam(ctx, cx, cy - r * 0.05, H * 0.07, r * 1.05, TEAS.map(t => t.rgb), { form: 1, curl: 0.45, time: 1.3 });
    ctx.restore();
    ctx.fillStyle = '#1d1c1a'; ctx.fillRect(W * 0.2, cy + r * 0.05, W * 0.6, Math.max(1, H * 0.0018));
    cup(ctx, cx, cy, r, { seed: 11 });
  }

  // the survey's living scene :: the whole canvas is night, the cup low in it
  let skyCache = null;
  function scene(ctx, W, H, s) {
    const r = Math.min(W * 0.2, H * 0.16), cx = s.cx != null ? s.cx : W / 2, cy = s.cy != null ? s.cy : H - r * 1.4;
    // the sky and the warm glow do not move, so they are painted once per size and copied each frame
    const k = ctx.getTransform().a || 1, key = [W, H, cx, cy, k].join();
    if (!skyCache || skyCache.key !== key) {
      const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
      const b = c.getContext('2d'); b.scale(k, k);
      windowRect(b, 0, 0, W, H, 7, 0);   // the page's words sit over this sky, so only small stars
      const glow = b.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 3);
      glow.addColorStop(0, 'rgba(179,90,60,.16)'); glow.addColorStop(1, 'rgba(179,90,60,0)');
      b.fillStyle = glow; b.fillRect(0, 0, W, H);
      skyCache = { key, c };
    }
    ctx.drawImage(skyCache.c, 0, 0, W, H);
    steam(ctx, cx, cy - r * 0.05, Math.max(8, cy - r * 4.6), r * 1.05, coloursFor(s.days), { form: s.form, curl: s.curl, time: s.time });
    cup(ctx, cx, cy, r, { seed: 11, leafInk: '#2a2826', noLeaves: true });
  }

  // the keepsake picture: their shape, and below it a bone strip naming their days in words
  function keepsake(canvas, s) {
    const W = canvas.width = 1080, H = canvas.height = 1350, ctx = canvas.getContext('2d'), strip = 270;
    windowRect(ctx, 0, 0, W, H - strip, 7);
    const r = 190, cx = W / 2, cy = H - strip - 175;
    steam(ctx, cx, cy - r * 0.05, 50, r * 1.25, coloursFor(s.days), { form: 1, curl: s.curl, time: 1.3 });
    cup(ctx, cx, cy, r, { seed: 11, noLeaves: true });
    ctx.fillStyle = '#ECEBE6'; ctx.fillRect(0, H - strip, W, strip);
    ctx.fillStyle = '#0B0B0B'; ctx.textAlign = 'center';
    ctx.font = '600 46px "DM Sans", system-ui, sans-serif'; ctx.fillText('Your Shape in Steam', cx, H - strip + 92);
    ctx.font = '400 30px "Atkinson", Verdana, sans-serif'; ctx.fillStyle = '#3A3A3C'; ctx.fillText(daysInWords(s.days), cx, H - strip + 146);
    ctx.font = '600 22px "DM Sans", system-ui, sans-serif'; ctx.fillStyle = '#8E4229';
    ctx.fillText('CREÅTIVE STEEPING  ::  Open Steeps  ::  December 2026', cx, H - strip + 210);
    return canvas;
  }

  function daysInWords(days) {
    const d = TEAS.filter(t => (days || []).includes(t.day));
    if (!d.length) return 'One strand, for the intention you brought';
    const list = d.map(t => t.day);
    const joined = list.length === 1 ? list[0] : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];
    return (list.length === 1 ? 'Day ' : 'Days ') + joined;
  }

  root.Steam = { TEAS, BONE, cup, steam, windowRect, emailArt, scene, keepsake, coloursFor, daysInWords };
})(window);
