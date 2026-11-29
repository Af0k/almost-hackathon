import { CONFIG } from './config.js';
import { hunterPresent } from './game.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const MAP = { failBang: 'failBang', quizOk: 'quizOk', moan: 'moan', hit: 'hit', hitWindow: 'hitWindow', swing: 'swing', miss: 'miss', hunterVault: 'hunterVault', stage: 'stage', teamStage: 'stage', chest: 'chest', heal: 'heal', pickup: 'pickup', blind: 'blind', palletDrop: 'palletDrop', palletStun: 'palletStun', palletBreak: 'palletBreak', palletKick: 'palletKick', lockerCreak: 'creak', grab: 'hit' };

export function beatInterval(d) {
  if (d > CONFIG.TERROR_RADIUS) return null;
  return CONFIG.HEARTBEAT_FAST + (CONFIG.HEARTBEAT_SLOW - CONFIG.HEARTBEAT_FAST) * clamp((d - 2) / (CONFIG.TERROR_RADIUS - 2), 0, 1);
}

export function createSound(synth) {
  let muted = false, nextBeat = 0, seen = null;
  const play = (n) => { if (!muted) synth.play(n); };
  return {
    tick(s) {
      if (s !== seen) { seen = s; nextBeat = 0; } // restart = new state object
      for (const e of s.events.splice(0)) {
        if (e.quiet || e.kind === 'quiet') continue; // Тихо й швидко: no sound at all
        const n = e.type === 'vault' ? 'vault' + e.kind[0].toUpperCase() + e.kind.slice(1) : e.type === 'lockerIn' || e.type === 'lockerOut' ? (e.kind === 'fast' ? 'lockerLoud' : 'lockerSlow') : MAP[e.type];
        if (n) play(n);
      }
      const iv = !hunterPresent(s) ? null : beatInterval(Math.hypot(s.hunter.x - s.survivor.x, s.hunter.y - s.survivor.y));
      if (iv !== null && s.now >= nextBeat) { play('heartbeat'); nextBeat = s.now + iv; }
    },
    setMuted(b) { muted = b; },
    muted: () => muted,
  };
}
