#!/usr/bin/env python3
"""Move a project deck from the Aura theme to brand/deck/deck.css and plain labels.
   python3 tools/decks/restyle.py <source.html> <output.html>
   Every replacement is listed; a deck whose template differs prints what was skipped."""
import re,sys
src,out=sys.argv[1:3]; s=open(src,encoding='utf-8').read(); miss=[]
def r(a,b,need=1):
    global s
    n=s.count(a)
    if n<need: miss.append(a[:90]); return
    s=s.replace(a,b)
assert '<!-- aura:start -->' in s
i=s.index('<!-- aura:start -->'); j=s.index('<!-- aura:end -->')+len('<!-- aura:end -->')
s=s[:i]+'<link rel="stylesheet" href="/decks/brand/deck/deck.css?v=1">'+s[j:]
s=re.sub(r'<html([^>]*?) data-aura="decks"',r'<html\1 class="cp"',s,count=1)
s=re.sub(r'<link rel="preconnect" href="https://fonts\.[^>]*>\n?','',s); s=re.sub(r'<link href="https://fonts\.googleapis[^>]*>\n?','',s)
# helpers: names and notes as people would say them (the data itself is not changed)
r("const T   = c =>","""/* display name: no repeated project name, no "for review" (the badge says it), Arabic after English */
const nice = c => { let p=String(c.name||'').replace(/\\s*\\u00b7\\s*for review$/i,'').split(/\\s+\\u2014\\s+/);
  const key=t=>t.toLowerCase().split(/\\s+/).sort().join(' '), P=String(CAMPAIGN.project||'');
  if(p.length>1 && (key(p[0])===key(P) || key(p[0])===key(CAMPAIGN.page||'') || p[0].toLowerCase().startsWith(P.toLowerCase()))) p.shift();
  if(p.length>1 && /^[\\u0600-\\u06ff]/.test(p[0]) && /^[A-Za-z0-9]/.test(p[1])) p=[...p.slice(1),p[0]];
  const n=p.join(', ').replace(/\\s+\\u00b7\\s+/g,', ').replace(/\\s*\\(([^)]*)\\)$/,(m,x)=>{ const y=x.split(/,\\s*/).filter(z=>key(z)!==key(P)&&key(z)!==key(CAMPAIGN.page||'')); return y.length?' ('+y.join(', ')+')':''; }); return n.charAt(0).toUpperCase()+n.slice(1); };
const tidy = t => String(t||'').split(/(?<=\\.)\\s+/).filter(x=>!/on-screen|preview|rendered|render on screen|hosted on this platform|live embed/i.test(x)).join(' ').replace(/,?\\s*(\\u2014\\s*)?(and\\s+)?(is\\s+)?served untouched( via Download)?/gi,'').replace(/(^|\\s)Master\\.(?=\\s|$)/g,'').replace(/\\s+\\u2014\\s+/g,', ').trim();
const latest = () => { let k=0,v=''; CREATIVES.forEach(c=>{ [c.updated,c.added].forEach(d=>{ const n=_dateKey({added:d}); if(n>k){k=n;v=d;} }); }); return String(v||CAMPAIGN.updated||'').replace(/^0/,''); };
const T   = c =>""")
# top bar
r('<span class="hide-s">Creatives</span>\n','',0)
r('Projects ▾','Projects'); r('title="Admin">⚙</button>','title="Admin">Admin</button>'); r('title="Toggle dark mode">◐</button>','>Dark mode</button>')
r("v==='dark' ? '☀' : '◐'","v==='dark' ? 'Light mode' : 'Dark mode'")
r('← Prev','Previous'); r('Next →','Next')
# overview heading
i=s.index('<div class="eyebrow">${esc(CAMPAIGN.kicker||'); j=s.index('<div class="filters" id="filters">',i); head=s[i:j]
links=''.join(re.findall(r"\$\{has\(CAMPAIGN\.(?:mapUrl|adUrl)\)\?`.*?`:''\}",head,re.S)).replace('View location on Google Maps','Location on Google Maps').replace('View listing page','Listing page')
links=re.sub(r'<svg.*?</svg>\s*','',links,flags=re.S)
s=s[:i]+"""<h1>${esc(CAMPAIGN.project)}</h1>
    <p class="sub">${has(CAMPAIGN.kicker)?esc(CAMPAIGN.kicker.replace(/\\s+\\u00b7\\s+/g,' '))+'. ':''}${latest()?'Last updated '+esc(latest())+'.':''}</p>
    <div class="top-acts"><button class="ui solid dlproject" id="dlProject">Download files</button>"""+links+"""</div>
    <p class="lede">${esc(CAMPAIGN.lede||'')}</p>
    """+s[j:]
s=re.sub(r'<p style="margin-top:14px;font-size:12\.5px;color:var\(--muted\)">\s*Click any creative.*?</p>','<p class="keys">Keyboard: left and right arrows to move, B to come back here, F for full screen, P to print.</p>',s,count=1,flags=re.S)
s=re.sub(r'<i style="background:\$\{TYPES\[t\]\.col\}"></i>\$\{esc\(TYPES\[t\]\.long\)\}','${esc(TAB[t]||TYPES[t].long)}',s)
r("const ORDER  = [","const TAB = { brochure:'Documents', flipbook:'Online', photo:'Posts', carousel:'Carousels', story:'Stories', reels:'Reels', walkthrough:'Walkthroughs', construction:'Construction', progress:'Construction', wati:'WhatsApp', gallery:'Photos' };\nconst ORDER  = [")
r("${esc(heading)} · ${kids.length} item${kids.length===1?'':'s'}","${esc(heading)} <span>${kids.length}</span>")
r("'brochure', 'Featured'","'brochure', 'Documents'"); r("'flipbook', 'Interactive'","'flipbook', 'Online'",0); r("'gallery', 'Photo gallery'","'gallery', 'Photos'",0)
s=re.sub(r'<div class="section-h" style="margin-top:6px">Social creatives · .*?</div>','',s,count=1)
s=re.sub(r"Booth creatives · \$\{boothKids\.length\} \$\{boothKids\.length===1\?'creative':'creatives'\}",'Booth <span>${boothKids.length}</span>',s)
r("${label} · <span>","${label} <span>",0); r("${lab} · <span>","${lab} <span>",0); r(": 'Undated'",": 'No date'",0)
r("'Stills & single posts'","'Posts'",0); r("['wati','WATI']","['wati','WhatsApp campaign']",0); r("'Reels & video'","'Reels'",0); r("'Unit walkthroughs'","'Walkthroughs'",0)
# cards: name, then what it is
i=s.index('<span class="feat-badge"'); j=s.index('</div>\n      </button>`);',i)
s=s[:i]+"""<b dir="auto">${esc(nice(c)||'Untitled')}</b>
          <span class="feat-badge">${isFlip?'Opens online':`${count} ${unit}`}${has(c.updated||c.added)?`, ${esc(String(c.updated||c.added).replace(/^0/,''))}`:''}</span>
        """+s[j:]
s=re.sub(r'<div class="cap"><b>\$\{esc\(c\.id\)\}</b><span dir="auto">.*?</div>\n',"""<div class="cap"><span>${esc(nice(c)||'Untitled')}</span><b>${esc(c.id)}</b></div>\n""",s,count=1)
# one creative
r('<h2 dir="auto">${esc(c.name)}</h2>','<h2>${esc(nice(c))}</h2>'); s=re.sub(r'(<h2 )dir="auto" (style="[^"]*">)\$\{esc\(c\.name\)\}',r'\1\2${esc(nice(c))}',s)
r('<h2 dir="auto">${esc(c.name)} <span class="count">· ${photos.length} photos</span></h2>','<h2>${esc(nice(c))} <span class="count">${photos.length} photos</span></h2>',0)
r("${esc(c.id)} · ${esc(T(c).long)}","${esc(c.id)}, ${esc(T(c).long.replace(/ \\u00b7 /g,', ').replace(' / Static','').replace(' / Video',''))}")
r("'Updated '+c.updated:'Added '+c.added","'updated '+String(c.updated).replace(/^0/,''):'added '+String(c.added).replace(/^0/,'')",0)
r("s.dataset.title = `${c.id} — ${c.name||''}`","s.dataset.title = nice(c)")
r("${esc(c.file||c.name||'Document')}</span><span class=\"pg\">","${esc(nice(c)||'Document')}</span><span class=\"pg\">",0); r('</span>Live · ${esc(c.host||\'online\')}','</span>${esc(c.host||\'Online\')}',0)
r("${has(c.notes)?`<div class=\"fbody\" style=\"font-size:12.5px;color:var(--muted);margin-top:8px\">${esc(c.notes)}</div>`:''}","${tidy(c.notes)?`<div class=\"fbody\" style=\"color:var(--muted);margin-top:8px\">${esc(tidy(c.notes))}</div>`:''}",0)
r("<div class=\"fbody ${has(c.notes)?'':'ph'}\">${has(c.notes)?esc(c.notes):'No notes yet.'}</div>","<div class=\"fbody ${tidy(c.notes)?'':'ph'}\">${esc(tidy(c.notes))}</div>",0)
r('Hook · first 3 seconds','Opening line',0); r('Cards · ${cards.length}','Cards, ${cards.length}',0)
s=re.sub(r"<span>\$\{SPEC\[c\.ratio\]\|\|c\.ratio\}</span><span>·</span><span>\$\{esc\(c\.ratio\)\}</span>\s*<span>·</span><span>\$\{esc\(c\.placement\|\|[^}]*\)\}</span>","<span>${SPEC[c.ratio]?SPEC[c.ratio]+' px':esc(c.ratio)}</span>",s)
s=re.sub(r"`<span>·</span><span>\$\{cards\.length\} cards</span>`","`<span>${cards.length} slides</span>`",s)
r('Share ↗','Share files',0); r('Write feedback for ${esc(c.id)}…','Write feedback',0); r("? '· '+arr.length","? arr.length",0); r('Comments — ${esc(c.id)}','Feedback on ${esc(c.id)}',0)
r('For review · not approved for posting · download disabled','For review. Not approved for posting, and downloads are off.',0)
r("prog.style.width=","prog.style.width=",0)
r("<button class=\"ui copy\">Copy ad copy</button>","${has(c.primary)||has(c.headline)?'<button class=\"ui copy\">Copy text</button>':''}",0)
s=re.sub(r"panel\.querySelector\('\.copy'\)\.addEventListener","panel.querySelector('.copy')?.addEventListener",s)
s=re.sub(r'<div class="field">(\s*<div class="flabel">Primary text)',r'<div class="field" ${has(c.primary)?"":"hidden"}>\1',s)
r('<span class="nm" dir="auto">${esc(c.name||c.id)}</span>','<span class="nm">${esc(nice(c)||c.id)}</span>',0)
r("long:'Interactive flipbook'","long:'Online'",0); r("long:'WATI Campaign'","long:'WhatsApp campaign'",0); r('Hide ad UI','Hide overlay',0); r('Show ad UI','Show overlay',0)
r("${has(c.description)?esc(c.description):'What this document is and when to send it.'}","${esc(String(c.description||'').replace(/\\s+\\u2014\\s+/g,', '))}",0)
open(out,'w',encoding='utf-8').write(s); print(out,len(s),'skipped:',miss)
