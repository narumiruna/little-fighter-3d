import * as T from "three"
import type { BattleEvent } from "./combat"
import { moves, skills } from "./config"
import type { buildCourt } from "./court"
import type { Game } from "./game"

type Court = Awaited<ReturnType<typeof buildCourt>>
const pink = new T.Vector3(1, 0.1, 0.67)
const blue = new T.Vector3(0.19, 0.58, 1)
const amber = new T.Vector3(1, 0.55, 0.14)
const plane = new T.PlaneGeometry()
const source = `
 uniform float time,phase;
 uniform vec3 hue;
 uniform sampler2D noise;
 varying vec2 p;
 mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
 float line(float d,float falloff){return exp(-abs(d)*falloff);}
 void main(){
  float r=length(p),a=atan(p.y,p.x),t=time*1.81;
  vec3 c=vec3(0.);
`
const orb = `
  float x=r/(.152+.012*sin(t*2.2));
  vec3 f=texture2D(noise,rot(t-x*.8)*p*.79+vec2(.09*t,.24)).rgb;
  float clouds=texture2D(noise,rot(-t*.68)*p*.22-vec2(.1,.12*t)).r;
  float corona=x+.45*(clouds-.5)+.24*(f.g-.5);
  float flame=1.-smoothstep(.85,2.34,corona);
  float thread=line(corona-.98,14.);
  float ray=line(p.y+.004*f.b,100.)*line(p.x,4.);
  float field=0.;
  for(int i=0;i<3;i++){
   float k=float(i);
   float curve=corona+cos(2.*a+t*(1.+.64*k)+k*.98+x*3.1)*(.20+.08*k)+.114*sin(7.*a+t);
   field+=.055/max(.024,abs(curve-1.05-.22*k)*2.2);
  }
  float core=1.-smoothstep(.26,.99,corona);
  float flare=core*.65+exp(-x*1.99)*1.35+thread*.59+field*flame*.74;
  c=hue*(flare+.65*exp(-r*4.8)+ray*.44+flame*max(0.,f.g-.51));
  c+=vec3(.89,.98,1.)*(core*.68+field*flame*.165+ray*.13);
  c+=hue*line(r-.81*phase+.055*(clouds-.5),74.)*step(.001,phase);
`
const shield = `
  vec2 q=rot(t*.14)*p;
  float fog=texture2D(noise,q*.68+time*.08).r;
  float ring=line(r-.804,150.)+.31*line(r-.76,230.)+.7*line(r-.64,160.);
  float edge=line(r-.79+.052*(fog-.5),23.);
  float angle=abs(fract((a+.14*t)*7.64+.5)-.5);
  float marks=line(angle,19.)*line(r-.70,34.);
  float crossStar=abs(q.x*q.y)+.032*r-.024;
  float star=line(crossStar,460.)*(1.-smoothstep(.48,.66,r));
  float veil=(.08+fog*.19)*(1.-smoothstep(.71,.81,r));
  c=hue*(ring+edge*.78+marks+veil+star*.52)+vec3(.68,.87,1.)*(ring*.65+marks*.46+star*.46);
`
const slash = `
  vec2 q=rot(-.4+.65*phase)*p;
  float stroke=q.y-.54*q.x*q.x+.28;
  float mask=1.-smoothstep(.3,.91,abs(q.x));
  c=(hue*(line(stroke,12.)+.56*line(stroke-.12,54.))+vec3(1.,.92,.65)*line(stroke,71.))*mask;
`

export function createMagic(scene: T.Scene, camera: T.PerspectiveCamera, court: Court) {
  const { light, glow, wave, time } = court.uniforms
  function effect(shader: string, hue: T.Vector3) {
    const mesh = new T.Mesh(
      plane,
      new T.ShaderMaterial({
        uniforms: {
          time,
          noise: { value: court.noise },
          phase: { value: 0 },
          strength: { value: 1 },
          hue: { value: hue },
        },
        vertexShader: `varying vec2 p;void main(){p=position.xy*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `uniform float strength;${source}${shader}
    gl_FragColor=vec4(c*(1.-smoothstep(.84,1.,r))*strength,1.);}`,
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        forceSinglePass: true,
        depthWrite: false,
        transparent: true,
      }),
    )
    mesh.visible = false
    mesh.renderOrder = 5
    scene.add(mesh)
    return mesh
  }
  const wand = effect(orb, pink)
  const wall = effect(shield, blue)
  const blade = new T.Vector3(0.97, 0.36, 0.09)
  const silver = new T.Vector3(0.7, 0.94, 1)
  const trails: ReturnType<typeof effect>[][] = []
  const flashes: { mesh: ReturnType<typeof effect>; event: BattleEvent | null }[] = []
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
  function flash(event: BattleEvent) {
    const { kind, point } = event
    if (kind === "bolt" || kind === "wall" || kind === "jump" || kind === "parry") return
    let slot = flashes.find((item) => !item.event)
    if (!slot) {
      slot = { mesh: effect(orb, amber), event: null }
      flashes.push(slot)
    }
    slot.event = event
    slot.mesh.position.copy(point)
    slot.mesh.visible = true
    slot.mesh.material.uniforms.hue.value =
      kind === "block"
        ? silver
        : kind === "break"
          ? blue
          : kind === "burst"
            ? pink
            : kind === "fall" || kind === "slash" || kind === "rush"
              ? blade
              : amber
  }
  const slashes = [effect(slash, amber), effect(slash, blade)]
  function update(game: Game, tip: T.Vector3, events: BattleEvent[]) {
    const { time: now, combat } = game
    const { action } = game.player
    const charging =
      action && action.skill !== "strike"
        ? Math.max(0, 1 - Math.abs(action.elapsed - moves[action.skill].release) * 7)
        : 0
    const hue = action?.skill === "wall" ? blue : pink
    wand.visible = game.player.hp > 0
    wand.material.uniforms.hue.value = hue
    wand.position.copy(tip)
    wand.quaternion.copy(camera.quaternion)
    wand.scale.setScalar(1.17 + charging * 1.06)
    light.value.copy(tip)
    glow.value.copy(hue).multiplyScalar(0.84 + charging)
    wave.value = 0
    wall.visible = !!combat.wall
    if (combat.wall) {
      const age = now - combat.wall.born
      wall.rotation.y = -combat.wall.facing * 0.85
      wall.position.copy(combat.wall.position)
      wall.scale.setScalar(2.9 * Math.min(1, 0.15 + age * 7.6))
      wall.material.uniforms.strength.value = Math.min(1, (skills.wall.duration - age) * 3.8)
      light.value.copy(wall.position)
      glow.value.copy(blue).multiplyScalar(2 * wall.material.uniforms.strength.value)
    }
    for (const event of events) flash(event)
    for (const mesh of slashes) mesh.visible = false
    for (const slot of flashes) {
      const { event, mesh } = slot
      if (!event) continue
      const { kind, facing, point } = event
      const swing = kind === "strike" || kind === "slash" || kind === "rush"
      const phase = (now - event.time) / (swing ? 0.19 : 0.26)
      mesh.visible = phase < 1 && !swing
      if (phase >= 1) {
        slot.event = null
        continue
      }
      const sprite = swing ? slashes[kind === "strike" ? 0 : 1] : mesh
      sprite.visible = true
      sprite.position.copy(point)
      sprite.quaternion.copy(camera.quaternion)
      const size = swing ? 1.5 + phase * 0.6 : kind === "break" || kind === "fall" ? 2.45 : 1.45
      const span = reduced.matches ? size * 0.72 : size
      sprite.scale.set(facing * span, span, 1)
      sprite.material.uniforms.phase.value = phase
      sprite.material.uniforms.strength.value = 1 - phase * phase
      if (!swing) {
        light.value.copy(point)
        glow.value.copy(sprite.material.uniforms.hue.value).multiplyScalar(2 * (1 - phase))
        wave.value = 1 - phase
      }
    }
    while (trails.length < combat.bolts.length)
      trails.push(Array.from({ length: 7 }, () => effect(orb, pink)))
    trails.forEach((trail, i) => {
      const bolt = combat.bolts[i]
      if (bolt) {
        light.value.copy(bolt.position)
        glow.value.copy(pink).multiplyScalar(2.8)
      }
      trail.forEach((mesh, j) => {
        mesh.visible = !!bolt && (j === 0 || (!reduced.matches && now - bolt.born >= j * 0.012))
        if (!mesh.visible) return
        mesh.position.copy(bolt.position)
        if (j) mesh.position.lerp(bolt.start, (j * 0.012) / (now - bolt.born))
        mesh.quaternion.copy(camera.quaternion)
        mesh.scale.setScalar(2.24 - j * 0.23)
        mesh.material.uniforms.strength.value = 1 - j * 0.14
      })
    })
  }
  return {
    update,
    reset() {
      for (const slot of flashes) {
        slot.mesh.visible = false
        slot.event = null
      }
    },
  }
}
