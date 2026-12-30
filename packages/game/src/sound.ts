import type { Skill } from "./config"

// Shape a short burst of noise for each action. No samples or background music.
export function createSound() {
  let ctx: AudioContext | undefined
  let noise: AudioBuffer | undefined
  let enabled = true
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
  function play(type: Skill | "jump") {
    if (!enabled || !ctx || !noise) return
    const [from, to, duration] = {
      bolt: [2560, 290, 0.39],
      strike: [930, 96, 0.18],
      wall: [310, 1980, 0.48],
      jump: [200, 610, 0.14],
    }[type]
    const t = ctx.currentTime
    const source = ctx.createBufferSource()
    source.buffer = noise
    const filter = ctx.createBiquadFilter()
    filter.type = "bandpass"
    filter.frequency.setValueAtTime(from, t)
    filter.frequency.exponentialRampToValueAtTime(to, t + duration)
    filter.Q.value = type === "wall" ? 10 : 2
    const envelope = ctx.createGain()
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(type === "jump" ? 0.21 : 0.57, t + 0.025)
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    source.connect(filter).connect(envelope).connect(ctx.destination)
    source.start(t)
    source.stop(t + duration)
  }
  return {
    unlock,
    play,
    toggle() {
      enabled = !enabled
      if (enabled) unlock()
      else if (ctx) void ctx.suspend()
      return enabled
    },
  }
}
