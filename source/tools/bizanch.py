from PIL import Image
import numpy as np, glob, json, os
out={}
for f in sorted(glob.glob('dist/assets/biz_*.webp')):
    a=np.array(Image.open(f).convert('RGBA'))[:,:,3]>80
    H,W=a.shape
    ys=np.where(a.any(1))[0]; yb=ys.max()
    reg=a[max(0,int(yb-0.3*H)):yb+1]
    xs=np.where(reg.any(0))[0]; x0,x1=xs.min(),xs.max()
    w=(x1-x0)/W
    ay=(yb/H)-w/4
    out[os.path.basename(f)[4:-5]]=[round((x0+x1)/2/W,3),round(ay,3),round(w,3)]
print(json.dumps(out)[:600])
open('src/bizanch.js','w').write('// where each building picture touches the ground (centre of its base), as a fraction of the picture, and its base width\nexport const BIZ_ANCH = '+json.dumps(out)+';\n')
