#!/usr/bin/env python3
"""The cosmic cosmetics (sets that are only ever given by hand): renders art/cosmos/*.h into src/img.
  python3 art/cosmos.py [set ...] [--only p,g,n,b,s] [--stills]
Per set: pfp-d<set> (picture), rkg-d<set> (profile background), rkn-d<set> (nameplate), rkr-d<set> (frame round your picture), and the same
moving: pfpa-, rkga-, rkna-, rkra-. Sprites for the win effects: cz-<set> (moving, clear background)."""
import subprocess, sys, pathlib, tempfile, numpy as np
from PIL import Image
root=pathlib.Path(__file__).resolve().parent.parent; out=root/'src/img'; src=root/'art/cosmos'
SETS=['hole','nova','whale','tess','ufo','arch']; FR=40; MS=80
# kind: still (name, w, h, aa, quality), loop (name, w, h, aa, quality)
K={'p':(('pfp',320,320,4,90),('pfpa',208,208,3,62)),'g':(('rkg',1100,480,3,84),('rkga',760,332,2,70)),'n':(('rkn',560,130,4,86),('rkna',400,93,3,58)),'b':(('rkr',256,256,4,90),('rkra',200,200,3,60)),'s':(None,('cz',420,262,3,60))}
STILL={'hole':0,'nova':5,'whale':0,'tess':3,'ufo':12,'arch':38}  # the best-looking moment of each loop
args=[a for a in sys.argv[1:] if not a.startswith('--')]; only=next((a.split('=')[1].split(',') for a in sys.argv if a.startswith('--only=')),list(K)); stills='--stills' in sys.argv
tmp=pathlib.Path(tempfile.mkdtemp()); exe=tmp/'cosmos'; subprocess.run(['gcc','-Ofast','-march=native','-o',str(exe),str(src/'main.c'),'-lm','-lpthread'],check=True)
def frames(s,k,w,h,aa,a,b):
    f=tmp/'o'; subprocess.run([str(exe),s,k,str(w),str(h),str(FR),str(aa),str(f),str(a),str(b)],check=True,stderr=subprocess.DEVNULL)
    return [Image.fromarray(x,'RGBA') for x in np.fromfile(f,np.uint8).reshape(b-a,h,w,4)]
for s in args or SETS:
    for k in only:
        st,lp=K[k]
        if k=='s' and s=='nova' : pass
        if st:
            n,w,h,aa,q=st; im=frames(s,k,w,h,aa,STILL[s],STILL[s]+1)[0]; im=im.convert('RGB') if k in 'gn' else im; im.save(out/f'{n}-d{s}.webp',quality=q,method=6); print(n,s,(out/f'{n}-d{s}.webp').stat().st_size//1024,'KB',flush=True)
        if lp and not stills:
            n,w,h,aa,q=lp; im=frames(s,k,w,h,aa,0,FR); im=[i.convert('RGB') for i in im] if k in 'gn' else im; name=f'cz-{s}' if k=='s' else f'{n}-d{s}'
            im[0].save(out/f'{name}.webp',save_all=True,append_images=im[1:],duration=MS,loop=0,quality=q,alpha_quality=62,method=5,minimize_size=False,kmin=9,kmax=17); print(name,(out/f'{name}.webp').stat().st_size//1024,'KB',flush=True)
