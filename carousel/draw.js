/* Capstone carousel renderer: one slide object -> one 1080x1350 canvas. Preview and download use the same drawing.
   Used by carousel/index.html and tools/carousel/render.js. */
(function(){
const W=1080,H=1350,M=88,NAVY='#003850',TEAL='#45828C';
const TONE={
  white:{bg:'#fff',title:NAVY,body:'#3B4A51',accent:TEAL,line:'#C0C2CB',logo:'navy',mark:.16},
  navy:{bg:NAVY,title:'#fff',body:'#D6E1E5',accent:'#A8CCD2',line:'rgba(255,255,255,.3)',logo:'white',mark:.2},
  teal:{bg:TEAL,title:'#fff',body:'#fff',accent:'#D3E8EB',line:'rgba(255,255,255,.4)',logo:'white',mark:.3}};
const ROOT=new URL('../',document.currentScript.src).href, A=ROOT+'carousel/assets/', F=ROOT+'brand/assets/fonts/';
const IMG={},photos=new Map();
const load=src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('Could not load '+src.slice(0,80)));i.src=src});
let ready;
function init(){return ready=ready||(async()=>{
  const fonts=[['C Play','Playfair/PlayfairDisplay-Medium.ttf',{}],['C Play','Playfair/PlayfairDisplay-MediumItalic.ttf',{style:'italic'}],
    ['C Nova','ProximaNova/ProximaNova-Regular.otf',{weight:'400'}],['C Nova','ProximaNova/ProximaNova-Bold.otf',{weight:'700'}],
    ['C Taj','Tajawal/Tajawal-Medium.ttf',{weight:'400'}],['C Taj','Tajawal/Tajawal-Bold.ttf',{weight:'700'}]];
  await Promise.all(fonts.map(async([n,p,d])=>{const f=new FontFace(n,`url("${F+p}")`,d);await f.load();document.fonts.add(f)}));
  await Promise.all(['en-navy','en-white','ar-navy','ar-white'].map(async k=>{IMG[k]=await load(`${A}logo-${k}.svg`)}));
  const o=await load(A+'emblem-outline.png');IMG['mark-navy']=o;
  const c=document.createElement('canvas');c.width=o.width;c.height=o.height;const x=c.getContext('2d');x.drawImage(o,0,0);
  x.globalCompositeOperation='source-in';x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);IMG['mark-white']=c;
})()}
/* only files from this site or uploaded pictures: anything else would block the download */
const photoOk=p=>typeof p==='string'&&(/^data:image\/(png|jpeg|webp);/.test(p)||/^[\w\-./ ()+]+\.(jpe?g|png|webp)$/i.test(p)&&!p.includes('..')&&!p.startsWith('/'));
function photo(p){if(!photos.has(p)){const q=load(p.startsWith('data:')?p:ROOT+encodeURI(p));q.catch(()=>photos.delete(p));photos.set(p,q)}return photos.get(p)}

/* ---- text: *accent* phrases, balanced lines, right-to-left ---- */
const FONT={
  head:(s,ar,acc)=>ar?`700 ${s}px "C Taj"`:`${acc?'italic ':''}500 ${s}px "C Play", "C Taj"`,
  body:(s,ar)=>`400 ${s}px ${ar?'"C Taj"':'"C Nova", "C Taj"'}`,
  bold:(s,ar)=>`700 ${s}px ${ar?'"C Taj"':'"C Nova", "C Taj"'}`};
/* a phone number must stay in one piece and in order inside Arabic */
const phones=t=>t.replace(/\+?\d[\d ]{6,}\d/g,m=>'\u2066'+m.replace(/ /g,'\u00a0')+'\u2069');
function words(text){const out=[];let acc=false,cur=[],buf='';
  const flush=()=>{if(buf){cur.push({t:buf,acc});buf=''}},end=()=>{flush();if(cur.length)out.push(cur);cur=[]};
  for(const ch of phones(String(text||'').trim())){if(ch==='*'){flush();acc=!acc}else if(ch==='\n'){end();out.push(null)}else if(ch===' ')end();else buf+=ch}
  end();return out}
function runs(line){const r=[];line.forEach((w,i)=>w.forEach((p,j)=>{const last=r[r.length-1],sp=i&&!j?' ':'';
  if(last&&last.acc===p.acc)last.t+=sp+p.t;else{if(last)last.t+=sp;r.push({t:p.t,acc:p.acc})}}));return r}
function width(x,line,font,s,ar){return runs(line).reduce((a,r)=>{x.font=font(s,ar,r.acc);return a+x.measureText(r.t).width},0)}
function wrap(x,ws,font,s,ar,max){const lines=[];let l=[];for(const w of ws){if(w===null){if(l.length)lines.push(l);l=[];continue}
  if(l.length&&width(x,[...l,w],font,s,ar)>max){lines.push(l);l=[w]}else l.push(w)}if(l.length)lines.push(l);return lines}
/* largest size that fits the box, then the narrowest width with the same number of lines (even line lengths) */
function fit(x,text,{font,size,min=24,w,h,lh,ar}){const ws=words(text);if(!ws.length)return{lines:[],size,h:0,lh,font,ar};
  let s=size,lines;for(;;s-=2){lines=wrap(x,ws,font,s,ar,w);const wide=lines.some(l=>width(x,l,font,s,ar)>w);if((!wide&&lines.length*s*lh<=h)||s<=min)break}
  if(lines.length>1){let a=w*.5,b=w;for(let i=0;i<8;i++){const m=(a+b)/2,t=wrap(x,ws,font,s,ar,m);if(t.length<=lines.length&&!t.some(l=>width(x,l,font,s,ar)>m))b=m;else a=m}lines=wrap(x,ws,font,s,ar,b)}
  return{lines,size:s,h:lines.length*s*lh,lh,font,ar}}
function put(x,b,X,y,color,accent){x.textBaseline='alphabetic';x.direction=b.ar?'rtl':'ltr';x.textAlign=b.ar?'right':'left';
  b.lines.forEach((l,i)=>{let p=X;const base=y+b.size*b.lh*i+b.size*(b.lh/2+.32);
    runs(l).forEach(r=>{x.font=b.font(b.size,b.ar,r.acc);x.fillStyle=r.acc?accent:color;x.fillText(r.t,p,base);const w=x.measureText(r.t).width;p+=b.ar?-w:w})});return y+b.h}

/* ---- parts ---- */
function cover(x,img,X,Y,w,h,focus){const k=Math.max(w/img.width,h/img.height),sw=w/k,sh=h/k,f=focus==null?.5:+focus;
  x.drawImage(img,(img.width-sw)/2,(img.height-sh)*f,sw,sh,X,Y,w,h)}
function shade(x,y0,y1,stops){const g=x.createLinearGradient(0,y0,0,y1);stops.forEach(([p,a])=>g.addColorStop(p,`rgba(0,40,58,${a})`));x.fillStyle=g;x.fillRect(0,Math.min(y0,y1),W,Math.abs(y1-y0))}
function mark(x,t,ar,h,y,out){const m=IMG[t.logo==='white'?'mark-white':'mark-navy'],w=h*m.width/m.height;x.save();x.globalAlpha=t.mark;x.drawImage(m,ar?-out:W-w+out,y,w,h);x.restore()}
function logo(x,ar,kind){const l=IMG[(ar?'ar-':'en-')+kind],h=ar?74:64,w=h*l.width/l.height;x.drawImage(l,ar?W-M-w:M,M-8,w,h)}
function foot(x,ar,color,more){x.fillStyle=color;x.textBaseline='alphabetic';x.font=FONT.body(28,false);x.direction='ltr';x.textAlign=ar?'right':'left';x.fillText('@capstone.property',ar?W-M:M,1272);
  if(!more)return;const e=ar?M:W-M,d=ar?1:-1;x.strokeStyle=color;x.lineWidth=2.5;x.lineCap='round';x.lineJoin='round';x.beginPath();x.moveTo(e+d*56,1263);x.lineTo(e,1263);x.moveTo(e+d*13,1250);x.lineTo(e,1263);x.lineTo(e+d*13,1276);x.stroke();
  x.font=FONT.bold(26,ar);x.textAlign=ar?'left':'right';x.direction=ar?'rtl':'ltr';x.fillText(ar?'\u0627\u0633\u062d\u0628\u0648\u0627':'Swipe',e+d*74,1272)}
const rule=(x,y,c,w=2)=>{x.fillStyle=c;x.fillRect(M,y,W-2*M,w)};
/* stack blocks so the last one ends at `bottom` */
function stackUp(x,blocks,X,bottom){let y=bottom-blocks.reduce((a,b,i)=>a+b[0].h+(i&&b[0].h?b[1]:0),0);const top=y;blocks.forEach(([b,gap,c,a],i)=>{if(!b.h)return;if(i)y+=gap;y=put(x,b,X,y,c,a)});return top}

async function render(cv,deck,i,lang){
  await init();const s=deck.slides[i],ar=lang==='ar',d=s[lang]||{},last=i===deck.slides.length-1,B=W-2*M,X=ar?W-M:M,x=cv.getContext('2d');
  const t=TONE[s.tone]||TONE[s.type==='cover'||s.type==='cta'?'navy':'white'],img=photoOk(s.photo)?await photo(s.photo).catch(()=>null):null;
  cv.width=W;cv.height=H;x.fillStyle=t.bg;x.fillRect(0,0,W,H);x.imageSmoothingQuality='high';
  const head=(txt,size,h,w=B)=>fit(x,txt,{font:FONT.head,size:ar?size*.94|0:size,min:44,w,h,lh:ar?1.24:1.1,ar});
  const body=(txt,size,h,w=B)=>fit(x,txt,{font:FONT.body,size:ar?size+1:size,w,h,lh:ar?1.55:1.42,ar});
  const bold=(txt,size,h,w=B)=>fit(x,txt,{font:FONT.bold,size,w,h,lh:1.3,ar});
  const n=deck.slides.slice(0,i+1).filter(q=>q.numbered).length;

  if(s.type==='compare'){
    const mid=690,p=TONE.white,q=TONE.navy;x.fillStyle='#fff';x.fillRect(0,0,W,mid);x.fillStyle=NAVY;x.fillRect(0,mid,W,H-mid);
    mark(x,q,ar,520,mid-60,190);
    logo(x,ar,'navy');
    const a=d.a||{},b=d.b||{};stackUp(x,[[head(a.title,82,200),0,p.title,p.accent],[body(a.text,42,190),24,p.body,p.accent]],X,mid-70);
    let y=put(x,head(b.title,82,200),X,mid+76,q.title,q.accent);put(x,body(b.text,42,190),X,y+24,q.body,q.accent);foot(x,ar,q.body,!last);return cv}

  if(s.type==='cover'){
    if(img){cover(x,img,0,0,W,H,s.focus);shade(x,0,360,[[0,.72],[1,0]]);shade(x,420,H,[[0,0],[.3,.7],[.55,.86],[1,.97]])}else mark(x,t,ar,700,-70,60);
    const c=img?TONE.navy:t;logo(x,ar,c.logo);
    stackUp(x,[[bold(d.kicker,34,60),0,img?'#fff':c.accent,c.accent],[head(d.title,124,520),18,c.title,c.accent],[body(d.body,42,130),26,c.body,c.accent]],X,1176);foot(x,ar,c.body,!last);return cv}

  if(s.type==='list'){
    if(img){cover(x,img,0,0,W,H,s.focus);x.fillStyle='rgba(0,40,58,.86)';x.fillRect(0,0,W,H)}
    const c=img?TONE.navy:t;logo(x,ar,c.logo);let y=put(x,head(d.title,84,220),X,226,c.title,c.accent)+44;
    const it=(d.items||[]).slice(0,6),rh=Math.min(150,(1190-y)/Math.max(1,it.length)),bs=it.map(v=>body(v,44,rh-20)),z=Math.min(...bs.map(b=>b.size));
    it.forEach(v=>{rule(x,y,c.line);const b=fit(x,v,{font:FONT.body,size:z,w:B,h:rh-12,lh:ar?1.4:1.25,ar});put(x,b,X,y+(rh-b.h)/2,c.title,c.accent);y+=rh});if(it.length)rule(x,y,c.line);
    foot(x,ar,c.body,!last);return cv}

  /* point, stat, cta share one frame: optional photo on top, text sitting on the lower edge */
  const cta=s.type==='cta',ph=cta?560:600;let room=cta?560:760;
  if(img){cover(x,img,0,0,W,ph,s.focus);shade(x,0,260,[[0,.72],[1,0]]);logo(x,ar,'white');room=cta?330:500}
  else{mark(x,t,ar,cta?640:700,-70,60);logo(x,ar,t.logo)}
  let bottom=1172;
  if(cta&&d.action){const bh=128;bottom-=bh;x.fillStyle=t===TONE.navy?TEAL:NAVY;x.beginPath();x.roundRect(M,bottom,B,bh,8);x.fill();
    const b=bold(d.action,50,70,B-80);x.font=b.font(b.size,ar);x.fillStyle='#fff';x.direction=ar?'rtl':'ltr';x.textAlign='center';x.fillText(b.lines.map(l=>runs(l).map(r=>r.t).join('')).join(' '),W/2,bottom+bh/2+b.size*.33);bottom-=52}
  const blocks=[];
  if(s.type==='stat'){blocks.push([fit(x,d.number,{font:FONT.bold,size:img?230:360,min:90,w:B,h:400,lh:.92,ar}),0,t.accent,t.accent],[head(d.label,76,180),14,t.title,t.accent])}
  else{if(s.numbered)blocks.push([fit(x,String(n),{font:ar?FONT.bold:FONT.head,size:img?120:210,w:B,h:300,lh:1.05,ar}),0,t.accent,t.accent]);
    blocks.push([head(d.title,img?84:cta?112:104,room*(s.numbered?.48:.6)),img?4:16,t.title,t.accent])}
  blocks.push([body(d.body,44,img?190:260),26,t.body,t.accent]);
  stackUp(x,blocks,X,bottom);foot(x,ar,t.body,!last);return cv}

window.Carousel={W,H,render,init,photoOk,tones:Object.keys(TONE)};
})();
