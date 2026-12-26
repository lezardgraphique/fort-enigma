import numpy as np, sys
from PIL import Image, ImageFilter
W,H,N=192,344,36
def hx(s): return np.array([int(s[i:i+2],16) for i in (1,3,5)],np.float32)/255
# robes : robe, crinière, tapis, (pommelé ?)
ROBES=[('#ece2cc','#c8963a','#8e2a24',0),('#8a4a26','#1e120a','#2e4a7e',0),('#cfcac0','#4a443e','#2e6a46',1)]
COM={'sabot':'#2a1c14','galon':'#d9b25a','cuir':'#5a3418','laiton':'#c99a3a','oeil':'#120a06','bride':'#e2c070'}
def frame(f,robe,pre='f',cav=None):
    a=np.fromfile(f'{pre}{f:02d}.raw',np.uint8).reshape(H,W,7).astype(np.float32)
    mat=a[...,0].astype(int); dif=a[...,1]/255; spe=a[...,2]/255; ao=a[...,3]/255; rim=a[...,4]/255; pm=a[...,5]/255
    base=np.zeros((H,W,3),np.float32)
    rb,cr,tp,pom=robe
    coat=hx(rb)[None,None,:]*np.ones((H,W,1))
    if pom:  # gris pommelé : taches plus claires
        s=np.clip((pm-.62)*4,0,1)[...,None]; coat=coat*(1-s*.35)+hx('#f4f1ea')*s*.35
    base[mat==1]=coat[mat==1]
    base[mat==10]=(coat*0.62+hx('#2a1810')*0.38)[mat==10]
    base[mat==2]=hx(cr); base[mat==3]=hx(COM['sabot']); base[mat==4]=hx(tp); base[mat==5]=hx(COM['galon'])
    base[mat==6]=hx(COM['cuir']); base[mat==8]=hx(COM['oeil']); base[mat==9]=hx(COM['bride'])
    if cav:
        for mid,colr in zip((11,12,13,14,15,16,17),cav): base[mat==mid]=hx(colr)
    lait=mat==7; st=(pm>.5)[...,None]
    base[lait]=np.where(st,hx('#e8c870'),hx('#8a6420'))[lait]
    # éclairage peint : ambiance froide de nuit + lumière chaude, occlusion, reflet, liseré
    amb=hx('#5a6478')*.55+.25
    shade=base*(amb*0.42+ hx('#ffe6bc')*dif[...,None]*0.95)*(.55+.45*ao[...,None])
    met=np.isin(mat,[5,7,9]); gl=np.where(met,1.0,np.where(np.isin(mat,[6,8,3,17]),.5,np.where(np.isin(mat,[11,16]),.3,.18)))
    shade+= (hx('#fff3d8')*spe[...,None]*gl[...,None])
    shade+= hx('#9fb2d8')*(rim**1.5)[...,None]*.18
    col=np.clip(shade,0,1)
    alpha=(mat>0).astype(np.float32)
    img=np.dstack([col,alpha])
    # sur-échantillonnage 2×2 → antialias (couleur prémultipliée)
    pre=np.dstack([col*alpha[...,None],alpha]).reshape(H//2,2,W//2,2,4).mean(axis=(1,3))
    A=pre[...,3:]; rgb=np.where(A>0,pre[...,:3]/np.maximum(A,1e-6),0)
    out=(np.dstack([rgb,A])*255).astype(np.uint8)
    im=Image.fromarray(out,'RGBA')
    # contour brun du décor peint : silhouette dilatée d'un pixel, sous l'image
    m=im.split()[3].filter(ImageFilter.MaxFilter(3))
    ol=Image.new('RGBA',im.size,(26,14,8,0)); ol.putalpha(m.point(lambda v: int(v*.9)))
    ol.alpha_composite(im); return ol
w,h=W//2,H//2
# cavaliers : peau, manteau, pantalon, bonnet/casquette, pompon/écharpe, cheveux, bottes
CAVS=[('r1',('#e8bc98','#a8342c','#3a3a4a','#ece6da','#f4f0e8','#5a3a22','#2a1a12')),
      ('r2',('#e2b090','#3e6a4a','#4a3a30','#5a3a22','#d8c8a8','#6a3a1e','#2a1a12')),
      ('r3',('#d8a884','#28344e','#4a4440','#5a5248','#8a7a60','#2a1a12','#1e140e'))]
sheet=Image.new('RGBA',(w*N,h*len(ROBES)*2),(0,0,0,0))
for r,robe in enumerate(ROBES):
    for f in range(N): sheet.alpha_composite(frame(f,robe),(f*w,r*h))
for r,robe in enumerate(ROBES):
    pre,cc=CAVS[r]
    for f in range(N): sheet.alpha_composite(frame(f,robe,pre,cc),(f*w,(3+r)*h))
sheet.save('chevaux.png')
sheet.save('carrousel-chevaux.webp','WEBP',quality=84,method=6,alpha_quality=88)
import os; print(sheet.size, os.path.getsize('carrousel-chevaux.webp'))
# aperçu : 12 angles des 3 robes sur fond sombre, agrandis
pv=Image.new('RGBA',(w*12,h*6),(42,34,52,255))
for r in range(6):
    for i in range(12): pv.alpha_composite(sheet.crop((i*3*w,r*h,(i*3+1)*w,(r+1)*h)),(i*w,r*h))
pv=pv.resize((pv.width*2,pv.height*2),Image.LANCZOS); pv.save('/tmp/apercu-angles.png'); print(pv.size)
