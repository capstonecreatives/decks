import sys,glob
from PIL import Image
d=sys.argv[1]; out=sys.argv[2]
en=sorted(glob.glob(d+'/EN-*.png')); ar=sorted(glob.glob(d+'/AR-*.png'))
w=360; im=Image.open(en[0]); h=int(w*im.size[1]/im.size[0])
s=Image.new('RGB',(w*len(en)+10*(len(en)-1),h*2+10),'#888')
for r,L in enumerate((en,ar)):
  for i,f in enumerate(L): s.paste(Image.open(f).convert('RGB').resize((w,h)),(i*(w+10),r*(h+10)))
s.save(out,quality=85)
