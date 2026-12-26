# osmon.py — shisha qaytaradigan va sindiradigan yorug'lik muhiti (equirect, sqrt(rang/8)) → public/ui/3d/osmon-{kun,tun}.webp
# Yo'nalishlar kamera bo'yicha: x o'ng, y tepa, z kameraga. Markaz (u=.5) — kameradan uzoqqa. Yorug'liklar koz.py dagidek.
import numpy as np
from PIL import Image
W,H=512,256; O=__import__('os').path.abspath(__file__+'/../../../../public/ui/3d')+'/'
lin=lambda c:(lambda c:np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4))(np.asarray(c,float)/255)
v,u=np.mgrid[0:H,0:W]; lo=((u+.5)/W-.5)*2*np.pi; la=(.5-(v+.5)/H)*np.pi; d=np.stack([np.sin(lo)*np.cos(la),np.sin(la),-np.cos(lo)*np.cos(la)],-1)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def ramp(t,R):
    t=np.clip(t,0,1); q=np.array([r[0] for r in R]); c=np.array([lin(r[1]) for r in R]); return np.stack([np.interp(t,q,c[:,i]) for i in range(3)],-1)
def box(w,h,P,col,s,soft=.12):
    P=np.array(P,float); L=np.linalg.norm(P); n=P/L; r=np.cross((0,1,0),-n); r/=np.linalg.norm(r); up=np.cross(-n,r); c=d@n; q=d*(L/np.maximum(c,1e-3))[...,None]-P; a=1-ss(w/2-soft,w/2+soft,np.abs(q@r)); b=1-ss(h/2-soft,h/2+soft,np.abs(q@up)); return (a*b*(c>.05))[...,None]*lin(col)*s
for m,day in (('kun',1),('tun',0)):
    R=[(0,(96,88,220)),(.30,(120,116,240)),(.46,(178,180,252)),(.53,(240,245,255)),(.62,(130,216,250)),(.78,(140,152,250)),(1,(246,250,255))] if day else [(0,(16,14,66)),(.34,(34,30,128)),(.47,(84,74,226)),(.53,(160,232,255)),(.62,(36,128,214)),(.80,(44,44,160)),(1,(132,142,232))]
    im=ramp(d[...,1]*.5+.5,R)*(1 if day else 1.1)
    p=d*(2.2/np.maximum(-d[...,2],1e-3))[...,None]; X,Y=np.clip(p[...,0]/3.04+.5,-1,2),np.clip(p[...,1]/3.04+.5,-1,2); g=lambda cx,cy,s:np.exp(-(((X-cx)/s)**2+((Y-cy)/s)**2))[...,None]
    bg=np.ones((H,W,3))*lin((214,226,255) if day else (74,86,178)); L3=(((74,226,214),g(.08,.85,.46)),((70,170,255),g(.12,.25,.48)),((128,104,255),g(.95,.72,.48)),((206,150,255),g(.8,.08,.42))) if day else (((70,214,226),g(.08,.85,.46)),((92,164,255),g(.12,.25,.48)),((146,126,255),g(.95,.72,.48)),((190,132,248),g(.8,.08,.42)))
    for c,k in L3: bg=bg*(1-k*.9)+lin(c)*k*.9
    back=ss(.36,.52,-d[...,2])[...,None]; im=im*(1-back)+bg*back
    for a in ((1.6,5,(-3.6,2.6,2.4),(255,255,255),11),(.5,6,(-4.4,-.6,1.2),(190,240,255),10),(1.1,5,(4.0,.6,1.4),(150,170,255),9),(4.4,.7,(.4,4.3,1.6),(255,255,255),12),(3.6,.8,(.8,-3.8,1.8),(206,150,255),6),(2.2,2.2,(2.4,2.6,4.2),(255,255,255),3.4)): k=box(*a); im=np.maximum(im,k*(1. if day else 1.15))
    e=np.sqrt(np.clip(im/8,0,1)); Image.fromarray((e*255+.5).astype(np.uint8)).save(O+f'osmon-{m}.webp',quality=88,method=6); import os; print(m,os.path.getsize(O+f'osmon-{m}.webp'),im.max().round(1)); Image.fromarray((np.clip(im,0,1)**(1/2.2)*255).astype(np.uint8)).save(f'osmon-{m}.png')
