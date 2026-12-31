import * as T from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { type Hero, moves } from "./config"
import type { Fighter } from "./fighter"
import { createStyle } from "./poses"

const { clamp, damp, lerp, smoothstep } = T.MathUtils

// Solve in the fighter's forward plane, keeping the soles level when the hips drop.
function leg(hip: T.Bone, knee: T.Bone, foot: T.Bone) {
  const thigh = knee.position.length()
  const shin = foot.position.length()
  const sole = foot.getWorldPosition(new T.Vector3()).y
  return (height: number, forward: number, lift: number, down: number, restingReach: number) => {
    // Roll onto the heels as the legs come out in front during a fall.
    const roll = 1.34 * down
    const drop = height - sole * Math.cos(roll) - 0.07 * Math.sin(roll) - lift
    const reach = lerp(forward, restingReach, down)
    const cosine = (drop * drop + reach * reach - thigh * thigh - shin * shin) / (2 * thigh * shin)
    const flex = Math.acos(clamp(cosine, -1, 1))
    const angle =
      -Math.atan2(reach, drop) - Math.atan2(shin * Math.sin(flex), thigh + shin * cosine)
    hip.rotation.x = angle + (down * Math.PI) / 2
    knee.rotation.x = flex
    foot.rotation.x = -angle - flex + lift * 1.5 - roll
  }
}

export async function createBiped(scene: T.Scene, hero: Exclude<Hero, "john">) {
  const { scene: body } = await new GLTFLoader().loadAsync(
    `${import.meta.env.BASE_URL}art/${hero}.glb`,
  )
  function joint(name: string) {
    const bone = body.getObjectByName(name)
    if (!(bone instanceof T.Bone)) throw new Error(`Missing joint: ${name}`)
    return bone
  }
  const pelvis = joint("Pelvis")
  const right = leg(joint("ThighR"), joint("ShinR"), joint("FootR"))
  const left = leg(joint("ThighL"), joint("ShinL"), joint("FootL"))
  body.traverse((part) => {
    if (part instanceof T.SkinnedMesh) {
      part.castShadow = part.receiveShadow = true
      part.frustumCulled = false
      if (part.material.map) part.material.map.anisotropy = 4
    }
  })
  const animate = createStyle(hero, body, joint)
  scene.add(body)
  let facing = 0
  return (fighter: Fighter | null, dt: number) => {
    body.visible = fighter !== null
    if (!fighter) {
      facing = 0
      return
    }
    const { time, position, action, stride, stun, fallen: down } = fighter
    const target = action?.facing ?? fighter.facing
    facing = !facing || time <= dt || action ? target : damp(facing, target, 26, dt)
    body.position.copy(position)
    body.rotation.y = (facing * Math.PI) / 2

    const hurt = smoothstep(stun, 0, 0.14) * (1 - down)
    const mobile =
      !action ||
      action.skill === "veil" ||
      action.skill === "tackle" ||
      moves[action.skill].kind === "shot"
    const jump = smoothstep(position.y, 0, 0.55) * (1 - down)
    const walk = mobile && !fighter.disabled ? smoothstep(fighter.speed, 0, 3.4) * (1 - jump) : 0
    const wave = Math.sin(stride) * walk
    const breath = Math.sin(2.7 * time) * (1 - down)
    const bob = 0.006 * breath - walk * (0.037 - 0.024 * Math.cos(2 * stride)) - 0.08 * hurt
    const lift = 0.19 * walk * Math.cos(stride)
    function stance(height: number, shift: number, reach: number, tuckR = 0, tuckL = 0) {
      pelvis.position.set(0, lerp(height + bob, 0.153, down), shift)
      pelvis.rotation.x = (-down * Math.PI) / 2
      const step = reach + 0.325 * wave
      right(pelvis.position.y, step - shift, Math.max(0, lift) + tuckR, down, 0.865)
      left(pelvis.position.y, -step - shift, Math.max(0, -lift) + tuckL, down, 0.69)
    }
    animate({ fighter, stance, facing, walk, wave, breath, hurt, jump })
  }
}
