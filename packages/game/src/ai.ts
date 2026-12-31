import type { Combat } from "./combat"
import { ai, type Move, moves } from "./config"
import { type Facing, type Fighter, type Intent, idle } from "./fighter"

// Make decisions from visible movement and the same three moves available to a player.
export class Duelist {
  private movement = idle
  private seed = ai.seed

  read(tick: number, self: Fighter, enemy: Fighter, combat: Combat): Intent {
    if (tick % ai.interval) return this.movement
    this.movement = idle
    if (self.disabled || self.action || enemy.down || enemy.concealed) return idle

    const dx = enemy.position.x - self.position.x
    const dz = enemy.position.z - self.position.z
    const facing: Facing = dx < 0 ? -1 : 1
    const gap = Math.abs(dx)
    const aligned = Math.abs(dz) <= ai.alignment
    const attack = (skill: Move): Intent => ({ ...idle, commands: [{ skill, facing }] })
    const { strike, wall: special, bolt: finisher } = self.kit
    const close = moves[strike]
    const support = moves[special]
    const ranged = moves[finisher]
    const incoming = combat.bolts.some((b) => {
      if (
        b.owner === self ||
        b.facing !== -facing ||
        Math.abs(b.position.z - self.position.z) >= 0.48
      )
        return false
      const distance = (b.position.x - self.position.x) * facing
      const { speed } = moves[b.skill]
      if (support.kind === "wall") {
        const arrival = (distance - support.distance) / speed
        return (
          (b.end.x - self.position.x) * facing <= support.distance &&
          arrival >= support.release &&
          arrival <= support.release + ai.threatWindow
        )
      }
      return distance > 0 && distance < speed * ai.threatWindow
    })
    const windup = enemy.action && moves[enemy.action.skill]
    const charging = windup?.kind === "dash" && aligned && gap < windup.distance + windup.reach
    if (self.ready(special)) {
      if (
        support.kind === "defense" &&
        (incoming || charging || (gap < 1.8 && windup?.kind === "melee"))
      )
        return attack(special)
      if (support.kind === "wall" && (incoming || charging) && gap > support.distance)
        return attack(special)
      if (support.kind === "shift" && (incoming || charging)) return attack(special)
    }

    this.seed = (this.seed * 16807) % 2147483647
    const choice = this.seed / 2147483647
    if (self.ready(special)) {
      if (
        support.kind === "melee" &&
        choice < 0.7 &&
        ("radial" in support
          ? Math.hypot(dx, dz) <= support.reach
          : gap <= support.reach && aligned)
      )
        return attack(special)
      if (
        support.kind === "shot" &&
        gap > 2 &&
        gap < 8 &&
        Math.abs(dz) < gap * 0.3 &&
        choice < 0.36
      )
        return attack(special)
      if (
        support.kind === "shift" &&
        gap > 2.1 &&
        gap + support.spacing < support.distance &&
        choice > 0.58
      )
        return attack(special)
    }
    if (aligned && gap <= Math.min(ai.range, close.reach) && self.ready(strike))
      return attack(strike)
    if (self.ready(finisher) && gap > 2) {
      if (ranged.kind === "dash") {
        const reach = ranged.distance + ranged.reach - ai.lungeMargin
        if (aligned && gap <= reach && choice < 0.7) return attack(finisher)
      } else {
        const reach = "range" in ranged ? ranged.range : 9
        const lanes =
          "tracking" in ranged ? 1.25 : "fan" in ranged ? gap * ranged.spread : ai.alignment
        if (gap < reach && Math.abs(dz) <= lanes && choice < 0.6) return attack(finisher)
      }
    }
    const kite = ranged.kind === "shot" && self.mp >= ranged.cost && gap < 2.5 && choice < 0.42
    const retreat = kite || gap < 0.85 || (gap < 1.7 && choice < 0.23)
    this.movement = {
      right: retreat ? -facing : gap > 1.1 ? facing : 0,
      forward: aligned ? 0 : -Math.sign(dz),
      sprint: gap > 4,
      commands: [],
    }
    return this.movement
  }
}
