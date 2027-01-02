/* The tour itself: which step we're on, the light, and the clicker. The words are in steps.js.
   Clickers act like a keyboard: Page Down or an arrow is next, Page Up or back arrow is back.
   Their other buttons (start, stop, black screen) must never throw us out in front of a room. */
(function(){
  'use strict';
  const LV = window.TOUR, flat = [];
  LV.forEach((l,i)=>{ flat.push({ k:'level', h:l.name, p:l.line, lv:i }); l.steps.forEach(s=>flat.push(Object.assign({ lv:i }, s))); });
  window.TOUR_FLAT = flat;
  const APPS = { tracker:['The tracker','#fff','<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10"/>'], ghl:['GHL','#1d74c4','<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'],
    teamup:['GoTeamUp','#1b8a48','<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>'], trainerize:['Trainerize','#7b4fd6','<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>'],
    slack:['Slack','#a8266a','<path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18"/>'], client:['The client','#7a5a20','<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'], hand:['By hand','#cf2b2a','<path d="M12 9v5M12 17.5v.01"/><circle cx="12" cy="12" r="9"/>'] };
  const svg = p => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>';
  const I = { back:svg('<path d="M15 5l-7 7 7 7"/>'), list:svg('<path d="M4 6.5h16M4 12h16M4 17.5h16"/>'), x:svg('<path d="M6 6l12 12M18 6L6 18"/>') };
  const stop = (n,c) => { const a = APPS[n[0]]; return '<li class="tr-n'+c+(a?'':' solo')+'"><span class="tr-dot" style="--a:'+(a?a[1]:'var(--spark)')+(!a||n[0]==='tracker'?';--f:#15161a':'')+'" aria-hidden="true">'+(a?svg(a[2]):n[0])+'</span>'+(a?'<b>'+a[0]+'</b>':'')+'<p>'+n[1]+'</p></li>'; };
  const $ = s => document.querySelector(s);
  let at = -1, part = 0, mode = 'welcome', turn = 0, scrolled = false, black = false;    // mode: welcome, step, levels, end, play
  const ui = document.createElement('div'); ui.className = 'tr full'; ui.setAttribute('role','dialog'); ui.setAttribute('aria-modal','true'); ui.setAttribute('aria-label','Tutorial'); ui.tabIndex = -1;
  const bar = document.createElement('div'); bar.className = 'tr-play'; bar.hidden = true;
  bar.innerHTML = '<span>Practice<span class="w">. Pretend people, and nothing gets sent</span></span><button type="button" data-do="back2">Back to the tutorial</button><button type="button" data-do="exit">Finish</button>';

  const isFull = s => ['level','flow','quiz','say'].includes(s.k), parts = s => s.k==='flow' ? s.n.length : s.k==='quiz' ? 2 : 1;
  const line = (n,of) => '<div class="tr-line" aria-hidden="true"><i style="width:'+Math.round(n/of*100)+'%"></i></div>';
  const top = (t, x) => '<div class="tr-top"><span>'+t+'</span><button type="button" class="tr-ico" data-do="'+(x?'next':'levels')+'" aria-label="'+(x?'Close':'All levels')+'">'+(x?I.x:I.list)+'</button></div>';
  // how far through this level, or on a level's own screen, how far through them all
  const where = s => { const mine = flat.filter(x=>x.lv===s.lv);
    return s.k==='level' ? line(s.lv+1, LV.length)+top('Level '+(s.lv+1)+' of '+LV.length) : line(mine.indexOf(s), mine.length-1)+top((s.lv+1)+'. '+LV[s.lv].name); };
  const nav = (next='Next') => '<div class="tr-nav"><button type="button" class="tr-b sq" data-do="back" aria-label="Back">'+I.back+'</button><button type="button" class="tr-b go" data-do="next">'+next+'</button></div>';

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
    const H = innerHeight, W = innerWidth, b = box.offsetHeight+(W>=700?30:6);
    if(!scrolled){ scrolled = true;       // in the middle of the space the words leave, or from its top if it's too tall
      const head = 70, room = H-box.offsetHeight-head-18, h = e.getBoundingClientRect().height, gap = h<room ? head+(room-h)/2 : head;
      e.style.scrollMarginTop = Math.round(gap)+'px'; e.scrollIntoView({ block:'start' }); e.style.scrollMarginTop = ''; }
    const r = e.getBoundingClientRect();
    // the words go where they cover least of the thing we're looking at
    const low = Math.max(0, Math.min(r.bottom,H)-Math.max(r.top,H-b)), high = Math.max(0, Math.min(r.bottom,b)-Math.max(r.top,0));
    const up = box.classList.contains('up');   // low down unless that hides it: headings are at the top
    box.classList.toggle('up', high < low*.35 && (up || low>4));
    const P = W<700 ? 5 : 7, l = Math.max(4, r.left-P), t = Math.max(4, r.top-P), rr = Math.min(W-4, r.right+P), bb = Math.min(H-4, r.bottom+P);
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
      ui.className = 'tr'; if(keep) ui.scrollTop = 0; scrolled = false;
      const old = $('.tr-ring'), was = old && !old.classList.contains('none') ? old.getAttribute('style') : '';      // the light slides from where it was
      ui.innerHTML = '<div class="tr-ring'+(was?'':' none')+'" style="'+(was||'')+'"></div><div class="tr-box">'+where(s)+'<div class="tr-say" aria-live="polite"><h2>'+s.h+'</h2><p class="tr-p">'+s.p+'</p></div>'+nav()+'</div>';
      light(); setTimeout(light, 60);
    }else{
      let mid = '', head = s ? where(s) : '', foot = '', kind = '';
      const two = (a,b) => '<div class="tr-nav">'+a+b+'</div>', btn = (act,t,go) => '<button type="button" class="tr-b'+(go?' go':'')+'" data-do="'+act+'">'+t+'</button>';
      if(mode==='welcome'){ const was = tourRealStore.get(), on = was>5 && was<flat.length-1;
        head = top('Bodysculpt tracker'); mid = '<img class="tr-logo" src="'+$('#gateLogo').src+'" alt=""><h2>Let’s show you how it all works</h2><p class="tr-p">'+LV.length+' short levels on the real tracker, filled with pretend people. Nothing you press here is real.</p>';
        foot = on ? two(btn('next','Start again'), btn('resume','Carry on at level '+(flat[was].lv+1),1)) : two('', btn('next','Start',1)); }
      else if(mode==='levels'){ kind = 'list'; head = top('', 1); mid = '<h2>Pick a level</h2><ol class="tr-levels">'+LV.map((l,i)=>'<li><button type="button" data-lv="'+i+'" class="'+(s&&s.lv===i?'here':'')+'"><b>'+(i+1)+'</b>'+l.name+'</button></li>').join('')+'</ol>'; foot = two(btn('exit','Leave'), btn('play','Have a play',1)); }
      else if(mode==='end'){ head = line(1,1)+top('All '+LV.length+' levels done'); mid = '<h2>That’s the lot. You’re ready.</h2><p class="tr-p">Have a play first if you like. Tick things, open things, send a checklist. It’s all pretend, so you can’t get it wrong.</p>'; foot = two(btn('exit','Finish'), btn('play','Have a play',1)); }
      else if(s.k==='level'){ kind = 'lvl'; mid = '<div class="tr-num" aria-hidden="true">'+(s.lv+1)+'</div><h2>'+s.h.replace(/\S+-\S+/g,'<span>$&</span>')+'</h2><p class="tr-p">'+s.p+'</p>'; }
      else if(s.k==='say') mid = '<h2>'+s.h+'</h2><p class="tr-p">'+s.p+'</p>';
      else if(s.k==='flow'){ kind = 'tr-flowing'; mid = '<h2>'+s.h+'</h2><ol class="tr-flow'+(s.plain?' plain':'')+'" aria-live="polite">'+s.n.map((n,i)=>stop(n, i<part?' on':i===part?' on new':'')).join('')+'</ol>'; }
      else { kind = 'tr-asks'; mid = '<h2>'+s.h+'</h2>'+(part ? '<div class="tr-ans" role="status">'+svg('<path d="M4 12.5l5.5 5.5L20 7"/>')+'<span>'+s.a+'</span></div>' : '<p class="tr-p tr-hint">What do you think?</p>'); }
      ui.className = 'tr full '+kind;
      ui.innerHTML = '<div class="tr-full">'+head+'<div class="tr-mid">'+mid+'</div>'+(foot || nav(s.k==='quiz' && !part ? 'Show me' : s.k==='level' ? 'Let’s go' : 'Next'))+'</div>';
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
    play:()=>{ tidy(); mode = 'play'; try{ history.replaceState(null, '', location.pathname+location.search); }catch(e){} goHome(); scrollTo(0,0); draw(); }, back2:()=>{ mode = at<0 ? 'welcome' : 'levels'; draw(); }, resume:()=>go(tourRealStore.get()) };
  const press = e => { const b = e.target.closest('button'); if(!b) return false; e.stopPropagation(); if(b.dataset.lv!==undefined) go(flat.findIndex(s=>s.lv===Number(b.dataset.lv))); else if(act[b.dataset.do]) act[b.dataset.do](); return true; };
  ui.addEventListener('click', e=>{ if(press(e)) return; if(e.target.closest('.tr-box,.tr-nav') || mode==='levels' || mode==='end') return; next(); });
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
  let from = null;                                        // swipe like a story: left is next, right is back
  ui.addEventListener('touchstart', e=>{ from = e.touches.length===1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive:true });
  ui.addEventListener('touchend', e=>{ if(!from || mode==='levels') return; const t = e.changedTouches[0], x = t.clientX-from[0], y = t.clientY-from[1]; from = null;
    if(Math.abs(x)<48 || Math.abs(x)<Math.abs(y)*1.6) return; if(e.cancelable) e.preventDefault(); if(x<0) next(); else back(); });
  window.addEventListener('scroll', ()=>{ const g = $('.tr-ring'); if(!g || !scrolled) return; g.classList.add('still'); light(); clearTimeout(light.t); light.t = setTimeout(()=>g.classList.remove('still'), 120); }, { capture:true, passive:true });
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
