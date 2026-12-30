import * as T from "three"
import { court as bounds, skills } from "./config"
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
  const hit = effect(slash, amber)
  let wallStart = -Infinity
  let hitStart = -Infinity
  function bolt() {
    return {
      start: new T.Vector3(),
      target: new T.Vector3(),
      born: 0,
      flight: 0,
      head: effect(orb, pink),
      trail: Array.from({ length: 6 }, () => effect(orb, pink)),
    }
  }
  const bolts: ReturnType<typeof bolt>[] = []
  function update(game: Game, tip: T.Vector3, release: Game["action"] | undefined) {
    const { time: now, action } = game
    const charging =
      action && action.skill !== "strike"
        ? Math.max(0, 1 - Math.abs(action.elapsed - skills[action.skill].release) * 7)
        : 0
    const hue = action?.skill === "wall" ? blue : pink
    wand.visible = true
    wand.material.uniforms.hue.value = hue
    wand.position.copy(tip)
    wand.quaternion.copy(camera.quaternion)
    wand.scale.setScalar(1.17 + charging * 1.06)
    light.value.copy(tip)
    glow.value.copy(hue).multiplyScalar(0.84 + charging)
    wave.value = 0
    if (release?.skill === "wall") {
      wallStart = now
      wall.rotation.y = -release.facing * 0.85
      wall.position.copy(game.position)
      wall.position.x += release.facing * skills.wall.distance
      wall.position.y = 1.19
    } else if (release?.skill === "strike") {
      hitStart = now
      hit.quaternion.copy(camera.quaternion)
      hit.scale.x = release.facing
      hit.position.copy(game.position)
      hit.position.x += release.facing * skills.strike.reach * 0.56
      hit.position.y += 1.18
    } else if (release) {
      let b = bolts.find((b) => !b.head.visible)
      if (!b) {
        b = bolt()
        bolts.push(b)
      }
      b.start.copy(tip)
      if (release.target) b.target.copy(release.target)
      else b.target.set(release.facing * (bounds.halfWidth + 2), tip.y, game.position.z)
      b.born = now
      b.flight = Math.max(0.01, b.start.distanceTo(b.target) / skills.bolt.speed)
    }
    const age = now - wallStart
    wall.visible = age < skills.wall.duration
    if (wall.visible) {
      const strength = Math.min(1, (skills.wall.duration - age) * 3.8)
      wall.scale.setScalar(2.9 * Math.min(1, 0.15 + age * 7.6))
      wall.material.uniforms.strength.value = strength
      light.value.copy(wall.position)
      glow.value.copy(blue).multiplyScalar(2 * strength)
    }
    const progress = (now - hitStart) / skills.strike.recovery
    hit.visible = progress < 1
    if (hit.visible) {
      const span = 1.53 + progress * 0.55
      hit.scale.set(Math.sign(hit.scale.x) * span, span, 1)
      hit.material.uniforms.phase.value = progress
      hit.material.uniforms.strength.value = 1 - progress * progress
    }
    for (const b of bolts) {
      const elapsed = now - b.born
      const burst = Math.max(0, (elapsed - b.flight) / 0.32)
      const { head } = b
      head.visible = burst < 1
      if (!head.visible) {
        for (const t of b.trail) t.visible = false
        continue
      }
      head.position.lerpVectors(b.start, b.target, Math.min(elapsed / b.flight, 1))
      head.quaternion.copy(camera.quaternion)
      head.scale.setScalar(2.24 + burst * 2.7)
      head.material.uniforms.phase.value = burst
      head.material.uniforms.strength.value = 1 - burst
      b.trail.forEach((t, i) => {
        const s = elapsed - (i + 1) * 0.012
        t.visible = s > 0 && s < b.flight
        if (!t.visible) return
        t.position.lerpVectors(b.start, b.target, s / b.flight)
        t.quaternion.copy(camera.quaternion)
        t.scale.setScalar(1.74 - i * 0.206)
        t.material.uniforms.strength.value = 0.57 - i * 0.073
      })
      light.value.copy(head.position)
      glow.value.copy(pink).multiplyScalar((1 - burst) * 2.8)
      wave.value = burst > 0 ? 1 - burst : 0
    }
  }
  return {
    update,
    reset() {
      wallStart = hitStart = -Infinity
      for (const b of bolts) b.born = -Infinity
    },
  }
}
