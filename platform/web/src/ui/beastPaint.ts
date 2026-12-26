// Jonli shisha shakllarni (buqa, ayiq, raketa, tanga, qalqon, shamlar…) chizadi: kutubxonasiz WebGL, bitta shader, uch qatlam.
// 1) eng orqadagi ichki devor, 2) eng uzoqdagi old yuza (uzoq oyoqlar tana orqali ko'rinadi), 3) yaqin yuza: oldingi ikki qatlamni
// sindirib ko'rsatadi, qalin joyi aurora rangiga kiradi, ustidan yorug'lik qaytaradi. Muhit rasmi — public/ui/3d/osmon-*.webp.
// Modellar — public/ui/3d/*.bin (tools/shisha/jon yasaydi), suyaklar holati — engine/beastLife.ts, rocketLife.ts, thingLife.ts.
import type { Skin } from '../engine/theme';
import { point } from '../engine/beastPose';
import { MIDDLE, SPAN } from '../engine/rocketLife';
import { RIGS, SEATS, type BeastKind, type ThingKind, type Vec, MODEL_V } from './beastRig';
import { drawStamp } from './stamp';

export type LiveKind = BeastKind | 'rocket' | ThingKind;
export const isThing = (k: LiveKind): k is ThingKind => k in SEATS;

const DIR = './ui/3d/';
/** Tuval rasm qutisidan necha marta keng: shox, dum va sakrash chetga tegmasin. */
export const OVER = 1.56;
/** Kamera: `yaw` — jonivor qancha burilgan, `span` — qutiga necha birlik sig'adi, `x`, `y` — qutining markazi (birlik). */
export const VIEW: Record<LiveKind, { yaw: number; span: number; x: number; y: number }> = {
  bull: { yaw: -48, span: 1.42, x: -0.165, y: 0.163 },
  bear: { yaw: -58, span: 1.8, x: -0.075, y: -0.079 },
  rocket: { yaw: 0, span: SPAN, x: MIDDLE.x, y: MIDDLE.z },
  coin: { yaw: 0, span: 2.5, x: 0, y: 0 },
  shield: { yaw: 0, span: 2.5, x: 0, y: 0 },
  candles: { yaw: 0, span: 2.55, x: 0, y: 0.03 },
  arrow: { yaw: 0, span: 2.4, x: 0, y: 0 },
  gem: { yaw: 0, span: 2.35, x: 0, y: -0.08 },
  stack: { yaw: 0, span: 2.5, x: 0.1, y: -0.1 },
  plug: { yaw: 0, span: 2.4, x: 0, y: 0 },
  token: { yaw: 0, span: 2.35, x: 0, y: 0 },
  signal: { yaw: 0, span: 2.5, x: 0, y: 0 },
  talk: { yaw: 0, span: 2.15, x: 0.1, y: 0.02 },
  halo: { yaw: 0, span: 2.2, x: 0, y: 0 },
  key: { yaw: 0, span: 2.3, x: 0, y: 0 },
  lock: { yaw: 0, span: 2.35, x: 0, y: 0.04 },
  gears: { yaw: 0, span: 2.45, x: -0.05, y: 0 },
  star: { yaw: 0, span: 2.4, x: 0, y: 0 },
  bolt: { yaw: 0, span: 2.45, x: 0, y: 0 },
};
/** Shisha: quyuqligi (qalin joyi qanchalik bo'yaladi), qoraygan joyiga qo'shiladigan aurora rangi, ortidagi parda va yupqa joyining rangi. */
const GLASS: Partial<Record<LiveKind, readonly [number, number, number, number]>> = { rocket: [0.62, 0.57, 0, 0] };
const THING = [1.1, 0.5, 0.42, 0.62] as const;
/** Logotip radiusi (`token` modelida, birlik) va xotirada turadigan logotiplar soni. */
const STAMP_R = 0.72;
const STAMPS = 6;
const PITCH = (9 * Math.PI) / 180;
const DIST = 6.6;
const MAX_BONES = 21;

const VERT = `attribute vec3 aP;attribute vec2 aN;attribute vec3 aB;attribute vec2 aW;
uniform vec4 uM[${MAX_BONES * 3}];uniform vec4 uC;uniform vec4 uF;
varying vec3 vN,vV,vO;
vec3 cam(vec3 q){q=vec3(uC.x*q.x-uC.y*q.y,uC.y*q.x+uC.x*q.y,q.z);return vec3(q.x,uC.w*q.y+uC.z*q.z,uC.w*q.z-uC.z*q.y);}
void main(){
 vec2 e=aN/127.;vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));
 if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x<0.?-1.:1.,n.y<0.?-1.:1.);
 ivec3 i=ivec3(aB+.5)*3;vec2 k=aW/64.;vec3 w=vec3(1.-k.x-k.y,k);
 vec4 a=uM[i.x]*w.x+uM[i.y]*w.y+uM[i.z]*w.z;
 vec4 b=uM[i.x+1]*w.x+uM[i.y+1]*w.y+uM[i.z+1]*w.z;
 vec4 c=uM[i.x+2]*w.x+uM[i.y+2]*w.y+uM[i.z+2]*w.z;
 vec4 p=vec4(aP,1.);
 vO=aP;vV=cam(vec3(dot(a,p),dot(b,p),dot(c,p)));vN=cam(vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n)));
 float h=1.-vV.z/${DIST.toFixed(1)};
 gl_Position=vec4((vV.xy-uF.xy)*uF.z-uF.w*h*vec2(0.,1.),-vV.z*.45*h,h);
}`;

const FRAG = `precision highp float;
uniform sampler2D uE,uA,uB,uP;uniform vec2 uR;uniform float uK,uU,uTun,uD,uL,uV,uT,uS;
varying vec3 vN,vV,vO;
const float I=1.37;
vec3 sky(vec3 d){vec3 c=texture2D(uE,vec2(atan(d.x,-d.z)*.1591549+.5,.5-asin(clamp(d.y,-1.,1.))*.3183099)).rgb;return c*c*8.;}
vec3 veil(vec3 d){if(uV<=0.)return sky(d);d=normalize(d+vec3(vV.xy*uV,0.));float v=fract((d.y*2.3+d.x*.55+sin(d.x*3.1+.6)*.32)*1.6+.2);return sky(d)*(.78+.62*v*v*smoothstep(1.,.95,v));}
vec4 pack(vec3 c){return vec4(sqrt(clamp(c/8.,0.,1.)),vV.z*.28+.5);}
float dep(float a){return (a-.5)/.28;}
vec3 far(vec2 u,vec3 d){
 vec4 b=texture2D(uB,u);if(uK>1.5&&b.a>.02&&dep(b.a)<vV.z-.09)return b.rgb*b.rgb*8.;
 vec4 a=texture2D(uA,u);return a.a>.02?a.rgb*a.rgb*8.:veil(d);}
void main(){
 vec3 d=normalize(vec3(vV.xy,vV.z-${DIST.toFixed(1)})),N=normalize(vN);
 if(uK<.5){
  vec3 n=-N;n=normalize(vec3(n.xy,max(n.z,.03)));
  vec3 o=refract(d,n,I),r=sky(reflect(d,n));float f=.04+.96*pow(1.-max(dot(-d,n),0.),5.);
  gl_FragColor=pack(dot(o,o)<.01?r:mix(veil(o),r,f));return;}
 N=normalize(vec3(N.xy,max(N.z,.03)));
 float c=max(dot(-d,N),0.),F=.10+.90*pow(1.-c,5.);
 vec2 u=gl_FragCoord.xy/uR;vec3 t=refract(d,N,1./I);
 float za=texture2D(uA,u).a,th=za>.02?clamp(vV.z-dep(za),.02,.9):.05;
 vec2 o=t.xy/max(.35,-t.z)*th*uU;
 vec3 q=vec3(far(u+o*.86,t).r,far(u+o,t).g,far(u+o*1.16,t).b);
 float g=clamp(vO.y*.55+.5,0.,1.);
 vec3 tint=mix(mix(vec3(.06,.76,.66),vec3(.09,.40,1.),smoothstep(0.,.36,g)),mix(vec3(.17,.14,1.),vec3(.52,.18,1.),smoothstep(.62,1.,g)),smoothstep(.30,.68,g));
 q*=exp(-th*uD*mix(.95,.72,uTun)*(1.-tint));
 q*=mix(vec3(1.),mix(vec3(.16,.26,1.),vec3(.14,.30,1.),uTun),smoothstep(.34,.92,1.-c)*.80);
 q=mix(q,dot(q,vec3(.3,.5,.2))*tint*2.8+.02,uT);q+=uL*tint*exp(-4.*dot(q,vec3(1.)));
 if(uS>0.&&uK>1.5){vec2 w=vec2(vO.z<0.?vO.x:-vO.x,vO.y)/uS;vec4 l=texture2D(uP,w*.5+.5);float k=l.a*smoothstep(1.,.97,length(w));
  q=mix(q,pow(l.rgb,vec3(2.2))*(.94+.36*N.y+.10*N.x),k);F*=1.-.62*k;}
 q=mix(q,sky(reflect(d,N)),F);
 if(uK<1.5){gl_FragColor=pack(q);return;}
 q+=vec3(.20,.34,.62)*pow(1.-c,6.);
 q=mix(vec3(dot(q,vec3(.3,.5,.2))),q,1.16);
 q=pow(clamp(q,0.,1.),vec3(.4545));q=mix(q,q*q*(3.-2.*q),mix(.42,.34,uTun))+vec3(.02,.03,.11)*uTun*(1.-q);
 gl_FragColor=vec4(q,1.)*.97;
}`;

// Yumshoq dog'lar: tuyoqlar ostidagi soya (yerga yaqin tuyoqniki quyuqroq) yoki raketa dvigatelining cho'g'i
const SV = 'attribute vec2 aP;varying vec2 v;void main(){v=aP;gl_Position=vec4(aP,0.,1.);}';
const SF = `precision mediump float;varying vec2 v;uniform vec4 uQ[5];uniform vec4 uI;uniform float uY;
void main(){float s=0.;for(int i=0;i<5;i++){vec2 d=(v-uQ[i].xy)/vec2(uQ[i].z,uQ[i].z*uY);s+=uQ[i].w*exp(-dot(d,d));}
 s=min(s,1.)*uI.a;gl_FragColor=vec4(uI.rgb*s,s);}`;

interface Model { verts: WebGLBuffer; index: WebGLBuffer; count: number }

/** Fayl → 16 baytli uchlar va uchburchaklar (yozuvchisi: tools/shisha/jon/joyla.py). */
export function unpack(file: ArrayBuffer): { verts: ArrayBuffer; index: Uint16Array } {
  const u = new Uint8Array(file), n = u[0] | (u[1] << 8), ni = u[2] | (u[3] << 8);
  let at = 4;
  const bytes = (k: number) => u.subarray(at, (at += k));
  const words = (k: number) => { const lo = bytes(k), hi = bytes(k); return (i: number) => lo[i] | (hi[i] << 8); };
  const verts = new ArrayBuffer(n * 16), i16 = new Int16Array(verts), u8 = new Uint8Array(verts);
  for (let a = 0; a < 3; a++) {
    const w = words(n);
    for (let i = 0, p = 0; i < n; i++) { const z = w(i); p += z & 1 ? -(z + 1) / 2 : z / 2; i16[i * 8 + a] = p * 16; }
  }
  for (let a = 0; a < 7; a++) { const b = bytes(n); for (let i = 0; i < n; i++) u8[i * 16 + 6 + a] = a < 2 ? b[i] - 128 : b[i]; }
  const code = words(ni), index = new Uint16Array(ni);
  for (let i = 0, top = 0; i < ni; i++) { index[i] = top - code(i); if (index[i] === top) top++; }
  return { verts, index };
}

function program(gl: WebGLRenderingContext, vs: string, fs: string): WebGLProgram {
  const pr = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(pr, sh);
  }
  gl.linkProgram(pr);
  return pr;
}

/** Shader fonda yig'iladi: tayyorligini so'rab turamiz, shunda ekran bir lahza ham qotmaydi. */
async function linked(gl: WebGLRenderingContext, all: WebGLProgram[]): Promise<void> {
  const ext = gl.getExtension('KHR_parallel_shader_compile');
  for (let n = 0; n < 200; n++) {
    await new Promise((ok) => { setTimeout(ok, 24); });
    if (!ext || gl.isContextLost() || all.every((p) => gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR))) break;
  }
  for (const p of all) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader');
}

const picture = (src: string): Promise<HTMLImageElement> => { const i = new Image(); i.src = src; return i.decode().then(() => i); };

export class BeastPainter {
  readonly canvas = document.createElement('canvas');
  private gl: WebGLRenderingContext;
  private body: WebGLProgram;
  private shade: WebGLProgram;
  private quad: WebGLBuffer;
  private at = new Map<string, WebGLUniformLocation | null>();
  private models = new Map<LiveKind, Model>();
  private skies = new Map<Skin, WebGLTexture>();
  private layers: { fb: WebGLFramebuffer; tex: WebGLTexture; depth: WebGLRenderbuffer }[] = [];
  private jobs = new Map<string, Promise<void>>();
  private stamps = new Map<string, WebGLTexture>();

  constructor() {
    // Yangi tuval 300×150 bo'ladi: kerakli o'lcham 250–300 px bo'lib qolsa, «tayyor» deb o'lcham berilmay chizilar va shakl qora, kesilgan chiqar edi
    this.canvas.width = this.canvas.height = 1;
    const gl = this.canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, depth: true, powerPreference: 'low-power' });
    if (!gl || gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) < MAX_BONES * 3 + 4) throw new Error('webgl');
    this.gl = gl;
    this.body = program(gl, VERT, FRAG);
    this.shade = program(gl, SV, SF);
    this.quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.layers = [0, 1].map(() => ({ fb: gl.createFramebuffer()!, tex: gl.createTexture()!, depth: gl.createRenderbuffer()! }));
  }

  owns(kind: LiveKind): boolean { return this.models.has(kind); }
  has(kind: LiveKind, skin: Skin): boolean { return this.models.has(kind) && this.skies.has(skin); }

  /** Har fayl bir marta so'raladi; yiqilsa keyingi chaqiruvda qaytadan. */
  private once(key: string, make: () => Promise<void>): Promise<void> {
    let j = this.jobs.get(key);
    if (!j) this.jobs.set(key, (j = make().catch((e: unknown) => { this.jobs.delete(key); throw e; })));
    return j;
  }

  async light(skin: Skin): Promise<void> {
    await Promise.all([this.once('shader', () => linked(this.gl, [this.body, this.shade])), this.once(skin, () => this.sky(skin))]);
  }

  model(kind: LiveKind): Promise<void> { return this.once(kind, () => this.fetch(kind)); }

  private async fetch(kind: LiveKind): Promise<void> {
    const { gl } = this;
    const r = await fetch(`${DIR}${kind}.bin?v=${MODEL_V}`);
    if (!r.ok) throw new Error(String(r.status));
    const { verts, index } = unpack(await r.arrayBuffer());
    const m = { verts: gl.createBuffer()!, index: gl.createBuffer()!, count: index.length };
    gl.bindBuffer(gl.ARRAY_BUFFER, m.verts);
    gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    this.models.set(kind, m);
  }

  private async sky(skin: Skin): Promise<void> {
    const { gl } = this;
    const img = await picture(`${DIR}osmon-${skin === 'dark' ? 'tun' : 'kun'}.webp?v=${MODEL_V}`), tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    this.smooth(gl.REPEAT);
    this.skies.set(skin, tex);
  }

  /** Tanga yuzidagi logotip. Ko'pi bilan `STAMPS` tasi saqlanadi, eng eskisi bo'shatiladi. */
  async stamp(key: string): Promise<void> {
    if (this.stamps.has(key)) return;
    const art = await drawStamp(key), { gl } = this, tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art);
    this.smooth(gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.stamps.set(key, tex);
    const [old] = this.stamps.keys();
    if (this.stamps.size > STAMPS) { gl.deleteTexture(this.stamps.get(old)!); this.stamps.delete(old); }
  }

  private smooth(wrap: number): void {
    const { gl } = this;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private u(p: WebGLProgram, name: string): WebGLUniformLocation | null {
    const key = (p === this.body ? 'b' : 's') + name;
    if (!this.at.has(key)) this.at.set(key, this.gl.getUniformLocation(p, name));
    return this.at.get(key)!;
  }

  /** `px` — tuvalning tomoni (piksel). */
  resize(px: number): void {
    const { gl, canvas } = this;
    if (canvas.width === px && canvas.height === px) return;
    canvas.width = canvas.height = px;
    for (const { fb, tex, depth } of this.layers) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, px, px, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      this.smooth(gl.CLAMP_TO_EDGE);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, px, px);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Bir kadr necha ms chizilishi (tugashini kutadi): telefon kuchini ilova tinch turganda bilib olish uchun. */
  time(kind: LiveKind, skin: Skin, mats: Float32Array): number {
    const at = performance.now();
    this.draw(kind, skin, mats);
    this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(4));
    return performance.now() - at;
  }

  /** Bitta kadr. `mats` — suyaklar matritsasi, `glow` — dvigatel cho'g'i, `px` — tuvalning qancha qismiga chiziladi (chap past burchakdan),
   *  `lift` — tuvalning o'zi joyidan qancha yuqorida (shakl eniga nisbatan): soya yerda qoladi, `stamp` — tanga yuzidagi logotip. */
  draw(kind: LiveKind, skin: Skin, mats: Float32Array, glow = 0, px = this.canvas.width, lift = 0, stamp?: string): void {
    const { gl, body, canvas } = this, m = this.models.get(kind), sky = this.skies.get(skin);
    if (!m || !sky) return;
    const v = VIEW[kind], yaw = (v.yaw * Math.PI) / 180, cam = [Math.cos(yaw), Math.sin(yaw), Math.cos(PITCH), Math.sin(PITCH)];
    const units = v.span * OVER, full = canvas.width;
    gl.viewport(0, 0, px, px);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
    gl.useProgram(body);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.verts);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.index);
    const attr = (name: string, size: number, type: number, norm: boolean, off: number) => {
      const l = gl.getAttribLocation(body, name);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, size, type, norm, 16, off);
    };
    attr('aP', 3, gl.SHORT, true, 0);
    attr('aN', 2, gl.BYTE, false, 6);
    attr('aB', 3, gl.UNSIGNED_BYTE, false, 8);
    attr('aW', 2, gl.UNSIGNED_BYTE, false, 11);
    gl.uniform4fv(this.u(body, 'uM'), mats);
    gl.uniform4f(this.u(body, 'uC'), cam[0], cam[1], cam[2], cam[3]);
    gl.uniform4f(this.u(body, 'uF'), v.x, v.y, 2 / units, 0);
    gl.uniform2f(this.u(body, 'uR'), full, full);
    gl.uniform1f(this.u(body, 'uU'), px / full / units);
    gl.uniform1f(this.u(body, 'uTun'), skin === 'dark' ? 1 : 0);
    (GLASS[kind] ?? (isThing(kind) ? THING : [1, 0, 0, 0])).forEach((g, i) => gl.uniform1f(this.u(body, ['uD', 'uL', 'uV', 'uT'][i]), g));
    const logo = stamp ? this.stamps.get(stamp) : undefined;
    gl.uniform1f(this.u(body, 'uS'), logo ? STAMP_R : 0);
    ['uE', 'uA', 'uB', 'uP'].forEach((n, i) => gl.uniform1i(this.u(body, n), i));
    const bind = (i: number, t: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); };
    const layer = (k: number, fb: WebGLFramebuffer | null, a: WebGLTexture, b: WebGLTexture) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      bind(1, a);
      bind(2, b);
      gl.uniform1f(this.u(body, 'uK'), k);
      gl.clearDepth(k < 2 ? 0 : 1);
      gl.depthFunc(k < 2 ? gl.GREATER : gl.LESS);
      gl.cullFace(k ? gl.BACK : gl.FRONT);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (k === 2) this.blots(kind, skin, cam, units, mats, glow, lift);
      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
    };
    const [A, B] = this.layers;
    bind(0, sky);
    bind(3, logo ?? sky);
    layer(0, A.fb, sky, sky);
    layer(1, B.fb, A.tex, sky);
    layer(2, null, A.tex, B.tex);
  }

  private blots(kind: LiveKind, skin: Skin, cam: number[], units: number, mats: Float32Array, glow: number, lift: number): void {
    const { gl, shade } = this, v = VIEW[kind], q = new Float32Array(20).fill(1), dark = skin === 'dark';
    for (let i = 3; i < 20; i += 4) q[i] = 0; // ishlatilmagan dog' ko'rinmaydi
    const spot = (i: number, p: Vec, size: number, dark: number, z = p[2]) => {
      const x = cam[0] * p[0] - cam[1] * p[1], y = cam[1] * p[0] + cam[0] * p[1], up = cam[3] * y + cam[2] * z, near = cam[3] * z - cam[2] * y, h = 1 - near / DIST;
      q.set([((x - v.x) * 2) / units / h, ((up - v.y) * 2) / units / h, (size * 2) / units, dark], i * 4);
    };
    let ink: number[], flat = 0.3;
    if (kind === 'halo') ink = [0, 0, 0, 0]; // avatar atrofida turadi, yerga soya tushirmaydi
    else if (isThing(kind)) {
      // Muallaq turgan buyumning yumshoq soyasi: ko'tarilsa ochroq va kichikroq. Shamlarda har birining o'z ostida
      flat = 0.2;
      ink = dark ? [0.03, 0.03, 0.2, 0.42] : [0.16, 0.16, 0.62, 0.2];
      const seats = SEATS[kind], many = kind === 'candles', wide = kind === 'stack' ? 0.8 : many ? 0.3 : 0.62;
      (many ? [0, 4, 8] : [0]).forEach((b, i) => {
        const c = point(mats, [0, seats[b][12], 0], b * 12), high = Math.max(0, c[2] - seats[b][11]) + lift * v.span;
        spot(i, [c[0], c[1], -1.16 - (lift * v.span) / cam[2]], wide / (1 + 0.5 * high), Math.max(0, 1 - lift / 0.34) / (1 + 1.5 * high));
      });
    } else if (kind === 'rocket') {
      flat = 1;
      ink = dark ? [0.62, 0.92, 1, 0.55] : [1, 1, 1, 0.5];
      [0.92, 1.08, 1.34].forEach((y, i) => spot(i, point(mats, [0, y, 0]), 0.13 + 0.09 * i + 0.03 * glow, [0.75, 0.4, 0.22][i] * Math.min(glow, 2.4)));
    } else {
      const rig = RIGS[kind], names = Object.keys(rig), floor = kind === 'bull' ? -0.372 : -0.768;
      ink = dark ? [0.02, 0.02, 0.16, 0.55] : [0.18, 0.17, 0.6, 0.32];
      (['o2', 'p2', 'q2', 'r2'] as const).forEach((n, i) => {
        const p = point(mats, rig[n][1], names.indexOf(n) * 12), high = Math.max(0, p[2] - floor);
        spot(i, p, 0.13 + high * 0.6, 0.55 / (1 + high * 14), floor);
      });
      spot(4, point(mats, rig.tos[1], names.indexOf('tos') * 12), kind === 'bull' ? 0.5 : 0.62, 0.4, floor);
    }
    const l = gl.getAttribLocation(shade, 'aP');
    gl.useProgram(shade);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    gl.uniform4fv(this.u(shade, 'uQ'), q);
    gl.uniform4fv(this.u(shade, 'uI'), ink);
    gl.uniform1f(this.u(shade, 'uY'), flat);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // tana dasturi va uning uchlariga qaytamiz
    const m = this.models.get(kind)!;
    gl.useProgram(this.body);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.verts);
    const at = (name: string, size: number, type: number, norm: boolean, off: number) => gl.vertexAttribPointer(gl.getAttribLocation(this.body, name), size, type, norm, 16, off);
    at('aP', 3, gl.SHORT, true, 0);
    at('aN', 2, gl.BYTE, false, 6);
    at('aB', 3, gl.UNSIGNED_BYTE, false, 8);
    at('aW', 2, gl.UNSIGNED_BYTE, false, 11);
  }
}
