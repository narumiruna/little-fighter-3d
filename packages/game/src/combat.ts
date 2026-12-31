import { MathUtils, Vector3 } from "three"
import { body, court, type Move, type MoveOf, moves, reaction, skills } from "./config"
import type { Action, Facing, Fighter } from "./fighter"

export type BattleEvent = {
  kind: Move | "jump" | "impact" | "fall" | "block" | "break" | "burst"
  point: Vector3
  origin?: Vector3
  skill?: Move
  time: number
  facing: Facing
}

type Shot = MoveOf<"shot">
type Dash = MoveOf<"dash">
type Attack = MoveOf<"melee" | "shot" | "dash">
type Salvo = { spent: boolean }
type Bolt = {
  owner: Fighter
  skill: Shot
  salvo?: Salvo
  start: Vector3
  position: Vector3
  end: Vector3
  born: number
  facing: Facing
}
type Wall = { owner: Fighter; position: Vector3; born: number; facing: Facing }
type AttackPath = {
  owner: Fighter
  skill: Dash | Shot
  facing: Facing
  start: Vector3
  end: Vector3
  released: boolean
}
type Contact = {
  owner: Fighter
  target: Fighter | null
  skill: Attack
  salvo?: Salvo
  facing: Facing
  point: Vector3
  fraction: number
  wall: boolean
}

function isKind<K extends (typeof moves)[Move]["kind"]>(skill: Move, kind: K): skill is MoveOf<K> {
  return moves[skill].kind === kind
}

export function launchPoint(fighter: Fighter, skill: Shot = "bolt") {
  const { x, y, z } = fighter.position
  const { forward, height } = moves[skill]
  return new Vector3(x + fighter.facing * forward, y + height, z)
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
  if (!isKind(skill, "melee")) return
  const move = moves[skill]
  if (elapsed + 1e-10 < move.release || elapsed >= move.release + move.active) return
  const { x, z } = target.position.clone().sub(owner.position)
  const base = skill === "spikes" ? 0 : owner.position.y
  const y = target.position.y - base
  const radial = "radial" in move
  const distance = radial ? Math.hypot(x, z) : x * facing
  if (
    distance < 0 ||
    distance >= move.reach + body.halfWidth ||
    Math.abs(z) >= move.depth + body.halfDepth ||
    y + body.top <= 0.68 ||
    y + body.bottom >= 1.22
  )
    return
  action.connected = true
  const direction = radial && x !== 0 ? (x < 0 ? -1 : 1) : facing
  const point = target.position.clone()
  point.x -= direction * Math.min(body.halfWidth, Math.abs(x))
  point.y = base + 1
  hits.push({ owner, target, skill, facing: direction, point, fraction: 1, wall: false })
}

function blocks(target: Fighter, facing: Facing, sinceContact: number) {
  const a = target.action
  if (!a || !isKind(a.skill, "defense")) return false
  const { release, active } = moves[a.skill]
  const elapsed = a.elapsed - sinceContact + 1e-10
  if (elapsed < release || elapsed >= release + active) return false
  return a.skill === "veil" || a.facing !== facing
}

function shift(owner: Fighter, target: Fighter | null, action: Action) {
  const { distance, spacing } = moves.shift
  const p = owner.position
  owner.beforeShift = p.clone()
  const dx = target ? target.position.x - p.x : Infinity
  if (target && !target.concealed && Math.abs(dx) + spacing <= distance) {
    const side = dx < 0 ? -1 : 1
    const beyond = target.position.x + side * spacing
    p.x = Math.abs(beyond) <= court.halfWidth ? beyond : target.position.x - side * spacing
    p.z = target.position.z
    action.facing = owner.facing = p.x > target.position.x ? -1 : 1
  } else {
    p.x = MathUtils.clamp(p.x + action.facing * distance, -court.halfWidth, court.halfWidth)
  }
}

export class Combat {
  private previousTime = 0
  readonly bolts: Bolt[] = []
  wall: Wall | null = null

  release(
    owner: Fighter,
    action: Action,
    time: number,
    events: BattleEvent[],
    target: Fighter | null = null,
  ) {
    const { skill, facing } = action
    const move = moves[skill]
    const point = owner.position.clone()
    let origin: Vector3 | undefined
    if (isKind(skill, "shot")) {
      const shot = moves[skill]
      const start = launchPoint(owner, skill)
      const aim =
        action.target?.clone() ?? new Vector3(facing * (court.halfWidth + 2), start.y, start.z)
      if ("range" in shot) aim.sub(start).clampLength(0, shot.range).add(start)
      // A fan widens the lanes a single attack can cover, not its damage at point-blank range.
      const spread = "fan" in shot ? shot.spread * Math.abs(aim.x - start.x) : 0
      const fan = "fan" in shot ? shot.fan : 0
      const salvo = fan ? { spent: false } : undefined
      for (let i = -fan; i <= fan; i++) {
        const end = aim.clone()
        end.z += i * spread
        this.bolts.push({
          owner,
          skill,
          salvo,
          start,
          position: start.clone(),
          end,
          born: time,
          facing,
        })
      }
      point.copy(start)
    } else if (move.kind === "wall") {
      point.x += facing * move.distance
      point.y = move.height
      this.wall = { owner, position: point, born: time, facing }
    } else if (move.kind === "shift") {
      origin = point.clone().setY(point.y + 1)
      shift(owner, target, action)
      point.copy(owner.position).setY(owner.position.y + 1)
    } else if (skill === "spikes") {
      point.x += (facing * moves.spikes.reach) / 2
      point.y = 0
    } else {
      if (move.kind === "defense") point.x += facing * 0.52
      else if ("reach" in move && !("radial" in move)) point.x += facing * move.reach * 0.56
      point.y += 1.08
    }
    events.push({ kind: skill, point, facing: action.facing, time, origin })
  }

  // Use the same swept volume for charges and projectiles.
  private trace(path: AttackPath, target: Fighter | null, time: number, stoppedAt = 1) {
    const { owner, skill, facing, start, end, released } = path
    const move = moves[skill]
    const half =
      move.kind === "dash"
        ? new Vector3(move.reach / 2, 0.19, move.depth)
        : new Vector3().setScalar(move.radius)
    let fraction = Infinity
    if (target && vulnerable(target)) {
      const center = new Vector3(0, (body.bottom + body.top) / 2, 0)
      const bounds = new Vector3(body.halfWidth, (body.top - body.bottom) / 2, body.halfDepth)
      bounds.add(half)
      const from = start.clone().sub(target.previous).sub(center)
      const to = end.clone().sub(target.position).sub(center)
      const activeFrom = released ? 1 : target.protectedFraction
      if (target.beforeShift) {
        // The destination exists only at the tick boundary, not along the path to it.
        if (activeFrom < 1) {
          const departure = end.clone().sub(target.beforeShift).sub(center)
          fraction = sweep(from, departure, bounds, activeFrom)
        }
        if (fraction === Infinity) fraction = sweep(to, to, bounds, 1)
      } else if (stoppedAt === 1) fraction = sweep(from, to, bounds, activeFrom)
      else {
        // The target moved at full dash speed until contact, then stayed at its stop.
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
    if (move.kind === "dash")
      point.x = wall && this.wall ? this.wall.position.x : point.x + facing * half.x
    return { owner, target, facing, skill, point, fraction, wall }
  }

  resolve(player: Fighter, opponent: Fighter | null, time: number, events: BattleEvent[]) {
    const hits: Contact[] = []
    // Collect both sides before a hit can interrupt another fighter's action.
    if (opponent) {
      for (const owner of [player, opponent]) {
        const target = owner === player ? opponent : player
        const a = owner.action
        if (!a || !isKind(a.skill, "dash")) continue
        const { release, active, reach } = moves[a.skill]
        if (a.connected || a.elapsed + 1e-10 < release || a.elapsed > release + active + 1e-10)
          continue
        const offset = new Vector3((a.facing * reach) / 2, 1, 0)
        const hit = this.trace(
          {
            owner,
            skill: a.skill,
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
      // Sweep both dashes before clipping either fighter to its contact point.
      for (const { owner, fraction } of hits)
        owner.position.lerpVectors(owner.previous, owner.position, fraction)
      // Both strikes must use the dash's actual stop, not its unclipped destination.
      melee(player, opponent, hits)
      melee(opponent, player, hits)
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const bolt = this.bolts[i]
      const { owner, skill, start, end, position, born, facing, salvo } = bolt
      if (salvo?.spent) {
        this.bolts.splice(i, 1)
        continue
      }
      const move = moves[skill]
      const length = start.distanceTo(end)
      // Sweep both actors over the full tick, then discard contact past the aim point.
      // Clipping just the bolt first would slow it down during its last tick.
      const t = length > 0 ? ((time - born) * move.speed) / length : 1
      const next = start.clone().lerp(end, t)
      const target = owner === player ? opponent : player
      const flight = Math.max(0, time - Math.max(born, this.previousTime))
      if ("tracking" in move) {
        const step = flight * move.tracking
        const lane =
          target && !target.concealed ? (target.beforeShift ?? target.position).z : position.z
        next.z = MathUtils.clamp(lane, position.z - step, position.z + step)
      }
      const stop = hits.find((hit) => hit.owner === target && isKind(hit.skill, "dash"))
      const hit = this.trace(
        { owner, skill, facing, start: position, end: next, released: born === time },
        target,
        time,
        stop?.fraction,
      )
      if (hit && (time - born - flight * (1 - hit.fraction)) * move.speed < length)
        hits.push({ ...hit, salvo })
      else if (
        t >= 1 ||
        Math.abs(next.x) > court.halfWidth + 2 ||
        Math.abs(next.z) > court.halfDepth + 1
      )
        events.push({
          kind: "burst",
          skill,
          point: t < 1 ? next : "tracking" in move ? end.clone().setZ(next.z) : end,
          facing,
          time,
        })
      else {
        position.copy(next)
        continue
      }
      this.bolts.splice(i, 1)
    }
    for (const hit of hits.sort((a, b) => a.fraction - b.fraction)) {
      const { owner, target, skill, facing, point, salvo } = hit
      if (salvo?.spent) continue
      if (salvo) salvo.spent = true
      if (hit.wall) {
        this.wall = null
        events.push({ kind: "break", skill, point, facing, time })
      } else if (target) {
        const sinceContact = (time - this.previousTime) * (1 - hit.fraction)
        if (blocks(target, facing, sinceContact)) {
          events.push({ kind: "block", skill, point, facing, time })
          continue
        }
        target.hit(skill, facing)
        if (!isKind(skill, "shot")) owner.freeze = reaction.freeze
        events.push({ kind: target.down ? "fall" : "impact", skill, point, facing, time })
      }
    }
    if (this.wall && time - this.wall.born + 1e-10 >= skills.wall.duration) this.wall = null
    this.previousTime = time
  }
}
