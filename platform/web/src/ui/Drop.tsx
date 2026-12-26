// Apex AI tomchisi. Kichik joylarda — tayyor rasm. AI ekranida — jonli: bitta parcha shader (kutubxonasiz WebGL) aurora
// pardalarini tomchi ichida oqizadi, orqasidagi fonni teskari sindirib ko'rsatadi (tiniq shisha), barmoqqa ergashib cho'ziladi, o'ylaganda ichi tez aylanadi, javob kelsa bir sakraydi.
// Kuchsiz telefon, «kam harakat» yoki WebGL yo'q bo'lsa rasmning o'zi qoladi.
import { memo, useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../engine/reduce-motion';
import { currentSkin } from '../engine/theme';
import { buildProgram } from './glProgram';
import { wallSrc } from './Wall';

export const DropImg = memo(function DropImg({ size, think = false }: { size: number; think?: boolean }) {
  return <img className={`dropi ${think ? 'think' : ''}`} src={size > 90 ? './ui/tomchi.webp' : './ui/tomchi-sm.webp'} alt="" width={size} height={size} decoding="async" draggable={false} />;
});

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FRAG = `precision highp float;
uniform vec2 uR;uniform float uT,uThink,uPop,uRich;uniform vec3 uP;uniform vec4 uB;uniform sampler2D uS,uW;
float edge(vec2 p){float a=atan(p.y,p.x);
 return 1.+(.026+.05*uThink+.10*uPop)*(sin(a*2.+uT*1.1)*.62+sin(a*3.-uT*1.6)*.42+sin(a*5.+uT*2.4)*.16);}
vec3 silk(vec2 s,vec2 n){return vec3(texture2D(uS,s+n*.018).r,texture2D(uS,s).g,texture2D(uS,s-n*.018).b);}
vec3 waves(vec2 s,float t){vec3 c=mix(vec3(.10,.16,.96),vec3(.36,.34,1.),smoothstep(-.2,1.,s.y));
 for(int i=0;i<5;i++){float k=float(i),y=.66-k*.36+(.11+.10*uPop)*sin(s.x*(1.5+k*.42)+t*(.62+k*.13)+k*2.3)+.055*sin(s.x*(4.1-k*.3)-t*.83+k*1.7),d=y-s.y;
  vec3 a=mod(k,2.)<.5?mix(vec3(.14,.90,1.),vec3(.36,.66,1.),k*.16):mix(vec3(.46,.40,1.),vec3(.62,.50,1.),k*.2);
  vec3 f=mix(a,mod(k,2.)<.5?vec3(.10,.32,1.):vec3(.20,.20,.98),smoothstep(.0,.42,d));
  c=mix(c,f,smoothstep(-.012,.014,d)*.88);
  c+=mix(vec3(.75,.95,1.),vec3(1.,.80,1.),mod(k,2.))*exp(-abs(d)*38.)*(.34+.42*(.5+.5*sin(s.x*2.6+k*1.9+t*.5)));}
 return c;}
vec3 back(vec2 o){return texture2D(uW,clamp((uB.xy+o*uB.zw-.5)*.8+.5,.01,.99)).rgb;}
void main(){
 float m=min(uR.x,uR.y);vec2 p=(gl_FragCoord.xy*2.-uR)/m/.79;
 float L=length(uP.xy)+1e-4;vec2 d=uP.xy/L;
 p-=d*uP.z*.26*smoothstep(-.3,1.1,dot(p,d));p*=1.+uP.z*.05*abs(dot(p,vec2(-d.y,d.x)));
 float r=edge(p),q=length(p)/r,al=1.-smoothstep(1.-3.2/m,1.+1.6/m,q);
 if(al<=0.){gl_FragColor=vec4(0.);return;}
 float z=sqrt(max(0.,1.-q*q));vec3 N=normalize(vec3(p/r,z));
 float sp=1.+uThink*1.7,t=uT*sp;
 vec2 w=vec2(sin(p.y*2.3+t*.62)+.5*sin(p.x*3.1-t*.4),cos(p.x*2.1-t*.53)+.5*cos(p.y*2.7+t*.35));
 vec2 o=-p*(.75+1.9*q*q*q)+w*.10;
 vec3 c=vec3(back(o*.95).r,back(o).g,back(o*1.06).b);
 vec2 s=vec2(.5)+p*(.20+.17*z)-N.xy*(.30*(1.-z))+w*(.055+.03*uThink);
 vec2 s2=vec2(.5)+vec2(p.y,-p.x)*(.26+.10*z)+w.yx*.05+vec2(t*.013,0.);
 vec3 k0=mix(silk(s,N.xy),silk(s2,N.xy),.38);
 if(uRich>.5)k0=waves(p*(.86+.42*q*q)-N.xy*.06+w*.03,t)*.93;
 c=mix(c,k0*1.12,mix(.40+.22*uThink,.97,uRich));c=mix(c,vec3(1.),.05);
 c*=1.-mix(.34,.20,uRich)*smoothstep(.62,.93,q)*smoothstep(1.02,.95,q);
 float f=pow(1.-z,2.6);
 c=mix(c,vec3(.86,.96,1.),f*.70);
 float k=max(dot(N,normalize(vec3(-.42,.66,.72))),0.);
 c+=pow(k,120.)*1.1+smoothstep(.966,.988,k)*.30;
 c+=vec3(.55,.95,1.)*pow(max(dot(N,normalize(vec3(.46,-.80,.30))),0.),5.)*.60;
 c+=vec3(1.)*smoothstep(.84,.98,q)*smoothstep(.15,.9,dot(normalize(p+1e-4),vec2(-.6,.8)))*.55;
 gl_FragColor=vec4(min(c,1.)*al,al);
}`;

/** Tuval tomchidan kengroq: cho'zilganda chetga tegmasin (ui/ai.css `.dropl canvas`). */
const CANVAS = 1.14;

export function LiveDrop({ size, think, beat, level, rich = false }: { /** Fon tekis bo'lsa: ichini to'liq aurora pardalari to'ldiradi (menyudagi tomchidek). */ rich?: boolean; size: number; think: boolean; /** Har javobda oshadi: tomchi bir sakraydi. */ beat: number; /** Ovoz balandligi 0…1: tomchi gapga qarab to'lqinlanadi. */ level?: () => number }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [on, setOn] = useState(false);
  const want = useRef({ think: 0, pop: 0, x: 0, y: 0, pull: 0 });
  want.current.think = think ? 1 : 0;
  const loud = useRef(level);
  loud.current = level;
  useEffect(() => { if (beat) want.current.pop = 1; }, [beat]);
  useEffect(() => {
    const el = cv.current;
    if (!el || reducedMotion() || document.documentElement.classList.contains('lite')) return;
    const gl = el.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) return;
    const px = Math.round(size * CANVAS * Math.min(2, window.devicePixelRatio || 1));
    el.width = el.height = px;
    let uT: WebGLUniformLocation | null, uThink: typeof uT, uPop: typeof uT, uP: typeof uT, uB: typeof uT;
    let raf = 0, dead = false, last = 0, t = 0;
    const now = { think: 0, pop: 0, x: 0, y: 0, pull: 0, v: 0 };
    const img = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const place = () => { // tomchi ekranning qayerida: ichida aynan shu joydagi fon ko'rinadi
      const r = el.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
      gl.uniform4f(uB, (r.left + r.width / 2) / W, 1 - (r.top + r.height / 2) / H, r.width * 0.395 / W, r.width * 0.395 / H);
    };
    let ready = false, n = 0;
    void Promise.all([img('./ui/ichki.webp'), img(wallSrc(currentSkin())), buildProgram(gl, VERT, FRAG)]).then(([silk, wall, pr]) => {
      if (dead || !pr) return;
      const u = (n: string) => gl.getUniformLocation(pr, n);
      gl.viewport(0, 0, px, px);
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const at = gl.getAttribLocation(pr, 'a');
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      [uT, uThink, uPop, uP, uB] = ['uT', 'uThink', 'uPop', 'uP', 'uB'].map(u);
      gl.uniform2f(u('uR'), px, px);
      gl.uniform1f(u('uRich'), rich ? 1 : 0);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      [silk, wall].forEach((im, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im);
        for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      });
      gl.uniform1i(u('uS'), 0); gl.uniform1i(u('uW'), 1);
      ready = true;
      raf = requestAnimationFrame(draw);
      setOn(true);
    }).catch(() => undefined); // rasm yuklanmasa tayyor tomchi rasmi qoladi
    const draw = (ms: number) => {
      raf = requestAnimationFrame(draw);
      if (n++ % 20 === 0) place();
      const dt = Math.min(0.05, (ms - last) / 1000 || 0.016), w = want.current;
      last = ms;
      now.think += (w.think - now.think) * Math.min(1, dt * 3);
      t += dt * (0.7 + now.think * 1.5);
      w.pop = Math.max(w.pop * Math.exp(-dt * 2.6), (loud.current?.() ?? 0) * 0.85);
      now.pop += (w.pop - now.pop) * Math.min(1, dt * 12);
      now.x += (w.x - now.x) * Math.min(1, dt * 14); now.y += (w.y - now.y) * Math.min(1, dt * 14);
      now.v += ((w.pull - now.pull) * 190 - now.v * 11) * dt; // prujina: qo'yib yuborilsa tebranib qaytadi
      now.pull += now.v * dt;
      gl.uniform1f(uT, t); gl.uniform1f(uThink, now.think); gl.uniform1f(uPop, now.pop); gl.uniform3f(uP, now.x, now.y, now.pull);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden && ready && !dead) raf = requestAnimationFrame(draw); };
    document.addEventListener('visibilitychange', vis);
    return () => { dead = true; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
  }, [size, rich]);
  const drag = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect(), w = want.current;
    w.x = ((e.clientX - r.left) / r.width) * 2 - 1; w.y = 1 - ((e.clientY - r.top) / r.height) * 2;
    w.pull = Math.min(1.5, 0.55 + Math.hypot(w.x, w.y) * 0.6);
  };
  const free = () => { want.current.pull = 0; };
  return (
    <span className={`dropl ${on ? 'on' : ''} ${think ? 'think' : ''}`} style={{ width: size, height: size }} aria-hidden="true"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); want.current.pop = 0.5; }} onPointerMove={(e) => { if (e.buttons) drag(e); }} onPointerUp={free} onPointerCancel={free}>
      <img src="./ui/tomchi.webp" alt="" width={size} height={size} draggable={false} />
      <canvas ref={cv} />
    </span>
  );
}
