// Procedural Web Audio sound engine: referee whistle, ball kicks, post clank, and crowd roar.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let crowdGain = null;
  let crowdFilter = null;

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
        initAmbientCrowd();
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function initAmbientCrowd() {
    if (!ctx || crowdGain) return;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 2.5;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    crowdFilter = ctx.createBiquadFilter();
    crowdFilter.type = 'bandpass';
    crowdFilter.frequency.value = 520;
    crowdFilter.Q.value = 0.7;

    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.025;

    src.connect(crowdFilter);
    crowdFilter.connect(crowdGain);
    crowdGain.connect(ctx.destination);
    src.start();
  }

  function unlock() {
    ensureContext();
  }

  function setMuted(flag) {
    muted = Boolean(flag);
    if (crowdGain && ctx) {
      crowdGain.gain.setTargetAtTime(muted ? 0 : 0.025, ctx.currentTime, 0.05);
    }
  }

  function isMuted() {
    return muted;
  }

  function playKick(strength = 0.6) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'triangle';
    const baseFreq = 125 + strength * 45;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);

    gain.gain.setValueAtTime(0.18 + strength * 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  function playPostHit() {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.25);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  function playWhistle(kind = 'kickoff') {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const bursts = kind === 'fulltime' ? [0, 0.22, 0.44] : kind === 'goal' ? [0, 0.16] : [0];
    const dur = kind === 'fulltime' ? 0.16 : 0.22;
    for (let i = 0; i < bursts.length; i += 1) {
      const start = now + bursts[i];
      const len = i === bursts.length - 1 && kind === 'fulltime' ? 0.42 : dur;
      const osc = audio.createOscillator();
      const lfo = audio.createOscillator();
      const lfoGain = audio.createGain();
      const gain = audio.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(2860, start);
      lfo.frequency.setValueAtTime(34, start);
      lfoGain.gain.setValueAtTime(75, start);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.11, start + 0.02);
      gain.gain.setValueAtTime(0.1, start + len - 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + len);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      lfo.start(start);
      osc.stop(start + len + 0.02);
      lfo.stop(start + len + 0.02);
    }
  }

  function playGoalRoar() {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    if (crowdGain && crowdFilter) {
      crowdFilter.frequency.setTargetAtTime(1150, now, 0.08);
      crowdGain.gain.setTargetAtTime(0.24, now, 0.08);
      crowdFilter.frequency.setTargetAtTime(520, now + 2.1, 0.45);
      crowdGain.gain.setTargetAtTime(0.025, now + 2.1, 0.45);
    }
    playWhistle('goal');
  }

  function playNearMissRoar() {
    const audio = ensureContext();
    if (!audio || !crowdGain || !crowdFilter) return;
    const now = audio.currentTime;
    crowdFilter.frequency.setTargetAtTime(860, now, 0.06);
    crowdGain.gain.setTargetAtTime(0.1, now, 0.06);
    crowdFilter.frequency.setTargetAtTime(520, now + 0.7, 0.3);
    crowdGain.gain.setTargetAtTime(0.025, now + 0.7, 0.3);
  }

  return {
    unlock,
    setMuted,
    isMuted,
    playKick,
    playPostHit,
    playWhistle,
    playGoalRoar,
    playNearMissRoar,
  };
}
