import * as T from "three"
import type { Fighter } from "./fighter"

// A sprung striking post with a leather pad and brass fasteners.
export function createDummy(scene: T.Scene) {
  const stand = new T.Group()
  const post = new T.Group()
  stand.add(post)
  scene.add(stand)
  const steel = new T.MeshStandardMaterial({ color: 0x404351, metalness: 0.62, roughness: 0.39 })
  const brass = new T.MeshStandardMaterial({ color: 0xe8ab60, metalness: 0.49, roughness: 0.41 })
  const wood = new T.MeshStandardMaterial({ color: 0x793619 })
  const pad = new T.MeshStandardMaterial({ color: 0x8b281d, roughness: 0.53 })
  function cylinder(
    parent: T.Group,
    y: number,
    radius: number,
    height: number,
    material: T.Material,
  ) {
    const mesh = new T.Mesh(new T.CylinderGeometry(radius, radius, height, 28), material)
    mesh.position.y = y
    mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  cylinder(stand, 0.07, 0.35, 0.14, steel)
  cylinder(stand, 0.14, 0.325, 0.015, brass)
  cylinder(post, 0.93, 0.124, 1.66, wood)
  cylinder(post, 1.15, 0.215, 0.74, pad)
  for (const y of [0.28, 0.72, 1.58, 1.76]) cylinder(post, y, 0.14, 0.06, steel)
  for (const y of [0.81, 1.49]) cylinder(post, y, 0.22, 0.026, brass)
  for (const side of [-1, 1]) {
    for (const [i, radius] of [0.156, 0.125, 0.058].entries()) {
      const ring = cylinder(post, 1.16, radius, 0.018, i === 1 ? pad : brass)
      ring.rotation.z = Math.PI / 2
      ring.position.x = side * (0.21 + 0.012 * i)
    }
  }
  return (target: Fighter | null) => {
    stand.visible = !!target
    if (!target) return
    stand.position.copy(target.position)
    const hit = Math.min(1, target.stun * 5)
    post.rotation.z = (target.fallen * 1.46 + 0.24 * hit) * target.facing
    post.position.y = 0.19 * target.fallen
    pad.emissive.setRGB(hit * 0.8, hit * 0.21, target.protection > 0 ? 0.4 : 0)
  }
}
