const SFX = {
  jump: [256, 410, 0.09, 'triangle'],
  hit: [190, 56, 0.11, 'square'],
  heavy: [126, 36, 0.19, 'sawtooth'],
  block: [560, 230, 0.09, 'triangle'],
  break: [290, 65, 0.27, 'square'],
  round: [392, 586, 0.31, 'triangle'],
};

export function createAudio() {
  let context;
  let output;
  let muted = false;

  return {
    activate() {
      if (!globalThis.AudioContext) return;
      if (!context) {
        context = new AudioContext();
        output = context.createGain();
        output.gain.value = muted ? 0 : 0.13;
        output.connect(context.destination);
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
    },
    mute(value) {
      muted = value;
      if (output) output.gain.value = muted ? 0 : 0.13;
    },
    play(events) {
      if (muted || context?.state !== 'running') return;
      for (const event of events) {
        const [start, end, duration, wave] = SFX[event.type];
        const oscillator = context.createOscillator();
        const level = context.createGain();
        const now = context.currentTime;
        oscillator.type = wave;
        oscillator.frequency.setValueAtTime(start, now);
        oscillator.frequency.exponentialRampToValueAtTime(end, now + duration);
        level.gain.setValueAtTime(0.55, now);
        level.gain.exponentialRampToValueAtTime(0.001, now + duration);
        oscillator.connect(level).connect(output);
        oscillator.start(now);
        oscillator.stop(now + duration);
      }
    },
  };
}
