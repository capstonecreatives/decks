'use strict';
{
const $=i=>document.getElementById(i),D=JSON.parse($('data').textContent),R=Math.PI/180,body=document.body;
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,touch=matchMedia('(pointer: coarse)').matches;
const pad=n=>String(n).padStart(2,'0'),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),ease=t=>t<.5?2*t*t:1-(2-2*t)**2/2,near=(dt,k)=>1-Math.exp(-dt*k),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const FL={gf:'Ground floor',ff:'First floor',ph:'Penthouse',cg:'Ground floor',cf:'First floor'};
/* ---------- files ---------- */
async function grab(u,n=3){try{const r=await fetch(u);if(!r.ok)throw Error(r.status);return await r.blob();}catch(e){if(n<2)throw e;await new Promise(r=>setTimeout(r,700));return grab(u,n-1);}}
const bitmap=(b,w)=>w?createImageBitmap(b,{resizeWidth:w,resizeHeight:w/2,resizeQuality:'high'}):createImageBitmap(b);

/* ---------- the compound : 90 pictures taken all round, laid over a height map so that the turns in between are filled in ---------- */
const cv=$('gl'),gl=cv.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
const N=90,HX=-40,HY=-50,HS=.4,NX=476,NY=440,GX=-200,GY=-190,GS=.8,MX=625,MY=563;let hgt=null,hg2=null;
const S={wide:false,v:'site',n:0,fl:'gf',club:false,night:0,tags:true,sizes:false};
const VIL=()=>S.v=='vil',NT=()=>VIL()?0:S.night;
let side='w',W=1,H=1,dpr=1,a=0,aT=0,z={s:1,x:0,y:0},zT={s:1,x:0,y:0},nk=0,dirty=true,hover=0,hk=0,hv=0,fly=null,last=0;
/* o : 0 the compound, 1 its surroundings out to the horizon (camera shared with wide.py) */
let o=0,oM=null,oW=0,spin=null,pull=0;
const UP=()=>side=='w'?2.7:0,WC={w:[420,155,-11.5,.52,.2925],p:[440,190,-14,.3,.575]};
const orbit=(i,sd,q=0,up=0)=>{const t=(235+4*i)*R,w=sd=='w',r=w?126:165,h=w?92:190,ty=w?32:33,tz=w?2:0,C=Math.cos(t),s=Math.sin(t),g=WC[sd],e=(u,v)=>q<=0?u:q>=1?v:u*(v/u)**q;const p=[55+e(r,g[0])*C,33+e(r,g[0])*s,e(h,g[1])];
  const unit=f=>{const l=Math.hypot(...f);return f.map(v=>v/l);},near_=unit([55-55-r*C,ty-33-r*s,tz-h]),el=(g[2]+up)*R,far_=[-C*Math.cos(el),-s*Math.cos(el),Math.sin(el)],f=unit(near_.map((v,k)=>v+(far_[k]-v)*clamp(q,0,1)));
  const m=Math.hypot(f[0],f[1]),x=[f[1]/m,-f[0]/m,0],u=[x[1]*f[2]-x[2]*f[1],x[2]*f[0]-x[0]*f[2],x[0]*f[1]-x[1]*f[0]];return {p,f,x,u,hw:e(w?.75:.5625*1200/2300,g[3]),hh:e(w?.75*9/16:.5625,g[4])};};
const has=(sd,m,i)=>!(sd=='p'&&m=='n'&&i%2),mod=i=>((i%N)+N)%N,name=(sd,m,i)=>`turn/${sd}${m}${pad(i)}`,sname=(sd,m,i)=>`sharp/${m}${pad(i)}.webp`,wname=(sd,m,i)=>`wide/${sd}${m}${pad(i)}`,ev=x=>mod(2*Math.round(x/2));
const HZ=()=>S.wide?1:side=='w'?1.2:1.125,MAX=()=>S.wide?2.6:side=='w'?4.1:3.5,homeZ=()=>{const s=HZ();return {s,x:(1-s)*W/2,y:S.wide?(box().h-H)/2*.85:(1-s)*H/2};};   // first view : the compound ; zoomed out : its neighbourhood
const box=()=>{const k=side=='w'?16/9:1200/2300,w=Math.max(W,H*k);return {w,h:w/k};};
let prog,U={},mesh=0;
function initGL(){
  const sh=(t,s)=>{const o=gl.createShader(t);gl.shaderSource(o,'#version 300 es\nprecision highp float;\n'+s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o;};
  prog=gl.createProgram();
  gl.attachShader(prog,sh(gl.VERTEX_SHADER,`in vec3 v;out vec3 w;uniform vec3 cp,cf,cx,cu;uniform vec2 ch;uniform vec4 M;
    void main(){w=v;vec3 d=v-cp;float k=dot(d,cf);vec2 q=vec2(dot(d,cx)/ch.x,dot(d,cu)/ch.y);gl_Position=vec4(q*M.xy+M.zw*k,k-60.,k);}`));
  gl.attachShader(prog,sh(gl.FRAGMENT_SHADER,`in vec3 w;out vec4 o;uniform sampler2D A,B,C,E,F;uniform vec3 ap,af,ax,au,bp,bf,bx,bu,sp,sf,sx,su,ep,ef,ex,eu,gp,gf,gx,gu;uniform vec2 ah,bh,sh,eh,gh;uniform float k,kn,n,q,fe,qm;uniform vec4 T,G;uniform float hk;
    vec2 at(vec3 p,vec3 f,vec3 x,vec3 u,vec2 h){vec3 d=w-p;float z=dot(d,f);if(z<1.)return vec2(-1.);return vec2(.5+dot(d,x)/z/h.x*.5,.5-dot(d,u)/z/h.y*.5);}
    vec2 cl(vec2 t){return vec2(t.x,clamp(t.y,.008,.992));}
    float in1(vec2 t){vec2 e=min(t,1.-t);return smoothstep(0.,fe,min(e.x,e.y));}
    vec3 two(sampler2D P,sampler2D Q,vec2 a,vec2 b,float k){float i=in1(a),j=in1(b),x=(1.-k)*i,y=k*j;if(x+y<.001){x=i+1e-4;y=j+1e-4*k;}return (texture(P,cl(a)).rgb*x+texture(Q,cl(b)).rgb*y)/(x+y);}
    void main(){vec3 c=vec3(0.);
      if(n<1.)c=k>0.?two(A,B,at(ap,af,ax,au,ah),at(bp,bf,bx,bu,bh),k):texture(A,cl(at(ap,af,ax,au,ah))).rgb;
      if(n>0.){vec3 e=kn>0.?two(C,E,at(ep,ef,ex,eu,eh),at(gp,gf,gx,gu,gh),kn):texture(C,cl(at(ep,ef,ex,eu,eh))).rgb;c=mix(c,e,n);}
      if(q>0.){vec2 t=at(sp,sf,sx,su,sh),e=min(t,1.-t);c=mix(c,texture(F,cl(t)).rgb,q*mix(1.,smoothstep(0.,.07,min(e.x,e.y)),qm));}
      if(hk>0.){vec2 d=w.xy-T.xy;vec2 l=vec2(d.x*T.z+d.y*T.w,-d.x*T.w+d.y*T.z);float m=step(G.x,l.x)*step(l.x,G.y)*step(G.z,l.y)*step(l.y,G.w)*smoothstep(.2,.6,w.z);c=mix(c,vec3(1.),m*hk*.26);}
      o=vec4(c,1.);}`));
  gl.bindAttribLocation(prog,0,'v');gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);
  U=new Proxy({},{get:(o,k)=>k in o?o[k]:o[k]=gl.getUniformLocation(prog,k)});['A','B','C','E','F'].forEach((k,i)=>gl.uniform1i(U[k],i));
  const st=touch?2:1,nx=Math.floor((NX-1)/st)+1,ny=Math.floor((NY-1)/st)+1,s2=touch?2:1,mx=hg2?Math.floor((MX-1)/s2)+1:0,my=hg2?Math.floor((MY-1)/s2)+1:0,RN=72,RQ=1+RN*2,V=new Float32Array((nx*ny+RQ+mx*my)*3),I=new Uint32Array((nx-1)*(ny-1)*6+RN*9+Math.max(0,(mx-1)*(my-1)*6));let o=0;
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){V[o++]=HX+i*st*HS;V[o++]=HY+j*st*HS;V[o++]=hg2||i&&j&&i<nx-1&&j<ny-1?hgt[j*st*NX+i*st]:0;}
  V.set([55,35,-.12],o);for(let i=0;i<RN;i++){const t=i/RN*2*Math.PI,x=55+2950*Math.cos(t),y=35+2950*Math.sin(t);V.set([x,y,-.12],o+3+i*3);V.set([x,y,4200],o+3+(RN+i)*3);}const m0=nx*ny+RQ;o=m0*3;
  for(let j=0;j<my;j++)for(let i=0;i<mx;i++){V[o++]=GX+i*s2*GS;V[o++]=GY+j*s2*GS;V[o++]=i&&j&&i<mx-1&&j<my-1?hg2[j*s2*MX+i*s2]:0;}o=0;
  for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){const p=j*nx+i;I.set([p,p+1,p+nx,p+1,p+nx+1,p+nx],o);o+=6;}
  const e=nx*ny;for(let i=0;i<RN;i++){const p=e+1+i,q=e+1+(i+1)%RN;I.set([e,p,q,p,q,p+RN,q,q+RN,p+RN],o);o+=9;}const gs=GS*s2,xe=HX+(nx-1)*st*HS,ye=HY+(ny-1)*st*HS;
  for(let j=0;j<my-1;j++)for(let i=0;i<mx-1;i++){const x=GX+i*gs,y=GY+j*gs;if(x>=HX&&x+gs<=xe&&y>=HY&&y+gs<=ye)continue;const p=m0+j*mx+i;I.set([p,p+1,p+mx,p+1,p+mx+1,p+mx],o);o+=6;}mesh=o;
  const vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,V,gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,I,gl.STATIC_DRAW);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(.106,.145,.188,1);
}
/* pictures : kept packed, only those near the present angle are unpacked for the graphics card */
const blobs=new Map(),tex=new Map(),busy=new Set(),keep=()=>touch?16:26;let ups=0;
const GR={turn:3,wide:3,wides:3,close:3},step=(d,t)=>d=='close'||d=='turn'?1:2;
const fileOf=u=>{const [d,n]=u.split('/'),g=GR[d];if(!g)return {f:u,L:[u]};const t=n.slice(0,-2),k=step(d,t),q=Math.floor(+n.slice(-2)/k/g),e=(d=='close'?12:90)/k;return {f:`${d}/${t}-${q}.webp`,L:[...Array(g).keys()].map(j=>(q*g+j)).filter(j=>j<e).map(j=>`${d}/${t}${pad(j*k)}`)};};
const blob=f=>{let b=blobs.get(f);if(!b){b=grab(f);blobs.set(f,b);b.catch(()=>blobs.delete(f));}return b;};
const tick=()=>new Promise(q=>document.hidden?setTimeout(q,8):requestAnimationFrame(q));
async function need(u,mip){if(tex.has(u))return;const {f,L}=fileOf(u);if(busy.has(f)||busy.size>5||bad.get(f)>performance.now())return;busy.add(f);try{const all=await bitmap(await blob(f)),h=all.height/L.length;
    for(const n of [u,...L.filter(q=>q!=u)]){if(tex.has(n))continue;const b=L.length>1?await createImageBitmap(all,0,L.indexOf(n)*h,all.width,h):all;const t=gl.createTexture();gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,gl.RGB,gl.UNSIGNED_BYTE,b);
    if(mip)gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);if(b!=all)b.close();tex.set(n,{t,at:performance.now()-(n==u?0:400)});dirty=true;if(L.length>1)await tick();}all.close();}catch(e){bad.set(f,performance.now()+4000);}busy.delete(f);}
const bad=new Map(),large=u=>u.startsWith('sharp')||u.startsWith('wides'),drop=(k,n)=>{for(const [u,t] of k.slice(0,Math.max(0,n))){gl.deleteTexture(t.t);tex.delete(u);}};
function sweep(){const k=[...tex.entries()].filter(e=>e[0]!=sharp.u&&performance.now()-e[1].at>250).sort((p,q)=>p[1].at-q[1].at),B=k.filter(e=>large(e[0])),c=touch?3:8;if(B.length>c)drop(B,B.length-c);const o=k.filter(e=>!large(e[0]));if(tex.size>keep()+c)drop(o,tex.size-keep()-c);}
function pair(m,x,nm=name){const f=Math.floor(x+1e-6);let lo=null,hi=null;const now=performance.now();
  for(let d=0;d<45&&lo==null;d++)if(tex.has(nm(side,m,mod(f-d))))lo=f-d;for(let d=1;d<45&&hi==null;d++)if(tex.has(nm(side,m,mod(f+d))))hi=f+d;
  if(lo==null&&hi==null)return null;if(lo==null)lo=hi;if(hi==null)hi=lo;const g=i=>{const t=tex.get(nm(side,m,mod(i)));t.at=now;return t.t;};let k=hi==lo?0:clamp((x-lo)/(hi-lo),0,1);k=k*k*(3-2*k);return {a:g(lo),b:g(hi),lo,hi,k};}
function want(m){if(VIL()&&(!touch||Math.abs(aT-a)<1)){const e=2*Math.round(a/2);need(sname(side,m,mod(e)),false);if(!touch)for(const d of [2,-2])need(sname(side,m,mod(e+d)),false);}const f=Math.round(a),dir=Math.sign((spin?spin.b:aT)-a)||1;if(S.wide||o>0){const e=2*Math.round(a/2);for(const d of [0,2*dir,4*dir,-2*dir,6*dir,8*dir,-4*dir])need(wname(side,m,mod(e+d)),true);if(o==1&&S.wide)return;}for(const d of [0,dir,2*dir,-dir,3*dir,4*dir,-2*dir,5*dir,-3*dir,6*dir]){const i=mod(f+d);if(has(side,m,i))need(name(side,m,i));}}
const sharp={u:'',k:0,i:0,t:0,w:0};
/* everything else is fetched quietly once the first view is up */
let ahead=0;function fetchAhead(){const me=++ahead,m=NT()?'n':'d',L=[],E=[],add=(l,f)=>l.includes(f)||l.push(f);for(const st of [8,4,2,1])for(let d=0;d<N;d+=st)for(const i of [mod(Math.round(a)+d),mod(Math.round(a)-d)]){if(has(side,m,i))add(L,fileOf(name(side,m,i)).f);if(i%2==0)add(E,fileOf(wname(side,m,i)).f);}
  const Q=S.wide?[...E,...L]:[...L,...E];const go=()=>{if(me!=ahead)return;const f=Q.shift();if(f)blob(f).catch(()=>{}).then(go);};for(let k=0;k<(touch?3:4);k++)go();}
const setCam=(n,c)=>{if(n!='c')gl.uniform2f(U[n+'h'],c.hw,c.hh);gl.uniform3fv(U[n+'p'],c.p);gl.uniform3fv(U[n+'f'],c.f);gl.uniform3fv(U[n+'x'],c.x);gl.uniform3fv(U[n+'u'],c.u);};
function paint(){
  /* what the view is laid together from : two neighbouring angles, or on the way out the near and the far picture */
  const near1=m=>{const q=pair(m,a);return q&&(q.k>.5?{t:q.b,c:orbit(q.hi,side)}:{t:q.a,c:orbit(q.lo,side)});},far1=m=>{const q=pair(m,a,wname);return q&&(q.k>.5?{t:q.b,c:orbit(q.hi,side,1)}:{t:q.a,c:orbit(q.lo,side,1)});},two=m=>{if(o>0&&o<1){const p=near1(m),q=far1(m);return p&&q?[p,q,clamp((o-.12)/.7,0,1)**2*(3-2*clamp((o-.12)/.7,0,1))]:p||q?[p||q,p||q,0]:null;}if(VIL()){const q=pair(m,a,sname);if(q&&(q.hi-q.lo==2||q.hi==q.lo&&Math.abs(a-q.lo)<1.1))return [{t:q.a,c:orbit(q.lo,side)},{t:q.b,c:orbit(q.hi,side)},q.k];}const q=pair(m,a,o?wname:name);return q&&[{t:q.a,c:orbit(q.lo,side,o)},{t:q.b,c:orbit(q.hi,side,o)},q.k];};
  const b=box(),c=orbit(a,side,o,UP()),d=nk<1?two('d'):null,n=nk>0?two('n'):null;if(!d&&!n)return;gl.viewport(0,0,cv.width,cv.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(prog);
  const L=(W-b.w)/2*z.s+z.x,Tp=(H-b.h)/2*z.s+z.y,w=b.w*z.s,h=b.h*z.s;gl.uniform4f(U.M,w/W,h/H,(L+w/2)/W*2-1,1-(Tp+h/2)/H*2);
  gl.uniform2f(U.ch,c.hw,c.hh);setCam('c',c);gl.uniform1f(U.fe,o>0&&o<1?.16:.004);const D1=d||n,N1=n||d;[D1[0],D1[1],N1[0],N1[1]].forEach((q,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,q.t);setCam('abeg'[i],q.c);});
  gl.uniform1f(U.k,D1[2]);gl.uniform1f(U.kn,N1[2]);gl.uniform1f(U.n,d?n?nk:0:1);
  const sh=sharp.k>0&&tex.get(sharp.u);gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,sh?sh.t:D1[0].t);gl.uniform1f(U.q,sh?sharp.k:0);setCam('s',sharp.c||orbit(sharp.i,side,sharp.w));gl.uniform1f(U.qm,sharp.c?1:0);if(sh)sh.at=performance.now();
  const v=hv&&D.V[hv-1];gl.uniform1f(U.hk,v?hk:0);if(v){const r=v.r*R;gl.uniform4f(U.T,v.x,v.y,Math.cos(r),Math.sin(r));gl.uniform4f(U.G,v.s<0?-v.w-.15:0,v.s<0?0:v.w+.15,-1.6,v.d+.15);}
  gl.drawElements(gl.TRIANGLES,mesh,gl.UNSIGNED_INT,0);
}
const place=(p,c,b)=>{const d=p.map((q,i)=>q-c.p[i]),k=dot(d,c.f),x=.5+dot(d,c.x)/k/c.hw/2,y=.5-dot(d,c.u)/k/c.hh/2;return [((W-b.w)/2+x*b.w)*z.s+z.x,((H-b.h)/2+y*b.h)*z.s+z.y];};
const high=(x,y)=>{const i=Math.round((x-HX)/HS),j=Math.round((y-HY)/HS);if(i>=0&&j>=0&&i<NX&&j<NY)return hgt[j*NX+i];if(!hg2)return 0;const k=Math.round((x-GX)/GS),l=Math.round((y-GY)/GS);return k<0||l<0||k>=MX||l>=MY?0:hg2[l*MX+k];};
function pickAt(X,Y){const c=orbit(a,side,o,UP()),b=box(),u=(((X-z.x)/z.s-(W-b.w)/2)/b.w*2-1)*c.hw,v=(1-((Y-z.y)/z.s-(H-b.h)/2)/b.h*2)*c.hh,d=[0,1,2].map(i=>c.f[i]+c.x[i]*u+c.u[i]*v);let t=(16-c.p[2])/d[2];const e=c.p[2]/-d[2];for(;t<e;t+=.35){const x=c.p[0]+d[0]*t,y=c.p[1]+d[1]*t;if(c.p[2]+d[2]*t<=high(x,y))return [x,y];}return [c.p[0]+d[0]*e,c.p[1]+d[1]*e];}
const seen=(p,c)=>{const l=Math.hypot(...p.map((q,i)=>c.p[i]-q)),d=p.map((q,i)=>(c.p[i]-q)/l);for(let t=1.2;t<60;t+=.5){const zz=p[2]+d[2]*t;if(zz>16)break;if(high(p[0]+d[0]*t,p[1]+d[1]*t)>zz+.3)return false;}return true;};
function villaAt([x,y]){for(const v of D.V){const r=v.r*R,dx=x-v.x,dy=y-v.y,l=dx*Math.cos(r)+dy*Math.sin(r),m=-dx*Math.sin(r)+dy*Math.cos(r);if(l*v.s>=0&&l*v.s<=v.w+.2&&m>-1.8&&m<v.d+.4)return v.n;}return x>39.7&&x<67.8&&y>4.8&&y<15.6?99:0;}
const mid=v=>{const r=v.r*R,l=v.s*v.w/2,m=v.d*.56;return [v.x+l*Math.cos(r)-m*Math.sin(r),v.y+l*Math.sin(r)+m*Math.cos(r)];};

/* ---------- names on the compound ---------- */
const MIN={'Padel In':9,'Aspire Tower (The Torch)':12,'Villaggio Mall':12,'Khalifa International Stadium':8,'Aspire Dome':8,'Aspire Park':14,'Aspire & Villaggio':12,'Education City':14,'Education City Stadium':7,'Education City Mosque':10,'Qatar National Library':12,'Al Shaqab Arena':10,'Qatar Foundation HQ':14};
const drive=n=>MIN[n]?`<em class="mn" title="About ${MIN[n]} minutes by car from Bliss Gardens"><svg viewBox="2 4 20 18" aria-hidden="true"><path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8zM6.5 16a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm11 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM5 11l1.5-4.5h11L19 11z"/></svg>${MIN[n]} min</em>`:'',byCar=n=>MIN[n]?`, about ${MIN[n]} minutes by car`:'';
const EYE='360°',LMK=[['Khalifa Bin Ahmed Street',128,-22.2,1],['Al Maqareen Street',62,107,1],['Al Wujaiba Street',23.5,-74,1],['Aisha and Maryam Al Saad Mosque',108,163,12]];   // names from the official Qatar map
let pins=[],lands=[];
const FAR=[['Aspire & Villaggio',-2835,715,28],['Education City',2950,0,74]].map(q=>{const x=q[1]-55,y=q[2]-35,l=Math.hypot(x,y);return {n:q[0],i:q[3],km:(l/1000).toFixed(1),at:[q[1],q[2],40],p:[55+x/l*122,35+y/l*122,16]};});   // which way the landmarks lie ; straight-line distance
/* the surroundings : a name stands on the place itself. name, drone view, places it may stand at */
const LAND=[['Bliss Gardens Muraikh 2','',[55,35,13]],['Aspire Tower (The Torch)','aspire',[-2875.6,731.7,290],[-2875.6,731.7,225],[-2875.6,731.7,160],[-2875.6,731.7,100]],['Education City Stadium','stadium',[2819,1435,46]],['Khalifa International Stadium','aspire',[-2835,354,72]],['Villaggio Mall','aspire',[-2933,1085,26],[-3110,1000,26]],['Education City Mosque','education',[2964,-848,88]],['Qatar National Library','education',[3177,-440,12]],['Al Shaqab Arena','education',[2085,140,30]],['Aspire Dome','aspire',[-2440,705,48]],['Padel In','aspire',[-2105,17,14],[-2140,60,14]],['Aspire Park','aspire',[-2720,1590,8]],
  ['Al Furousiya Street','',[521,94,2],[433,226,2],[318,406,2],[614,-73,2],[219,493,2],[689,-213,2],[138,680,2]],['Khalifa Bin Ahmed Street','',[-187,-29,2],[257,-28,2],[-60,-28,2],[121,-28,2],[-371,-31,2],[387,-13,2]],['Aisha and Maryam Al Saad Mosque','',[116.7,150.9,20]],['Al Rayyan Al Jadeed','',[887,-213,2],[798,-367,2],[983,-31,2],[692,-550,2],[1104,233,2]]];
const ALONG={'Khalifa Bin Ahmed Street':[[78,-22.2,1],[100,-22.2,1],[52,-22.2,1],[160,-22.2,1],[20,-24,1],[-25,-25,1],[-60,-26,1],[200,-22.2,1]],'Al Maqareen Street':[[30,105,1],[92,110,1],[0,103,1],[125,113,1]],'Al Wujaiba Street':[[23.5,-55,1],[23.5,-95,1]],'Aisha and Maryam Al Saad Mosque':[[108,150,2],[117,138,1]]};
const EY=['gate','street','mid','cross','exit','clubfront','pool','play'];
function sitePins(){const VX=VIL()?['d'+pad(S.n),'y'+pad(S.n)]:[];$('pins').innerHTML=D.V.map(v=>`<div class="pin vn" data-n="${v.n}"><span>${pad(v.n)}</span></div>`).join('')+[['Clubhouse','club','Go inside the clubhouse'],['Main gate','gate','Look around at the main gate']].map(f=>`<button class="pin fac" data-go="${f[1]}" aria-label="${f[2]}"><span>${f[0]}${f[1]=='club'?'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>':''}</span></button>`).join('')+[...EY,...VX].map(k=>`<button class="pin eye${VX.includes(k)?' vx':''}" data-t="${k}" aria-label="Look around in 360: ${D.T[k].n}"><i>${EYE}</i><b>${D.T[k].q||D.T[k].n}</b></button>`).join('')+LMK.map(l=>`<div class="pin lmk"><span>${l[0]}</span></div>`).join('')+FAR.map(q=>`<button class="pin dir" data-i="${q.i}" aria-label="${q.n}${byCar(q.n)}. Turn to it"><span><b>${q.n}</b>${drive(q.n)}<i>→</i></span></button>`).join('');
  $('lands').innerHTML=LAND.map(l=>`<button class="pin land${l[1]||l===LAND[0]?' go':''}" ${l===LAND[0]?'data-c aria-label="Go to the compound"':l[1]?`data-t="${l[1]}" aria-label="${l[0]}${byCar(l[0])}. Open the drone view"`:'disabled'}><span>${l[0]}${drive(l[0])}</span></button>`).join('');lands=[...$('lands').children].map((el,i)=>({el,n:LAND[i][0],P:LAND[i].slice(2),s:el.firstChild,c:-1}));
  const P=[...D.V.map(v=>[...mid(v),12]),[53,10,12],[22.5,-.5,4],...[...EY,...VX].map(k=>[...D.T[k].p,1.2]),...LMK.map(l=>l.slice(1)),...FAR.map(q=>q.p)];pins=[...$('pins').children].map((el,i)=>({el,p:P[i],low:P[i][2]<3&&!el.classList.contains('lmk'),vx:el.classList.contains('vx'),tag:!el.dataset.t||el.classList.contains('dir'),out:el.classList.contains('dir')&&el.querySelector('i')}));}
let holes=[],ht=0,nudge=0,nt=0;/* names of the surroundings : each stands over its place on a fine line ; where two would touch, one moves up ; a name waits a moment before it comes or goes */
let SG=[];function moveLand(c,b,now){const show=S.wide&&o==1&&S.v=='site'&&S.tags&&!fly;$('lands').classList.toggle('on',show);if(!show){for(const l of lands){l.el.classList.remove('on');l.up=null;l.t=0;l.c=-1;}return;}
  const ph=W<=760,top=ph?92:22,low=Math.min(ph?$('info').getBoundingClientRect().top:H)-14,rk=ph?W:$('dock').getBoundingClientRect().left-26,put=[],nm=$('name').getBoundingClientRect(),cp=$('cap').getBoundingClientRect(),nf=$('info').getBoundingClientRect(),U=[cp,nm,...SG,...(ph?[]:[{left:nf.left,right:Math.min(nf.right,nf.left+420),top:nf.top,bottom:nf.bottom}])],dt=Math.min(.1,(now-nt)/1000);
  const TW=[300,40].map(h=>[-2875.6,731.7,h]),tw=dot(TW[0].map((q,k)=>q-c.p[k]),c.f)>30&&TW.map(q=>place(q,c,b)),TB=tw&&{left:tw[0][0]-11,right:tw[0][0]+11,top:tw[0][1]+8,bottom:tw[1][1]};   // no other name over the Torch
  for(const l of lands){const w=l.w||(l.w=l.s.offsetWidth/2);if(!w)continue;let f=null;
    const room=(px,py,up,sh)=>{const x=px+sh*(w-15),y=py-up-34;if(y<top||x-w<8||x+w>rk)return null;
      if(put.some(q=>Math.abs(q.x-x)<q.w+w+8&&Math.abs(q.y-y)<39||Math.abs(q.px-x)<w+6&&q.py>y-4&&q.y+34<y+38||Math.abs(q.x-px)<q.w+6&&q.y<py+6&&q.y+34>y+34)||(TB&&l!==lands[1]?[...U,TB]:U).some(r=>x+w+8>r.left&&x-w-8<r.right&&y+36>r.top&&y-6<r.bottom))return null;return {x,y,up,sh};};
    const fit=i=>{const p=l.P[i],v=p.map((q,k)=>q-c.p[k]);if(dot(v,c.f)<30)return null;const [px,py]=place(p,c,b);if(px<14||px>rk-8||py<top+30||py>low)return null;
      if(l.c==i&&l.h&&a!=aT){const r=room(px,py,l.h[0],l.h[1]);if(r)return {i,px,py,...r};}
      for(const up of (ph?[30,68,106,144]:[34,74,114,154]).slice(0,l.P.length>4?2:4))for(const sh of [0,-1,1]){const r=room(px,py,up,sh);if(r)return {i,px,py,...r};}return null;};
    if(l.c>=0)f=fit(l.c);if(!f)for(let i=0;i<l.P.length&&!f;i++)if(i!=l.c)f=fit(i);
    const on=l.el.classList.contains('on');if(!!f!=on){if(!l.t)l.t=now;if(now-l.t>(f?160:90)||calm){l.el.classList.toggle('on',!!f);l.t=0;if(f)l.up=null;}else nudge=1;}else l.t=0;
    if(f){if(on&&f.i!=l.c&&l.py!=null){l.up+=f.py-l.py;l.dx+=l.px-f.px;}l.c=f.i;l.h=[f.up,f.sh];put.push({x:f.x,y:f.y,w,px:f.px,py:f.py});}
    if(!f&&l.c<0)continue;const [px,py]=f?[f.px,f.py]:place(l.P[l.c],c,b),gu=f?f.up:l.up,gd=f?f.x-f.px:l.dx;l.px=px;l.py=py;
    if(l.up==null||calm){l.up=gu;l.dx=gd;}else for(const [k,v] of [['up',gu],['dx',gd]])if(Math.abs(v-l[k])>.4){l[k]+=(v-l[k])*(1-Math.exp(-dt*9));nudge=1;}else l[k]=v;
    l.s.style.transform=`translate(${(px+l.dx-w).toFixed(1)}px,${(py-l.up-34).toFixed(1)}px)`;l.s.style.setProperty('--h',Math.max(0,l.up).toFixed(1)+'px');l.s.style.setProperty('--x',(w-l.dx).toFixed(1)+'px');}}
function movePins(){const c=orbit(a,side,o,UP()),b=box(),now=performance.now();body.classList.toggle('near',z.s>HZ()*1.25);clearTimeout(movePins.t);if(movePins.z)movePins.z=0;else movePins.t=setTimeout(()=>{movePins.z=1;ht=0;dirty=true;},450);if(now-ht>400){ht=now;holes=[$('dock'),$('cap'),$('name'),...(!VIL()&&z.s>HZ()*1.25?[]:[$('info')])].map(e=>e.getBoundingClientRect());}
  if(o>0||S.wide){SG=[];let L_=0,R_=0;const ph=W<=760,rk=ph?W:$('dock').getBoundingClientRect().left-26;for(const q of pins){const F=q.out&&FAR[+q.el.dataset.i==28?0:1];if(!F||o<1||!S.wide||S.v!='site'||!S.tags){q.el.classList.remove('on');q.o=undefined;continue;}
      /* a landmark that is out of sight : a sign at the edge says which way to turn */
      const v=F.at.map((p,k)=>p-c.p[k]),f=dot(v,c.f),s=dot(v,c.x),X=f>0?place(F.at,c,b)[0]:-1e4,vis=f>0&&X>30&&X<rk-10,hw=(q.w=q.w||q.el.firstChild.offsetWidth)/2+6;q.el.classList.toggle('on',!vis);if(vis)continue;const left=s<0,y=(ph?H*.385:H*.46)+46*(ph?L_++:left?L_++:R_++),x=left?hw+8:rk-hw-(ph?8:0);q.el.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;q.out.style.transform=`rotate(${left?Math.PI:0}rad)`;SG.push({left:x-hw,right:x+hw,top:y-20,bottom:y+20});}moveLand(c,b,now);return;}moveLand(c,b,now);
  const big=W>760,dk=$('dock').getBoundingClientRect(),nf=$('info').getBoundingClientRect(),E=big?[120,120,dk.left-120,H-48]:[88,112,W-88,Math.min(nf.top,dk.top)-34];
  const NU=pins.filter(q=>q.el.dataset.n).map(q=>place(q.p,c,b));
  const V=pins.filter(q=>!q.out&&!q.el.classList.contains('lmk')).map(q=>{const v=place(q.p,c,b);return [v[0],v[1]-(q.tag&&!q.el.dataset.n?31:0),q.el.dataset.n?14:q.tag?44:18];});   // numbers and buttons the signs must not cover
  for(const q of pins){if(q.out){if(VIL()){q.el.classList.remove('on');q.o=undefined;continue;}   // landmark signs ride round the edge of the screen like a compass
      const [x0,y0]=place([55,35,0],c,b),[x1,y1]=place([55+(q.p[0]-55)*.2,35+(q.p[1]-35)*.2,0],c,b),dx=x1-x0,dy=y1-y0,X0=clamp(x0,E[0]+1,E[2]-1),Y0=clamp(y0,E[1]+1,E[3]-1),t=Math.min(dx?((dx>0?E[2]:E[0])-X0)/dx:1e9,dy?((dy>0?E[3]:E[1])-Y0)/dy:1e9),hw=(q.w=q.w||q.el.firstChild.offsetWidth)/2+5,x=big?X0+dx*t:clamp(X0+dx*t,hw+3,W-hw-3);let y=Y0+dy*t;const low=big&&x<nf.right+90?nf.top-34:E[3];y=Math.min(y,low);
      const O=V.filter(v=>Math.abs(v[0]-x)<hw+v[2]).map(v=>v[1]-y),ok=d=>y+d>=E[1]-1&&y+d<=low+1&&O.every(o=>Math.abs(o-d)>=35),go=[0,...O.flatMap(o=>[o-35.5,o+35.5])].filter(ok),off=go.length?go.reduce((m,d)=>Math.abs(d)+.4*Math.abs(d-(q.o||0))<Math.abs(m)+.4*Math.abs(m-(q.o||0))?d:m):0;
      if(q.o===undefined||calm||S.v!='site')q.o=off;else if(Math.abs(off-q.o)>.3){q.o+=(off-q.o)*(1-Math.exp(-Math.min(.25,(now-nt)/1000)*9));nudge=1;}else q.o=off;V.push([x,y+off,hw]);q.dp=S.v=='site'&&S.tags?[x,y+off,hw]:null;y+=q.o;
      q.el.classList.toggle('on',S.v=='site'&&S.tags);q.el.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;q.out.style.transform=`rotate(${Math.atan2(dy,dx).toFixed(2)}rad)`;continue;}
    if(q.el.classList.contains('lmk')){const w=q.w||(q.w=q.el.firstChild.offsetWidth/2),n_=q.el.textContent,A=q.alt||(q.alt=[q.p,...(ALONG[n_]||[])]);let k=-1,v=null;const ok=i=>{const p=place(A[i],c,b);return p[0]-w>10&&p[0]+w<W-10&&p[1]>(W>760?30:70)&&p[1]<(W>760?H-16:(holes[3]||holes[0]||{top:H}).top-24)&&!pins.some(e=>e.dp&&Math.abs(e.dp[0]-p[0])<w+e.dp[2]+6&&Math.abs(e.dp[1]-p[1])<30||e.fb&&Math.abs(e.fb[0]-p[0])<w+e.fb[2]+6&&Math.abs(e.fb[1]-p[1])<29)&&!holes.some(h=>p[0]+w+10>h.left&&p[0]-w-10<h.right&&p[1]+16>h.top&&p[1]-16<h.bottom)&&!V.some(o=>Math.abs(o[0]-p[0])<w+o[2]+4&&Math.abs(o[1]-p[1])<30)&&p;};
      if(S.v=='site'&&!VIL()&&S.tags){if(q.k>=0&&(v=ok(q.k)))k=q.k;else for(let i=0;i<A.length&&k<0;i++)if(v=ok(i))k=i;}
      if(k>=0&&q.k>=0&&k!=q.k&&q.el.classList.contains('on')){q.wt=now+220;}if(k>=0&&!(now<q.wt)){q.k=k;q.el.classList.add('on');q.el.style.transform=`translate(${v[0].toFixed(1)}px,${v[1].toFixed(1)}px)`;}else{q.el.classList.remove('on');if(k>=0)nudge=1;}continue;}
    const [x,y]=place(q.p,c,b);const on=(VIL()?q.vx||!!q.el.dataset.n:S.v=='site'&&!q.vx)&&x>-20&&y>-20&&x<W+20&&y<H+20&&(!q.tag||S.tags)&&(!q.low||seen(q.p,c))&&!(q.low&&!q.vx&&NU.some(n=>Math.hypot(n[0]-x,n[1]-y)<32))&&!holes.some(h=>x>h.left-(q.el.dataset.n?16:44)&&x<h.right+16&&y>h.top-14&&y<h.bottom+(q.el.dataset.n||q.el.dataset.t?14:46));if(q.el.classList.contains('fac')){const sp=q.el.firstChild;let on1=on;if(W){if(on){const w=sp.offsetWidth/2,CD=[[0,-31],[0,26],[-w-10,0],[w+10,0],[-w*.7,-31],[w*.7,-31],[-w*.7,26],[w*.7,26],[0,44],[-w*.7,44],[w*.7,44],[0,-50],[-w*.7,-50],[w*.7,-50],[0,62],[-w,62],[w,62]],O=pins.filter(e=>e!==q&&(e.el.dataset.n||e.el.classList.contains('eye')&&!e.vx)).map(e=>[...place(e.p,c,b),e.el.dataset.n?15:20]).concat(pins.filter(e=>e!==q&&e.fb).map(e=>[e.fb[0],e.fb[1],e.fb[2]]),pins.filter(e=>e.dp).map(e=>e.dp)),ok=d=>{const X=x+d[0],Y=y+d[1];return X-w>6&&X+w<W-6&&(W>760?Y<H-20&&!holes.some(h=>X+w+8>h.left&&X-w-8<h.right&&Y+18>h.top&&Y-18<h.bottom):Y<(holes[3]||holes[0]||{top:H}).top-20)&&!O.some(o=>Math.abs(o[0]-X)<w+o[2]-2&&Math.abs(o[1]-Y)<(o[2]>20?32:15+o[2]-2));};let k=CD[q.fk]&&ok(CD[q.fk])?q.fk:CD.findIndex(ok);q.fk=k;on1=k>=0;if(on1){const d=CD[k];q.fb=[x+d[0],y+d[1],w];sp.style.transform=`translate(calc(-50% + ${d[0].toFixed(1)}px),${(d[1]-15).toFixed(1)}px)`;sp.classList.toggle('ns',k>0);}}if(!on1)q.fb=null;}else if(q.fk!==undefined){sp.style.transform='';sp.classList.remove('ns');q.fk=undefined;q.fb=null;}q.el.classList.toggle('on',on1);}else q.el.classList.toggle('on',on);if(on)q.el.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;if(q.el.dataset.n)q.el.classList.toggle('hot',+q.el.dataset.n==hover||VIL()&&+q.el.dataset.n==S.n);}}

/* ---------- a floor from above ---------- */
const plan=$('plan'),P={u:0,img:null,ar:1650/2550,z:{s:1,x:0,y:0},T:{s:1,x:0,y:0},items:[],dirty:true};
const fit=()=>{const ph=W<=640||W<=760&&H>W,l=ph?10:W>1080&&!S.club?W*.2:30,r=ph?10:260,t=ph?74:24,b=ph?Math.max(300,H-$('info').getBoundingClientRect().top+8):24,w=W-l-r,h=H-t-b,k=Math.min(w/P.ar,h*(S.club||ph?1:1.12));const o={h:k,w:k*P.ar};o.x=l+(w-o.w)/2;o.y=t+(h-o.h)/2;return o;};
const mir=()=>!S.club&&S.n&&D.V[S.n-1].s>0;
function showFloor(){
  const F=S.club?D.CL[S.fl]:D.TY[D.V[S.n-1].t].F[S.fl],src=`cut/${S.club?S.fl:D.V[S.n-1].t+'-'+S.fl}.webp`,ord=S.club?D.orders.c:D.orders.v,m=mir();P.ar=S.club?2880/1500:1650/2550;
  let im=[...plan.children].find(q=>q.dataset.s==src+m);if(!im){im=new Image();im.dataset.s=src+m;im.alt='';im.dataset.m=m?1:'';im.draggable=false;im.src=src;plan.append(im);while(plan.children.length>5)plan.firstChild.remove();}
  const me=P.img=im;im.decode().catch(()=>{}).then(()=>{if(P.img==me){for(const q of plan.children)q.classList.toggle('on',q==me);P.dirty=true;}});
  $('pins').innerHTML=F.d.map(d=>`<button class="pin dot" data-t="${d[0]}" aria-label="${D.T[d[0]].n}, look around in 360"><i>${ord.indexOf(d[0])+1}</i><b>${D.T[d[0]].n}</b></button>`).join('')+F.z.map(d=>`<div class="pin sz"><div>${d[0]}<b>${d[1]}</b>${d[2]}</div></div>`).join('');
  const L=[...F.d.map(d=>[d[1],d[2]]),...F.z.map(d=>[d[3],d[4]])];P.items=[...$('pins').children].map((el,i)=>({el,p:L[i],sz:!el.dataset.t}));P.dirty=true;}
function drawPlan(){const o=fit(),q=P.z;for(const im of plan.children){if(!im.naturalWidth)continue;const k=o.w*q.s/im.naturalWidth,x=o.x*q.s+q.x,y=o.y*q.s+q.y;im.style.transform=im.dataset.m?`translate(${x+o.w*q.s}px,${y}px) scale(${-k},${k})`:`translate(${x}px,${y}px) scale(${k})`;}
  const m=mir();for(const i of P.items){const u=m?1-i.p[0]:i.p[0];i.el.classList.toggle('on',S.v=='plan'&&(i.sz==S.sizes));i.x=(o.x+u*o.w)*q.s+q.x;i.y=(o.y+i.p[1]*o.h)*q.s+q.y;}
  if(S.sizes){const L=P.items.filter(i=>i.sz);for(const i of L){const d=i.el.firstChild;i.w=d.offsetWidth/2+2;i.h=d.offsetHeight/2+2;}   // size labels step aside for each other
    for(let n=0;n<40;n++){let hit=0;for(let j=0;j<L.length;j++)for(let k=0;k<j;k++){const A=L[j],B=L[k],dx=A.x-B.x,dy=A.y-B.y,ox=A.w+B.w-Math.abs(dx),oy=A.h+B.h-Math.abs(dy);if(ox>.5&&oy>.5){hit=1;if(ox<oy){const t=ox/2*(dx<0?-1:1);A.x+=t;B.x-=t;}else{const t=oy/2*(dy<0?-1:1);A.y+=t;B.y-=t;}}}
      if(q.s<1.05)for(const i of L)i.x=clamp(i.x,i.w+4,W-i.w-4);if(!hit)break;}}
  for(const i of P.items)i.el.style.transform=`translate(${i.x.toFixed(1)}px,${i.y.toFixed(1)}px)`;}

/* ---------- one villa : it stays in the middle while the view goes all the way round ; every 30 degrees there is a close picture ---------- */
const VL={b:0,q:{s:1,x:0,y:0},T:{s:1,x:0,y:0},t:-1e9,s0:1,p0:[0,0]},bOf=n=>D.B.findIndex(b=>b.v.includes(n)),sideFor=()=>VIL()?'w':W/H<.9?'p':'w',tall=()=>W<=760&&H>W;
const closeCam=(b,j)=>{const p=orbit(7.5*j,'w').p,C=[...D.B[b].c,5.5],d=C.map((q,i)=>q-p[i]),l=Math.hypot(...d),f=d.map(q=>q/l),m=Math.hypot(f[0],f[1]),x=[f[1]/m,-f[0]/m,0],u=[x[1]*f[2]-x[2]*f[1],x[2]*f[0]-x[0]*f[2],x[0]*f[1]-x[1]*f[0]];return {p,f,x,u,hw:22/l,hh:22/l*9/16};};
const limV=q=>{q.s=clamp(q.s,.4,1.6);if(q.s>=1){q.x=clamp(q.x,W*(1-q.s),0);q.y=clamp(q.y,H*(1-q.s),0);}else{q.x=(1-q.s)*W/2;q.y=(1-q.s)*H*(tall()?.31:.47);}return q;};
function vilZoom(k,X,Y){const q=VL.T;if(q.s<=.401&&k<1){const n=performance.now();if(n-pull.t>350)pull=0;pull={t:n,v:(pull.v||0)-Math.log(k)};if(pull.v>.2)openSite();return;}const n=clamp(q.s*k,.4,1.6),e=n/q.s;q.x=X-(X-q.x)*e;q.y=Y-(Y-q.y)*e;q.s=n;limV(q);dirty=true;}
function vilPlace(now){const c=orbit(a,side),b=box(),C=[...D.B[VL.b].c,5.5],d=C.map((q,i)=>q-c.p[i]),k=dot(d,c.f),bx=(W-b.w)/2+(.5+dot(d,c.x)/k/c.hw/2)*b.w,by=(H-b.h)/2+(.5-dot(d,c.u)/k/c.hh/2)*b.h,q=VL.q,ph=tall();
  const pm=ph?W/2/11.8:Math.max(W/2/19.6,H/2/10.9),s=pm/(b.w/2/(c.hw*k))*q.s,X=W/2*q.s+q.x,Y=H*(ph?.31:.47)*q.s+q.y,t=clamp((now-VL.t)/1200,0,1),e=ease(t);z.s=VL.s0*(s/VL.s0)**e;z.x=VL.p0[0]+(X-VL.p0[0])*e-bx*z.s;z.y=VL.p0[1]+(Y-VL.p0[1])*e-by*z.s;zT={...z};return t<1;}
let sw=0;/* a short dip where the pictures change to another set */
function swap(fn){const me=++sw;cv.style.opacity=0;setTimeout(()=>{if(me!=sw)return;fn();const t=performance.now(),f=()=>{if(me!=sw)return;if(pair(NT()?'n':'d',a,o?wname:name)||performance.now()-t>6000){dirty=true;requestAnimationFrame(()=>requestAnimationFrame(()=>{if(me==sw)cv.style.opacity='';}));}else setTimeout(f,60);};f();},calm?0:230);}
function openVilla(n){shut();hover=0;$('card').classList.remove('on');const was=S.v,hard=S.wide||o>0||side!='w'||was=='plan',same=VL.b==bOf(n)&&was!='site';
  const go=()=>{if(S.wide||o>0){S.wide=false;o=0;oM=null;}spin=null;const c=orbit(a,'w');S.v='vil';S.club=false;S.n=n;S.fl='gf';body.dataset.v='vil';side='w';VL.b=bOf(n);if(!same){VL.q={s:1,x:0,y:0};VL.T={s:1,x:0,y:0};}
    aT=7.5*Math.round(aT/7.5);if(hard||calm){a=aT;VL.t=-1e9;}else if(!same){VL.t=performance.now();VL.s0=z.s;VL.p0=place([...D.B[VL.b].c,5.5],c,box());}P.items=[];sitePins();words();hash('villa-'+pad(n));fetchAhead();dirty=true;};
  hard?swap(go):go();}

/* ---------- the words and the menu ---------- */
function words(){const I=$('info'),v=S.n&&D.V[S.n-1];
  if(S.v=='site'&&S.wide)I.innerHTML='<h1>Surroundings</h1><p>'+(touch?'Swipe to turn, pinch to zoom, tap a landmark to see it by drone.':'Drag to turn, scroll to zoom, click a landmark to see it by drone.')+'</p>';
  else if(S.v=='site')I.innerHTML='<h1>23 villas and a clubhouse</h1><p>'+(touch?'Swipe to turn, pinch to zoom, tap a villa to open it.':'Drag to turn, scroll to zoom, click a villa to open it.')+'</p>';
  else if(VIL()){const t=D.TY[v.t];I.innerHTML=`<h1>Villa ${pad(S.n)}</h1><p class="lg">Type ${v.t}, five bedrooms on three floors. ${touch?'Swipe':'Drag'} to turn all the way round.</p><dl><div><dt>All floors</dt><dd>${t.a} m²</dd></div><div><dt>Footprint</dt><dd>${t.s} m</dd></div></dl><p class="ch" id="chf">Choose a floor</p><div class="seg" role="group" aria-labelledby="chf">${['gf','ff','ph'].map(f=>`<button data-o="${f}">${FL[f]}</button>`).join('')}</div><p class="ch" id="chl">Look around in 360</p><div class="seg" role="group" aria-labelledby="chl"><button data-look="d${pad(S.n)}">Front door</button><button data-look="y${pad(S.n)}">Back garden</button><button data-look="h${VL.b}">From above</button></div><div class="row"><button class="pill" data-back>Back to the compound</button></div>`;}
  else{const F=S.club?['cg','cf']:['gf','ff','ph'],t=v&&D.TY[v.t];I.innerHTML=(S.club?'<h1>Clubhouse</h1><p>Reception, multi-purpose hall, kids playroom and two gyms.</p>':`<h1>Villa ${pad(S.n)}</h1><p>Type ${v.t}, five bedrooms on three floors.</p><dl><div><dt>This floor</dt><dd>${t.F[S.fl].a} m²</dd></div><div><dt>All floors</dt><dd>${t.a} m²</dd></div><div><dt>Footprint</dt><dd>${t.s} m</dd></div></dl>`)+`<div class="seg" role="group" aria-label="Floor">${F.map(f=>`<button data-f="${f}" aria-pressed="${f==S.fl}">${FL[f]}</button>`).join('')}</div><div class="row"><button class="pill w" data-walk>Start the tour</button>${S.club?'<button class="pill" data-back>Back to the compound</button>':'<button class="pill" data-vil>Back to the villa</button>'}</div>`;}
  document.querySelectorAll('#tabs .ln').forEach(b=>b.setAttribute('aria-pressed',b.dataset.go==(S.v=='site'?S.wide?'wide':'site':S.club?'club':'')));$('eve').hidden=S.v!='site';$('tag').hidden=S.v=='plan';$('siz').hidden=S.v!='plan';
  $('eve').setAttribute('aria-checked',!!S.night);$('tag').setAttribute('aria-checked',S.tags);$('siz').setAttribute('aria-checked',S.sizes);}
const shut=()=>{for(const [b,p] of [['pick','list'],['walk','walks']]){$(p).hidden=true;$(b).setAttribute('aria-expanded',false);}};
function hash(h){try{history.replaceState(null,'',h?'#'+h:location.pathname+location.search);}catch(e){}}
/* out to the surroundings and back ; i : the angle that faces a landmark */
function goWide(on,i){shut();hover=0;$('card').classList.remove('on');if(fly){fly=null;body.classList.remove('fly');zT=homeZ();}if(S.v!='site')openSite();pull=0;if(on!=S.wide){S.wide=on;spin=null;aT=2*Math.round(a/2);zT=homeZ();oW=performance.now();words();hash(on?'surroundings':'');if(on)fetchAhead();}if(i!=null)turnTo(i);dirty=true;}
function turnTo(i){const d=((i-aT+45)%N+N)%N-45;if(Math.abs(d)<.5)return;if(calm){a=aT=aT+d;dirty=true;return;}spin={a,b:aT+d,d:clamp(Math.abs(d)*75,900,3000),t:0};}
function openPlan(n,fl){sw++;cv.style.opacity='';if(S.wide){S.wide=false;o=0;oM=null;spin=null;zT=homeZ();z={...zT};}shut();hover=0;$('card').classList.remove('on');const was=S.v;S.club=!n;S.n=n;S.fl=fl||(n?'gf':'cg');
  if(was=='site'){const c=orbit(a,side),p=place(n?[...mid(D.V[n-1]),5]:[53.7,10,4],c,box()),k=calm?1:2.1;P.back={...zT};zT={s:z.s*k,x:p[0]-(p[0]-z.x)*k+(W/2-p[0])*.6,y:p[1]-(p[1]-z.y)*k+(H/2-p[1])*.6};}
  S.v='plan';body.dataset.v='plan';P.z={s:1,x:0,y:0};P.T={s:1,x:0,y:0};showFloor();words();hash(n?'villa-'+pad(n):'clubhouse');}
function openSite(){shut();hover=0;$('card').classList.remove('on');if(S.v=='site')return S.wide?goWide(false):home();
  const go=()=>{sw++;S.v='site';S.n=0;S.club=false;body.dataset.v='site';const d=sideFor();if(d!=side){side=d;sharp.k=0;sharp.u='';a=aT;z=homeZ();}aT=2*Math.round(aT/2);zT=homeZ();z=calm?{...zT}:{s:z.s,x:z.x,y:z.y};P.items=[];sitePins();words();hash('');fetchAhead();dirty=true;};
  const d=W/H<.9?'p':'w';if(d!=side&&VIL())swap(()=>{const k=sw;go();sw=k;});else go();}
function home(){zT=homeZ();aT=Math.round(aT/N)*N;}
$('list').innerHTML='<h2>Villas</h2>'+['A','B','C','D'].map(t=>{const L=D.V.filter(v=>v.t==t);return `<h3><b>Type ${t}</b>, ${D.TY[t].a} m²${t=='D'?', stands alone':''}</h3><div class="g">${L.map(v=>`<button data-n="${v.n}" aria-label="Villa ${v.n}">${pad(v.n)}</button>`).join('')}</div>`;}).join('');
$('walks').innerHTML='<h2>Virtual tours</h2>'+[['entry','Villa','Every room on three floors, shown in Type A'],['club','Clubhouse','Reception, hall, playroom and gyms'],['gate','Compound walk','From the main gate along the villas to the pool'],['d01','Front doors','Stand at the door of each of the 23 villas'],['y01','Back gardens','The garden of each of the 23 villas'],['sky','Landmarks from above','Aspire, Villaggio and Education City by drone']].map(q=>`<button class="t" data-t="${q[0]}"><i data-p="${q[0]=='entry'?'living':q[0]}"></i><div><b>${q[1]}</b><span>${q[2]}</span></div></button>`).join('');
const toggle=(b,p)=>{const on=$(p).hidden;shut();$(p).hidden=!on;$(b).setAttribute('aria-expanded',on);if(on){if(p=='walks')mini.then(m=>$(p).querySelectorAll('i').forEach(i=>i.style.backgroundImage=`url(${m[i.dataset.p]})`)).catch(()=>{});$(p).querySelectorAll('.g button').forEach(q=>q.setAttribute('aria-current',+q.dataset.n==S.n));}};
$('pick').onclick=()=>toggle('pick','list');$('walk').onclick=()=>toggle('walk','walks');
$('list').onclick=e=>{const b=e.target.closest('[data-n]');if(b)openVilla(+b.dataset.n);};$('list').onpointerover=e=>{const b=e.target.closest('[data-n]');if(S.v=='site'){hover=b?+b.dataset.n:0;dirty=true;}};$('list').onpointerleave=()=>{hover=0;dirty=true;};
$('walks').onclick=e=>{const b=e.target.closest('[data-t]');if(b){shut();TOUR.open(b.dataset.t);}};
$('tabs').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.go=='site')openSite();else if(b.dataset.go=='wide'){if(!S.wide)goWide(true,28);else turnTo(Math.abs(mod(aT)-28)<12?74:28);}else if(b.dataset.go=='club'){if(!S.club)openPlan(0);}else{shut();TOUR.open('pool');}};
$('info').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.o)openPlan(S.n,b.dataset.o);else if(b.dataset.look)TOUR.open(b.dataset.look);else if('vil' in b.dataset)openVilla(S.n);else if(b.dataset.f){S.fl=b.dataset.f;showFloor();words();$('info').querySelector(`[data-f=${S.fl}]`).focus({preventScroll:true});}else if('walk' in b.dataset)TOUR.open((S.club?D.CL[S.fl]:D.TY.A.F[S.fl]).d[0][0]);else openSite();};
$('eve').onclick=()=>{S.night=S.night?0:1;words();fetchAhead();dirty=true;};$('tag').onclick=()=>{S.tags=!S.tags;words();dirty=true;};$('siz').onclick=()=>{S.sizes=!S.sizes;words();P.dirty=true;};
if(!document.fullscreenEnabled)$('full').hidden=true;$('full').onclick=()=>{(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>{});};
$('pins').onclick=e=>{const b=e.target.closest('[data-t],[data-i],[data-go]');if(!b)return;if(b.dataset.go){TOUR.open(b.dataset.go);return;}if(b.dataset.i)S.wide?turnTo(+b.dataset.i):goWide(true,+b.dataset.i);else TOUR.open(b.dataset.t);};$('lands').onclick=e=>{const b=e.target.closest('[data-t],[data-c]');if(b)b.dataset.t?TOUR.open(b.dataset.t).then(()=>b.textContent.startsWith('Padel In')&&TOUR.look(142,-18)):goWide(false);};
addEventListener('pointerdown',e=>{if(!e.target.closest('.pop,#btns'))shut();},true);

/* ---------- hands : one finger turns or moves, two fingers or the wheel zoom to the point under them ---------- */
const lim=(q,b,max)=>{q.s=clamp(q.s,1,max);const w=b.w*q.s,h=b.h*q.s,x0=(W-b.w)/2*q.s,y0=(H-b.h)/2*q.s;q.x=clamp(q.x,W-w-x0,-x0);q.y=clamp(q.y,H-h-y0,-y0);return q;};
const limP=q=>{q.s=clamp(q.s,.8,4.5);const o=fit(),mx=W*.35,x=(o.x+o.w/2)*q.s,y=(o.y+o.h/2)*q.s,rx=o.w*q.s/2+mx,ry=o.h*q.s/2+H*.3;q.x=clamp(q.x,W/2-x-rx+80,W/2-x+rx-80);q.y=clamp(q.y,H/2-y-ry+80,H/2-y+ry-80);return q;};
const zoomBy=(q,k,X,Y,L)=>{const s=q.s;let n=clamp(s*k,L==lim?1:.8,L==lim?MAX():4.5);const r=n/s;q.x=X-(X-q.x)*r;q.y=Y-(Y-q.y)*r;q.s=n;L==lim?lim(q,box(),MAX()):limP(q);};
const onHome=(X,Y)=>{const c=orbit(a,side,o,UP()),b=box(),L=[[0,0],[110,0],[0,68],[110,68]].map(q=>place([...q,6],c,b)),x=L.map(q=>q[0]),y=L.map(q=>q[1]);return X>Math.min(...x)-30&&X<Math.max(...x)+30&&Y>Math.min(...y)-40&&Y<Math.max(...y)+30;};
const past=(k,X,Y)=>{if(oM||S.wide!=(o==1)||S.wide!=(o>0))return true;const n=performance.now();if(n-pull.t>350)pull=0;const v=-Math.log(k);if(!S.wide?v>0&&zT.s<=1.0005&&z.s<1.1:v<0&&onHome(X,Y)){pull={t:n,v:(pull.v||0)+Math.abs(v)};if(pull.v>(S.wide?.3:.16))goWide(!S.wide);return true;}return false;};
function hands(el,isPlan){const pt=new Map();let moved=0,vx=0,lt=0,pinch=0,cx=0,cy=0;const T=()=>isPlan?P.T:zT,L=isPlan?limP:lim;
  const two=()=>{const [p,q]=[...pt.values()];return [Math.hypot(p.x-q.x,p.y-q.y),(p.x+q.x)/2,(p.y+q.y)/2];};
  el.addEventListener('pointerdown',e=>{if(fly||e.button>1)return;el.setPointerCapture(e.pointerId);pt.set(e.pointerId,{x:e.clientX,y:e.clientY});if(!isPlan&&spin){spin=null;aT=a;}if(pt.size==1){moved=0;vx=0;lt=e.timeStamp;}else if(pt.size==2){[pinch,cx,cy]=two();moved=99;}el.classList.add('held');});
  el.addEventListener('pointermove',e=>{const p=pt.get(e.pointerId);if(!p){if(!isPlan&&e.pointerType=='mouse')point(e.clientX,e.clientY);return;}const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;moved+=Math.abs(dx)+Math.abs(dy);if(moved<6)return;const q=T();
    if(!isPlan&&VIL()){hover=0;$('card').classList.remove('on');if(pt.size==2){const [d,x,y]=two();vilZoom(d/pinch,x,y);pinch=d;return;}if(VL.T.s>1){VL.T.y+=dy;limV(VL.T);}const da=-dx*(W<700?.06:.032);aT+=da;const dt=Math.max(4,e.timeStamp-lt);lt=e.timeStamp;vx=vx*.6+da/dt*.4;dirty=true;return;}
    if(pt.size==2){const [d,x,y]=two();q.x+=x-cx;q.y+=y-cy;if(isPlan||!past(d/pinch,x,y))zoomBy(q,d/pinch,x,y,L);pinch=d;cx=x;cy=y;return;}
    if(isPlan){q.x+=dx;q.y+=dy;limP(q);return;}
    hover=0;$('card').classList.remove('on');let over=dx;if(q.s>HZ()*1.12){const x=q.x;q.x+=dx;q.y+=dy;lim(q,box(),MAX());over=dx-(q.x-x);}const da=-over*(W<700?.055:.034)/Math.sqrt(q.s);aT+=da;const dt=Math.max(4,e.timeStamp-lt);lt=e.timeStamp;vx=vx*.6+da/dt*.4;});
  const up=e=>{if(!pt.delete(e.pointerId))return;if(!pt.size){el.classList.remove('held');if(!isPlan){if(moved<6&&e.type=='pointerup'){const n=villaAt(pickAt(e.clientX,e.clientY));if(S.wide||o>0){if(n&&o==1)goWide(false);}else if(n==99)TOUR.open('club');else if(n&&!(VIL()&&n==S.n))openVilla(n);else if(VIL())settle(0);}else settle(e.timeStamp-lt<60?vx*260:0);}}};
  el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
  el.addEventListener('wheel',e=>{e.preventDefault();if(fly)return;const k=e.deltaMode==1?16:1;const f=Math.exp(-clamp(e.deltaY*k,-160,160)*(e.ctrlKey?.011:.0022));if(!isPlan&&VIL())vilZoom(f,e.clientX,e.clientY);else if(isPlan||!past(f,e.clientX,e.clientY))zoomBy(T(),f,e.clientX,e.clientY,L);},{passive:false});
  el.addEventListener('dblclick',e=>{if(isPlan)zoomBy(P.T,1.7,e.clientX,e.clientY,limP);});}
const settle=v=>{if(VIL()){aT=7.5*Math.round((aT+clamp(v,-9,9))/7.5);return;}aT=2*Math.round((aT+clamp(v,-9,9))/2);};
function point(X,Y){if(S.v!='site'&&!VIL()||fly)return;if(S.wide||o>0){cv.classList.toggle('hit',o==1&&!!villaAt(pickAt(X,Y)));return;}const n=villaAt(pickAt(X,Y)),h=VIL()&&n==S.n?0:n;if(h!=hover){hover=h;dirty=true;const c=$('card');cv.classList.toggle('hit',!!h);c.classList.toggle('on',!!h);if(h)c.innerHTML=h==99?'<strong>Clubhouse</strong><span>Hall, playroom and two gyms</span><span>Click to go inside</span>':`<strong>Villa ${pad(h)}</strong><span>Type ${D.V[h-1].t}, ${D.TY[D.V[h-1].t].a} m²</span><span>Click to open it</span>`;}
  if(h){const c=$('card');c.style.transform=`translate(${Math.min(X+22,W-260)}px,${Math.min(Y+18,H-130)}px)`;}}
cv.addEventListener('pointerleave',()=>{hover=0;$('card').classList.remove('on');dirty=true;});hands(cv,false);hands(plan,true);
addEventListener('keydown',e=>{if($('tour').open)return;const k=e.key;if(k=='Escape'){if(!$('list').hidden||!$('walks').hidden)shut();else if(S.v=='plan'&&S.n)openVilla(S.n);else if(S.v!='site')openSite();else if(S.wide)goWide(false);return;}if(e.target!=cv&&e.target!=body)return;if(VIL()){const d={ArrowLeft:7.5,ArrowRight:-7.5}[k];if(d)aT=7.5*Math.round(aT/7.5)+d;else if(k=='+'||k=='=')vilZoom(1.25,W/2,H/2);else if(k=='-')vilZoom(.8,W/2,H/2);else return;e.preventDefault();}else if(S.v=='site'){if(k=='ArrowLeft')aT=2*Math.round(aT/2)+2;else if(k=='ArrowRight')aT=2*Math.round(aT/2)-2;else if(k=='+'||k=='=')zoomBy(zT,1.35,W/2,H/2,lim);else if(k=='-'){if(!S.wide&&zT.s<=1.0005)goWide(true);else zoomBy(zT,1/1.35,W/2,H/2,lim);}else return;e.preventDefault();}});

/* ---------- every frame ---------- */
function size(){W=innerWidth;H=innerHeight;dpr=Math.min(devicePixelRatio||1,2);const s=S.v=='plan'?side:sideFor();const at0=!hgt||s!=side||S.v=='site'&&Math.abs(zT.s-HZ())<.002&&!fly;if(s!=side){side=s;sharp.k=0;sharp.u='';if(hgt)fetchAhead();}const k=Math.min(1,2880/(Math.max(W,H)*dpr));cv.width=Math.round(W*dpr*k);cv.height=Math.round(H*dpr*k);if(at0){zT=homeZ();if(!fly)z=homeZ();}lim(zT,box(),MAX());lim(z,box(),MAX());limP(P.T);dirty=P.dirty=true;}
const glide=(q,t,k)=>{const d=Math.abs(t.s-q.s)/q.s*600+Math.abs(t.x-q.x)+Math.abs(t.y-q.y);if(d<.15){if(d){Object.assign(q,t);return true;}return false;}q.s+=(t.s-q.s)*k;q.x+=(t.x-q.x)*k;q.y+=(t.y-q.y)*k;return true;};
function frame(now){requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000);last=now;if($('tour').open)return;
  if(S.v=='plan'){if(glide(P.z,P.T,calm?1:near(dt,11))||P.dirty){P.dirty=false;drawPlan();}}
  if(S.v=='site'||VIL()||z.s!=zT.s||dirty){
    if(VIL()){if(Math.abs(aT-a)>.0015){a+=(aT-a)*(calm?1:near(dt,cv.classList.contains('held')?16:5.5));dirty=true;}else if(a!=aT){a=aT;dirty=true;}if(glide(VL.q,VL.T,calm?1:near(dt,11)))dirty=true;if(dirty||now-VL.t<1300){dirty=true;vilPlace(now);}
      const j=Math.round(a/7.5),u=`close/${pad(VL.b)}k${pad(((j%12)+12)%12)}`,x=Math.abs(a-7.5*j)*4,w=clamp((x-1.5)/5.5,0,1);need(u,true);if(sharp.u!=u){sharp.k=Math.max(0,sharp.k-dt/.16);dirty=true;if(!sharp.k){sharp.u=u;sharp.c=closeCam(VL.b,j);}}else{const g=tex.has(u)?1-w*w*(3-2*w):0,k=g>sharp.k?Math.min(g,sharp.k+dt/.25):g;if(k!=sharp.k){sharp.k=k;dirty=true;}}}
    else if(fly){const t=clamp((now-fly.t)/fly.d,0,1),e=1-(1-t)**3;a=fly.a*(1-e);z.s=HZ()*(1+.42*(1-e));z.x=(1-z.s)*W/2;z.y=(1-z.s)*H/2;dirty=true;if(t==1){fly=null;a=aT=0;z={...zT};body.classList.remove('fly');}}
    else{if(o!=+S.wide||oM){const m=S.night?'n':'d',have=()=>tex.has(S.wide?wname(side,m,ev(a)):name(side,m,mod(2*Math.round(a/2))));   // wait for the picture at the far end, then move
        if(!oM&&(have()||now-oW>9000)){if(calm||!have())o=+S.wide;else oM={t:now,d:1700,f:o,g:+S.wide};dirty=true;}
        else if(oM&&oM.g!=+S.wide)oM={t:now,d:1700*Math.max(.25,Math.abs(o-+S.wide)),f:o,g:+S.wide};if(oM){const t=clamp((now-oM.t)/oM.d,0,1);o=oM.f+(oM.g-oM.f)*t*t*t*(t*(6*t-15)+10);if(t==1){o=oM.g;oM=null;}dirty=true;}}
      if(spin){const live=o==1&&S.wide&&!oM;if(live&&!spin.t){spin.t=now;spin.a=a;}if(spin.t){const t=clamp((now-spin.t)/spin.d,0,1);a=aT=spin.a+(spin.b-spin.a)*ease(t);if(t==1){a=aT=spin.b;spin=null;}dirty=true;}}
      else if(Math.abs(aT-a)>.0015){a+=(aT-a)*(calm?1:near(dt,cv.classList.contains('held')?16:5.500));dirty=true;}else if(a!=aT){a=aT;dirty=true;}
      if(glide(z,zT,calm?1:near(dt,S.v=='plan'||oM?5:11)))dirty=true;}
    if(nk!=NT()){const wn=o==1,ok=!NT()||pair('n',a,wn?wname:name);if(!NT()||ok&&tex.has(wn?wname(side,'n',ev(a)):name(side,'n',mod(Math.round(a)-(side=='p'?mod(Math.round(a))%2:0))))){nk=clamp(nk+(NT()?dt:-dt)/(calm?.01:.9),0,1);if(Math.abs(nk-NT())<.001)nk=NT();dirty=true;}want('n');}
    want(NT()?'n':'d');if(nk>0&&nk<1)want('d');
    const still=a==aT&&!fly&&!spin&&!oM&&o==+S.wide&&nk==S.night&&S.v=='site',i=mod(Math.round(a)),u=o==1?`wides/${S.night?'n':'d'}${pad(i)}`:`sharp/${S.night?'n':'d'}${pad(i)}.webp`;
    if(!VIL()){if(still&&side=='w'&&i%2==0&&(!touch||z.s>HZ()*1.12)&&sharp.u!=u&&sharp.k==0){sharp.u=u;sharp.c=null;sharp.i=i;sharp.w=+(o==1);sharp.t=now;}
    if(sharp.u){const on=still&&sharp.u==u&&tex.has(u);if(still&&sharp.u==u&&now-sharp.t>120)need(u,true);const k=clamp(sharp.k+(on?dt/.22:-dt/.16),0,1);if(k!=sharp.k){sharp.k=k;dirty=true;}if(!k&&sharp.u!=u)sharp.u='';}}
    if(hover&&hover!=99)hv=hover;const h=clamp(hk+(hover&&hover!=99?dt:-dt)/.18,0,1);if(h!=hk){hk=h;dirty=true;}
    if(dirty&&hgt){dirty=false;paint();if(S.v!='plan')movePins();nt=now;if(nudge){nudge=0;dirty=true;}sweep();}}}
addEventListener('resize',size);cv.addEventListener('webglcontextlost',e=>{e.preventDefault();});cv.addEventListener('webglcontextrestored',()=>{tex.clear();sharp.k=0;sharp.u='';initGL();dirty=true;});

/* ---------- 360 rooms ---------- */
const mini=grab('pano/mini.json').then(b=>b.text()).then(JSON.parse);mini.catch(()=>{});
const TOUR=(()=>{const dl=$('tour'),tv=$('tv'),c=tv.querySelector('canvas'),way=$('way');$('tcap').innerHTML=$('cap').innerHTML;$('tcap').firstElementChild.classList.add('c');
  let g=null,u={},at='',yaw=0,pit=0,fov=110.5,fT=110.5,vy=0,vp=0,cur=null,old=null,mv=null,turn=null,hot=[],dirt=true,lt=0,id=0,play=null,m=1,tn=12,known=false,sk='',back='';const held=new Map();
  function init(){if(g)return g;g=c.getContext('webgl2',{alpha:false,antialias:false});if(!g)return null;const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,'#version 300 es\nprecision highp float;\n'+s);g.compileShader(o);return o;},p=g.createProgram();
    g.attachShader(p,sh(g.VERTEX_SHADER,'out vec2 v;void main(){v=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(v,0.,1.);}'));
    g.attachShader(p,sh(g.FRAGMENT_SHADER,`in vec2 v;out vec4 o;uniform sampler2D A,B;uniform vec2 h;uniform vec3 r,u,f,oA,oB;uniform float k,m;
      vec3 s(sampler2D t,vec3 d,vec3 q){float b=dot(q,d);d=normalize(q+d*(-b+sqrt(b*b-dot(q,q)+1.)));return textureLod(t,vec2(.5+atan(d.x*m,d.y)*.15915494,.5-asin(clamp(d.z,-1.,1.))*.31830989),0.).rgb;}
      void main(){vec3 d=normalize(f+r*v.x*h.x+u*v.y*h.y);vec3 c=s(A,d,oA);if(k<1.)c=mix(s(B,d,oB),c,k);o=vec4(c,1.);}`));g.linkProgram(p);g.useProgram(p);g.bindVertexArray(g.createVertexArray());for(const n of ['A','B','h','r','u','f','oA','oB','k','m'])u[n]=g.getUniformLocation(p,n);g.uniform1i(u.A,0);g.uniform1i(u.B,1);return g;}
  c.addEventListener('webglcontextlost',e=>{e.preventDefault();g=null;cur=old=null;});c.addEventListener('webglcontextrestored',()=>{if(dl.open)go(at,{});});
  const put=b=>{const t=g.createTexture();g.activeTexture(g.TEXTURE2);g.bindTexture(g.TEXTURE_2D,t);g.texImage2D(g.TEXTURE_2D,0,g.RGB8,g.RGB,g.UNSIGNED_BYTE,b);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.REPEAT);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);b.close&&b.close();return t;};
  const packs=new Map(),big=k=>{let b=packs.get(k);if(!b){b=grab(`pano/${k}.webp`);packs.set(k,b);b.catch(()=>packs.delete(k));if(packs.size>16)packs.delete(packs.keys().next().value);}return b;};
  const low=async k=>{const q=(await mini)[k];return bitmap(await (await fetch(q)).blob());};
  const wide=()=>touch||g.getParameter(g.MAX_TEXTURE_SIZE)<6144?4096:0,wrap=x=>((x+180)%360+360)%360-180;
  const K=k=>k=='door'?'d'+pad(tn):k=='yard'?'y'+pad(tn):k,W_=k=>D.T[k].w.map(K),sor=k=>D.T[k].k||D.T[k].g,order=()=>D.orders[sor(at)],basis=()=>{const y=yaw*R,p=pit*R,q=Math.cos(p);return {f:[Math.sin(y)*q,Math.cos(y)*q,Math.sin(p)],r:[Math.cos(y),-Math.sin(y),0],u:[-Math.sin(y)*Math.sin(p),-Math.cos(y)*Math.sin(p),q]};};
  /* the ways on : a mark on the floor towards the next place ; stairs for another floor */
  const ST={gf:[7.3,5.6],ff:[7.3,5.6],ph:[7.3,8.9],cg:[11.8,5.4],cf:[11.8,5.4]};
  /* where a lift or a flight of stairs is in sight : its place, the height its sign hangs at, and the floors it goes to (1 up, -1 down) */
  const LIFT=[5.9,7.27],CL_=[22.3,9.3],LV={lobby:[['Lift',LIFT,.1,['lobby1',1],['sitting',1]],['Stairs',[6.6,5.55],-.25,['lobby1',1]]],
    lobby1:[['Lift',LIFT,.1,['sitting',1],['lobby',-1]],['Stairs',[6.35,5.6],-.3,['sitting',1]],['Stairs',[6.2,9.3],-.55,['lobby',-1]]],
    sitting:[['Lift',LIFT,.1,['lobby1',-1],['lobby',-1]],['Stairs',[6.3,9.2],-.75,['lobby1',-1]]],
    club:[['Lift',CL_,.1,['sitting2',1]],['Stairs',[19.55,4.5],-.35,['sitting2',1]]],clublounge:[['Stairs',[19.6,3.4],-.1,['sitting2',1]]],sitting2:[['Lift',CL_,.1,['club',-1]],['Stairs',[14.95,4.95],-.75,['club',-1]]]};
  const FN={gf:'ground floor',ff:'first floor',ph:'penthouse',cg:'ground floor',cf:'first floor'},floors=k=>(LV[k]||[]).flatMap(([n,p,z,...T])=>T.map(([t,u],i)=>({k:t,n,p,z,u,t:(i-(T.length-1)/2)*42})));
  function toward(k){const s=D.T[at],t=D.T[k];if(s.to&&s.to[k])return s.to[k];if(at=='pool'&&k=='cabana')return [38.6,9.5];if(at=='cabana'&&k=='pool')return [38,8.1];if(s.g!=t.g||s.f&&s.f!=t.f){if(s.g=='o')return [53.700,12.5];if(t.g=='o')return [18.3,12];return ST[s.f];}return t.p;}
  function mark(){const s=D.T[at],O=order();$('tname').textContent=s.n;$('tsub').textContent=(s.g=='v'?(known?`Villa ${pad(tn)}, `:'')+(known&&D.V[tn-1].t!='A'?FL[s.f]+', shown in Type A':FL[s.f]):s.g=='c'?'Clubhouse, '+FL[s.f].toLowerCase():s.g=='a'?'Landmarks':s.g=='h'?'From above':s.k=='d'?'Front doors':s.k=='y'?'Back gardens':'Outdoors');
    $('tclub').hidden=s.g=='c';if(sk!=sor(at)){sk=sor(at);$('strip').innerHTML=O.map((q,i)=>`<button data-t="${q}">${sk=='o'||sk=='v'||sk=='c'||sk=='a'?`<i>${i+1}</i>`:''}${D.T[q].q&&sk!='o'?D.T[q].q2||D.T[q].n:D.T[q].n}</button>`).join('');}
    for(const b of $('strip').children){const on=b.dataset.t==at;b.setAttribute('aria-current',on);if(on)$('strip').scrollTo({left:b.offsetLeft-$('strip').offsetLeft-$('strip').clientWidth/2+b.offsetWidth/2,behavior:calm?'auto':'smooth'});}
    if(s.m){way.innerHTML=s.m.map(q=>`<button class="lm" ${q[2]?`data-t="${q[2]}"`:'disabled'} tabindex="-1"><span><b>${q[0]}</b>${drive(q[0])||q[1]}</span></button>`).join('');hot=s.m.map((q,i)=>{const d=q[3],n=Math.hypot(...d),el=way.children[i];return {el,k:q[2],d:d.map(e=>e/n),w:el.offsetWidth||el.firstChild.offsetWidth,l:i};});dirt=true;return;}
    const FS=floors(at),WW=W_(at).filter(k=>!FS.some(q=>q.k==k));way.innerHTML=FS.map(q=>`<button class="fl" data-t="${q.k}" style="--t:${q.t}px" tabindex="-1" aria-label="${q.n} ${q.u>0?'up':'down'} to the ${FN[D.T[q.k].f]}"><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${q.u>0?'M12 20V5M5.5 11.500 12 5l6.500 6.500':'M12 4v15M5.500 12.500 12 19l6.500-6.500'}"/></svg>${q.n} to ${FN[D.T[q.k].f]}</span></button>`).join('')+WW.map(k=>{const t=D.T[k],up=s.f&&t.f&&s.f!=t.f;return `<button data-t="${k}" tabindex="-1"><i></i><span>${up?(s.f<t.f&&s.g=='c'?'Down to ':s.g=='c'?'Up to ':['gf','ff','ph'].indexOf(t.f)>['gf','ff','ph'].indexOf(s.f)?'Up to ':'Down to ')+(t.f=='ph'?'the penthouse':'the '+FL[t.f].toLowerCase()):s.g!=t.g&&t.g=='v'?'Go inside':s.g=='v'&&t.g=='o'?(t.k=='y'?'Back garden':'Front door'):s.k=='d'&&t.k=='y'&&s.v==t.v?'Back garden':s.k=='y'&&t.k=='d'&&s.v==t.v?'Front door':t.q2||t.n}</span></button>`;}).join('');
    hot=FS.map((q,i)=>{const x=(q.p[0]-s.p[0])*m,y=q.p[1]-s.p[1],l=Math.hypot(x,y),d=[x,y,q.z],n=Math.hypot(...d),el=way.children[i];return {el,k:q.k,d:d.map(e=>e/n),w:el.firstChild.offsetWidth,l,t:q.t};}).concat(WW.map((k,i)=>{i+=FS.length;const p=toward(k),x=(p[0]-s.p[0])*m,y=p[1]-s.p[1],l=Math.hypot(x,y)||1,q=clamp(l,1.7,s.g=='o'?9:3.1),d=[x/l*q,y/l*q,-1.42],n=Math.hypot(...d),el=way.children[i];return {el,k,d:d.map(e=>e/n),w:el.querySelector('span').offsetWidth,l};}).sort((p,q)=>p.l-q.l));dirt=true;}
  async function go(k,o){const me=++id,s=D.T[k],p=at&&D.T[at];$('tmsg').hidden=true;if(!init()){msg('This browser cannot show the 360 view. Try a current Chrome, Safari, Edge or Firefox.');return;}
    const full=big(k).then(b=>bitmap(b,wide())),wait=setTimeout(()=>me==id&&msg('Loading the room'),900);full.catch(()=>{});let b=null,hi=true;
    b=await Promise.race([full.catch(()=>null),new Promise(r=>setTimeout(r,o.walk?420:160))]);if(!b){hi=false;try{b=await low(k);}catch(e){try{b=await full;hi=true;}catch(x){}}}
    clearTimeout(wait);if(me!=id||!dl.open)return;if(!b){msg('This room did not load. Check the connection, then pick it again.');stop();return;}$('tmsg').hidden=true;
    if(old)g.deleteTexture(old);old=cur;cur=put(b);at=k;let v=null;if(o.walk&&!calm&&p&&p.g==s.g&&p.f==s.f&&s.g!='a'&&s.g!='h'){const x=(s.p[0]-p.p[0])*m,y=s.p[1]-p.p[1],l=Math.hypot(x,y)||1;v=[x/l,y/l,0];}
    mv=old&&!calm?{t:performance.now(),d:v?950:600,v}:null;if(!mv&&old){g.deleteTexture(old);old=null;}
    const h=s.h*m+(o.out?180:0);if(o.walk)fT=110.5;if(o.set||!v){turn=null;vy=vp=0;yaw=h;pit=-5;}else if(o.face)turn={t:performance.now(),d:1500,y:yaw,dy:wrap(h-yaw),p:pit};
    mark();if(!hi)full.then(f=>{if(me!=id||!dl.open||!g){f.close();return;}const t=put(f);if(cur!=old)g.deleteTexture(cur);cur=t;dirt=true;}).catch(()=>{});
    [...new Set([...W_(k),...floors(k).map(q=>q.k)])].forEach(q=>big(q).catch(()=>{}));if(play)next();}
  const msg=t=>{$('tmsg').textContent=t;$('tmsg').hidden=false;};
  function next(){clearTimeout(play.t);play.t=setTimeout(()=>{if(!play)return;if(!calm)turn={t:performance.now(),d:6500,y:yaw,dy:80,p:pit,slow:1};play.t=setTimeout(()=>{if(!play)return;const O=order(),j=O.indexOf(at)+1;j<O.length?go(O[j],{walk:W_(at).includes(O[j]),face:1}):stop();},calm?5000:6700);},1300);}
  function stop(){if(play)clearTimeout(play.t);play=null;$('tplay').textContent='Play the tour';}
  function draw(now){if(!dl.open)return;requestAnimationFrame(draw);const dt=Math.min(.05,(now-lt)/1000);lt=now;if(Math.abs(fT-fov)>.03){fov+=(fT-fov)*near(dt,12);dirt=true;}
    if(turn){const t=clamp((now-turn.t)/turn.d,0,1),e=turn.slow?t:ease(t);yaw=turn.y+turn.dy*e;pit=turn.p+(-5-turn.p)*e;dirt=true;if(t==1)turn=null;}else if(!held.size&&(Math.abs(vy)>.4||Math.abs(vp)>.4)){yaw+=vy*dt;pit+=vp*dt;const q=Math.exp(-dt*4.5);vy*=q;vp*=q;dirt=true;}
    pit=clamp(pit,-80,80);if(mv)dirt=true;if(!dirt||!g||!cur)return;dirt=false;const w=tv.clientWidth,h=tv.clientHeight,px=Math.min(devicePixelRatio||1,2);if(c.width!=Math.round(w*px)||c.height!=Math.round(h*px)){c.width=Math.round(w*px);c.height=Math.round(h*px);}
    const hx=Math.tan(fov/2*R)*w/Math.hypot(w,h),hy=hx*h/w,b=basis();let k=1,oA=[0,0,0],oB=[0,0,0];if(mv){k=clamp((now-mv.t)/mv.d,0,1);const e=ease(k);if(mv.v){oB=mv.v.map(q=>q*.62*e);oA=mv.v.map(q=>-q*.34*(1-e));}}
    g.viewport(0,0,c.width,c.height);g.activeTexture(g.TEXTURE1);g.bindTexture(g.TEXTURE_2D,old||cur);g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,cur);g.uniform2f(u.h,hx,hy);for(const [n,q] of [['r',b.r],['u',b.u],['f',b.f],['oA',oA],['oB',oB]])g.uniform3fv(u[n],q);g.uniform1f(u.k,mv?ease(k):1);g.uniform1f(u.m,m);g.drawArrays(g.TRIANGLES,0,3);
    if(mv&&k==1){mv=null;g.deleteTexture(old);old=null;dirt=true;}
    const taken=[];for(const s of hot){const zz=dot(s.d,b.f),X=(dot(s.d,b.r)/zz/hx+1)/2*w,Y=(1-dot(s.d,b.u)/zz/hy)/2*h,on=zz>.12&&X>-40&&X<w+40&&Y>60&&Y<h-100&&!mv,few=s.t==null&&taken.some(q=>Math.abs(q[0]-X)<(q[2]+s.w)/2+8&&Math.abs(q[1]-Y)<44);s.el.classList.toggle('on',on);s.el.classList.toggle('few',few);if(on){if(!few)taken.push([X,Y+(s.t!=null?s.t-30:0),s.w]);s.el.style.transform=`translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`;}}}
  const per=()=>2*fov/Math.hypot(tv.clientWidth,tv.clientHeight)*.62;let tm=0,pd=0;
  tv.addEventListener('pointerdown',e=>{tv.setPointerCapture(e.pointerId);held.set(e.pointerId,{x:e.clientX,y:e.clientY});turn=null;stop();vy=vp=0;tm=e.timeStamp;if(held.size==2){const [p,q]=[...held.values()];pd=Math.hypot(p.x-q.x,p.y-q.y);}tv.classList.add('held');});
  tv.addEventListener('pointermove',e=>{const p=held.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;if(held.size==2){const [q,r]=[...held.values()],d=Math.hypot(q.x-r.x,q.y-r.y);zoom(pd/d,(q.x+r.x)/2,(q.y+r.y)/2);if(!walking)fov=fT;pd=d;dirt=true;return;}const k=per(),dt=Math.max(4,e.timeStamp-tm)/1000;tm=e.timeStamp;yaw-=dx*k;pit+=dy*k;vy=vy*.5-dx*k/dt*.5;vp=vp*.5+dy*k/dt*.5;dirt=true;});
  const up=e=>{if(!held.delete(e.pointerId))return;if(e.timeStamp-tm>70)vy=vp=0;if(!held.size)tv.classList.remove('held');};tv.addEventListener('pointerup',up);tv.addEventListener('pointercancel',up);
  tv.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY*(e.deltaMode==1?16:1),-120,120)*(e.ctrlKey?.008:.0016)),e.clientX,e.clientY);},{passive:false});$('tin').onclick=()=>zoom(.82,tv.clientWidth/2,tv.clientHeight/2);$('tout').onclick=()=>fT=clamp(fT/.82,48,118);
  tv.addEventListener('keydown',e=>{const q={ArrowLeft:[-14,0],ArrowRight:[14,0],ArrowUp:[0,9],ArrowDown:[0,-9]}[e.key];if(!q)return;e.preventDefault();stop();turn={t:performance.now(),d:260,y:yaw,dy:q[0],p:pit};pit=clamp(pit+q[1],-80,80);turn.p=pit;if(q[1])turn=null;dirt=true;});
  function to(k,w){if(k==at)return;stop();const s=D.T[at],t=D.T[k],link=W_(at).includes(k);if(t.g!=s.g)return open(k,s.v&&t.g=='v'?s.v:0,s.g=='v'&&t.k=='d');return go(k,{walk:link,face:!w});}
  const pick=e=>{const b=e.target.closest('[data-t]');if(b)to(b.dataset.t,!!e.target.closest('#way'));};
  /* zooming in walks on : once the view has come close, step to the next point that lies that way */
  let calmAt=0,walking=0;function zoom(k,X,Y){const now=performance.now();if(walking||mv||now<calmAt){calmAt=Math.max(calmAt,now+(walking||mv?260:170));return;}
    const w=tv.clientWidth,h=tv.clientHeight,hx=Math.tan(fov/2*R)*w/Math.hypot(w,h),b=basis(),x=(X/w*2-1)*hx,y=(1-Y/h*2)*hx*h/w,d=b.f.map((q,i)=>q+b.r[i]*x+b.u[i]*y),g=Math.atan2(d[0],d[1]);
    const near_=hot.filter(q=>q.k).map(q=>({k:q.k,a:Math.abs(wrap((Math.atan2(q.d[0],q.d[1])-g)/R)),l:q.l})).filter(q=>q.a<42).sort((p,q)=>p.a+p.l*.35-q.a-q.l*.35)[0];
    fT=clamp(fT*k,near_?70:48,118);if(k<1&&near_&&fT<=78){walking=1;const end=()=>{walking=0;fT=Math.max(fT,110.5);calmAt=performance.now()+(mv?950:420);};Promise.resolve(to(near_.k,true)).then(end,end);}}
  way.onclick=pick;$('strip').onclick=pick;
  $('tplay').onclick=()=>{if(play)return stop();play={};$('tplay').textContent='Stop';next();};$('tend').onclick=()=>dl.close();$('tclub').onclick=()=>to('club');dl.addEventListener('close',()=>{stop();id++;if(g){if(cur)g.deleteTexture(cur);if(old)g.deleteTexture(old);}cur=old=null;mv=null;at='';sk='';walking=0;dirty=P.dirty=true;});new ResizeObserver(()=>dirt=true).observe(tv);
  function open(k,n,out){const t=D.T[k];if(t.g=='v'){tn=n||S.n||12;known=!!(n||S.n);}m=t.g=='v'&&D.V[tn-1].s>0?-1:1;stop();sk='';if(dl.open)fov=fT=110.5;if(!dl.open){fov=fT=110.5;at='';dl.showModal();lt=performance.now();requestAnimationFrame(draw);}else at='';
    $('tname').textContent=t.n;$('tsub').textContent='';tv.focus({preventScroll:true});return go(k,{set:1,out});}
  return {open,get at(){return at;},look(y,p,f){yaw=y;pit=p||0;if(f)fov=fT=f;turn=null;dirt=true;},zoom,get yaw(){return yaw;},get fov(){return fov;},get m(){return m;},hot:()=>hot,get busy(){return !!mv||!!walking;}};})();

/* ---------- start ---------- */
async function start(){
  const fail=t=>{const p=$('load').querySelector('p');p.textContent=t;p.hidden=false;};
  if(!gl)return fail('This browser cannot show the 3D view. Try a current Chrome, Safari, Edge or Firefox.');
  size();const H_=location.hash,hv_=H_.match(/^#villa-(\d\d)$/),n=hv_&&+hv_[1]>0&&+hv_[1]<24?+hv_[1]:0,club=H_=='#clubhouse',near1=n||club||H_=='#compound',film=$('film'),show=!near1&&!calm&&H_!='#surroundings';
  if(n)side='w';if(!near1){S.wide=true;o=1;a=aT=28;zT=homeZ();z=homeZ();}
  const bar=$('load').querySelector('i'),first=near1?name(side,'d',0):wname(side,'d',28),J=[];let done=0;const step_=p=>{J.push(p.then(q=>{bar.style.width=++done/J.length*100+'%';return q;}));return J[J.length-1];};let reel=false;
  try{const hm=async(u,w,h)=>{const b=await bitmap(await grab(u)),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(b,0,0);const d=x.getImageData(0,0,w,h).data,o=new Float32Array(w*h);for(let i=0;i<o.length;i++)o[i]=d[i*4]*.06;return o;};
    step_(hm('h.webp',NX,NY).then(q=>{hgt=q;}));step_(hm('h2.webp',MX,MY).then(q=>{hg2=q;}));step_(blob(fileOf(first).f));if(!near1)step_(blob(fileOf(wname(side,'d',34)).f));
    if(show)step_(Promise.race([grab(`intro/${side}.mp4`,1),new Promise((q,x)=>setTimeout(x,15000))]).then(b=>new Promise((q,x)=>{film.src=URL.createObjectURL(b);film.oncanplaythrough=q;film.onerror=x;setTimeout(x,5000);film.load();})).then(()=>{reel=true;},()=>{}));
    await Promise.all(J);initGL();await need(first,!near1);}
  catch(e){console.error(e);return fail('The 3D view did not load. Check the connection, then open the page again.');}
  /* a sign-in in front of the page is waited for, so that the opening is seen */
  while(document.documentElement.classList.contains('cl-locked'))await new Promise(r=>setTimeout(r,150));
  sitePins();words();last=performance.now();const reveal=()=>{body.classList.remove('fly');dirty=true;};
  if(near1||!reel){$('load').classList.add('off');reveal();if(n)openVilla(n);else if(club)openPlan(0);film.remove();}
  else{let over=false;const end=()=>{if(over)return;over=true;film.classList.add('off');setTimeout(()=>film.remove(),700);reveal();};film.classList.add('on');film.onended=end;film.onpointerdown=end;addEventListener('keydown',end,{once:true});
    setTimeout(()=>film.play().then(()=>{$('load').classList.add('off');setTimeout(end,(film.duration||6)*1000+2500);},()=>{$('load').classList.add('off');end();}),450);}
  requestAnimationFrame(frame);fetchAhead();}
addEventListener('hashchange',()=>{const h=location.hash.match(/^#villa-(\d\d)$/),n=h?+h[1]:0;if($('tour').open)$('tour').close();if(n>0&&n<24)openVilla(n);else if(location.hash=='#clubhouse')openPlan(0);else if(location.hash=='#surroundings')S.wide||goWide(true,28);else if(S.v!='site'||S.wide)openSite();});
window.__m={goWide,turnTo,lands,get lands_(){return lands;},get o(){return o;},set o(v){o=v;dirty=true;},get oM(){return oM;},get spin(){return spin;},VL,openVilla,vilZoom,closeCam,blobs,busy,get aT(){return aT;},set aT(v){aT=v;},get side(){return side;},paint,S,TOUR,openPlan,openSite,get a(){return a;},set a(v){a=aT=v;dirty=true;},z,zT:()=>zT,setZ(s,x,y){zT={s,x,y};},pickAt,villaAt,place,orbit,box,mid,D,tex,sharp,P};
start();
}
