import * as T from "three"
import type { BattleEvent } from "./combat"
import { type Hero, type Move, type MoveOf, moves, roster, skills } from "./config"
import type { buildCourt } from "./court"
import type { Fighter } from "./fighter"
import type { Game } from "./game"
import * as fx from "./skill-effects"

type Court = Awaited<ReturnType<typeof buildCourt>>
const pink = new T.Vector3(1, 0.1, 0.67)
const blue = new T.Vector3(0.19, 0.58, 1)
const amber = new T.Vector3(1, 0.55, 0.14)
const plane = new T.PlaneGeometry()
const source = `
 uniform float time,phase,detail;
 uniform vec3 hue;
 uniform sampler2D noise;
 varying vec2 p;
 mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
 float line(float d,float falloff){return exp(-abs(d)*falloff);}
 void main(){
  float r=length(p),a=atan(p.y,p.x),t=time*1.81*detail;
  float opacity=0.,fade=1.-smoothstep(.84,1.,r);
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

const blade = new T.Vector3(0.97, 0.36, 0.09)
const silver = new T.Vector3(0.7, 0.94, 1)
function tint(hero: Hero) {
  const { r, g, b } = new T.Color(roster[hero].color)
  return new T.Vector3(r, g, b)
}
const gold = tint("deep")
const steel = tint("louis")
const violet = tint("rudolf")
const fire = tint("firen")
const ice = tint("freeze")
const honey = tint("henry")
const lime = tint("woody")
const jade = tint("dennis")

type Sprite = { shader: string; hue: T.Vector3; width: number; height: number }
const arrow = { shader: fx.arrow, hue: honey, width: 2.22, height: 0.44 }
const shots: Record<Exclude<MoveOf<"shot">, "bolt">, Sprite> = {
  wave: { shader: fx.wave, hue: gold, width: 3.54, height: 1.77 },
  star: { shader: fx.star, hue: violet, width: 1.22, height: 0.61 },
  fireball: { shader: fx.fireball, hue: fire, width: 2.55, height: 1.275 },
  frost: { shader: fx.frost, hue: ice, width: 2, height: 1 },
  volley: arrow,
  arrow,
  chase: { shader: fx.chase, hue: jade, width: 2.14, height: 1.07 },
}

type Pulse = Sprite & { duration: number }
const pulses: Partial<Record<BattleEvent["kind"], Pulse>> = {
  strike: { shader: slash, hue: amber, width: 1.5, height: 1.5, duration: 0.19 },
  slash: { shader: slash, hue: blade, width: 1.5, height: 1.5, duration: 0.19 },
  cleave: { shader: fx.cleave, hue: gold, width: 2.15, height: 2.9, duration: 0.32 },
  smash: { shader: fx.smash, hue: steel, width: 1.7, height: 1.4, duration: 0.24 },
  cut: { shader: fx.cut, hue: violet, width: 1.88, height: 1.74, duration: 0.18 },
  veil: { shader: fx.veil, hue: violet, width: 2.25, height: 2.76, duration: 0.65 },
  punch: { shader: fx.thrust, hue: amber, width: 1.32, height: 0.84, duration: 0.15 },
  blast: {
    shader: fx.blast,
    hue: fire,
    width: moves.blast.reach * 2.55,
    height: 4.2,
    duration: 0.53,
  },
  iceBlade: { shader: fx.iceBlade, hue: ice, width: 2.32, height: 1.88, duration: 0.24 },
  spikes: { shader: fx.spikes, hue: ice, width: moves.spikes.reach, height: 2.08, duration: 0.57 },
  jab: { shader: fx.jab, hue: honey, width: 1.64, height: 0.75, duration: 0.16 },
  shift: { shader: fx.shift, hue: lime, width: 1.74, height: 3.05, duration: 0.28 },
  kick: { shader: fx.kick, hue: jade, width: 1.8, height: 1.32, duration: 0.19 },
  spin: {
    shader: fx.spin,
    hue: jade,
    width: moves.spin.reach * 2.5,
    height: moves.spin.reach * 2.5,
    duration: 0.36,
  },
}
const fields = {
  guard: { shader: fx.guard, hue: steel, width: 1.82, height: 2.88, offset: 0 },
  tackle: { shader: fx.tackle, hue: steel, width: 3, height: 1.63, offset: -0.4 },
  tiger: { shader: fx.tiger, hue: lime, width: 3, height: 1.63, offset: -0.12 },
}
const attacks: Partial<Record<Move, Sprite>> = { ...shots, ...pulses, ...fields }

export function createMagic(scene: T.Scene, camera: T.PerspectiveCamera, court: Court) {
  const { light, glow, wave, time } = court.uniforms
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
  const direction = new T.Vector3()
  const inverse = new T.Quaternion()
  const flashes: { event: BattleEvent; style: Pulse }[] = []
  function effect(shader: string) {
    const mesh = new T.Mesh(
      plane,
      new T.ShaderMaterial({
        uniforms: {
          time,
          noise: { value: court.noise },
          phase: { value: 0 },
          strength: { value: 1 },
          detail: { value: 1 },
          hue: { value: pink },
        },
        vertexShader: `varying vec2 p;void main(){p=position.xy*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `uniform float strength;${source}${shader}
    gl_FragColor=vec4(c,opacity)*fade*strength;}`,
        // Premultiplied blending adds light where opacity is zero and lets
        // solid projectile silhouettes cover the scene in the same pass.
        premultipliedAlpha: true,
        side: T.DoubleSide,
        forceSinglePass: true,
        depthWrite: false,
        transparent: true,
      }),
    )
    mesh.renderOrder = 5
    scene.add(mesh)
    return mesh
  }

  // One reusable quad per simultaneous instance, not per fighter or volley.
  const pools = new Map<string, { meshes: ReturnType<typeof effect>[]; used: number }>()
  function clear() {
    for (const pool of pools.values()) {
      while (pool.used) pool.meshes[--pool.used].visible = false
    }
    light.value.setScalar(0)
    glow.value.setScalar(0)
    wave.value = 0
  }
  function draw(
    shader: string,
    hue: T.Vector3,
    point: T.Vector3,
    width: number,
    height = width,
    facing = 1,
    phase = 0,
    strength = 1,
  ) {
    let pool = pools.get(shader)
    if (!pool) {
      pool = { meshes: [], used: 0 }
      pools.set(shader, pool)
    }
    if (pool.used === pool.meshes.length) pool.meshes.push(effect(shader))
    const mesh = pool.meshes[pool.used++]
    mesh.visible = true
    mesh.position.copy(point)
    mesh.quaternion.copy(camera.quaternion)
    mesh.scale.set(width * facing, height, 1)
    const uniforms = mesh.material.uniforms
    uniforms.hue.value = hue
    uniforms.phase.value = phase
    uniforms.strength.value = strength
    uniforms.detail.value = reduced.matches ? 0 : 1
    return mesh
  }

  function illuminate(point: T.Vector3, hue: T.Vector3, power: number) {
    light.value.copy(point)
    glow.value.copy(hue).multiplyScalar(power)
  }

  function flash(event: BattleEvent) {
    const { kind, skill } = event
    const style = pulses[kind]
    if (style) {
      flashes.push({ event, style })
      return
    }
    if (
      kind !== "block" &&
      kind !== "break" &&
      kind !== "impact" &&
      kind !== "fall" &&
      kind !== "burst"
    )
      return
    let hue = kind === "burst" ? pink : kind === "fall" ? blade : amber
    if (skill && attacks[skill]?.shader !== slash) hue = attacks[skill]?.hue ?? hue
    if (kind === "block") hue = silver
    if (kind === "break") hue = blue
    const size = kind === "break" || kind === "fall" ? 2.45 : 1.45
    flashes.push({ event, style: { shader: orb, hue, width: size, height: size, duration: 0.26 } })
  }

  // Defensive fields and charge trails must stop with their owner on contact.
  function follow({ action, position }: Fighter) {
    if (!action) return
    const { skill, elapsed, facing } = action
    if (skill !== "guard" && skill !== "tackle" && skill !== "tiger") return
    const move = moves[skill]
    const phase = (elapsed - move.release) / move.active
    if (phase < 0 || phase >= 1 || (skill !== "guard" && action.connected)) return
    const strength = Math.min(1, (1 - phase) * 5) * (reduced.matches ? 0.52 : 1)
    const { shader, hue, width, height, offset } = fields[skill]
    const mesh = draw(shader, hue, position, width, height, facing, phase, strength)
    mesh.position.y += 1.04
    mesh.position.x += facing * offset
    illuminate(mesh.position, hue, strength)
  }

  function update(game: Game, tip: T.Vector3 | null, events: BattleEvent[]) {
    clear()
    const { time: now, combat, player, opponent } = game
    const mage = player.hero === "john" ? player : opponent?.hero === "john" ? opponent : null
    if (tip && mage?.hp) {
      const { action } = mage
      const charging =
        action && action.skill !== "strike"
          ? Math.max(0, 1 - Math.abs(action.elapsed - moves[action.skill].release) * 7)
          : 0
      const hue = action?.skill === "wall" ? blue : pink
      draw(orb, hue, tip, 1.17 + charging * 1.06)
      illuminate(tip, hue, 0.84 + charging)
    }
    if (combat.wall) {
      const { born, facing, position } = combat.wall
      const age = now - born
      const size = 2.9 * Math.min(1, 0.15 + age * 7.6)
      const strength = Math.min(1, (skills.wall.duration - age) * 3.8)
      const wall = draw(shield, blue, position, size, size, 1, 0, strength)
      wall.rotation.set(0, -facing * 0.85, 0)
      illuminate(position, blue, 2 * strength)
    }
    follow(player)
    if (opponent) follow(opponent)
    for (const event of events) flash(event)
    let live = 0
    for (const slot of flashes) {
      const { event, style } = slot
      const { kind, facing, point, origin } = event
      const { shader, hue, width, height, duration } = style
      const phase = (now - event.time) / duration
      if (phase >= 1) continue
      flashes[live++] = slot
      const scale = shader === slash ? 1 + 0.4 * phase : 1
      const span = scale * (reduced.matches && (shader === slash || shader === orb) ? 0.72 : 1)
      const strength =
        (1 - phase * phase) * (reduced.matches && shader !== slash && shader !== orb ? 0.6 : 1)
      const progress = reduced.matches && shader !== orb ? (kind === "blast" ? 0.82 : 0.4) : phase
      const mesh = draw(shader, hue, point, width * span, height * span, facing, progress, strength)
      if (kind === "spikes") {
        mesh.rotation.set(0, 0, 0)
        mesh.position.y += height / 2
      }
      if (kind === "spin") mesh.rotation.set(-1.5, 0, 0)
      if (kind === "veil") mesh.position.x -= 0.52 * facing
      if (kind === "shift" && origin)
        draw(shader, hue, origin, width, height, facing, 1 - progress, strength)
      if (shader !== slash) {
        illuminate(point, hue, 2 * (1 - phase))
        if (shader === orb || kind === "blast") wave.value = 1 - phase
      }
    }
    flashes.length = live
    inverse.copy(camera.quaternion).invert()
    for (const bolt of combat.bolts) {
      const { skill, position, end, start, born, facing } = bolt
      const age = now - born
      if (skill === "bolt") {
        illuminate(position, pink, 2.8)
        for (let j = 0; j < 7; j++) {
          if (j && (reduced.matches || age < j * 0.012)) break
          const size = 2.24 - j * 0.23
          const mesh = draw(orb, pink, position, size, size, 1, 0, 1 - j * 0.14)
          if (j) mesh.position.lerp(start, (j * 0.012) / age)
        }
        continue
      }
      const { shader, hue, width, height } = shots[skill]
      const mesh = draw(shader, hue, position, width, height, facing, reduced.matches ? 0 : age)
      direction.subVectors(end, position).applyQuaternion(inverse)
      mesh.rotateZ(Math.atan2(direction.y * facing, direction.x * facing))
      mesh.translateX(-0.25 * width * facing)
      if (shader !== fx.arrow && skill !== "star") illuminate(position, hue, 2.5)
    }
  }
  return {
    update,
    reset() {
      clear()
      flashes.length = 0
    },
  }
}
