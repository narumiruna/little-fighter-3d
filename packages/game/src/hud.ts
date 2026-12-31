import { mage, type Skill, skills } from "./config"
import type { Game, Mode } from "./game"

const modes: Record<Mode, string> = { duel: "決鬥", target: "練習靶", free: "自由練習" }
const results = { win: "勝利", loss: "落敗", draw: "平手" }

function element<T extends HTMLElement = HTMLElement>(id: string) {
  const el = document.getElementById(id)
  if (!el) throw new Error(`Missing #${id}`)
  return el as T
}

function meter(labelId: string, fillId: string, maximum: number) {
  const label = element(labelId)
  const fill = element(fillId)
  let previous = -1
  return (value: number) => {
    const amount = Math.min(maximum, Math.max(0, Math.floor(value)))
    if (amount === previous) return
    previous = amount
    label.textContent = `${amount} / ${maximum}`
    fill.style.transform = `scaleX(${amount / maximum})`
  }
}

export function createHud(handlers: {
  start: (mode: Mode) => void
  home: () => void
  resume: () => void
  pause: () => void
  sound: () => boolean
  view: () => void
  jump: () => void
  use: (skill: Skill) => void
}) {
  const home = element("home")
  const battle = element("battle")
  const menu = element<HTMLDialogElement>("menu")
  const resume = element("resume")
  const reset = element("reset")
  const sound = element("sound")
  const perspective = element("perspective")
  const direction = element("enemy-direction")
  const hp = meter("hp", "health", mage.hp)
  const mp = meter("mp", "mana", mage.mp)
  const enemyHp = meter("enemy-hp", "enemy-health", mage.hp)
  const enemyMp = meter("enemy-mp", "enemy-mana", mage.mp)
  let currentMode: Mode = "duel"

  for (const mode of Object.keys(modes) as Mode[]) {
    element(mode).onclick = () => handlers.start(mode)
  }
  const abilities = (Object.keys(skills) as Skill[]).map((skill) => {
    const button = element(skill)
    const overlay = button.querySelector("b")
    if (!overlay) throw new Error(`Missing cooldown for ${skill}`)
    button.onclick = () => handlers.use(skill)
    return { button, skill, overlay }
  })
  element("jump").onclick = () => handlers.jump()
  element("view").onclick = () => handlers.view()
  element("pause").onclick = () => handlers.pause()
  sound.onclick = () => sound.setAttribute("aria-pressed", String(handlers.sound()))
  resume.onclick = () => handlers.resume()
  reset.onclick = () => handlers.start(currentMode)
  element("back").onclick = () => handlers.home()
  menu.oncancel = (event) => {
    event.preventDefault()
    if (!resume.hidden) handlers.resume()
  }
  menu.onkeydown = (event) => {
    if (event.repeat && (event.code === "Space" || event.key === "Enter")) event.preventDefault()
  }
  // Keep pointer clicks from leaving a button armed for the next jump or Enter.
  battle.onmousedown = (event) => event.preventDefault()
  battle.onkeydown = (event) => {
    if (event.code === "Space" || (event.key === "Enter" && event.repeat)) event.preventDefault()
  }

  function showMenu(title: string, finished: boolean) {
    direction.hidden = true
    element("menu-mode").textContent = modes[currentMode]
    element("paused").textContent = title
    element("help").hidden = finished
    resume.hidden = finished
    reset.textContent = finished ? "再戰" : "重新開始"
    menu.classList.toggle("finished", finished)
    menu.showModal()
  }

  return {
    home() {
      menu.close()
      battle.hidden = true
      home.hidden = false
    },
    play(mode: Mode) {
      currentMode = mode
      menu.close()
      home.hidden = true
      battle.hidden = false
      battle.dataset.mode = mode
      element("mode").textContent = modes[mode]
      element("opponent").hidden = mode === "free"
      direction.hidden = true
      element("arena").focus({ preventScroll: true })
    },
    pause(mode: Mode) {
      currentMode = mode
      showMenu(mode === "duel" ? "決鬥暫停" : "練習暫停", false)
    },
    finish(result: keyof typeof results) {
      showMenu(results[result], true)
    },
    update(game: Game, enemyDirection: -1 | 0 | 1) {
      const { player, opponent } = game
      hp(player.hp)
      mp(player.mp)
      if (opponent) {
        enemyHp(opponent.hp)
        if (currentMode === "duel") enemyMp(opponent.mp)
      }
      direction.toggleAttribute("hidden", enemyDirection === 0)
      direction.classList.toggle("left", enemyDirection < 0)
      const zoom = game.wide ? "拉近鏡頭" : "拉遠鏡頭"
      if (perspective.textContent !== zoom) perspective.textContent = zoom
      for (const { button, skill, overlay } of abilities) {
        const cd = player.cooldown[skill]
        const remaining = cd > 0.1 ? cd.toFixed(1) : ""
        if (overlay.textContent !== remaining) overlay.textContent = remaining
        if (cd > 0) overlay.style.setProperty("--cool", `${(100 * cd) / skills[skill].cooldown}%`)
        else overlay.style.removeProperty("--cool")
        button.classList.toggle("depleted", player.mp < skills[skill].cost)
      }
    },
  }
}
