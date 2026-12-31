import { PCFShadowMap, Scene, WebGLRenderer } from "three"
import { createBiped } from "./biped"
import { createView } from "./camera"
import { Clock } from "./clock"
import type { BattleEvent } from "./combat"
import { defaultPair, type Hero, type Skill } from "./config"
import { buildCourt } from "./court"
import { createDummy } from "./dummy"
import type { Facing } from "./fighter"
import { Game, type Mode } from "./game"
import { createHud } from "./hud"
import { bindInput } from "./input"
import { createMage } from "./mage"
import { createMagic } from "./magic"
import { element } from "./selection"
import { createSound } from "./sound"
import "./style.css"

type Pose = Awaited<ReturnType<typeof createMage | typeof createBiped>>

function modelLoader(scene: Scene) {
  const models = new Map<Hero, Promise<Pose>>()
  return (hero: Hero) => {
    const cached = models.get(hero)
    if (cached) return cached
    const request = hero === "john" ? createMage(scene) : createBiped(scene, hero)
    const pending = request
      .then((pose) => {
        pose(null, 0)
        return pose
      })
      .catch((error) => {
        models.delete(hero)
        throw error
      })
    models.set(hero, pending)
    return pending
  }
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
  const load = modelLoader(scene)
  let { player, opponent } = defaultPair
  let selection = 0
  const [court, initialPlayer, initialOpponent] = await Promise.all([
    buildCourt(scene),
    load(player),
    load(opponent),
  ])
  let playerPose = initialPlayer
  let enemyPose = initialOpponent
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
    const playerTip = playerPose(game.player, dt)
    const enemyTip = enemyPose(game.mode === "duel" ? game.opponent : null, dt)
    dummy(game.mode === "target" ? game.opponent : null)
    magic.update(game, playerTip ?? enemyTip ?? null, events)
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
  async function select(hero: Hero, rival: Hero) {
    const revision = ++selection
    hud.loading(true)
    try {
      const pair = await Promise.all([load(hero), load(rival)])
      // Older downloads may finish after a second pick. Keep them cached but hidden.
      if (revision !== selection) return
      playerPose(null, 0)
      enemyPose(null, 0)
      playerPose = pair[0]
      enemyPose = pair[1]
      player = hero
      opponent = rival
      enter()
      hud.loading(false)
    } catch (error) {
      if (revision !== selection) return
      console.error(error)
      hud.loading(true, true)
    }
  }
  function enter(mode?: Mode) {
    game = new Game(mode ?? "duel", player, opponent)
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
    select,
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
