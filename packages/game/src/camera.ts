import { MathUtils, PerspectiveCamera, Vector3 } from "three"
import { court, skills } from "./config"
import type { Game } from "./game"

const distance = 20
const slope = 0.245

export function createView() {
  const camera = new PerspectiveCamera(17, 1, 0.1, 90)
  camera.rotation.x = -Math.atan(slope)
  camera.position.set(0, 1.36 + distance * slope, distance)

  function follow(game: Game, aspect: number, dt = 0) {
    const { player, opponent } = game
    const height = Math.max(6.02, (opponent ? 6.3 : 5) / aspect) * (game.wide ? 1.24 : 1)
    const fov = MathUtils.radToDeg(2 * Math.atan(height / (2 * distance)))
    if (camera.aspect !== aspect || camera.fov !== fov) {
      camera.aspect = aspect
      camera.fov = fov
      camera.updateProjectionMatrix()
    }
    // Leave room to move before tracking. Depth and jumps never move the camera.
    const width = height * aspect
    // Reserve space for the barrier and its tilted rim in the nearest lane.
    // On narrow screens track a point ahead of John instead of cropping the spell.
    const room =
      player.hero === "john"
        ? Math.min(width * 0.18, width * 0.42 - skills.wall.distance - 0.9)
        : width * 0.14
    const center = player.position.x + player.facing * Math.max(0, -room)
    const band = MathUtils.clamp(room, 0, width * 0.14)
    const limit = court.halfWidth - Math.min(width * 0.14, room)
    const x = camera.position.x
    let target = MathUtils.clamp(x, center - band, center + band)
    if (opponent) {
      const lead = width * (aspect < 1 ? 0.27 : 0.14)
      const gap = opponent.position.x - player.position.x
      target = player.position.x + MathUtils.clamp(gap / 2, -lead, lead)
      // A nearby opponent behind the player must not push a new wall out of frame.
      if (player.action?.skill === "wall" || game.combat.wall?.owner === player) {
        const wallX =
          game.combat.wall?.position.x ?? player.position.x + player.facing * skills.wall.distance
        const span = width * 0.42
        const space = span - 0.9
        const ahead = MathUtils.clamp(target, wallX - space, wallX + space)
        // Leave an old wall behind rather than lose a nearby opponent.
        if (
          Math.abs(ahead - player.position.x) <= lead &&
          (Math.abs(gap) > span || Math.abs(ahead - opponent.position.x) <= span)
        )
          target = ahead
      }
    }
    // A teleport can cross the entire viewport between two frames.
    const inFrame = Math.abs(player.position.x - x) < width * 0.4
    const next = dt > 0 && inFrame ? MathUtils.damp(x, target, 14, dt) : target
    camera.position.x = MathUtils.clamp(next, -limit, limit)
  }
  function enemyDirection(game: Game) {
    if (!game.opponent) return 0
    camera.updateMatrixWorld()
    const x = game.opponent.position.clone().project(camera).x
    return x < -0.96 ? -1 : x > 0.96 ? 1 : 0
  }
  function reset() {
    camera.position.x = 0
  }
  function target(game: Game, x: number, y: number) {
    camera.updateMatrixWorld()
    const dir = new Vector3(x, y, 0.5).unproject(camera).sub(camera.position)
    const point = camera.position
      .clone()
      .addScaledVector(dir, (game.player.position.z - camera.position.z) / dir.z)
    point.y = MathUtils.clamp(point.y, 0.08, 5)
    return point
  }
  return { camera, follow, target, reset, enemyDirection }
}
