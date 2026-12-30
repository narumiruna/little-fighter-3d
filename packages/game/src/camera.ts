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
    const height = Math.max(6.02, 5 / aspect) * (game.wide ? 1.24 : 1)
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
    const room = Math.min(width * 0.18, width * 0.42 - skills.wall.distance - 0.9)
    const center = game.position.x + game.facing * Math.max(0, -room)
    const band = MathUtils.clamp(room, 0, width * 0.155)
    const limit = Math.max(0, Math.min(court.halfWidth - room, 24 - width * 0.65))
    const x = camera.position.x
    const target = MathUtils.clamp(x, center - band, center + band)
    const next = dt > 0 ? MathUtils.damp(x, target, 14, dt) : target
    camera.position.x = MathUtils.clamp(next, -limit, limit)
  }
  function reset() {
    camera.position.x = 0
  }
  function target(game: Game, x: number, y: number) {
    camera.updateMatrixWorld()
    const dir = new Vector3(x, y, 0.5).unproject(camera).sub(camera.position)
    const point = camera.position
      .clone()
      .addScaledVector(dir, (game.position.z - camera.position.z) / dir.z)
    point.y = MathUtils.clamp(point.y, 0.08, 5)
    return point
  }
  return { camera, follow, target, reset }
}
