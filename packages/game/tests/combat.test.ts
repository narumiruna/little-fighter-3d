import { Vector3 } from "three"
import { expect, test } from "vitest"
import { Duelist } from "../src/ai"
import { Clock } from "../src/clock"
import { type BattleEvent, Combat } from "../src/combat"
import { body, court, type Hero, type Move, mage, moves, reaction } from "../src/config"
import { Fighter, type Intent, idle } from "../src/fighter"
import { Game } from "../src/game"

function press(skill: Move | "jump"): Intent {
  return { ...idle, commands: [{ skill }] }
}
function advance(game: Game, ticks: number, p = idle, q = idle) {
  return Array.from({ length: ticks }, () => game.step(p, q)).flat()
}
function setup(mode: "duel" | "target" = "target", rival?: Hero) {
  const game = new Game(mode, "john", rival)
  const enemy = game.opponent
  if (!enemy) throw new Error("missing opponent")
  return { game, player: game.player, enemy }
}

test("timestamped movement and taps have the same releases, hits and MP at 30/60/144 Hz", () => {
  function replay(fps: number) {
    const { game, player, enemy } = setup()
    const clock = new Clock(0)
    clock.queue(10, { skill: "strike" })
    clock.queue(240, { ...idle, right: -1, forward: 1 })
    clock.queue(405, idle)
    clock.queue(438, { skill: "jump" })
    clock.queue(852, { skill: "bolt", target: new Vector3(3, 1, 0.06) })
    clock.queue(1503, { skill: "wall" })
    const events: BattleEvent[] = []
    for (let frame = 1; frame <= 3 * fps; frame++)
      events.push(...clock.advance((frame * 1000) / fps, game))
    expect(events.map((e) => e.kind)).toEqual(["strike", "impact", "jump", "bolt", "burst", "wall"])
    expect(game.tick).toBe(180)
    return { events, mp: player.mp, hp: enemy.hp, position: player.position }
  }
  const expected = replay(60)
  expect(replay(30)).toEqual(expected)
  expect(replay(144)).toEqual(expected)
})

test("a stalled frame catches up at most six steps, reset discards pending commands", () => {
  const game = new Game()
  const clock = new Clock(0)
  clock.queue(1, { skill: "strike" })
  expect(clock.advance(5000, game).map((e) => e.kind)).toEqual(["strike"])
  expect(game.tick).toBe(6)
  clock.queue(5100, { skill: "bolt" })
  const resumed = new Clock(9000)
  expect(resumed.advance(9100, game)).toEqual([])
  expect(game.tick).toBe(12)
  expect(game.player.mp).toBe(mage.mp)
})

test.each([1, -1] as const)(
  "a strike facing %i hits only one time in the active window",
  (facing) => {
    const { game, player, enemy } = setup()
    player.facing = facing
    enemy.position.x = player.position.x + facing * 1.3
    player.use("strike")
    expect(advance(game, 5)).toEqual([])
    expect(advance(game, 1).map((e) => e.kind)).toEqual(["strike", "impact"])
    expect(advance(game, 35)).toEqual([])
    expect(enemy.hp).toBe(475)
    expect((enemy.position.x - player.position.x) * facing).toBeGreaterThan(1.5)
  },
)

test.each([
  ["behind", -0.4, 0],
  ["touching edge", moves.strike.reach + body.halfWidth, 0],
  ["wrong depth", 1.2, moves.strike.depth + body.halfDepth],
  ["out of range", 2, 0],
] as const)("strike misses: %s", (_, x, z) => {
  const { game, player, enemy } = setup()
  player.position.set(0, 0, 0)
  enemy.position.set(x, 0, z)
  player.use("strike")
  advance(game, 20)
  expect(enemy.hp).toBe(mage.hp)
})

test("moving away in depth or jumping clears the same hit box", () => {
  for (const jump of [false, true]) {
    const { game, player, enemy } = setup()
    if (jump) enemy.jump()
    advance(game, 14, jump ? idle : { ...idle, forward: 1 })
    player.use("strike")
    advance(game, 15)
    expect(enemy.hp).toBe(mage.hp)
  }
})

test("the dummy stays on court, cannot be juggled on the floor and wakes with temporary protection", () => {
  const { game, player, enemy } = setup()
  player.position.x = court.halfWidth - 1.2
  enemy.position.x = court.halfWidth
  advance(game, 53, press("strike"))
  expect(enemy.down).toBeGreaterThan(0)
  const hp = enemy.hp
  expect(enemy.position.x).toBe(court.halfWidth)
  while (enemy.down) game.step(press("strike"))
  expect(enemy.protection).toBeGreaterThan(0)
  advance(game, 21, press("strike"))
  expect(enemy.hp).toBe(hp)
  advance(game, 35, press("strike"))
  expect(enemy.hp).toBeLessThan(hp)
  expect(game.result).toBeNull()
  expect(new Game("free").opponent).toBeNull()
})

test("a KO'd dummy resets without ending training", () => {
  const { game, enemy } = setup()
  enemy.hp = 1
  game.step(press("strike"))
  advance(game, 10)
  expect(enemy.hp).toBe(0)
  advance(game, 70)
  expect(enemy.hp).toBe(mage.hp)
  expect(game.result).toBeNull()
})

test("only an already released projectile survives a hit; interrupting never refunds MP", () => {
  for (const first of [false, true]) {
    const { game, player, enemy } = setup("duel")
    player.use("bolt")
    advance(game, first ? 10 : 6)
    player.hit("slash", -1)
    advance(game, 45)
    expect(enemy.hp).toBe(first ? 460 : 500)
    expect(player.mp).toBeLessThan(mage.mp)
    expect(game.combat.bolts).toHaveLength(0)
  }
})

test("clicking just short of the enemy stops at the requested endpoint; free shots expire", () => {
  const { game, player, enemy } = setup("duel")
  player.use("bolt", new Vector3(0, 1, 0.48))
  const end = advance(game, 30).find((e) => e.kind === "burst")
  expect(end?.point).toEqual(new Vector3(0, 1, 0.48))
  expect(enemy.hp).toBe(500)
  const practice = new Game()
  practice.step(press("bolt"))
  expect(advance(practice, 90).some((e) => e.kind === "burst")).toBe(true)
  expect(practice.combat.bolts).toHaveLength(0)
})

test("a charging target must reach the bolt before its selected endpoint expires", () => {
  for (const x of [1.11, 1.13]) {
    const { game, player, enemy } = setup("duel", "louis")
    for (let i = 0; i < 4; i++) game.step()
    player.use("bolt", new Vector3(x, 1.24, 0.48))
    for (let i = 0; i < 14; i++) game.step()
    const events = game.step()
    expect(events.map((event) => event.kind)).toEqual([x === 1.11 ? "burst" : "impact"])
    expect(enemy.hp).toBe(x === 1.11 ? 500 : 460)
    expect(game.combat.bolts).toHaveLength(0)
  }
})

test("a newly released bolt cannot hit where a target was before launch", () => {
  const { game, player, enemy } = setup("duel")
  player.use("bolt")
  advance(game, 9)
  enemy.position.x = player.position.x + 1.35
  game.step(idle, { ...idle, right: 1 })
  expect(enemy.position.x - player.position.x).toBeGreaterThan(
    moves.bolt.forward + moves.bolt.radius + body.halfWidth,
  )
  expect(enemy.hp).toBe(500)
  expect(game.combat.bolts).toHaveLength(1)
})

test("swept bolts hit the first opposing barrier, not the fighter behind it or their own barrier", () => {
  for (const defended of [true, false]) {
    const { game, player, enemy } = setup("duel")
    const owner = defended ? enemy : player
    owner.use("wall")
    advance(game, 32)
    player.use("bolt")
    advance(game, 10)
    const events: BattleEvent[] = []
    game.combat.resolve(player, enemy, game.time + 0.4, events)
    expect(events.map((e) => e.kind)).toEqual([defended ? "break" : "impact"])
    expect(enemy.hp).toBe(defended ? 500 : 460)
    expect(Boolean(game.combat.wall)).toBe(!defended)
    advance(game, 160)
    expect(game.combat.wall).toBeNull()
  }
})

test("Louis blocks frontal bolts only during the guard window", () => {
  for (const [facing, delay, blocked] of [
    [-1, 0, true],
    [1, 0, false],
    [-1, 22, false],
  ] as const) {
    const { game, enemy, player } = setup("duel", "louis")
    enemy.position.x += 1.2
    enemy.use("guard", undefined, facing)
    advance(game, delay)
    player.use("bolt")
    const events = advance(game, 32)
    expect(events.some((e) => e.kind === "block")).toBe(blocked)
    expect(enemy.hp).toBe(blocked ? 500 : 460)
    expect(player.hp).toBe(500)
  }
})

test("a tackle cannot hit a player who jumped clear before its release", () => {
  for (const jump of [6, 7]) {
    const { game, player, enemy } = setup("duel", "louis")
    enemy.position.x = 0.67
    for (let tick = 1; tick <= 18; tick++) {
      game.step({ ...(tick === jump ? press("jump") : idle), right: 1, sprint: true })
    }
    expect(player.hp).toBe(jump === 6 ? 500 : 500 - moves.tackle.damage)
  }
})

test("a barrier only intercepts a tackle if Louis hasn't passed it at activation", () => {
  for (const cast of [17, 18]) {
    const { game, player } = setup("duel", "louis")
    const events: BattleEvent[] = []
    for (let tick = 1; tick <= 36; tick++)
      events.push(...game.step(tick === cast ? press("wall") : idle))
    expect(events.some((e) => e.kind === "break")).toBe(cast === 17)
    expect(player.hp).toBe(cast === 17 ? 500 : 500 - moves.tackle.damage)
  }
})

test("a bolt meets a charge at its original speed before Woody stops", () => {
  for (const x of [-0.57, -0.55]) {
    const { game, player, enemy } = setup("duel", "woody")
    enemy.use("tiger")
    advance(game, 12)
    player.use("bolt", new Vector3(x, 1.24, 0.48))
    advance(game, 11)
    expect(player.hp).toBe(500 - moves.tiger.damage)
    expect(enemy.hp).toBe(x === -0.57 ? 500 : 460)
  }
})

test("a bolt can reach a stationary Louis after a wall stops him mid-step", () => {
  for (const x of [2.24, 2.26]) {
    const { game, player, enemy } = setup("duel", "louis")
    player.position.x = 0
    enemy.position.x = 2.675
    player.use("wall")
    advance(game, 30)
    enemy.use("tackle")
    advance(game, 5)
    player.use("bolt", new Vector3(x, 1.24, 0.48))
    const events = advance(game, 15)
    expect(events.some((e) => e.kind === "break")).toBe(true)
    expect(enemy.position.x).toBeCloseTo(2.625)
    expect(enemy.hp).toBe(x === 2.24 ? 500 : 460)
  }
})

test("a guard must be active at the instant a bolt reaches it", () => {
  for (const [gap, delay, expectedHp] of [
    [3.34, 13, 460],
    [11.9, 0, 500],
  ]) {
    const { game, player, enemy } = setup("duel", "louis")
    enemy.position.x = player.position.x + gap
    player.use("bolt")
    advance(game, delay)
    enemy.use("guard")
    advance(game, 40)
    expect(enemy.hp).toBe(expectedHp)
  }
})

test("a bolt must still overlap when wake-up protection ends mid-step", () => {
  for (const gap of [2.1, 2.35]) {
    const { game, player, enemy } = setup("duel")
    enemy.position.x = player.position.x + gap
    enemy.protection = reaction.protection
    advance(game, 13)
    player.use("bolt")
    advance(game, 15)
    expect(enemy.protection).toBe(0)
    expect(enemy.hp).toBe(gap === 2.1 ? 500 : 460)
  }
})

test("an expiring barrier still blocks an earlier contact during its final step", () => {
  const { game, player, enemy } = setup("duel")
  enemy.use("wall")
  advance(game, 139)
  player.use("bolt")
  const events = advance(game, 11)
  expect(events.some((e) => e.kind === "break")).toBe(true)
  expect(game.combat.bolts).toHaveLength(0)
})

test("sidestep a locked charge, then punish the recovery with J", () => {
  const { game, player, enemy } = setup("duel", "louis")
  enemy.position.x = 1.97
  enemy.use("tackle")
  advance(game, 14, { ...idle, forward: 1 })
  advance(game, 22)
  expect(enemy.position.x).toBeCloseTo(1.97 - moves.tackle.distance)
  expect(player.hp).toBe(500)
  advance(game, 14, { ...idle, forward: -1 })
  player.use("strike")
  advance(game, 6)
  expect(enemy.hp).toBe(475)
  expect(enemy.stun).toBeGreaterThan(0)
})

test("K intercepts a frontal tackle, but not one inside the barrier or in another lane", () => {
  for (const [gap, dz] of [
    [3.34, 0],
    [1, 0],
    [3.34, 1.2],
  ]) {
    const { game, player, enemy } = setup("duel", "louis")
    enemy.position.x = player.position.x + gap
    player.use("wall")
    advance(game, 15)
    player.position.z += dz
    enemy.position.z += dz
    enemy.use("tackle")
    const events = advance(game, 42)
    const blocked = gap > 1 && dz === 0
    expect(events.some((e) => e.kind === "break")).toBe(blocked)
    expect(player.hp).toBe(blocked ? 500 : 500 - moves.tackle.damage)
    expect(enemy.hp).toBe(500)
  }
})

test("a barrier stops a tackle just outside strike range regardless of iteration order", () => {
  for (const swap of [true, false]) {
    const { game, player, enemy } = setup("duel", "louis")
    player.use("wall")
    advance(game, 30)
    player.position.x += 0.8
    player.use("strike")
    player.step(0.1, 0, 0, false)
    enemy.position.x = player.position.x + 1.9
    enemy.use("tackle")
    enemy.step(moves.tackle.release, 0, 0, false)
    enemy.step(1 / 60, 0, 0, false)
    game.combat.resolve(swap ? enemy : player, swap ? player : enemy, game.time + 0.5, [])
    expect(game.combat.wall).toBeNull()
    expect(enemy.position.x - player.position.x).toBeGreaterThan(
      moves.strike.reach + body.halfWidth,
    )
    expect(enemy.hp).toBe(500)
  }
})

test("both active hits resolve regardless of iteration order", () => {
  for (const swap of [true, false]) {
    const combat = new Combat()
    const left = new Fighter(new Vector3(0, 0, 0))
    const right = new Fighter(new Vector3(1, 0, 0), -1)
    left.use("strike")
    right.use("slash")
    left.step(0.1, 0, 0, false)
    right.step(0.16, 0, 0, false)
    combat.resolve(swap ? right : left, swap ? left : right, 1, [])
    expect([left.hp, right.hp]).toEqual([468, 475])
    expect(left.freeze).toBe(reaction.freeze)
  }
})

test.each(["win", "loss", "draw"])("the first KO settles %s exactly once", (result) => {
  const { game, player, enemy } = setup("duel")
  enemy.position.x = player.position.x + 1
  player.hp = result === "win" ? 500 : 1
  enemy.hp = result === "loss" ? 500 : 1
  enemy.use("slash")
  advance(game, 3)
  player.use("strike")
  advance(game, 6)
  expect(game.result).toBe(result)
  expect(game.finished).toBe(false)
  const hp = [player.hp, enemy.hp]
  expect(Math.min(...hp)).toBe(0)
  expect(advance(game, 150, press("bolt"), press("wave"))).toEqual([])
  expect(game.finished).toBe(true)
  expect([player.hp, enemy.hp]).toEqual(hp)
  expect(game.result).toBe(result)
})

test("a lethal slash on takeoff settles only after the fighter lands", () => {
  const { game, player, enemy } = setup("duel")
  player.hp = 1
  enemy.position.x = player.position.x + 1
  enemy.use("slash")
  advance(game, 8)
  game.step(press("jump"), idle)
  expect(game.result).toBe("loss")
  expect(player.position.y).toBeGreaterThan(0)
  advance(game, 60)
  expect(game.finished).toBe(true)
  expect(player.position.y).toBe(0)
})

test("Deep closes from a different lane, defeats an idle player and can be replayed", () => {
  const { game, enemy, player } = setup("duel")
  const brain = new Duelist()
  enemy.position.z = -2
  const commands: Intent[] = []
  while (!game.finished && game.tick < 2400) {
    const next = brain.read(game.tick, enemy, player, game.combat)
    commands.push(next)
    game.step(idle, next)
  }
  expect(game.result).toBe("loss")
  const replay = setup("duel")
  replay.enemy.position.z = -2
  for (const input of commands) replay.game.step(idle, input)
  expect(replay.game.result).toBe(game.result)
  expect(replay.enemy).toEqual(enemy)
  expect(replay.player).toEqual(player)
})

test("Louis's opening tackle rewards a sidestep or early K but punishes a late wall", () => {
  for (const response of ["counter", "intercept", "late"]) {
    const { game, player, enemy } = setup("duel", "louis")
    enemy.position.x = 1.97
    const events: BattleEvent[] = []
    for (let t = 0; t < 56; t++) {
      const input = { ...idle }
      if (response === "counter") {
        input.forward = t < 14 ? 1 : t >= 36 && t < 50 ? -1 : 0
        if (t === 50) input.commands = [{ skill: "strike" }]
      } else {
        if (response === "late" && t < 20) input.right = 1
        if (t === (response === "late" ? 18 : 6)) input.commands = [{ skill: "wall" }]
      }
      events.push(...game.step(input))
    }
    expect(events.some((e) => e.kind === "tackle")).toBe(true)
    expect(events.some((e) => e.kind === "break")).toBe(response === "intercept")
    expect(player.hp).toBe(response === "late" ? 500 - moves.tackle.damage : 500)
    expect(enemy.hp).toBe(response === "counter" ? 475 : 500)
  }
})

test("Louis cannot spend unavailable MP or bypass the same action locks", () => {
  const f = new Fighter(undefined, 1, "louis")
  f.mp = moves.tackle.cost - 1
  expect(f.use("tackle")).toBe(false)
  expect(f.cooldown.tackle).toBe(0)
  expect(f.use("guard")).toBe(true)
  expect(f.use("smash")).toBe(false)
  f.step(0.8, 0, 0, false)
  f.mp = mage.mp
  expect(f.use("guard")).toBe(false)
  f.hit("bolt", 1)
  expect(f.use("smash")).toBe(false)
  f.step(reaction.freeze, 0, 0, false)
  expect(f.use("smash")).toBe(false)
  f.step(moves.bolt.stun, 0, 0, false)
  expect(f.use("smash")).toBe(true)
})

test("against repeated L Louis avoids a bolt and reaches melee range", () => {
  const { game, player, enemy } = setup("duel", "louis")
  let defended = false
  let closed = false
  while (!game.finished && game.tick < 1200) {
    const events = game.step(press("bolt"))
    defended ||= events.some((e) => e.kind === "block" || e.kind === "burst")
    closed ||= enemy.position.distanceTo(player.position) < moves.smash.reach
    expect(enemy.mp).toBeGreaterThanOrEqual(0)
  }
  expect({ defended, closed }).toEqual({ defended: true, closed: true })
})
