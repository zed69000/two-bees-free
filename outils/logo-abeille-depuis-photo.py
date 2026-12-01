import cv2, numpy as np, math, sys
c=cv2.imread("/home/claude/logo/crop.png"); reg=c[15:340,295:540]; S=6
big=cv2.resize(reg,None,fx=S,fy=S,interpolation=cv2.INTER_CUBIC)
g=cv2.cvtColor(big,cv2.COLOR_BGR2GRAY).astype(np.float32)
bg=cv2.GaussianBlur(cv2.morphologyEx(g,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(81,81))),(0,0),25)
n=cv2.GaussianBlur(np.clip(g/np.maximum(bg,1),0,1),(0,0),2.2)
ink=(n<0.64).astype(np.uint8)*255
hsv=cv2.cvtColor(big,cv2.COLOR_BGR2HSV)
yel=((hsv[...,0]>12)&(hsv[...,0]<35)&(hsv[...,1]>70)).astype(np.uint8)*255
yel=cv2.morphologyEx(yel,cv2.MORPH_OPEN,np.ones((9,9),np.uint8));yel=(cv2.GaussianBlur(yel,(0,0),3)>128).astype(np.uint8)*255
cx,cy,R=100.5,178,84
hexpts=[(cx+R*math.sin(math.radians(a)), cy-R*math.cos(math.radians(a))) for a in range(0,360,60)]
inner=np.zeros(ink.shape,np.uint8)
cv2.fillPoly(inner,[np.array([(cx*S+(x-cx)*S*0.94, cy*S+(y-cy)*S*0.94) for x,y in hexpts],np.int32)],255)
small=np.zeros(ink.shape,np.uint8)
cv2.fillPoly(small,[np.array([(x*S,y*S) for x,y in [(30,205),(66,206),(95,216),(95,258),(66,270),(30,258)]],np.int32)],255)
cv2.rectangle(small,(int(92*S),int(232*S)),(int(122*S),int(262*S)),255,-1)
bee=ink&inner&(255-small)
cs,_=cv2.findContours(bee,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
keep=np.zeros_like(bee)
for k in cs:
    if cv2.contourArea(k)>S*S*1.5: cv2.drawContours(keep,[k],-1,255,-1)
bee=bee&keep
def paths(mask,eps=1.0):
    cs,h=cv2.findContours(mask,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)
    o=[]
    for k in cs:
        if cv2.contourArea(k)<40: continue
        a=cv2.approxPolyDP(k,eps,True).reshape(-1,2)/S
        o.append("M"+" ".join(f"{x:.1f} {y:.1f}" for x,y in a)+"Z")
    return " ".join(o)
def build(thick, sw):
    b=cv2.dilate(bee,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(thick*2+1,)*2)) if thick else bee
    y=yel&inner
    hx=" ".join(f"{x:.1f},{yy:.1f}" for x,yy in hexpts)
    x0,y0=cx-R*0.866-sw,cy-R-sw; w=2*R*0.866+2*sw; h=2*R+2*sw
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.1f} {y0:.1f} {w:.1f} {h:.1f}"><polygon points="{hx}" fill="#fff" stroke="#1d1a17" stroke-width="{sw}" stroke-linejoin="round"/><path d="{paths(y,1.5)}" fill="#f0b92a"/><path d="{paths(b)}" fill="#1d1a17" fill-rule="evenodd"/></svg>'
open("/home/claude/logo/abeille.svg","w").write(build(1,3.5))
open("/home/claude/logo/abeille-icone.svg","w").write(build(6,7))

# ---- Version petite taille (favicon, en-tête, tampon) : lisible de 16 à 48 px ----
# Abeille agrandie dans l'hexagone, traits épaissis, ventre jaune plein, hexagone épais.
def build_small(scale=0.97, line=15, sw=12):
    ys, xs = np.nonzero(bee)
    bx, by = (xs.min()+xs.max())/2/S, (ys.min()+ys.max())/2/S        # centre de l'abeille (coord. d'origine)
    b = cv2.dilate(bee, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (line,)*2))
    b = cv2.morphologyEx(b, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9,9)))
    y = cv2.morphologyEx(yel & inner, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31,31)))
    y = cv2.dilate(y, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7,7)))
    hx = " ".join(f"{x:.1f},{yy:.1f}" for x, yy in hexpts)
    x0, y0 = cx-R*0.866-sw/2-1, cy-R-sw/2-1; w = 2*R*0.866+sw+2; h = 2*R+sw+2
    tf = f'translate({cx-6:.1f} {cy:.1f}) scale({scale}) translate({-bx:.1f} {-by:.1f})'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.1f} {y0:.1f} {w:.1f} {h:.1f}">'
            f'<polygon points="{hx}" fill="#fff" stroke="#1d1a17" stroke-width="{sw}" stroke-linejoin="round"/>'
            f'<g transform="{tf}"><path d="{paths(y,2)}" fill="#f0b92a"/><path d="{paths(b,1.2)}" fill="#1d1a17" fill-rule="evenodd"/></g></svg>')
open("/home/claude/logo/abeille-petit.svg","w").write(build_small())
