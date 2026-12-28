/* The tour's pretend world. Loaded only when the address ends ?tour, before anything else on the page.
   It is the real tracker with made-up people, on a pretend Monday (4 January 2027, quarter past ten).
   Nothing leaves the page: the database, the server jobs and this device's storage are all swapped
   for copies held in memory, so nothing real is shown and nothing can be saved, sent or posted. */
(function(){
  'use strict';
  /* ---- a clock that always says Monday morning ---- */
  const Real = Date, shift = new Real(2027,0,4,10,15).getTime() - Real.now();
  class Pretend extends Real { constructor(...a){ if(a.length) super(...a); else super(Real.now()+shift); } static now(){ return Real.now()+shift; } }
  window.Date = Pretend;
  const DAY = 86400000, mid = n => { const d = new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()-n); return d.getTime(); };
  const ymd = n => { const d = new Date(mid(n)+DAY/2); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
  const at = (n,h) => new Date(mid(n)+h*3600000).toISOString();
  const word = n => new Date(mid(n)).toLocaleDateString('en-GB',{day:'numeric',month:'short'});

  /* ---- storage in memory, so the real sign-in and saved work are never touched ---- */
  const box = () => { const m = new Map(); return { getItem:k=>m.has(String(k))?m.get(String(k)):null, setItem:(k,v)=>{ m.set(String(k),String(v)); }, removeItem:k=>{ m.delete(String(k)); }, clear:()=>m.clear(), key:i=>[...m.keys()][i]||null, get length(){ return m.size; } }; };
  let real = null; try{ real = window.localStorage; }catch(e){}
  window.tourRealStore = { get:()=>{ try{ return Number(real.getItem('bsj_tour'))||0; }catch(e){ return 0; } }, set:n=>{ try{ real.setItem('bsj_tour', String(n)); }catch(e){} } };
  ['localStorage','sessionStorage'].forEach(k=>{ const b = box(); Object.defineProperty(window, k, { configurable:true, get:()=>b }); });

  /* ---- the people ---- */
  const C = (id,name,day,o={}) => Object.assign({ id, name, email:id+'@pretend.test', coach:'Dan', day0:day==null?null:mid(day), booked:day==null?null:mid(day), firstSessionDone:day!=null,
    completed:['intro'], doneMeta:{}, doneBy:{}, checks:{}, missed:[], outcome:null, extraDays:0, pausedDays:0, pausedAt:null, notes:'', personal:'' }, o);
  const did = (day, ...ids) => { const D = { intro:-3, d1_text:1, wk2:7, wk3:14, wk4:21, wk5:28, wk6:35 }, all = ['intro',...ids]; return { completed:all, doneMeta:Object.fromEntries(all.map(i=>[i, word(day-D[i])])), doneBy:Object.fromEntries(all.map(i=>[i,'Dan'])) }; };
  const roster = [
    C('c1','Nina Newstart',null,{ booked:mid(-2), completed:[], personal:'Two girls, works nights' }),
    C('c2','Will Waiting',null,Object.assign(did(0),{ booked:mid(-1) })),
    C('c3','Tina Trial',2,did(2)),
    C('c4','Sam Sample',7,Object.assign(did(7,'d1_text'),{ personal:'Son called Alfie, loves a brew' })),
    C('c5','Priya Practice',14,did(14,'d1_text','wk2')),
    C('c6','Harry Hopeful',23,did(23,'d1_text','wk2','wk3')),
    C('c7','Pete Pretend',30,did(30,'d1_text','wk2','wk3','wk4','wk5')),
    C('c8','Fay Fiction',37,did(37,'d1_text','wk2','wk3','wk4','wk5','wk6')),
    C('c9','Max Makebelieve',19,Object.assign(did(19,'d1_text','wk2'),{ pausedAt:mid(5) })),
    C('c10','Ellie Example',43,Object.assign(did(43,'d1_text','wk2','wk3','wk4','wk5','wk6'),{ outcome:'stayed', signedUp:true })),
    C('c11','Lee Leftit',60,Object.assign(did(60,'d1_text','wk2','wk3','wk4'),{ outcome:'left', followUpOn:mid(0), followUpStatus:'pending' })),
  ];
  const people = [ // name, joined (days ago), plan, sessions a week oldest to newest for the last nine weeks, extras
    ['Ellie Example',0,'Gold',[3,3,3,3,3,3,2,3,1],{ book:2, card:true }],
    ['Gus Goodman',30,'Gold',[0,0,0,0,3,3,2,3,1],{ book:2 }],
    ['Nell Newish',52,'Silver',[0,0,2,2,2,3,2,2,1],{ book:1 }],
    ['Mia Member',420,'Gold',[3,3,4,3,3,2,3,3,1],{ book:3, personal:'Training for a 10k in March' }],
    ['Ruby Risk',300,'Gold',[3,3,3,2,2,1,0,0,0],{ last:13, personal:'New job in Leeds' }],
    ['Fred Fade',510,'Silver',[2,3,2,2,1,1,1,0,0],{ last:9 }],
    ['Dot Drift',240,'Gold',[2,2,2,2,1,1,0,1,0],{ last:6 }],
    ['Olly Open',210,'Gold',[3,2,2,2,1,0,0,0,0],{ last:30, open:3 }],
    ['Paula Paused',290,'Gold',[3,2,3,2,0,0,0,0,0],{ last:33, paused:true }],
    ['Carl Cancel',600,'Silver',[2,2,1,2,1,2,1,1,0],{ last:4, leaving:true, book:1 }],
    ['Ann Iversary',361,'Gold',[3,3,3,3,3,3,2,3,1],{ book:2 }],
    ['Ben Birthday',200,'Gold',[2,3,2,3,3,2,3,2,1],{ book:2, dob:'1987-01-07' }],
  ];
  const cid = i => 'pretendContact'+String(i).padStart(2,'0'), rid = i => 'r'+(i+1);
  const retention = people.map(([name,j,,,x],i)=>({ id:rid(i), name, email:rid(i)+'@pretend.test', coach:['Dan','Grace','Gaz'][i%3], personal:x.personal||'', notes:'', dob:x.dob||null, joined:mid(j),
    fromChallenger:i===0?'c10':null, completed:i===0?[]:i===1?['welcome_card']:['welcome_card','day30','day60'], missed:[], doneMeta:{}, left:false })).filter(m=>m.name!=='Ann Iversary');   // long-standing members are often only on GoTeamUp
  function attendance(){
    const mon = mid((new Date().getDay()+6)%7), a = { updated:new Date().toISOString(), upcomingRead:new Date().toISOString(), complete:true, members:[], weeks:{}, last:{}, upcoming:{}, openGym:{} };
    people.forEach(([name,j,plan,w,x],i)=>{ const tid = String(100+i);
      a.members.push({ id:cid(i), tid, name, email:rid(i)+'@pretend.test', since:ymd(j), plan:'Membership - '+plan, paused:!!x.paused, leaving:!!x.leaving });
      a.weeks[tid] = {}; w.forEach((n,k)=>{ if(n) a.weeks[tid][weekKeyOfTs(mon-(w.length-1-k)*7*DAY+DAY/2)] = n; });
      if(j>90) for(let k=9;k<=j/7;k++) a.weeks[tid][weekKeyOfTs(mon-k*7*DAY+DAY/2)] = 2+(k%3===0?1:0);
      a.last[tid] = ymd(x.last==null?0:x.last);
      if(x.book) a.upcoming[tid] = Array.from({length:x.book},(_,k)=>at(-1-k*2,18));
      if(x.open) a.openGym[tid] = Array.from({length:x.open},(_,k)=>at(2+k*3,10)); });
    return a;
  }
  const brief = (name, last, food, slack, points, message, voice) => ({ name, at:at(0,6.8), period:{ from:ymd(7), to:ymd(1) },
    sessions:{ found:true, lastWeek:last, thisWeek:0, total:last+1, booked:2, list:Array.from({length:last},(_,k)=>({ at:at(6-k*2,18), type:'Bodysculpt PT', with:['Dan','Grace','Gaz'][k%3] })), thisWeekList:[] },
    app:{ found:true, lastIn:at(1,20), workoutsDone:2, workoutsMissed:1, bodyStats:1, bodyStatsMissed:0, food:{ daysLogged:food, partDays:1, calGoal:1750, avgCal:1690, proGoal:120, avgPro:98 } },
    slack, points, message, voice, errors:[] });
  const rows = { seeded:true, roster, retention, 'attendance-teamup':attendance,
    'checkin-briefs':{ at:at(0,6.8), briefs:{
      c4:brief('Sam Sample',3,5,[{ coach:'grace', day:ymd(3), text:'First full press-up tonight. Buzzing with it.' }],['Three sessions in the first week. Make a fuss of it.','First full press-up on Friday with Grace.','Protein is a bit low. One easy swap would do it.'],
        'Hi Sam, how are you getting on? Three sessions in your first week, and Grace told me about the press-up. Brilliant. How are you finding the food side?','Hi Sam, just wanted to say well done on last week. Three sessions, and Grace told me about that press-up. How are you feeling after it all?'),
      c5:brief('Priya Practice',2,2,[],['Two sessions, same as the week before.','Food only logged on two days. Ask how it feels, no telling off.'],
        'Hi Priya, how was your week? Really good to see you in twice again. How are you finding the food tracking?','Hi Priya, how are you? Two more sessions done. How are you finding the tracking side of it?') } },
    'welcome-cards':{ cards:{ w1:{ contactId:'w1', name:'Ellie Example', email:'r1@pretend.test', address:['1 Pretend Street','Warrington','WA1 1AA'], personal:'Got her first pull-up in week 5', mentions:[{ coach:'Grace', day:'Tue 22 Dec', text:'Ellie got her first pull-up!' }], createdAt:at(0,8) } } },
    'anniversary-cards':{ cards:{ a1:{ contactId:'a1', name:'Ann Iversary', email:'r11@pretend.test', address:['2 Pretend Street','Warrington','WA1 1AA'], date:ymd(-4), sessions:141, card:'Ann, a whole year! 141 sessions. We\'re so glad you walked in.', label:'Ann. One year. 141 sessions.', gift:'water bottle', createdAt:at(3,8) } } },
    'catchup-bookings':{ bookings:[
      { id:'b1', name:'Mia Member', email:'r4@pretend.test', who:'dan', date:ymd(0), time:'17:00', note:'Training for my 10k', createdAt:at(4,19), seen:true },
      { id:'b2', name:'Gus Goodman', email:'r2@pretend.test', who:'ash', date:ymd(-2), time:'18:00', note:'Food at weekends', createdAt:at(1,20) } ] },
    'catchup-blocks':{ blocks:{ [ymd(-2)+'T16:00']:{ dan:{ why:'Intro', by:'Dan', at:at(1,9) } } } },
    'note-counts':{ c4:2, r5:1, r4:1 }, 'notes-moved':{}, 'member-notes':{}, 'member-actions':{ items:[] }, 'challenge-flags':{} };

  /* ---- the pretend database ---- */
  const copy = v => v===undefined ? undefined : JSON.parse(JSON.stringify(v)), stamps = {};
  const row = k => { if(typeof rows[k]==='function') rows[k] = rows[k](); return rows[k]===undefined ? null : { key:k, value:copy(rows[k]), updated_at:stamps[k]||at(0,7) }; };
  const put = r => { rows[r.key] = copy(r.value); stamps[r.key] = r.updated_at||new Date().toISOString(); };
  function from(table){
    let keys = null, change = null; const q = {
      select:()=>q, order:()=>q, limit:()=>q, is:()=>q,
      in:(k,l)=>{ keys = l; return q; }, eq:(k,v)=>{ if(k==='key') keys = [v]; return q; },
      insert:r=>{ [].concat(r).forEach(put); return q; }, upsert:r=>{ [].concat(r).forEach(put); return q; }, update:v=>{ change = v; return q; },
      then:(ok,no)=>Promise.resolve().then(()=>{
        if(table==='coaches') return { data:[{ name:'Dan', role:'coach', active:true }], error:null };
        if(change){ keys.forEach(k=>put(Object.assign({ key:k }, change))); return { data:keys.map(row), error:null }; }
        return { data:(keys||[]).map(row).filter(Boolean), error:null };
      }).then(ok,no) };
    return q;
  }
  const session = { access_token:'practice', user:{ email:'dan@pretend.test' } }, fine = async()=>({ data:{ session }, error:null });
  const channel = { on:()=>channel, subscribe:fn=>{ if(fn) setTimeout(()=>fn('SUBSCRIBED'),0); return channel; }, unsubscribe(){} };
  const client = { from, channel:()=>channel, removeChannel(){}, auth:{ getSession:fine, signInWithPassword:fine, verifyOtp:fine, updateUser:fine, signOut:fine, onAuthStateChange:()=>({ data:{ subscription:{ unsubscribe(){} } } }) } };
  // the real library may still load after this: it can't replace this one
  Object.defineProperty(window, 'supabase', { configurable:false, get:()=>({ createClient:()=>client }), set(){} });

  /* ---- the pretend checklist. The questions are a copy of netlify/lib/shifts.js; tests/tour.test.cjs checks they match ---- */
  const GROUPS = { six: 'Challenger', new90: 'First 90 days', member: 'Member', other: 'Not on the tracker yet' };
  const ITEMS = [
    { id: 'ticked', type: 'check', label: 'Everyone ticked off their session' },
    { id: 'wow', type: 'people', label: 'Any WOW moments to capitalise on?', hint: 'New job, promotion, birthday, milestone', ask: "What's the moment, and how do we act on it?", prefix: 'WOW moment: ' },
    { id: 'six', type: 'people', group: 'six', label: 'Any challenger updates?', missed: true, ask: "How's it going?" },
    { id: 'new90', type: 'people', group: 'new90', label: 'Any updates on people in their first 90 days?', missed: true, ask: "What's the update?" },
    { id: 'member', type: 'people', group: 'member', label: 'Any member updates?', ask: "What's the update?" },
    { id: 'other', type: 'text', label: 'Anything else from the session?', hint: 'How it went, or something for Ash or another coach', ask: 'What do we need to know?' },
    { id: 'trainerize', type: 'yesno', label: 'Is Trainerize up to date?', askOn: 'no', ask: "What's outstanding?" },
    { id: 'pass', type: 'text', inside: 'trainerize', label: 'Anything the next team needs updating on?', ask: 'What do they need to know?' },
    { id: 'onboarding', type: 'yesno', label: 'Onboarding checklist complete?', go: 'today', goText: "Open Today's moves" },
    { id: 'newmembers', type: 'check', when: 'firstMonday', label: "New members' engagement checked", hint: "Who's below their aim?", go: 'first90', goText: 'Open First 90 days' },
    { id: 'reset', type: 'check', label: 'Hoovered, gym reset' },
  ];
  window.tourItems = { ITEMS, GROUPS };
  const S1 = { id:ymd(0)+'-early', day:ymd(0), part:'early', coaches:['Dan'], sessions:3, startsAt:Date.parse(at(0,6)), endsAt:Date.parse(at(0,10)), late:false, done:null };
  const S0 = { id:ymd(2)+'-early', day:ymd(2), part:'early', coaches:['Dan','Grace'], sessions:2, startsAt:Date.parse(at(2,8)), endsAt:Date.parse(at(2,10)), late:false, done:{ by:'Grace', at:Date.parse(at(2,10.3)) }, slack:true,
    answers:{ ticked:{v:true}, wow:{v:'no'}, six:{v:'yes'}, new90:{v:'no'}, member:{v:'yes'}, other:{v:'no'}, trainerize:{v:'yes'}, pass:{v:'no'}, onboarding:{v:'yes'}, reset:{v:true} },
    notes:[ { nid:'n1', q:'six', name:'Sam Sample', group:'six', here:'came', text:'Knee a bit sore on lunges. Swapped to step-ups.', follow:true, who:'Dan', ghl:'saved' },
            { nid:'n2', q:'member', name:'Mia Member', group:'member', here:'came', text:'Signed up for a 10k in March.', ghl:'saved' } ] };
  const crowd = [['c4','six','came'],['c5','six','came'],['c6','six','no show'],['c3','six','came']].map(([id,group,here])=>({ pid:'r:'+id, name:roster.find(m=>m.id===id).name, group, here }))
    .concat([[1,'new90','came'],[2,'new90','cancelled late'],[3,'member','came'],[10,'member','came'],[11,'member','came']].map(([i,group,here])=>({ pid:'m:'+cid(i), name:people[i][0], group, here })));
  function checklist(b){
    if(b.action==='home') return { mine:S1.done?[]:[S1], missed:[] };
    if(b.action==='list') return { shifts:[S1,S0], items:ITEMS, groups:GROUPS };
    if(b.action==='followup'){ const n = S0.notes.find(x=>x.nid===b.nid); if(n) n.followDone = b.done ? { by:'Dan', at:Date.now() } : null; return { shift:S0 }; }
    if(b.action==='open') return { shift:Object.assign({ practice:true }, S1), items:ITEMS, groups:GROUPS, team:['Ash','Dan','Gaz','Grace'], people:crowd, live:true };
    const notes = (b.notes||[]).map((n,i)=>Object.assign({ nid:'p'+i }, n, crowd.find(p=>p.pid===n.pid)));
    return { practice:true, shift:Object.assign({}, S1, { notes }), slackPost:['✅ Post-Shift Checklist'].concat(ITEMS.map(i=>{ const a = (b.answers||{})[i.id]||{};
      return '✅  *'+i.label+'*'+(i.type==='check'?'':'  '+(a.v==='yes'?'Yes':'No'))+(a.text?'\n'+a.text:'')+notes.filter(n=>n.q===i.id).map(n=>'\n*'+n.name+'*: '+n.text+(n.follow?'\n_Follow up: '+n.who+'_':'')).join(''); })) };
  }
  const theirs = { 'Sam Sample':[{ text:'Knee a bit sore on lunges. Swapped to step-ups.', by:'Grace', type:'Training', written:'Sat 2 Jan 2027, early', at:at(2,10) },{ text:'Goal: feel comfortable in my clothes again.', by:'', type:'General', at:at(12,9) }],
    'Ruby Risk':[{ text:'Rang Ruby. New job in Leeds, so evenings are tricky. Trying Saturdays.', by:'', type:'General', at:at(0,9.8) }], 'Mia Member':[{ text:'Signed up for a 10k in March.', by:'Grace', type:'Training', written:'Sat 2 Jan 2027, early', at:at(2,10) }] };
  function notes(b){
    if(b.action==='search') return { contacts:[] };
    const p = b.person||{}, l = theirs[p.name] = theirs[p.name]||[];
    if(b.action==='add') l.unshift({ text:b.text, by:'Dan', type:b.type, at:new Date().toISOString() });
    return { contact:{ id:'x', name:p.name, email:p.email }, how:'id', notes:l };
  }
  function membership(b){
    const a = ((rows['member-actions']||{}).items||[]).find(x=>x.id===b.id); if(!a) return { processed:[] };
    a.status = 'done'; if(a.days) a.until = ymd(-a.days);
    a.result = ['Practice only. On the real tracker this would update GHL and GoTeamUp'+(a.type==='left'?', and switch off their Trainerize.':'.')];
    return { processed:[a] };
  }
  const say = (v,s=200) => new Response(JSON.stringify(v), { status:s, headers:{ 'Content-Type':'application/json' } });
  window.fetch = async(u,o={})=>{
    const job = String(u&&u.url||u).split('?')[0].split('/').pop(); let b = {}; try{ b = JSON.parse(o.body||'{}'); }catch(e){}
    if(job==='shift') return say(checklist(b));
    if(job==='client-notes') return say(notes(b));
    if(job==='member-actions') return say(membership(b));
    if(job==='checkin-brief-background' || job==='guides-now-background' || job==='coach-code') return say({ ok:true });
    return say({ error:'Practice only.' }, 404);
  };
  // nothing else can phone out either
  const no = function(){ throw new Error('Practice only.'); };
  window.XMLHttpRequest = no; window.WebSocket = no; window.EventSource = no;
  try{ navigator.sendBeacon = ()=>true; }catch(e){}
})();
