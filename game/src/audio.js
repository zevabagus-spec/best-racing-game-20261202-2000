// Synthesised sound, no audio files: a two-oscillator engine whose pitch follows the player's
// speed, short beeps for the start lights, a chime at each lap and a scrape noise while the
// car drifts or runs the grass. The context is created lazily on the first start signal,
// because browsers only allow audio after a gesture.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.noiseGain = null;
  }

  /** Create the context and the looping engine/noise nodes. Safe to call repeatedly. */
  unlock() {
    if (this.ctx !== null) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (AudioCtor === undefined) return;
    const ctx = new AudioCtor();
    this.ctx = ctx;
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(ctx.destination);
    this.engineOsc.start();

    const noiseLength = ctx.sampleRate * 0.5;
    const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLength; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 900;
    this.noiseGain = ctx.createGain();
    this.noiseGain.gain.value = 0;
    noise.connect(noiseFilter).connect(this.noiseGain).connect(ctx.destination);
    noise.start();
  }

  /** Follow the player's car: pitch and volume from speed, scrape from drift and grass. */
  update(player, racing) {
    if (this.ctx === null) return;
    const t = this.ctx.currentTime;
    const speedRatio = Math.min(1, player.speed() / player.topSpeed);
    this.engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.028 + speedRatio * 0.05 : 0.012, t, 0.09);
    const scrape = player.drifting || (player.onGrass && player.speed() > 60) ? 0.05 : 0;
    this.noiseGain.gain.setTargetAtTime(scrape, t, 0.05);
  }

  /** One short square-wave beep; the go signal is higher and longer. */
  beep(final) {
    if (this.ctx === null) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = final ? 880 : 440;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (final ? 0.5 : 0.18));
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (final ? 0.55 : 0.2));
  }

  /** A two-note chime when a lap is banked. */
  lapChime() {
    if (this.ctx === null) return;
    const ctx = this.ctx;
    for (const [offset, freq] of [[0, 660], [0.11, 990]]) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.05, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.25);
    }
  }

  /** Silence the loops when a race is not running. */
  idle() {
    if (this.ctx === null) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.1);
    this.noiseGain.gain.setTargetAtTime(0, t, 0.05);
  }
}
