import * as THREE from "three"
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js"

type Point = [number, number, number]
type Patch = [number, number, number, number]
type Batches = {
  solid: THREE.BufferGeometry[]
  wire: THREE.BufferGeometry[]
  shade: THREE.BufferGeometry[]
}

// Pixel rectangles in the shared albedo atlas, with gutters for mipmaps.
const board: Patch = [8, 8, 512, 336]
const post: Patch = [544, 8, 32, 496]
const curb: Patch = [8, 360, 512, 44]
const wood: Patch = [8, 424, 512, 32]
const metal: Patch = [592, 8, 384, 384]
const white = 0xffffff
const steel = 0x243537
const enamel = 0x19564e

function canvas(width: number, height: number) {
  const image = document.createElement("canvas")
  image.width = width
  image.height = height
  const ctx = image.getContext("2d")
  if (!ctx) throw new Error("Cannot draw court prop textures")
  return ctx
}

function albedo() {
  const ctx = canvas(1024, 512)
  ctx.fillStyle = "white"
  ctx.fillRect(0, 0, 1024, 512)
  let seed = 317
  function rand() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }

  function surface([x, y, w, h]: Patch, base: string, draw: () => void) {
    ctx.save()
    ctx.translate(x, y)
    ctx.beginPath()
    ctx.rect(0, 0, w, h)
    ctx.clip()
    ctx.fillStyle = base
    ctx.fillRect(0, 0, w, h)
    draw()
    ctx.restore()
  }

  // Ragged clusters of exposed aggregate, rust or lifting paint.
  function chips(x: number, y: number, size: number, color: string) {
    ctx.fillStyle = color
    for (let i = 0; i < 18; i++) {
      const r = size * rand()
      ctx.fillRect(
        x + (rand() - 0.5) * r * 2,
        y + (rand() - 0.5) * r * 2,
        1 + r * 0.36,
        1 + r * 0.4,
      )
    }
  }

  surface(board, "#d7d2c4", () => {
    ctx.strokeStyle = "#292a27"
    ctx.lineWidth = 12
    ctx.strokeRect(7, 7, 498, 322)
    ctx.strokeRect(155, 120, 202, 144)
    for (let i = 0; i < 480; i++) {
      ctx.fillStyle = rand() < 0.6 ? "#4b322412" : "#fffef318"
      ctx.fillRect(rand() * 512, rand() * 336, 1 + rand() * 8, rand() * 110)
    }
    for (let i = 0; i < 440; i++) {
      let x = rand() * 512
      let y = rand() * 336
      if (i < 120) y = (i % 2 ? 15 : 316) + (rand() - 0.5) * 16
      else if (i < 200) x = (i % 2 ? 15 : 493) + (rand() - 0.5) * 16
      chips(x, y, 1 + rand() ** 3 * 9, "#753b1f78")
      ctx.fillStyle = "#a341142a"
      ctx.fillRect(x, y, 1 + rand() * 2, rand() ** 4 * 63)
    }
    for (const x of [32, 160, 352, 480]) {
      for (const y of [30, 306]) {
        chips(x, y, 11, "#673619c9")
        ctx.fillStyle = "#83320e60"
        ctx.fillRect(x - 2, y, 4, 17 + rand() * 54)
      }
    }
  })
  surface(post, "#196255", () => {
    for (let i = 0; i < 88; i++) {
      const x = rand() * 32
      const y = rand() * 496
      chips(x, y, 5, "#beb18781")
      chips(x, y, 3, "#662c15d0")
    }
    ctx.fillStyle = "#092c2d8c"
    ctx.fillRect(0, 452, 32, 44)
  })
  surface(curb, "#718579", () => {
    for (let i = 0; i < 750; i++) {
      const x = rand() * 512
      const y = rand() * 44
      chips(x, y, rand() * 9, rand() < 0.52 ? "#142a2766" : "#c9bd9255")
      ctx.fillStyle = "#16221942"
      ctx.fillRect(x, 43 - rand() ** 3 * 15, rand() * 12, 16)
    }
    ctx.fillStyle = "#25342cd0"
    ctx.fillRect(0, 0, 4, 44)
  })
  surface(wood, "#a5714d", () => {
    for (let i = 0; i < 390; i++) {
      ctx.fillStyle = rand() < 0.5 ? "#35190655" : "#ebca9c52"
      ctx.fillRect(rand() * 560 - 48, rand() * 32, 5 + rand() * 80, 1 + rand())
    }
    ctx.fillStyle = "#efc4989e"
    ctx.fillRect(0, 0, 512, 3)
    ctx.fillStyle = "#321d17ba"
    ctx.fillRect(0, 28, 512, 4)
  })
  surface(metal, "#ececec", () => {
    for (let i = 0; i < 900; i++) chips(rand() * 384, rand() * 384, 8, "#331c1050")
  })
  const pixels = ctx.getImageData(0, 0, 1024, 512)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grit = (rand() - 0.5) * 42
    for (let c = 0; c < 3; c++) pixels.data[i + c] += grit
  }
  ctx.putImageData(pixels, 0, 0)
  const texture = new THREE.CanvasTexture(ctx.canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

// Both the fence and the knotted net use this linear coverage mask. Mipmaps
// preserve the thin strands when they are smaller than a screen pixel.
function diamonds() {
  const ctx = canvas(128, 128)
  ctx.fillRect(0, 0, 128, 128)
  ctx.strokeStyle = "white"
  ctx.lineWidth = 8
  for (const x of [-128, 0, 128]) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + 128, 128)
    ctx.moveTo(x, 128)
    ctx.lineTo(x + 128, 0)
    ctx.stroke()
  }
  const texture = new THREE.CanvasTexture(ctx.canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}

function contactMask() {
  const ctx = canvas(128, 128)
  const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  fade.addColorStop(0, "#eaeaea")
  fade.addColorStop(0.46, "#858585")
  fade.addColorStop(1, "black")
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(ctx.canvas)
}

function tint(geometry: THREE.BufferGeometry, hex: number) {
  const color = new THREE.Color(hex)
  const count = geometry.attributes.position.count
  const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
  for (let i = 0; i < count; i++) colors.setXYZ(i, color.r, color.g, color.b)
  geometry.setAttribute("color", colors)
}

// Bake each local frame into vertex positions so all props share three draws.
function parts(batches: Batches, x: number, z: number, yaw = 0) {
  const frame = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z)
  function solid(geometry: THREE.BufferGeometry, color: number, [u, v, w, h]: Patch = metal) {
    const uv = geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        (u + 1 + uv.getX(i) * (w - 2)) / 1024,
        1 - (v + 1 + (1 - uv.getY(i)) * (h - 2)) / 512,
      )
    }
    tint(geometry, color)
    batches.solid.push(geometry.applyMatrix4(frame))
  }
  function box(at: Point, size: Point, color: number, patch?: Patch, tilt = 0) {
    solid(new THREE.BoxGeometry(...size).rotateX(tilt).translate(...at), color, patch)
  }
  function rod(start: Point, end: Point, radius: number, color: number, sides = 8) {
    const a = new THREE.Vector3(...start)
    const axis = new THREE.Vector3(...end).sub(a)
    const center = a.addScaledVector(axis, 0.5)
    const tube = new THREE.CylinderGeometry(radius, radius, axis.length(), sides)
    tube.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()),
    )
    solid(tube.translate(center.x, center.y, center.z), color)
  }
  function wire(geometry: THREE.BufferGeometry, across: number, down: number, color: number) {
    const uv = geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * across, uv.getY(i) * down)
    tint(geometry, color)
    batches.wire.push(geometry.applyMatrix4(frame))
  }
  function shadow(cx: number, cz: number, width: number, depth: number) {
    const plane = new THREE.PlaneGeometry(width, depth)
      .rotateX(-Math.PI / 2)
      .translate(cx, 0.005, cz)
    batches.shade.push(plane.applyMatrix4(frame))
  }
  return { solid, box, rod, wire, shadow }
}

function fence(batches: Batches) {
  const { box, rod, wire, shadow } = parts(batches, 0, -5.2)
  for (let x = -24; x <= 24; x += 2) {
    if (x < 24) {
      box([x + 1, 0.075, 0], [2, 0.15, 0.22], x % 4 ? white : 0xc6cfce, curb)
      shadow(x + 1, 0.1, 3.6, 0.34)
    }
    rod([x, 0.15, 0], [x, 1.04, 0], 0.035, enamel)
    rod([x, 1.012, 0], [x, 1.052, 0], 0.04, 0x396d62)
    box([x, 0.17, 0], [0.12, 0.04, 0.12], 0x33433c)
    for (const h of [0.242, 0.97]) {
      rod([x, h - 0.014, 0], [x, h + 0.014, 0], 0.039, 0x5f7970)
    }
  }
  for (const h of [0.215, 0.998]) rod([-24, h, 0], [24, h, 0], 0.019, enamel)
  wire(new THREE.PlaneGeometry(48, 0.78).translate(0, 0.606, 0), 504, 7, 0x25483f)
}

function basket(batches: Batches, x: number, yaw: number) {
  // The rim is the local origin in X/Z. A cantilever offsets the upright.
  const { box, rod, solid, wire, shadow } = parts(batches, x, -4.45, yaw)
  const orange = 0xe85b20
  box([-0.42, 1.45, -0.54], [0.15, 2.9, 0.15], white, post)
  box([-0.42, 0.033, -0.54], [0.3, 0.066, 0.29], steel)
  box([-0.42, 0.145, -0.54], [0.18, 0.2, 0.18], enamel)
  shadow(-0.42, -0.54, 0.9, 0.75)
  for (const side of [-1, 1]) {
    rod([-0.42, 2.05, -0.54], [side * 0.28, 2.66, -0.39], 0.037, enamel)
    rod([-0.42, 2.87, -0.54], [side * 0.49, 3.32, -0.39], 0.032, enamel)
    rod([-0.42 + side * 0.11, 0.06, -0.44], [-0.42 + side * 0.11, 0.09, -0.44], 0.018, 0x81766a, 6)
  }
  box([0, 3, -0.36], [1.42, 0.94, 0.06], steel)
  box([0, 3, -0.327], [1.4, 0.92, 0.012], white, board)
  for (const bx of [-0.61, -0.26, 0.26, 0.61]) {
    for (const by of [2.622, 3.378]) rod([bx, by, -0.322], [bx, by, -0.307], 0.013, steel, 6)
  }
  box([0, 2.672, -0.309], [0.196, 0.157, 0.024], 0x8c3823)
  box([0, 2.728, -0.254], [0.16, 0.029, 0.099], orange)
  for (const side of [-1, 1])
    rod([side * 0.07, 2.61, -0.3], [side * 0.158, 2.725, -0.166], 0.012, orange)
  solid(
    new THREE.TorusGeometry(0.23, 0.014, 8, 48).rotateX(Math.PI / 2).translate(0, 2.73, 0),
    orange,
  )
  const profile = [0.14, 0.132, 0.129, 0.145, 0.17, 0.205, 0.23].map(
    (r, i) => new THREE.Vector2(r, 2.31 + 0.068 * i),
  )
  wire(new THREE.LatheGeometry(profile, 36), 12, 3, 0xf1e5c9)
}

function bench(batches: Batches, x: number) {
  const { box, rod, shadow } = parts(batches, x, -4.59)
  shadow(0, 0, 2.5, 1.08)
  for (let i = 0; i < 4; i++) {
    const color = i % 2 ? 0xd9c9c5 : white
    box([0, 0.451, i * 0.118 - 0.156], [1.72, 0.103, 0.042], color, wood, -Math.PI / 2)
    box([0, 0.56 + i * 0.107, -0.21 - i * 0.018], [1.72, 0.09, 0.041], color, wood, -0.165)
  }
  for (const s of [-0.701, 0.701]) {
    box([s, 0.4, 0.015], [0.053, 0.06, 0.53], steel)
    for (const dz of [-0.21, 0.21]) {
      rod([s, 0.025, dz], [s, 0.406, dz * 0.76], 0.026, steel)
      box([s, 0.015, dz], [0.1, 0.03, 0.11], steel)
      shadow(s, dz, 0.35, 0.3)
    }
    rod([s, 0.39, -0.21], [s, 0.91, -0.299], 0.024, steel)
    for (let i = 0; i < 4; i++) {
      const y = 0.56 + i * 0.107
      const z = -0.21 - i * 0.018
      rod([s, y, z], [s, y, z + 0.029], 0.012, 0xa29a87, 6)
    }
    const arm = s * 1.17
    rod([arm, 0.44, 0.19], [arm, 0.638, 0.19], 0.018, steel)
    rod([arm, 0.638, 0.19], [arm, 0.638, -0.22], 0.018, 0x40514c)
  }
}

function bin(batches: Batches, x: number) {
  const { solid, rod, shadow } = parts(batches, x, -4.52)
  shadow(0, 0, 1.18, 1.05)
  rod([0, 0, 0], [0, 0.718, 0], 0.216, 0x121b1f, 24)
  for (let i = 0; i < 24; i++) {
    const angle = (i * Math.PI) / 12
    const px = 0.215 * Math.sin(angle)
    const pz = 0.215 * Math.cos(angle)
    rod([px, 0.08, pz], [px, 0.72, pz], 0.012, steel, 5)
  }
  for (const y of [0.068, 0.61, 0.716])
    rod([0, y - 0.023, 0], [0, y + 0.023, 0], 0.23, 0x334845, 24)
  const lip = [
    new THREE.Vector2(0.23, 0.73),
    new THREE.Vector2(0.201, 0.797),
    new THREE.Vector2(0.145, 0.8),
    new THREE.Vector2(0.14, 0.72),
  ]
  solid(new THREE.LatheGeometry(lip, 24), 0x42534d)
}

function sportsBag(batches: Batches) {
  const { rod, solid, box, shadow } = parts(batches, 4.32, -4.27, -0.25)
  const strap = 0x191c26
  shadow(0, 0, 1.06, 0.62)
  rod([-0.279, 0.157, 0], [0.279, 0.157, 0], 0.151, 0x932e39, 16)
  box([0, 0.036, 0], [0.55, 0.064, 0.26], strap)
  for (const x of [-0.26, -0.16, 0.16, 0.26]) {
    const width = Math.abs(x) > 0.2 ? 0.013 : 0.036
    rod([x - width / 2, 0.157, 0], [x + width / 2, 0.157, 0], 0.157, strap, 16)
  }
  for (const z of [-0.086, 0.086]) {
    const arch = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.16, 0.272, z),
      new THREE.Vector3(-0.068, 0.377, z * 0.5),
      new THREE.Vector3(0.084, 0.36, z * 0.5),
      new THREE.Vector3(0.16, 0.272, z),
    ])
    solid(new THREE.TubeGeometry(arch, 12, 0.012, 5), strap)
  }
}

export function addCourtProps(scene: THREE.Scene): void {
  const batches: Batches = { solid: [], wire: [], shade: [] }
  fence(batches)
  basket(batches, 4.15, 0.17)
  basket(batches, -12, 0.32)
  for (const x of [-14.35, -4.58, 5.72, 15]) bench(batches, x)
  for (const x of [-5.95, 13.56]) bin(batches, x)
  sportsBag(batches)

  const surface = new THREE.MeshStandardMaterial({
    map: albedo(),
    vertexColors: true,
    roughness: 0.41,
    metalness: 0.16,
  })
  const wire = new THREE.MeshStandardMaterial({
    alphaMap: diamonds(),
    vertexColors: true,
    roughness: 0.57,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  })
  const shade = new THREE.MeshBasicMaterial({
    color: 0x040a0d,
    alphaMap: contactMask(),
    transparent: true,
    depthWrite: false,
  })
  scene.add(
    new THREE.Mesh(mergeGeometries(batches.solid), surface),
    new THREE.Mesh(mergeGeometries(batches.wire), wire),
    new THREE.Mesh(mergeGeometries(batches.shade), shade),
  )
}
