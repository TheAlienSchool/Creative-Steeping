import React from 'react';
import { createRoot } from 'react-dom/client';
import { useSonnetEngine as useNew } from './useSonnetEngine';
import { useSonnetEngine as useOld } from './__old_sonnet';

// Tap every connection to the speakers so the true output can be measured.
const origConnect = AudioNode.prototype.connect;
AudioNode.prototype.connect = function (dest, ...rest) {
  if (dest instanceof AudioDestinationNode) {
    const ctx = this.context;
    if (!ctx.__tap) {
      const tap = ctx.createGain(); const an = ctx.createAnalyser(); an.fftSize = 32768;
      origConnect.call(tap, an); origConnect.call(tap, dest); ctx.__tap = tap; ctx.__an = an;
    }
    return origConnect.call(this, ctx.__tap, ...rest);
  }
  return origConnect.call(this, dest, ...rest);
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function Engines() {
  const n = useNew('emergent', { friction: 0, avian: 0, crackle: 0.6, drone: 0.5 }, 'crown');
  const o = useOld('emergent', { friction: 0, avian: 0, crackle: 0.6, drone: 0.5 }, 'crown');
  window.__eng = { new: n, old: o };
  return null;
}
createRoot(document.getElementById('root')).render(<Engines />);

async function perform(e, volume, seconds = 7) {
  e.initEngine();
  await wait(300);
  e.setMasterVolume(volume);
  e.setAmbientActive(window.__ambient ?? true);
  if (window.__scenario === 'sparse' || window.__scenario === 'moderate') {
    const gap = window.__scenario === 'sparse' ? 650 : 140;
    const t0 = performance.now(); let k = 0;
    while (performance.now() - t0 < seconds * 1000) { e.playStrikingBowl(60 + (k * 5) % 30); k++; await wait(gap); }
    return;
  }
  e.playSteamDeclaration(3); e.playHarmonicChord(2); e.playEssayistTransition('current');
  const t0 = performance.now(); let k = 0;
  while (performance.now() - t0 < seconds * 1000) {
    const code = 60 + (k * 7) % 40;
    if (k % 2) e.playAlgoraveSynth(code, 'emergent'); else e.playStrikingBowl(code);
    if (k % 25 === 0) e.playCompletionCue();
    if (k % 18 === 0) e.playPingCrossing(k);
    k++; await wait(75);
  }
}

async function measure(e, label, volume) {
  const res = { label, volume, peak: 0, clipped: 0, samples: 0, sumsq: 0 };
  let running = true;
  const poll = (async () => {
    const buf = new Float32Array(32768);
    while (running) {
      const ctx = [...ctxs].find((c) => c.__owner === label);
      if (ctx && ctx.__an) {
        ctx.__an.getFloatTimeDomainData(buf);
        for (const x of buf) { const a = Math.abs(x); if (a > res.peak) res.peak = a; if (a >= 0.999) res.clipped++; res.sumsq += x * x; res.samples++; }
      }
      await wait(650);
    }
  })();
  await perform(e, volume);
  await wait(4000); // let the tails ring
  running = false; await poll;
  res.peakDb = (20 * Math.log10(res.peak)).toFixed(2);
  res.rmsDb = (10 * Math.log10(res.sumsq / res.samples)).toFixed(2);
  res.clipPct = ((100 * res.clipped) / res.samples).toFixed(3);
  delete res.sumsq;
  return res;
}

// Remember which context belongs to which engine
const ctxs = new Set();
const NativeAC = window.AudioContext;
let currentOwner = null;
window.AudioContext = class extends NativeAC { constructor(...a) { super(...a); this.__owner = currentOwner; ctxs.add(this); } };

window.__runSonicHarness = async () => {
  const out = [];
  const plan = window.__plan || [['old', 0.5], ['new', 0.5], ['old', 3.3], ['new', 3.3]];
  for (const [label, volume] of plan) {
    currentOwner = label;
    const e = window.__eng[label];
    out.push(await measure(e, label, volume));
    e.setAmbientActive(false); e.setMasterVolume(0);
    await wait(1500);
  }
  document.getElementById('out').textContent = JSON.stringify(out, null, 1);
  return out;
};
