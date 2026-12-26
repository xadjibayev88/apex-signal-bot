# art/*.png → ilova uchun kvadrat webp: shakl pastki chetda turadi (karta qirrasiga qo'yish oson)
import sys
from PIL import Image
O='/home/user/apex-platform/platform/web/public/ui/art/'
for n in sys.argv[1:]:
    for m in ('kun','tun'):
        try: im=Image.open(f'/tmp/claude-0/shisha/bl/art/{n}-{m}.png').convert('RGBA')
        except FileNotFoundError: print('hali yo\'q',n,m); continue
        a=im.getchannel('A').point(lambda v:0 if v<10 else v); im.putalpha(a); b=a.point(lambda v:255 if v>40 else 0).getbbox(); im=im.crop(b); w,h=im.size; s=int(max(w,h)*1.02); c=Image.new('RGBA',(s,s),(0,0,0,0)); c.paste(im,((s-w)//2,s-h-int(s*.01)))
        c=c.resize((400,400),Image.LANCZOS); c.save(O+f'{n}-{m}.webp',quality=82,method=6,alpha_quality=88); import os; print(n,m,(w,h),os.path.getsize(O+f'{n}-{m}.webp'))
