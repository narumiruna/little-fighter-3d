import type { BattleEvent } from "./combat"

// Shape a short burst of noise for each action. No samples or background music.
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
    const [from, to, duration] = {
      bolt: [2560, 290, 0.39],
      strike: [930, 96, 0.18],
      wall: [310, 1980, 0.48],
      jump: [200, 610, 0.14],
      slash: [4700, 650, 0.21],
      parry: [600, 3800, 0.13],
      rush: [1300, 90, 0.34],
      impact: [680, 76, 0.16],
      fall: [430, 52, 0.38],
      break: [5900, 240, 0.38],
      burst: [1600, 150, 0.18],
      block: [4500, 2500, 0.15],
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
    envelope.gain.linearRampToValueAtTime(
      type === "jump" ? 0.21 : 0.57,
      t + (type === "impact" ? 0.005 : 0.025),
    )
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    source.connect(filter).connect(envelope).connect(ctx.destination)
    playing.add(source)
    source.onended = () => playing.delete(source)
    source.start(t)
    source.stop(t + duration)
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
