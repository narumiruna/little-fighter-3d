import { Vector3 } from "three"
import { Duelist } from "./ai"
import { type BattleEvent, Combat } from "./combat"
import { defaultPair, type Hero, mage } from "./config"
import { Fighter, type Intent, idle } from "./fighter"

export type Mode = "free" | "target" | "duel"
export type Result = "win" | "loss" | "draw"
export const tickRate = 60
const dt = 1 / tickRate

export class Game {
  tick = 0
  wide = false
  readonly player: Fighter
  readonly opponent: Fighter | null
  readonly combat = new Combat()
  private readonly duelist = new Duelist()
  result: Result | null = null
  private endTick = 0

  constructor(
    readonly mode: Mode = "free",
    player: Hero = defaultPair.player,
    rival: Hero = player === defaultPair.opponent ? defaultPair.player : defaultPair.opponent,
  ) {
    this.player = new Fighter(undefined, 1, player)
    this.opponent =
      mode === "free"
        ? null
        : new Fighter(new Vector3(mode === "target" ? -0.35 : 1.67, 0, 0.48), -1, rival)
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
      if (skill !== "jump") {
        const kit = fighter.kit
        const move = skill === "strike" || skill === "wall" || skill === "bolt" ? kit[skill] : skill
        if (move === kit.strike || move === kit.wall || move === kit.bolt)
          fighter.use(move, target, facing)
      } else if (fighter.jump())
        events.push({
          kind: "jump",
          point: fighter.position.clone(),
          facing: fighter.facing,
          time: this.time,
        })
    }
    return fighter.step(dt, input.right, input.forward, input.sprint)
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
    const cast = this.advance(player, input, events)
    const reply = opponent && this.advance(opponent, enemy, events)
    if (cast) this.combat.release(player, cast, this.time, events, opponent)
    if (opponent && reply) this.combat.release(opponent, reply, this.time, events, player)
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
