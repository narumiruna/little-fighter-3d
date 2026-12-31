// World units are metres and seconds. Recovery includes the active window.
export const court = { halfWidth: 16, halfDepth: 2.35 }
export const mage = {
  hp: 500,
  mp: 200,
  regen: 20,
  regenDelay: 0.65,
  speed: 3.55,
  sprint: 6.35,
  jumpSpeed: 7.8,
  gravity: 23,
}
export const body = { halfWidth: 0.235, halfDepth: 0.23, bottom: 0.05, top: 1.78 }
export const reaction = {
  freeze: 0.05,
  down: 1.05,
  protection: 0.46,
  threshold: 100,
  decay: 25,
}
export const skills = {
  strike: {
    cost: 0,
    release: 0.09,
    recovery: 0.21,
    cooldown: 0.3,
    reach: 1.55,
    active: 0.083,
    depth: 0.3,
    damage: 25,
    stun: 0.16,
    push: 0.32,
    imbalance: 40,
  },
  bolt: {
    cost: 18,
    release: 0.16,
    recovery: 0.24,
    cooldown: 0.45,
    speed: 22,
    forward: 0.98,
    height: 1.24,
    radius: 0.14,
    damage: 40,
    stun: 0.17,
    push: 0.53,
    imbalance: 44,
  },
  wall: {
    cost: 38,
    release: 0.15,
    recovery: 0.27,
    cooldown: 3,
    distance: 1.9,
    duration: 2.35,
    halfDepth: 0.72,
    height: 1.19,
  },
} as const
export const moves = {
  ...skills,
  slash: {
    cost: 0,
    release: 0.14,
    active: 0.1,
    recovery: 0.36,
    cooldown: 0.59,
    reach: 1.8,
    depth: 0.33,
    damage: 32,
    stun: 0.22,
    push: 0.46,
    imbalance: 48,
  },
  parry: { cost: 20, release: 0.05, active: 0.25, recovery: 0.42, cooldown: 1.5 },
  rush: {
    cost: 30,
    release: 0.4,
    active: 0.2,
    recovery: 0.65,
    cooldown: 2.4,
    distance: 3,
    reach: 1,
    depth: 0.32,
    damage: 55,
    stun: 0.3,
    push: 1.16,
    imbalance: 75,
  },
} as const
export const ai = { interval: 6, alignment: 0.24, range: 1.54, lungeRange: 3.68, seed: 37 }
export type Skill = keyof typeof skills
export type Move = keyof typeof moves
