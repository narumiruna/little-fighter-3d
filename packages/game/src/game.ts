import { Vector3 } from "three"
import { Duelist } from "./ai"
import { type BattleEvent, Combat } from "./combat"
import { mage } from "./config"
import { Fighter, type Intent, idle } from "./fighter"

export type Mode = "free" | "target" | "duel"
export type Result = "win" | "loss" | "draw"
export const tickRate = 60
const dt = 1 / tickRate

export class Game {
  tick = 0
  wide = false
  readonly player = new Fighter()
  readonly opponent: Fighter | null
  readonly combat = new Combat()
  private readonly duelist = new Duelist()
  result: Result | null = null
  private endTick = 0

  constructor(readonly mode: Mode = "free") {
    this.opponent =
      mode === "free"
        ? null
        : new Fighter(new Vector3(mode === "target" ? -0.35 : 1.67, 0, 0.48), -1)
  }

  get time() {
    return this.tick * dt
  }
  get finished() {
    return (
      !!this.result &&
      this.tick - this.endTick >= 36 &&
      this.player.position.y === 0 &&
      this.opponent?.position.y === 0
    )
  }

  private advance(fighter: Fighter, input: Intent, events: BattleEvent[]) {
    for (const { skill, target, facing } of input.commands) {
      if (skill !== "jump") fighter.use(skill, target, facing)
      else if (fighter.jump())
        events.push({
          kind: "jump",
          point: fighter.position.clone(),
          facing: fighter.facing,
          time: this.time,
        })
    }
    const release = fighter.step(dt, input.right, input.forward, input.sprint)
    if (release) this.combat.release(fighter, release, this.time, events)
  }

  step(input = idle, opponentInput?: Intent) {
    const events: BattleEvent[] = []
    const { player, opponent } = this
    if (this.finished) return events
    if (this.result) {
      // Finish the fall without allowing another attack to change the outcome.
      this.tick++
      player.step(dt, 0, 0, false)
      opponent?.step(dt, 0, 0, false)
      return events
    }
    const enemy =
      opponentInput ??
      (this.mode === "duel" && opponent
        ? this.duelist.read(this.tick, opponent, player, this.combat)
        : idle)
    this.tick++
    this.advance(player, input, events)
    if (opponent) this.advance(opponent, enemy, events)
    this.combat.resolve(player, opponent, this.time, events)
    if (opponent && this.mode === "target" && !opponent.hp && !opponent.down) {
      opponent.hp = mage.hp
      opponent.position.set(-0.35, 0, 0.48)
    }
    if (opponent && this.mode === "duel" && (!opponent.hp || !player.hp)) {
      this.result = player.hp ? "win" : opponent.hp ? "loss" : "draw"
      this.endTick = this.tick
      this.combat.bolts.length = 0
      this.combat.wall = null
      player.action = opponent.action = null
    }
    return events
  }
}
