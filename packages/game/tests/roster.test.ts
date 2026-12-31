import { Vector3 } from "three"
import { expect, test } from "vitest"
import { createView } from "../src/camera"
import { body, court, type Hero, mage, moves, roster, type Skill } from "../src/config"
import { type Facing, type Intent, idle } from "../src/fighter"
import { Game, tickRate } from "../src/game"

const heroes = Object.keys(roster) as Hero[]

function tap(skill: Skill, facing?: Facing): Intent {
  return { ...idle, commands: [{ skill, facing }] }
}

function advance(game: Game, ticks: number, first = idle, reply = idle) {
  return Array.from({ length: ticks }, (_, i) =>
    game.step(i ? idle : first, i ? idle : reply),
  ).flat()
}

function practice(hero: Hero, x = 1.3, z = 0) {
  const game = new Game("target", hero)
  const target = game.opponent
  if (!target) throw new Error("Missing target")
  game.player.position.set(0, 0, 0)
  target.position.set(x, 0, z)
  return { game, target }
}

test("the default duel pairs John with Deep, and selecting Deep gives him John as a rival", () => {
  const duel = new Game("duel")
  expect(duel.player.hero).toBe("john")
  expect(duel.opponent?.hero).toBe("deep")
  expect(new Game("duel", "deep").opponent?.hero).toBe("john")
})

test.each(heroes)(
  "%s: the three input slots select, pay for and release their own moves once",
  (hero) => {
    const kit = roster[hero].kit
    for (const slot of ["strike", "wall", "bolt"] as const) {
      const { game, target } = practice(hero)
      const move = moves[kit[slot]]
      const attack = tap(slot)
      const releases = advance(game, Math.ceil(move.release * tickRate), attack)
      expect(releases.filter((e) => e.kind === kit[slot])).toHaveLength(1)
      expect(game.player.mp).toBe(mage.mp - move.cost)
      expect(game.player.cooldown[kit[slot]]).toBeGreaterThan(0)
      game.step(attack)
      expect(game.player.mp).toBe(mage.mp - move.cost)
      advance(game, 80)
      if ("damage" in move) expect(target.hp).toBe(mage.hp - move.damage)
      else expect(target.hp).toBe(mage.hp)
      expect(game.player.action).toBeNull()
    }
  },
)

test.each(heroes)(
  "%s: a CPU in a different lane uses only its own kit and can finish a duel",
  (hero) => {
    const game = new Game("duel", hero === "john" ? "deep" : "john", hero)
    const enemy = game.opponent
    if (!enemy) throw new Error("Missing opponent")
    enemy.position.set(4, 0, -1.9)
    const used = new Set<string>()
    while (!game.finished && game.tick < tickRate * 50) {
      game.step()
      if (enemy.action) used.add(enemy.action.skill)
    }
    expect(used.size).toBeGreaterThan(0)
    for (const skill of used) expect(Object.values(roster[hero].kit)).toContain(skill)
    expect(game.result).toBe("loss")
    expect(game.finished).toBe(true)
  },
)

test.each([
  ["henry", "wall", 5],
  ["rudolf", "bolt", 3],
] as const)(
  "%s fans out across lanes but never stacks damage on the same target",
  (hero, slot, count) => {
    const { game, target } = practice(hero, 4.6, 0.83)
    const move = moves[roster[hero].kit[slot]]
    advance(game, Math.ceil(move.release * tickRate), tap(slot))
    expect(game.combat.bolts).toHaveLength(count)
    expect(new Set(game.combat.bolts.map((b) => b.end.z)).size).toBe(count)
    advance(game, 75)
    expect(target.hp).toBe(mage.hp - move.damage)
    expect(game.combat.bolts).toHaveLength(0)
  },
)

test("Deep launches a close opponent but his sword wave expires short of distant targets", () => {
  const { game, target } = practice("deep")
  advance(game, 26, tap("wall"))
  expect(target.position.y).toBeGreaterThan(0.3)
  const far = practice("deep", 7)
  const burst = advance(far.game, 60, tap("bolt")).find((event) => event.kind === "burst")
  expect(burst?.point.x).toBeCloseTo(moves.wave.forward + moves.wave.range)
  expect(far.target.hp).toBe(mage.hp)
})

test("Rudolf cannot be targeted on the tick he vanishes", () => {
  const game = new Game("duel", "woody", "rudolf")
  const start = game.player.position.x
  advance(game, 2, tap("wall"))
  const events = advance(game, 6, idle, tap("wall"))
  expect(events.map((event) => event.kind)).toEqual(["shift", "veil"])
  expect(game.opponent?.concealed).toBe(true)
  expect(game.player.position.x).toBeCloseTo(start + moves.shift.distance)
})

test("a concealed Rudolf can cross lanes and evade a sword swing until his veil ends", () => {
  const { game, target } = practice("rudolf")
  target.use("slash")
  const events = advance(game, 11, tap("wall"))
  expect(events.some((event) => event.kind === "block")).toBe(true)
  expect(game.player.concealed).toBe(true)
  for (let i = 0; i < 8; i++) game.step({ ...idle, forward: 1 })
  expect(game.player.position.z).toBeLessThan(-0.2)
  advance(game, 56)
  expect(game.player.concealed).toBe(false)
  expect(game.player.hp).toBe(mage.hp)
  target.use("slash")
  advance(game, 10)
  expect(game.player.hp).toBe(mage.hp - moves.slash.damage)
})

test.each([1, -1] as const)("Louis guard facing %i only blocks a frontal melee hit", (facing) => {
  const game = new Game("duel", "louis", "deep")
  game.opponent?.position.set(-0.5, 0, 0.48)
  advance(game, 15, tap("wall", facing), tap("strike"))
  expect(game.player.hp).toBe(facing === 1 ? mage.hp : mage.hp - moves.slash.damage)
})

test.each(["louis", "woody"] as const)(
  "%s can hit at the end of the full charge distance but not beyond it",
  (hero) => {
    const move = moves[roster[hero].kit.bolt]
    const limit = move.distance + move.reach + body.halfWidth
    for (const delta of [-0.02, 0.02]) {
      const { game, target } = practice(hero, limit + delta)
      advance(game, 55, tap("bolt"))
      expect(target.hp).toBe(delta < 0 ? mage.hp - move.damage : mage.hp)
    }
  },
)

test.each(["louis", "woody"] as const)(
  "John can intercept %s with a barrier from either side",
  (hero) => {
    for (const enemy of [false, true]) {
      const game = new Game("duel", enemy ? "john" : hero, enemy ? hero : "john")
      const wall = tap("wall")
      const dash = tap("bolt")
      const events = advance(game, 55, enemy ? wall : dash, enemy ? dash : wall)
      expect(events.filter((e) => e.kind === "break")).toHaveLength(1)
      expect(game.player.hp).toBe(mage.hp)
      expect(game.opponent?.hp).toBe(mage.hp)
    }
  },
)

test.each([
  ["at departure before the shift", 4.8, true],
  ["between endpoints", 7.5, false],
  ["past the destination before arrival", 9.6, false],
  ["at the destination on arrival", 10, true],
] as const)("Woody's teleport checks an arrow %s", (_, distance, hit) => {
  const game = new Game("duel", "woody", "henry")
  game.player.position.x = 0
  if (!game.opponent) throw new Error("Missing Henry")
  game.opponent.position.x = distance
  advance(game, 8, idle, tap("bolt"))
  const events = advance(game, 8, tap("wall"))
  expect(events.some((event) => event.kind === "shift")).toBe(true)
  expect(game.player.hp).toBe(hit ? mage.hp - moves.arrow.damage : mage.hp)
})

test("Woody changes lanes and faces the target after a shift; the court edge leaves room for a follow-up", () => {
  for (const x of [2, court.halfWidth]) {
    const { game, target } = practice("woody", x, -1.7)
    const p = game.player
    p.position.x = x - 3
    advance(game, 24, tap("wall"))
    expect(p.position.z).toBe(target.position.z)
    expect(p.position.x).toBeLessThanOrEqual(court.halfWidth)
    expect((target.position.x - p.position.x) * p.facing).toBeCloseTo(moves.shift.spacing)
    expect(p.facing).toBe(x === 2 ? -1 : 1)
    advance(game, 6, tap("strike"))
    expect(target.hp).toBe(mage.hp - moves.punch.damage)
  }
})

test("portrait practice shows Woody on the first frame after a teleport in either direction", () => {
  for (const facing of [1, -1] as const) {
    const game = new Game("free", "woody")
    const view = createView()
    const aspect = 390 / 844
    view.follow(game, aspect)
    const start = game.player.position.x
    advance(game, Math.ceil(moves.shift.release * tickRate), tap("wall", facing))
    expect(game.player.position.x).toBeCloseTo(start + moves.shift.distance * facing)
    view.follow(game, aspect, 1 / tickRate)
    view.camera.updateMatrixWorld()
    expect(Math.abs(game.player.position.clone().project(view.camera).x)).toBeLessThan(0.5)
  }
})

test.each([
  [5.6, true],
  [4, false],
] as const)("CPU John only casts a barrier in time against Dennis at %s m", (gap, canBlock) => {
  const game = new Game("duel", "dennis", "john")
  const john = game.opponent
  if (!john) throw new Error("Missing John")
  john.position.x = game.player.position.x + gap
  advance(game, 18, tap("bolt"))
  const events = Array.from({ length: 24 }, () => game.step()).flat()
  expect(events.some((event) => event.kind === "wall")).toBe(canBlock)
  expect(events.some((event) => event.kind === "break")).toBe(canBlock)
  expect(john.hp).toBe(canBlock ? mage.hp : mage.hp - moves.chase.damage)
})

test("Dennis tracks lateral movement, while a normal fireball stays in its lane", () => {
  for (const hero of ["dennis", "firen"] as const) {
    const { game, target } = practice(hero, 6, -1.5)
    advance(game, 60, tap("bolt"))
    expect(target.hp).toBe(hero === "dennis" ? mage.hp - moves.chase.damage : mage.hp)
  }
})

test.each(["dennis", "firen"] as const)("%s can drive away a threat from behind", (hero) => {
  const { game, target } = practice(hero, -1.1, -0.6)
  advance(game, 30, tap("wall"))
  expect(target.position.x).toBeLessThan(-1.1)
  expect(target.hp).toBeLessThan(mage.hp)
})

test("Freeze can hold an opponent for a follow-up, but a fresh match has no effects or pending attacks", () => {
  const game = new Game("duel", "freeze", "firen")
  advance(game, 36, tap("bolt"))
  expect(game.opponent?.stun).toBeGreaterThan(0.25)
  const replay = new Game("duel", "freeze", "firen")
  expect(replay.player.cooldown.frost).toBe(0)
  expect(replay.opponent?.stun).toBe(0)
  expect(replay.combat.bolts).toHaveLength(0)
  expect(replay.player.mp).toBe(mage.mp)
})

test("in free practice a click aims the chosen projectile or turns a charge without a target lock", () => {
  for (const hero of ["henry", "louis"] as const) {
    const game = new Game("free", hero)
    const target = new Vector3(-4, 2, 0.48)
    const events = advance(game, 45, { ...idle, commands: [{ skill: "bolt", target }] })
    expect(game.player.facing).toBe(-1)
    if (hero === "henry") expect(events.find((e) => e.kind === "burst")?.point).toEqual(target)
    else expect(game.player.position.x).toBeCloseTo(-1.67 - moves.tackle.distance)
  }
})
