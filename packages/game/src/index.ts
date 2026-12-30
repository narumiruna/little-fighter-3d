import { PCFShadowMap, Scene, WebGLRenderer } from "three"
import { createView } from "./camera"
import { mage, type Skill, skills } from "./config"
import { buildCourt } from "./court"
import { type Facing, Game } from "./game"
import { bindInput } from "./input"
import { createMage } from "./mage"
import { createMagic } from "./magic"
import { createSound } from "./sound"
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
  const [court, pose] = await Promise.all([buildCourt(scene), createMage(scene)])
  const magic = createMagic(scene, view.camera, court)
  const sound = createSound()
  let game = new Game()
  function resize() {
    renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio))
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    view.follow(game, canvas.clientWidth / canvas.clientHeight)
  }
  window.addEventListener("resize", resize)
  resize()
  const menu = element<HTMLDialogElement>("menu")
  const mp = element("mp")
  const mana = element("mana")
  const perspective = element("perspective")
  element("hp").textContent = `${mage.hp} / ${mage.hp}`
  const abilities = (Object.keys(skills) as Skill[]).map((skill) => {
    const button = element(skill)
    button.onclick = () => use(skill)
    const overlay = button.querySelector("b")
    if (!overlay) throw new Error(`Missing cooldown for ${skill}`)
    return { button, skill, overlay }
  })
  function updateHud() {
    const label = `${Math.floor(game.mp)} / ${mage.mp}`
    if (mp.textContent !== label) {
      mp.textContent = label
      mana.style.transform = `scaleX(${game.mp / mage.mp})`
    }
    for (const { button, skill, overlay } of abilities) {
      const cd = game.cooldown[skill]
      const remaining = cd > 0.1 ? cd.toFixed(1) : ""
      if (overlay.textContent !== remaining) overlay.textContent = remaining
      if (cd > 0) overlay.style.setProperty("--cool", `${(100 * cd) / skills[skill].cooldown}%`)
      else overlay.style.removeProperty("--cool")
      button.classList.toggle("depleted", game.mp < skills[skill].cost)
    }
  }
  function use(skill: Skill, x?: number, y?: number, facing?: Facing) {
    if (menu.open) return
    const target = x === undefined || y === undefined ? undefined : view.target(game, x, y)
    game.use(skill, target, facing)
  }
  function jump() {
    if (!menu.open && game.jump()) sound.play("jump")
  }
  function switchView() {
    game.wide = !game.wide
    perspective.textContent = game.wide ? "拉近鏡頭" : "拉遠鏡頭"
    view.follow(game, view.camera.aspect)
  }
  function togglePause() {
    if (menu.open) return menu.close()
    input.clear()
    menu.showModal()
  }
  const input = bindInput(canvas, {
    paused: () => menu.open,
    togglePause,
    view: switchView,
    use,
    jump,
    unlockSound: sound.unlock,
  })
  element("jump").onclick = jump
  element("view").onclick = switchView
  element("sound").onclick = () =>
    element("sound").setAttribute("aria-pressed", String(sound.toggle()))
  element("pause").onclick = togglePause
  element("resume").onclick = () => menu.close()
  element("reset").onclick = () => {
    game = new Game()
    view.reset()
    perspective.textContent = "拉遠鏡頭"
    magic.reset()
    menu.close()
  }
  let last = performance.now()
  menu.onclose = () => {
    last = performance.now()
  }
  renderer.setAnimationLoop((now) => {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
    last = now
    if (menu.open) return
    const { right, forward, sprint } = input.read()
    const release = game.step(dt, right, forward, sprint)
    if (release) sound.play(release.skill)
    view.follow(game, view.camera.aspect, dt)
    court.update(game)
    const tip = pose(game, dt)
    magic.update(game, tip, release)
    updateHud()
    renderer.render(scene, view.camera)
  })
  loading.hidden = true
  element("hud").hidden = false
}
start().catch((error) => {
  console.error(error)
  loading.textContent = "無法開啟練習場。請確認瀏覽器支援 WebGL 2，並重新載入頁面。"
})
