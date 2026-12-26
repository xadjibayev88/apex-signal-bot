import numpy as np, colorsys, sys
from PIL import Image, ImageDraw
def draw(n):
    D=np.load(f'{n}.rig.npz'); V,F,W,H,T=D['v'].astype(float),D['f'],D['w'],D['head'],D['tail']; k=W.shape[1]; col=np.array([colorsys.hsv_to_rgb((i*.381)%1,.75,1) for i in range(k)]); vc=W@col
    a=np.radians(-48 if n=='buqa' else -58); R=np.array([[np.cos(a),-np.sin(a),0],[np.sin(a),np.cos(a),0],[0,0,1]]); S=560; out=Image.new('RGB',(S*3,S),'white')
    for q,(M,ax) in enumerate(((np.eye(3),(1,2,0,1)),(R,(0,2,1,-1)),(np.eye(3),(0,2,1,-1)))):
        P=V@M.T; h=H@M.T; t=T@M.T; A,B,C=P[F[:,0]],P[F[:,1]],P[F[:,2]]; N=np.cross(B-A,C-A); N/=np.linalg.norm(N,axis=1)[:,None]+1e-9; x,y,d,s=ax; o=np.argsort(((A+B+C)/3)[:,d]*s); g=Image.new('RGB',(S,S),'white'); dr=ImageDraw.Draw(g); sc=lambda p:((p[x]*.94+1)/2*S,(1-(p[y]*.94+1)/2)*S); L=np.clip(N@(np.array([.8,-.2,.55]) if d==0 else np.array([-.4,-.75,.5])),0,1)*.7+.3; c=(vc[F].mean(1)*L[:,None]*255).astype(int)
        for i in o:
            if N[i,d]*s>0: dr.polygon([sc(A[i]),sc(B[i]),sc(C[i])],fill=tuple(c[i]))
        for i in range(k): dr.line((*sc(h[i]),*sc(t[i])),fill='black',width=2); u=sc(h[i]); dr.ellipse((u[0]-3,u[1]-3,u[0]+3,u[1]+3),fill='white',outline='black')
        out.paste(g,(q*S,0))
    return out
a,b=draw('buqa'),draw('ayiq'); s=Image.new('RGB',(a.width,a.height*2)); s.paste(a,(0,0)); s.paste(b,(0,a.height)); s.save('suyak.png')
