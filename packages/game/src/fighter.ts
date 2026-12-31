import { MathUtils, Vector3 } from "three"
import { court, type Hero, type Move, type MoveOf, mage, moves, reaction, roster } from "./config"

const { clamp, damp } = MathUtils
const moveKeys = Object.keys(moves) as Move[]
export type Facing = 1 | -1
export type Command = { skill: Move | "jump"; facing?: Facing; target?: Vector3 }
export type Movement = { right: number; forward: number; sprint: boolean }
export type Intent = Movement & { commands: Command[] }
export const idle: Intent = { right: 0, forward: 0, sprint: false, commands: [] }
export type Action = {
  skill: Move
  elapsed: number
  facing: Facing
  target?: Vector3
  connected: boolean
}

export class Fighter {
  time = 0
  readonly previous: Vector3
  beforeShift: Vector3 | null = null
  speed = 0
  stride = 0
  vertical = 0
  hp = mage.hp
  mp = mage.mp
  readonly cooldown = Object.fromEntries(moveKeys.map((key) => [key, 0])) as Record<Move, number>
  action: Action | null = null
  freeze = 0
  stun = 0
  down = 0
  protection = 0
  protectedFraction = 0
  imbalance = 0
  private impulse = 0
  private regenDelay = 0
  private velocity = new Vector3()
  private wish = new Vector3()

  constructor(
    public position = new Vector3(-1.67, 0, 0.48),
    public facing: Facing = 1,
    readonly hero: Hero = "john",
  ) {
    this.previous = position.clone()
  }

  get kit() {
    return roster[this.hero].kit
  }

  get concealed() {
    const a = this.action
    return (
      a?.skill === "veil" &&
      a.elapsed + 1e-10 >= moves.veil.release &&
      a.elapsed + 1e-10 < moves.veil.release + moves.veil.active
    )
  }

  ready(skill: Move) {
    return (
      !this.disabled && !this.action && this.cooldown[skill] === 0 && this.mp >= moves[skill].cost
    )
  }

  get fallen() {
    if (!this.down) return this.hp ? 0 : 1
    const fall = MathUtils.smoothstep(reaction.down - this.down, 0, 0.24)
    return this.hp ? fall * MathUtils.smoothstep(this.down, 0, 0.3) : fall
  }

  get disabled() {
    return this.hp === 0 || this.stun > 0 || this.freeze > 0 || this.down > 0
  }

  jump() {
    if (this.disabled || this.position.y > 0 || this.vertical !== 0) return false
    this.vertical = mage.jumpSpeed
    return true
  }

  use(skill: Move, target?: Vector3, facing = this.facing) {
    const { cost, cooldown } = moves[skill]
    if (!this.ready(skill)) return false
    this.mp -= cost
    if (cost > 0) this.regenDelay = mage.regenDelay
    this.cooldown[skill] = cooldown
    this.facing = target ? (target.x < this.position.x ? -1 : 1) : facing
    this.action = {
      skill,
      elapsed: 0,
      target: target?.clone(),
      facing: this.facing,
      connected: false,
    }
    return true
  }

  hit(skill: MoveOf<"melee" | "shot" | "dash">, facing: Facing) {
    const move = moves[skill]
    this.hp = Math.max(0, this.hp - move.damage)
    this.action = null
    this.velocity.set(0, 0, 0)
    this.stun = move.stun
    this.freeze = reaction.freeze
    this.impulse = facing * move.push
    if ("launch" in move) this.vertical = move.launch
    this.imbalance += move.imbalance
    if (!this.hp || this.imbalance >= reaction.threshold) {
      this.down = reaction.down
      this.imbalance = 0
    }
  }

  step(dt: number, right: number, forward: number, sprint: boolean) {
    this.previous.copy(this.position)
    this.beforeShift = null
    this.protectedFraction = this.protection > 0 ? Math.min(1, this.protection / dt) : 0
    if (this.freeze > 0) {
      this.freeze = Math.max(0, this.freeze - dt - 1e-12)
      return
    }
    this.time += dt
    this.stun = Math.max(0, this.stun - dt)
    this.protection = Math.max(0, this.protection - dt)
    if (this.down > 0) {
      this.down = Math.max(0, this.down - dt)
      if (!this.down) this.protection = reaction.protection
    }
    this.imbalance = Math.max(0, this.imbalance - dt * reaction.decay)
    this.mp = Math.min(mage.mp, this.mp + Math.max(0, dt - this.regenDelay) * mage.regen)
    this.regenDelay = Math.max(0, this.regenDelay - dt)
    for (const key of moveKeys)
      if (this.cooldown[key]) this.cooldown[key] = Math.max(0, this.cooldown[key] - dt - 1e-12)
    const action = this.action
    const move = action && moves[action.skill]
    if ((!action || this.concealed) && !this.disabled && Math.abs(right) > 0.09) {
      this.facing = right < 0 ? -1 : 1
      if (action) action.facing = this.facing
    }
    const pace = roster[this.hero].pace * (move?.kind === "wall" ? 0.53 : 1)
    const limit = (sprint ? mage.sprint : mage.speed) * pace
    const wish = this.wish.set(right, 0, -forward).clampLength(0, 1).multiplyScalar(limit)
    const p = this.position
    const { x, z } = p
    if (
      this.disabled ||
      move?.kind === "dash" ||
      move?.kind === "shift" ||
      (move?.kind === "defense" && action?.skill !== "veil") ||
      (move?.kind === "melee" && action?.skill !== "strike")
    ) {
      this.velocity.set(0, 0, 0)
      wish.set(0, 0, 0)
    }
    // Integrate the exponential response over the step.
    const response = 18
    const blend = 1 - Math.exp(-dt * response)
    p.addScaledVector(wish, dt - blend / response).addScaledVector(this.velocity, blend / response)
    this.velocity.lerp(wish, blend)
    p.x += this.impulse * blend
    this.impulse *= 1 - blend
    if (action && move?.kind === "dash" && !action.connected) {
      const { release, active, distance } = move
      const progress = (t: number) => clamp((t - release) / active, 0, 1)
      p.x += action.facing * distance * (progress(action.elapsed + dt) - progress(action.elapsed))
    }
    p.x = clamp(p.x, -court.halfWidth, court.halfWidth)
    p.z = clamp(p.z, -court.halfDepth, court.halfDepth)
    const distance = Math.hypot(p.x - x, p.z - z)
    this.speed = damp(this.speed, distance / Math.max(dt, 0.0001), 16, dt)
    this.stride += distance * 3.45
    p.y = Math.max(0, p.y + this.vertical * dt - mage.gravity * dt * dt * 0.5)
    this.vertical = p.y === 0 ? 0 : this.vertical - mage.gravity * dt

    if (!action || !move) return
    const { release, recovery } = move
    const before = action.elapsed
    action.elapsed += dt
    if (action.elapsed + 1e-10 >= release + recovery) this.action = null
    if (before + 1e-10 < release && action.elapsed + 1e-10 >= release) return action
  }
}
