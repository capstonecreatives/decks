// node editable.js <carouselDir> <html> <out.pptx> <lang en|ar>
const {chromium}=require('playwright');const pptxgen=require('pptxgenjs');const path=require('path');
const [dir,html,out,lang]=process.argv.slice(2);
const PX=1/144; // inches per css px (1080px = 7.5in)
const FONT={PF:'Playfair 144pt',PX:'Proxima Nova',TJ:'Tajawal'};
function extract(sel){
  const root=document.querySelector(sel);const R=root.getBoundingClientRect();
  const isBlock=e=>{const d=getComputedStyle(e).display;return !(d==='inline'||d==='contents')};
  const groups=new Map();
  const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.textContent.trim()?1:2});
  let n;while(n=tw.nextNode()){const p=n.parentElement;const r=p.getBoundingClientRect();if(!r.width||getComputedStyle(p).visibility==='hidden')continue;
    let b=p;while(!isBlock(b))b=b.parentElement;if(!groups.has(b))groups.set(b,[]);groups.get(b).push(n)}
  const out=[];
  for(const [b,nodes] of groups){
    const bs=getComputedStyle(b);
    // rotation from ancestors
    let ang=0;for(let e=b;e&&e!==root;e=e.parentElement){const t=getComputedStyle(e).transform;if(t&&t!=='none'){const m=t.match(/matrix\(([^)]+)\)/);if(m){const [a,bb]=m[1].split(',').map(Number);ang+=Math.atan2(bb,a)*180/Math.PI}}}
    const words=[];
    for(const tn of nodes){const ps=getComputedStyle(tn.parentElement);let txt=tn.textContent;
      const re=/\S+\s*/g;let m;
      let first=true;while(m=re.exec(txt)){if(first&&m.index>0&&words.length&&!/\s$/.test(words[words.length-1].t))words[words.length-1].t+=' ';first=false;const rg=document.createRange();const w=m[0].trimEnd();rg.setStart(tn,m.index);rg.setEnd(tn,m.index+w.length);
        const rr=[...rg.getClientRects()];if(!rr.length)continue;const rc=rg.getBoundingClientRect();
        let t=m[0].replace(/\s+/g,' ');if(ps.textTransform==='uppercase')t=t.toUpperCase();
        words.push({t,top:rc.top,bottom:rc.bottom,left:rc.left,right:rc.right,
          st:{color:ps.color,fam:ps.fontFamily.split(',')[0].replace(/"/g,'').trim(),w:+ps.fontWeight,it:ps.fontStyle==='italic',size:parseFloat(ps.fontSize),ls:parseFloat(ps.letterSpacing)||0}})}
      // keep leading space of node (e.g. "Visit " before <strong>)
    }
    if(!words.length)continue;
    // lines
    const lines=[];let cur=null;
    for(const w of words){if(!cur||w.top>cur.top+w.st.size*0.5){cur={top:w.top,words:[]};lines.push(cur)}cur.words.push(w)}
    const L=Math.min(...words.map(w=>w.left)),Rr=Math.max(...words.map(w=>w.right)),T=Math.min(...words.map(w=>w.top)),B=Math.max(...words.map(w=>w.bottom));
    let lh=parseFloat(bs.lineHeight);if(isNaN(lh))lh=parseFloat(bs.fontSize)*1.2;
    let align=bs.textAlign;const rtl=bs.direction==='rtl';
    if(align==='start')align=rtl?'right':'left';if(align==='end')align=rtl?'left':'right';
    // flex containers: infer alignment from where text sits
    if(bs.display.includes('flex')&&align!=='center'){}
    out.push({x:L-R.left,y:T-R.top,w:Rr-L,h:B-T,lh,align,rtl,ang,
      lines:lines.map(l=>l.words.map(w=>({t:w.t,st:w.st})))});
  }
  return out;
}
const rgb=c=>{const m=c.match(/[\d.]+/g).map(Number);return m.slice(0,3).map(v=>Math.round(v).toString(16).padStart(2,'0')).join('').toUpperCase()};
const alpha=c=>{const m=c.match(/[\d.]+/g).map(Number);return m.length>3?m[3]:1};
(async()=>{
  const b=await chromium.launch();
  const pres=new pptxgen();pres.defineLayout({name:'IG45',width:7.5,height:9.375});pres.layout='IG45';
  pres.title=lang==='ar'?'التحقق من المطوّر قبل الشراء على الخارطة':'Off-plan developer check';pres.author='Capstone Property';
  const jobs=[];for(let i=1;i<=6;i++)jobs.push({v:'v1',i});jobs.push({v:'v2',i:1});
  const pages={};
  for(const v of ['v1','v2']){const p=await b.newPage({viewport:{width:1080,height:1350},deviceScaleFactor:2});
    await p.goto('file://'+path.join(dir,html)+'?export'+(v==='v2'?'&v=2':''),{waitUntil:'networkidle'});await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(600);pages[v]=p}
  for(const {v,i} of jobs){
    const p=pages[v];const sel='#s'+i;
    await p.evaluate(()=>{const s=document.getElementById('hidetxt');if(s)s.remove()});
    const blocks=await p.evaluate(extract,sel);
    await p.addStyleTag({content:`${sel} *{-webkit-text-fill-color:transparent!important;text-shadow:none!important}`}).then(h=>h.evaluate(e=>e.id='hidetxt'));
    const jpg=await p.locator(sel).screenshot({type:'jpeg',quality:90});

    const s=pres.addSlide();
    s.background={data:'image/jpeg;base64,'+jpg.toString('base64')};
    if(v==='v2')s.addNotes(lang==='ar'?'غلاف بديل (V2): شريط كحلي بدون تدرّج.':'Alternative cover (V2): solid navy band, no gradient.');
    for(const bl of blocks){
      const runs=[];
      bl.lines.forEach((ln,li)=>{
        // merge same-style words
        const merged=[];for(const w of ln){const k=JSON.stringify(w.st);const last=merged[merged.length-1];if(last&&last.k===k)last.t+=w.t;else merged.push({k,t:w.t,st:w.st})}
        merged.forEach((m,mi)=>{let t=m.t;if(mi===merged.length-1)t=t.replace(/\s+$/,'');
          const st=m.st;const o={fontFace:FONT[st.fam]||st.fam,fontSize:+(st.size*0.5).toFixed(1),color:rgb(st.color),bold:st.w>=600,italic:st.it};
          const a=alpha(st.color);if(a<0.75)o.transparency=Math.round((1-a)*100);
          if(st.ls)o.charSpacing=+(st.ls*0.5).toFixed(2);
          if(bl.rtl){o.rtlMode=true;o.lang='ar-QA'}
          if(mi===merged.length-1&&li<bl.lines.length-1)o.breakLine=true;
          runs.push({text:t,options:o})});
      });
      const n=bl.lines.length;const lhpx=n>1?bl.lh:Math.max(bl.lh,bl.h);
      const h=n*lhpx+4;const y=bl.y+bl.h/2-h/2;
      const para=n>1&&bl.lines[0][0].st.size<40;const slack=para?Math.max(24,bl.w*0.1):Math.max(16,bl.w*0.04);
      let x=bl.x,w=bl.w+slack;if(bl.align==='right')x=bl.x-slack;else if(bl.align==='center')x=bl.x-slack/2;
      s.addText(runs,{x:x*PX,y:y*PX,w:w*PX,h:h*PX,margin:0,align:bl.align,valign:'middle',lineSpacing:+(lhpx*0.5).toFixed(1),
        rotate:Math.round(bl.ang)||0,isTextBox:true,fit:'none',wrap:para,rtlMode:bl.rtl||undefined});
    }
  }
  await pres.writeFile({fileName:out});await b.close();console.log('wrote',out);
})();
