// Apex AI tomchisining ichi: shisha shar ichida aylanib turadigan aurora tutuni (egasi 2026-12-26). Kutubxonasiz WebGL, bitta parcha shader.
// Menyudagi va ovozli oynadagi tomchi shu yerdan chiziladi, vaqti ham bitta: oyna ochilganda tutun o'sha joyidan davom etadi.
//  · tutun — ikki qatlam (orqa va old), sharda buraladi va sekin ko'tariladi; ranglari chetdagi yorug'likniki (voice/aura.ts);
//  · ovoz yoki bosish (`pop`) — tutun yonadi va tezlashadi; o'ylaganda (`think`) — girdobga yig'iladi; barmoqqa ergashib cho'ziladi (`pull`).
// Tayyor rasmlari (public/ui/tomchi*.webp) ham shu shaderdan olinadi: tools/shisha/tomchi.cjs.
import { buildProgram } from './glProgram';

const VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
export const FRAG = `precision highp float;
uniform vec2 uR;uniform float uT,uW,uZ,uThink,uPop;uniform vec3 uP;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(p);p=mat2(1.62,1.18,-1.18,1.62)*p+3.1;a*=.5;}return s;}
vec3 pal(float e){float t=fract(e)*4.,k=smoothstep(0.,1.,fract(t));
 vec3 v=vec3(.60,.30,1.),b=vec3(.18,.36,1.),s=vec3(.08,.70,1.),m=vec3(.14,.96,.76);
 return t<1.?mix(v,s,k):t<2.?mix(s,m,k):t<3.?mix(m,b,k):mix(b,v,k);}
float edge(vec2 p){float a=atan(p.y,p.x);
 return 1.+(.022+.045*uThink+.10*uPop)*(sin(a*2.+uW*1.1)*.62+sin(a*3.-uW*1.6)*.42+sin(a*5.+uW*2.4)*.16);}
vec3 smoke(vec2 s,float t){
 vec2 w=vec2(fb(s+vec2(0.,-t*.20)),fb(s+vec2(5.2,-t*.13)));
 vec2 v=vec2(fb(s+w*2.3+vec2(1.7,9.2-t*.10)),fb(s+w*2.3+vec2(8.3,2.8-t*.12)));
 return vec3(fb(s+v*2.5),length(v-w),w.x+v.y);}
vec2 spin(vec2 p,float a){float c=cos(a),s=sin(a);return vec2(p.x*c-p.y*s,p.x*s+p.y*c);}
void main(){
 float m=min(uR.x,uR.y);vec2 p=(gl_FragCoord.xy*2.-uR)/m/.79;
 float L=length(uP.xy)+1e-4;vec2 d=uP.xy/L;
 p-=d*uP.z*.26*smoothstep(-.3,1.1,dot(p,d));p*=1.+uP.z*.05*abs(dot(p,vec2(-d.y,d.x)));
 float r=edge(p),q=length(p)/r,al=1.-smoothstep(1.-3.2/m,1.+1.6/m,q);
 if(al<=0.){gl_FragColor=vec4(0.);return;}
 float z=sqrt(max(0.,1.-q*q));vec3 N=normalize(vec3(p/r,z));
 float tw=(1.-q)*(1.5+uThink*2.6),pack=(1.+uThink*.35)*uZ;
 vec3 back=smoke(spin(-p,uT*.05-tw*.6)*(.95+.35*q*q)*pack+vec2(11.,4.),uT*.8);
 vec3 fore=smoke(spin(p,uT*.07+tw)*(1.05-.38*z)*1.35*pack,uT);
 float db=pow(smoothstep(.24,.72,back.x),1.35),df=pow(smoothstep(.27,.74,fore.x),1.45)*(.92+1.25*fore.y);
 vec2 ax=vec2(cos(uT*.045),sin(uT*.045));
 vec3 cb=pal(.62+dot(p,ax.yx)*.17+back.z*.40),cf=pal(.16+dot(p,ax)*.21+fore.z*.46);
 vec3 c=mix(vec3(.06,.055,.34),vec3(.16,.15,.64),smoothstep(-1.,1.,p.y+.25*p.x));
 c=mix(c,cb*.92,db*.86);
 float a1=clamp(df,0.,1.);
 c=mix(c,cf*(1.12+.30*uPop),a1*.96);
 c+=mix(cf,vec3(1.),.42)*a1*a1*a1*(.20+.40*uPop);
 c+=cf*(1.-a1)*df*.35;
 c*=.80+.34*z;
 float f=pow(1.-z,2.6);
 c=mix(c,vec3(.80,.93,1.),f*.66);
 float k=max(dot(N,normalize(vec3(-.42,.66,.72))),0.);
 c+=pow(k,120.)*1.05+smoothstep(.966,.988,k)*.26;
 c+=vec3(.50,.95,1.)*pow(max(dot(N,normalize(vec3(.46,-.80,.30))),0.),5.)*.52;
 c+=vec3(1.)*smoothstep(.84,.98,q)*smoothstep(.15,.9,dot(normalize(p+1e-4),vec2(-.6,.8)))*.50;
 gl_FragColor=vec4(min(c,1.)*al,al);
}`;

/** Tuval tomchidan kengroq: cho'zilganda chetga tegmasin (ui/ai.css `.dropl canvas`). */
export const CANVAS = 1.14;

export interface DropLook { /** Tutun vaqti. */ t: number; /** Shisha chetining tebranishi. */ w: number; /** Tutun maydaligi: kichik tomchida yirikroq. */ zoom: number; think: number; pop: number; x: number; y: number; pull: number }
/** Tayyor rasmlardagi lahza. Jonli tomchi ham shundan boshlanadi, shuning uchun rasm o'rniga chiqqani bilinmaydi. */
export const POSTER: DropLook = { t: 16.6, w: 0, zoom: 1, think: 0, pop: 0, x: 0, y: 0, pull: 0 };
/** Menyudagi kichik tomchida tutun yirikroq: 62 px da ham tolalari ko'rinadi. */
export const SMALL_ZOOM = 0.8;

/** Bitta tomchi tuvali. */
export class DropPainter {
  private u: Record<string, WebGLUniformLocation | null> = {};
  private constructor(readonly canvas: HTMLCanvasElement, private gl: WebGLRenderingContext) {}

  /** Shader fonda yig'iladi; WebGL yo'q bo'lsa — null (tayyor rasm qoladi). */
  static async make(cv: HTMLCanvasElement, keep = false): Promise<DropPainter | null> {
    const gl = cv.getContext('webgl', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, preserveDrawingBuffer: keep, powerPreference: 'low-power' });
    const pr = gl && (await buildProgram(gl, VERT, FRAG));
    if (!gl || !pr) return null;
    const p = new DropPainter(cv, gl);
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(pr, 'a');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    for (const k of ['uR', 'uT', 'uW', 'uZ', 'uThink', 'uPop', 'uP']) p.u[k] = gl.getUniformLocation(pr, k);
    return p;
  }

  resize(px: number): void {
    const { canvas, gl, u } = this;
    if (canvas.width !== px || canvas.height !== px) canvas.width = canvas.height = px;
    gl.viewport(0, 0, px, px);
    gl.uniform2f(u.uR, px, px);
  }

  draw(l: DropLook): void {
    const { gl, u } = this;
    gl.uniform1f(u.uT, l.t);
    gl.uniform1f(u.uW, l.w);
    gl.uniform1f(u.uZ, l.zoom);
    gl.uniform1f(u.uThink, l.think);
    gl.uniform1f(u.uPop, l.pop);
    gl.uniform3f(u.uP, l.x, l.y, l.pull);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
