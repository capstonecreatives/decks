#!/usr/bin/env node
/* Render a carousel set to PNGs.  node tools/carousel/render.js carousel/sets/NAME.json OUTDIR [en|ar] */
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
const [,,file,out,only]=process.argv;if(!file||!out){console.error('usage: render.js SET.json OUTDIR [en|ar]');process.exit(1)}
const root=path.resolve(__dirname,'../..'),types={js:'text/javascript;charset=utf-8',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
(async()=>{const b=await chromium.launch(),p=await b.newPage();
  try{await p.route('http://decks.local/**',r=>{const u=decodeURIComponent(new URL(r.request().url()).pathname);
      if(u==='/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><script src="/carousel/draw.js"></script>'});
      const f=path.join(root,u);if(!f.startsWith(root+path.sep)||!fs.existsSync(f))return r.fulfill({status:404});
      r.fulfill({contentType:types[f.split('.').pop().toLowerCase()]||'application/octet-stream',body:fs.readFileSync(f)})});
    await p.goto('http://decks.local/');const deck=JSON.parse(fs.readFileSync(file,'utf8'));
    for(const s of deck.slides)if(s.photo&&!s.photo.startsWith('data:')&&!fs.existsSync(path.join(root,s.photo)))throw new Error('Photo not found: '+s.photo);
    fs.mkdirSync(out,{recursive:true});
    for(const lang of only?[only]:['ar','en'])for(let i=0;i<deck.slides.length;i++){
      const u=await p.evaluate(async([d,i,l])=>(await Carousel.render(document.createElement('canvas'),d,i,l)).toDataURL('image/png'),[deck,i,lang]);
      fs.writeFileSync(path.join(out,`${lang}-${String(i+1).padStart(2,'0')}.png`),Buffer.from(u.split(',')[1],'base64'))}
    console.log(`${deck.slides.length} slides -> ${out}`)}finally{await b.close()}})().catch(e=>{console.error(e.message);process.exit(1)});
