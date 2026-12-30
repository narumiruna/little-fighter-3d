import { MathUtils, Vector3 } from "three"
import { court, mage, type Skill, skills } from "./config"

const { clamp, damp } = MathUtils
export type Facing = 1 | -1
export type Action = { skill: Skill; elapsed: number; facing: Facing; target?: Vector3 }

export class Game {
  time = 0
  position = new Vector3(-1.67, 0, 0.48)
  facing: Facing = 1
  wide = false
  speed = 0
  stride = 0
  vertical = 0
  mp = mage.mp
  cooldown = { strike: 0, bolt: 0, wall: 0 }
  action: Action | null = null
  private regenDelay = 0
  private velocity = new Vector3()
  private wish = new Vector3()

  jump() {
    if (this.position.y > 0 || this.vertical !== 0) return false
    this.vertical = mage.jumpSpeed
    return true
  }
  use(skill: Skill, target?: Vector3, facing = this.facing) {
    if (this.action || this.cooldown[skill] > 0 || this.mp < skills[skill].cost) return false
    const { cost, cooldown } = skills[skill]
    this.mp -= cost
    if (cost > 0) this.regenDelay = mage.regenDelay
    this.cooldown[skill] = cooldown
    this.facing = target ? (target.x < this.position.x ? -1 : 1) : facing
    this.action = { skill, elapsed: 0, target, facing: this.facing }
    return true
  }
  step(dt: number, right: number, forward: number, sprint: boolean) {
    this.time += dt
    this.mp = Math.min(mage.mp, this.mp + Math.max(0, dt - this.regenDelay) * mage.regen)
    this.regenDelay = Math.max(0, this.regenDelay - dt)
    for (const key of Object.keys(skills) as Skill[])
      this.cooldown[key] = Math.max(0, this.cooldown[key] - dt)
    if (!this.action && Math.abs(right) > 0.09) this.facing = right < 0 ? -1 : 1
    const limit = (sprint ? mage.sprint : mage.speed) * (this.action?.skill === "wall" ? 0.53 : 1)
    const wish = this.wish.set(right, 0, -forward).clampLength(0, 1).multiplyScalar(limit)
    const p = this.position
    const { x, z } = p
    // Integrate the exponential change of velocity over this frame.
    const response = 18
    const blend = 1 - Math.exp(-dt * response)
    p.addScaledVector(wish, dt - blend / response).addScaledVector(this.velocity, blend / response)
    this.velocity.lerp(wish, blend)
    p.x = clamp(p.x, -court.halfWidth, court.halfWidth)
    p.z = clamp(p.z, -court.halfDepth, court.halfDepth)
    const distance = Math.hypot(p.x - x, p.z - z)
    this.speed = damp(this.speed, distance / Math.max(dt, 0.0001), 16, dt)
    this.stride += distance * 3.45
    p.y = Math.max(0, p.y + this.vertical * dt - mage.gravity * dt * dt * 0.5)
    this.vertical = p.y === 0 ? 0 : this.vertical - mage.gravity * dt

    const action = this.action
    if (!action) return
    const { release, recovery } = skills[action.skill]
    const before = action.elapsed
    action.elapsed += dt
    if (action.elapsed >= release + recovery) this.action = null
    if (before < release && action.elapsed >= release) return action
  }
}
