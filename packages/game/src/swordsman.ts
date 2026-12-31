import * as T from "three"
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import { moves } from "./config"
import type { Fighter } from "./fighter"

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

export async function createSwordsman(scene: T.Scene) {
  const { scene: body } = await new GLTFLoader().loadAsync(
    `${import.meta.env.BASE_URL}art/swordsman.glb`,
  )
  function joint(name: string) {
    const bone = body.getObjectByName(name)
    if (!(bone instanceof T.Bone)) throw new Error(`Missing joint: ${name}`)
    return bone
  }
  const pelvis = joint("Pelvis")
  const spine = joint("Spine")
  const head = joint("Head")
  const knot = joint("Knot")
  const scarf = joint("Scarf")
  const scarfEnd = joint("ScarfEnd")
  const right = leg(joint("ThighR"), joint("ShinR"), joint("FootR"))
  const left = leg(joint("ThighL"), joint("ShinL"), joint("FootL"))
  const arm = joint("ArmR")
  const elbow = joint("ElbowR")
  const hand = joint("HandR")
  const grip = joint("Grip")
  const freeArm = joint("ArmL")
  const freeElbow = joint("ElbowL")
  const steel = new T.Color(0xb5deff)
  const ember = new T.Color(0xff691f)
  let blade: T.MeshStandardMaterial
  body.traverse((part) => {
    if (part instanceof T.SkinnedMesh) {
      part.castShadow = part.receiveShadow = true
      part.frustumCulled = false
      part.material.map.anisotropy = 4
      if (part.material.name === "Honed steel") blade = part.material
    }
  })
  scene.add(body)
  const angles = new T.Euler()
  const rotation = new T.Quaternion()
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

    // Sample the same clock as collision detection, including hit stop. Each attack
    // reaches its contact pose at release and follows through after the active window.
    let draw = 0
    let slash = 0
    let follow = 0
    let parry = 0
    let crouch = 0
    let rush = 0
    if (action) {
      const { elapsed, skill } = action
      if (skill === "slash" || skill === "parry" || skill === "rush") {
        const { release, active, recovery } = moves[skill]
        const t = elapsed - release
        const hold = 1 - smoothstep(t, active, recovery)
        if (skill === "slash") {
          const cut = smoothstep(elapsed / release, 0.48, 1)
          draw = smoothstep(elapsed / release, 0, 0.48) * (1 - cut)
          slash = cut * hold
          follow = smoothstep(t, active * 0.4, active + 0.08) * hold
        } else if (skill === "rush") {
          const launch = smoothstep(t, -0.065, 0)
          rush = launch * hold
          crouch = smoothstep(elapsed / release, 0, 0.6) * (1 - launch)
        } else {
          parry = smoothstep(elapsed, 0, release) * hold
        }
      }
    }

    const hurt = smoothstep(stun, 0, 0.14) * (1 - down)
    const walk = action || fighter.disabled ? 0 : smoothstep(fighter.speed, 0, 3.4)
    const wave = Math.sin(stride) * walk
    const breath = Math.sin(2.7 * time) * (1 - down)
    const height =
      0.95 -
      walk * (0.037 - 0.024 * Math.cos(2 * stride)) -
      0.085 * slash -
      0.065 * parry -
      0.255 * crouch -
      0.235 * rush -
      0.08 * hurt +
      0.006 * breath
    const shift = 0.063 * slash - 0.145 * crouch - 0.063 * rush - 0.05 * hurt
    pelvis.position.set(0, lerp(height, 0.153, down), shift)
    pelvis.rotation.x = (-down * Math.PI) / 2
    const stance = 0.245 * (1 - walk) + 0.14 * slash + 0.18 * crouch + 0.28 * rush
    const step = 0.325 * wave
    const lift = 0.19 * walk * Math.cos(stride)
    right(pelvis.position.y, stance + step - shift, Math.max(0, lift), down, 0.865)
    left(pelvis.position.y, -stance - step - shift, Math.max(0, -lift), down, 0.69)

    const lean =
      0.09 + 0.014 * breath + 0.17 * walk + 0.17 * slash + 0.5 * crouch + 0.64 * rush - 0.49 * hurt
    const twist =
      -0.43 * facing * (1 - slash - rush - crouch) -
      0.19 * wave -
      0.48 * draw +
      0.31 * slash +
      0.54 * follow -
      0.78 * rush -
      0.56 * crouch
    spine.rotation.set(lerp(lean, 0, down), twist * (1 - down), 0.055 * hurt)
    head.rotation.set(
      lerp(0.06 - lean - 0.26 * hurt, 0.21, down),
      -0.78 * twist - 0.13 * facing,
      0.095 * hurt,
    )
    knot.rotation.x = 0.17 * wave + 0.25 * rush
    scarf.rotation.x = lerp(
      0.15 + 0.16 * walk - 0.36 * crouch - 0.29 * rush + 0.095 * Math.sin(time * 5),
      1.6,
      down,
    )
    scarfEnd.rotation.x = 0.13 * Math.sin(time * 6 - 1) - 0.085 * wave
    scarfEnd.rotation.y = 0.18 * Math.sin(time * 4.2) + 0.3 * slash
    freeArm.rotation.set(
      lerp(
        -0.29 - 0.64 * wave - 1.64 * crouch + 1.49 * rush + 0.91 * slash - 0.41 * parry,
        0.07,
        down,
      ),
      0.77 * rush,
      0.32 + 0.45 * hurt,
      "YXZ",
    )
    freeElbow.rotation.x = lerp(
      -1.42 + 0.79 * walk + 1.24 * crouch + 1.1 * rush + 0.83 * slash,
      -0.25,
      down,
    )

    // Aim the sword in pelvis space. Counter-rotate the shoulder and grip so that
    // torso twist moves the hilt without turning the edge away from its target.
    const pitch = lerp(
      -0.15 +
        0.58 * wave +
        0.53 * draw -
        0.78 * slash -
        0.18 * parry +
        0.97 * crouch +
        1.36 * rush +
        0.28 * hurt,
      0.01,
      down,
    )
    const yaw = -0.9 * draw + 0.29 * slash + 0.47 * follow + 0.18 * parry
    rotation.setFromEuler(
      angles.set(
        pitch,
        yaw,
        lerp(-0.17 - 0.48 * draw - 0.23 * hurt - 0.16 * rush, -0.42, down),
        "YXZ",
      ),
    )
    arm.quaternion.copy(spine.quaternion).invert().multiply(rotation)
    elbow.rotation.x = lerp(
      -1.08 - 0.56 * draw + 0.76 * slash - 0.08 * parry - 0.95 * crouch - 0.86 * rush,
      -0.12,
      down,
    )
    hand.rotation.x = 0.41 * (1 - down) + 0.26 * slash - 0.39 * parry
    const edge = lerp(
      -0.36 +
        0.035 * breath +
        0.54 * walk -
        0.51 * draw +
        0.42 * slash +
        0.19 * follow -
        0.83 * parry +
        0.2 * crouch +
        0.27 * rush +
        0.78 * hurt,
      Math.PI / 2,
      down,
    )
    const sweep =
      -2.23 * draw + 0.14 * slash + 0.85 * follow - 0.89 * crouch + 0.1 * rush - 0.57 * down
    grip.quaternion.copy(rotation.multiply(elbow.quaternion).multiply(hand.quaternion)).invert()
    grip.quaternion.multiply(
      rotation.setFromEuler(angles.set(edge, sweep, 0.22 + 0.44 * slash, "XYZ")),
    )
    // The blade has a separate UV strip, with a narrow diagonal band of light.
    if (blade.emissiveMap) blade.emissiveMap.offset.y = -time * 0.86
    blade.emissive.copy(steel).lerp(ember, crouch + rush)
    const shine = fighter.protection > 0 ? 1.2 : 0.5 * (1 - down)
    blade.emissiveIntensity = shine + 1.6 * slash + 1.45 * parry + 1.9 * crouch + 2.6 * rush
  }
}
