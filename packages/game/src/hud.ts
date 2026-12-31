import { type Hero, type Move, mage, moveNames, moves, roster, type Skill } from "./config"
import type { Game, Mode } from "./game"
import { bindSelection, element, showFighter } from "./selection"

const modes: Record<Mode, string> = { duel: "決鬥", target: "練習靶", free: "自由練習" }
const results = { win: "勝利", loss: "落敗", draw: "平手" }

// Silhouettes share a 40-unit canvas. John's original three skills use the atlas.
const glyphs: Record<Exclude<Move, Skill>, string> = {
  slash: "M12 23 29 6l7-2-2 7-17 17zM6 20l2-2 14 14-2 2-6-4-6 6-4-4 6-6z",
  cleave:
    "M16 3h7v5h4v3H12V8h4zm-3 10h13l-1 12-6 10-6-10zM4 16l8 15-8-5 8 10L2 25l6 2zm31 0-8 15 8-5-8 10 10-11-6 2z",
  wave: "M9 3q44 15 0 34 23-18 0-34M4 10q27 10 0 20 16-10 0-20M2 17l10 3-10 3z",
  smash:
    "M10 5h5v9h-5zm7-2h5v11h-5zm7 2h5v9h-5zm7 3h4v10h-4zM4 13l4-4v7h17l-2 4h-9l2 5 2-3h7l4-6v6l-6 7h-9zM2 26l9 6 5 1-10 3 2-4zm36-1-7 8 3 3-12-3 7-1z",
  guard:
    "M20 3q8 6 16 5-1 22-16 30Q5 30 4 8q8 1 16-5M8 12q1 14 12 21 11-7 12-21-6 0-12-5-6 5-12 5M20 11v18q7-5 9-14z",
  tackle:
    "M15 9q7-9 17-1l3 5H22l12 3-3 5h-8l-1-4zM8 31l6-16 9 9h11l4 5-11 4H13zM1 12l13 1-2 3zM1 20h10l-2 3zM1 28h7l-1 3z",
  cut: "M2 31Q14 10 37 5 21 12 2 31M7 36Q17 15 39 11 21 21 7 36M3 8l19 25-9-5z",
  veil: "M2 11q18-11 36 0l-4 14-14 11L6 25zM6 15l4 7 8-1zm28 0-4 7-8-1zM16 31l15-6-10 7z",
  star: "M20 1q0 13 19 19-13 0-19 19 0-13-19-19 13 0 19-19M16 20a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  punch:
    "M5 11l5-2 2 10-5 1zm7-4 6-1 2 12-6 1zm8-2 6-1 2 13-6 1zm8 1 5 2 2 9h-5zM6 22l16-2-2 5-6 1 2 2 7-1 3-7 9-1-5 12-14 3z",
  blast:
    "M19 37C0 32 5 21 8 14q1 8 6 8-6-12 9-20-2 14 4 14l3-5q12 20-8 26 7-8-1-16-1 6-4 7-2 3 2 9",
  fireball:
    "M3 27q8-24 34-24L24 12l11-2-7 8 10-3q-6 20-22 22Q3 38 3 27M8 25a7 7 0 1 0 14 0 7 7 0 1 0-14 0",
  iceBlade:
    "M4 35l8-12-5-10 10 5L36 3l-1 9-14 11 4 10-10-5zM14 4l2 5 5 2-5 1-2 5-1-5-5-1 5-2zm17 16 1 4 5 1-5 2-1 4-2-4-4-2 4-1z",
  spikes: "M20 2l6 14-6 20-6-20zM2 13l10 6 6 17-9-4zM38 13l-10 6-6 17 9-4z",
  frost:
    "M18 2h4v11l8-8 3 3-8 10h12v4H25l8 10-3 3-8-8v11h-4V27l-8 8-3-3 8-10H3v-4h12L7 8l3-3 8 8zM17 20l3 4 3-4-3-4z",
  jab: "M4 3q42 17 0 34 28-17 0-34M7 9v9h9v4H7v9H5V9zM30 14l9 6-9 6v-4h-3v-4h3z",
  volley: "M2 17 18 2l-2 10-2-3-10 11zM5 31 34 3l-5 15-2-5L8 34zM19 36l18-17-3 11-2-3-10 11z",
  arrow: "M4 28l8-1 12-12-8-2L37 3l-9 21-2-7-12 12-1 7H4l5-5-5 1z",
  shift: "M16 3Q-8 20 16 37 4 20 16 3m8 0q24 17 0 34 12-17 0-34M11 18l10-1-1-6 10 9-10 9 1-6-10-1z",
  tiger: "M3 33Q21 6 35 4L23 17 27 8zM8 37Q22 15 37 12L26 25l3-8zM18 37q8-14 20-16L26 34l3-7z",
  kick: "M3 28 20 15l3-8 11-3 3 4-9 6-3 9-17 13zM6 5l14 8-4 3zM3 13l11 4-4 3z",
  spin: "M32 5l3 14-13-5 7-2Q14 2 4 23 8 1 29 7zM8 35 5 21l13 5-7 2q15 10 25-11-4 22-25 16zM16 20a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  chase:
    "M18 2h4v5q10 2 11 11h5v4h-5q-2 10-11 11v5h-4v-5Q8 32 7 22H2v-4h5Q8 8 18 7zm-8 18a10 10 0 1 0 20 0 10 10 0 1 0-20 0m5 0a5 5 0 1 0 10 0 5 5 0 1 0-10 0",
}

function showMove(button: HTMLElement, move: Move) {
  button.querySelector("span")?.replaceChildren(moveNames[move])
  const path = move === "strike" || move === "wall" || move === "bolt" ? null : glyphs[move]
  button.classList.toggle("symbol", !!path)
  if (path) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path fill-rule="evenodd" d="${path}"/></svg>`
    button.style.setProperty("--glyph", `url("data:image/svg+xml,${encodeURIComponent(svg)}")`)
  } else button.style.removeProperty("--glyph")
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
  select: (player: Hero, opponent: Hero) => void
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
  const { pair, loading } = bindSelection(handlers.select)
  for (const mode of Object.keys(modes) as Mode[]) {
    element(mode).onclick = () => handlers.start(mode)
  }
  const keys = { strike: "J", wall: "K／右鍵", bolt: "L／左鍵" }
  const abilities = (Object.keys(keys) as Skill[]).map((skill) => {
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
  for (const panel of [menu, home, element("roster")]) {
    panel.onkeydown = (event) => {
      if (event.repeat && (event.code === "Space" || event.key === "Enter")) event.preventDefault()
    }
  }
  // Keep pointer clicks from leaving a button armed for the next jump or Enter.
  battle.onmousedown = (event) => event.preventDefault()
  battle.onkeydown = (event) => {
    if (event.code === "Space" || (event.key === "Enter" && event.repeat)) event.preventDefault()
  }

  function showMatch(mode: Mode) {
    showFighter(element("player"), pair.player)
    showFighter(element("opponent"), pair.opponent)
    element("enemy-name").textContent = mode === "target" ? "練習靶" : roster[pair.opponent].name
    const { kit, color } = roster[pair.player]
    battle.style.setProperty("--accent", color)
    for (const { skill, button } of abilities) {
      const move = kit[skill]
      showMove(button, move)
      button.title = `${moveNames[move]}（${keys[skill]}）　${moves[move].cost} MP`
      element(`help-${skill}`).textContent = moveNames[move]
    }
    const face = moves[kit.bolt].kind === "dash"
    const aim = `${face ? "指定方向施展" : "瞄準發射"}${moveNames[kit.bolt]}`
    element("arena").ariaLabel = `大磡村，左右移動，前後走位，點擊${aim}`
    element("keyboard-help").textContent =
      `左鍵${aim}，右鍵施展${moveNames[kit.wall]}。按 F1 或 Esc 繼續。`
    element("touch-help").textContent = `拖曳搖桿走位，推到底跑步。點按場地${aim}。`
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
    loading,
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
      showMatch(mode)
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
      direction.toggleAttribute("hidden", enemyDirection === 0 || !opponent)
      direction.classList.toggle("left", enemyDirection < 0)
      const zoom = game.wide ? "拉近鏡頭" : "拉遠鏡頭"
      if (perspective.textContent !== zoom) perspective.textContent = zoom
      for (const { button, skill, overlay } of abilities) {
        const move = roster[player.hero].kit[skill]
        const cd = player.cooldown[move]
        const remaining = cd > 0.1 ? cd.toFixed(1) : ""
        if (overlay.textContent !== remaining) overlay.textContent = remaining
        if (cd > 0) overlay.style.setProperty("--cool", `${(100 * cd) / moves[move].cooldown}%`)
        else overlay.style.removeProperty("--cool")
        button.classList.toggle("depleted", player.mp < moves[move].cost)
      }
    },
  }
}
