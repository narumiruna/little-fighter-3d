import * as T from "three"

// Project the night-market artwork onto the facades, roof pitches and recessed
// storefronts. The 2000 x 667 panorama extends 360 units above y=0 for portrait screens.
type Corner = [number, number, number]
function project([x, y, z]: Corner) {
  const depth = (20 - z) / 26.4
  return new T.Vector3(((x - 1000) * depth) / 122, 6.26 + ((605 - y) / 135 - 6.26) * depth, z)
}

export function addDistrict(
  scene: T.Scene,
  village: T.Texture,
  street: T.Texture,
  skyline: T.Texture,
) {
  scene.background = new T.Color(0x061824)
  for (const texture of [village, street, skyline]) {
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = 4
  }
  const points: number[] = []
  const uv: number[] = []
  const colors: number[] = []
  function quad(a: Corner, b: Corner, c: Corner, d: Corner, light = 1) {
    for (const corner of [a, b, c, c, d, a]) {
      points.push(...project(corner).toArray())
      uv.push(corner[0] / 2000, (667 - corner[1]) / 1027)
      colors.push(light * 0.85, light * 0.9, light * 0.97)
    }
  }
  function facade(x: number, right: number, top: number, bottom: number, z: number, light = 1) {
    quad([x, top, z], [right, top, z], [right, bottom, z], [x, bottom, z], light)
  }
  function shop(x: number, right: number, ridge: number, eave: number, z: number) {
    const lip = z + 0.38
    const depth = z - 1.1
    facade(x, right, eave, 635, z, 0.92)
    quad([x, ridge, depth], [right, ridge, depth], [right, eave, lip], [x, eave, lip])
    quad([x, eave, lip], [right, eave, lip], [right, eave + 5, z], [x, eave + 5, z], 0.42)
    for (const edge of [x, right]) {
      const side = edge + (edge === x ? 19 : -19)
      quad([edge, eave, z], [edge, 635, z], [side, 635, depth], [side, ridge, depth], 0.36)
    }
  }
  const nearZ = -6.55
  // Rear apartments and shopping plaza recede more slowly than the market.
  const sky = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: skyline, color: 0xe7f8ff }),
  )
  const tl = project([-500, -455, -22])
  const br = project([2500, 610, -22])
  sky.position.lerpVectors(tl, br, 0.5)
  sky.scale.set(br.x - tl.x, tl.y - br.y, 1)
  scene.add(sky)
  const blocks = new T.MeshBasicMaterial({ map: street, color: 0xced8de, alphaTest: 0.5 })
  for (const side of [-1, 1]) {
    const streetRow = new T.Mesh(new T.PlaneGeometry(20.75, 8.81), blocks)
    streetRow.position.set(side * 18.225, 4.195, -8.05)
    scene.add(streetRow)
  }
  const roofs = [
    [0, 260],
    [364, 257],
    [381, 246],
    [555, 278],
    [686, 303],
    [924, 272],
    [1000, 288],
    [1093, 269],
    [1144, 310],
    [1265, 273],
    [1450, 314],
    [1570, 291],
    [1630, 311],
    [1710, 295],
    [1750, 316],
    [2000, 333],
  ]
  for (let i = 1; i < roofs.length; i++) {
    const [x, y] = roofs[i - 1]
    const [x2, y2] = roofs[i]
    quad([x, y, -9.5], [x2, y2, -9.5], [x2, 642, -9.5], [x, 642, -9.5], 0.81)
  }
  facade(0, 346, -360, 642, -7.4)
  shop(0, 226, 341, 394, nearZ)
  shop(218, 439, 381, 446, -6.41)
  shop(433, 588, 403, 461, -6.72)
  shop(582, 735, 399, 430, -6.52)
  shop(855, 1137, 366, 400, nearZ)
  quad([856, 405, -6.48], [927, 335, -7.38], [1041, 336, -7.38], [1139, 400, -6.48])
  shop(1132, 1212, 387, 412, -6.6)
  shop(1207, 1362, 389, 416, -6.45)
  shop(1356, 1500, 406, 453, -6.63)
  shop(1517, 1779, 367, 425, -6.51)
  shop(1773, 2000, 373, 411, -6.48)
  const geo = new T.BufferGeometry()
  geo.setAttribute("position", new T.Float32BufferAttribute(points, 3))
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3))
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2))
  scene.add(
    new T.Mesh(
      geo,
      new T.MeshBasicMaterial({ map: village, vertexColors: true, side: T.DoubleSide }),
    ),
  )

  const glow = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `varying vec2 st;varying vec3 col;void main(){st=uv;col=instanceColor;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st;varying vec3 col;void main(){float r=2.*length(st-.5);gl_FragColor=vec4(col,exp(-5.*r)*(1.-smoothstep(.72,1.,r)));}`,
  })
  const halos = new T.InstancedMesh(new T.PlaneGeometry(), glow, 14)
  const transform = new T.Matrix4()
  function light(i: number, pos: T.Vector3, size: number, color: number) {
    halos.setMatrixAt(i, transform.makeScale(size, size, 1).setPosition(pos))
    halos.setColorAt(i, new T.Color(color))
  }
  const windows = [
    [294, 457],
    [557, 452],
    [604, 435],
    [806, 408],
    [1156, 441],
    [1417, 465],
    [1505, 463],
    [1586, 453],
    [1805, 416],
  ]
  windows.forEach(([x, y], i) => {
    light(i, project([x, y, -5.87]), 1.65, 0xe37728)
  })
  light(9, project([251, 232, -6.24]), 3.55, 0xee2720)
  light(10, project([1071, 188, -15]), 3.6, 0x508496)
  light(11, new T.Vector3(5.48, 3.47, -4.4), 4.1, 0x67ace2)
  light(12, new T.Vector3(-11, 3.68, -4.4), 4.6, 0x9ce6fb)
  light(13, new T.Vector3(12, 2.34, -6.5), 3.6, 0xf27824)
  scene.add(halos)
}
