// World units are metres and seconds.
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
export const skills = {
  strike: { cost: 0, release: 0.09, recovery: 0.21, cooldown: 0.3, reach: 1.55 },
  bolt: { cost: 18, release: 0.16, recovery: 0.24, cooldown: 0.45, speed: 22 },
  wall: { cost: 38, release: 0.15, recovery: 0.27, cooldown: 3, distance: 1.9, duration: 2.35 },
} as const
export type Skill = keyof typeof skills
