// Ovozli suhbat yorug'ligi: ekran chetini aylanib oqadigan aurora (egasi yuborgan video, 2026-12-26). Kutubxonasiz WebGL, bitta parcha shader.
//  · Tinglaganda va gapirganda — ovoz balandligiga qarab chetdan ichkariga tutundek yoyiladi, eng ko'pi pastda, barmoq turgan joyda.
//  · O'ylaganda — chet so'nib, bitta yorug' nuqta ekran atrofida yuradi.
//  · Ochilganda — yorug'lik tomchidan boshlanib, ikki yon bo'ylab tepaga yuguradi.
// Keng ekranda ham yorug'lik telefondagidek ensiz: o'lchovlar `W` (ko'pi bilan 430 px) dan olinadi, matn ortiga kirmaydi.
// Yarim o'lchamda chiziladi (tutun baribir yumshoq); telefon ulgurmasa o'lcham yana kichrayadi. WebGL bo'lmasa — CSS halqa (ui/voice.css).
import { buildProgram } from '../ui/glProgram';
import type { Phase } from './talk';

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAG = `precision highp float;
uniform vec2 uR;uniform float uS,uT,uL,uO,uG,uD,uC;uniform vec3 uP;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(p);p=mat2(1.62,1.18,-1.18,1.62)*p+3.1;a*=.5;}return s;}
vec3 pal(float e){float t=fract(e)*4.,k=smoothstep(0.,1.,fract(t));
 vec3 v=mix(vec3(.52,.32,1.),vec3(.45,.24,.98),uD),b=mix(vec3(.17,.36,1.),vec3(.18,.30,.98),uD),s=mix(vec3(.10,.68,1.),vec3(.06,.56,.98),uD),m=mix(vec3(.16,.93,.78),vec3(.02,.72,.66),uD);
 return t<1.?mix(v,s,k):t<2.?mix(s,m,k):t<3.?mix(m,b,k):mix(b,v,k);}
void main(){
 float W=min(uR.x,430.);
 vec2 px=gl_FragCoord.xy/uS,c=px-uR*.5,q=abs(c)-uR*.5+uC;
 float e0=uC-length(max(q,0.))-min(max(q.x,q.y),0.),d=max(0.,e0),out0=exp(min(e0,0.)/5.);
 vec2 s=px/W*2.3;
 vec2 w=vec2(fb(s+vec2(0.,-uT*.13)),fb(s+vec2(4.7,uT*.10)));
 float f=fb(s*1.1+w*2.2+vec2(uT*.07,-uT*.17));
 float low=1.-smoothstep(W*.20,W*.56,px.y),top=smoothstep(uR.y-W*.34,uR.y,px.y);
 float m=smoothstep(.36,.68,f+uL*.10+low*.07);
 float a=abs(atan(c.x/uR.x,-c.y/uR.y))/3.14159;
 float run=uO*1.25,vis=1.-smoothstep(run-.20,run,a),head=exp(-pow((a-run+.11)*11.,2.))*(1.-uO);
 vec2 o=px-uP.xy;float spot=uP.z*exp(-dot(o,o)/(W*W*.075));
 float g=(uG+spot)*vis+head*1.3;
 float R=W*(.028+.030*m+low*(.05+.17*m)+top*.04*m)*(.62+uL*1.0);
 float sm=(.25+.85*m)*exp(-d/R)*(.42+1.05*fb(s*2.7+w*3.+uT*.12));
 float halo=exp(-d/7.5)*(.42+.70*m),rim=exp(-d/1.5)*(.70+.30*m);
 vec3 b=pal(atan(c.y/uR.y,c.x/uR.x)/6.28318+uT*.021+(f-.5)*.16);
 vec3 night=b*sm*1.05+mix(b,vec3(1.),.22)*halo*.80+mix(b,vec3(1.),.68)*rim*.95;
 night*=g*out0;night=night/(1.+night*.20);
 float an=clamp(max(night.r,max(night.g,night.b)),0.,1.);
 float ad=clamp((sm*.60+halo*.50+rim*.55)*g*out0,0.,.95);
 vec4 o4=mix(vec4(min(night,1.),an),vec4(mix(b,vec3(1.),.10*(1.-halo))*ad,ad),uD);
 o4.rgb+=(h(gl_FragCoord.xy+fract(uT))-.5)/255.*o4.a;
 gl_FragColor=o4;
}`;

/** Holatga qarab yorug'lik kuchi. */
const GLOW: Record<Phase, number> = { listen: 1, speak: 0.86, idle: 0.44, think: 0.13 };
const OPEN_S = 0.95, FOLD_S = 0.3;
/** O'ylaganda nuqta ekranni shuncha soniyada aylanadi. */
const LAP_S = 3.4;
const SCALES = [0.5, 0.36, 0.26];
const SLOW_MS = 23;

/** Yumaloq to'rtburchak chetidagi nuqta: `k` 0…1, pastki o'rtadan o'ngga aylanib. y — pastdan. */
export function around(k: number, w: number, h: number): [number, number] {
  const p = 2 * (w + h);
  let s = (((k % 1) + 1) % 1) * p;
  if (s < w / 2) return [w / 2 + s, 0];
  s -= w / 2;
  if (s < h) return [w, s];
  s -= h;
  if (s < w) return [w - s, h];
  s -= w;
  if (s < h) return [0, h - s];
  return [s - h, 0];
}

export interface AuraState { phase: Phase; level: number; day: boolean }

export class Aura {
  private gl: WebGLRenderingContext | null;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private raf = 0;
  private t = Math.random() * 40;
  private last = 0;
  private open = 0;
  private folding = false;
  private glow = 0;
  private level = 0;
  private spot = 0;
  private lap = 0.12;
  private day = 0;
  private q = 0;
  private slow = 0;
  private seen = 0;

  constructor(private cv: HTMLCanvasElement, private state: () => AuraState, private radius = 46) {
    this.gl = cv.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'low-power' });
  }

  /** Shader fonda yig'iladi. Natija — chizib bo'ladimi. */
  async ready(): Promise<boolean> {
    const gl = this.gl, pr = gl && (await buildProgram(gl, VERT, FRAG));
    if (!gl || !pr || !this.gl) { this.gl = null; return false; }
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const k of ['uR', 'uS', 'uT', 'uL', 'uO', 'uG', 'uD', 'uC', 'uP']) this.u[k] = gl.getUniformLocation(pr, k);
    this.day = this.state().day ? 1 : 0;
    if (document.documentElement.classList.contains('lite')) this.q = 1;
    this.size();
    window.addEventListener('resize', this.size);
    return true;
  }

  run() { if (this.gl) this.raf = requestAnimationFrame(this.frame); }

  /** Oyna yopilyapti: yorug'lik kelgan yo'lidan tomchiga qaytib tushadi. */
  fold() { this.folding = true; }

  private size = () => {
    const s = SCALES[this.q];
    this.cv.width = Math.max(2, Math.round(window.innerWidth * s));
    this.cv.height = Math.max(2, Math.round(window.innerHeight * s));
    this.gl?.viewport(0, 0, this.cv.width, this.cv.height);
  };

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const gap = this.last ? now - this.last : 16;
    this.last = now;
    if (this.seen++ > 12 && this.q < SCALES.length - 1) { // birinchi kadrlar (ochilish) hisobga kirmaydi
      this.slow = gap > SLOW_MS ? this.slow + 1 : Math.max(0, this.slow - 0.5);
      if (this.slow > 14) { this.q++; this.slow = 0; this.size(); }
    }
    this.step(Math.min(0.05, gap / 1000));
  };

  step(dt: number) {
    const gl = this.gl, s = this.state(), k = (v: number) => 1 - Math.exp(-dt * v);
    if (!gl) return;
    this.open = this.folding ? Math.max(0, this.open - dt / FOLD_S) : Math.min(1, this.open + dt / OPEN_S);
    this.glow += (GLOW[s.phase] - this.glow) * k(s.phase === 'think' ? 3.2 : 6);
    this.level += (s.level - this.level) * k(s.level > this.level ? 16 : 5);
    this.spot += ((s.phase === 'think' ? 1 : 0) - this.spot) * k(4);
    if (this.spot > 0.02) this.lap += dt / LAP_S; else this.lap = 0.12;
    this.t += dt * (0.75 + this.level * 1.5);
    this.day += ((s.day ? 1 : 0) - this.day) * k(8);
    const w = window.innerWidth, h = window.innerHeight, [x, y] = around(this.lap, w, h), u = this.u, e = 1 - (1 - this.open) ** 2.2;
    gl.uniform2f(u.uR, w, h);
    gl.uniform1f(u.uS, this.cv.width / w);
    gl.uniform1f(u.uT, this.t);
    gl.uniform1f(u.uL, this.level);
    gl.uniform1f(u.uO, e);
    gl.uniform1f(u.uG, this.glow);
    gl.uniform1f(u.uD, this.day);
    gl.uniform1f(u.uC, Math.min(this.radius, w / 2));
    gl.uniform3f(u.uP, x, y, this.spot * 1.05);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  free() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.size);
    const gl = this.gl;
    this.gl = null;
    // Tuval ekrandan ketgandan keyingina bo'shatiladi: yo'qolgan tuval Android'da oq to'rtburchak bo'lib ko'rinadi
    window.setTimeout(() => gl?.getExtension('WEBGL_lose_context')?.loseContext(), 600);
  }
}
