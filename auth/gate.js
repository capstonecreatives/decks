/* Capstone Creatives — sign in with a WhatsApp code before the page shows.
   Activated by setting LOGIN_URL (the Google Apps Script web-app URL). Empty = gate off. */
(function(){
  var LOGIN_URL = 'https://script.google.com/macros/s/AKfycbzdma2E_n8Dmq5NPYVKJUC2VrPt4RFEx0T4roa5nJa53CLK_HJUAPBvvysP_eclNZDhtw/exec';
  /* TEST_ONLY: the sign-in shows only on devices opened once with ?logintest (switch to false to go live for everyone) */
  var TEST_ONLY = false;
  try{ if(/[?&]logintest\b/.test(location.search)) localStorage.setItem('cl-test','1'); if(/[?&]logintest=off\b/.test(location.search)) localStorage.removeItem('cl-test'); }catch(e){}
  if (TEST_ONLY){ var _t=null; try{ _t=localStorage.getItem('cl-test'); }catch(e){} if(_t!=='1' && !window.__CL_URL) return; }
  var URL_ = (window.__CL_URL || LOGIN_URL || '').trim();
  if (!URL_) return;
  /* backup code: works instead of the WhatsApp code for a registered number (only its SHA-256 is kept here) */
  var BACKUP='7ea4b20c11af8668e9ab013d0e5e092c0e931aef73f689ce004a6e9249d359f1';
  function sha(t){ return crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)).then(function(b){ return Array.prototype.map.call(new Uint8Array(b),function(x){return ('0'+x.toString(16)).slice(-2);}).join(''); }); }
  var KEY='cl-session-v2', RECHECK_MS=12*3600*1000; /* sessions end after 15 days, then the code is asked again */
  var html=document.documentElement; html.classList.add('cl-locked');
  var css=document.createElement('style'); css.id='clGateCss';
  css.textContent='html.cl-locked body>*:not(#clGate){visibility:hidden!important}html.cl-locked{overflow:hidden}'+
  '#clGate{position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;padding:24px;background:#F4F5FB;background:radial-gradient(60vw 50vh at 100% 0%,#EBE9FF,transparent 70%),radial-gradient(55vw 50vh at 0% 100%,#E8F0FF,transparent 70%),#F4F5FB;font-family:"Plus Jakarta Sans",Tajawal,Inter,system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;color:#1B1F3B;-webkit-font-smoothing:antialiased}'+
  'html:not(.cl-locked) #clGate{display:none}'+
  '#clGate .cl-box{width:100%;max-width:420px;text-align:left;background:#fff;border-radius:24px;padding:36px 32px 28px;box-shadow:0 30px 80px rgba(60,64,130,.12)}'+
  '#clGate .cl-brand{display:flex;align-items:center;gap:11px;font-size:11px;font-weight:600;color:#7A7F9E;letter-spacing:0;text-transform:none;margin-bottom:22px}'+
  '#clGate .cl-brand::before{content:"";width:36px;height:36px;border-radius:11px;flex:none;box-shadow:0 6px 16px rgba(90,103,242,.35);background:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23fff%27 stroke-width=%272.2%27 stroke-linecap=%27round%27%3E%3Cpath d=%27M5 19V13M12 19V6M19 19v-9%27/%3E%3C/svg%3E") center/20px no-repeat,linear-gradient(90deg,#4F7CF7,#8B5CF6)}'+
  '#clGate h1{margin:0 0 6px;font-size:22px;font-weight:800;letter-spacing:-.02em;color:#1B1F3B}'+
  '#clGate p{margin:0 0 18px;color:#7A7F9E;font-size:14px;line-height:1.55}'+
  '#clGate .cl-row{display:flex;gap:8px}'+
  '#clGate select,#clGate input{height:48px;border-radius:12px;border:1px solid #E2E5F1;background:#FBFBFE;color:#1B1F3B;font:inherit;font-size:16px;padding:0 14px;box-sizing:border-box}'+
  '#clGate select{flex:none;width:104px}#clGate select option{color:#000}'+
  '#clGate input{flex:1;min-width:0;width:100%}#clGate input::placeholder{color:#A3A7C2}'+
  '#clGate input.cl-code{text-align:center;letter-spacing:.5em;font-size:22px;font-weight:700}'+
  '#clGate input:focus,#clGate select:focus{outline:none;background:#fff;border-color:#5A67F2;box-shadow:0 0 0 4px rgba(90,103,242,.12)}'+
  '#clGate button.cl-go{margin-top:14px;width:100%;height:50px;border:0;border-radius:12px;background:linear-gradient(90deg,#4F7CF7 0%,#8B5CF6 100%);color:#fff;font:inherit;font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 6px 16px rgba(90,103,242,.28)}'+
  '#clGate button.cl-go:hover{box-shadow:0 8px 22px rgba(90,103,242,.36)}#clGate button.cl-go:active{transform:translateY(1px)}'+
  '#clGate button.cl-go[disabled]{opacity:.6;cursor:default}'+
  '#clGate .cl-step2{text-align:center}'+
  '#clGate .cl-link{margin-top:14px;background:none;border:0;color:#5A67F2;font:inherit;font-size:13.5px;font-weight:600;cursor:pointer}'+
  '#clGate .cl-link[disabled]{opacity:.5;cursor:default}'+
  '#clGate .cl-msg{min-height:20px;margin-top:12px;font-size:13.5px;color:#E5484D;text-align:center}'+
  '#clGate .cl-foot{margin-top:18px;font-size:12px;color:#7A7F9E;text-align:center}'+
  '#clGate :focus-visible{outline:2px solid #5A67F2;outline-offset:2px}';
  (document.head||html).appendChild(css);

  function store(){ try{ return JSON.parse(localStorage.getItem(KEY)||'null'); }catch(e){ return null; } }
  function save(s){ try{ localStorage.setItem(KEY,JSON.stringify(s)); }catch(e){} }
  function clear(){ try{ localStorage.removeItem(KEY); }catch(e){} }
  function unlock(){ html.classList.remove('cl-locked'); startTracking(); }
  /* usage log: page opened, creative opened, download, share — signed-in people only */
  var tracking=false, lastItem='', lastAt=0;
  function send(ev,item,detail){ var st=store(); if(!st||!st.token||st.backup) return;
    var page=location.pathname.replace(/^\/decks\/?/,'').replace(/index\.html$/,'')||'home';
    var body=JSON.stringify({action:'track',token:st.token,event:ev,page:page,item:item||'',detail:(detail||'').slice(0,200),device:/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)?'mobile':'desktop'});
    try{ if(navigator.sendBeacon && navigator.sendBeacon(URL_,new Blob([body],{type:'text/plain'}))) return; }catch(e){}
    try{ fetch(URL_,{method:'POST',body:body,keepalive:true,mode:'no-cors'}); }catch(e){} }
  function itemFromHash(){ var m=(location.hash||'').match(/^#([A-Z]{2,5}-\d{1,3})\b/); return m?m[1]:''; }
  function startTracking(){ if(tracking) return; tracking=true;
    send('page','',document.title);
    var first=itemFromHash(); if(first){ lastItem=first; lastAt=Date.now(); send('item',first,''); }
    var onHash=function(){ var id=itemFromHash(); if(!id||id===lastItem) return; lastItem=id; lastAt=Date.now(); send('item',id,''); };
    window.addEventListener('hashchange',onHash); setInterval(onHash,1500);
    document.addEventListener('click',function(e){ if(!e.isTrusted) return; var el=e.target.closest&&e.target.closest('a,button'); if(!el) return;
      var txt=(el.textContent||'').trim().slice(0,60), id=itemFromHash()||((el.closest('[data-go]')||{}).dataset||{}).go||'';
      if(el.matches('.sf-share,.ig-wa,.fb-share')||/^share/i.test(txt)) send('share',id,txt);
      else if(el.hasAttribute('download')||el.matches('.sf-save,.ig-dlsel,.ig-zip,.ed-zip')||/download/i.test(txt)) send('download',id,txt||(el.getAttribute('download')||''));
    },true); }
  function api(body){ return fetch(URL_,{method:'POST',body:JSON.stringify(body)}).then(function(r){ return r.json(); }); }
  window.capstoneSignOut=function(){ clear(); location.reload(); };

  var s=store(), now=Date.now();
  if (s && s.token && s.exp*1000>now){
    if (s.backup || now-(s.checked||0)<RECHECK_MS){ unlock(); return; }
    api({action:'check',token:s.token}).then(function(r){
      if (r&&r.ok){ s.checked=Date.now(); s.name=r.name||s.name; save(s); unlock(); }
      else { clear(); ready(showLogin); }
    }).catch(function(){ unlock(); });   /* offline or service down: keep a valid session working */
    return;
  }
  ready(showLogin);

  function ready(fn){ if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',fn); else fn(); }
  function showLogin(){
    if (document.getElementById('clGate')) return;
    var g=document.createElement('div'); g.id='clGate'; g.setAttribute('role','dialog'); g.setAttribute('aria-modal','true'); g.setAttribute('aria-labelledby','clTitle');
    g.innerHTML='<form class="cl-box" novalidate>'+
      '<div class="cl-brand">Capstone Property</div><h1 id="clTitle">Capstone Creatives</h1>'+
      '<div class="cl-step1"><p>Enter your WhatsApp number. We\u2019ll send you a 6-digit code.</p>'+
        '<div class="cl-row"><select aria-label="Country code"><option value="974">+974</option><option value="971">+971</option><option value="966">+966</option><option value="20">+20</option><option value="63">+63</option><option value="91">+91</option><option value="44">+44</option><option value="">Other</option></select>'+
        '<input class="cl-phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="WhatsApp number" aria-label="WhatsApp number"></div>'+
        '<button class="cl-go cl-send" type="submit">Send code on WhatsApp</button></div>'+
      '<div class="cl-step2" hidden><p class="cl-sentto"></p>'+
        '<input class="cl-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-label="6-digit code">'+
        '<button class="cl-go cl-verify" type="submit">Verify</button><br>'+
        '<button class="cl-link cl-resend" type="button" disabled>Resend code</button> &nbsp; <button class="cl-link cl-change" type="button">Change number</button></div>'+
      '<div class="cl-msg" role="status" aria-live="polite"></div>'+
      '<div class="cl-foot">For Capstone Property team members only. Visits are recorded.</div></form>';
    document.body.appendChild(g);
    var f=g.querySelector('form'), cc=g.querySelector('select'), ph=g.querySelector('.cl-phone'), code=g.querySelector('.cl-code');
    var s1=g.querySelector('.cl-step1'), s2=g.querySelector('.cl-step2'), msg=g.querySelector('.cl-msg');
    var sendBtn=g.querySelector('.cl-send'), verBtn=g.querySelector('.cl-verify'), resend=g.querySelector('.cl-resend');
    var phone='', timer=0;
    var say=function(t){ msg.textContent=t||''; };
    ph.focus();
    function full(){ var d=ph.value.replace(/\D/g,''); if(d.indexOf('00')===0) d=d.slice(2); if(cc.value && d.indexOf(cc.value)!==0) d=cc.value+d.replace(/^0+/,''); return d; }
    function countdown(){ var t=60; resend.disabled=true; clearInterval(timer); resend.textContent='Resend code (60)';
      timer=setInterval(function(){ t--; resend.textContent='Resend code ('+t+')'; if(t<=0){ clearInterval(timer); resend.disabled=false; resend.textContent='Resend code'; } },1000); }
    function send(){ phone=full(); if(phone.length<10){ say('Please enter a valid WhatsApp number.'); return; }
      sendBtn.disabled=true; resend.disabled=true; say('Sending…');
      api({action:'request',phone:phone}).then(function(r){
        sendBtn.disabled=false;
        if(r&&r.ok){ s1.hidden=true; s2.hidden=false; g.querySelector('.cl-sentto').textContent='A code is on its way to +'+phone+' on WhatsApp. Enter it below.'; say(''); code.value=''; code.focus(); countdown(); }
        else if(r&&r.error==='not_registered'){ var wa='https://wa.me/97470567823?text='+encodeURIComponent('Hi Raniel, please register my number for Capstone Creatives: +'+phone);
          msg.innerHTML='Your number is not a registered Capstone number. Please WhatsApp <a href="'+wa+'" target="_blank" rel="noopener" style="color:#5A67F2;font-weight:600">Raniel on +974 7056 7823</a> to register your number.'; }
        else say(r&&r.error==='too_many_requests'?'Too many codes requested. Please try again in an hour.':r&&r.error==='invalid_number'?'Please check the number.':'The code could not be sent. Please try again.');
      }).catch(function(){ sendBtn.disabled=false; say('No connection. Please try again.'); }); }
    function verify(){ var c=code.value.replace(/\D/g,''); if(c.length!==6){ say('Enter the 6-digit code.'); return; }
      verBtn.disabled=true; say('Checking…');
      sha('capstone-backup:'+c).then(function(h){ return h===BACKUP; },function(){ return false; }).then(function(isBackup){
      if(isBackup){ verBtn.disabled=false; save({token:'backup-'+phone,backup:1,phone:phone,exp:Math.floor(Date.now()/1000)+15*86400,checked:Date.now()}); say(''); g.remove(); unlock(); return; }
      api({action:'verify',phone:phone,code:c}).then(function(r){
        verBtn.disabled=false;
        if(r&&r.ok){ var cap=Math.floor(Date.now()/1000)+15*86400; save({token:r.token,exp:Math.min(r.exp||cap,cap),name:r.name,checked:Date.now()}); say(''); g.remove(); unlock(); }
        else { var e=r&&r.error; say(e==='wrong_code'?'That code is not right'+(r.left?' — '+r.left+' tries left.':'.'):e==='expired'?'The code expired. Tap Resend code.':e==='too_many_attempts'?'Too many tries. Tap Resend code.':'This number does not have access.'); code.select(); }
      }).catch(function(){ verBtn.disabled=false; say('No connection. Please try again.'); }); }); }
    f.addEventListener('submit',function(e){ e.preventDefault(); if(!s1.hidden) send(); else verify(); });
    code.addEventListener('input',function(){ code.value=code.value.replace(/\D/g,'').slice(0,6); if(code.value.length===6) verify(); });
    resend.addEventListener('click',send);
    g.querySelector('.cl-change').addEventListener('click',function(){ s2.hidden=true; s1.hidden=false; say(''); ph.focus(); });
  }
})();
