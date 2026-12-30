import type { Skill } from "./config"
import type { Facing } from "./fighter"

type Command = { action: Skill | "jump"; facing?: Facing }
const attacks: Partial<Record<string, Skill>> = { KeyJ: "strike", KeyK: "wall", KeyL: "bolt" }

export class Keyboard {
  private held = new Set<string>()

  clear() {
    this.held.clear()
  }

  release(code: string) {
    this.held.delete(code)
  }

  press(code: string): Command | undefined {
    this.held.add(code)
    if (code === "Space") return { action: "jump" }
    const action = attacks[code]
    if (!action) return
    const direction = this.read().right
    return { action, facing: direction === 0 ? undefined : direction > 0 ? 1 : -1 }
  }

  read() {
    const held = (code: string) => Number(this.held.has(code))
    return {
      right: held("KeyD") - held("KeyA"),
      forward: held("KeyW") - held("KeyS"),
      sprint: this.held.has("ShiftLeft") || this.held.has("ShiftRight"),
    }
  }
}
