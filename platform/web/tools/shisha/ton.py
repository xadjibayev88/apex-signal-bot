# Fon ravshanligini matn o'qilishiga moslash: tunda yorug' chiziqlar, kunda qora chiziqlar yumshatiladi (rang tusi saqlanadi)
import numpy as np, sys
from PIL import Image
O='/home/user/apex-platform/platform/web/public/ui/'
lin=lambda c: np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); inv=lambda c: np.where(c<=.0031308,c*12.92,1.055*np.clip(c,0,None)**(1/2.4)-.055)
# F-*.png — telefon (fon.py variant 7), W-*.png — kompyuter (variant 9)
for src,name in (('F','fon'),('W','fon-keng')):
  for m in ('kun','tun'):
    a=lin(np.asarray(Image.open(f'/tmp/claude-0/shisha/bl/out/{src}-{m}.png').convert('RGB')).astype(float)/255); L=(a*[.2126,.7152,.0722]).sum(-1); print(name,m,'oldin',np.percentile(L,[1,10,50,90,99]).round(3))
    if m=='tun':
        k,cap=.045,.118; T=np.where(L<k,L,k+(cap-k)*(1-np.exp(-(L-k)/(cap-k)))); b=a*(T/np.maximum(L,1e-4))[...,None]
        # juda yorug' nuqtalar butunlay o'chib qolmasin: ingichka jilo chiziqlari biroz saqlanadi
        b=b+np.clip(a-.75,0,None)*.35
    else:
        k,fl=.70,.50; T=np.where(L>k,L,k-(k-fl)*(1-np.exp(-(k-L)/(k-fl)))); w=((T-L)/np.maximum(1-L,1e-3))[...,None]; b=a*(1-w)+w   # oqqa qarab aralashtirish: tus o'zgarmaydi
    L2=(b*[.2126,.7152,.0722]).sum(-1); print('  keyin',np.percentile(L2,[1,10,50,90,99]).round(3))
    Image.fromarray((inv(np.clip(b,0,1))*255+.5).astype('uint8')).save(O+f'{name}-{m}.webp',quality=80,method=6)
