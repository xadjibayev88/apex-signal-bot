D='''<linearGradient id="a1" x1="80" y1="412" x2="290" y2="100" gradientUnits="userSpaceOnUse"><stop stop-color="#12D6E8"/><stop offset=".55" stop-color="#3B82FF"/><stop offset="1" stop-color="#7A5CFF"/></linearGradient>
<linearGradient id="a2" x1="240" y1="100" x2="420" y2="412" gradientUnits="userSpaceOnUse"><stop stop-color="#B58BFF"/><stop offset=".5" stop-color="#8B3DFF"/><stop offset="1" stop-color="#F03EC8"/></linearGradient>
<linearGradient id="a3" x1="256" y1="290" x2="256" y2="412" gradientUnits="userSpaceOnUse"><stop stop-color="#FFFFFF"/><stop offset="1" stop-color="#8FF3FF"/></linearGradient>
<linearGradient id="a4" x1="200" y1="0" x2="330" y2="0" gradientUnits="userSpaceOnUse"><stop stop-color="#1B0E5C" stop-opacity=".55"/><stop offset="1" stop-color="#1B0E5C" stop-opacity="0"/></linearGradient>
<linearGradient id="r" x1="90" y1="420" x2="430" y2="110" gradientUnits="userSpaceOnUse"><stop stop-color="#12D6E8"/><stop offset=".5" stop-color="#5B6BFF"/><stop offset="1" stop-color="#F03EC8"/></linearGradient>'''
A='''<path d="M212 118Q217 104 232 104H280Q295 104 300 118L304 128L176 398Q169 412 153 412H98Q78 412 86 394Z" fill="url(#a1)"/>
<path d="M232 104H280Q295 104 301 117L426 394Q434 412 414 412H359Q343 412 336 398L209 124Q216 104 232 104Z" fill="url(#a2)"/>
<path d="M209 124L336 398Q343 412 359 412H352Q336 412 329 398L252 232Z" fill="#fff" opacity=".28"/>
<path d="M247 300Q256 284 265 300L311 396Q318 412 301 412H211Q194 412 201 396Z" fill="url(#a3)"/>'''
bars=[(96,330),(162,232),(228,112),(294,232),(360,330)]
col=[("#12D6E8","#2AA8FF"),("#2AA8FF","#4F7BFF"),("#7A5CFF","#B58BFF"),("#8B3DFF","#C04BFF"),("#D13BE6","#FF5FB8")]
B='';BD=''
for i,((x,y),(c,d)) in enumerate(zip(bars,col)):
    BD+=f'<linearGradient id="b{i}" x1="0" y1="412" x2="0" y2="{y}" gradientUnits="userSpaceOnUse"><stop stop-color="{c}"/><stop offset="1" stop-color="{d}"/></linearGradient>'
    w=56; k=46
    if i<2: p=f'M{x} {y+k}L{x+w} {y-0}V400Q{x+w} 412 {x+w-12} 412H{x+12}Q{x} 412 {x} 400Z'
    elif i>2: p=f'M{x} {y}L{x+w} {y+k}V400Q{x+w} 412 {x+w-12} 412H{x+12}Q{x} 412 {x} 400Z'
    else: p=f'M{x} {y+24}L{x+w/2} {y-14}L{x+w} {y+24}V400Q{x+w} 412 {x+w-12} 412H{x+12}Q{x} 412 {x} 400Z'
    B+=f'<path d="{p}" fill="url(#b{i})"/>'
C='''<path d="M196 131A146 146 0 1 0 316 131" fill="none" stroke="url(#r)" stroke-width="42" stroke-linecap="round"/>
<path d="M170 338L256 104L342 338" fill="none" stroke="#fff" stroke-width="46" stroke-linecap="round" stroke-linejoin="round"/>
<circle cx="256" cy="310" r="25" fill="#5CF0FF"/>'''
BG='<linearGradient id="bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse"><stop stop-color="#241A86"/><stop offset=".55" stop-color="#120D4A"/><stop offset="1" stop-color="#0A0730"/></linearGradient><radialGradient id="gl" cx=".5" cy=".12" r=".75"><stop stop-color="#7C6BFF" stop-opacity=".6"/><stop offset="1" stop-color="#7C6BFF" stop-opacity="0"/></radialGradient>'
M={'A':(D,A),'B':(BD,B),'C':(D,C)}
def svg(k,bg=True,rx=116):
    d,m=M[k]; b=f'<rect width="512" height="512" rx="{rx}" fill="url(#bg)"/><rect width="512" height="512" rx="{rx}" fill="url(#gl)"/>' if bg else ''
    s=.86 if bg else 1
    t=f'translate(256 256) scale({s}) translate(-256 -258)'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>{d}{BG if bg else ""}</defs>{b}<g transform="{t}">{m}</g></svg>'
if __name__=='__main__':
    import base64
    u=lambda s:'data:image/svg+xml;base64,'+base64.b64encode(s.encode()).decode()
    names={'A':'Cho‘qqi','B':'Shamlar','C':'Orbita'}
    font=base64.b64encode(open('/home/user/apex-platform/platform/web/node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2','rb').read()).decode()
    rows=''
    for k in 'ABC':
        i=u(svg(k)); m=u(svg(k,False))
        rows+=f'<section><h2>{k}. {names[k]}</h2><div class=r><img src="{i}" width=230><div class=l><div class="w d"><img src="{m}"><span>Apexory</span></div><div class="w w2"><img src="{m}"><span>Apexory</span></div></div><div class=s><img src="{i}" width=96><img src="{i}" width=56><img src="{i}" width=32><img class=c src="{u(svg(k,rx=0))}" width=96></div></div></section>'
    open('sheet.html','w').write(f'<meta charset=utf-8><style>@font-face{{font-family:G;src:url(data:font/woff2;base64,{font});font-weight:100 900}}body{{margin:0;padding:36px;width:1008px;font-family:G;background:#EEF0FA;color:#120D4A}}h2{{margin:0 0 14px;font-size:24px}}section{{margin-bottom:34px}}.r{{display:flex;gap:28px;align-items:center}}.l{{flex:1;display:grid;gap:14px}}.w{{display:flex;align-items:center;gap:14px;height:108px;border-radius:24px;padding:0 24px;font-size:58px;font-weight:700;letter-spacing:-.045em}}.w img{{width:84px}}.d{{background:#0B0833;color:#fff}}.w2{{background:#fff}}.s{{display:grid;grid-template-columns:96px 96px;gap:14px;justify-items:center;align-items:center}}.c{{border-radius:50%}}</style>{rows}')
