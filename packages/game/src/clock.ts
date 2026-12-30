import type { BattleEvent } from "./combat"
import { type Command, idle, type Movement } from "./fighter"
import { type Game, tickRate } from "./game"

const stepMs = 1000 / tickRate
type Change = { at: number; input: Command | Movement }

// Timestamp changes rather than applying a new key to every catch-up step.
export class Clock {
  private changes: Change[] = []
  private held: Movement = idle

  constructor(private cursor: number) {}

  queue(at: number, input: Command | Movement) {
    this.changes.push({ at, input })
  }

  advance(now: number, game: Game) {
    const events: BattleEvent[] = []
    this.cursor = Math.max(this.cursor, now - 6 * stepMs)
    while (this.cursor + stepMs <= now + 1e-7) {
      this.cursor += stepMs
      const commands: Command[] = []
      while (this.changes.length && this.changes[0].at <= this.cursor + 1e-7) {
        const change = this.changes.shift()
        if (!change) break
        if ("skill" in change.input) commands.push(change.input)
        else this.held = change.input
      }
      events.push(...game.step({ ...this.held, commands }))
    }
    return events
  }
}
