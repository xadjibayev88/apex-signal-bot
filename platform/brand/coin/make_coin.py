"""APEXTRADER tanga logosining vektor versiyalari (rangli + bitta rangli). python3 make_coin.py"""
P = dict(A=(548, 212), B=(322, 430), C=(372, 470), D=(140, 625), E=(632, 410), F=(660, 402), G=(722, 552), H=(770, 505),
         I=(868, 632), J=(492, 340), K=(520, 470), L=(400, 565), M=(585, 505), N=(655, 610), O=(470, 700), Pp=(290, 600),
         Q=(760, 790), R=(560, 960), S=(370, 880), T=(220, 820), U=(900, 900), V=(120, 900))
F = [('A', 'C', 'J', '#1FAE98'), ('A', 'J', 'K', '#26C08F'), ('A', 'K', 'M', '#33CF78'), ('A', 'M', 'E', '#9CEB45'),
     ('E', 'F', 'M', '#5AD866'), ('F', 'G', 'M', '#18946F'), ('B', 'C', 'Pp', '#1F9F92'), ('B', 'Pp', 'D', '#167069'),
     ('C', 'L', 'Pp', '#0E5049'), ('C', 'K', 'L', '#125E54'), ('J', 'C', 'K', '#167D6E'), ('K', 'M', 'N', '#0D4A42'),
     ('M', 'G', 'N', '#167A64'), ('G', 'H', 'N', '#25AE85'), ('H', 'I', 'Q', '#1A8E74'), ('H', 'Q', 'N', '#0F5A4C'),
     ('G', 'I', 'H', '#45CF9C'), ('L', 'K', 'O', '#0A3631'), ('K', 'N', 'O', '#082C28'), ('O', 'N', 'R', '#061F1C'),
     ('N', 'Q', 'R', '#072522'), ('Q', 'I', 'U', '#0A3A33'), ('Q', 'U', 'R', '#051A17'), ('L', 'O', 'S', '#061B18'),
     ('Pp', 'L', 'S', '#092C27'), ('D', 'Pp', 'T', '#0B3631'), ('Pp', 'S', 'T', '#051512'), ('D', 'T', 'V', '#072420'),
     ('T', 'S', 'R', '#030C0A')]
poly = lambda ks: " ".join(f"{P[k][0]},{P[k][1]}" for k in ks)
facets = "\n".join(f'<polygon points="{poly(f[:3])}" fill="{f[3]}"/>' for f in F)
edges = "\n".join(f'<polygon points="{poly(f[:3])}"/>' for f in F)
sil = poly(['D', 'B', 'C', 'A', 'E', 'F', 'G', 'H', 'I', 'U', 'R', 'V'])
color = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
<defs>
 <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF27A"/><stop offset=".35" stop-color="#FFD60A"/><stop offset=".7" stop-color="#E0A800"/><stop offset="1" stop-color="#FFE45C"/></linearGradient>
 <radialGradient id="disc" cx=".35" cy=".25" r=".9"><stop offset="0" stop-color="#1A1C20"/><stop offset=".55" stop-color="#07080A"/><stop offset="1" stop-color="#020203"/></radialGradient>
 <linearGradient id="gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
 <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#020203" stop-opacity="0"/><stop offset="1" stop-color="#020203" stop-opacity=".95"/></linearGradient>
 <clipPath id="in"><circle cx="512" cy="512" r="400"/></clipPath>
 <filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
</defs>
<circle cx="512" cy="512" r="436" fill="url(#gold)"/>
<circle cx="512" cy="512" r="418" fill="#0A0A0C"/>
<circle cx="512" cy="512" r="410" fill="none" stroke="url(#gold)" stroke-width="4"/>
<circle cx="512" cy="512" r="400" fill="url(#disc)"/>
<g clip-path="url(#in)">
{facets}
<g fill="none" stroke="#ffffff" stroke-opacity=".14" stroke-width="2" stroke-linejoin="round">{edges}</g>
<rect x="0" y="600" width="1024" height="424" fill="url(#fade)"/>
<polyline points="{poly(['A', 'E', 'F', 'G'])}" fill="none" stroke="#C6FF4A" stroke-width="14" stroke-linejoin="round" stroke-linecap="round" filter="url(#glow)" opacity=".85"/>
<polyline points="{poly(['A', 'E', 'F', 'G'])}" fill="none" stroke="#E4FF8A" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/>
<path d="M190 380 A340 340 0 0 1 700 175 A400 400 0 0 0 150 470 Z" fill="url(#gloss)"/>
</g>
</svg>'''
open('apextrader-coin.svg', 'w').write(color)

# bitta rangli: gravyura, kashta, muhr, emal znachok konturi uchun. Pastki qirralar olib tashlangan (mayda chiziqlar kesilmasin).
TOP = [f for f in F if not set(f[:3]) & {'R', 'S', 'T', 'U', 'V', 'O', 'Q'}]
cuts = "\n".join(f'<polygon points="{poly(f[:3])}"/>' for f in TOP)
base = poly(['D', 'B', 'C', 'A', 'E', 'F', 'G', 'H', 'I'])


def mono(fg, bg):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
<circle cx="512" cy="512" r="440" fill="{fg}"/><circle cx="512" cy="512" r="410" fill="{bg}"/>
<circle cx="512" cy="512" r="392" fill="none" stroke="{fg}" stroke-width="6"/>
<polygon points="{base}" fill="{fg}"/>
<g fill="none" stroke="{bg}" stroke-width="8" stroke-linejoin="round">{cuts}</g>
<rect x="140" y="626" width="728" height="10" fill="{bg}"/>
</svg>'''


open('apextrader-coin-mono-gold.svg', 'w').write(mono('#FFD60A', '#0A0A0C'))
open('apextrader-coin-mono-black.svg', 'w').write(mono('#0A0A0C', '#FFFFFF'))
print('ok')
