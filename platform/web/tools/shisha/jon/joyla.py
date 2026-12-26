# joyla.py — *.rig.npz → public/ui/3d/<nom>.bin (delta + bayt tekisliklari) va src/ui/beastRig.ts (bo'g'imlar, buyum qismlarining joyi). O'qish: src/ui/beastPaint.ts `unpack`.
import numpy as np, gzip, hashlib, os
HERE=os.path.dirname(os.path.abspath(__file__))+'/'; W=os.path.abspath(HERE+'../../..')+'/'; Q=2047; out={}; seats={}; V=hashlib.md5()
def order(f,nv):  # uchburchaklarni qo'shnilik bo'yicha ketma-ket teradi: fayl kichrayadi, video karta tez chizadi
    by=[[] for _ in range(nv)]
    for i,t in enumerate(f):
        for v in t: by[v].append(i)
    done=np.zeros(len(f),bool); live=np.array([len(b) for b in by]); cache=[]; res=[]; nxt=0
    while len(res)<len(f):
        best,bs=-1,-1e9
        for k,v in enumerate(reversed(cache[-24:])):
            for i in by[v]:
                if not done[i]:
                    s=sum((.75 if a in cache[-3:] else (24-min(24,cache[::-1].index(a)))/24 if a in cache else 0)+2/np.sqrt(live[a]) for a in f[i])
                    if s>bs: best,bs=i,s
            if k>5 and best>=0: break
        if best<0:
            while done[nxt]: nxt+=1
            best=nxt
        done[best]=True; res.append(f[best])
        for a in f[best]:
            live[a]-=1
            if a in cache: cache.remove(a)
            cache.append(a)
        cache=cache[-32:]
    return np.array(res)
THINGS=(('tanga','coin'),('qalqon','shield'),('shamlar','candles'),('strelka','arrow'),('olmos','gem'),('dasta','stack'),('vilka','plug'),
  ('token','token'),('signal','signal'),('suhbat','talk'),('halqa','halo'),('kalit','key'),('qulf','lock'),('gildirak','gears'),('yulduz','star'),('chaqmoq','bolt'))
for n,k in (('buqa','bull'),('ayiq','bear'),('raketa','rocket'),*THINGS):
    D=np.load(HERE+n+'.rig.npz'); v,nr,f,w=D['v'].astype(float),D['n'].astype(float),order(D['f'],len(D['v'])),np.pad(D['w'],((0,0),(0,max(0,3-D['w'].shape[1])))); seen={}
    for t in f:
        for a in t: seen.setdefault(int(a),len(seen))
    od=np.array(list(seen)); mp=np.zeros(len(v),int); mp[od]=np.arange(len(od)); f=mp[f]; v,nr,w=v[od],nr[od],w[od]
    p=np.round(np.clip(v,-1,1)*Q).astype(int); dp=np.diff(p,axis=0,prepend=0); zz=lambda a:np.where(a>=0,2*a,-2*a-1).astype(np.uint16)
    o=nr[:,:2]/np.abs(nr).sum(1)[:,None]; m=nr[:,2]<0; s=np.where(o>=0,1,-1); o[m]=((1-np.abs(o[:,::-1]))*s)[m]; o=(np.round(o*127).astype(int)+128).astype(np.uint8)
    top=np.argsort(-w,axis=1)[:,:3]; tw=np.take_along_axis(w,top,1); tw/=tw.sum(1,keepdims=True); q=np.round(tw*64).astype(int); q[:,0]=64-q[:,1]-q[:,2]; top=np.where(q>0,top,0)
    hw=0; ix=[]
    for a in f.ravel(): ix.append(hw-a); hw=max(hw,a+1)
    ix=np.array(ix,np.uint16); pl=lambda a:np.r_[a&255,a>>8].astype(np.uint8)
    raw=np.concatenate([np.array([len(v),len(f)*3],np.uint16).view(np.uint8)]+[pl(zz(dp[:,i])) for i in range(3)]+[o[:,0],o[:,1]]+[top[:,i].astype(np.uint8) for i in range(3)]+[q[:,1].astype(np.uint8),q[:,2].astype(np.uint8)]+[pl(ix)]).tobytes()
    open(W+f'public/ui/3d/{k}.bin','wb').write(raw); V.update(raw); print(k,len(v),len(f),'xom',len(raw),'gzip',len(gzip.compress(raw,6)))
    if 'names' in D: out[k]={str(b):[[round(float(x),3) for x in h],[round(float(x),3) for x in t]] for b,h,t in zip(D['names'],D['head'],D['tail'])}
    if 'seat' in D: seats[k]=[[round(float(x),4)+0. for x in m.ravel()] for m in D['seat']]
ts="// Buqa va ayiq suyaklari (tools/shisha/jon/joyla.py yozadi, qo'lda o'zgartirilmaydi). Koordinata: x yon, y orqaga, z tepaga.\n// tos — chanoq, kokrak, boyin, bosh; o, p — old oyoqlar, q, r — orqa oyoqlar (0 son, 1 boldir, 2 tuyoq); d — dum.\nexport type Vec = readonly [number, number, number];\nexport type Bones = Readonly<Record<string, readonly [Vec, Vec]>>;\nexport type BeastKind = 'bull' | 'bear';\nexport type ThingKind = "+" | ".join(f"'{k}'" for _,k in THINGS)+";\n\nexport const RIGS: Readonly<Record<BeastKind, Bones>> = {\n"
for m in ('kun','tun'): V.update(open(W+f'public/ui/3d/osmon-{m}.webp','rb').read())
ts=ts.replace("export const RIGS",f"/** Model va yorug'lik fayllari versiyasi: o'zgarsa telefondagi eski nusxa ishlatilmaydi. */\nexport const MODEL_V = '{V.hexdigest()[:8]}';\n\nexport const RIGS")
for k,b in out.items(): ts+=f"  {k}: {{\n"+''.join(f"    {x}: [[{', '.join(map(str,h))}], [{', '.join(map(str,t))}]],\n" for x,(h,t) in b.items())+"  },\n"
ts+="};\n\n/** Buyum qismlari, har suyakka bittadan: burilish 3×3 (modeldan buyumga), qism markazi x y z, modelda rang o'qidagi (y) o'rni. */\nexport const SEATS: Readonly<Record<ThingKind, readonly (readonly number[])[]>> = {\n"
for k,m in seats.items(): ts+=f"  {k}: ["+', '.join('['+', '.join(f'{x:g}' for x in a)+']' for a in m)+"],\n"
open(W+'src/ui/beastRig.ts','w').write(ts+"};\n")
