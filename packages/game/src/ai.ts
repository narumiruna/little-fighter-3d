import type { Combat } from "./combat"
import { ai, moves } from "./config"
import { type Facing, type Fighter, type Intent, idle } from "./fighter"

// Decisions use only visible positions, active projectiles and the swordsman's own state.
export class Duelist {
  private movement = idle
  private seed = ai.seed

  read(tick: number, self: Fighter, enemy: Fighter, combat: Combat): Intent {
    if (tick % ai.interval) return this.movement
    this.movement = idle
    if (self.disabled || self.action || enemy.down) return idle

    const dx = enemy.position.x - self.position.x
    const dz = enemy.position.z - self.position.z
    const facing: Facing = dx < 0 ? -1 : 1
    const gap = Math.abs(dx)
    const incoming = combat.bolts.some(
      (b) =>
        b.owner !== self &&
        b.facing === -facing &&
        Math.abs(b.position.z - self.position.z) < 0.48 &&
        (b.position.x - self.position.x) * facing > 0 &&
        Math.abs(b.position.x - self.position.x) < moves.bolt.speed * moves.parry.active,
    )
    if (incoming && self.cooldown.parry === 0 && self.mp >= moves.parry.cost)
      return { ...idle, commands: [{ skill: "parry", facing }] }

    this.seed = (this.seed * 16807) % 2147483647
    const choice = this.seed / 2147483647
    const aligned = Math.abs(dz) <= ai.alignment
    if (aligned && gap <= ai.range && self.cooldown.slash === 0)
      return { ...idle, commands: [{ skill: "slash", facing }] }
    if (
      aligned &&
      gap > 2 &&
      gap <= ai.lungeRange &&
      self.cooldown.rush === 0 &&
      self.mp >= moves.rush.cost &&
      choice < 0.7
    )
      return { ...idle, commands: [{ skill: "rush", facing }] }

    const retreat = gap < 0.85 || (gap < 1.7 && choice < 0.23)
    this.movement = {
      right: retreat ? -facing : gap > 1.1 ? facing : 0,
      forward: aligned ? 0 : -Math.sign(dz),
      sprint: gap > 4,
      commands: [],
    }
    return this.movement
  }
}
