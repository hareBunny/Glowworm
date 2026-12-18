"""Rebuild the original seaside pixel artwork with Pillow."""
from pathlib import Path
from math import sin
from random import Random
from PIL import Image, ImageDraw

out = Path(__file__).resolve().parents[1] / 'apps/web/public'
out.mkdir(parents=True, exist_ok=True)
rng = Random(54)
r, pick = rng.randint, rng.choice
W, H = 800, 200

def start(w=W, h=H):
    global img, d
    img = Image.new('RGBA', (w,h))
    d = ImageDraw.Draw(img)

def rect(x,y,w,h,c):
    d.rectangle((x,y,x+w-1,y+h-1), '#'+c)

def oval(x,y,a,b,c):
    d.ellipse((x-a,y-b,x+a,y+b),'#'+c)

def poly(points,c):
    d.polygon(points,'#'+c)

def line(points,c,w=1):
    d.line(points,'#'+c,w)

def fade(y0,y1,top,bottom):
    for y in range(y0,y1):
        col = tuple(round(a+(b-a)*(y-y0)/(y1-y0)) for a,b in zip(bytes.fromhex(top), bytes.fromhex(bottom)))
        d.line((0,y,W,y), col)

start()
fade(0,135,'64b4ff','e2faff')
fade(135,H,'459cec','74edee')
for _ in range(670):
    x,y=r(0,W),r(135,198)
    rect(x,y,r(2,19),1,pick(['83e6ff','8cdffe','58bdfa','c3f8ff','68cef5']))
img.save(out/'sky.png')

start()
def cloud(x,y,s):
    lobes=[(x,y,s)]
    for side in [-1,1]:
        q=x
        a=s
        for _ in range(6):
            q+=int(side*a*.93)
            a=int(a*r(52,89)/100)
            lobes.append((q,y+r(-a,a)//3,a))
    for q,v,a in lobes:
        oval(q,v,a+3,a,'fffef4')
        for _ in range(9):
            oval(q+r(-a,a),v+r(-a,0),a//3,a//3,'fffef4')
    for i,(q,v,a) in enumerate(lobes):
        oval(q+a//3,v+a//3,a,max(1,a*2//3),'def4ff')
        oval(q+a//2,v+a//2,a*4//5,max(1,a//2),'c1e5ff')
        for _ in range(3):
            oval(q+r(-a,a),v+r(0,a//2),a//4,a//5,'def4ff')
        rect(q-a*2,v+a//2,a*4+1,2,'def4ff')
for args in [(4,58,53),(95,66,25),(148,80,17),(190,90,10),(791,36,41),(718,64,37),(647,86,22),(605,99,9),(255,17,6),(540,27,5),(173,37,4),(672,22,6)]:
    cloud(*args)
for _ in range(35):
    x,y=r(0,800),r(0,95)
    if abs(x-400)>140:
        rect(x,y,r(3,26),1,'ebfcff')
for x in range(0,850,40):
    cloud(x,128,r(9,17))
d.rectangle((0,135,W,H),(0,0,0,0))
img.save(out/'clouds.png')

start()
for side in [1,-1]:
    for distance,base,color,light in [(5,73,'79bada','90cfdf'),(4,92,'4ba4c4','6cc9c5'),(3,109,'277fad','47b3af')]:
        for i in range(270):
            x=i if side==1 else W-i-1
            y=int(base+i/distance+sin(i/14+base)*5+sin(i/7)*2+r(-1,1))
            if y<136:
                rect(x,y,1,138-y,color)
                rect(x,y,1,r(1,6),light)
    for _ in range(130):
        x=r(0,148)
        y=r(109+x//7,135)
        rect(x if side==1 else W-x,y,r(1,5),r(1,4),pick(['ebfafa','88cfec','478fbe']))
for x,y,s in [(191,144,10),(635,151,15),(584,141,7),(138,152,6)]:
    rect(x-s//2,y,s,2,'3568a0')
    poly([(x,y-2),(x,y-s),(x-s//2,y-2)],'fffef7')
    poly([(x+2,y-2),(x+2,y-s+3),(x+s//3+1,y-2)],'e1f5ff')
    rect(x-s,y+3,s*2,1,'ffffff')

def house(x,y,w,h):
    rect(x,y,w,h,'fff0cf')
    rect(x+w*2//3,y,w//3,h,'c8b7b7')
    rect(x,y,w,3,'dfb7a5')
    poly([(x-3,y),(x+4,y-7),(x+w-4,y-7),(x+w+3,y)],'a75852')
    poly([(x-3,y-2),(x+4,y-8),(x+w-5,y-8),(x+w-10,y-2)],pick(['f78d58','ef7950','419bc6']))
    for i in range(x+2,x+w-4,6):
        rect(i,y+4,4,5,'426a91')
        rect(i,y+5,3,1,'8ed8e8')
for i in range(38):
    x=r(-5,138)
    house(x,r(124,146)+x//8,r(11,24),21)
for i in range(18):
    house(r(705,800),r(133,155),r(14,25),20)
# Sunlit lighthouse on the headland.
x=113
poly([(x-8,137),(x-4,86),(x+5,86),(x+9,137)],'fffbe5')
poly([(x+3,137),(x+2,86),(x+5,86),(x+9,137)],'a2c5db')
for y in [97,118]:
    rect(x-5,y,12,7,'f46d52')
    rect(x+3,y,4,7,'ca4653')
for y in [91,110,129]:
    rect(x-2,y,2,4,'39658a')
rect(x-7,84,15,4,'39527a')
rect(x-5,76,11,8,'35486c')
rect(x-3,77,7,6,'ffcb61')
rect(x,77,1,6,'fffccd')
poly([(x-7,76),(x,69),(x+7,76)],'ee5147')
rect(x,65,1,6,'35486c')
house(95,134,17,12)

def bush(x,y,s,palette):
    for i,col in enumerate(palette):
        for _ in range(38):
            a=r(-s,s)
            b=r(-s//2,s//2)-i*s//5+abs(a)//3
            oval(x+a,y+b,r(1,s//3+1),r(1,s//4+1),col)
for i in range(90):
    x=r(0,W)
    bush(x,184-min(39,int((abs(x-400)/400)**5*53)),r(7,18),['186883','268e85','55ba72','a9dc4a'])
img.save(out/'coast.png')

start()
# Telegraph lines
for start_y,mid_y,end_y in [(13,38,-32),(23,43,-23),(36,56,-28),(37,57,-18),(59,76,-38)]:
    line([(x,int(start_y+(mid_y-start_y)*x/58+7*sin(x/58*3.14))) for x in range(59)],'354772')
    line([(x,int(mid_y+(end_y-mid_y)*(x-58)/192+24*sin((x-58)/192*3.14))) for x in range(58,251)],'354772')
rect(55,30,6,150,'303e62')
rect(55,32,2,136,'906765')
rect(57,32,1,138,'eeaa71')
for y,w in [(42,16),(55,12),(74,10)]:
    rect(58-w,y,2*w,3,'344165')
    line([(58-w+2,y+3),(58,y+11),(58+w-2,y+3)],'3c476a',2)
    for i in [60-w,54+w]:
        rect(i,y-5,3,6,'314566')
        rect(i-1,y-4,5,1,'6980a2')
rect(61,62,6,11,'526385')
rect(61,62,2,10,'94b1c7')
for x,y in [(181,48),(195,41),(168,43),(597,55),(615,43),(633,47)]:
    line([(x-5,y-2),(x-2,y-2),(x,y),(x+3,y-3),(x+5,y-3)],'355387')
# Rail
for y in [165,181]:
    rect(0,y,W,6,'3f5174')
    rect(0,y,W,3,'a07965')
    rect(0,y,W,1,'ffe9b0')
for x in range(12,W,48):
    rect(x,161,7,38,'364366')
    rect(x,160,6,20,'976458')
    rect(x,160,3,20,'df925a')
    rect(x,160,6,2,'ffe0a1')
# Grassy foreground
for x in range(W):
    y=int(184-30*(abs(x-395)/410)**5+4*sin(x/16))
    rect(x,y,1,55,'155a61')
    rect(x,y-r(1,5),1,r(9,21),'268061')
for _ in range(190):
    x=r(0,799)
    bush(x,int(196-34*(abs(x-395)/400)**5+3*sin(x//19)),r(5,14),['105464','147363','3eab52','86d741'])
for _ in range(285):
    x=r(1,799)
    y=r(int(181-26*(abs(x-400)/400)**5),206)
    line([(x+2,y+7),(x,y)],'8acb49',1)
    c=pick(['ffffff','fff9e5','ffbe26','ffdd3b','ff8f77'])
    for a,b in [(0,1),(0,-1),(1,0),(-1,0)]:
        oval(x+a,y+b,1,1,c)
    rect(x,y,1,2,'ff9216')
img.save(out/'grass.png')

start(100,100)
ink='482e39'
fur='fff9e7'
orange='ffaf41'
shadow='f5ccb1'
def stroke(points,c,weight=2):
    poly(points,c)
    line(points+[points[0]],ink,weight)
line([(57,83),(71,86),(83,82),(88,72),(94,73)],ink,11)
line([(57,83),(71,86),(83,82),(88,72),(94,73)],orange,7)
line([(78,80),(81,86)],'d56a28',3)
oval(92,73,5,5,ink)
oval(92,73,3,3,fur)
stroke([(29,48),(55,46),(69,69),(70,82),(65,91),(25,91),(20,85),(22,69)],fur)
poly([(49,52),(55,49),(68,71),(68,82),(65,86),(53,86),(57,72)],orange)
for x in [22,39,57]:
    oval(x,89,8,5,ink)
    oval(x,89,6,3,fur)
line([(32,73),(32,87)],ink,2)
stroke([(54,52),(70,51),(83,46),(96,48),(88,53),(95,57),(83,55),(69,60),(55,59)],'17b99e')
stroke([(20,46),(61,46),(61,55),(40,65),(24,60),(19,54)],'0aa797')
line([(22,54),(38,59),(56,53)],'63f3ca',3)
oval(32,61,5,5,ink)
oval(32,61,3,3,'ffca24')
stroke([(11,29),(12,8),(15,4),(20,5),(31,15),(45,14),(59,3),(63,4),(65,8),(65,30),(69,37),(68,45),(62,51),(52,55),(22,55),(12,51),(6,44),(6,36)],fur)
poly([(13,26),(14,8),(17,5),(29,16),(35,16),(25,25)],orange)
poly([(39,16),(46,16),(61,5),(63,8),(64,30),(55,28),(48,25)],orange)
poly([(16,21),(17,11),(24,18)],'ff9381')
poly([(54,17),(61,10),(61,21)],'ff9381')
line([(11,47),(22,52),(53,52),(64,47)],shadow,3)
for x in [20,43]:
    oval(x,34,2,4,ink)
    rect(x-1,32,2,2,'ffffff')
for x in [13,51]:
    oval(x,41,5,2,'ff9f83')
line([(26,40),(28,42),(31,40),(34,42),(37,40)],ink,2)
rect(30,38,3,2,ink)
for x,dx in [(10,-8),(62,8)]:
    line([(x,38),(x+dx,36)],ink)
    line([(x,42),(x+dx,44)],ink)
img.save(out/'cat.png')
img.crop((0,0,72,58)).save(out/'logo.png')
start(16,16)
poly([(7,0),(10,5),(15,8),(10,10),(7,15),(5,10),(0,8),(5,5)],'d6841e')
poly([(7,2),(9,6),(13,8),(9,9),(7,13),(6,9),(2,8),(6,6)],'ffed58')
img.save(out/'star.png')
