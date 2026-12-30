import * as T from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { mage, skills } from "./config"
import type { Game } from "./game"

function makeWand() {
  const wand = new T.Group()
  function segment(
    y: number,
    length: number,
    top: number,
    bottom: number,
    color: number,
    metalness: number,
  ) {
    const piece = new T.Mesh(
      new T.CylinderGeometry(top, bottom, length, 12),
      new T.MeshStandardMaterial({ color, metalness, roughness: 0.34 }),
    )
    piece.position.y = y
    piece.castShadow = true
    wand.add(piece)
  }
  segment(0.13, 0.51, 0.012, 0.023, 0x752f19, 0.12)
  segment(-0.105, 0.034, 0.023, 0.025, 0xecd897, 0.58)
  segment(0.054, 0.026, 0.024, 0.023, 0xe5bb75, 0.59)
  segment(0.341, 0.069, 0.016, 0.014, 0xecc683, 0.61)
  segment(0.393, 0.046, 0.004, 0.018, 0xed92f7, 0.26)
  return wand
}

// Solve the hip and knee together so the feet stay planted as the pelvis moves.
function leg(hip: T.Object3D, knee: T.Object3D, foot: T.Object3D) {
  const thigh = knee.position.length()
  const shin = foot.position.length()
  return (height: number, forward: number, lift: number, tilt: number) => {
    const drop = height - lift
    const length = Math.min(thigh + shin, Math.hypot(forward, drop))
    const bend = Math.acos(
      T.MathUtils.clamp(
        (length * length - thigh * thigh - shin * shin) / (2 * thigh * shin),
        -1,
        1,
      ),
    )
    const angle =
      -Math.atan2(forward, drop) - Math.atan2(shin * Math.sin(bend), thigh + shin * Math.cos(bend))
    hip.rotation.x = angle
    knee.rotation.x = bend
    foot.rotation.x = tilt - angle - bend
  }
}

export async function createMage(scene: T.Scene) {
  const { scene: body } = await new GLTFLoader().loadAsync(
    `${import.meta.env.BASE_URL}art/john.glb`,
  )
  function joint(name: string) {
    const bone = body.getObjectByName(name)
    if (!(bone instanceof T.Bone)) throw new Error(`Missing joint: ${name}`)
    return bone
  }
  const pelvis = joint("Pelvis")
  const base = pelvis.position.y
  const spine = joint("Spine")
  const head = joint("Head")
  head.scale.setScalar(1.08)
  const hair = joint("Ponytail")
  const cape = joint("Cape")
  const hem = joint("CapeHem")
  const arm = joint("ArmR")
  const elbow = joint("ElbowR")
  const hand = joint("HandR")
  const offArm = joint("ArmL")
  const offElbow = joint("ElbowL")
  const right = leg(joint("ThighR"), joint("ShinR"), joint("FootR"))
  const left = leg(joint("ThighL"), joint("ShinL"), joint("FootL"))
  body.traverse((part) => {
    if (part instanceof T.SkinnedMesh) {
      part.castShadow = part.receiveShadow = true
      part.frustumCulled = false
      part.material.map.anisotropy = 4
      part.material.roughness = 0.59
    }
  })
  const wand = makeWand()
  const grip = new T.Vector3(0, -0.069, 0.016)
  const tip = new T.Vector3()
  const lamp = new T.PointLight(0xff50cf, 0.15, 1.6)
  scene.add(body, wand, lamp)
  let facing = 1
  return (game: Game, dt: number) => {
    const { time, stride, position, action } = game
    const moving = Math.min(1, game.speed / mage.speed)
    const sprint = T.MathUtils.smoothstep(game.speed, mage.speed, mage.sprint)
    const jump = Math.min(1, position.y * 3)
    const walking = moving * (1 - jump)
    const wave = Math.sin(stride)
    const breath = Math.sin(time * 2.6)
    let reach = 0
    if (action) {
      const { release, recovery } = skills[action.skill]
      const t = action.elapsed / release
      reach =
        t < 1
          ? t ** 4 - 0.32 * Math.sin(t * Math.PI)
          : 1 - T.MathUtils.smoothstep(action.elapsed - release, 0, recovery)
    }
    const punch = action?.skill === "strike" ? reach : 0
    const cast = action?.skill === "strike" ? 0 : reach
    // Turn through the camera instead of mirroring the model or swapping sprites.
    facing = game.time <= dt || action ? game.facing : T.MathUtils.damp(facing, game.facing, 26, dt)
    body.position.copy(position)
    body.rotation.y = facing * (1.08 + 0.3 * walking)
    const crouch = 0.085 + 0.03 * reach + 0.037 * walking * Math.cos(2 * stride) + 0.028 * jump
    pelvis.position.y = base - crouch
    pelvis.rotation.y = 0.095 * wave * walking
    const footfall = walking * wave * (0.286 + 0.087 * sprint)
    right(
      0.893 - crouch,
      footfall - 0.264 * (1 - walking),
      walking * Math.max(0, Math.cos(stride)) * 0.215 + 0.26 * jump,
      0.41 * jump,
    )
    left(
      0.893 - crouch,
      -footfall + 0.262 * (1 - walking),
      walking * Math.max(0, -Math.cos(stride)) * 0.215 + 0.15 * jump,
      0.22 * jump,
    )
    spine.rotation.set(
      0.105 + 0.15 * reach + walking * (0.07 + 0.18 * sprint) + 0.018 * breath,
      -0.13 * facing * (1 - walking) + 0.45 * (cast - punch) - 0.19 * wave * walking,
      0,
    )
    head.rotation.set(
      -0.09 - 0.21 * sprint - 0.03 * breath,
      0.21 * facing * (1 - walking) - 0.31 * (cast - punch),
      0.023 * breath,
    )
    hair.rotation.x = 0.42 + 0.34 * walking + 0.15 * Math.sin(time * 5) + 0.25 * jump
    cape.rotation.x = 0.15 + 0.6 * walking + 0.17 * jump + 0.07 * Math.sin(time * 4)
    hem.rotation.x = 0.19 + 0.16 * Math.sin(time * 4.1 + 0.3) + 0.15 * walking * Math.cos(stride)
    hem.rotation.z = 0.18 * Math.sin(time * 3)
    const swing = walking * (1 - Math.abs(reach))
    arm.rotation.set(
      -0.9 - 0.72 * cast + 0.4 * punch + swing * (0.6 + 0.73 * wave) + 0.04 * breath,
      0,
      -0.21,
    )
    elbow.rotation.x = -0.91 + 0.86 * cast + 0.12 * swing
    offArm.rotation.set(-0.24 - 1.38 * punch + 0.64 * cast + swing * (0.21 - 0.78 * wave), 0, 0.26)
    offElbow.rotation.x = -1.94 + 1.82 * punch + 0.91 * swing
    wand.position.copy(grip)
    hand.localToWorld(wand.position)
    wand.rotation.z = -facing * (0.92 + 0.6 * cast + 0.065 * breath + 0.31 * swing * wave)
    wand.rotation.x = 0.09
    wand.localToWorld(tip.set(0, 0.413, 0))
    lamp.position.copy(tip)
    lamp.intensity = 0.12 + 0.38 * Math.max(0, cast)
    return tip
  }
}
