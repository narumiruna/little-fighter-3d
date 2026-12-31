import type { Skill } from "./config"
import type { Facing, Movement } from "./fighter"
import { Keyboard } from "./keyboard"

export function bindInput(
  canvas: HTMLCanvasElement,
  actions: {
    paused: () => boolean
    togglePause: () => void
    view: () => void
    use: (skill: Skill, x?: number, y?: number, facing?: Facing) => void
    jump: () => void
    move: (movement: Movement) => void
    unlockSound: () => void
  },
) {
  const keyboard = new Keyboard()
  const pad = document.querySelector<HTMLDivElement>("#pad")
  const thumb = pad?.querySelector("i")
  if (!pad || !thumb) throw new Error("Missing joystick")
  let stick: number | undefined
  let right = 0
  let forward = 0
  let drag: { id: number; x: number; y: number; moved: boolean } | undefined
  const clearPad = () => {
    stick = undefined
    right = forward = 0
    thumb.style.transform = ""
  }
  function clear() {
    keyboard.clear()
    drag = undefined
    clearPad()
  }
  function move() {
    if (actions.paused()) return
    const keys = keyboard.read()
    actions.move({
      right: right + keys.right,
      forward: forward + keys.forward,
      sprint: keys.sprint || Math.hypot(right, forward) > 0.94,
    })
  }
  window.addEventListener("pointerdown", actions.unlockSound)
  window.addEventListener("keyup", (event) => {
    keyboard.release(event.code)
    move()
  })
  window.addEventListener("keydown", (event) => {
    const { code, ctrlKey } = event
    if (event.metaKey || event.altKey || ctrlKey) return
    if (code === "F1" || (code === "Escape" && !actions.paused())) {
      event.preventDefault()
      if (!event.repeat) actions.togglePause()
      return
    }
    if (actions.paused()) return
    if (code === "Space") event.preventDefault()
    if (event.repeat) return
    actions.unlockSound()
    if (code === "KeyV") {
      actions.view()
      return
    }
    const command = keyboard.press(code)
    move()
    if (command?.action === "jump") actions.jump()
    else if (command) actions.use(command.action, undefined, undefined, command.facing)
  })
  canvas.oncontextmenu = (e) => e.preventDefault()
  canvas.onpointerdown = (e) => {
    if (actions.paused()) return
    if (e.button === 2) {
      actions.use("wall")
      return
    }
    if (drag || e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
  }
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < 4) return
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: true }
  }
  canvas.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return
    if (!drag.moved)
      actions.use(
        "bolt",
        (e.clientX / canvas.clientWidth) * 2 - 1,
        1 - (e.clientY / canvas.clientHeight) * 2,
      )
    drag = undefined
  }
  canvas.onlostpointercapture = (e) => {
    if (drag?.id === e.pointerId) drag = undefined
  }
  const moveThumb = (e: PointerEvent) => {
    if (stick !== e.pointerId) return
    const box = pad.getBoundingClientRect()
    const x = e.clientX - box.left - box.width / 2
    const y = e.clientY - box.top - box.height / 2
    const divisor = Math.max(36, Math.hypot(x, y))
    right = x / divisor
    forward = -y / divisor
    move()
    thumb.style.transform = `translate(${right * 31}px,${-forward * 31}px)`
  }
  pad.onpointerdown = (e) => {
    if (stick !== undefined) return
    stick = e.pointerId
    pad.setPointerCapture(stick)
    moveThumb(e)
  }
  pad.onpointermove = moveThumb
  pad.onlostpointercapture = (e) => {
    if (e.pointerId === stick) {
      clearPad()
      move()
    }
  }
  return { clear }
}
