"""Step 3. Write the art and the 8th Wall targets.  cd WORKDIR; python3 <this folder>/bake.py <repo>/public/labs/living-ink BUILD_TARGET_PY
(BUILD_TARGET_PY = snippets/build_target.py of the immersive skill.) Needs opencv, scipy, scikit-image, pillow.
Hibiscus only. The six later tattoos use parts.py + cut.py, and every target now comes from targets.py."""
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
Image.fromarray(lab.astype(np.uint8)).save(out+'/art/hibiscus/parts.png')
Image.fromarray((sh*255).astype(np.uint8)).save(out+'/art/hibiscus/ink.webp',quality=90)
parts=[]
for i,p in enumerate(P):
    ys,xs=np.where(lab==i+1); parts.append(dict(id=i+1,name=p[0],kind=p[1],group=p[2],box=[int(xs.min()),int(ys.min()),int(xs.max()),int(ys.max())],c=[int(xs.mean()),int(ys.mean())],r=float(np.median(sh[ys,xs]).round(2))))
edges=[[y,float(np.interp(y,g['np'].arange(H),L)),float(np.interp(y,np.arange(H),R))] for y in range(0,2001,100) for y in [min(y,1999)]]
json.dump(dict(w=W,h=H,mm=100,edges=edges,parts=parts),open(out+'/art/hibiscus/tattoo.json','w'))
