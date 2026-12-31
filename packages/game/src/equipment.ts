import * as T from "three"

const gold = 0xf6b54a
const brass = 0x995027
const silk = 0xffedb2
const ebony = 0x251932

// Bake the facets, grip wraps and fittings into a single draw call per weapon.
// The fist is at the origin, +Z along the blade, +Y towards its spine.
function forge() {
  const vertices: number[] = []
  const colors: number[] = []
  const tint = new T.Color()
  function paint(color: number) {
    tint.setHex(color)
    while (colors.length < vertices.length) colors.push(tint.r, tint.g, tint.b)
  }
  function solid(geometry: T.BufferGeometry, color: number) {
    const { position } = (geometry.index ? geometry.toNonIndexed() : geometry).attributes
    vertices.push(...position.array)
    paint(color)
  }
  function band(z: number, radius: number, length: number, color: number, taper = 1) {
    solid(
      new T.CylinderGeometry(radius * taper, radius, length, 12)
        .rotateX(Math.PI / 2)
        .translate(0, 0, z),
      color,
    )
  }
  function gem(z: number, width: number, height: number, depth: number, color: number) {
    solid(new T.OctahedronGeometry().scale(width, height, depth).translate(0, 0, z), color)
  }
  // Join two sections with a planar strip, mirrored on both faces of the weapon.
  type Point = [x: number, y: number, z: number]
  function strip(a: Point, b: Point, c: Point, d: Point, color: number) {
    for (const side of [-1, 1]) {
      for (const [x, y, z] of [a, b, c, b, c, d]) vertices.push(x * side, y, z)
    }
    paint(color)
  }
  function mount(parent: T.Object3D, glow: number) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3))
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3))
    geometry.computeVertexNormals()
    const material = new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      metalness: 0.29,
      roughness: 0.31,
      emissive: glow,
      emissiveIntensity: 0.045,
    })
    const mesh = new T.Mesh(geometry, material)
    mesh.castShadow = true
    parent.add(mesh)
    return mesh
  }
  return { band, gem, strip, mount, solid }
}

export function sword(grip: T.Object3D, hero: "deep" | "freeze" | "rudolf") {
  const { band, gem, strip, mount, solid } = forge()
  const ice = hero === "freeze"
  const short = hero === "rudolf"
  const trim = ice ? 0x77ffff : short ? 0xf6b382 : 0x416eff
  const guard = ice ? 0x357bff : short ? ebony : 0x172281
  const end = short ? -0.135 : -0.21
  band((end + 0.09) / 2, 0.021, 0.09 - end, ebony)
  for (let z = end; z < 0.078; z += 0.02) band(z, 0.022, 0.011, short ? 0x902530 : guard, 1.08)
  band(end, 0.029, 0.028, ice ? trim : gold)
  gem(end - 0.026, 0.032, 0.038, 0.043, guard)
  band(0.074, 0.032, 0.022, ice ? trim : gold)
  if (short) {
    band(0.091, 0.072, 0.018, ebony)
    band(0.102, 0.069, 0.006, brass)
  } else {
    for (const side of [-1, 1]) {
      const fin = new T.OctahedronGeometry().scale(0.042, ice ? 0.16 : 0.115, 0.047)
      solid(
        fin.rotateX(side * (ice ? 0.68 : -0.32)).translate(0, side * 0.09, ice ? 0.17 : 0.084),
        guard,
      )
    }
    gem(0.11, 0.053, 0.154, 0.074, trim)
    gem(0.11, 0.068, 0.059, 0.044, ice ? 0xffffff : gold)
  }
  // Profile: distance along blade, spine rise and half-width. Polish the two
  // edges separately from the dark fuller and raised central ridge.
  const profile = short
    ? [
        [0.11, 0, 0.028],
        [0.53, 0.014, 0.024],
        [0.68, 0.045, 0.021],
        [0.78, 0.082, 0],
      ]
    : ice
      ? [
          [0.13, 0, 0.06],
          [0.32, 0, 0.112],
          [0.42, 0, 0.079],
          [0.68, 0, 0.089],
          [1.13, 0, 0],
        ]
      : [
          [0.14, 0, 0.079],
          [0.26, 0, 0.09],
          [0.92, 0, 0.073],
          [1.07, 0.018, 0.054],
          [1.19, 0.068, 0],
        ]
  const section = [
    [0, 1],
    [0.14, 0.72],
    [0.18, 0.37],
    [0.095, 0.3],
    [0.22, 0.15],
    [0.17, -0.54],
    [0, -1],
  ]
  const colors = ice
    ? [0xb8ffff, 0x429aef, 0xc4ffff, 0x5dffff, 0x2587ef, 0xaaffff]
    : [0xffffff, 0xb2d6ed, 0x39507a, 0x6784ae, 0x92acc9, 0xfaffff]
  function point(i: number, j: number): [number, number, number] {
    const [z, y, w] = profile[i]
    const [x, h] = section[j]
    return [x * w, y + h * w, z]
  }
  for (let i = 1; i < profile.length; i++) {
    colors.forEach((color, j) => {
      strip(point(i - 1, j), point(i - 1, j + 1), point(i, j), point(i, j + 1), color)
    })
  }
  return mount(grip, ice ? 0x47ecff : short ? 0xddeaff : 0xffaf48)
}

export function shuriken(grip: T.Object3D) {
  const { solid, mount } = forge()
  for (let i = 0; i < 4; i++) {
    solid(
      new T.OctahedronGeometry()
        .scale(0.009, 0.036, 0.061)
        .translate(0, 0, 0.073)
        .rotateX((i * Math.PI) / 2)
        .translate(0, 0, 0.092),
      0xd5efff,
    )
  }
  solid(new T.TorusGeometry(0.028, 0.011, 6, 12).rotateY(Math.PI / 2).translate(0, 0, 0.092), brass)
  return mount(grip, 0x96beff)
}

export function bow(left: T.Object3D, right: T.Object3D, spine: T.Bone) {
  const quiver = forge()
  quiver.band(0.18, 0.061, 0.57, 0x682a19, 1.31)
  for (const z of [-0.09, 0.32, 0.43, 0.46]) quiver.band(z, z < 0 ? 0.068 : 0.082, 0.02, gold)
  for (const i of [-1, 0, 1]) {
    const x = 0.034 * i
    const y = i === 0 ? 0.024 : -0.024
    const z = 0.65 + i * 0.038
    quiver.solid(
      new T.CylinderGeometry(0.008, 0.008, 0.34, 6).rotateX(Math.PI / 2).translate(x, y, z - 0.1),
      silk,
    )
    quiver.solid(new T.OctahedronGeometry().scale(0.016, 0.027, 0.078).translate(x, y, z), 0xff8428)
  }
  const caseMesh = quiver.mount(spine, brass)
  caseMesh.position.set(0.086, 0.02, -0.196)
  caseMesh.rotation.set(-1.95, -0.34, 0)

  const { solid, strip, mount } = forge()
  solid(new T.CylinderGeometry(0.026, 0.026, 0.26, 10), ebony)
  for (const s of [-1, 1]) {
    // Laminated horn limbs with gilt edges, reflex tips and brass nocks.
    const limb = [
      [0.09, 0, 0.033],
      [0.135, 0, 0.044],
      [0.19, 0.027, 0.03],
      [0.27, 0.011, 0.028],
      [0.4, -0.058, 0.024],
      [0.56, -0.17, 0.018],
      [0.65, -0.21, 0.016],
      [0.71, -0.206, 0.013],
      [0.78, -0.146, 0.005],
    ]
    function point(i: number, offset: number): [number, number, number] {
      const [y, z, w] = limb[i]
      return [w * (1 - Math.abs(offset) * 0.55), y * s, z + w * offset]
    }
    for (let i = 1; i < limb.length; i++) {
      const offsets = [-1, -0.38, 0.5, 1]
      const colors = i === 1 || i > 6 ? [brass, gold, silk] : [0x732d1d, 0xed8a26, gold]
      colors.forEach((c, j) => {
        strip(
          point(i - 1, offsets[j]),
          point(i, offsets[j]),
          point(i - 1, offsets[j + 1]),
          point(i, offsets[j + 1]),
          c,
        )
      })
      for (const side of [-1, 1]) {
        const a = point(i - 1, side)
        const b = point(i, side)
        strip(a, b, [0, a[1], a[2]], [0, b[1], b[2]], gold)
      }
    }
    for (const y of [0.067, 0.085, 0.128])
      solid(new T.CylinderGeometry(0.032, 0.032, 0.012, 10).translate(0, s * y, 0), gold)
    solid(new T.OctahedronGeometry(0.037).translate(0, s * 0.136, 0.01), 0x38c1cb)
  }
  mount(left, gold)
  const shaft = forge()
  shaft.band(0.413, 0.009, 0.83, silk)
  shaft.band(0.848, 0.033, 0.116, 0xb3e2ff, 0)
  shaft.gem(0.08, 0.019, 0.04, 0.092, 0xe44627)
  const arrow = shaft.mount(left, gold)
  const strings = [-1, 1].map(() => {
    const cord = new T.Mesh(
      new T.CylinderGeometry(0.004, 0.004, 1, 5),
      new T.MeshBasicMaterial({ color: silk }),
    )
    left.add(cord)
    return cord
  })
  const nock = new T.Vector3()
  const tip = new T.Vector3()
  const axis = new T.Vector3(0, 1, 0)
  const rest = new T.Vector3(0, 0, -0.215)
  return (draw: number, loaded: boolean) => {
    // At full draw the center of the string follows the archer's fingers.
    if (draw) {
      left.worldToLocal(right.getWorldPosition(nock))
      nock.lerp(rest, 1 - draw)
    } else nock.copy(rest)
    strings.forEach((cord, i) => {
      tip.set(0, i ? 0.7 : -0.7, -0.21)
      cord.position.lerpVectors(tip, nock, 0.5)
      cord.scale.y = tip.distanceTo(nock)
      cord.quaternion.setFromUnitVectors(axis, tip.sub(nock).normalize())
    })
    arrow.visible = loaded
    if (loaded) {
      arrow.position.copy(nock)
      arrow.lookAt(left.localToWorld(tip.set(-0.032, 0.063, 0)))
    }
  }
}
