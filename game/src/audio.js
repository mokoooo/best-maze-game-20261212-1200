// Procedural WebAudio: every sound is synthesized in code — footsteps, shard
// chimes, the key arpeggio, the gate unlocking, wisp hits and a low ambient pad.
import { makeRng } from './rng.js';

let context = null;
let master = null;
let muted = false;
const noiseRng = makeRng(424242);

export function unlockAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  context = new AudioCtor();
  master = context.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(context.destination);
  startAmbientPad();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone({ freq, endFreq, type = 'sine', seconds = 0.18, gain = 0.16, delay = 0 }) {
  if (!context) return;
  const start = context.currentTime + delay;
  const osc = context.createOscillator();
  const amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + seconds);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(master);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

function noiseBurst({ seconds = 0.12, gain = 0.1, delay = 0, lowpass = 900 }) {
  if (!context) return;
  const start = context.currentTime + delay;
  const frames = Math.max(1, Math.floor(context.sampleRate * seconds));
  const buffer = context.createBuffer(1, frames, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (noiseRng() * 2 - 1) * (1 - i / frames);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const amp = context.createGain();
  amp.gain.value = gain;
  source.connect(filter).connect(amp).connect(master);
  source.start(start);
}

function startAmbientPad() {
  // Two detuned triangles through a slow filter: a cave breathing, kept very quiet.
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;
  const amp = context.createGain();
  amp.gain.value = 0.035;
  filter.connect(amp).connect(master);
  for (const freq of [110, 164.81, 220.5]) {
    const osc = context.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    osc.connect(filter);
    osc.start();
  }
  const lfo = context.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = context.createGain();
  lfoGain.gain.value = 130;
  lfo.connect(lfoGain).connect(filter.frequency);
  lfo.start();
}

export const sounds = {
  step() { noiseBurst({ seconds: 0.05, gain: 0.035, lowpass: 520 }); },
  bump() { tone({ freq: 92, endFreq: 60, type: 'triangle', seconds: 0.09, gain: 0.08 }); },
  shard() {
    tone({ freq: 1174.66, seconds: 0.22, gain: 0.11 });
    tone({ freq: 1760, seconds: 0.3, gain: 0.07, delay: 0.05 });
  },
  key() {
    [659.25, 783.99, 987.77, 1318.51].forEach((freq, i) =>
      tone({ freq, type: 'triangle', seconds: 0.34, gain: 0.13, delay: i * 0.09 }));
  },
  lantern() { tone({ freq: 523.25, endFreq: 783.99, type: 'triangle', seconds: 0.4, gain: 0.1 }); },
  locked() {
    tone({ freq: 196, type: 'square', seconds: 0.12, gain: 0.05 });
    tone({ freq: 185, type: 'square', seconds: 0.16, gain: 0.05, delay: 0.13 });
    noiseBurst({ seconds: 0.08, gain: 0.06, lowpass: 2400 });
  },
  unlock() {
    noiseBurst({ seconds: 0.25, gain: 0.08, lowpass: 700 });
    [392, 523.25, 659.25, 783.99].forEach((freq, i) =>
      tone({ freq, type: 'triangle', seconds: 0.5, gain: 0.12, delay: 0.08 + i * 0.11 }));
  },
  wispHit() {
    tone({ freq: 880, endFreq: 220, type: 'sawtooth', seconds: 0.4, gain: 0.09 });
    noiseBurst({ seconds: 0.3, gain: 0.09, lowpass: 1600 });
  },
  wispNear() { tone({ freq: 1567.98, endFreq: 2093, seconds: 0.16, gain: 0.025 }); },
  levelClear() {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, i) =>
      tone({ freq, type: 'triangle', seconds: 0.55, gain: 0.13, delay: i * 0.12 }));
  },
  gameClear() {
    [392, 523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1567.98].forEach((freq, i) =>
      tone({ freq, type: 'triangle', seconds: 0.7, gain: 0.13, delay: i * 0.16 }));
  },
  click() { tone({ freq: 740, seconds: 0.07, gain: 0.06 }); },
};
