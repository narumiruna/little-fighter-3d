import * as T from "three"
import { Reflector } from "three/addons/objects/Reflector.js"
import { addCourtProps } from "./court-props"
import { addDistrict } from "./district"
import type { Game } from "./game"

export async function buildCourt(scene: T.Scene) {
  const loader = new T.TextureLoader()
  const [village, street, skyline, noise] = await Promise.all(
    ["village", "street", "skyline", "noise"].map((name) =>
      loader.loadAsync(`${import.meta.env.BASE_URL}art/${name}.webp`),
    ),
  )
  noise.wrapS = noise.wrapT = T.RepeatWrapping
  noise.anisotropy = 4
  const uniforms = {
    noise: { value: noise },
    time: { value: 0 },
    feet: { value: new T.Vector3() },
    other: { value: new T.Vector3() },
    light: { value: new T.Vector3() },
    glow: { value: new T.Vector3() },
    wave: { value: 0 },
  }
  addDistrict(scene, village, street, skyline)
  addCourtProps(scene)
  const key = new T.DirectionalLight(0xffeee0, 2.25)
  const offset = new T.Vector3(-3, 7, 4)
  const rim = new T.DirectionalLight(0x73cdff, 4.4)
  const red = new T.DirectionalLight(0xff532e, 2.6)
  rim.position.set(5, 4, -4)
  red.position.set(-6, 2, -5)
  key.castShadow = true
  Object.assign(key.shadow.camera, {
    left: -5,
    right: 5,
    top: 5,
    bottom: -5,
    near: 0.1,
    far: 22,
  })
  key.shadow.mapSize.set(512, 512)
  key.shadow.normalBias = 0.015
  key.shadow.bias = -0.001
  key.shadow.radius = 3
  scene.add(new T.HemisphereLight(0xdae8ff, 0x665060, 1.55), key, key.target, rim, red)
  const shadows = new T.Mesh(
    new T.PlaneGeometry(45, 15),
    new T.ShadowMaterial({ opacity: 0.48, color: 0x050912, depthWrite: false }),
  )
  shadows.position.y = 0.002
  shadows.rotation.x = -Math.PI / 2
  shadows.receiveShadow = true
  scene.add(shadows)

  // Render a second, mirrored view so the moving body and the scenery both
  // appear in puddles. Roughness varies across the painted court.
  const floor = new Reflector(new T.PlaneGeometry(64, 23), {
    textureWidth: 768,
    textureHeight: 440,
    multisample: 0,
    clipBias: 0.001,
  })
  floor.rotation.x = -Math.PI / 2
  const surface = floor.material as T.ShaderMaterial
  Object.assign(surface.uniforms, uniforms)
  surface.vertexShader = `
   uniform mat4 textureMatrix;
   varying vec4 mirror;
   varying vec2 ground;
   void main(){
     mirror=textureMatrix*vec4(position,1.);
     vec4 world=modelMatrix*vec4(position,1.);
     ground=world.xz;
     gl_Position=projectionMatrix*viewMatrix*world;
   }`
  surface.fragmentShader = `
  varying vec2 ground;
  varying vec4 mirror;
  uniform sampler2D tDiffuse,noise;
  uniform float time,wave;
  uniform vec3 feet,other,light,glow;
  vec3 reflection(vec2 uv){
   return pow(max(texture2D(tDiffuse,uv).rgb,vec3(0.)),vec3(.48));
  }
  void main(){
   vec2 p=ground;
   vec3 fine=texture2D(noise,p*.396).rgb;
   vec3 n=texture2D(noise,p*.115).rgb;
   float wet=smoothstep(.31,.82,n.r*.78+fine.g*.46);
   vec2 lane=vec2(mod(p.x-4.15+8.075,16.15)-8.075,p.y+4.53);
   float paintBox=max(abs(lane.x)-1.99,lane.y-3.44);
   float line=min(abs(paintBox),abs(length(lane-vec2(0.,3.44))-1.45));
   line=min(line,abs(length(lane)-6.12));
   float halfway=8.075-abs(lane.x);
   line=min(line,halfway);
   line=min(line,abs(length(vec2(halfway,lane.y-4.28))-1.54));
   line=min(line,abs(abs(p.y)-3.77));
   float height=n.g*.36+fine.b*.46+n.b*.18;
   float paint=(1.-smoothstep(.022,.034+fwidth(line),line))*(.45+.39*height);
   vec3 tint=mix(vec3(.095,.292,.315),vec3(.465,.186,.157),1.-smoothstep(-.01,.01,paintBox));
   vec3 stone=mix(tint,vec3(.88,.9,.818),paint)*(.17+.83*height+.21*fine.b);
   vec2 ripple=(.26*(fine.gb-.5)+.18*(n.gb-.5)+.056*(texture2D(noise,p*.25+time*.088).gb-.5))*(1.-.52*wet);
   vec2 projected=mirror.xy/mirror.w+ripple*vec2(.066,.32);
   vec2 blur=vec2(.001,.004)*(1.54-wet);
   vec3 image=reflection(projected)*.52+.24*(reflection(projected+blur)+reflection(projected-blur));
   float gloss=.27+wet*.43;
   vec3 col=stone*(.8-.38*gloss)+image*gloss;
   float neon=exp(-abs(p.x+6.05+ripple.y*2.)*1.78);
   float cold=exp(-abs(p.x-5.63+ripple.x*2.)*1.1);
   col+=vec3(.92,.076,.035)*neon*(.18+.47*wet)*(.35+n.b);
   col+=vec3(.35,.68,.87)*cold*(.21+.55*wet)*(.38+n.b);
   col*=.62+.38*smoothstep(-5.16,-3.2,p.y);
   vec2 foot=(p-feet.xz)*vec2(1.42,2.74);
   col*=1.-.67*exp(-dot(foot,foot)-feet.y*1.9);
   vec2 foot2=(p-other.xz)*vec2(1.42,2.74);
   col*=1.-.67*exp(-dot(foot2,foot2)-other.y*1.9);
   float r=distance(p,light.xz);
   col+=glow*(.13/(.37+r*r+light.y)+wave*exp(-abs(r-(1.-wave)*1.6)*18.));
   col*=1.-.39*smoothstep(2.75,5.4,p.y);
   gl_FragColor=vec4(col,1.);
  }`
  scene.add(floor)
  rain(scene, uniforms.time)
  return {
    noise,
    uniforms,
    update(game: Game) {
      uniforms.time.value = game.time
      const { position } = game.player
      uniforms.feet.value.copy(position)
      if (game.opponent) uniforms.other.value.copy(game.opponent.position)
      else uniforms.other.value.set(0, 100, 0)
      key.target.position.set(position.x, 1, position.z)
      if (game.opponent)
        key.target.position.x += T.MathUtils.clamp(
          (game.opponent.position.x - position.x) * 0.5,
          -2,
          2,
        )
      key.position.copy(key.target.position).add(offset)
    },
  }
}

function rain(scene: T.Scene, time: { value: number }) {
  const seeds = []
  for (let i = 0; i < 4300; i++)
    seeds.push(Math.random(), Math.random(), Math.random(), Math.random())
  const plane = new T.PlaneGeometry()
  const geo = new T.InstancedBufferGeometry()
  geo.setIndex(plane.index)
  geo.setAttribute("position", plane.attributes.position)
  geo.setAttribute("seed", new T.InstancedBufferAttribute(new Float32Array(seeds), 4))
  geo.instanceCount = seeds.length / 4
  const drops = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms: { time },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `attribute vec4 seed;
   uniform float time;
   varying vec2 st;
   varying float alpha, splash;
   void main(){
    float t=fract(seed.z+time*(1.26+seed.w*.72));
    vec3 p=vec3((seed.x-.5)*41.-t*.85,7.*(1.-t),(seed.y-.5)*13.8);
    st=position.xy*2.;
    splash=step(.84,t);
    alpha=(.1+.22*seed.z)*smoothstep(.5,2.5,length(cameraPosition-p));
    if(splash>.5){
      p.y=.013;
      p.xz+=position.xy*(t-.83)*1.32;
      alpha*=(1.-t)*4.;
    }else{
      p.y-=1.12;
      p.xz+=vec2(viewMatrix[0][0],viewMatrix[2][0])*.006*position.x;
      p.xy+=vec2(.034,.205)*position.y;
    }
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
      fragmentShader: `varying vec2 st;varying float alpha,splash;
   void main(){float f=splash>.5?1.-smoothstep(.02,.22,abs(length(st)-.74)):(1.-abs(st.x))*(1.-st.y*st.y);
    gl_FragColor=vec4(.73,.88,.99,alpha*f);}`,
    }),
  )
  drops.renderOrder = 3
  drops.frustumCulled = false
  scene.add(drops)
}
