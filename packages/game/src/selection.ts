import { defaultPair, type Hero, moveNames, roster } from "./config"

export function element<T extends HTMLElement = HTMLElement>(id: string) {
  const el = document.getElementById(id)
  if (!el) throw new Error(`Missing #${id}`)
  return el as T
}

export function showFighter(container: HTMLElement, hero: Hero) {
  const { name, role } = roster[hero]
  // The CSS fallback is John's portrait in the original skill atlas.
  if (hero === "john") container.style.removeProperty("--face")
  else {
    // Relative URLs in a CSS variable resolve from the built stylesheet, not the game page.
    const url = new URL(`${import.meta.env.BASE_URL}art/${hero}-portrait.webp`, document.baseURI)
    container.style.setProperty("--face", `url("${url.href}") center / cover`)
  }
  container.querySelector(".name")?.replaceChildren(name)
  container.querySelector(".role")?.replaceChildren(role)
}

const sides = { player: "P1", opponent: "CPU" }
type Side = keyof typeof sides

export function bindSelection(select: (player: Hero, opponent: Hero) => void) {
  const dialog = element<HTMLDialogElement>("roster")
  const grid = element("fighters")
  const status = element("model-loading")
  const starts = document.querySelectorAll<HTMLButtonElement>(".chooser button")
  const kit = element("kit")
  const moves = kit.querySelectorAll("span > span")
  const pair = { ...defaultPair }
  let side: Side = "player"
  let retry = false

  function loading(value: boolean, failed = false) {
    retry = value && failed
    for (const button of starts) button.disabled = value
    status.hidden = !value
    status.classList.toggle("failed", retry)
    status.textContent = retry ? "載入失敗，請重新選角" : "角色載入中…"
  }

  function preview(hero: Hero) {
    const { name, kit: slots } = roster[hero]
    kit.querySelector("strong")?.replaceChildren(name)
    moves[0].textContent = moveNames[slots.strike]
    moves[1].textContent = moveNames[slots.wall]
    moves[2].textContent = moveNames[slots.bolt]
  }

  function choose(hero: Hero) {
    dialog.close()
    if (hero === pair[side] && !retry) return
    const other = side === "player" ? "opponent" : "player"
    if (hero === pair[other]) pair[other] = pair[side]
    pair[side] = hero
    refresh()
    select(pair.player, pair.opponent)
  }

  const cards = (Object.keys(roster) as Hero[]).map((hero) => {
    const button = document.createElement("button")
    button.type = "button"
    button.dataset.hero = hero
    for (const style of ["portrait", "name", "role"]) {
      const span = document.createElement("span")
      span.className = style
      button.append(span)
    }
    showFighter(button, hero)
    button.onclick = () => choose(hero)
    button.onfocus = () => preview(hero)
    button.onpointerenter = () => preview(hero)
    grid.append(button)
    return { button, hero }
  })

  function open(slot: Side) {
    side = slot
    element("pick-title").textContent = slot === "player" ? "P1　選擇角色" : "CPU　選擇對手"
    for (const { hero, button } of cards) {
      button.ariaCurrent = String(hero === pair[slot])
    }
    dialog.showModal()
    cards.find(({ hero }) => hero === pair[slot])?.button.focus()
  }

  function refresh() {
    for (const slot of Object.keys(pair) as Side[]) {
      const pick = element(`pick-${slot}`)
      const hero = pair[slot]
      showFighter(pick, hero)
      pick.title = `${sides[slot]} · ${roster[hero].name}（更換角色）`
    }
    for (const { hero, button } of cards) {
      button.dataset.side =
        hero === pair.player ? sides.player : hero === pair.opponent ? sides.opponent : ""
    }
  }

  grid.onkeydown = (event) => {
    const columns = getComputedStyle(grid).gridTemplateColumns.split(" ").length
    const steps: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -columns,
      ArrowDown: columns,
    }
    const step = steps[event.key]
    if (!step) return
    event.preventDefault()
    const index = cards.findIndex(({ button }) => button === event.target)
    cards[(index + step + cards.length) % cards.length].button.focus()
  }
  element("close-roster").onclick = () => dialog.close()
  element("pick-player").onclick = () => open("player")
  element("pick-opponent").onclick = () => open("opponent")
  refresh()
  return { pair, loading }
}
