# Generates the south-coast route chart SVG (approximate geography traced from the
# original route maps). Output: tools/route-chart.svg (run from site/)
SX, SY = -60, -590
def P(pts): return [(x+SX, y+SY) for x, y in pts]
def smooth(pts, closed=False, t=0.18):
    n=len(pts); d=f"M{pts[0][0]:.1f},{pts[0][1]:.1f}"
    for i in range(n-1 if not closed else n):
        p0=pts[i-1] if (i>0 or closed) else pts[i]; p1=pts[i]; p2=pts[(i+1)%n]; p3=pts[(i+2)%n] if (i+2<n or closed) else p2
        c1=(p1[0]+(p2[0]-p0[0])*t, p1[1]+(p2[1]-p0[1])*t); c2=(p2[0]-(p3[0]-p1[0])*t, p2[1]-(p3[1]-p1[1])*t)
        d+=f" C{c1[0]:.1f},{c1[1]:.1f} {c2[0]:.1f},{c2[1]:.1f} {p2[0]:.1f},{p2[1]:.1f}"
    return d+(" Z" if closed else "")
coast=P([(462,560),(450,650),(455,700),(446,745),(452,790),(440,835),(424,872),(410,895),(400,915),(386,926),(372,932),(358,946),(349,968),(352,988),(370,997),(392,993),(410,1000),(428,1016),(470,1028),(520,1036),(570,1042),(620,1058),(670,1072),(720,1086),(760,1098),(792,1100),(830,1084),(880,1062),(940,1036),(990,1010),(1030,985),(1065,962),(1092,944),(1108,922),(1120,898),(1136,870),(1152,844),(1176,814),(1205,780),(1232,745),(1250,712),(1262,680),(1268,640),(1266,560)])
land=smooth(coast)+f" L{1266+SX},{540+SY} L{462+SX},{540+SY} Z"
reef=smooth(P([(392,930),(345,945),(330,975),(336,1006),(372,1018),(420,1036),(470,1046),(560,1060),(660,1092),(720,1104),(780,1116),(840,1100),(940,1056),(1000,1030),(1062,995),(1110,955),(1150,890)]))
segs=[
 P([(418,905),(392,932),(345,958),(328,1004),(346,1040),(398,1034),(446,1024)]),
 P([(446,1024),(515,1056),(585,1066),(655,1090)]),
 P([(655,1090),(722,1112),(768,1122)]),
 P([(768,1122),(850,1108),(960,1064),(1062,1000),(1094,1004),(1132,936),(1166,884),(1228,800),(1262,750)]),
]
wps=[ # name, x, y, tier, label-dx, label-dy, anchor, key
 ("La Prairie",418,905,0,-16,-6,"end","base"),
 ("Underwater waterfall",328,1012,0,-14,7,"end","key"),
 ("Îlot Fourneau",398,1034,0,0,30,"middle",""),
 ("Le Morne Village",446,1024,0,None,0,"",""),
 ("Maconde",515,1056,1,None,0,"",""),
 ("Bel Ombre",585,1066,1,0,30,"middle",""),
 ("Rivière des Galets",655,1090,1,None,0,"",""),
 ("Souillac",722,1112,2,-6,32,"end",""),
 ("Gris Gris",768,1122,2,14,30,"start",""),
 ("Île des Deux Cocos",1094,1004,3,30,82,"end",""),
 ("Blue Bay Marine Park",1062,1000,3,None,0,"",""),
 ("Grand Port",1132,936,3,16,6,"start",""),
 ("Île au Phare",1166,884,3,None,0,"",""),
 ("To Île aux Cerfs",1262,750,3,-70,52,"end","land"),
]
o=['<svg viewBox="0 70 1250 570" role="img" aria-labelledby="chart-title chart-desc" xmlns="http://www.w3.org/2000/svg">',
 '<title id="chart-title">Seaplane routes along the south coast of Mauritius</title>',
 '<desc id="chart-desc">All routes start at La Prairie and fly over the underwater waterfall off Le Morne. Longer flights continue east along the south coast.</desc>',
 f'<path class="land" d="{land}"/>',
 f'<path class="reef" d="{reef}"/>',
 f'<g class="wp land-label" transform="translate({408+SX},{958+SY})"><path d="M-8,6 L0,-8 L8,6 Z" fill="#7a8f7a"/><text x="14" y="5">Le Morne Brabant</text></g>',
 f'<text class="scale" x="{1280+SX}" y="{1210+SY}" text-anchor="end">Approximate routes · subject to wind</text>']
for i,s in enumerate(segs):
    d=smooth(s)
    o.append(f'<path class="seg-ghost" d="{d}"/>')
    o.append(f'<path class="seg" data-tier="{i}" d="{d}"/>')
for n,x,y,t,dx,dy,a,k in wps:
    x+=SX; y+=SY; cls="wp"+(" key" if k=="key" else "")+(" base" if k=="base" else "")+(" land-label" if k=="land" else "")
    r=9 if k=="base" else (7 if k=="key" else 5)
    txt=f'<text x="{dx}" y="{dy}" text-anchor="{a}">{n}</text>' if dx is not None else f'<title>{n}</title>'
    o.append(f'<g class="{cls}" data-tier="{t}" transform="translate({x},{y})"><circle r="{r}"/>{txt}</g>')
o.append('</svg>')
import os; pass
open('tools/route-chart.svg','w').write("\n".join(o)); print("ok")
