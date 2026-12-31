import * as T from "three"
import { type Hero, moves } from "./config"
import { bow, shuriken, sword } from "./equipment"
import type { Fighter } from "./fighter"

const { lerp, smoothstep } = T.MathUtils
type Style = Exclude<Hero, "john">
type Arm = [reach: number, flex: number, spread?: number, yaw?: number]
type Edge = [pitch: number, sweep?: number, roll?: number]
type Frame = {
  height: number
  stance: number
  lean: number
  twist: number
  right: Arm
  left: Arm
  shift?: number
  blade?: Edge
  offhand?: Edge
}
type Motion = {
  fighter: Fighter
  stance: (height: number, shift: number, reach: number, tuckR?: number, tuckL?: number) => void
  facing: number
  walk: number
  wave: number
  breath: number
  hurt: number
  jump: number
}

const ready: Record<Style, Frame> = {
  deep: {
    height: 0.925,
    stance: 0.28,
    lean: 0.1,
    twist: -0.56,
    right: [-0.18, 1.46],
    left: [0.06, 0.93],
    offhand: [0.53, 0.04, 0.19],
  },
  louis: {
    height: 0.914,
    stance: 0.29,
    lean: 0.13,
    twist: -0.39,
    right: [-0.06, 1.98, 0.37, 0.65],
    left: [0.22, 1.84, 0.36, -0.6],
  },
  rudolf: {
    height: 0.824,
    stance: 0.39,
    lean: 0.35,
    twist: -0.65,
    right: [-1.06, 0.46, 0.51],
    left: [0.04, 1.47, 0.36],
    blade: [-0.19, -2.9],
    offhand: [-0.39, 0.16],
  },
  firen: {
    height: 0.945,
    stance: 0.22,
    lean: 0.19,
    twist: -0.32,
    right: [-0.56, 1.27, 0.42],
    left: [-0.19, 1.19, 0.41],
  },
  freeze: {
    height: 0.958,
    stance: 0.18,
    lean: 0.03,
    twist: -0.57,
    right: [0.08, 1.94, 0.26, 0.9],
    left: [0.29, 0.81],
  },
  henry: {
    height: 0.936,
    stance: 0.24,
    lean: 0.12,
    twist: -0.72,
    right: [-0.16, 1.49],
    left: [0.25, 1.08],
    offhand: [0.29, 0, -0.35],
  },
  woody: {
    height: 0.876,
    stance: 0.35,
    lean: 0.21,
    twist: -0.67,
    right: [0.02, 2.17, 0.32, 0.6],
    left: [0.64, 1.26, 0.22, -0.23],
  },
  dennis: {
    height: 0.9,
    stance: 0.31,
    lean: 0.06,
    twist: -0.78,
    right: [-0.28, 1.84, 0.31, 0.45],
    left: [0.2, 1.33, 0.2, -0.2],
  },
}

// Angles are absolute in pelvis space. Torso twist advances the shoulder but
// never drags a punch, the bow or a blade away from the line of attack.
function limb(joint: (name: string) => T.Bone, side: "R" | "L") {
  const spine = joint("Spine")
  const arm = joint(`Arm${side}`)
  const elbow = joint(`Elbow${side}`)
  const hand = joint(`Hand${side}`)
  const grip = side === "R" ? joint("Grip") : new T.Group()
  if (side === "L") {
    hand.add(grip)
    grip.position.y = -0.065
  }
  const dir = side === "R" ? -1 : 1
  const angle = new T.Euler()
  const rotation = new T.Quaternion()
  function pose(
    [reach, flex, spread = 0.23, yaw = 0]: Arm,
    edge: Edge,
    swing: number,
    hurt: number,
    down: number,
  ) {
    const pitch = lerp(-reach + swing + hurt * 0.47, 0.03, down)
    rotation.setFromEuler(
      angle.set(pitch, yaw * (1 - down), dir * lerp(spread + 0.24 * hurt, 0.39, down), "YXZ"),
    )
    arm.quaternion.copy(spine.quaternion).invert().multiply(rotation)
    elbow.rotation.x = -lerp(flex, 0.16, down)
    const [tilt, sweep = 0, roll = 0] = edge
    grip.quaternion.copy(rotation.multiply(elbow.quaternion)).invert()
    grip.quaternion.multiply(
      rotation.setFromEuler(
        angle.set(
          lerp(tilt, Math.PI / 2, down),
          lerp(sweep, dir * 0.51, down),
          lerp(roll, -Math.PI / 2, down),
          "XYZ",
        ),
      ),
    )
  }
  return { grip, pose }
}

export function createStyle(hero: Style, body: T.Group, joint: (name: string) => T.Bone) {
  const spine = joint("Spine")
  const head = joint("Head")
  const knot = joint("Knot")
  const scarf = joint("Scarf")
  const end = joint("ScarfEnd")
  const thigh = joint("ThighL")
  const shin = joint("ShinL")
  const foot = joint("FootL")
  const right = limb(joint, "R")
  const left = limb(joint, "L")
  const main = hero === "freeze" || hero === "rudolf" ? sword(right.grip, hero) : null
  const second = hero === "deep" || hero === "rudolf" ? sword(left.grip, hero) : null
  const shoot = hero === "henry" ? bow(left.grip, right.grip, spine) : null
  const star = hero === "rudolf" ? shuriken(right.grip) : null
  const veil: T.Mesh<T.BufferGeometry, T.Material>[] = []
  if (hero === "rudolf")
    body.traverse((part) => {
      if (part instanceof T.Mesh) veil.push(part)
    })

  return ({ fighter, stance, facing, walk, wave, breath, hurt, jump }: Motion) => {
    const { action, time, fallen: down } = fighter
    const rise = smoothstep(fighter.vertical, -5, 5)
    const frame: Required<Frame> = { shift: 0, blade: [0], offhand: [0], ...ready[hero] }
    function blend(weight: number, key: Partial<Frame>) {
      frame.height = lerp(frame.height, key.height ?? frame.height, weight)
      frame.stance = lerp(frame.stance, key.stance ?? frame.stance, weight)
      frame.shift = lerp(frame.shift, key.shift ?? frame.shift, weight)
      frame.lean = lerp(frame.lean, key.lean ?? frame.lean, weight)
      frame.twist = lerp(frame.twist, key.twist ?? frame.twist, weight)
      function arm(a: Arm, b: Arm): Arm {
        return [
          lerp(a[0], b[0], weight),
          lerp(a[1], b[1], weight),
          lerp(a[2] ?? 0.23, b[2] ?? 0.23, weight),
          lerp(a[3] ?? 0, b[3] ?? 0, weight),
        ]
      }
      function edge(a: Edge, b: Edge): Edge {
        return [
          lerp(a[0], b[0], weight),
          lerp(a[1] ?? 0, b[1] ?? 0, weight),
          lerp(a[2] ?? 0, b[2] ?? 0, weight),
        ]
      }
      if (key.right) frame.right = arm(frame.right, key.right)
      if (key.left) frame.left = arm(frame.left, key.left)
      if (key.blade) frame.blade = edge(frame.blade, key.blade)
      if (key.offhand) frame.offhand = edge(frame.offhand, key.offhand)
    }
    let power = 0
    let vanish = 0
    let draw = 0
    let loaded = false
    let conjure = 0
    let kick = 0
    let chamber = 0
    let turn = 0
    let fly = 0
    let elevation = 0
    if (jump) {
      const spread = hero === "rudolf" ? 1.16 : hero === "louis" ? 0.44 : 0.72
      blend(jump, {
        lean: frame.lean * 0.7 + 0.22 * rise,
        right: [frame.right[0] - 0.42 * rise, frame.right[1] * 0.74, spread],
        left: [frame.left[0] + 0.82 * rise, frame.left[1] * 0.83, spread * 0.64],
        offhand: [hero === "henry" ? 0.35 : -0.55, 0.16, -0.36],
      })
    }
    if (action) {
      const { skill, elapsed } = action
      const move = moves[skill]
      const { release, recovery } = move
      if (move.kind === "shot" && action.target) {
        const distance = Math.abs(action.target.x - fighter.position.x) - move.forward
        const dy = action.target.y - fighter.position.y - move.height
        elevation = T.MathUtils.clamp(Math.atan2(dy, Math.max(distance, 0.1)), -0.82, 0.82)
      }
      const active = "active" in move ? move.active : recovery * 0.22
      const t = elapsed - release
      const hold = 1 - smoothstep(t, active, recovery)
      const start = smoothstep(elapsed / release, 0, 0.54)
      const strike = smoothstep(elapsed / release, 0.54, 1)
      const wind = start * (1 - strike)
      power = strike * hold
      const follow = smoothstep(t, active * 0.25, active + 0.085) * hold
      // Interpolate into contact, then recover directly to the current stance
      // instead of playing the windup backwards after the hit.
      const windup = (key: Partial<Frame>) => {
        if (t < 0) blend(start, key)
      }
      const hit = (key: Partial<Frame>) => blend(power, key)
      switch (skill) {
        case "slash":
        case "cleave":
        case "wave": {
          const rise = skill === "cleave"
          const wave = skill === "wave"
          windup(
            rise
              ? {
                  height: 0.69,
                  shift: -0.11,
                  stance: 0.39,
                  lean: 0.52,
                  twist: 0.79,
                  left: [-0.96, 0.55, 0.61],
                  offhand: [-0.51, 2.84],
                }
              : {
                  height: 0.82,
                  shift: -0.09,
                  twist: 0.46,
                  left: wave ? [0.06, 1.28, 0.93] : [1.4, 1.42, 0.62],
                  offhand: wave ? [-0.34, 2.44, 1.21] : [-2.3, 0.36],
                },
          )
          hit({
            height: rise ? 0.939 : 0.79,
            shift: wave ? 0 : 0.07,
            stance: rise ? 0.23 : 0.36,
            lean: rise ? -0.09 : 0.32,
            twist: -0.97,
            right: [-0.84, 0.94, 0.44],
            left: [rise ? 0.94 : 1.06, 0.55, 0.14, -0.21],
            offhand: [rise ? -0.42 : 0.1 - elevation, 0, wave ? 0.92 : 0.17],
          })
          blend(follow, {
            left: [rise ? 1.89 : 0.46, 0.71, 0.32],
            offhand: rise ? [-1.76, 0.14] : [0.68, -0.86, 0.6],
          })
          break
        }
        case "jab":
          windup({ twist: 0.3, left: [-0.29, 1.21, 0.47], offhand: [-0.4, 0.65, -0.9] })
          hit({
            height: 0.824,
            shift: 0.18,
            stance: 0.36,
            lean: 0.36,
            twist: -1,
            right: [-0.67, 1.28],
            left: [1.31, 0.11, 0.12, -0.32],
            offhand: [0.59, 0, -0.63],
          })
          break
        case "smash":
        case "punch": {
          const heavy = skill === "smash"
          windup({ twist: -1.02, lean: 0.03, shift: -0.12, right: [-0.94, 1.78, 0.5] })
          hit({
            height: heavy ? 0.71 : 0.841,
            shift: heavy ? 0.235 : 0.16,
            stance: 0.37,
            lean: heavy ? 0.64 : 0.4,
            twist: 1.04,
            right: [1.37, 0.13, 0.08, 0.25],
            left: [-0.84, 1.56, 0.37],
          })
          break
        }
        case "guard":
          blend(smoothstep(elapsed, 0, release) * hold, {
            height: 0.76,
            stance: 0.36,
            lean: 0.37,
            twist: -0.14,
            right: [0.81, 2.06, 0.22, 0.66],
            left: [1, 1.8, 0.2, -0.73],
          })
          break
        case "tackle":
          windup({ height: 0.67, shift: -0.19, lean: 0.71, twist: -0.14 })
          hit({
            height: 0.734,
            shift: 0.08,
            stance: 0.46,
            lean: 0.94,
            twist: 1.37,
            right: [-0.11, 2.37, 0.36, 1.24],
            left: [-1.14, 0.62, 0.39],
          })
          break
        case "cut":
          windup({
            twist: 0.56,
            right: [1.36, 0.87, 0.56],
            blade: [-1.58, -0.59],
            left: [0.08, 0.67, 0.82],
            offhand: [0.12, 1.78],
          })
          hit({
            height: 0.72,
            shift: 0.15,
            lean: 0.54,
            twist: -0.28,
            right: [1.55, 0.36, 0.26],
            blade: [0.26, 0.46],
            left: [0.85, 0.47, 0.21],
            offhand: [-0.35, -0.52],
          })
          blend(follow, { blade: [0.58, 1.57], offhand: [-0.72, -1.52] })
          break
        case "veil":
          vanish = smoothstep(elapsed, 0, release) * hold
          blend(vanish, {
            height: 0.59,
            shift: -0.15,
            stance: 0.5,
            lean: 0.8,
            twist: -1.1,
            left: [-0.86, 0.43, 0.52],
            offhand: [-0.54, 2.76],
          })
          break
        case "star":
          windup({ twist: -1.05, right: [1.19, 1.81, 0.66], blade: [-1.3, -0.28] })
          hit({
            shift: -0.085,
            twist: 0.46,
            lean: 0.21,
            right: [1.43 + 0.42 * elevation, 0.21, 0.15, 0.4],
            blade: [0],
            left: [-1.01, 0.39, 0.49],
            offhand: [-0.36, 2.96],
          })
          break
        case "blast":
          windup({
            height: 0.68,
            lean: 0.69,
            twist: 0,
            right: [0.45, 2.3, 0.25, 0.9],
            left: [0.43, 2.34, 0.2, -0.82],
          })
          hit({
            height: 0.95,
            lean: -0.32,
            twist: -0.98,
            right: [-1.63, 0.22, 0.56],
            left: [1.89, 0.34, 0.54],
          })
          break
        case "iceBlade":
          conjure = smoothstep(elapsed / release, 0, 0.79) * hold
          windup({ twist: -0.97, right: [0.94, 1.58, 0.76], blade: [-1.54, -1.08] })
          hit({
            height: 0.836,
            shift: 0.12,
            lean: 0.34,
            twist: 0.75,
            right: [1.16, 0.34, 0.21, 0.42],
            blade: [0.02, 0, 0.41],
            left: [-0.95, 0.46, 0.67],
          })
          blend(follow, { blade: [0.53, 1.03, 1.08] })
          break
        case "spikes":
          windup({ lean: -0.29, right: [2.36, 0.54, 0.46] })
          hit({
            height: 0.53,
            shift: 0.14,
            stance: 0.52,
            lean: 1.14,
            twist: 0.42,
            right: [0.2, 0.16, 0.12],
            left: [-1.28, 0.24, 0.62],
          })
          break
        case "fireball":
        case "frost":
        case "chase": {
          const ice = skill === "frost"
          const both = skill === "chase"
          windup({
            height: 0.79,
            shift: -0.15,
            lean: -0.12,
            twist: -0.92,
            right: [-0.72, 1.86, 0.49],
            left: [0.41, 1.98, 0.31, -0.64],
          })
          hit({
            height: ice ? 0.939 : 0.823,
            shift: -0.06,
            stance: ice ? 0.21 : 0.39,
            lean: ice ? -0.13 : both ? 0.27 : 0.07,
            twist: both ? 0 : ice ? -0.77 : 0.31,
            right: ice ? [-0.96, 0.79, 0.45] : [1.33 + 0.42 * elevation, 0.22, 0.14, 0.39],
            left: ice
              ? [1.11 + 0.42 * elevation, 0.38, 0.12, -0.29]
              : both
                ? [1.33 + 0.42 * elevation, 0.22, 0.16, -0.39]
                : [-1.03, 0.74, 0.73],
          })
          break
        }
        case "arrow":
        case "volley": {
          const volley = skill === "volley"
          const aim = smoothstep(elapsed / release, 0, 0.72) * hold
          draw = aim * (1 - smoothstep(t, -0.017, 0))
          loaded = aim > 0.16 && t < 0
          blend(aim, {
            height: volley ? 0.781 : 0.92,
            stance: volley ? 0.41 : 0.28,
            lean: 0,
            twist: -1.1,
            shift: -0.075,
            left: [(volley ? 1.54 : 1.34) + 0.43 * elevation, 0.11, 0.06, -0.2],
            right: [(volley ? 0.33 : 0.19) - elevation, 2.03, 0.65, 0.63],
            offhand: [(volley ? -0.17 : 0) - elevation],
          })
          blend(aim * smoothstep(t, -0.005, 0.06), { right: [-1.51, 2.38, 0.76, 0.42] })
          break
        }
        case "shift":
          windup({
            height: 0.66,
            lean: 0.83,
            shift: -0.16,
            left: [-0.96, 0.5, 0.53],
            right: [-0.72, 0.49, 0.62],
          })
          hit({
            height: 0.8,
            shift: 0.05,
            stance: 0.44,
            lean: 0.37,
            twist: 0.96,
            right: [0.72, 1.34, 0.49],
            left: [-1.22, 1.07, 0.31],
          })
          break
        case "kick":
        case "tiger":
        case "spin": {
          const tiger = skill === "tiger"
          const spin = skill === "spin"
          chamber = wind
          kick = power
          fly = tiger ? kick : 0
          if (spin) turn = Math.PI * 2 * smoothstep(t, -0.025, active + 0.035)
          windup({
            height: 0.734,
            lean: 0.46,
            twist: 0.67,
            right: [0.69, 1.49],
            left: [1.13, 0.94],
          })
          hit({
            height: tiger
              ? 1.18 + 0.1 * Math.sin(Math.PI * T.MathUtils.clamp(t / active, 0, 1))
              : 0.945,
            shift: spin ? 0 : 0.16,
            stance: tiger ? 0.35 : spin ? 0 : 0.087,
            lean: tiger ? -0.93 : spin ? -0.73 : -0.47,
            twist: -0.78,
            right: spin ? [-1.66, 0.2, 0.39] : [-1.24, 0.53, 0.83],
            left: [0.48, 1.68, 0.29],
          })
          break
        }
      }
    }
    body.rotation.y += turn
    stance(
      frame.height,
      frame.shift - 0.05 * hurt,
      -frame.stance * (1 - walk),
      jump * (0.31 - 0.17 * rise) + fly * 0.43,
      jump * (0.19 + 0.28 * rise) + chamber * 0.46,
    )
    if (kick) {
      thigh.rotation.x = lerp(thigh.rotation.x, -1.99 + 0.23 * fly, kick)
      shin.rotation.x = lerp(shin.rotation.x, 0.14, kick)
      foot.rotation.x = lerp(foot.rotation.x, 0.61, kick)
    }
    const swing = action ? 0 : wave
    const bowing = frame.lean + 0.018 * breath + (action ? 0 : 0.18 * walk) - 0.51 * hurt
    const twistNow = (frame.twist - 0.21 * swing) * (1 - down)
    spine.rotation.set(bowing * (1 - down), twistNow, 0.065 * hurt)
    head.rotation.set(
      lerp(0.05 - 0.85 * bowing - 0.29 * hurt - elevation * power * 0.55, 0.21, down),
      -0.91 * twistNow - 0.21 * facing * (1 - down),
      0.12 * hurt,
      "YXZ",
    )
    knot.rotation.x = 0.2 * wave + 0.22 * power + 0.21 * jump
    const flutter = 0.11 * Math.sin(time * 5) + 0.19 * walk + 0.24 * jump
    scarf.rotation.set(lerp(0.11 + flutter - 0.28 * bowing, 1.6, down), -0.55 * twistNow, 0, "YXZ")
    end.rotation.set(
      0.14 * Math.sin(time * 6 - 1) - 0.09 * wave,
      0.17 * Math.sin(time * 4.2) + 0.4 * power,
      0,
    )
    const pump = 0.58 * swing + 0.035 * breath
    right.pose(frame.right, frame.blade, pump, hurt, down)
    left.pose(frame.left, frame.offhand, -pump, hurt, down)
    shoot?.(draw, loaded)
    if (main && hero === "freeze") {
      main.visible = conjure > 0
      main.scale.setScalar(conjure)
      main.material.emissiveIntensity = 0.12 + 0.25 * power
    }
    if (star && main) {
      main.visible = action?.skill !== "star"
      star.visible = action?.skill === "star" && action.elapsed < moves.star.release
    }
    if (second)
      second.material.emissiveIntensity = 0.05 + power * (action?.skill === "wave" ? 1.26 : 0.11)
    for (const mesh of veil) {
      mesh.castShadow = vanish < 0.5
      mesh.material.transparent = vanish > 0
      mesh.material.opacity = 1 - vanish * (0.8 + 0.14 * Math.sin(time * 59))
    }
  }
}
