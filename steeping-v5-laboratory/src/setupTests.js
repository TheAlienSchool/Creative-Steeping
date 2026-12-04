import '@testing-library/jest-dom';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// Mock AudioContext for the Sonnet Engine (covers the full mastering graph)
const mockParam = () => ({
  value: 0,
  setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(),
  exponentialRampToValueAtTime: vi.fn(), cancelScheduledValues: vi.fn(),
});
const mockNode = (params = []) => {
  const node = { connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn() };
  params.forEach((p) => { node[p] = mockParam(); });
  return node;
};
window.AudioContext = class {
  constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 48000; this.destination = mockNode(); }
  resume() { return Promise.resolve(); }
  close() { this.state = 'closed'; return Promise.resolve(); }
  createGain() { return mockNode(['gain']); }
  createOscillator() { return mockNode(['frequency', 'detune']); }
  createBiquadFilter() { return mockNode(['frequency', 'Q', 'gain']); }
  createStereoPanner() { return mockNode(['pan']); }
  createDelay() { return mockNode(['delayTime']); }
  createConvolver() { return mockNode(); }
  createWaveShaper() { return mockNode(); }
  createBufferSource() { return mockNode(['playbackRate']); }
  createDynamicsCompressor() { return mockNode(['threshold', 'knee', 'ratio', 'attack', 'release']); }
  createBuffer(channels, length) { const data = Array.from({ length: channels }, () => new Float32Array(length)); return { getChannelData: (c) => data[c] }; }
};
window.webkitAudioContext = window.AudioContext;

// Mock matchMedia
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(), // deprecated
    removeListener: vi.fn(), // deprecated
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// Automatically clean up react components after each test
afterEach(() => {
  cleanup();
});
