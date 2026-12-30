import { Vector3 } from "three"
import { body, court, type Move, moves, reaction, skills } from "./config"
import type { Action, Facing, Fighter } from "./fighter"

export type BattleEvent = {
  kind: Move | "jump" | "impact" | "fall" | "block" | "break" | "burst"
  point: Vector3
  time: number
  facing: Facing
}

type Bolt = {
  owner: Fighter
  start: Vector3
  position: Vector3
  end: Vector3
  born: number
  facing: Facing
}
type Wall = { owner: Fighter; position: Vector3; born: number; facing: Facing }
type AttackPath = {
  owner: Fighter
  skill: "rush" | "bolt"
  facing: Facing
  start: Vector3
  end: Vector3
  released: boolean
}
type Contact = {
  owner: Fighter
  target: Fighter | null
  skill: "bolt" | "rush" | "slash" | "strike"
  facing: Facing
  point: Vector3
  fraction: number
  wall: boolean
}

export function launchPoint(fighter: Fighter) {
  const { x, y, z } = fighter.position
  return new Vector3(x + fighter.facing * skills.bolt.forward, y + skills.bolt.height, z)
}

function vulnerable(fighter: Fighter) {
  return fighter.hp > 0 && !fighter.down && !fighter.protection
}

// Intersect relative motion with an open box. Grazing a face isn't a hit.
// All segments share one timeline: 0 is the previous tick and 1 is the current tick.
function sweep(from: Vector3, to: Vector3, half: Vector3, activeFrom: number, start = 0, end = 1) {
  if (activeFrom > end) return Infinity
  let enter = Math.max(activeFrom, start)
  let exit = end
  if (enter === exit)
    return Math.abs(to.x) < half.x && Math.abs(to.y) < half.y && Math.abs(to.z) < half.z
      ? end
      : Infinity
  for (const axis of ["x", "y", "z"] as const) {
    const delta = to[axis] - from[axis]
    const width = half[axis]
    if (delta === 0) {
      if (Math.abs(from[axis]) >= width) return Infinity
      continue
    }
    const a = start + ((-width - from[axis]) / delta) * (end - start)
    const b = start + ((width - from[axis]) / delta) * (end - start)
    enter = Math.max(enter, Math.min(a, b))
    exit = Math.min(exit, Math.max(a, b))
    if (enter >= exit) return Infinity
  }
  return enter
}

function melee(owner: Fighter, target: Fighter, hits: Contact[]) {
  const action = owner.action
  if (!action || action.connected || !vulnerable(target)) return
  const { skill, facing, elapsed } = action
  if (skill !== "slash" && skill !== "strike") return
  const move = moves[skill]
  if (elapsed < move.release || elapsed >= move.release + move.active) return
  const { x, y, z } = target.position.clone().sub(owner.position)
  const forward = x * facing
  if (
    forward < 0 ||
    forward >= move.reach + body.halfWidth ||
    Math.abs(z) >= move.depth + body.halfDepth ||
    y + body.top <= 0.68 ||
    y + body.bottom >= 1.22
  )
    return
  action.connected = true
  const point = target.position.clone()
  point.x -= facing * Math.min(body.halfWidth, forward)
  point.y = owner.position.y + 1
  hits.push({ owner, target, skill, facing, point, fraction: 1, wall: false })
}

function canParry(target: Fighter, facing: Facing, sinceContact: number) {
  const a = target.action
  if (a?.skill !== "parry" || a.connected || a.facing === facing) return false
  const { release, active } = moves.parry
  const elapsed = a.elapsed - sinceContact + 1e-10
  return elapsed >= release && elapsed < release + active
}

export class Combat {
  private previousTime = 0
  readonly bolts: Bolt[] = []
  wall: Wall | null = null

  release(owner: Fighter, action: Action, time: number, events: BattleEvent[]) {
    const { skill, facing } = action
    const point = owner.position.clone()
    if (skill === "bolt") {
      const start = launchPoint(owner)
      const end = action.target ?? new Vector3(facing * (court.halfWidth + 2), start.y, start.z)
      this.bolts.push({ owner, start, position: start.clone(), end, born: time, facing })
      point.copy(start)
    } else if (skill === "wall") {
      point.x += facing * skills.wall.distance
      point.y = skills.wall.height
      this.wall = { owner, position: point, born: time, facing }
    } else {
      point.x += facing * (skill === "parry" ? 0.52 : moves[skill].reach * 0.56)
      point.y += 1.08
    }
    events.push({ kind: skill, point, facing, time })
  }

  // Use the same swept volume for the leading edge of the sword and projectiles.
  private trace(path: AttackPath, target: Fighter | null, time: number, stoppedAt = 1) {
    const { owner, skill, facing, start, end, released } = path
    const rush = skill === "rush"
    const half = rush
      ? new Vector3(moves.rush.reach / 2, 0.19, moves.rush.depth)
      : new Vector3().setScalar(skills.bolt.radius)
    let fraction = Infinity
    if (target && vulnerable(target)) {
      const center = new Vector3(0, (body.bottom + body.top) / 2, 0)
      const bounds = new Vector3(body.halfWidth, (body.top - body.bottom) / 2, body.halfDepth)
      bounds.add(half)
      const from = start.clone().sub(target.previous).sub(center)
      const to = end.clone().sub(target.position).sub(center)
      const activeFrom = released ? 1 : target.protectedFraction
      if (stoppedAt === 1) fraction = sweep(from, to, bounds, activeFrom)
      else {
        // The target moved at full rush speed until contact, then stayed at its stop.
        const stop = start.clone().lerp(end, stoppedAt).sub(target.position).sub(center)
        fraction = Math.min(
          sweep(from, stop, bounds, activeFrom, 0, stoppedAt),
          sweep(stop, to, bounds, activeFrom, stoppedAt, 1),
        )
      }
    }
    let wall = false
    if (this.wall && this.wall.owner !== owner) {
      const { position, born } = this.wall
      const bounds = new Vector3(0.045, 1.12, skills.wall.halfDepth)
      const t = sweep(
        start.clone().sub(position),
        end.clone().sub(position),
        bounds.add(half),
        released || born === time ? 1 : 0,
      )
      const contact = this.previousTime + (time - this.previousTime) * t
      if (t < Infinity && t <= fraction && contact < born + skills.wall.duration - 1e-10) {
        fraction = t
        wall = true
      }
    }
    if (fraction === Infinity) return
    const point = start.clone().lerp(end, fraction)
    if (rush) {
      owner.position.lerpVectors(owner.previous, owner.position, fraction)
      point.x += facing * half.x
    }
    return { owner, target, facing, skill, point, fraction, wall }
  }

  resolve(player: Fighter, opponent: Fighter | null, time: number, events: BattleEvent[]) {
    const hits: Contact[] = []
    // Collect both sides before a hit can interrupt another fighter's action.
    if (opponent) {
      for (const owner of [player, opponent]) {
        const target = owner === player ? opponent : player
        const a = owner.action
        const { release, active, reach } = moves.rush
        if (
          a?.skill !== "rush" ||
          a.connected ||
          a.elapsed + 1e-10 < release ||
          a.elapsed > release + active + 1e-10
        )
          continue
        const offset = new Vector3((a.facing * reach) / 2, 1, 0)
        const hit = this.trace(
          {
            owner,
            skill: "rush",
            facing: a.facing,
            start: owner.previous.clone().add(offset),
            end: owner.position.clone().add(offset),
            released: a.elapsed <= release + 1e-10,
          },
          target,
          time,
        )
        if (hit) {
          a.connected = true
          hits.push(hit)
        }
      }
      // Both strikes must use the rush's actual stop, not its unclipped destination.
      melee(player, opponent, hits)
      melee(opponent, player, hits)
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i]
      const { owner, start, end, position, born, facing } = bolt
      const length = start.distanceTo(end)
      // Sweep both actors over the full tick, then discard contact past the aim point.
      // Clipping just the bolt first would slow it down during its last tick.
      const t = length > 0 ? ((time - born) * skills.bolt.speed) / length : 1
      const next = start.clone().lerp(end, t)
      const target = owner === player ? opponent : player
      const stop = hits.find((hit) => hit.owner === target && hit.skill === "rush")
      const hit = this.trace(
        { owner, skill: "bolt", facing, start: position, end: next, released: born === time },
        target,
        time,
        stop?.fraction,
      )
      if (hit && hit.point.distanceToSquared(start) < length * length) hits.push(hit)
      else if (t >= 1 || Math.abs(next.x) > court.halfWidth + 2)
        events.push({ kind: "burst", point: t >= 1 ? end : next, facing, time })
      else {
        position.copy(next)
        continue
      }
      this.bolts.splice(i, 1)
    }
    for (const hit of hits.sort((a, b) => a.fraction - b.fraction)) {
      const { owner, target, skill, facing, point } = hit
      if (hit.wall) {
        this.wall = null
        events.push({ kind: "break", point, facing, time })
      } else if (target) {
        const sinceContact = (time - this.previousTime) * (1 - hit.fraction)
        if (skill === "bolt" && target.action && canParry(target, facing, sinceContact)) {
          target.action.connected = true
          events.push({ kind: "block", point, facing, time })
          continue
        }
        target.hit(skill, facing)
        if (skill !== "bolt") owner.freeze = reaction.freeze
        events.push({ kind: target.down ? "fall" : "impact", point, facing, time })
      }
    }
    if (this.wall && time - this.wall.born + 1e-10 >= skills.wall.duration) this.wall = null
    this.previousTime = time
  }
}
