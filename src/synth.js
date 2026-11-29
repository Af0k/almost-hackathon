import { CONFIG } from './config.js';

// Each sound is a list of parts: [type, freq0, freq1, start, dur, gain] (type 'noise' = filtered white noise).
export const SOUNDS = {
  chaseStart: [['sawtooth', 220, 110, 0, 0.5, 0.45], ['sawtooth', 233, 116, 0, 0.5, 0.35], ['noise', 500, 120, 0, 0.4, 0.4]], // he saw you: a dissonant stab
  chasePulse: [['sawtooth', 73, 70, 0, 0.2, 0.22], ['sine', 146, 140, 0, 0.15, 0.15]], // low driving pulse while he chases
  heartbeat: [['sine', 60, 40, 0, 0.12, 1], ['sine', 55, 38, 0.18, 0.14, 0.8]],
  moan: [['sawtooth', 150, 90, 0, 0.5, 0.35]],
  hit: [['noise', 600, 200, 0, 0.25, 0.9], ['sine', 120, 50, 0, 0.3, 0.8]],
  swing: [['noise', 3500, 700, 0, 0.35, 0.9], ['sawtooth', 220, 110, 0, 0.25, 0.25]], // a heavy whoosh: louder and longer than before, so the lunge is heard
  miss: [['noise', 900, 250, 0, 0.25, 0.6], ['sawtooth', 130, 80, 0.05, 0.4, 0.35]], // blade into air, then a grunt
  bump: [['sine', 85, 45, 0, 0.18, 1], ['noise', 900, 250, 0, 0.12, 0.9], ['square', 140, 70, 0, 0.1, 0.4], ['sawtooth', 130, 80, 0.08, 0.35, 0.3]], // the blade knocks into a wall or a sill, then a grunt
  hitWindow: [['noise', 2500, 600, 0, 0.3, 0.8], ['square', 160, 60, 0, 0.2, 0.5]],
  vaultFast: [['noise', 900, 300, 0, 0.3, 1], ['square', 140, 60, 0, 0.3, 0.8], ['sine', 90, 45, 0, 0.3, 1]],
  vaultMedium: [['noise', 900, 300, 0, 0.3, 0.5], ['square', 140, 60, 0, 0.3, 0.4], ['sine', 90, 45, 0, 0.3, 0.5]],
  vaultSlow: [['noise', 900, 300, 0, 0.3, 0.2], ['sine', 90, 45, 0, 0.3, 0.2]],
  hunterVault: [['noise', 700, 250, 0, 0.35, 0.9], ['square', 110, 50, 0, 0.35, 0.7], ['sine', 80, 40, 0, 0.35, 0.9]],
  stage: [['square', 523, 523, 0, 0.12, 0.3], ['square', 784, 784, 0.12, 0.3, 0.3]],
  chest: [['square', 220, 180, 0, 0.15, 0.3], ['noise', 1500, 800, 0.1, 0.2, 0.3]],
  quizOk: [['triangle', 660, 660, 0, 0.1, 0.4], ['triangle', 990, 990, 0.1, 0.25, 0.4]], // a short rising chime, the opposite of failBang
  pickup: [['triangle', 600, 900, 0, 0.15, 0.4]],
  heal: [['sine', 440, 440, 0, 0.15, 0.4], ['sine', 554, 554, 0.15, 0.15, 0.4], ['sine', 659, 659, 0.3, 0.25, 0.4]],
  palletDrop: [['noise', 1500, 600, 0, 0.04, 1], ['noise', 1100, 450, 0.06, 0.04, 0.8], ['noise', 800, 300, 0.12, 0.04, 0.6], ['noise', 500, 200, 0.18, 0.05, 0.4], ['square', 110, 60, 0, 0.15, 0.5], ['sine', 90, 40, 0, 0.25, 1]],
  palletStun: [['sawtooth', 80, 115, 0, 0.15, 0.5], ['sawtooth', 115, 62, 0.12, 0.8, 0.5], ['square', 172, 92, 0.12, 0.7, 0.12], ['noise', 500, 180, 0, 0.6, 0.35]], // the hunter groans (DBD): low and long, unlike the survivor's moan
  palletKick: [['sine', 95, 40, 0, 0.22, 1], ['noise', 700, 200, 0, 0.15, 0.8], ['noise', 2200, 900, 0.02, 0.05, 0.3]], // a boot into wood: heavy thud, a little crack
  palletBreak: [['noise', 1400, 300, 0, 0.3, 0.8], ['square', 180, 70, 0.05, 0.2, 0.4]],
  lockerSlow: [['sawtooth', 260, 380, 0, 0.5, 0.06], ['sawtooth', 380, 250, 0.45, 0.45, 0.05], ['square', 140, 90, 0.9, 0.08, 0.1]], // a slow, quiet creak, then a soft click
  lockerLoud: [['sawtooth', 420, 300, 0, 0.12, 0.25], ['square', 160, 70, 0.1, 0.2, 0.6], ['noise', 1200, 300, 0.1, 0.25, 0.9], ['sine', 90, 40, 0.1, 0.3, 0.8]], // a short creak and a slam
  creak: [['sawtooth', 320, 520, 0, 0.5, 0.25], ['sawtooth', 480, 300, 0.4, 0.5, 0.2]], // the hunter pulls a locker door
  powered: [['square', 110, 110, 0, 0.6, 0.3], ['sine', 220, 220, 0, 0.6, 0.4]], // the gates get power: a low hum switches on
  gateCreak: [['sawtooth', 70, 95, 0, 0.5, 0.3], ['sawtooth', 95, 62, 0.5, 0.5, 0.3], ['sawtooth', 62, 88, 1, 0.5, 0.3], ['sawtooth', 88, 55, 1.5, 0.5, 0.3], ['square', 340, 410, 0, 0.7, 0.05], ['square', 410, 300, 0.7, 0.7, 0.05], ['square', 300, 380, 1.4, 0.6, 0.05], ['noise', 400, 150, 0, 2, 0.35]], // old rusty metal grinding for the whole GATE_SLIDE_TIME
  siren: [['sawtooth', 500, 900, 0, 0.6, 0.35], ['sawtooth', 900, 500, 0.6, 0.6, 0.35], ['sawtooth', 500, 900, 1.2, 0.6, 0.35]], // a gate opens: the whole map hears it
  hatchOpen: [['sine', 70, 70, 0, 1.2, 0.6], ['triangle', 140, 105, 0, 1.2, 0.25]],
  hatchHum: [['sine', 65, 60, 0, 0.45, 0.35], ['noise', 300, 200, 0, 0.45, 0.1]], // a low drone from below
  blind: [['sawtooth', 1200, 300, 0, 0.35, 0.3]],
  failBang: [['noise', 2500, 150, 0, 0.5, 1], ['sine', 75, 30, 0, 0.6, 1], ['square', 400, 80, 0, 0.12, 0.5], ['noise', 4000, 2000, 0.08, 0.15, 0.4]],
};

export function createSynth() {
  let ac = null, out = null, noise = null;
  const part = ([type, f0, f1, t0, dur, vol]) => {
    const t = ac.currentTime + t0, g = ac.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    let src;
    if (type === 'noise') {
      src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
      const f = ac.createBiquadFilter(); f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
      src.connect(f); f.connect(g);
    } else {
      src = ac.createOscillator(); src.type = type;
      src.frequency.setValueAtTime(f0, t); src.frequency.exponentialRampToValueAtTime(f1, t + dur);
      src.connect(g);
    }
    g.connect(out); src.start(t); src.stop(t + dur);
  };
  return {
    unlock() {
      if (ac) return;
      ac = new AudioContext(); out = ac.createGain(); out.gain.value = CONFIG.MASTER_VOLUME; out.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      ac.resume?.();
    },
    play(name) {
      if (!ac) return;
      for (const p of SOUNDS[name] ?? []) part(p);
    },
  };
}
