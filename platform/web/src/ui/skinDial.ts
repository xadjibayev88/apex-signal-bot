// Kun/tun tugmasining chizuvchisi (egasi 2026-12-26, namuna videodagidek): shisha naycha ichida linza yuradi, orqasidagi fonni sindiradi.
// Quyosh nurlari ichiga yig'ilib tutilish halqasiga, halqa esa yarim oyga aylanadi; shu payt ichidagi yorug'lik ham so'nadi.
// Kichik WebGL tuval, kutubxonasiz. Vaqtni ham, bosishni ham ui/SkinToggle.tsx beradi: bu yerda faqat bitta kadr chiziladi.
import { smooth } from '../engine/life';

/** Tugma o'lchami va tuvalning chetdagi zaxirasi (soya va porlash uchun), CSS px. */
export const DIAL = { w: 168, h: 74, pad: 12 } as const;
/** Linza markazi chetdan chetga shuncha yuradi (markazdan, px). */
export const TRAVEL = 39;

export interface Phase { x: number; light: number; rays: number; glow: number; disc: number; ring: number; bead: number; moon: number; sunGhost: number; moonGhost: number }

/** `k`: 0 — kun, 1 — tun. Barmoq bilan surilganda ham, o'zi yurganda ham bitta jadval. */
export function phase(k: number): Phase {
  return {
    x: (smooth(0.02, 0.98, k) * 0.55 + k * 0.45) * 2 - 1,
    light: 1 - smooth(0.06, 0.5, k),
    rays: 1 - smooth(0.32, 0.5, k),
    glow: smooth(0.24, 0.4, k),
    disc: smooth(0.08, 0.44, k),
    ring: smooth(0.4, 0.5, k) * (1 - smooth(0.76, 0.92, k)),
    bead: smooth(0.46, 0.56, k) * (1 - smooth(0.64, 0.78, k)),
    moon: smooth(0.64, 0.95, k),
    sunGhost: smooth(0.82, 1, k),
    moonGhost: 1 - smooth(0.02, 0.24, k),
  };
}

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAG = `precision highp float;
uniform vec2 uR;uniform float uS;uniform vec4 uB,uA,uI,uG;uniform vec3 uH;uniform sampler2D uD,uN;
const vec2 TR=vec2(84.,37.),TH=vec2(40.,32.);
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
vec2 dir(vec2 p,vec2 b,float r){vec2 e=vec2(.6,0.);return normalize(vec2(box(p+e.xy,b,r)-box(p-e.xy,b,r),box(p+e.yx,b,r)-box(p-e.yx,b,r))+1e-5);}
float on(float d){return clamp(.5-d*uS,0.,1.);}
float line(float d,float w){return on(abs(d)-w);}
float bar(vec2 p,float a,float b){p.y-=clamp(p.y,a,b);return length(p);}
vec3 wall(vec2 p){
 vec2 u=clamp(uB.xy+p*uB.zw,.004,.996);vec3 d=texture2D(uD,u).rgb,n=texture2D(uN,u).rgb;
 float l=smoothstep(0.,1.,uA.z*1.75-length(p*vec2(.0045,.0085))*.75);
 return mix(n*.62,mix(d,vec3(1.),.16),l);}
float rays(vec2 p,float r0,float r1,float w){float a=mod(atan(p.y,p.x)+.3926991,.7853982)-.3926991;return bar(length(p)*vec2(sin(a),cos(a)),r0,r1)-w;}
float moon(vec2 p,float r,float k){return max(length(p)-r,r*mix(1.03,.86,k)-length(p-vec2(.60,.50)*r*k));}
void main(){
 vec2 p=(gl_FragCoord.xy-uR*.5)/uS;float day=uA.z,ngt=1.-day,px=1./uS;
 float d=box(p,TR,37.),e=-d;
 vec2 q=(p-vec2(uA.x,0.))/vec2(1.+uA.y,1.-uA.y*.42);float sz=1.+uA.w*.045,dt=box(q,TH*sz,29.5*sz)*(1.-uA.y*.2);
 float sh=exp(-pow(max(box(q-vec2(1.,-5.),TH*sz,29.),0.)/8.,2.));
 vec4 o=vec4(0.);
 // naycha ostidagi yengil soya va ichidan chiqayotgan nur
 float under=exp(-pow(max(box(p-vec2(0.,-4.),TR-3.,34.),0.)/6.5,2.));
 o=vec4(mix(vec3(.02,.02,.16),vec3(.24,.24,.66),day),1.)*under*mix(.42,.20,day);
 // naycha
 vec2 n=dir(p,TR,37.);float t=clamp(1.-e/16.,0.,1.),m=1.-sqrt(max(0.,1.-t*t));
 vec3 c=wall(p*1.7-n*m*64.);
 c=mix(c*mix(.80,1.,day),vec3(1.),.10*day);
 c*=1.-mix(.42,.13,day)*smoothstep(12.,0.,e)*smoothstep(-.5,1.,n.y);
 float lit=.5+.5*dot(n,normalize(vec2(-.5,.86))),low=.5+.5*dot(n,normalize(vec2(.62,-.78)));
 c+=mix(vec3(.62,.72,1.),vec3(1.),day)*line(e-.75,.55)*(mix(.30,.62,day)+.62*pow(lit,3.)+.50*pow(low,4.));
 c=mix(c,mix(vec3(.02,.02,.14),vec3(.30,.32,.70),day),line(e-2.2,.6)*mix(.30,.20,day));
 c+=vec3(1.)*line(e-3.6,.45)*(.10+.34*pow(lit,5.)+.22*pow(low,6.));
 // chetdagi bo'sh belgilar
 vec3 ink=mix(vec3(1.),vec3(.078,.094,.227),day);
 vec2 a=p-vec2(-39.,0.),b=p-vec2(39.,0.);
 float g=max(line(length(a)-4.6,.75),on(rays(a,7.6,9.6,.7)))*uG.x*.72;g=max(g,line(moon(b,9.4,1.),.72)*uG.y*.80);
 c=mix(c,ink,g);
 c*=1.-sh*mix(.50,.20,day);
 // linza
 if(dt<1.){
  float f=-dt,w=clamp(1.-f/17.,0.,1.),u=1.-sqrt(max(0.,1.-w*w));vec2 k=dir(q,TH*sz,29.5*sz);
  vec2 s=p*1.18,r=k*u*92.;
  vec3 l=vec3(wall(s-r*.94).r,wall(s-r).g,wall(s-r*1.07).b);
  l=mix(l*mix(.62,.90,day),vec3(1.),.05*day);
  l*=1.-mix(.30,.20,day)*w*w;
  float up=.5+.5*dot(k,normalize(vec2(-.58,.82))),dn=.5+.5*dot(k,normalize(vec2(.66,-.75)));
  l=mix(l,mix(vec3(.01,.01,.10),vec3(.20,.21,.46),day),line(f-2.3,.7)*mix(.30,.34,day));
  vec3 rim=mix(mix(vec3(.74,.83,1.),vec3(1.,.86,.62),uG.z*.75),vec3(1.),day);
  l+=rim*line(f-.75,.5)*(mix(.20,.50,day)+mix(.62,.50,day)*pow(up,4.)+mix(.62,.55,day)*pow(dn,5.));
  l+=rim*line(f-5.4,.7)*(.03+.26*pow(up,8.)+.24*pow(dn,9.));
  l+=rim*exp(-pow((f-3.2)/2.1,2.))*(pow(up,46.)*mix(.95,.80,day)+pow(dn,54.)*.90);
  l+=mix(vec3(.55,.66,1.),vec3(1.),day)*smoothstep(15.,30.,q.y)*smoothstep(33.,24.,abs(q.x))*smoothstep(0.,7.,f)*mix(.09,.20,day);
  l+=mix(vec3(.50,.62,1.),vec3(1.),day)*smoothstep(15.,2.,length((q-vec2(19.,-19.))*vec2(.72,1.25)))*smoothstep(0.,5.,f)*mix(.17,.16,day);
  // quyosh → halqa → oy
  q=(p-vec2(uA.x,0.))/sz;float L=length(q),R=mix(6.3,9.2,uI.y),nav=1.-uI.w;
  vec3 dark=vec3(.078,.094,.227),gold=vec3(1.,.83,.52),fire=mix(dark,mix(gold,vec3(1.),.35)*1.12,uI.z);
  float ry=on(rays(q,mix(R-.6,10.3,uI.x),mix(R+.2,13.8,uI.x),mix(.55,1.05,uI.x)))*step(.004,uI.x);
  l=mix(l,mix(dark,vec3(.012,.012,.055),uI.z),on(L-R)*nav);
  l=mix(l,fire,ry);l+=gold*exp(-max(rays(q,R,mix(R,13.8,uI.x),1.),0.)*.55)*.30*uI.z*uI.x;
  float rr=abs(L-R);vec2 bd=R*vec2(.766,.643);float bl=length(q-bd),near=.5+.5*dot(normalize(q+1e-4),vec2(.766,.643));
  vec3 rc=mix(gold,vec3(1.,.97,.90),pow(near,3.));
  l+=rc*uG.z*(on(rr-.62)*1.15+exp(-rr*.85)*.46+exp(-rr*.20)*.17)*(.72+.42*near);
  l+=vec3(1.,.97,.88)*uG.w*(exp(-bl*bl*.42)*1.5+exp(-bl*.55)*.42+exp(-abs(q.x-bd.x)*1.9-abs(q.y-bd.y)*.24)*.5+exp(-abs(q.y-bd.y)*1.9-abs(q.x-bd.x)*.24)*.5);
  float mr=mix(R,10.8,uI.w),mo=moon(q,mr,uI.w);
  l=mix(l,vec3(1.,.995,.97),on(mo)*smoothstep(0.,.12,uI.w));l+=vec3(.62,.72,1.)*(exp(-L*L*.0062)*.20+exp(-max(L-mr,0.)*.42)*step(mr,L)*.10)*uI.w;
  c=mix(c,l,on(dt));
 }
 float al=on(d);o=mix(o,vec4(clamp(c,0.,1.),1.),al);
 gl_FragColor=o;
}`;

export class SkinDial {
  private gl: WebGLRenderingContext;
  private pr: WebGLProgram;
  private at = new Map<string, WebGLUniformLocation | null>();
  private ok = false;

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'low-power' });
    const pr = gl?.createProgram();
    if (!gl || !pr) throw new Error('webgl');
    this.gl = gl;
    this.pr = pr;
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(pr, sh);
    }
    gl.bindAttribLocation(pr, 0, 'a');
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) || gl.getShaderInfoLog(gl.getAttachedShaders(pr)![1]) || 'shader');
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  /** Kunduzgi va tungi fon: linza ortida aynan ilovaning foni ko'rinadi. */
  walls(day: TexImageSource, night: TexImageSource): void {
    const { gl } = this;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    [day, night].forEach((im, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    });
    gl.uniform1i(this.u('uD'), 0);
    gl.uniform1i(this.u('uN'), 1);
    this.ok = true;
  }

  get ready(): boolean { return this.ok && !this.gl.isContextLost(); }

  private u(name: string): WebGLUniformLocation | null {
    if (!this.at.has(name)) this.at.set(name, this.gl.getUniformLocation(this.pr, name));
    return this.at.get(name)!;
  }

  /** `place` — tugma markazi ekranning qayerida (0…1, pastdan yuqoriga) va bitta CSS px shu o'lchovda qancha. */
  draw(k: number, press: number, stretch: number, dpr: number, place: readonly [number, number, number, number]): void {
    const { gl, canvas } = this, w = Math.round((DIAL.w + DIAL.pad * 2) * dpr), h = Math.round((DIAL.h + DIAL.pad * 2) * dpr), f = phase(k);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform2f(this.u('uR'), w, h);
    gl.uniform1f(this.u('uS'), dpr);
    gl.uniform4f(this.u('uB'), ...(place as [number, number, number, number]));
    gl.uniform4f(this.u('uA'), f.x * TRAVEL, stretch, f.light, press);
    gl.uniform4f(this.u('uI'), f.rays, f.disc, f.glow, f.moon);
    gl.uniform4f(this.u('uG'), f.sunGhost, f.moonGhost, f.ring, f.bead);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  free(): void { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }
}
