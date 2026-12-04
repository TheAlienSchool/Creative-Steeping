import { renderHook, act } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { useSonnetEngine, playVaporSweep, __sonicInternals } from './useSonnetEngine';

const { compressorMakeupGain, makeSoftClipCurve, shared } = __sonicInternals;

describe('Sonnet Engine :: tune-up', () => {
    it('builds one shared instrument and plays every voice without throwing', () => {
        const a = renderHook(() => useSonnetEngine('incandescent', { friction: 0.2, avian: 0.5, crackle: 0.5, drone: 0.5 }, 'summits'));
        const b = renderHook(() => useSonnetEngine('', {})); // a satellite borrows, never retunes
        act(() => { a.result.current.initEngine(); b.result.current.initEngine(); });
        expect(shared.E).toBeTruthy();
        expect(shared.mode).toBe('incandescent');

        const e = a.result.current;
        act(() => {
            e.setAmbientActive(true);
            e.updateBinauralTracking(100, 100);
            e.playStrikingBowl(65);
            e.playHarmonicChord(3);
            e.playSteamDeclaration(2);
            e.playPingCrossing(4);
            ['incandescent', 'oceanic', 'emergent', 'planetary', undefined].forEach((m) => e.playAlgoraveSynth(72, m));
            e.playSandSonnet();
            e.playConsideringHarmonic();
            e.playCompletionCue();
            e.playAncestralResonance(30);
            e.playRootForagingFrequency();
            e.setEssayistAmbient('current', 'oceanic');
            ['opening', 'current', 'depth', 'crystallizing'].forEach((p) => e.playEssayistTransition(p));
            playVaporSweep(220);
            e.setSymphonyTuning(true);
            e.setMasterVolume(3.3);
        });
        expect(shared.E.voices.length).toBeLessThanOrEqual(96);

        a.unmount();
        b.unmount();
        expect(shared.E).toBeNull();
    });

    it('cancels compressor make-up gain (unity for transparent compression)', () => {
        // Hard knee, ratio 20, threshold -4 dB: full-range gain is -3.8 dB, make-up 0.6 of that.
        const g = compressorMakeupGain({ threshold: -4, knee: 0, ratio: 20 });
        expect(20 * Math.log10(g)).toBeCloseTo(0.6 * (4 - 4 / 20), 1);
        expect(compressorMakeupGain({ threshold: -20, knee: 16, ratio: 2.2 })).toBeGreaterThan(1);
    });

    it('soft ceiling is transparent below -2 dBFS and never exceeds -0.3 dBFS', () => {
        const curve = makeSoftClipCurve();
        const at = (s) => curve[Math.round(((s / 2 + 1) / 2) * (curve.length - 1))];
        expect(at(0.5)).toBeCloseTo(0.5, 2);
        expect(Math.max(...curve)).toBeLessThan(0.967);
        expect(Math.min(...curve)).toBeGreaterThan(-0.967);
    });
});
