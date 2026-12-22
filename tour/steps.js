/* What the tour says, in order. To change the words, change them here.
   Four kinds of step:
     spot  h, p, at      the real screen with one thing lit up. go() puts the screen in place first.
     flow  h, n          one box per click: [where it happens, what happens]
     quiz  h, a          a question; the next click shows the answer
     say   h, p          words on their own
   Say only what really happens. If the tracker changes, change the step. */
(function(){
  'use strict';
  const $ = s => document.querySelector(s), wide = () => window.innerWidth>=1024;
  const tab = (k,v) => { activeTab[k] = v; showTracker(k); };
  const today = () => tab('onboarding','today'), board = () => tab('onboarding','checkins'), list = f => { tab('onboarding','members'); setMemberFilter(f||'active'); };
  const ret = v => tab('retention', v||'ret-today'), team = v => tab('shifts', v);
  const openCard = (id,item) => { cbOpen.clear(); cbOpen.add(id+'-'+item); today(); renderToday(); };
  const text = (sel, words, up) => () => { const e = [...document.querySelectorAll(sel)].find(x=>x.textContent.includes(words)); return e && up ? e.closest(up) : e; };
  const menu = k => () => $(wide() ? '#nav-'+k : '#dock-'+k);
  const gate = which => { $('#gate').classList.remove('hide'); $('#gateErr').textContent = ''; ['gateIn','gateCodeBox','gateNewBox'].forEach(i=>$('#'+i).classList.toggle('hide', i!==which)); };
  // the checklist, with these answers already in
  const form = fill => async () => {
    await shiftOpen('2027-01-04-early');
    if(!sf || sf.state!=='ready') return;
    sf.a = {}; sf.notes = []; sf.find = ''; sf.q = '';
    const f = { say:(id,v,t)=>{ sf.a[id] = { v, text:t||'' }; }, note:(q,pid,t,who)=>{ const p = sf.people.find(x=>x.pid===pid); sf.a[q] = { v:'yes' }; sf.notes.push({ q, pid, name:p.name, group:p.group, here:p.here, text:t, follow:!!who, who:who||'' }); }, booked:n=>{ const p = sf.people.find(x=>x.name===n); if(p) p.here = 'booked'; }, find:q=>{ sf.a[q] = { v:'yes' }; sf.find = q; } };
    if(fill) fill(f);
    renderShifts();
  };
  const profile = (name, panel) => () => { ret('ret-attendance'); taMenu = !!panel; taPanel = panel && panel!=='menu' ? panel : null; taResult = null; openTaProfile(tuMembers().find(t=>t.name===name).id, true); };
  const risk = () => { ret('ret-attendance'); setTaView('risk'); };
  const riskRow = n => text('#taTable tbody tr', n);

  window.TOUR = [
  { name:'Your own key', line:'How to get in, and why it needs to be you.', steps:[
    { h:'Everyone has their own login', p:'Your email. Your password. We never share one.', go:()=>gate('gateIn'), at:'.gate-box' },
    { h:'First time? Start here', p:'Type your email, then press this. We’ll email you a code. Forgotten your password? Same button.', go:()=>gate('gateIn'), at:'#gateSend' },
    { h:'Type in the code', p:'It lands in your email. Check your junk if you can’t see it.', go:()=>gate('gateCodeBox'), at:'#gateCodeBox' },
    { h:'Now pick your own password', p:'8 characters or more. Nobody else can see it. Not even Ash.', go:()=>gate('gateNewBox'), at:'#gateNewBox' },
    { h:'On the gym laptop or iPad? Tick this', p:'Then it knows lots of us use it. Leave it alone on your own phone.', go:()=>gate('gateIn'), at:'.gate-shared' },
    { h:'This bar says who you are', p:'It’s on every screen, and every coach has their own colour. Whatever you tick or write gets this name on it.', go:goHome, at:'#whoBar' },
    { h:'Not you? Press this first', p:'Then sign in as you. It takes ten seconds.', go:goHome, at:'#whoBar button' },
    { h:'“Still Dan?”', p:'The gym laptop asks this if nobody touches it for 30 minutes. After 2 hours it signs you out by itself.', go:()=>{ goHome(); $('#stillYou').classList.remove('hide'); }, at:'.still-box' },
    { k:'quiz', h:'You pick up the gym iPad. The bar says “Grace”. You’re not Grace. What do you do?', a:'Press Switch coach, then sign in as you.' },
  ]},

  { name:'Five apps, one team', line:'What each one is for, and how they talk to each other.', steps:[
    { k:'flow', plain:true, h:'We use five apps. Each one has a job.', n:[['tracker','Tells us who needs what today.'],['teamup','Who’s booked in, and who turned up.'],['trainerize','The client’s app. Workouts, food and messages.'],['ghl','Texts, calls, emails, payments and client notes.'],['slack','Our team chat.']] },
    { k:'flow', plain:true, h:'While you’re asleep, they catch up with each other', n:[['teamup','Tells the tracker who came, and who’s booked next.'],['trainerize','Tells the tracker who’s logging their food.'],['ghl','Tells the tracker who’s paused or leaving.'],['tracker','Has it all ready for you in the morning.']] },
    { h:'This is the menu', p:'It’s always here. Four places to go, and that’s it.', go:goHome, at:()=>$(wide()?'header.mast':'.dock') },
    { h:'Home', p:'Your jobs for right now. Always start here.', go:goHome, at:()=>$(wide()?'#homeBtn':'#dock-home') },
    { h:'Onboarding', p:'Everyone on their 6 weeks.', go:today, at:menu('onboarding') },
    { h:'Retention', p:'Our full members. Everyone who stayed.', go:()=>ret(), at:menu('retention') },
    { h:'Team', p:'Things for us. Shift notes, birthdays, and more on the way.', go:()=>team('shifts'), at:menu('shifts') },
    { h:'An orange number means jobs waiting', p:'This says how many are left in there today. No number means you’re all done.', go:today, at:()=>$(wide()?'#todayCount':'#dockN-onboarding') },
    { h:'Looking for someone?', p:'Press Find and type their name. Challengers and members are both in here.', go:()=>{ goHome(); openFind(); $('#findInput').value = 'sam'; renderFind(); }, at:'#findBg .modal, #findBg > div' },
    { k:'quiz', h:'Where do you look first, every single shift?', a:'Home. It tells you what needs doing.' },
  ]},

  { name:'Your home page', line:'Open it at the start of your shift. Check it at the end.', steps:[
    { h:'Your checklist is waiting', p:'If you’re coaching today, this is here. The tracker reads the timetable on GoTeamUp, so it knows it’s your shift.', go:()=>{ goHome(); renderShiftHome(); }, at:'#homeShift .sh-job' },
    { h:'Red means late', p:'If a checklist isn’t in 24 hours after the last session, this box goes red and Ash can see it’s missing.', go:()=>{ goHome(); shHome.mine.forEach(s=>{ s.late = true; }); renderShiftHome(); shHome.mine.forEach(s=>{ s.late = false; }); }, at:'#homeShift .sh-job' },
    { h:'Every Monday: the At Risk members', p:'Members who’ve gone quiet. We check in with them by the end of Tuesday. It goes red on Wednesday.', go:goHome, at:text('#homeShift .sh-job','at risk') },
    { h:'Overdue jobs', p:'These should already be done, so do them first. Tap one and it takes you there.', go:goHome, at:'#homeUrgent' },
    { h:'What did the last shift say?', p:'Tap here to read everyone’s shift notes before you start.', go:goHome, at:'.sh-homelink[onclick*="shiftNotes"]' },
  ]},

  { name:'The post-session checklist', line:'Two minutes at the end of your shift, so the next coach knows what you know.', steps:[
    { h:'One checklist for each shift', p:'Two of you on? Do one between you. It already knows which shift it is.', go:form(), at:'.sh-when' },
    { h:'Did you tick everyone off?', p:'Tick people off in GoTeamUp first. If you’ve missed anyone, their name shows up here.', go:form(f=>f.booked('Priya Practice')), at:'#shQ-ticked' },
    { h:'Any WOW moments?', p:'New job. New baby. First pull-up. Tell us, so we can make a fuss of them.', go:form(f=>f.note('wow','m:pretendContact03','Got a place in a 10k in March. Card from all of us?','Grace')), at:'#shQ-wow' },
    { h:'Now the 6 week people', p:'Press Yes and it shows everyone on their 6 weeks who was on your shift. It gets the names from GoTeamUp.', go:form(f=>f.find('six')), at:'#shQ-six' },
    { h:'Tap a name and write one line', p:'“Knee was sore, so we swapped lunges for step-ups.” That’s plenty.', go:form(f=>f.note('six','r:c4','Knee was sore, so we swapped lunges for step-ups.')), at:'#shQ-six .sh-note' },
    { h:'It shows who didn’t come, too', p:'Someone on their 6 weeks missing a session matters. Tap their name and say what’s happening.', go:form(f=>f.note('six','r:c4','Knee was sore, so we swapped lunges for step-ups.')), at:'#shQ-six .sh-chips' },
    { h:'Does someone need to do something?', p:'Tick “Needs following up” and pick who. It goes on their list until it’s done.', go:form(f=>f.note('six','r:c4','Knee was sore, so we swapped lunges for step-ups.','Dan')), at:'#shQ-six .sh-follow' },
    { h:'People in their first 90 days', p:'Same again. These are our newest members, so little things matter most here.', go:form(f=>f.find('new90')), at:'#shQ-new90' },
    { h:'Everyone else', p:'Same again, for the rest of our members. Nothing to say? Press No and move on.', go:form(f=>f.find('member')), at:'#shQ-member' },
    { h:'Anything else?', p:'How it went. Something broken. Anything Ash or another coach should know.', go:form(f=>f.say('other','yes','Rower 3 is squeaking again.')), at:'#shQ-other' },
    { h:'Is Trainerize up to date?', p:'If it isn’t, say what’s left to do. You can leave a message for the next team in this box, too.', go:form(f=>f.say('trainerize','no','Wednesday’s workout still needs adding.')), at:'#shQ-trainerize' },
    { h:'Is the onboarding list done?', p:'This button takes you straight to it, so you can check before you answer.', go:form(), at:'#shQ-onboarding' },
    { h:'Once a month, there’s one more', p:'On the first Monday, have a look at how our newest members are getting on.', go:form(), at:'#shQ-newmembers' },
    { h:'Hoover. Reset. Done.', p:'Leave it how you’d want to find it.', go:form(), at:'#shQ-reset' },
    { h:'Press send and go home', p:'Missed a question? It’ll show you which one.', go:form(), at:'.sh-foot button' },
    { k:'flow', h:'You press send once. Look what happens.', n:[['slack','The whole checklist is posted in our team chat.'],['ghl','Each note is saved on that client’s record.'],['tracker','You can read those notes on the client here, too.'],['tracker','6 week notes go on their check-in card.'],['tracker','Follow-ups go on the follow-up list.']] },
    { h:'Follow-ups live here', p:'Team, then Shift notes. When you’ve done one, tick it. Everyone can see who did it.', go:()=>{ shiftNotes(); }, at:'.sh-f' },
    { h:'Every old checklist is here', p:'Tap one to read it. Good for a quick look before you start.', go:()=>{ sh.openId = '2027-01-02-early'; shiftNotes(); sh.openId = '2027-01-02-early'; }, at:'.sh-card' },
    { k:'quiz', h:'Sam’s knee was sore today. Where do you write it?', a:'On the checklist, under 6 week trialists. It gets to Slack, GHL and Sam’s check-in card by itself.' },
  ]},

  { name:'Someone new joins', line:'From paying us, to their first session.', steps:[
    { k:'flow', h:'Someone buys the 6 Week Challenge', n:[['client','Pays on our website.'],['ghl','Takes the payment and tells the tracker.'],['tracker','Adds them to our Challengers list.'],['trainerize','They get their app login.'],['teamup','They get an account, so they can book in.']] },
    { h:'This is Today’s moves', p:'Every job for today, for everyone on their 6 weeks. Work down it until it’s empty.', go:today, at:'#todayList' },
    { h:'Job one: the Intro', p:'Nina’s just joined. Tap her card to see everything she needs.', go:()=>openCard('c1','intro'), at:'#act-c1-intro' },
    { h:'Tick each thing as you do it', p:'GoTeamUp, Trainerize, InBody, and her welcome pack. Someone else can carry on where you stopped.', go:()=>openCard('c1','intro'), at:'#act-c1-intro .checklist, #act-c1-intro .detail' },
    { h:'Then press Done', p:'Press it once she’s been to her intro. It starts her emails and puts her guides on Trainerize, so don’t press it early.', go:()=>openCard('c1','intro'), at:'#act-c1-intro .mark-btns' },
    { h:'Waiting for their first session', p:'Will’s intro is done and he’s booked in. When he’s been, press the button. That’s day 0, and his 6 weeks begin.', go:today, at:text('#todayList .action','Will Waiting') },
    { k:'flow', h:'From then on, the emails send themselves', n:[['tracker','Counts the days for every person.'],['ghl','Sends the right email on the right day.'],['client','Gets help every week, without you typing a thing.']] },
    { k:'quiz', h:'Nina hasn’t been to her intro yet. Should you press Done?', a:'No. Done starts her emails. Wait until she’s been.' },
  ]},

  { name:'Looking after the 6 weeks', line:'One proper check-in, every week, for every person.', steps:[
    { h:'The morning after their first session', p:'Send a text about something they did well. The first session is the hardest one.', go:()=>openCard('c3','d1_text'), at:'#act-c3-d1_text' },
    { h:'Done, or Missed', p:'Done means you did it. Missed means it didn’t happen. Be honest, so we can all see what’s true.', go:()=>openCard('c3','d1_text'), at:'#act-c3-d1_text .mark-btns' },
    { h:'The check-in board', p:'One column for each week. One card for each person. They move along when you’ve checked in.', go:board, at:'#ciBoard' },
    { h:'Each card tells you how it’s going', p:'It says when the check-in is due. Red means it’s late, so start with those.', go:board, at:'[data-id="c6"]' },
    { h:'Open the card before you message', p:'Everything you need to know about Sam’s week is in here.', go:()=>{ board(); ciOpen('c4'); }, at:'#ciDrawer .cb' },
    { h:'First, the numbers', p:'Sessions from GoTeamUp. Food and app from Trainerize. Green is good. Red needs a chat.', go:()=>{ board(); ciOpen('c4'); }, at:'#ciDrawer .cb-tiles' },
    { h:'Then, what the coaches said', p:'This came from Grace’s checklist. This is why we fill it in.', go:()=>{ board(); ciOpen('c4'); }, at:'#ciDrawer .cb-notes, #ciDrawer .cb-note-meta' },
    { h:'Then, a message to start you off', p:'Copy it, make it sound like you, and send it on Trainerize. A voice note is even better.', go:()=>{ board(); ciOpen('c4'); }, at:'#ciDrawer .cb-send' },
    { h:'Sent it? Press Checked in', p:'The tracker doesn’t send messages for you. This just tells the team it’s done.', go:()=>{ board(); ciOpen('c4'); }, at:'#ciDrawer .ci-go' },
    { h:'No answer?', p:'Press “Couldn’t reach them”. Pressed the wrong thing? You can untick it.', go:()=>{ board(); ciOpen('c4'); }, at:text('#ciDrawer button','reach them') },
    { h:'The whole journey', p:'Today’s moves has a second page. It shows everyone and every job in one big table.', go:()=>{ today(); setTodayView('table'); }, at:'#todayTable' },
    { h:'The Playbook', p:'Not sure what to say, or why we do it? Every step is explained in here. New coaches, start with this.', go:()=>tab('onboarding','playbook'), at:'.pbx-hero' },
    { k:'quiz', h:'You press “Checked in” on Sam’s card. Has Sam had a message?', a:'No. You send it on Trainerize first. Then you press Checked in.' },
  ]},

  { name:'Staying, pausing or stopping', line:'Everyone on their 6 weeks, and what happens next.', steps:[
    { h:'The Challengers list', p:'Everyone who’s ever done the 6 weeks with us.', go:()=>list(), at:'#memberList' },
    { h:'How many people stay?', p:'Out of everyone who’s finished, this is how many became members. This is the number we want to grow.', go:()=>list(), at:'#convBar' },
    { h:'Pick a group', p:'Active now. Not started. Stayed. Paused. Left, but we said we’d get back in touch.', go:()=>list(), at:'#memberFilters' },
    { h:'The line shows how far in they are', p:'Each dot is a job. Tap the name to see all of their 42 days.', go:()=>list(), at:text('#memberList .mcard','Sam Sample') },
    { h:'Purple means it’s time for the chat', p:'From week 5, it’s time to talk about membership. Ask how they’ve found it, and what they’d like next.', go:()=>list(), at:text('#memberList .mcard','Pete Pretend') },
    { h:'They’re staying? Press Stayed on', p:'They move over to Members by themselves, with their notes.', go:()=>list(), at:()=>{ const c = text('#memberList .mcard','Pete Pretend')(); return c && [...c.querySelectorAll('button')].find(b=>/Stayed/.test(b.textContent)); } },
    { h:'They’re not? Press Left', p:'It can remind you to get back in touch later. No hard feelings.', go:()=>list(), at:()=>{ const c = text('#memberList .mcard','Pete Pretend')(); return c && [...c.querySelectorAll('button')].find(b=>/^\W*Left/.test(b.textContent.trim())); } },
    { h:'Poorly, or on holiday? Pause them', p:'Open their check-in card and press Pause. Their days stop counting, and so do their 6 week emails. Press Resume when they’re back.', go:()=>{ board(); ciOpen('c4'); }, at:text('#ciDrawer button','Pause') },
    { h:'Stopped coming for good?', p:'Press “Didn’t finish”. They come off the board, and we can still see what happened.', go:()=>{ board(); ciOpen('c4'); }, at:text('#ciDrawer button','finish') },
    { h:'Something wrong? Edit it', p:'Name, email, start date, birthday. It’s in “Edit details” on their card.', go:()=>{ board(); ciOpen('c4'); }, at:text('#ciDrawer button','Edit') },
    { h:'Adding someone by hand', p:'You won’t need this often. People who pay online add themselves.', go:()=>list(), at:'.toolbar-add' },
    { k:'quiz', h:'Pete’s line has turned purple. What does that mean?', a:'He’s in week 5. It’s time to talk about membership.' },
  ]},

  { name:'Looking after members', line:'They stayed. Now we keep them.', steps:[
    { h:'Members have their own Today’s moves', p:'It’s shorter, but it works the same way. Work down it until it’s empty.', go:()=>ret(), at:'#retTodayList' },
    { h:'Day one: a welcome card', p:'Their address is here, and something personal to write. The personal bit comes from your shift notes.', go:()=>{ ret(); document.querySelectorAll('#retTodayList .action').forEach(e=>e.classList.add('open')); }, at:text('#retTodayList .action','Ellie Example') },
    { h:'Day 30 and day 60: a voice note from Gaz', p:'“How are you finding it?” Send it on Trainerize, then press Done.', go:()=>{ ret(); document.querySelectorAll('#retTodayList .action').forEach(e=>e.classList.add('open')); }, at:text('#retTodayList .action','Gus Goodman') },
    { h:'One year: a card and a bottle of fizz', p:'The card message and the bottle label are written for you. Copy them, order it, send it.', go:()=>{ ret(); document.querySelectorAll('#retTodayList .action').forEach(e=>e.classList.add('open')); }, at:text('#retTodayList .action','Ann Iversary') },
    { h:'The Members list', p:'Everyone who’s with us now. If they’re paused or leaving, it says so next to their name.', go:()=>ret('ret-members'), at:'#retMemberList' },
    { h:'Tap a name to see how they’re doing', p:'How often they come, week by week. Two sessions a week is good.', go:profile('Mia Member'), at:'#taProfileBg .modal, #taProfileBg > div' },
    { h:'The little notes icon', p:'You’ll see this next to people’s names. If it’s filled in, there’s something to read.', go:()=>ret('ret-members'), at:()=>{ const c = text('#retMemberList .mcard','Ruby Risk')(); return c && c.querySelector('.notes-btn'); } },
    { h:'Notes are shared with GHL', p:'Write one here and it’s saved in GHL. Write one in GHL and it shows up here. One set of notes, two places to see it.', go:()=>{ ret('ret-members'); openNotes('r5'); }, at:'#notesBg .modal, #notesBg > div' },
    { k:'quiz', h:'You write a note about Ruby in GHL. Do you need to write it in here as well?', a:'No. It shows up on Ruby by itself.' },
  ]},

  { name:'The At Risk report', line:'Every Monday. Finished by the end of Tuesday.', steps:[
    { h:'Attendance: our early warning', p:'People don’t leave overnight. They come a bit less, then a bit less again. We can spot it here.', go:()=>{ ret('ret-attendance'); setTaView('first90'); }, at:'#taStats' },
    { h:'First 90 days', p:'Our newest members, week by week. Two sessions a week is what we’re after.', go:()=>{ ret('ret-attendance'); setTaView('first90'); }, at:'#taTable' },
    { h:'At risk', p:'Nothing booked for the next 7 days, and coming less than they used to. These are the ones to look after.', go:risk, at:'#taTable .tbl-scroll' },
    { h:'Here’s Ruby', p:'She used to come three times a week. She hasn’t been for nearly two weeks, and she’s got nothing booked.', go:risk, at:riskRow('Ruby Risk') },
    { h:'Copy the message', p:'It’s a friendly hello to start you off. Change it so it sounds like you.', go:risk, at:()=>{ const r = riskRow('Ruby Risk')(); return r && r.querySelector('button.btn'); } },
    { k:'flow', h:'Now go to GHL to text or ring her', n:[['ghl','Find Ruby by her name.'],['ghl','Send her a text, or press call and ring her from there.'],['ghl','Write a note about what she said.'],['tracker','Your note shows up on Ruby here, by itself.']] },
    { h:'Here’s that note', p:'The next coach can see you rang, and what she said. Nobody asks her the same thing twice.', go:()=>{ risk(); openNotes('r5'); }, at:'#notesBg .nt-list' },
    { h:'Then come back and press Checked in', p:'GHL can’t do this bit for you. It takes Ruby off the list for a week and counts towards Monday’s job.', go:risk, at:()=>{ const r = riskRow('Ruby Risk')(); return r && [...r.querySelectorAll('button')].find(b=>/Checked in/.test(b.textContent)); } },
    { h:'Using open gym?', p:'Less of a worry. They’re still coming in, just not to sessions. Ask how they’re getting on.', go:risk, at:riskRow('Olly Open') },
    { h:'Everyone', p:'The full list, if you want to look someone up.', go:()=>{ ret('ret-attendance'); setTaView('all'); }, at:'.ta-bar' },
    { h:'You can leave this alone', p:'It’s a spare, for adding a week by hand if GoTeamUp ever stops talking to us.', go:()=>{ ret('ret-attendance'); setTaView('all'); }, at:'.ta-manual' },
    { k:'quiz', h:'You’ve rung Ruby and written a note in GHL. What’s left to do?', a:'Press Checked in on the tracker, so nobody rings her again.' },
  ]},

  { name:'Catch-ups', line:'When a member wants a proper chat.', steps:[
    { k:'flow', h:'How a catch-up gets booked', n:[['ghl','Emails members once a month: “Fancy a catch-up?”'],['client','Taps the link. Picks Dan in the gym, or Ash on Zoom. Says what it’s about.'],['tracker','It lands on the Catch-ups calendar.'],['slack','It’s posted in the coaches’ chat.'],['ghl','Emails them to say they’re booked in.']] },
    { h:'It lands here', p:'Dan in the gym on one side. Ash on Zoom on the other.', go:()=>ret('ret-catchups'), at:'#cuCal' },
    { h:'Tap a booking to see what it’s about', p:'Read it before you sit down with them.', go:()=>{ ret('ret-catchups'); cuOpen('booking','b1'); }, at:'#cuModalBg .modal, #cuModalBg > div' },
    { h:'It’s on Today’s moves as well', p:'New bookings, and anyone coming in today. Press “Got it” when you’ve seen it, and Done when you’ve had the chat.', go:()=>ret(), at:'#retTodayList .cu-act' },
    { h:'Busy at that time? Block it', p:'Tap a free time and say why. Members can’t book it then. Tap it again to free it up.', go:()=>ret('ret-catchups'), at:'.cu-cell.blocked' },
    { h:'If you cancel one, tell them', p:'The tracker won’t email them. Message them yourself first, then cancel it here.', go:()=>{ ret('ret-catchups'); cuOpen('booking','b1'); }, at:text('#cuModalBg button','Cancel booking') },
    { h:'Want to send someone the link?', p:'Copy it here. They can book themselves in.', go:()=>ret('ret-catchups'), at:'#view-ret-catchups .sec-head button' },
    { k:'quiz', h:'You’ve got an intro on Wednesday at 4. What should you do?', a:'Block that time on Catch-ups, so nobody can book it.' },
  ]},

  { name:'Pausing a membership', line:'They need a break, but they’re coming back.', steps:[
    { k:'say', h:'A break is 30 days or 60 days', p:'That’s it. 60 days is the most anyone can have in a year, and it’s for monthly members.' },
    { k:'flow', h:'What happens when a member wants to pause', n:[['client','Fills in the pause form on our website.'],['ghl','Gives Ash a job to look at it.'],['hand','Ash moves their next payment by hand.'],['ghl','Ash adds the 30 or 60 day tag, and they’re marked as paused.'],['ghl','When the time’s up, the pause comes off by itself.']] },
    { k:'say', h:'The payment does NOT move by itself', p:'This is the bit to remember. Someone has to change the payment date in GHL by hand. If they don’t, the member gets charged while they’re away.' },
    { h:'You’ll see it on the tracker', p:'It says Paused next to their name from the next morning. They come off the At Risk list too, so nobody chases them.', go:()=>ret('ret-members'), at:text('#retMemberList .mcard','Paula Paused') },
    { h:'If the form gets missed', p:'There’s a spare button. Open the member and press Manage membership.', go:profile('Mia Member','menu'), at:'.ta-manage' },
    { h:'It tells you what it’s about to do', p:'It pauses them in GHL, puts GoTeamUp on hold so they can’t book, and gives Ash a job to move the payment. Read it before you press.', go:profile('Mia Member','pause30'), at:'.ta-confirm' },
    { k:'quiz', h:'A member asks you for a break. What do you do?', a:'Send them the pause form. Ash gets the job, and moves their payment by hand.' },
  ]},

  { name:'Cancelling a membership', line:'We’re sad, but we make it easy.', steps:[
    { k:'say', h:'Have a chat first', p:'Ask what’s going on. Sometimes they need a break, or different times. If they still want to go, that’s fine. Send them the form.' },
    { k:'flow', h:'What happens when a member cancels', n:[['client','Fills in the cancellation form on our website.'],['ghl','Saves what they said, and gives Ash a job.'],['hand','Ash decides and adds a tag. It emails them to confirm.'],['hand','Ash stops their payments by hand.'],['tracker','They show as Leaving from the next morning.'],['trainerize','On their last day, their app switches off by itself.']] },
    { k:'say', h:'It’s 30 days’ notice', p:'If a payment is due in those 30 days, it still goes out. Then they can train for a month after it.' },
    { h:'Leaving isn’t left', p:'They’re still a member until their last day. Be just as nice as you were on day one. People come back.', go:()=>ret('ret-members'), at:text('#retMemberList .mcard','Carl Cancel') },
    { h:'The spare button', p:'Only use this if they’ve already gone and the form got missed. It ends their membership today, not in 30 days.', go:profile('Mia Member','left'), at:'.ta-confirm' },
    { k:'quiz', h:'What are the two things that never happen by themselves?', a:'Moving a payment, and stopping a payment. A person has to do both.' },
  ]},

  { name:'The Team pages', line:'Things that are just for us.', steps:[
    { h:'Shift notes', p:'Every checklist, and every follow-up. You’ve seen this one.', go:()=>shiftNotes(), at:'#shiftBody' },
    { h:'Birthdays', p:'Everyone in one place. An orange dot shows up when one’s coming.', go:()=>team('birthdays'), at:'#birthdayList' },
    { h:'Done something for them? Press Actioned', p:'A card, a message, a song. Ignore hides someone for good, so only use it if they don’t want a fuss.', go:()=>team('birthdays'), at:'.bday-acts' },
    { h:'Coming soon', p:'Staff rota. Holidays. Events. We’ll show you when they’re ready.', go:()=>team('rota'), at:'#view-rota .coming' },
    { h:'And the SOPs', p:'How we do everything here, all in one place. Coming soon as well.', go:()=>team('sops'), at:'#view-sops .coming' },
  ]},

  { name:'Your shift, start to finish', line:'If you only remember one part, remember this one.', steps:[
    { k:'flow', h:'Every shift', n:[['1','Check the bar says your name.'],['2','Open Home. Do the red ones first.'],['3','Work down Today’s moves.'],['4','Coach. Tick everyone off on GoTeamUp.'],['5','Do the checklist. Go home.']] },
    { k:'flow', h:'Every Monday', n:[['1','Open the At Risk report.'],['2','Text or ring them from GHL.'],['3','Write a note in GHL.'],['4','Press Checked in on the tracker.'],['5','All done by the end of Tuesday.']] },
    { k:'say', h:'You can’t break it', p:'Nearly everything has an undo. If you’re not sure, ask. We’d much rather you asked.' },
  ]},
  ];
})();
