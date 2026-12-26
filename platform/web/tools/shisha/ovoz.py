# Ilova tovushlari: egasining 3 fayli, videodagi bosishga eng yaqin toza tovush va Pixabay to'plamidagi yengil tovushlar.
# Hammasi bitta ohangda (Do-diyez major): ohangli tovushlar oz-moz tezlashtirib/sekinlashtirib shu ohangga keltiriladi.
import numpy as np, subprocess, os, scipy.signal as ss, scipy.io.wavfile as wf
SR=44100; O='/home/user/apex-platform/platform/web/public/sfx/ui/'; T='/tmp/claude-0/ovoz/tayyor/'; os.makedirs(T,exist_ok=True)
def load(f):
    r=subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout; return np.frombuffer(r,np.float32).astype(np.float64)
def f0(x):
    n=min(len(x),int(.12*SR)); Y=np.abs(np.fft.rfft(x[:n]*np.hanning(n),1<<16)); f=np.fft.rfftfreq(1<<16,1/SR); Y[f<90]=0; return f[np.argmax(Y)]
def cut(x,ms,pre=2,fade=None,start=None):
    e=np.abs(x)/np.abs(x).max(); i=(int(start*SR) if start is not None else np.argmax(e>.06)); i=max(0,i-int(pre*SR/1000)); y=x[i:i+int(ms*SR/1000)].copy(); a=int(.0015*SR); y[:a]*=np.linspace(0,1,a); b=int((fade or ms*.4)*SR/1000); b=min(b,len(y)); y[-b:]*=np.cos(np.linspace(0,np.pi/2,b))**2; return y
def rate(x,k): return ss.resample(x,max(8,int(len(x)/k)))
def flt(x,kind,hz,o=2): return ss.sosfiltfilt(ss.butter(o,hz,kind,fs=SR,output='sos'),x)
def loud(x,db):  # qisqa tovushlar uchun: eng baland 30 ms ning RMS darajasi
    w=int(.03*SR); p=np.sqrt(np.convolve(np.pad(x,(w,w))**2,np.ones(w)/w,'same')).max(); y=x*(10**(db/20)/p); m=np.abs(y).max(); return y*(.89/m) if m>.89 else y
def save(n,x):
    x=np.concatenate([x,np.zeros(int(.004*SR))]); wf.write(T+n+'.wav',SR,(np.clip(x,-1,1)*32767).astype(np.int16))
C6s,G5s,F6,G6s,D6s=1108.7,830.6,1396.9,1661.2,1244.5
p=lambda n:load('p/'+n)
melo=load('g-bosish.wav'); neg=load('g-xato.wav'); win=load('g-yutuq.wav'); tick=p('button-202966.mp3')
S={}
def off_of(x):  # ko'tarilgan ohangning teskarisi: pastga tushadi
    y=x[::-1].copy(); n=len(y); t=np.arange(n)/SR; return y*np.minimum(1,t/.002)*np.exp(-t/.045)
R2=lambda x: ss.resample_poly(x,1,2)
conf=p('confirm-tap-394001.mp3'); up=p('47313572-ui-sounds-pack-2-sound-7-358894.mp3'); dn=p('47313572-ui-sounds-pack-2-sound-8-358892.mp3')
S['bosish']=(cut(tick,46,1,30),SR,-23.5)                                          # videodagi bosish: tiniq, 10–17 ms
S['asosiy']=(cut(melo,250,3,140),0,-21.5)                                         # egasining «click melodic tone»
S['tanlov']=(cut(p('ui-sounds-pack-3-7-359721.mp3'),64,2,40),SR,-25.0)
S['klavish']=(cut(p('ui-pop-sound-316482.mp3'),74,2,48),SR,-22.5)
S['bolim']=(cut(p('tiktok_drop_sample_click3_kofi_by_miraclei-360034.mp3'),110,2,60),0,-23.0)
S['yoqish']=(cut(conf,140,2,70),0,-23.0); S['ochirish']=(off_of(cut(rate(conf,.84),150,2,40)),0,-24.0)
S['ochildi']=(cut(up,250,3,110),0,-26.0); S['yopildi']=(cut(dn,240,3,120),0,-27.5)
S['tosh']=(cut(p('immersivecontrol-button-click-sound-463065.mp3'),52,1,38),SR,-22.5)
S['xato']=(cut(neg,460,3,260),0,-18.0); S['yutuq']=(cut(win,820,3,420),0,-17.5)
import glob
def lv(x,sr): w=int(.03*sr); x=np.pad(x,(w,w)); return 20*np.log10(np.sqrt(np.convolve(x**2,np.ones(w)/w,'same')).max()+1e-9)
G=dict(tap=.34,select=.26,tab=.36,on=.36,off=.32,open=.2,close=.18,correct=.6,complete=.65)
for f in sorted(glob.glob(O+'*')):
    n=os.path.basename(f).split('.')[0]
    if n in G: print('eski',n,round(lv(load(f),SR)+20*np.log10(G[n]),1))
tot=0
for k,(x,sr,db) in S.items():
    if not sr: x=R2(x); sr=22050
    x=np.concatenate([x,np.zeros(int(.003*sr))]); w=int(.03*sr); q=np.sqrt(np.convolve(np.pad(x,(w,w))**2,np.ones(w)/w,'same')).max(); y=x/np.abs(x).max()*.89; g=10**(db/20)/(q/np.abs(x).max()*.89)
    wf.write(T+k+'.wav',sr,(y*32767).astype(np.int16)); tot+=os.path.getsize(T+k+'.wav'); print(f'{k:9} {len(y)/sr*1000:4.0f}ms {sr} {os.path.getsize(T+k+".wav"):6} bayt  gain {g:.3f}')
print('jami',tot)
