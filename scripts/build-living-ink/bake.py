"""Step 3. Write the art and the 8th Wall targets.  cd WORKDIR; python3 <this folder>/bake.py <repo>/public/labs/living-ink BUILD_TARGET_PY
(BUILD_TARGET_PY = snippets/build_target.py of the immersive skill.) Needs opencv, scipy, scikit-image, pillow."""
import re,runpy,cv2,numpy as np,json,os,subprocess,sys
from scipy import ndimage as ndi
from PIL import Image
g=runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)),'seg.py')); lab,rs,ratio,names,P,L,R,clean,art=[g[k] for k in('lab','rs','ratio','names','P','L','R','clean','art')]
H,W=lab.shape; idx={n:i+1 for i,n in enumerate(names)}
b1,b3=g['band1'],g['band3']
for b,k in((b1,'K1'),(b3,'K2')):
    d=ndi.distance_transform_edt(b)
    gone=np.zeros_like(b)
    for i,p in enumerate(P):
        if p[1] in('leaf','bloom'):
            m=(lab==i+1); gone|=m&(d<20)&(rs<.62)
            o=cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(13,13)))
            o=cv2.dilate(o,np.ones((5,5),np.uint8))>0; gone|=m&~o&(rs<.72)
        if p[1] in('petal','bloom') or p[0] in('L3','L9','L10','L11'):
            m=(lab==i+1); o=cv2.morphologyEx(m.astype(np.uint8),cv2.MORPH_OPEN,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(17,17)))
            o=cv2.dilate(o,np.ones((3,3),np.uint8))>0; gone|=m&~o&(d<26)
            gone|=m&(d<9)&(rs<.75)
    lab[gone&b]=idx[k]
    # small islands of ground inside a leaf go back to it, holes are closed
    c,n=ndi.label(lab==idx[k]); s=np.bincount(c.ravel())
    for j in range(1,n+1):
        if s[j]<160:
            q=c==j; r=cv2.dilate(q.astype(np.uint8),np.ones((5,5),np.uint8))>0; o=lab[r&~q]; o=o[o>0]
            if len(o): lab[q]=np.bincount(o).argmax()
    hole=(lab==0)&b
    if hole.any():
        ii=ndi.distance_transform_edt(lab==0,return_distances=False,return_indices=True); lab[hole]=lab[ii[0],ii[1]][hole]
for i,p in enumerate(P):
    if p[1]=='petal' and p[0]!='B1':
        c,n=ndi.label(lab==i+1); z=np.bincount(c.ravel()); z[0]=0
        for j in range(1,n+1):
            if z[j]<z.max()*.12: q=c==j; lab[q]=idx['K1'] if p[2]!='G' else idx['K2']
# final smoothing
new=np.zeros_like(lab); best=cv2.GaussianBlur((lab==0).astype(np.float32),(0,0),1.6)
for i in range(1,len(names)+1):
    b=cv2.GaussianBlur((lab==i).astype(np.float32),(0,0),1.0 if P[i-1][1]in('stamen','fern','mring') else 1.8); u=b>best; best[u]=b[u]; new[u]=i
lab=new
# dark parts reach to the soft edge of their ink
for n in('F1','F2','F3','F4'):
    m=cv2.dilate((lab==idx[n]).astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5)))>0; lab[m&(lab==0)]=idx[n]
mask=cv2.GaussianBlur(cv2.dilate((lab>0).astype(np.uint8),np.ones((9,9),np.uint8)).astype(np.float32),(0,0),2)
sh=cv2.GaussianBlur(ratio.astype(np.float32),(0,0),.7); lo=.36
sh=np.clip((sh-lo)/(.97-lo),0,1); sh=1-(1-sh)*mask
out=sys.argv[1]; os.makedirs(out+'/art',exist_ok=True)
Image.fromarray(lab.astype(np.uint8)).save(out+'/art/parts.png')
Image.fromarray((sh*255).astype(np.uint8)).save(out+'/art/ink.webp',quality=90)
parts=[]
for i,p in enumerate(P):
    ys,xs=np.where(lab==i+1); parts.append(dict(id=i+1,name=p[0],kind=p[1],group=p[2],box=[int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max())],c=[int(xs.mean()),int(ys.mean())],r=float(np.median(sh[ys,xs]).round(2))))
edges=[[y,float(np.interp(y,g['np'].arange(H),L)),float(np.interp(y,np.arange(H),R))] for y in range(0,2001,100) for y in [min(y,1999)]]
json.dump(dict(w=W,h=H,mm=100,edges=edges,parts=parts),open(out+'/art/tattoo.json','w'))
# targets
tdir=out+'/targets'; os.makedirs(tdir,exist_ok=True)
inside=(np.arange(W)[None]>L[:,None]+6)&(np.arange(W)[None]<R[:,None]-10)
pad=200; src=cv2.copyMakeBorder(cv2.addWeighted(art,.5,clean,.5,0),0,0,pad,pad,cv2.BORDER_REPLICATE).astype(np.float32); ins=np.pad(inside,((0,0),(pad,pad)))
w=cv2.GaussianBlur(ins.astype(np.float32),(0,0),6)[...,None]
fill=cv2.GaussianBlur(src*ins[...,None],(0,0),60)/np.maximum(cv2.GaussianBlur(ins.astype(np.float32),(0,0),60)[...,None],1e-3)
fill=np.where(cv2.GaussianBlur(ins.astype(np.float32),(0,0),60)[...,None]>.02,fill,src[1700:1800,400:700].mean((0,1)))
fill=fill*0+src[1720:1780,450:650].mean((0,1))
comp=(src*w+fill*(1-w)).clip(0,255).astype(np.uint8)
T={}
for n,(x0,y0,x1,y1) in dict(full=(-91,320,884,1620),top=(85,318,705,1145),low=(72,806,702,1646)).items():
    c=comp[y0:y1,x0+pad:x1+pad]; cv2.imwrite(f't_{n}.png',cv2.resize(c,None,fx=1.5,fy=1.5,interpolation=cv2.INTER_CUBIC))
    T[n]=[x0,y0,x1,y1]
    print(subprocess.run(['python3',sys.argv[2],f't_{n}.png',f'tattoo-{n}',tdir,'/labs/living-ink/targets/','--fit','crop'],capture_output=True,text=True).stdout)
json.dump(T,open('T.json','w'))
rng=np.random.RandomState(4); col=rng.randint(40,255,(len(names)+1,3)); v=np.where((lab>0)[...,None],sh[...,None]*col[lab],sh[...,None]*[215,233,243]).astype(np.uint8)
cv2.imwrite('bake.png',np.hstack([v,cv2.cvtColor((sh*255).astype(np.uint8),cv2.COLOR_GRAY2BGR),cv2.resize(comp,(1200,2000))[:, :1200]]))
