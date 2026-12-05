import { useEffect, useRef, useCallback } from 'react';

// ==========================================
// SCENE 5: THE SONNET AUDIO ENGINE
// ==========================================
// A binaural acoustic ecology driven by the Web Audio API.
// "The sound of a hand moving through water" (Theremin Drone)
// "Resonate like a struck bowl" (Keystroke Sonification)
//
// TUNE-UP (Dec 2026) :: what changed under the hood, and why
// ----------------------------------------------------------
// The voices keep their identities. What changed is the room they sound in:
//
//  1. ONE INSTRUMENT. Every hook instance shares a single AudioContext and graph,
//     so nothing can open a second, unprotected engine beside the first.
//  2. A MASTERING CHAIN. Before this, every voice summed straight into the speakers
//     with nothing to stop it going over full scale, which is what clipped. Now the mix passes
//     through rumble cleanup -> gentle glue compression -> a true-peak-style limiter
//     -> a smooth soft-clip ceiling. The compressors' automatic make-up gain is
//     measured and cancelled exactly, so quiet passages sound as they always did
//     and only the peaks are held.
//  3. VOICE STEWARDSHIP. Each struck voice owns a tail fade and a stop time that
//     comes from its own envelope, so no oscillator stops while still sounding (the
//     cuts). Polyphony is budgeted: when the field gets dense, the oldest,
//     quietest tails are faded out, never chopped.
//  4. A TRUER TAPE ECHO. The delay's wow and flutter was swinging pitch by about
//     ±40 cents, so every repeat came back out of tune with the next strike (the
//     shifting discord). It now breathes a few cents, with a soft-saturating
//     feedback loop that cannot run away.
//  5. A ROOM THAT ENDS. The synthetic reverb was cut off at -26 dB. It now darkens
//     as it decays and fades fully out, and low frequencies are kept out of it
//     so it stays clear.
//  6. SEAMLESS WEATHER. The ocean, wind and soil noise loops are crossfaded at
//     their seams (no periodic tick), carry no DC offset, and are fully silent
//     when the ambience is off.

// C Major Pentatonic in A=444Hz Tuning (C5 = 528Hz "Miracle Tone")
const PENTATONIC_SCALE = [
    264.00, // C4
    296.33, // D4
    332.62, // E4
    395.55, // G4
    444.00, // A4
    528.00, // C5 (The Miracle Hz)
    592.67, // D5
    665.24  // E5
];

// 174Hz "Foundation" Solfeggio Pentatonic
const PENTATONIC_SCALE_174 = [
    174.00, // Root (Foundation Hz)
    195.75, // M2
    217.50, // M3
    261.00, // P5
    290.00, // M6
    348.00, // Root (Octave 1)
    391.50, // M2 (Octave 1)
    435.00  // M3 (Octave 1)
];

// 176Hz "BBB Edition" (Deep Desert Foundation)
const PENTATONIC_SCALE_176 = [
    176.00, // Finals Root
    198.00, // M2
    220.00, // M3
    264.00, // P5
    293.33, // M6
    352.00, // Root Octave 1
    396.00, // M2 Octave 1
    528.00  // P5 Miracle Hz directly included
];

// Equal-tempered transposition ratios. The C-major pentatonic above is laid on the
// equal-tempered grid, so a steep that transposes it must move along the same grid.
// A just 5:4 third lands about 14 cents flat of the grid's E, G# and B, and beats
// against every untransposed tail still ringing in the reverb.
const ET_MAJOR_THIRD_UP = Math.pow(2, 4 / 12);   // ≈ 1.2599 (was 1.25)
const ET_FOURTH_DOWN = Math.pow(2, -5 / 12);     // ≈ 0.7492 (was 0.75)

// SONIC WAYFINDING :: steep-specific harmonic signatures.
// Each steep modulates the striking bowl's timbre, decay, and pitch offset.
// The sonic palette shifts as the visitor's wayfinding position changes.
const STEEP_SONIC_SIGNATURES = {
    essence:   { waveform: 'sine',     decay: 3.5, filterMult: 3.0, pitchShift: 1.0,               panWidth: 0.3 },
    mosaic:    { waveform: 'sine',     decay: 2.0, filterMult: 4.0, pitchShift: 1.0,               panWidth: 0.6 },
    summits:   { waveform: 'sine',     decay: 2.5, filterMult: 5.0, pitchShift: ET_MAJOR_THIRD_UP, panWidth: 0.4 },
    mirror:    { waveform: 'sine',     decay: 5.0, filterMult: 2.0, pitchShift: 1.0,               panWidth: 0.2 },
    labyrinth: { waveform: 'triangle', decay: 4.0, filterMult: 2.5, pitchShift: ET_FOURTH_DOWN,    panWidth: 0.5 },
    conclave:  { waveform: 'sine',     decay: 4.0, filterMult: 3.5, pitchShift: 1.0,               panWidth: 0.35 },
    crown:     { waveform: 'sine',     decay: 6.0, filterMult: 6.0, pitchShift: 2.0,               panWidth: 0.15 },
};

// ==========================================
// MIX CONSTANTS :: the instrument's gain staging, in one place
// ==========================================
const LEAD = 0.008;           // schedule voices 8ms ahead so every attack begins at true zero
const TAIL_FADE = 0.06;       // every voice fades to silence over its final 60ms before stopping
const MAX_VOICES = 96;        // polyphony budget; beyond this the oldest (quietest) tails are faded out
const STEAL_FADE = 0.25;      // how gently a stolen voice leaves
const SUB_FLOOR_HZ = 55;      // sub-octave partners never sink below A1 (keeps headroom for music)
const SPARKLE_CEILING_HZ = 3200; // "considering" sparkles stay below the ear's harshest band

const MASTER_DEFAULT = 0.5;
const MASTER_MAX = 1.25;      // volume above this only drives the limiter harder; it is not louder music

const REVERB = { seconds: 5.5, decayTau: 0.95, preDelay: 0.012, returnLevel: 0.26, lowCut: 150 };
const DELAY = {
    time: 0.55,               // the 550ms rhythmic repeat, unchanged
    feedback: 0.55,           // was 0.65: the tail still washes out, without stacking up into overload
    loopLowpass: 950,         // dark, bucket-brigade repeats
    loopHighpass: 140,        // keep the low end out of the loop so repeats never turn to mud
    wowRate: 0.23,            // slow tape drag
    wowDepth: 0.0011,         // ±1.1ms -> about ±3 cents (was ±8ms at 0.5Hz -> about ±40 cents)
    inputLowCut: 160,
    returnLevel: 0.35,
};

// ==========================================
// DSP UTILITIES
// ==========================================

// The make-up gain a DynamicsCompressorNode silently adds, reproduced from the
// Blink/WebKit compressor kernel (Firefox and Safari share the same lineage).
// Multiplying by its reciprocal makes a compressor gain-neutral below threshold,
// so it only ever turns peaks down and never turns quiet music up.
function compressorMakeupGain({ threshold, knee, ratio }) {
    const dbToLin = (db) => Math.pow(10, db / 20);
    const linToDb = (x) => 20 * Math.log10(Math.max(x, 1e-12));
    const linearThreshold = dbToLin(threshold);
    const kneeCurve = (x, k) => (x < linearThreshold
        ? x
        : linearThreshold + (1 - Math.exp(-k * (x - linearThreshold))) / k);
    const slopeAt = (x, k) => {
        if (x < linearThreshold) return 1;
        const x2 = x * 1.001;
        return (linToDb(kneeCurve(x2, k)) - linToDb(kneeCurve(x, k))) / (linToDb(x2) - linToDb(x));
    };
    const slope = 1 / ratio;
    const kneeThresholdDb = threshold + knee;
    const kneeThreshold = dbToLin(kneeThresholdDb);
    let minK = 0.1, maxK = 10000, k = 5;
    for (let i = 0; i < 15; i++) {
        if (slopeAt(kneeThreshold, k) < slope) maxK = k; else minK = k;
        k = Math.sqrt(minK * maxK);
    }
    const yKneeDb = linToDb(kneeCurve(kneeThreshold, k));
    const fullRange = 1 < kneeThreshold
        ? kneeCurve(1, k)
        : dbToLin(yKneeDb + slope * (0 - kneeThresholdDb));
    return Math.pow(1 / fullRange, 0.6);
}

function makeCompressor(ctx, spec) {
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = spec.threshold;
    comp.knee.value = spec.knee;
    comp.ratio.value = spec.ratio;
    comp.attack.value = spec.attack;
    comp.release.value = spec.release;
    const trim = ctx.createGain();
    trim.gain.value = 1 / compressorMakeupGain(spec);
    comp.connect(trim);
    return { input: comp, output: trim };
}

// Soft ceiling. Transparent below -2 dBFS, then bends smoothly toward -0.3 dBFS.
// Input is pre-scaled by 0.5 so the curve covers signals up to twice full scale.
function makeSoftClipCurve(points = 4096) {
    const curve = new Float32Array(points);
    const knee = 0.79;        // ≈ -2 dBFS
    const ceiling = 0.966;    // ≈ -0.3 dBFS
    const span = ceiling - knee;
    for (let i = 0; i < points; i++) {
        const s = ((i / (points - 1)) * 2 - 1) * 2; // undo the 0.5 pre-scale
        const a = Math.abs(s);
        const y = a <= knee ? a : knee + span * Math.tanh((a - knee) / span);
        curve[i] = Math.sign(s) * y;
    }
    return curve;
}

// Gentle tape-style saturation for the delay's feedback loop: unity for normal
// levels, rounding off only if repeats pile up, so the loop can never run away.
function makeTapeCurve(points = 2048) {
    const curve = new Float32Array(points);
    for (let i = 0; i < points; i++) {
        const x = (i / (points - 1)) * 2 - 1;
        curve[i] = Math.tanh(x); // slope 1 at rest: the loop's feedback stays exactly as set
    }
    return curve;
}

// A looping noise buffer with no seam: generated long, then the overhang is
// equal-power crossfaded into the head, so the last sample flows into the first.
// DC is removed so the loop never drifts the speaker cone.
function makeSeamlessNoise(ctx, seconds, generate, fadeSeconds = 0.35) {
    const n = Math.floor(ctx.sampleRate * seconds);
    const f = Math.floor(ctx.sampleRate * fadeSeconds);
    const raw = new Float32Array(n + f);
    generate(raw);
    let mean = 0;
    for (let i = 0; i < raw.length; i++) mean += raw[i];
    mean /= raw.length;
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const out = buf.getChannelData(0);
    for (let i = 0; i < n; i++) out[i] = raw[i] - mean;
    for (let i = 0; i < f; i++) {
        const p = (i / f) * (Math.PI / 2);
        out[i] = (raw[i] - mean) * Math.sin(p) + (raw[n + i] - mean) * Math.cos(p);
    }
    return buf;
}

const brownNoise = (scale) => (d) => {
    let last = 0;
    for (let i = 0; i < d.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02; // Standard Brown noise equation
        d[i] = last * scale;
    }
};

const pinkNoise = (d) => {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
    }
};

// The "Microcosm" room: decorrelated stereo diffusion that darkens as it decays
// (high frequencies die first, like air) and fades to true silence at its end.
function makeRoomImpulse(ctx) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * REVERB.seconds);
    const pre = Math.floor(sr * REVERB.preDelay);
    const onset = Math.floor(sr * 0.006);
    const endFade = Math.floor(sr * 0.6);
    const impulse = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
        const ch = impulse.getChannelData(c);
        let lp = 0;
        for (let i = pre; i < len; i++) {
            const t = (i - pre) / sr;
            const damping = Math.min(0.92, 0.18 + t * 0.22); // one-pole lowpass closing over time
            lp += (1 - damping) * ((Math.random() * 2 - 1) - lp);
            let env = Math.exp(-t / REVERB.decayTau);
            if (i - pre < onset) env *= (i - pre) / onset;
            if (i > len - endFade) env *= 0.5 - 0.5 * Math.cos(Math.PI * (len - i) / endFade);
            // restore the energy the lowpass removes, so the decay follows decayTau
            // while only its colour darkens
            ch[i] = lp * env * Math.sqrt((1 + damping) / (1 - damping));
        }
    }
    return impulse;
}

// ==========================================
// THE SHARED INSTRUMENT
// ==========================================
// One engine for the whole page. Hook instances borrow it.
const shared = {
    E: null,
    users: 0,
    mode: 'incandescent',
    symphony: false,
    steep: STEEP_SONIC_SIGNATURES.essence,
    synthIndex: 0,
    lastStrike: 0,
    pointer: { x: 0.5, y: 0.5 },
    lastTrack: 0,
    ambientActive: false,
    volume: MASTER_DEFAULT,
    friction: 0,
};

const scaleFor = () => (shared.symphony ? PENTATONIC_SCALE_174
    : shared.mode === 'planetary' ? PENTATONIC_SCALE_176
    : PENTATONIC_SCALE);
const droneHzFor = () => (shared.symphony ? 174 : shared.mode === 'planetary' ? 176 : 264);

// resume()/close() return promises in modern browsers and nothing in old WebKit
const settle = (maybePromise) => { if (maybePromise && maybePromise.catch) maybePromise.catch(() => {}); };

const live = () => (shared.E && shared.E.ctx.state !== 'closed' ? shared.E : null);

const masterTarget = (val) => {
    const v = Number.isFinite(val) ? Math.max(0, val) : MASTER_DEFAULT;
    return Math.min(v, MASTER_MAX);
};

function buildEngine() {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null; // Browser unsupported

    let ctx;
    try {
        // 'balanced' trades a few milliseconds of latency for a deeper buffer,
        // which keeps the stream unbroken on busy or battery-saving machines.
        ctx = new AudioCtor({ latencyHint: 'balanced' });
    } catch {
        ctx = new AudioCtor();
    }
    const E = { ctx, voices: [] };

    // ---------- MASTERING CHAIN ----------
    // master volume -> rumble cleanup -> glue -> limiter -> soft ceiling -> speakers
    const master = ctx.createGain();
    master.gain.value = masterTarget(shared.volume);

    const rumble = ctx.createBiquadFilter();
    rumble.type = 'highpass';
    rumble.frequency.value = 26;
    rumble.Q.value = 0.6;

    const glue = makeCompressor(ctx, { threshold: -20, knee: 16, ratio: 2.2, attack: 0.02, release: 0.32 });
    const limiter = makeCompressor(ctx, { threshold: -4, knee: 1, ratio: 20, attack: 0.0015, release: 0.18 });

    const clipPre = ctx.createGain();
    clipPre.gain.value = 0.5;
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = makeSoftClipCurve();
    ceiling.oversample = '4x';

    master.connect(rumble);
    rumble.connect(glue.input);
    glue.output.connect(limiter.input);
    limiter.output.connect(clipPre);
    clipPre.connect(ceiling);
    ceiling.connect(ctx.destination);
    E.master = master;

    // Buses
    const voiceBus = ctx.createGain();
    voiceBus.connect(master);
    E.voiceBus = voiceBus;

    // ---------- 1a. THE "MICROCOSM" REVERB ----------
    const reverbIn = ctx.createGain();
    const reverbLowCut = ctx.createBiquadFilter();
    reverbLowCut.type = 'highpass';
    reverbLowCut.frequency.value = REVERB.lowCut;
    reverbLowCut.Q.value = 0.5;
    const convolver = ctx.createConvolver();
    convolver.buffer = makeRoomImpulse(ctx);
    const reverbReturn = ctx.createGain();
    reverbReturn.gain.value = REVERB.returnLevel;
    reverbIn.connect(reverbLowCut);
    reverbLowCut.connect(convolver);
    convolver.connect(reverbReturn);
    reverbReturn.connect(master);
    E.reverbIn = reverbIn;

    // ---------- 1b. THE "CHASE BLISS" TAPE DELAY ----------
    const delayIn = ctx.createGain();
    const delayLowCut = ctx.createBiquadFilter();
    delayLowCut.type = 'highpass';
    delayLowCut.frequency.value = DELAY.inputLowCut;
    const delay = ctx.createDelay(5.0);
    delay.delayTime.value = DELAY.time;

    const loopLowpass = ctx.createBiquadFilter();
    loopLowpass.type = 'lowpass';
    loopLowpass.frequency.value = DELAY.loopLowpass;
    const loopHighpass = ctx.createBiquadFilter();
    loopHighpass.type = 'highpass';
    loopHighpass.frequency.value = DELAY.loopHighpass;
    const tape = ctx.createWaveShaper();
    tape.curve = makeTapeCurve();
    tape.oversample = '2x';
    const feedback = ctx.createGain();
    feedback.gain.value = DELAY.feedback;

    // Tape wow & flutter: slow, shallow, in tune
    const wow = ctx.createOscillator();
    wow.type = 'sine';
    wow.frequency.value = DELAY.wowRate;
    const wowDepth = ctx.createGain();
    wowDepth.gain.value = DELAY.wowDepth;
    wow.connect(wowDepth);
    wowDepth.connect(delay.delayTime);
    wow.start();

    delayIn.connect(delayLowCut);
    delayLowCut.connect(delay);
    delay.connect(loopLowpass);
    loopLowpass.connect(loopHighpass);
    loopHighpass.connect(tape);
    tape.connect(feedback);
    feedback.connect(delay);

    const delayReturn = ctx.createGain();
    delayReturn.gain.value = DELAY.returnLevel;
    delay.connect(delayReturn); // the first echo returns bright; each later repeat darkens through the loop
    delayReturn.connect(master);
    delayReturn.connect(reverbIn);    // repeats bloom into the room
    E.delayIn = delayIn;

    // ---------- 2. AMBIENT DRONE (Theremin / Essayist voice) ----------
    const droneOsc = ctx.createOscillator();
    droneOsc.type = 'sine';
    droneOsc.frequency.value = droneHzFor();
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 400;
    droneFilter.Q.value = 1.0;
    const dronePanner = ctx.createStereoPanner();
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0;

    // Vibrato: a warm 6Hz shimmer, now about ±9 cents rather than ±26
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 6.0;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 1.4;
    lfo.connect(lfoGain);
    lfoGain.connect(droneOsc.frequency);
    lfo.start();

    // THE QUIET STORM: Somatic Heartbeat/Breath Amplitude LFO (0.2 Hz, one breath every 5s)
    const ampLfo = ctx.createOscillator();
    ampLfo.type = 'sine';
    ampLfo.frequency.value = 0.2;
    const ampLfoGain = ctx.createGain();
    ampLfoGain.gain.value = 0;
    ampLfo.connect(ampLfoGain);
    ampLfoGain.connect(droneGain.gain);
    ampLfo.start();

    droneOsc.connect(droneFilter);
    droneFilter.connect(dronePanner);
    dronePanner.connect(droneGain);
    droneGain.connect(master);
    droneOsc.start();
    Object.assign(E, { droneOsc, droneFilter, lfo, lfoGain, ampLfo, ampLfoGain });

    // ---------- SUBTERRANEAN EQ :: Endogen Soil (brown-noise friction) ----------
    const friction = ctx.createBufferSource();
    friction.buffer = makeSeamlessNoise(ctx, 2, brownNoise(3.8));
    friction.loop = true;
    const frictionFilter = ctx.createBiquadFilter();
    frictionFilter.type = 'lowpass';
    const frictionGain = ctx.createGain();
    frictionGain.gain.value = shared.friction * 0.15;
    frictionFilter.frequency.value = 80 + shared.friction * 1400;
    friction.connect(frictionFilter);
    frictionFilter.connect(frictionGain);
    frictionGain.connect(master);
    friction.start();
    Object.assign(E, { frictionFilter, frictionGain });

    // ---------- NATURAL SOUNDSCAPE ----------
    // Each bed: source -> filter -> swell (relative LFO) -> level. Because the swell
    // rides on top of the level instead of being added to it, "off" is truly silent.
    const makeSwell = (rate, depth) => {
        const swell = ctx.createGain();
        swell.gain.value = 1;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = rate;
        const amt = ctx.createGain();
        amt.gain.value = depth;
        osc.connect(amt);
        amt.connect(swell.gain);
        osc.start();
        return swell;
    };

    // OCEAN EDGE :: brown noise shaped into breaking waves (0.1 Hz, a 10-second wave)
    const ocean = ctx.createBufferSource();
    ocean.buffer = makeSeamlessNoise(ctx, 4, brownNoise(3.5));
    ocean.loop = true;
    const oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = 'bandpass';
    oceanFilter.frequency.value = 320;
    oceanFilter.Q.value = 0.7;
    const oceanSwell = makeSwell(0.1, 0.16);
    const oceanGain = ctx.createGain();
    oceanGain.gain.value = 0;
    ocean.connect(oceanFilter);
    oceanFilter.connect(oceanSwell);
    oceanSwell.connect(oceanGain);
    oceanGain.connect(master);
    oceanGain.connect(reverbIn);
    ocean.start();

    // GENTLE WIND :: pink noise, a soft coastal breeze (0.06 Hz, a 16-second gust)
    const wind = ctx.createBufferSource();
    wind.buffer = makeSeamlessNoise(ctx, 3, pinkNoise);
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 1200;
    windFilter.Q.value = 1.0;
    const windSwell = makeSwell(0.06, 0.26);
    const windPanner = ctx.createStereoPanner();
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    wind.connect(windFilter);
    windFilter.connect(windSwell);
    windSwell.connect(windPanner);
    windPanner.connect(windGain);
    windGain.connect(master);
    wind.start();
    Object.assign(E, { oceanGain, windGain, windPanner });

    // A short white-noise grain for the tactile crackle layer
    const grain = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.06), ctx.sampleRate);
    const gd = grain.getChannelData(0);
    for (let i = 0; i < gd.length; i++) gd[i] = Math.random() * 2 - 1;
    E.grain = grain;

    return E;
}

// ---------- VOICE STEWARDSHIP ----------
function connectSend(ctx, from, to, level) {
    if (!to || !level) return;
    if (level === 1) { from.connect(to); return; }
    const send = ctx.createGain();
    send.gain.value = level;
    from.connect(send);
    send.connect(to);
}

function pruneVoices(E) {
    const now = E.ctx.currentTime;
    if (E.voices.length) E.voices = E.voices.filter((v) => v.end > now);
}

function releaseVoice(E, v) {
    const now = E.ctx.currentTime;
    try {
        v.out.gain.cancelScheduledValues(now);
        v.out.gain.setTargetAtTime(0, now, STEAL_FADE / 4);
        v.sources.forEach((s) => { try { s.stop(now + STEAL_FADE + 0.02); } catch { /* already stopped */ } });
    } catch { /* node already gone */ }
    v.end = now + STEAL_FADE;
}

// A voice is one gesture's output stage: dry to the voice bus, optional sends to
// room and tape, a guaranteed fade before its stop time, and a place in the budget.
function openVoice(E, start, end, { dry = 1, reverb = 1, delay = 1 } = {}) {
    const { ctx } = E;
    pruneVoices(E);
    while (E.voices.length >= MAX_VOICES) {
        const oldest = E.voices.shift();
        // a voice already inside its own final fade is left to finish it
        if (oldest.end - E.ctx.currentTime > TAIL_FADE + 0.01) releaseVoice(E, oldest);
    }
    const out = ctx.createGain();
    const fadeAt = Math.max(start, end - TAIL_FADE);
    out.gain.setValueAtTime(1, fadeAt);
    out.gain.linearRampToValueAtTime(0, end);
    connectSend(ctx, out, E.voiceBus, dry);
    connectSend(ctx, out, E.reverbIn, reverb);
    connectSend(ctx, out, E.delayIn, delay);
    const voice = {
        out,
        start,
        end,
        sources: [],
        play(src, at = start) { src.start(at); src.stop(end); voice.sources.push(src); },
    };
    E.voices.push(voice);
    return voice;
}

// As the field fills, each new gesture enters a little softer, so density reads as
// richness rather than loudness. 1.0 when alone, about -1.5 dB with 20 voices ringing.
const densityTrim = (E) => 1 / Math.sqrt(1 + E.voices.length * 0.02);

const safeNum = (n, fallback) => (typeof n === 'number' && !Number.isNaN(n) ? n : fallback);

export function useSonnetEngine(modeString, eqParams = { friction: 0, avian: 0, crackle: 0, drone: 0 }, currentSteep = 'essence') {
    // A hook instance with no mode borrows voices only; it never retunes the shared instrument.
    const isConductor = Boolean(modeString);
    const eqRef = useRef(eqParams);
    eqRef.current = eqParams;

    // Initialize (or wake) the instrument on interaction
    const initEngine = useCallback(() => {
        const E = live();
        if (E) {
            if (E.ctx.state !== 'running') settle(E.ctx.resume());
            return;
        }
        shared.E = buildEngine();
    }, []);

    // Ambient Drone Tuning Shift Based on Chosen Mode/Environment
    useEffect(() => {
        if (!isConductor) return;
        shared.mode = modeString;
        const E = live();
        if (!E) return;
        E.droneOsc.frequency.setTargetAtTime(droneHzFor(), E.ctx.currentTime, 1.5); // Slow elegant glide
    }, [modeString, isConductor]);

    // SONIC WAYFINDING: Update steep signature when wayfinding position changes
    useEffect(() => {
        if (!isConductor) return;
        shared.steep = STEEP_SONIC_SIGNATURES[currentSteep] || STEEP_SONIC_SIGNATURES.essence;
    }, [currentSteep, isConductor]);

    // Cursor as wind and tide (The 70mm Theremin). Throttled to ~25 Hz: the
    // glides are seconds long, so finer updates only crowd the automation timeline.
    const updateBinauralTracking = useCallback((clientX, clientY) => {
        const E = live();
        if (!E) return;
        const nowMs = performance.now();
        if (nowMs - shared.lastTrack < 40) return;
        shared.lastTrack = nowMs;

        const { innerWidth, innerHeight } = window;
        const normX = Math.min(1, Math.max(0, clientX / innerWidth));
        const normY = Math.min(1, Math.max(0, clientY / innerHeight));
        shared.pointer = { x: normX, y: normY };
        const t = E.ctx.currentTime;

        // X-Axis: wind follows the cursor left-right
        E.windPanner.pan.setTargetAtTime(((normX * 2) - 1) * 0.65, t, 1.2);

        if (shared.ambientActive) {
            // Y-Axis: higher cursor = stronger wind aloft; lower = closer to the shore
            E.windGain.gain.setTargetAtTime(0.025 + ((1 - normY) * 0.045), t, 1.5);
            E.oceanGain.gain.setTargetAtTime(0.018 + (normY * 0.012), t, 2.5);
        }
    }, []);

    // Core Parameter Tracking for Subterranean EQ updates
    useEffect(() => {
        if (!isConductor) return;
        const friction = safeNum(eqParams?.friction, 0);
        shared.friction = friction;
        const E = live();
        if (!E) return;
        const t = E.ctx.currentTime;
        E.frictionGain.gain.setTargetAtTime(friction * 0.15, t, 0.4);
        E.frictionFilter.frequency.setTargetAtTime(80 + friction * 1400, t, 0.4); // Opens up the hiss
        // Avian, Crackle, Drone are read at trigger time (below)
    }, [eqParams, isConductor]);

    // Play a harmonic "bell" for keystrokes :: modulated by Sonic Wayfinding
    const playStrikingBowl = useCallback((keyCode) => {
        const E = live();
        if (!E) return;
        const { ctx } = E;
        const sig = shared.steep;

        // Performant Serenity: no attacks closer than 50ms
        const now = ctx.currentTime;
        if (now - shared.lastStrike < 0.05) return;
        shared.lastStrike = now;

        const scale = scaleFor();
        const noteIndex = Math.abs(Math.floor(safeNum(keyCode, 50))) % scale.length;
        const freq = scale[noteIndex] * sig.pitchShift;
        const t = now + LEAD;
        const end = t + sig.decay + 0.4; // the original ring, then a fade from -43 dB to true silence
        const v = openVoice(E, t, end);

        const osc = ctx.createOscillator();
        osc.type = sig.waveform; // sine for most, triangle for labyrinth
        osc.frequency.value = freq;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = Math.min(freq * sig.filterMult, 16000);

        const panner = ctx.createStereoPanner();
        panner.pan.value = (Math.random() * sig.panWidth * 2) - sig.panWidth; // Mirror narrow, Mosaic wide

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.15 * densityTrim(E), t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + sig.decay);

        osc.connect(filter);
        filter.connect(panner);
        panner.connect(gain);
        gain.connect(v.out);
        v.play(osc);
    }, []);

    const playHarmonicChord = useCallback((index, pitchMultiplier = 1, noteCount = 3) => {
        const E = live();
        if (!E) return;
        const { ctx } = E;

        // Three notes from the pentatonic scale build a resonant cluster
        const scale = scaleFor();
        const base = Math.abs(Math.floor(safeNum(index, 0))) % scale.length;
        const triad = [base, (base + 2) % scale.length, (base + 4) % scale.length].slice(0, noteCount);
        const t = ctx.currentTime + LEAD;
        const trim = densityTrim(E);

        triad.forEach((noteIndex, i) => {
            const isOctaveUp = noteIndex < base; // wrapped notes rise an octave for clarity
            const freq = scale[noteIndex] * (isOctaveUp ? 2 : 1) * pitchMultiplier;
            const v = openVoice(E, t, t + 6.3);

            const osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.value = freq;
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.value = Math.min(freq * 3, 16000);
            const panner = ctx.createStereoPanner();
            panner.pan.value = (Math.random() * 0.8) - 0.4;

            // Envelopes stagger slightly for a cascading triad
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0, t);
            gain.gain.linearRampToValueAtTime((0.08 - (i * 0.02)) * trim, t + 0.05 + (i * 0.1));
            gain.gain.exponentialRampToValueAtTime(0.001, t + 6.0);

            osc.connect(filter);
            filter.connect(panner);
            panner.connect(gain);
            gain.connect(v.out);
            v.play(osc);
        });
    }, []);

    // STEAM :: naming, declaration, manifesto. Four voices bloom through ONE shared
    // envelope/filter/panner, so it reads as a single declarative gesture rather than an
    // arpeggio. A filter envelope opens as it lands: it blooms instead of hitting like a
    // klaxon. Waveform and decay shape are fixed (Steam's identity); only pitch and stereo
    // spread are steep-aware.
    const playSteamDeclaration = useCallback((index) => {
        const E = live();
        if (!E) return;
        const { ctx } = E;
        const sig = shared.steep;
        const scale = scaleFor();
        const root = scale[Math.abs(Math.floor(safeNum(index, 0))) % scale.length] * sig.pitchShift;

        const t = ctx.currentTime + LEAD;
        const attack = 0.024; // decisive, but not a click
        const hold = 0.05;    // a breath at the peak before it lets go
        const decay = 0.6;
        const end = t + attack + hold + decay + 0.12;
        const v = openVoice(E, t, end);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.Q.value = 0.7;
        filter.frequency.setValueAtTime(650, t);
        filter.frequency.linearRampToValueAtTime(2200, t + attack + hold);

        const panner = ctx.createStereoPanner();
        panner.pan.value = (Math.random() * sig.panWidth * 2) - sig.panWidth;

        // Four triangles sum coherently: 0.11 keeps the stacked peak at the old
        // perceived loudness without tipping the bus.
        const peak = 0.11 * densityTrim(E);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(peak, t + attack);
        gain.gain.setValueAtTime(peak, t + attack + hold);
        gain.gain.exponentialRampToValueAtTime(0.001, t + attack + hold + decay);

        filter.connect(panner);
        panner.connect(gain);
        gain.connect(v.out);

        [1, 1.5, 2, 2.25].forEach((ratio) => {
            const osc = ctx.createOscillator();
            osc.type = 'triangle'; // fixed :: Steam's identity
            osc.frequency.value = root * ratio;
            osc.connect(filter);
            v.play(osc);
        });
    }, []);

    // PING™ :: the moment two conditions actually meet and a changed state becomes available.
    // Root + major third (5:4), bell onset, long resonant tail.
    const playPingCrossing = useCallback((index) => {
        const E = live();
        if (!E) return;
        const { ctx } = E;
        const sig = shared.steep;
        const scale = scaleFor();
        const root = scale[Math.abs(Math.floor(safeNum(index, 0))) % scale.length] * sig.pitchShift;
        const t = ctx.currentTime + LEAD;

        [1, 1.25].forEach((ratio, i) => {
            const v = openVoice(E, t, t + 1.95);
            const osc = ctx.createOscillator();
            osc.type = 'sine'; // fixed :: Ping's identity (bell)
            osc.frequency.value = root * ratio;
            const panner = ctx.createStereoPanner();
            panner.pan.value = (i === 0 ? -1 : 1) * sig.panWidth;
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0, t);
            gain.gain.linearRampToValueAtTime(0.09, t + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
            osc.connect(panner);
            panner.connect(gain);
            gain.connect(v.out);
            v.play(osc);
        });
    }, []);

    // ALGORAVE SYNTH: a responsive subtractive synthesizer, played like an instrument
    const playAlgoraveSynth = useCallback((keyCode, synthMode = 'incandescent') => {
        const E = live();
        if (!E) return;
        const { ctx } = E;
        const eq = eqRef.current || {};
        const drone = safeNum(eq.drone, 0);
        const crackle = safeNum(eq.crackle, 0);
        const scale = scaleFor();

        // ORACLE BOOTH LESSON: Algorithmic Melodic Leap & Octave Breathing
        const step = shared.synthIndex++;
        const cycle = Math.floor(step / scale.length);
        const baseIndex = ((step * 2) + cycle) % scale.length;
        const octavePattern = [0.5, 1, 2, 1, 0.5, 1, 2, 4];
        const octave = octavePattern[step % octavePattern.length];
        const freq = scale[baseIndex] * octave;

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const t = ctx.currentTime + LEAD;

        // Environment-specific sound design
        let targetVolume = 0.08;
        let decayTimeConstant = 1.2;
        let filterDropRate = 0.4;
        let wetMix = 1.5;
        let filterStart = 350;

        if (synthMode === 'incandescent') {
            // Fireplace warmth: popping transients, warmer filter, shorter decay
            osc1.type = (safeNum(keyCode, 1) % 2 === 0) ? 'sawtooth' : 'square';
            osc2.type = 'triangle';
            filter.type = 'lowpass';
            filterStart = freq * 8;
            filterDropRate = 0.15;
            targetVolume = 0.05;
            decayTimeConstant = 0.6;
            wetMix = 0.6;
        } else if (synthMode === 'oceanic') {
            // Ocean echo, sonar ping: pure waves, long sweep, deep wet tail
            osc1.type = 'sine';
            osc2.type = 'triangle';
            filter.type = 'bandpass';
            filter.Q.value = 6.0;
            filterStart = freq * 12;
            filterDropRate = 0.5;
            targetVolume = 0.12;
            decayTimeConstant = 2.0;
            wetMix = 2.5;
        } else if (synthMode === 'emergent') {
            // A sound mirror in deep space: glassy, receptive, vast decay
            osc1.type = 'sine';
            osc2.type = 'sawtooth';
            filter.type = 'lowpass';
            filterStart = freq * 6;
            filterDropRate = 1.2;
            targetVolume = 0.04;
            decayTimeConstant = 3.5;
            wetMix = 3.5;
        } else if (synthMode === 'planetary') {
            // Breezy beach evening, bonfire of release: night air, drifting embers
            osc1.type = 'sine';
            osc2.type = 'triangle';
            filter.type = 'lowpass';
            filter.Q.value = 1.2;
            filterStart = freq * 3;
            filterDropRate = 0.8;
            targetVolume = 0.09 + drone * 0.04; // Drone thickens main synth too
            decayTimeConstant = 2.2;
            wetMix = 1.8;
        }

        // Partner oscillator: the sub-octave companion (two octaves down when the
        // Tetrahedral drone is weighted), never sinking below the audible floor.
        const subRatio = synthMode === 'planetary'
            ? (drone > 0.3 ? 0.25 : 0.502)
            : (drone > 0.4 ? 0.25 : 0.501);
        let subFreq = freq * subRatio;
        while (subFreq < SUB_FLOOR_HZ) subFreq *= 2;

        osc1.frequency.value = freq;
        osc2.frequency.value = subFreq;
        filter.frequency.setValueAtTime(Math.min(filterStart, 12000), t);
        filter.frequency.setTargetAtTime(freq, t, filterDropRate);

        // Sends: the wet character scales with the mode, shaped so the tape loop and
        // the room are bathed, never flooded.
        const reverbSend = wetMix * 0.85;
        const delaySend = Math.min(2.0, wetMix * 0.6);

        const attackTime = synthMode === 'planetary' ? 0.07 : 0.04;
        const decayStart = synthMode === 'planetary' ? 0.12 : 0.08;
        // The tail is allowed to finish: stop only once it is ~48 dB below its peak.
        const end = t + decayStart + decayTimeConstant * 5.5;
        const v = openVoice(E, t, end, { reverb: reverbSend, delay: delaySend });

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(targetVolume * densityTrim(E), t + attackTime);
        gain.gain.setTargetAtTime(0, t + decayStart, decayTimeConstant);

        const panner = ctx.createStereoPanner();
        panner.pan.value = (Math.random() * 0.8) - 0.4;

        osc1.connect(filter);
        osc2.connect(filter);
        filter.connect(panner);
        panner.connect(gain);
        gain.connect(v.out);
        v.play(osc1);
        v.play(osc2);

        // Tactile Crackle EQ layer: a filtered noise grain, the pop of a wood ember
        // (was a raw square-wave burst, which read as digital distortion)
        if (crackle > 0.01) {
            const ct = t + 0.004;
            const cv = openVoice(E, ct, ct + 0.09, { reverb: 0, delay: 0 });
            const src = ctx.createBufferSource();
            src.buffer = E.grain;
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.frequency.value = 3000 + Math.random() * 4000;
            bp.Q.value = 1.4;
            const cg = ctx.createGain();
            cg.gain.setValueAtTime(0, ct);
            cg.gain.linearRampToValueAtTime(crackle * 0.09, ct + 0.002);
            cg.gain.setTargetAtTime(0, ct + 0.004, 0.012); // 12ms snap
            src.connect(bp);
            bp.connect(cg);
            cg.connect(cv.out);
            cv.play(src);
        }

        // ORACLE BOOTH LESSON: Algorithmic Ghost Notes (Auditory Shadows), routed to the room
        if (synthMode === 'emergent' || synthMode === 'oceanic') {
            const ghostDelay = 0.055;
            const gt = t + ghostDelay;
            const ghostTc = decayTimeConstant * 1.4;
            const gv = openVoice(E, gt, gt + 0.2 + ghostTc * 5.5, { dry: 0, reverb: reverbSend, delay: delaySend });

            const ghostFreq = scale[(baseIndex + 2) % scale.length] * (octave * 2);
            const ghostOsc = ctx.createOscillator();
            ghostOsc.type = 'sine';
            ghostOsc.frequency.value = ghostFreq;
            const ghostFilter = ctx.createBiquadFilter();
            ghostFilter.type = 'bandpass';
            ghostFilter.frequency.value = Math.min(ghostFreq * 2, 16000);
            const ghostGain = ctx.createGain();
            ghostGain.gain.setValueAtTime(0, gt);
            ghostGain.gain.linearRampToValueAtTime(targetVolume * 0.35, gt + 0.1);
            ghostGain.gain.setTargetAtTime(0, gt + 0.2, ghostTc);
            ghostOsc.connect(ghostFilter);
            ghostFilter.connect(ghostGain);
            ghostGain.connect(gv.out);
            gv.play(ghostOsc);
        }
    }, []);

    // A faint harmonic signature at a random octave while The Sage Considers
    const playConsideringHarmonic = useCallback(() => {
        const E = live();
        if (!E) return;
        const { ctx } = E;
        const scale = scaleFor();
        const baseIndex = Math.floor(Math.random() * scale.length);
        const octaveShift = Math.floor(Math.random() * 3) + 1; // 1, 2, or 3 octaves up
        let freq = scale[baseIndex] * Math.pow(2, octaveShift);
        while (freq > SPARKLE_CEILING_HZ) freq /= 2; // same pitch class, never piercing

        const t = ctx.currentTime + LEAD;
        const v = openVoice(E, t, t + 8.3);
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = freq * 1.5;
        const panner = ctx.createStereoPanner();
        panner.pan.value = (Math.random() * 1.6) - 0.8; // Wide
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.015, t + 2.0); // Faint, slow attack, long trail
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 8.0);
        osc.connect(filter);
        filter.connect(panner);
        panner.connect(gain);
        gain.connect(v.out);
        v.play(osc);
    }, []);

    // Generative "Towhee" Avian Trill (Subterranean EQ integration for Time Symphony)
    const playSandSonnet = useCallback(() => {
        const E = live();
        if (!E) return;
        const { ctx } = E;
        const scale = scaleFor();
        const avianAmount = safeNum(eqRef.current?.avian, 0);
        const trillComplexity = 1 + Math.floor(avianAmount * 6); // 1 breath up to 7 micro-trills

        for (let i = 0; i < trillComplexity; i++) {
            const baseIndex = Math.floor(Math.random() * scale.length);
            const baseMultiplier = 2 + (avianAmount > 0.3 ? 2 : 0);
            const freq = scale[baseIndex] * baseMultiplier + (Math.random() * (avianAmount * 200));
            const at = ctx.currentTime + LEAD + (i * (0.04 + Math.random() * 0.04));
            const v = openVoice(E, at, at + 1.8, { reverb: avianAmount > 0.1 ? 1 : 0, delay: 0 });

            const osc = ctx.createOscillator();
            osc.type = 'sine'; // Gentle, organic whistle
            osc.frequency.setValueAtTime(freq, at);
            osc.frequency.linearRampToValueAtTime(freq * (1.01 + avianAmount * 0.1), at + 0.5);
            const panner = ctx.createStereoPanner();
            panner.pan.value = (Math.random() * 0.8) - 0.4;
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0, at);
            if (trillComplexity > 1) {
                gain.gain.linearRampToValueAtTime(0.005 + (avianAmount * 0.01), at + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.15 + Math.random() * 0.2);
            } else {
                gain.gain.linearRampToValueAtTime(0.003, at + 0.1);
                gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.5);
            }
            osc.connect(panner);
            panner.connect(gain);
            gain.connect(v.out);
            v.play(osc, at);
        }
    }, []);

    // ORACLE BOOTH LESSON: Dedicated Mystical Completion Cue (7-note ascent)
    const playCompletionCue = useCallback(() => {
        const E = live();
        if (!E) return;
        const { ctx } = E;
        const scale = scaleFor();
        const cueOffsets = [0, 2, 4, 5, 7, 9, 10];
        const t0 = ctx.currentTime + LEAD;

        cueOffsets.forEach((offsetSteps, index) => {
            const freq = scale[offsetSteps % scale.length] * Math.pow(2, Math.floor(offsetSteps / scale.length));
            const at = t0 + (index * 0.12);
            const tc = 0.45 + (index * 0.08); // higher notes ring longer
            const v = openVoice(E, at, at + 0.1 + tc * 6);
            const osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.value = freq;
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0, at);
            gain.gain.linearRampToValueAtTime(0.04, at + 0.05);
            gain.gain.setTargetAtTime(0, at + 0.1, tc);
            osc.connect(gain);
            gain.connect(v.out);
            v.play(osc, at);
        });
    }, []);

    // ANCESTRAL RESONANCE: a deep, grounding bell that suspends time when an elder is invoked
    const playAncestralResonance = useCallback((frequency = 174) => {
        const E = live();
        if (!E) return;
        const { ctx } = E;
        const f = Math.max(SUB_FLOOR_HZ, safeNum(frequency, 174));
        const t = ctx.currentTime + LEAD;
        const v = openVoice(E, t, t + 13.8, { delay: 0 });
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(f * 4, t);
        filter.frequency.exponentialRampToValueAtTime(f, t + 2.0);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.18, t + 1.5);           // slow 1.5s swell
        gain.gain.exponentialRampToValueAtTime(0.001, t + 12.0);   // ancient decay
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(v.out);
        v.play(osc);
    }, []);

    const playRootForagingFrequency = useCallback(() => {
        const E = live();
        if (!E) return;
        const { ctx } = E;
        const t = ctx.currentTime + LEAD;
        const v = openVoice(E, t, t + 66.0);
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = 220.0;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 300;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.12, t + 3.0);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 65.0);
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(-0.5, t);
        panner.pan.linearRampToValueAtTime(0.5, t + 60.0);
        osc.connect(filter);
        filter.connect(panner);
        panner.connect(gain);
        gain.connect(v.out);
        v.play(osc);
    }, []);

    const setMasterVolume = useCallback((val) => {
        shared.volume = safeNum(val, MASTER_DEFAULT);
        const E = live();
        if (!E) return;
        E.master.gain.setTargetAtTime(masterTarget(shared.volume), E.ctx.currentTime, 0.12);
    }, []);

    const setAmbientActive = useCallback((isActive) => {
        shared.ambientActive = Boolean(isActive);
        const E = live();
        if (!E) return;
        const t = E.ctx.currentTime;
        const { y } = shared.pointer;
        // The drone stays at rest; the heartbeat breath carries it when ambience is on
        E.ampLfoGain.gain.setTargetAtTime(isActive ? 0.03 : 0, t, 2.0);
        // Ocean and wind arrive like weather and leave completely
        E.oceanGain.gain.setTargetAtTime(isActive ? 0.018 + y * 0.012 : 0, t, 2.0);
        E.windGain.gain.setTargetAtTime(isActive ? 0.025 + (1 - y) * 0.045 : 0, t, 2.0);
    }, []);

    // Time Symphony Mode Override (174Hz Foundation Resonance)
    const setSymphonyTuning = useCallback((isSymphony) => {
        shared.symphony = Boolean(isSymphony);
        const E = live();
        if (!E) return;
        // Leaving the Symphony returns to the current mode's own foundation
        E.droneOsc.frequency.setTargetAtTime(droneHzFor(), E.ctx.currentTime, 1.0);
    }, []);

    // ==========================================
    // SAGE ESSAYIST COMPOSER
    // ==========================================
    // Each mode × flow phase has a sonic personality. The composer glides the ambient
    // drone through these states as the Essayist moves from threshold → opening →
    // current → depth → crystallizing. lfoDepth is a drift amount, now heard in cents
    // (about 0.9 cents per unit) so the drone breathes without leaving the key.
    const MODE_ESSAYIST_PERSONALITIES = {
        incandescent: {
            kindling:      { droneFreq: 264, lfoRate: 0.12, lfoDepth: 4,  filterCutoff: 320, breathRate: 0.18 },
            opening:       { droneFreq: 264, lfoRate: 0.22, lfoDepth: 8,  filterCutoff: 480, breathRate: 0.22 },
            current:       { droneFreq: 396, lfoRate: 0.35, lfoDepth: 14, filterCutoff: 700, breathRate: 0.28 },
            depth:         { droneFreq: 264, lfoRate: 0.18, lfoDepth: 7,  filterCutoff: 420, breathRate: 0.16 },
            crystallizing: { droneFreq: 528, lfoRate: 0.10, lfoDepth: 3,  filterCutoff: 900, breathRate: 0.14 },
        },
        oceanic: {
            // Sub-harmonic pressure → sonar ping resonance → surface light
            kindling:      { droneFreq: 88,  lfoRate: 0.07, lfoDepth: 2,  filterCutoff: 180, breathRate: 0.10 },
            opening:       { droneFreq: 110, lfoRate: 0.12, lfoDepth: 4,  filterCutoff: 280, breathRate: 0.13 },
            current:       { droneFreq: 132, lfoRate: 0.15, lfoDepth: 6,  filterCutoff: 440, breathRate: 0.17 },
            depth:         { droneFreq: 88,  lfoRate: 0.06, lfoDepth: 8,  filterCutoff: 200, breathRate: 0.08 },
            crystallizing: { droneFreq: 220, lfoRate: 0.18, lfoDepth: 3,  filterCutoff: 600, breathRate: 0.14 },
        },
        emergent: {
            // Deep space mirror: absolute quiet → cascading reflections → singular overtone
            kindling:      { droneFreq: 132, lfoRate: 0.04, lfoDepth: 1,  filterCutoff: 200, breathRate: 0.12 },
            opening:       { droneFreq: 132, lfoRate: 0.07, lfoDepth: 2,  filterCutoff: 280, breathRate: 0.15 },
            current:       { droneFreq: 264, lfoRate: 0.09, lfoDepth: 3,  filterCutoff: 500, breathRate: 0.18 },
            depth:         { droneFreq: 176, lfoRate: 0.05, lfoDepth: 2,  filterCutoff: 250, breathRate: 0.10 },
            crystallizing: { droneFreq: 528, lfoRate: 0.06, lfoDepth: 2,  filterCutoff: 800, breathRate: 0.12 },
        },
        planetary: {
            // 176Hz celestial foundation → night sky choir → dawn light
            kindling:      { droneFreq: 176, lfoRate: 0.09, lfoDepth: 3,  filterCutoff: 240, breathRate: 0.15 },
            opening:       { droneFreq: 176, lfoRate: 0.13, lfoDepth: 5,  filterCutoff: 340, breathRate: 0.18 },
            current:       { droneFreq: 220, lfoRate: 0.16, lfoDepth: 7,  filterCutoff: 460, breathRate: 0.22 },
            depth:         { droneFreq: 176, lfoRate: 0.07, lfoDepth: 4,  filterCutoff: 290, breathRate: 0.14 },
            crystallizing: { droneFreq: 352, lfoRate: 0.11, lfoDepth: 3,  filterCutoff: 580, breathRate: 0.16 },
        },
        darkMatter: {
            // Pre-silence → gravitational density → single point of light
            kindling:      { droneFreq: 88,  lfoRate: 0.03, lfoDepth: 1,  filterCutoff: 140, breathRate: 0.08 },
            opening:       { droneFreq: 110, lfoRate: 0.05, lfoDepth: 2,  filterCutoff: 190, breathRate: 0.10 },
            current:       { droneFreq: 132, lfoRate: 0.09, lfoDepth: 3,  filterCutoff: 280, breathRate: 0.13 },
            depth:         { droneFreq: 88,  lfoRate: 0.04, lfoDepth: 2,  filterCutoff: 160, breathRate: 0.08 },
            crystallizing: { droneFreq: 264, lfoRate: 0.07, lfoDepth: 2,  filterCutoff: 380, breathRate: 0.11 },
        },
    };

    // Morph the ambient drone to match the Essayist's current mode × flow phase.
    // All transitions use long time constants so shifts feel like weather, not switches.
    const setEssayistAmbient = useCallback((phase, modeStr) => {
        const E = live();
        if (!E) return;
        const modeKey = MODE_ESSAYIST_PERSONALITIES[modeStr] ? modeStr : 'incandescent';
        const p = MODE_ESSAYIST_PERSONALITIES[modeKey][phase] ?? MODE_ESSAYIST_PERSONALITIES[modeKey].kindling;
        const t = E.ctx.currentTime;
        const driftHz = p.droneFreq * (Math.pow(2, (p.lfoDepth * 0.9) / 1200) - 1);
        E.droneOsc.frequency.setTargetAtTime(p.droneFreq, t, 2.5);
        E.lfo.frequency.setTargetAtTime(p.lfoRate, t, 3.0);
        E.lfoGain.gain.setTargetAtTime(driftHz, t, 3.0);
        E.droneFilter.frequency.setTargetAtTime(p.filterCutoff, t, 2.5);
        E.ampLfo.frequency.setTargetAtTime(p.breathRate, t, 4.0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Brief musical accent when the Essayist crosses a flow phase threshold.
    // Each phase has its own gestural signature :: punctuation in the sonic field.
    const playEssayistTransition = useCallback((phase) => {
        const E = live();
        if (!E) return;
        const { ctx } = E;
        const scale = scaleFor();
        const t = ctx.currentTime + LEAD;

        const note = (freq, start, peak, attack, release, end, sends) => {
            const v = openVoice(E, start, end, sends);
            const osc = ctx.createOscillator();
            osc.type = 'sine';
            osc.frequency.value = freq;
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(peak, start + attack);
            gain.gain.exponentialRampToValueAtTime(0.001, start + release);
            osc.connect(gain);
            gain.connect(v.out);
            v.play(osc, start);
        };

        if (phase === 'breath') {
            // One low swell, about four seconds: rises for two, settles for two. Held quietly
            // under the keystrokes; it marks the pause between the visitor's name and the question.
            note(scale[0], t, 0.03, 2.0, 4.0, t + 4.3, { delay: 0 });
        } else if (phase === 'opening') {
            // Two-note ascending gesture :: "a door has opened"
            [0, 2].forEach((s, i) => {
                const start = t + i * 0.45;
                note(scale[s % scale.length] * 2, start, 0.035, 0.18, 3.0, start + 3.3, { delay: 0 });
            });
        } else if (phase === 'current') {
            // Three-note ascending phrase :: "the current is found"
            [0, 2, 4].forEach((s, i) => {
                const start = t + i * 0.16;
                note(scale[s % scale.length] * 2, start, 0.055, 0.05, 2.2, start + 2.5);
            });
        } else if (phase === 'depth') {
            // Single sub-octave tone :: "dropping into still water"
            note(scale[0] * 0.5, t, 0.09, 1.4, 8.0, t + 8.4, { delay: 0 });
        } else if (phase === 'crystallizing') {
            // Descending → resolving gesture :: "form finding its final shape"
            [4, 2, 3].forEach((s, i) => {
                const start = t + i * 0.38;
                note(scale[s % scale.length] * 2, start, 0.032, 0.12, 4.0, start + 4.3, { delay: 0 });
            });
        }
    }, []);

    // Receptive initialization on any interaction, so the very first keystroke sounds.
    // The listener stays (cheaply) to re-wake the instrument after a phone lock,
    // a Bluetooth handoff, or a browser that suspended the context in the background.
    useEffect(() => {
        shared.users += 1;
        const wake = () => initEngine();
        window.addEventListener('pointerdown', wake, { passive: true });
        window.addEventListener('touchstart', wake, { passive: true });
        window.addEventListener('keydown', wake);

        return () => {
            window.removeEventListener('pointerdown', wake);
            window.removeEventListener('touchstart', wake);
            window.removeEventListener('keydown', wake);
            shared.users -= 1;
            if (shared.users <= 0 && shared.E) {
                const { ctx } = shared.E;
                shared.E = null;
                settle(ctx.close());
            }
        };
    }, [initEngine]);

    return {
        initEngine,
        updateBinauralTracking,
        playStrikingBowl,
        playHarmonicChord,
        playSteamDeclaration,
        playPingCrossing,
        playAlgoraveSynth,
        playSandSonnet,
        playConsideringHarmonic,
        playCompletionCue,
        playAncestralResonance,
        playRootForagingFrequency,
        setMasterVolume,
        setAmbientActive,
        setSymphonyTuning,
        setEssayistAmbient,
        playEssayistTransition,
    };
}

// VAPOR SWEEP :: the breath of a dissolving word (paired with useVaporField's particles).
// Plays through the shared instrument so it honours the visitor's volume and the
// mastering chain. Silent until the instrument has been woken by the visitor.
export function playVaporSweep(rootFreq = 220) {
    const E = live();
    if (!E || E.ctx.state !== 'running') return;
    const { ctx } = E;
    if (!E.vaporNoise) {
        // 0.4s of white noise: longer than the gesture, so it never loops into a buzz
        const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.4), ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        E.vaporNoise = buf;
    }
    const f = Math.min(Math.max(safeNum(rootFreq, 220), 60), 1200);
    const t = ctx.currentTime + LEAD;
    const dur = 0.22;
    const v = openVoice(E, t, t + dur + TAIL_FADE, { reverb: 0.3, delay: 0 });
    const src = ctx.createBufferSource();
    src.buffer = E.vaporNoise;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.Q.value = 1.4;
    filt.frequency.setValueAtTime(f * 9, t);
    filt.frequency.exponentialRampToValueAtTime(f * 2.2, t + dur * 0.75);
    filt.frequency.exponentialRampToValueAtTime(f * 3.5, t + dur);
    const g = ctx.createGain();
    // 0.1 through the master (0.5 by default) lands where the old direct 0.05 sat
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.1 * densityTrim(E), t + dur * 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(v.out);
    v.play(src);
}

// Exposed for verification and tests only
export const __sonicInternals = { compressorMakeupGain, makeSoftClipCurve, shared };
