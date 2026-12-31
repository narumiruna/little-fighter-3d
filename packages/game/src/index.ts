import { PCFShadowMap, Scene, WebGLRenderer } from "three"
import { createView } from "./camera"
import { Clock } from "./clock"
import type { BattleEvent } from "./combat"
import type { Skill } from "./config"
import { buildCourt } from "./court"
import { createDummy } from "./dummy"
import type { Facing } from "./fighter"
import { Game, type Mode } from "./game"
import { createHud } from "./hud"
import { bindInput } from "./input"
import { createMage } from "./mage"
import { createMagic } from "./magic"
import { createSound } from "./sound"
import { createSwordsman } from "./swordsman"
import "./style.css"

function element<T extends HTMLElement = HTMLElement>(id: string) {
  const el = document.getElementById(id)
  if (!el) throw new Error(`Missing #${id}`)
  return el as T
}

const loading = element("loading")
async function start() {
  const canvas = element<HTMLCanvasElement>("arena")
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const scene = new Scene()
  const view = createView()
  const [court, mage, sword] = await Promise.all([
    buildCourt(scene),
    createMage(scene),
    createSwordsman(scene),
  ])
  const dummy = createDummy(scene)
  const magic = createMagic(scene, view.camera, court)
  const sound = createSound()
  let game = new Game("duel")
  let screen: "home" | "playing" | "paused" | "finished" = "home"
  let last = performance.now()
  let clock = new Clock(last)

  function render(dt: number, events: BattleEvent[] = []) {
    view.follow(game, canvas.clientWidth / canvas.clientHeight, dt)
    court.update(game)
    const tip = mage(game.player, dt)
    sword(game.mode === "duel" ? game.opponent : null, dt)
    dummy(game.mode === "target" ? game.opponent : null)
    magic.update(game, tip, events)
    for (const event of events) sound.play(event.kind)
    if (screen !== "home") hud.update(game, view.enemyDirection(game))
    renderer.render(scene, view.camera)
  }
  function resize() {
    renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    render(0)
  }
  function resetClock() {
    input.clear()
    last = performance.now()
    clock = new Clock(last)
  }
  function enter(mode?: Mode) {
    game = new Game(mode ?? "duel")
    view.reset()
    magic.reset()
    sound.stop()
    screen = mode ? "playing" : "home"
    if (mode) {
      sound.unlock()
      hud.play(mode)
    } else hud.home()
    render(0)
    resetClock()
  }
  function pause() {
    if (screen !== "playing" || game.result) return
    screen = "paused"
    resetClock()
    hud.pause(game.mode)
  }
  function resume() {
    if (screen !== "paused") return
    screen = "playing"
    resetClock()
    hud.play(game.mode)
  }
  function switchView() {
    if (screen !== "playing") return
    game.wide = !game.wide
    view.follow(game, view.camera.aspect)
  }
  function use(skill: Skill, x?: number, y?: number, facing?: Facing) {
    if (screen !== "playing") return
    const target = x === undefined || y === undefined ? undefined : view.target(game, x, y)
    clock.queue(performance.now(), { skill, target, facing })
  }
  function jump() {
    if (screen === "playing") clock.queue(performance.now(), { skill: "jump" })
  }
  const input = bindInput(canvas, {
    paused: () => screen !== "playing",
    togglePause: () => (screen === "paused" ? resume() : pause()),
    view: switchView,
    use,
    jump,
    unlockSound: sound.unlock,
    move: (movement) => clock.queue(performance.now(), movement),
  })
  const hud = createHud({
    start: enter,
    home: () => enter(),
    pause,
    resume,
    sound: sound.toggle,
    view: switchView,
    use,
    jump,
  })
  window.addEventListener("resize", resize)
  window.addEventListener("blur", pause)
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause()
  })
  hud.home()
  resize()
  renderer.setAnimationLoop((now) => {
    if (screen !== "playing") return
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
    last = now
    render(dt, clock.advance(now, game))
    if (game.result && game.finished) {
      screen = "finished"
      input.clear()
      hud.finish(game.result)
    }
  })
  loading.hidden = true
  element("hud").hidden = false
}
start().catch((error) => {
  console.error(error)
  loading.textContent = "無法開啟大磡村。請確認瀏覽器支援 WebGL 2，並重新載入頁面。"
})
