import { Vector3 } from "three"
import { expect, test } from "vitest"
import { createView } from "../src/camera"
import { court, mage, skills } from "../src/config"
import { Fighter } from "../src/fighter"
import { Game } from "../src/game"
import { Keyboard } from "../src/keyboard"

function travel(fps: number, forward: number) {
  const game = new Fighter()
  const origin = game.position.clone()
  for (let i = 0; i < fps; i++) game.step(1 / fps, 1, forward, false)
  return game.position.sub(origin)
}

test("side movement is independent of frame rate and normalized diagonally", () => {
  const straight = travel(30, 0)
  expect(straight.x).toBeGreaterThan(3)
  expect(straight.z).toBe(0)
  expect(travel(144, 0).x).toBeCloseTo(straight.x, 6)
  const diagonal = travel(60, 1)
  expect(diagonal.length()).toBeCloseTo(straight.length(), 6)
  expect(diagonal.z).toBeCloseTo(-diagonal.x)
})

test("walking in depth keeps facing; a cast keeps its direction until recovery", () => {
  const game = new Fighter()
  game.step(0.05, -1, 0, false)
  game.step(0.05, 0, 1, false)
  expect(game.facing).toBe(-1)
  game.use("bolt")
  expect(game.step(skills.bolt.release, 1, 0, true)?.facing).toBe(-1)
  expect(game.facing).toBe(-1)
  game.step(skills.bolt.recovery, 1, 0, true)
  game.step(0.05, 1, 0, true)
  expect(game.facing).toBe(1)
})

test("the camera scrolls horizontally only after the player crosses the dead band", () => {
  const game = new Game()
  const view = createView()
  game.player.position.x = 0
  view.follow(game, 16 / 9)
  const start = view.camera.position.clone()
  game.player.jump()
  game.player.step(0.25, 1, 1, false)
  view.follow(game, 16 / 9, 0.25)
  expect(view.camera.position).toEqual(start)
  game.player.position.x = 5
  view.follow(game, 16 / 9, 0.05)
  expect(view.camera.position.x).toBeGreaterThan(0)
  expect(view.camera.position.y).toBe(start.y)
  expect(view.camera.position.z).toBe(start.z)
})

test("both ends of every lane stay clear of the corner controls on desktop and phone", () => {
  const view = createView()
  for (const right of [1, -1]) {
    for (const forward of [1, -1]) {
      const game = new Game()
      for (let i = 0; i < 130; i++) game.player.step(0.05, right, forward, true)
      expect(game.player.position.x).toBe(right * court.halfWidth)
      expect(game.player.position.z).toBe(-forward * court.halfDepth)
      for (const aspect of [16 / 9, 390 / 844, 844 / 390, 960 / 320]) {
        for (const wide of [false, true]) {
          game.wide = wide
          view.follow(game, aspect)
          view.camera.updateMatrixWorld()
          for (const y of [0, 1.85]) {
            const p = game.player.position.clone().setY(y).project(view.camera)
            expect(Math.abs(p.x)).toBeLessThan(0.45)
            expect(Math.abs(p.y)).toBeLessThan(1)
          }
        }
      }
    }
  }
})

test.each([1, -1])("portrait framing keeps the forward barrier in view facing %i", (right) => {
  const game = new Game()
  const view = createView()
  const aspect = 390 / 844
  game.player.position.set(0, 0, court.halfDepth)
  for (let frame = 0; frame < 60; frame++) {
    game.player.step(1 / 60, right, 0, false)
    view.follow(game, aspect, 1 / 60)
  }
  for (let frame = 0; frame < 30; frame++) {
    game.player.step(1 / 60, 0, 0, false)
    view.follow(game, aspect, 1 / 60)
  }
  for (const x of [game.player.position.x, right * court.halfWidth]) {
    game.player.position.x = x
    for (const wide of [false, true]) {
      game.wide = wide
      view.follow(game, aspect)
      view.camera.updateMatrixWorld()
      const center = new Vector3(x + right * skills.wall.distance, 1.19, game.player.position.z)
      // The tilted outer rim extends toward the camera as well as forward.
      const rim = center.clone().add(new Vector3(right * 0.8, 0, 0.9))
      expect(Math.abs(center.project(view.camera).x)).toBeLessThan(1)
      expect(Math.abs(rim.project(view.camera).x)).toBeLessThan(1)
    }
  }
})

test("duel framing keeps a cast visible with the enemy behind and indicates offscreen targets", () => {
  const game = new Game("duel")
  const view = createView()
  const { player, opponent } = game
  if (!opponent) throw new Error("missing opponent")
  for (const facing of [-1, 1] as const) {
    player.position.set(0, 0, court.halfDepth)
    player.facing = facing
    opponent.position.set(-2 * facing, 0, court.halfDepth)
    player.action = null
    player.cooldown.wall = 0
    player.use("wall")
    for (const wide of [false, true]) {
      game.wide = wide
      view.follow(game, 390 / 844)
      expect(view.enemyDirection(game)).toBe(0)
      const rim = player.position
        .clone()
        .add(new Vector3(facing * (skills.wall.distance + 0.8), 1.19, 0.9))
      expect(Math.abs(rim.project(view.camera).x)).toBeLessThan(1)
    }
    opponent.position.x = -facing * court.halfWidth
    view.follow(game, 16 / 9)
    expect(view.enemyDirection(game)).toBe(-facing)
  }
})

test("a wall left behind cannot hide a nearby target in portrait practice", () => {
  const game = new Game("target")
  const view = createView()
  const { player, opponent } = game
  if (!opponent) throw new Error("missing target")
  player.position.x = 5.5
  player.use("wall")
  for (let tick = 0; tick < 30; tick++) game.step()
  view.follow(game, 390 / 844)
  for (let tick = 0; tick < 75; tick++) {
    game.step({ right: tick < 39 ? -1 : 0, forward: 0, sprint: true, commands: [] })
    view.follow(game, 390 / 844, 1 / 60)
  }
  expect(game.combat.wall).not.toBeNull()
  expect(player.position.x).toBeCloseTo(1.4, 1)
  expect(view.enemyDirection(game)).toBe(0)
  player.use("strike")
  for (let tick = 0; tick < 6; tick++) game.step()
  expect(opponent.hp).toBe(mage.hp - skills.strike.damage)
})

test("only one jump is allowed before landing", () => {
  const game = new Fighter()
  expect(game.jump()).toBe(true)
  expect(game.jump()).toBe(false)
  game.step(0.3, 0, 0, false)
  expect(game.position.y).toBeGreaterThan(1)
  expect(game.jump()).toBe(false)
  game.step(0.4, 0, 0, false)
  expect(game.position.y).toBe(0)
  expect(game.jump()).toBe(true)
})

test("each cast charges once, releases once and respects recovery and cooldown", () => {
  const game = new Fighter()
  const target = new Vector3(0, 1, -5)
  expect(game.use("wall", target)).toBe(true)
  expect(game.use("bolt", target)).toBe(false)
  expect(game.mp).toBe(mage.mp - skills.wall.cost)
  expect(game.step(0.1, 0, 0, false)).toBeUndefined()
  expect(game.step(0.1, 0, 0, false)).toMatchObject({ skill: "wall", target })
  expect(game.use("strike", target)).toBe(false)
  expect(game.step(0.3, 0, 0, false)).toBeUndefined()
  expect(game.use("wall", target)).toBe(false)
  expect(game.use("strike", target)).toBe(true)
  game.step(skills.wall.cooldown, 0, 0, false)
  expect(game.use("wall", target)).toBe(true)
})

test("MP cannot go negative and only regenerates after the delay", () => {
  const game = new Fighter()
  const target = new Vector3()
  game.mp = skills.bolt.cost
  game.use("bolt", target)
  game.step(mage.regenDelay, 0, 0, false)
  expect(game.mp).toBe(0)
  expect(game.use("bolt", target)).toBe(false)
  expect(game.cooldown.bolt).toBe(0)
  game.step(0.5, 0, 0, false)
  expect(game.mp).toBe(mage.regen * 0.5)
  game.step(20, 0, 0, false)
  expect(game.mp).toBe(mage.mp)
})

test("clicks aim in the player's lane and changing zoom preserves a pending spell", () => {
  const game = new Game()
  const view = createView()
  game.player.position.set(8, 0, -1.8)
  view.follow(game, 1.7)
  const originalFov = view.camera.fov
  const aim = view.target(game, -0.55, 0.25)
  expect(aim.z).toBeCloseTo(game.player.position.z)
  const ndc = aim.clone().project(view.camera)
  expect(ndc.x).toBeCloseTo(-0.55)
  expect(ndc.y).toBeCloseTo(0.25)
  game.player.use("bolt", aim)
  game.wide = true
  view.follow(game, 1.7)
  expect(view.camera.fov).toBeGreaterThan(originalFov)
  expect(game.player.step(0.2, 0, 0, false)).toMatchObject({ facing: -1, target: aim })
  expect(game.player.position).toEqual(new Vector3(8, 0, -1.8))
})

test("WASD moves across the court and sprint only lasts while Shift is held", () => {
  const keys = new Keyboard()
  keys.press("KeyW")
  keys.press("KeyA")
  expect(keys.read()).toEqual({ right: -1, forward: 1, sprint: false })
  keys.press("ShiftLeft")
  expect(keys.read().sprint).toBe(true)
  keys.release("ShiftLeft")
  keys.release("KeyA")
  keys.press("KeyA")
  keys.release("KeyA")
  expect(keys.read()).toEqual({ right: 0, forward: 1, sprint: false })
  keys.clear()
  keys.press("KeyS")
  keys.press("KeyD")
  keys.press("ShiftRight")
  expect(keys.read()).toEqual({ right: 1, forward: -1, sprint: true })
  keys.clear()
  expect(keys.read()).toEqual({ right: 0, forward: 0, sprint: false })
})

test("Space jumps and J/K/L attack immediately in the held direction", () => {
  const keys = new Keyboard()
  expect(keys.press("Space")).toEqual({ action: "jump" })
  keys.press("KeyA")
  expect(keys.press("KeyJ")).toEqual({ action: "strike", facing: -1 })
  expect(keys.press("KeyK")).toEqual({ action: "wall", facing: -1 })
  keys.release("KeyA")
  keys.press("KeyD")
  expect(keys.press("KeyL")).toEqual({ action: "bolt", facing: 1 })
  keys.release("KeyD")
  expect(keys.press("KeyL")?.facing).toBeUndefined()
})

test("other layouts do not trigger movement or attacks", () => {
  const keys = new Keyboard()
  for (const code of ["Numpad6", "Numpad5", "ArrowUp", "Enter", "Tab", "KeyX"]) {
    expect(keys.press(code)).toBeUndefined()
  }
  expect(keys.read()).toEqual({ right: 0, forward: 0, sprint: false })
})
