import type { BattleEvent } from "./combat"

// Sweeps of filtered white noise. Times are in seconds; delay offsets a layer
// from the release, not from the end of the preceding layer.
type Sweep = [
  from: number,
  to: number,
  duration: number,
  gain?: number,
  q?: number,
  delay?: number,
  attack?: number,
]
const sounds: Record<BattleEvent["kind"], Sweep[]> = {
  bolt: [[2560, 290, 0.39]],
  strike: [[930, 96, 0.18]],
  wall: [[310, 1980, 0.48, 0.57, 10]],
  jump: [[200, 610, 0.14, 0.21]],
  slash: [[4700, 650, 0.21]],
  impact: [[680, 76, 0.16, 0.57, 2, 0, 0.005]],
  fall: [[430, 52, 0.38]],
  break: [[5900, 240, 0.38]],
  burst: [[1600, 150, 0.18]],
  block: [[4500, 2500, 0.15]],
  cleave: [
    [290, 2800, 0.32, 0.48, 1, 0, 0.085],
    [5200, 2200, 0.21, 0.38, 8, 0.08],
  ],
  wave: [
    [2200, 140, 0.41, 0.46, 1.2],
    [3900, 900, 0.48, 0.4, 7],
  ],
  smash: [
    [410, 65, 0.28, 0.66, 0.9, 0, 0.006],
    [3100, 660, 0.1, 0.39, 5],
  ],
  // The armor snaps shut before the thunder rolls.
  guard: [
    [5200, 1240, 0.12, 0.47, 3, 0, 0.003],
    [2200, 4800, 0.16, 0.35, 6, 0.046],
    [310, 55, 0.66, 0.7, 0.85, 0.04],
  ],
  tackle: [
    [1050, 130, 0.45, 0.56, 1],
    [3700, 380, 0.22, 0.32, 3, 0.06],
  ],
  cut: [
    [5400, 1020, 0.12, 0.42],
    [3500, 590, 0.155, 0.46, 2, 0.07],
  ],
  veil: [
    [810, 140, 0.2, 0.52, 1, 0, 0.004],
    [1600, 4800, 0.54, 0.24, 0.65],
  ],
  star: [0, 0.05, 0.1].map((delay) => [6800, 1350, 0.14, 0.39, 6, delay, 0.008]),
  punch: [[1150, 170, 0.14, 0.46, 1.1]],
  blast: [
    [260, 38, 0.76, 0.84, 0.65, 0, 0.008],
    [2600, 190, 0.56, 0.36, 0.7],
    [4200, 620, 0.21, 0.23, 1.5, 0.13],
  ],
  fireball: [
    [970, 82, 0.49, 0.52, 0.65],
    [3300, 310, 0.26, 0.25, 1, 0.05],
  ],
  iceBlade: [
    [4700, 1700, 0.3, 0.39, 3],
    [3700, 7200, 0.22, 0.51, 14, 0.04],
  ],
  spikes: [0, 0.046, 0.093, 0.15].map((delay) => [
    2400 + 24000 * delay,
    610,
    0.24,
    0.37,
    3,
    delay,
    0.004,
  ]),
  frost: [
    [5200, 840, 0.48, 0.32, 3],
    [1360, 6800, 0.31, 0.45, 10, 0.035],
  ],
  jab: [[1630, 300, 0.13, 0.44, 2.8, 0, 0.009]],
  // One bowstring and a spreading hiss, not five simultaneous full-volume shots.
  volley: [
    [2600, 230, 0.17, 0.53, 4, 0, 0.004],
    [1200, 5300, 0.35, 0.26, 1.3, 0.025, 0.06],
  ],
  arrow: [
    [2180, 310, 0.14, 0.48, 4, 0, 0.003],
    [5700, 1240, 0.27, 0.32, 6],
  ],
  shift: [
    [210, 3200, 0.145, 0.49, 2, 0, 0.076],
    [2900, 130, 0.24, 0.44, 2, 0.087, 0.005],
  ],
  tiger: [
    [430, 115, 0.43, 0.63, 0.85],
    [2200, 520, 0.31, 0.38, 2, 0.044],
  ],
  kick: [[790, 128, 0.25, 0.46, 0.95]],
  spin: [
    [660, 2500, 0.2, 0.34, 1],
    [1700, 120, 0.31, 0.45, 1.3, 0.115],
  ],
  chase: [
    [940, 3100, 0.24, 0.46, 5],
    [1900, 255, 0.41, 0.47, 4, 0.09],
  ],
}

export function createSound() {
  let ctx: AudioContext | undefined
  let noise: AudioBuffer | undefined
  let enabled = true
  const playing = new Set<AudioBufferSourceNode>()
  function stop() {
    for (const source of playing) source.stop()
    playing.clear()
  }
  function unlock() {
    if (!enabled || !window.AudioContext) return
    if (!ctx) {
      ctx = new AudioContext()
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const samples = noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    }
    if (ctx.state === "suspended") void ctx.resume()
  }
  function play(type: BattleEvent["kind"]) {
    if (!enabled || !ctx || !noise) return
    const now = ctx.currentTime
    for (const layer of sounds[type]) {
      const [from, to, duration, gain = 0.57, q = 2, delay = 0, attack = 0.025] = layer
      const t = now + delay
      const source = ctx.createBufferSource()
      source.buffer = noise
      const filter = ctx.createBiquadFilter()
      filter.type = "bandpass"
      filter.frequency.setValueAtTime(from, t)
      filter.frequency.exponentialRampToValueAtTime(to, t + duration)
      filter.Q.value = q
      const envelope = ctx.createGain()
      envelope.gain.setValueAtTime(0, t)
      envelope.gain.linearRampToValueAtTime(gain, t + attack)
      envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration)
      source.connect(filter).connect(envelope).connect(ctx.destination)
      playing.add(source)
      source.onended = () => playing.delete(source)
      // Decorrelate simultaneous impacts and layers sharing the same noise buffer.
      source.start(t, Math.random() * (noise.duration - duration))
      source.stop(t + duration)
    }
  }
  return {
    unlock,
    play,
    stop,
    toggle() {
      enabled = !enabled
      if (enabled) unlock()
      else stop()
      return enabled
    },
  }
}
