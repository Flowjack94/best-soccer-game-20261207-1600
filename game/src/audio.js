// audio.js — every sound is synthesised with WebAudio: no audio files.
// Whistle (referee), kick thump, crowd roar and the goal horn are built
// from oscillators and filtered noise, so the game loads nothing.

let ctx = null;
let muted = false;
let crowdGain = null;
let crowdSource = null;

function ensureContext() {
  if (!ctx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    ctx = new AudioContext();
    // A looping crowd bed: brown-ish noise through a low-pass filter,
    // kept quiet; goals push its gain up for a few seconds.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    crowdSource = ctx.createBufferSource();
    crowdSource.buffer = buffer;
    crowdSource.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.0;
    crowdSource.connect(filter);
    filter.connect(crowdGain);
    crowdGain.connect(ctx.destination);
    crowdSource.start();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

// Call from the first user gesture so the browser allows sound.
export function unlockAudio() {
  ensureContext();
}

export function toggleMute() {
  muted = !muted;
  if (crowdGain) crowdGain.gain.value = 0;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone({ freq, freqEnd, type = 'sine', dur, gain, when = 0 }) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + when;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst({ dur, gain, filterFreq, when = 0 }) {
  const ac = ensureContext();
  if (!ac || muted) return;
  const t0 = ac.currentTime + when;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  filter.Q.value = 0.8;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(filter);
  filter.connect(g);
  g.connect(ac.destination);
  src.start(t0);
}

// Referee whistle: `blasts` short peeps (1 = kick-off, 2 = goal, 3 = full time).
export function playWhistle(blasts = 1) {
  for (let i = 0; i < blasts; i++) {
    tone({ freq: 2350, type: 'square', dur: 0.16, gain: 0.055, when: i * 0.24 });
    tone({ freq: 2480, type: 'square', dur: 0.16, gain: 0.04, when: i * 0.24 });
  }
  if (blasts >= 3) tone({ freq: 2350, type: 'square', dur: 0.5, gain: 0.06, when: blasts * 0.24 });
}

export function playKick(power = 0.5) {
  noiseBurst({ dur: 0.09, gain: 0.25 + power * 0.45, filterFreq: 300 });
  tone({ freq: 150, freqEnd: 55, type: 'sine', dur: 0.1, gain: 0.3 + power * 0.3 });
}

export function playBounce() {
  noiseBurst({ dur: 0.05, gain: 0.12, filterFreq: 500 });
}

// The crowd swells after a goal and slowly settles back to a murmur.
export function playCrowdCheer(intensity = 1) {
  const ac = ensureContext();
  if (!ac || muted || !crowdGain) return;
  const t = ac.currentTime;
  crowdGain.gain.cancelScheduledValues(t);
  crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
  crowdGain.gain.linearRampToValueAtTime(0.05 + 0.11 * intensity, t + 0.25);
  crowdGain.gain.exponentialRampToValueAtTime(0.012, t + 6);
  noiseBurst({ dur: 0.7, gain: 0.16 * intensity, filterFreq: 900 });
}

// Two-note stadium horn after a goal.
export function playGoalHorn() {
  tone({ freq: 392, type: 'sawtooth', dur: 0.55, gain: 0.05 });
  tone({ freq: 523, type: 'sawtooth', dur: 0.7, gain: 0.05, when: 0.12 });
  tone({ freq: 392, type: 'sawtooth', dur: 0.4, gain: 0.04, when: 0.55 });
}

export function playClick() {
  tone({ freq: 880, dur: 0.06, gain: 0.08 });
}
