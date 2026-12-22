/* The tour itself: which step we're on, the light, and the clicker. The words are in steps.js.
   Clickers act like a keyboard: Page Down or an arrow is next, Page Up or back arrow is back.
   Their other buttons (start, stop, black screen) must never throw us out in front of a room. */
(function(){
  'use strict';
  const LV = window.TOUR, flat = [];
  LV.forEach((l,i)=>{ flat.push({ k:'level', h:l.name, p:l.line, lv:i }); l.steps.forEach(s=>flat.push(Object.assign({ lv:i }, s))); });
  window.TOUR_FLAT = flat;
  const APPS = { tracker:['The tracker','#15161a','<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10"/>'], ghl:['GHL','#0a5fa8','<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'],
    teamup:['GoTeamUp','#13733a','<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>'], trainerize:['Trainerize','#6a3fc0','<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>'],
    slack:['Slack','#8a1c55','<path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18"/>'], client:['The client','#6b4a12','<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'], hand:['By hand','#b0201f','<path d="M12 9v5M12 17.5v.01"/><circle cx="12" cy="12" r="9"/>'] };
  const svg = p => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
  const app = k => APPS[k] ? '<span class="tr-app" style="--a:'+APPS[k][1]+'">'+svg(APPS[k][2])+APPS[k][0]+'</span>' : '<span class="tr-app" style="--a:var(--spark-deep)">Step '+k+'</span>';
  const $ = s => document.querySelector(s);
  let at = -1, part = 0, mode = 'welcome', turn = 0, scrolled = false, black = false;    // mode: welcome, step, levels, end, play
  const ui = document.createElement('div'); ui.className = 'tr full'; ui.setAttribute('role','dialog'); ui.setAttribute('aria-modal','true'); ui.setAttribute('aria-label','Tutorial'); ui.tabIndex = -1;
  const bar = document.createElement('div'); bar.className = 'tr-play'; bar.hidden = true;
  bar.innerHTML = '<span>Practice<span class="w">. Pretend people, and nothing gets sent</span></span><button type="button" data-do="back2">Back to the tutorial</button><button type="button" data-do="exit">Finish</button>';

  const isFull = s => ['level','flow','quiz','say'].includes(s.k), parts = s => s.k==='flow' ? s.n.length : s.k==='quiz' ? 2 : 1;
  const where = s => { const mine = flat.filter(x=>x.lv===s.lv), i = mine.indexOf(s);
    return '<div class="tr-where"><span>Level '+(s.lv+1)+' of '+LV.length+(s.k==='level'?'':' · '+LV[s.lv].name)+'</span><span class="tr-dots" aria-hidden="true">'+mine.map((_,k)=>'<i class="'+(k<=i?'on':'')+'"></i>').join('')+'</span></div>'; };
  const nav = (next='Next') => '<div class="tr-nav"><button type="button" class="tr-b" data-do="levels">All levels</button><span class="sp"></span><button type="button" class="tr-b" data-do="back"'+(at<0?' disabled':'')+'>Back</button><button type="button" class="tr-b go" data-do="next">'+next+'</button></div>';

  function tidy(){                      // every step starts from a clean screen, so Back works as well as Next
    ['gate','stillYou'].forEach(i=>$('#'+i).classList.add('hide'));
    document.querySelectorAll('.modal-bg.show,.ci-bg.show').forEach(e=>e.classList.remove('show'));
    if(typeof nt!=='undefined' && nt) nt.draft = '';
    ciTarget = null; taPanel = null; taMenu = false; taOpen = null;
    sf = null; sh.mode = 'list'; memberFilter = 'active'; setTodayView('moves'); setRetTodayView('moves'); renderShiftHome();
  }
  const find = s => { if(!s.at) return null; const e = typeof s.at==='function' ? s.at() : $(s.at); return e && e.getClientRects().length ? e : null; };
  function light(){
    if(mode!=='step') return;
    const s = flat[at]; if(!s || isFull(s)) return;
    const ring = $('.tr-ring'), box = $('.tr-box'); if(!ring || !box) return;
    const e = find(s);
    if(!e){ ring.classList.add('none'); return; }
    const H = innerHeight, W = innerWidth, b = box.offsetHeight+34;
    if(!scrolled){ scrolled = true; e.style.scrollMarginTop = '76px'; e.scrollIntoView({ block:'start' }); e.style.scrollMarginTop = ''; }
    const r = e.getBoundingClientRect();
    // the words go where they cover least of the thing we're looking at
    const low = Math.max(0, Math.min(r.bottom,H)-Math.max(r.top,H-b)), high = Math.max(0, Math.min(r.bottom,b)-Math.max(r.top,0));
    const up = box.classList.contains('up');   // low down unless that hides it: headings are at the top
    box.classList.toggle('up', high < low*.35 && (up || low>4));
    const P = 7, l = Math.max(4, r.left-P), t = Math.max(4, r.top-P), rr = Math.min(W-4, r.right+P), bb = Math.min(H-4, r.bottom+P);
    if(ring.classList.contains('none')){ ring.style.transition = 'none'; requestAnimationFrame(()=>{ ring.style.transition = ''; }); }
    ring.classList.remove('none'); Object.assign(ring.style, { left:l+'px', top:t+'px', width:Math.max(0,rr-l-6)+'px', height:Math.max(0,bb-t-6)+'px' });
  }
  async function draw(){
    const mine = ++turn; ui.classList.toggle('off', mode==='play'); bar.hidden = mode!=='play'; document.body.classList.toggle('touring', mode!=='play');
    if(mode==='play') return;
    const s = flat[at], full = mode!=='step' || isFull(s);
    if(!full){                          // put the real screen in place, then light it up
      const keep = ui.classList.contains('full');
      try{ tidy(); await (s.go && s.go()); }catch(e){ console.error('TOUR '+s.h+': '+e.message); }
      if(mine!==turn) return;
      ui.classList.remove('full'); if(keep) ui.scrollTop = 0; scrolled = false;
      const old = $('.tr-ring'), was = old && !old.classList.contains('none') ? old.getAttribute('style') : '';      // the light slides from where it was
      ui.innerHTML = '<div class="tr-ring'+(was?'':' none')+'" style="'+(was||'')+'"></div><div class="tr-box">'+where(s)+'<div aria-live="polite"><h2>'+s.h+'</h2><p class="tr-p">'+s.p+'</p></div>'+nav()+'</div>';
      light(); setTimeout(light, 60);
    }else{
      ui.classList.add('full'); let mid = '', next = 'Next', top = s ? where(s) : '<div class="tr-where"><span>Bodysculpt tracker</span></div>';
      if(mode==='welcome'){ const was = tourRealStore.get();
        mid = '<h2>Let’s show you how it all works</h2><p class="tr-p">'+LV.length+' short levels. Everything you’ll see is the real tracker with pretend people in it, so nothing you press here is real.</p>'+(was>5 && was<flat.length-1 ? '<p style="margin:26px 0 0"><button type="button" class="tr-b" data-do="resume">Carry on from level '+(flat[was].lv+1)+'</button></p>':''); next = 'Start'; }
      else if(mode==='levels'){ mid = '<h2>Pick a level</h2><ol class="tr-levels">'+LV.map((l,i)=>'<li><button type="button" data-lv="'+i+'" class="'+(s&&s.lv===i?'here':'')+'"><b>'+(i+1)+'</b>'+l.name+'</button></li>').join('')+'</ol>'; top = '<div class="tr-where"><span>All levels</span></div>'; }
      else if(mode==='end'){ mid = '<h2>That’s the lot. You’re ready.</h2><p class="tr-p">Have a play first if you like. Tick things, open things, send a checklist. It’s all pretend, so you can’t get it wrong.</p>'; top = '<div class="tr-where"><span>All '+LV.length+' levels done</span></div>'; }
      else if(s.k==='level') mid = '<div class="tr-lv">Level '+(s.lv+1)+'</div><h2>'+s.h+'</h2><p class="tr-p">'+s.p+'</p>';
      else if(s.k==='say') mid = '<h2>'+s.h+'</h2><p class="tr-p">'+s.p+'</p>';
      else if(s.k==='flow') mid = '<h2>'+s.h+'</h2><div class="tr-flow'+(s.plain?' plain':'')+'" aria-live="polite">'+s.n.map((n,i)=>'<div class="tr-n'+(i<part?' on':i===part?' on new':'')+'">'+app(n[0])+'<p>'+n[1]+'</p></div>').join('')+'</div>';
      else mid = '<div class="tr-lv">Quick question</div><h2>'+s.h+'</h2>'+(part ? '<div class="tr-ans" role="status">'+svg('<path d="M4 12.5l5.5 5.5L20 7"/>')+'<span>'+s.a+'</span></div>' : '<p class="tr-hint">Have a think, then press next.</p>');
      const foot = mode==='levels' ? '<div class="tr-nav"><button type="button" class="tr-b" data-do="exit">Leave the tutorial</button><button type="button" class="tr-b" data-do="play">Have a play</button><span class="sp"></span><button type="button" class="tr-b go" data-do="next">Close</button></div>'
        : mode==='end' ? '<div class="tr-nav"><button type="button" class="tr-b" data-do="back">Back</button><span class="sp"></span><button type="button" class="tr-b" data-do="play">Have a play</button><button type="button" class="tr-b go" data-do="exit">Finish</button></div>' : nav(s && s.k==='quiz' && !part ? 'Show me' : next);
      ui.innerHTML = '<div class="tr-full">'+top+'<div class="tr-mid">'+mid+'</div>'+foot+'</div>'; 
      const n = ui.querySelector('.tr-n.new'); if(n && n.getBoundingClientRect().bottom>innerHeight-80) n.scrollIntoView({ block:'center' }); else if(!part) ui.scrollTop = 0;
    }
    if(black) ui.insertAdjacentHTML('beforeend','<div class="tr-black"></div>');
    ui.focus({ preventScroll:true });
  }
  function go(n, p){
    at = Math.max(0, Math.min(flat.length-1, n)); part = p||0; mode = 'step';
    try{ history.replaceState(null, '', '#step-'+(at+1)); }catch(e){}
    tourRealStore.set(at); draw();
  }
  function next(){
    if(black){ black = false; return draw(); }
    if(mode==='welcome') return go(0);
    if(mode==='levels'){ mode = at<0 ? 'welcome' : 'step'; return draw(); }
    if(mode==='end') return;                               // one press too many at the end does nothing
    if(part<parts(flat[at])-1){ part++; return draw(); }
    if(at===flat.length-1){ mode = 'end'; tourRealStore.set(0); return draw(); }
    go(at+1);
  }
  function back(){
    if(black){ black = false; return draw(); }
    if(mode==='levels') return next();
    if(mode==='end') return go(flat.length-1, parts(flat[flat.length-1])-1);
    if(mode==='welcome') return;
    if(part>0){ part--; return draw(); }
    if(at===0){ mode = 'welcome'; at = -1; return draw(); }
    go(at-1, parts(flat[at-1])-1);
  }
  window.tourGo = go; window.tourFind = find;      // for the tests
  const act = { next, back, levels:()=>{ mode = 'levels'; draw(); }, exit:()=>{ location.href = location.pathname; },
    play:()=>{ tidy(); mode = 'play'; goHome(); scrollTo(0,0); draw(); }, back2:()=>{ mode = at<0 ? 'welcome' : 'levels'; draw(); }, resume:()=>go(tourRealStore.get()) };
  const press = e => { const b = e.target.closest('button'); if(!b) return false; e.stopPropagation(); if(b.dataset.lv!==undefined) go(flat.findIndex(s=>s.lv===Number(b.dataset.lv))); else if(act[b.dataset.do]) act[b.dataset.do](); return true; };
  ui.addEventListener('click', e=>{ if(press(e)) return; if(e.target.closest('.tr-box') || mode==='levels' || mode==='end') return; next(); });
  bar.addEventListener('click', press);
  const NEXT = ['PageDown','ArrowRight','ArrowDown',' ','Spacebar','Enter','MediaTrackNext'], BACK = ['PageUp','ArrowLeft','ArrowUp','Backspace','MediaTrackPrevious'];
  window.addEventListener('keydown', e=>{
    if(mode==='play' || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key, onButton = (k==='Enter'||k===' ') && document.activeElement && document.activeElement.closest('.tr button');
    if(onButton){ e.stopImmediatePropagation(); return; }           // someone using the keyboard properly
    let f = NEXT.includes(k) ? next : BACK.includes(k) ? back : k==='Escape' ? act.levels : (k==='b'||k==='B'||k==='.') ? ()=>{ black = !black; draw(); } : null;
    if(k==='Escape' && mode==='levels') f = next;
    if(!f && k!=='F5') return;
    e.preventDefault(); e.stopImmediatePropagation();
    if(f && !e.repeat) f();                                          // holding the button down is still one press
  }, true);
  window.addEventListener('resize', ()=>{ scrolled = false; light(); });

  function begin(){
    document.body.append(ui, bar); setInterval(light, 200);
    const h = /^#step-(\d+)$/.exec(location.hash||'');
    if(h && flat[h[1]-1]) go(h[1]-1); else draw();
  }
  document.body.append(ui); ui.innerHTML = '<div class="tr-full"><div class="tr-mid"><h2>Getting it ready…</h2></div></div>';
  // wait for the pretend people to be in
  const t0 = performance.now(); (function wait(){ if((members.length && placeReady && taExtrasLoaded) || performance.now()-t0>6000) return begin(); if(members.length && !taExtrasLoaded) taLoadExtras(); setTimeout(wait, 60); })();
})();
