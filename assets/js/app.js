window.__cbpAppLoaded=true;
if(typeof google==='undefined'||!google.script){window.__cbpFail&&window.__cbpFail('api.js did not load','The file <b>assets/js/api.js</b> is missing. Upload the assets folder to GitHub.');throw new Error('api.js missing');}
/* Feedback System (CBP) - page logic. Talks to the server only through google.script.run (see api.js). */
var D=null, offset=0, closed=false, cur=0, lockedI={}, lastCd={}, draftCtx=null, asT=null, lastChecked='';
var FIELDS=['resource','topic','givenTopic','opinion','visuals','acoustics','space','handouts','overall','liked','suggest'];
var PROFILE=['school','subject','teacher','contact','level','date'];
var MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
var $=function(id){return document.getElementById(id);};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
function opts(list,ph){return '<option value="">'+esc(ph)+'</option>'+list.map(function(x){return '<option>'+esc(x)+'</option>';}).join('');}
function uniq(a){return a.filter(function(v,i){return a.indexOf(v)===i;}).sort();}
function fmtDate(d){var p=String(d).split('-');return p.length===3?p[2]+' '+MON[+p[1]-1]+' '+p[0]:d;}
function fmtStamp(s){var m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);return m?(+m[3])+' '+MON[+m[2]-1]+', '+m[4]+':'+m[5]:'';}
function fmtFull(s){var m=String(s||'').match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})/);return m?(+m[3])+' '+MON[+m[2]-1]+' '+m[1]+', '+m[4]+':'+m[5]:'';}
function hhmm(d){d=d||new Date();return ('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2);}
function fmtTs(ts){var d=new Date(ts);return d.getDate()+' '+MON[d.getMonth()]+', '+hhmm(d);}
function lockScroll(on){document.body.style.overflow=on?'hidden':'';}

var LS={
  get:function(k){try{return window.localStorage.getItem(k);}catch(e){try{return window.sessionStorage.getItem(k);}catch(e2){return null;}}},
  set:function(k,v){try{window.localStorage.setItem(k,v);return true;}catch(e){try{window.sessionStorage.setItem(k,v);return true;}catch(e2){return false;}}},
  del:function(k){try{window.localStorage.removeItem(k);}catch(e){}try{window.sessionStorage.removeItem(k);}catch(e){}}
};

function toast(msg,type){
  var id='t'+Date.now()+Math.floor(Math.random()*99);
  var cls={danger:'text-bg-danger',success:'text-bg-success',warning:'text-bg-warning'}[type||'danger'];
  $('toasts').insertAdjacentHTML('beforeend','<div id="'+id+'" class="toast align-items-center border-0 '+cls+'" role="alert"><div class="d-flex"><div class="toast-body"><i class="bi bi-'+(type==='success'?'check-circle':'exclamation-triangle')+'-fill me-2"></i>'+esc(msg)+'</div><button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button></div></div>');
  var el=$(id),t=new bootstrap.Toast(el,{delay:5200});t.show();el.addEventListener('hidden.bs.toast',function(){el.remove();});
}

/* ================================ INIT ================================ */
if(window.CBP_DEMO){var dt=document.createElement('div');dt.className='demo-tag';dt.textContent='DEMO MODE · sample data · nothing is saved';document.body.appendChild(dt);}

google.script.run.withSuccessHandler(function(d){
  try{init(d);window.__cbpReady=true;}
  catch(e){console.error(e);window.__cbpFail&&window.__cbpFail('The page could not start',esc(e&&e.message||e));}
}).withFailureHandler(function(e){
  console.error(e);window.__cbpFail&&window.__cbpFail('Could not load data',esc(e&&e.message||e));
}).getInitData();

function init(d){
  D=d;offset=d.nowMs-Date.now();
  $('brandTitle').textContent=d.title;document.title=d.title;$('spTitle').textContent=d.title;
  if(d.logo){
    var lg=$('logo');lg.onerror=function(){lg.classList.add('d-none');$('logoIc').classList.remove('d-none');};
    lg.src=d.logo;lg.classList.remove('d-none');$('logoIc').classList.add('d-none');
    document.querySelectorAll('.brandimg').forEach(function(im){im.src=d.logo;});
  }
  var schools=uniq(d.records.map(function(r){return r.school;}));
  $('school').innerHTML=opts(schools,'-- Select School --');
  $('subject').innerHTML=opts([],'-- Select School First --');
  $('teacher').innerHTML=opts([],'-- Select Subject First --');
  $('level').innerHTML=opts([],'-- Select Subject First --');
  $('fSchool').innerHTML=opts(schools,'All schools');

  buildSessions();
  $('school').onchange=onSchool;$('subject').onchange=onSubject;$('teacher').onchange=onTeacher;
  $('date').onchange=function(){refreshLocks();checkServerDraft();};
  ['fSchool','fDate','fText'].forEach(function(id){$(id).addEventListener('input',renderStatus);});
  document.addEventListener('input',onAny);document.addEventListener('change',onAny);document.addEventListener('click',onSegClick);

  if(d.closingMs){
    $('countCard').style.display='block';$('dlPill').classList.remove('d-none');$('dlPill').classList.add('d-inline-flex');$('miniCd').classList.remove('d-none');
    var c=new Date(d.closingMs),hh=c.getHours()%12||12,mm=('0'+c.getMinutes()).slice(-2),ap=c.getHours()>=12?'PM':'AM';
    $('closeLabel').textContent='Closing: '+c.getDate()+' '+MON[c.getMonth()]+' '+c.getFullYear()+', '+hh+':'+mm+' '+ap;
    $('spDl').innerHTML='<i class="bi bi-alarm"></i> '+$('closeLabel').textContent;$('spDl').classList.remove('d-none');
    tick();setInterval(tick,1000);
  }
  selectSession(0);refreshAll();
  startup();
  setTimeout(function(){$('loader').classList.add('gone');},250);
}

function setNum(id,val){var el=$(id);if(lastCd[id]!==val){el.textContent=val;if(lastCd[id]!==undefined){el.classList.remove('bump');void el.offsetWidth;el.classList.add('bump');}lastCd[id]=val;}}
function tick(){
  var left=D.closingMs-(Date.now()+offset);
  if(left<=0){if(!closed){closed=true;new bootstrap.Modal($('closedModal')).show();}$('submitBtn').disabled=true;left=0;}
  var s=Math.floor(left/1000),dd=Math.floor(s/86400),hh=('0'+Math.floor(s%86400/3600)).slice(-2),mm=('0'+Math.floor(s%3600/60)).slice(-2),ss=('0'+(s%60)).slice(-2);
  setNum('tD',String(dd));setNum('tH',hh);setNum('tM',mm);setNum('tS',ss);
  $('miniCdTxt').textContent=left<=0?'Closed':dd>0?dd+'d '+hh+'h':hh+':'+mm+':'+ss;
  var warn=left<7*86400e3&&left>=86400e3,hot=left<86400e3;
  $('countCard').classList.toggle('warn',warn);$('countCard').classList.toggle('hot',hot);
  $('miniCd').classList.toggle('warn',warn);$('miniCd').classList.toggle('hot',hot);
  $('cdState').textContent=left<=0?'CLOSED':hot?'Closing soon':warn?'Less than a week':'Open';
}

/* ======================= CASCADING DROPDOWNS ======================= */
function onSchool(){
  var sc=$('school').value;
  $('subject').innerHTML=opts(uniq(D.records.filter(function(r){return r.school===sc;}).map(function(r){return r.subject;})),sc?'-- Select Subject --':'-- Select School First --');
  $('subject').disabled=!sc;onSubject();
}
function onSubject(){
  var sc=$('school').value,sb=$('subject').value;
  $('teacher').innerHTML=opts(uniq(D.records.filter(function(r){return r.school===sc&&r.subject===sb;}).map(function(r){return r.teacher;})),sb?'-- Select Teacher --':'-- Select Subject First --');
  $('teacher').disabled=!sb;$('contact').value='';
  var lv=[];
  D.records.filter(function(r){return r.school===sc&&r.subject===sb&&r.level;}).forEach(function(r){r.level.split(',').forEach(function(x){x=x.trim();if(x)lv.push(x);});});
  lv=uniq(lv);if(!lv.length&&sb)lv=D.defaultLevels;
  $('level').innerHTML=opts(lv,sb?'-- Select Level --':'-- Select Subject First --');$('level').disabled=!sb;
  if(lv.length===1)$('level').value=lv[0];
  refreshLocks();
}
function onTeacher(){
  var r=D.records.filter(function(x){return x.school===$('school').value&&x.subject===$('subject').value&&x.teacher===$('teacher').value;})[0];
  if(r&&r.contact)$('contact').value=r.contact.replace(/\D/g,'').slice(0,12);
  checkServerDraft();
}

/* ============================= SESSIONS ============================= */
function fld(label,ctrl){return '<div class="fld"><label class="form-label">'+label+' <span class="text-danger">*</span></label>'+ctrl+'<div class="invalid-feedback">This field is required</div></div>';}
function sel(f,list,ph){return '<select class="form-select" data-f="'+f+'">'+opts(list,ph)+'</select>';}
function seg(f,list){
  return '<div class="seg">'+list.map(function(x,i){return '<button type="button" class="seg-btn r'+Math.min(i,4)+'" data-v="'+esc(x)+'">'+esc(x)+'</button>';}).join('')+'</div><input type="hidden" data-f="'+f+'">';
}
function sec(c,ic,title,body){return '<div class="sec" style="--c:'+c+'"><div class="sec-h"><i class="bi bi-'+ic+'"></i>'+title+'</div><div class="sec-b">'+body+'</div></div>';}

function buildSessions(){
  var tabs='',panels='';
  D.sessions.forEach(function(s,i){
    var n=s.replace(/\D/g,'').replace(/^0/,'');
    tabs+='<li><button type="button" class="nav-link" id="stab'+i+'" onclick="selectSession('+i+')"><i class="bi bi-circle st-ic" id="sico'+i+'"></i><small>Session</small><b>'+n+'</b><small id="stS'+i+'">Pending</small></button></li>';
    panels+=
    '<div class="panel" id="panel'+i+'">'+
      '<div class="ptools"><div class="row1"><h6><i class="bi bi-collection-play me-2 text-primary"></i>'+esc(s)+'</h6>'+
        '<div class="form-check form-switch m-0 d-flex align-items-center gap-2"><input class="form-check-input m-0" type="checkbox" id="inc'+i+'" checked onchange="applyState('+i+')"><label class="form-check-label fw-bold small" for="inc'+i+'">Include</label></div></div>'+
        (i>0?'<button type="button" class="btn btn-sm btn-outline-primary" onclick="copyFrom0('+i+')"><i class="bi bi-copy me-1"></i>Copy options from Session 1</button>':'')+
      '</div>'+
      '<div class="notice lk alert alert-secondary align-items-center gap-2"><i class="bi bi-lock-fill"></i><span>'+esc(s)+' is already submitted for this school, subject and date.</span></div>'+
      '<div class="notice sk alert alert-light border align-items-center gap-2"><i class="bi bi-slash-circle"></i><span>This session is skipped. Switch <b>Include</b> on to fill it.</span></div>'+
      '<div class="pbody">'+
        sec('#2447d6','person-video3','Session Details',
          fld('Name of Resource Person / MT','<input type="text" class="form-control" data-f="resource">')+
          fld('Topic covered by Resource Person / MT','<input type="text" class="form-control" data-f="topic">')+
          fld('Given topic of this session was',sel('givenTopic',D.givenTopic,'-- Select Option --'))+
          fld('In your opinion, was this session',sel('opinion',D.opinion,'-- Select Option --')))+
        sec('#0ea5a4','star-half','Performance Ratings',
          fld('Visuals',seg('visuals',D.ratings))+fld('Acoustics',seg('acoustics',D.ratings))+
          fld('Meeting Space',seg('space',D.ratings))+fld('Handouts',seg('handouts',D.ratings))+
          fld('The Program Overall',seg('overall',D.ratings)))+
        sec('#f59e0b','chat-square-heart','Observations &amp; Suggestions',
          fld('What did you appreciate most / enjoy / think about the course?','<textarea class="form-control" data-f="liked"></textarea>')+
          fld('Any suggestions for improvement.','<textarea class="form-control" data-f="suggest"></textarea>'))+
      '</div>'+
    '</div>';
  });
  $('stabs').innerHTML=tabs;$('panels').innerHTML=panels;
}
function selectSession(i){
  cur=i;
  D.sessions.forEach(function(s,k){$('stab'+k).classList.toggle('active',k===i);$('panel'+k).classList.toggle('on',k===i);});
}
function fieldEl(i,f){return $('panel'+i).querySelector('[data-f="'+f+'"]');}
function setVal(i,f,v){
  var el=fieldEl(i,f);if(!el)return;el.value=v;
  if(el.type==='hidden')el.previousElementSibling.querySelectorAll('.seg-btn').forEach(function(b){b.classList.toggle('on',b.dataset.v===v);});
}
function copyFrom0(i){
  ['givenTopic','opinion','visuals','acoustics','space','handouts','overall'].forEach(function(f){setVal(i,f,fieldEl(0,f).value);});
  toast('Options copied from Session 1','success');scheduleAutosave();refreshAll();
}
function onSegClick(e){
  var b=e.target.closest&&e.target.closest('.seg-btn');if(!b)return;
  var sg=b.parentNode,inp=sg.nextElementSibling,was=b.classList.contains('on');
  sg.querySelectorAll('.seg-btn').forEach(function(x){x.classList.remove('on');});
  if(was)inp.value='';else{b.classList.add('on');inp.value=b.dataset.v;}
  var f=sg.closest('.fld');if(f)f.classList.remove('is-invalid');
  scheduleAutosave();refreshAll();
}
function onAny(e){
  var t=e.target;
  if(t&&t.classList){t.classList.remove('is-invalid');var f=t.closest&&t.closest('.fld');if(f)f.classList.remove('is-invalid');}
  if(t&&t.closest&&t.closest('#formView'))scheduleAutosave();
  refreshAll();
}
function included(i){return $('inc'+i).checked&&!lockedI[i];}
function filled(i){return FIELDS.filter(function(f){return fieldEl(i,f).value.trim();}).length;}
function applyState(i){
  var p=$('panel'+i),inc=$('inc'+i).checked;
  p.classList.toggle('locked',!!lockedI[i]);p.classList.toggle('skipped',!lockedI[i]&&!inc);
  $('inc'+i).disabled=!!lockedI[i];refreshAll();
}
function stateOf(i){
  if(lockedI[i])return{k:'lock',t:'Submitted',s:'Locked',ic:'bi-lock-fill text-secondary'};
  if(!$('inc'+i).checked)return{k:'skip',t:'Skipped',s:'Skipped',ic:'bi-slash-circle text-secondary'};
  var n=filled(i);
  if(n===FIELDS.length)return{k:'done',t:'Ready',s:'Ready',ic:'bi-check-circle-fill text-success'};
  return n?{k:'part',t:n+'/'+FIELDS.length,s:n+'/'+FIELDS.length,ic:'bi-circle-half text-warning'}:{k:'',t:'Pending',s:'Pending',ic:'bi-circle'};
}
function refreshAll(){
  if(!D)return;
  var pf=PROFILE.filter(function(id){return $(id).value.trim();}).length;
  var total=PROFILE.length,done=pf,ready=0,nSel=0;
  var items='<div class="chk" onclick="showTab(\'form\');window.scrollTo({top:0,behavior:\'smooth\'})"><i class="bi bi-person-vcard '+(pf===6?'text-success':'text-primary')+'"></i><span class="nm">Profile</span><span class="bd '+(pf===6?'done':pf?'part':'')+'">'+pf+'/6</span></div>';
  D.sessions.forEach(function(s,i){
    var st=stateOf(i);
    $('sico'+i).className='bi st-ic '+st.ic;$('stS'+i).textContent=st.s;
    items+='<div class="chk" onclick="showTab(\'form\');selectSession('+i+');$(\'stabs\').scrollIntoView({behavior:\'smooth\'})"><i class="bi '+st.ic+'"></i><span class="nm">'+esc(s)+'</span><span class="bd '+st.k+'">'+st.t+'</span></div>';
    if(included(i)){nSel++;total+=FIELDS.length;done+=filled(i);if(st.k==='done')ready++;}
  });
  $('plist').innerHTML=items;
  var pct=Math.round(done/total*100);
  $('ring').style.setProperty('--p',pct);$('ringTxt').textContent=pct+'%';
  $('actTitle').textContent=nSel?nSel+' session'+(nSel>1?'s':'')+' selected':'No session selected';
  $('actSub').textContent=nSel?ready+' of '+nSel+' fully filled':'Switch a session on to submit';
}

/* lock sessions already submitted for School + Subject + Date */
function refreshLocks(){
  var sc=$('school').value,sb=$('subject').value,dt=$('date').value,h=$('dupHint');
  D.sessions.forEach(function(s,i){setLock(i,false);});
  h.classList.add('d-none');h.classList.remove('d-flex');refreshAll();
  if(!sc||!sb||!dt)return;
  google.script.run.withSuccessHandler(function(done){
    if(sc!==$('school').value||sb!==$('subject').value||dt!==$('date').value)return;
    if(done.length){h.innerHTML='<i class="bi bi-lock-fill"></i><span>Already submitted for this date: <b>'+esc(done.join(', '))+'</b>. Those sessions are locked.</span>';h.classList.remove('d-none');h.classList.add('d-flex');}
    done.forEach(function(s){var i=D.sessions.indexOf(s);if(i>=0)setLock(i,true);});
    refreshAll();
  }).getSubmitted(sc,sb,dt);
}
function setLock(i,on){
  var was=!!lockedI[i];lockedI[i]=on;
  if(on)$('inc'+i).checked=false;else if(was)$('inc'+i).checked=true;
  applyState(i);
}

/* ================================ SUBMIT ================================ */
function mark(el,b){
  var f=el.closest('.fld');if(f)f.classList.toggle('is-invalid',!!b);
  if(el.type!=='hidden')el.classList.toggle('is-invalid',!!b);
  return b;
}
function setBusy(on){
  var b=$('submitBtn');b.disabled=on||closed;
  b.innerHTML=on?'<span class="spinner-border spinner-border-sm me-2"></span>Sending…':'<i class="bi bi-send-check me-1"></i>Submit';
}
function submitAll(){
  if(closed)return;
  document.querySelectorAll('.is-invalid').forEach(function(e){e.classList.remove('is-invalid');});
  var first=null,firstS=-1,bad=false;
  PROFILE.forEach(function(id){
    var el=$(id),v=el.value.trim(),b=!v||(id==='contact'&&!/^\d{10,12}$/.test(v));
    if(mark(el,b)){bad=true;first=first||el;}
  });
  var sessions=[];
  D.sessions.forEach(function(s,i){
    if(!included(i))return;
    var o={session:s},sb=false;
    $('panel'+i).querySelectorAll('[data-f]').forEach(function(el){
      o[el.dataset.f]=el.value.trim();if(mark(el,!el.value.trim()))sb=true;
    });
    if(sb){bad=true;if(firstS<0)firstS=i;$('sico'+i).className='bi st-ic bi-exclamation-circle-fill text-danger';}
    sessions.push(o);
  });
  if(!sessions.length){toast('Switch on at least one session to submit.','warning');return;}
  if(bad){
    if(first){toast('Complete the highlighted profile fields'+(firstS>=0?' and '+D.sessions[firstS]:'')+'.');first.scrollIntoView({behavior:'smooth',block:'center'});}
    else{selectSession(firstS);toast('Some required fields in '+D.sessions[firstS]+' are empty.');
      setTimeout(function(){var b=$('panel'+firstS).querySelector('.fld.is-invalid');if(b)b.scrollIntoView({behavior:'smooth',block:'center'});},80);}
    return;
  }
  var payload={school:$('school').value,subject:$('subject').value,teacher:$('teacher').value,
    contact:$('contact').value.trim(),level:$('level').value,date:$('date').value,sessions:sessions};
  setBusy(true);
  google.script.run.withSuccessHandler(function(res){
    setBusy(false);
    if(res.ok){onSubmitted(payload,res);}
    else{
      if(res.code==='CLOSED'){closed=true;new bootstrap.Modal($('closedModal')).show();}
      toast(res.msg||'Could not submit.');
      if(res.code==='DUPLICATE')refreshLocks();
    }
  }).withFailureHandler(function(e){setBusy(false);toast('Error: '+(e&&e.message||e));}).submitFeedback(payload);
}

/* ===================== DRAFTS ===================== */
function setSavedLabel(t){$('savedAt').textContent=t||'';}
function collectDraft(){
  var prof={};PROFILE.forEach(function(id){prof[id]=$(id).value;});
  var ss=D.sessions.map(function(s,i){var o={inc:$('inc'+i).checked,v:{}};FIELDS.forEach(function(f){o.v[f]=fieldEl(i,f).value;});return o;});
  return {profile:prof,sessions:ss,cur:cur,ts:Date.now()};
}
function hasContent(d){
  if(PROFILE.some(function(k){return d.profile[k];}))return true;
  return d.sessions.some(function(s){return FIELDS.some(function(f){return s.v[f];});});
}
function scheduleAutosave(){
  if(draftCtx||!D)return;      /* never overwrite an older draft the person has not decided on yet */
  clearTimeout(asT);
  asT=setTimeout(function(){
    var d=collectDraft();if(!hasContent(d))return;
    if(LS.set('cbp_draft',JSON.stringify(d)))setSavedLabel('Auto-saved on this phone · '+hhmm());
  },1200);
}
function saveDraftNow(){
  var d=collectDraft(),pr=d.profile;
  LS.set('cbp_draft',JSON.stringify(d));
  if(!pr.school||!pr.subject||!pr.teacher||!pr.date){
    toast('Saved on this phone only. Choose school, subject, teacher and date to save online too.','warning');
    setSavedLabel('Saved on this phone · '+hhmm());return;
  }
  var b=$('saveBtn');b.disabled=true;b.innerHTML='<span class="spinner-border spinner-border-sm"></span>';
  function done(){b.disabled=false;b.innerHTML='<i class="bi bi-cloud-arrow-up"></i>';}
  google.script.run.withSuccessHandler(function(res){
    done();
    if(res&&res.ok){hideDraftBar();lastChecked=[pr.school,pr.subject,pr.teacher,pr.date].join('|');
      toast('Draft saved. Pick the same school, subject, teacher and date to resume.','success');setSavedLabel('Draft saved · '+hhmm());}
    else toast((res&&res.msg)||'Could not save the draft.');
  }).withFailureHandler(function(e){done();toast('Error: '+(e&&e.message||e));}).saveDraft(d);
}
function showDraftBar(src,data,updated){
  draftCtx={src:src,data:data};
  var p=data.profile||{},who=[p.school,p.subject].filter(Boolean).join(' · ');
  $('draftTitle').textContent=src==='local'?'Unfinished form on this phone':'Saved draft found';
  $('draftSub').textContent=(updated?'Saved '+(typeof updated==='number'?fmtTs(updated):fmtFull(updated))+'. ':'')+(who?who+'. ':'')+'Resume?';
  var b=$('draftBar');b.classList.remove('d-none');b.classList.add('d-flex');
}
function hideDraftBar(){draftCtx=null;var b=$('draftBar');b.classList.add('d-none');b.classList.remove('d-flex');}
function resumeDraft(){
  if(!draftCtx)return;
  var d=draftCtx.data,p=d.profile||{};
  $('school').value=p.school||'';onSchool();
  $('subject').value=p.subject||'';onSubject();
  $('teacher').value=p.teacher||'';
  $('contact').value=p.contact||'';
  if(p.level)$('level').value=p.level;
  $('date').value=p.date||'';
  (d.sessions||[]).forEach(function(sv,i){
    if(i>=D.sessions.length)return;
    $('inc'+i).checked=!!sv.inc;
    FIELDS.forEach(function(f){setVal(i,f,(sv.v&&sv.v[f])||'');});
  });
  D.sessions.forEach(function(s,i){applyState(i);});
  lastChecked=[p.school,p.subject,p.teacher,p.date].join('|');
  hideDraftBar();refreshLocks();selectSession(d.cur||0);refreshAll();
  toast('Draft restored. Continue where you left off.','success');
}
function discardDraftBar(){
  var c=draftCtx;if(!c)return;
  hideDraftBar();
  if(c.src==='local')LS.del('cbp_draft');
  else{var p=c.data.profile;google.script.run.discardDraft(p.school,p.subject,p.teacher,p.date);}
  toast('Draft discarded. Start a fresh form.','success');
}
function checkServerDraft(){
  var sc=$('school').value,sb=$('subject').value,tc=$('teacher').value,dt=$('date').value;
  if(!sc||!sb||!tc||!dt)return;
  var key=[sc,sb,tc,dt].join('|');
  if(key===lastChecked)return;lastChecked=key;
  google.script.run.withSuccessHandler(function(r){
    if(!r||!r.found)return;
    if(key!==[$('school').value,$('subject').value,$('teacher').value,$('date').value].join('|'))return;
    showDraftBar('server',r.data,r.updated);
  }).loadDraft(sc,sb,tc,dt);
}

/* ===================== SPLASH · RECEIPT ===================== */
function openWelcome(){
  var w=$('welcome');$('spHide').checked=!!LS.get('cbp_hide_intro');
  w.classList.remove('leaving');w.classList.add('on');w.scrollTop=0;lockScroll(true);
}
function closeWelcome(){
  if($('spHide').checked)LS.set('cbp_hide_intro','1');else LS.del('cbp_hide_intro');
  var w=$('welcome');w.classList.add('leaving');
  setTimeout(function(){w.classList.remove('on','leaving');lockScroll(false);},420);
}
function showReceipt(r){
  $('rcRef').textContent=r.ref||'';
  var rows=[['School',r.school],['Subject',r.subject],['Teacher',r.teacher],['Level',r.level],['Workshop date',fmtDate(r.date)],['Submitted on',fmtFull(r.stamp)]];
  $('rcBody').innerHTML=rows.map(function(x){return '<div class="tk-row"><span>'+x[0]+'</span><b>'+esc(x[1])+'</b></div>';}).join('');
  $('rcSess').innerHTML=(r.sessions||[]).map(function(s){return '<span class="badge rounded-pill text-bg-success px-3 py-2"><i class="bi bi-check2 me-1"></i>'+esc(s)+'</span>';}).join('');
  var ck=$('rcCk'),c=ck.cloneNode(true);ck.parentNode.replaceChild(c,ck);
  var el=$('receipt');el.classList.add('on');el.scrollTop=0;lockScroll(true);
}
function closeReceipt(){$('receipt').classList.remove('on');lockScroll(false);}
function onSubmitted(payload,res){
  var rec={ref:res.ref,stamp:res.stamp,school:payload.school,subject:payload.subject,teacher:payload.teacher,level:payload.level,date:payload.date,sessions:res.saved,ts:Date.now()};
  LS.set('cbp_receipt',JSON.stringify(rec));LS.del('cbp_draft');
  hideDraftBar();setSavedLabel('');lastChecked='';
  showReceipt(rec);confetti();refreshLocks();
}
function resetForm(){
  LS.del('cbp_draft');hideDraftBar();lastChecked='';setSavedLabel('');
  PROFILE.forEach(function(id){$(id).value='';});
  onSchool();
  D.sessions.forEach(function(s,i){
    FIELDS.forEach(function(f){setVal(i,f,'');});
    lockedI[i]=false;$('inc'+i).checked=true;$('inc'+i).disabled=false;applyState(i);
  });
  document.querySelectorAll('.is-invalid').forEach(function(e){e.classList.remove('is-invalid');});
  selectSession(0);refreshAll();window.scrollTo(0,0);
}
function receiptNew(){LS.del('cbp_receipt');closeReceipt();resetForm();showTab('form');}
function receiptBack(){LS.del('cbp_receipt');closeReceipt();showTab('form');refreshLocks();}
function receiptStatus(){closeReceipt();showTab('view');}
function startup(){
  var rec=null;try{rec=JSON.parse(LS.get('cbp_receipt')||'null');}catch(e){}
  if(rec&&rec.ref&&Date.now()-rec.ts<12*3600e3){showReceipt(rec);return;}
  LS.del('cbp_receipt');
  var ld=null;try{ld=JSON.parse(LS.get('cbp_draft')||'null');}catch(e){}
  if(ld&&ld.profile&&hasContent(ld))showDraftBar('local',ld,ld.ts);
  if(!LS.get('cbp_hide_intro'))openWelcome();
}
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&$('welcome').classList.contains('on'))closeWelcome();});

function confetti(){
  var cv=$('confetti'),cx=cv.getContext('2d');cv.width=innerWidth;cv.height=innerHeight;
  var cols=['#2447d6','#ffb703','#16a34a','#ef4444','#0ea5a4','#a855f7'];
  var ps=Array.from({length:130},function(){return{x:innerWidth/2,y:innerHeight/2.6,vx:(Math.random()-.5)*14,vy:Math.random()*-13-3,g:.28+Math.random()*.15,s:5+Math.random()*6,r:Math.random()*6,vr:(Math.random()-.5)*.4,c:cols[Math.floor(Math.random()*cols.length)]};});
  var t0=performance.now();
  (function f(t){
    cx.clearRect(0,0,cv.width,cv.height);
    ps.forEach(function(p){p.vy+=p.g;p.x+=p.vx;p.y+=p.vy;p.r+=p.vr;cx.save();cx.translate(p.x,p.y);cx.rotate(p.r);cx.fillStyle=p.c;cx.fillRect(-p.s/2,-p.s/3,p.s,p.s*.6);cx.restore();});
    if(t-t0<2400)requestAnimationFrame(f);else cx.clearRect(0,0,cv.width,cv.height);
  })(t0);
}

/* ============================ STATUS VIEW ============================ */
var STAT={rows:[],sessions:[]};
function showTab(t){
  var v=t==='view';
  $('formView').classList.toggle('d-none',v);$('statusView').classList.toggle('d-none',!v);
  $('tabForm').classList.toggle('active',!v);$('tabView').classList.toggle('active',v);
  $('actionbar').classList.toggle('d-none',v);$('content').classList.toggle('no-bar',v);
  var el=v?$('statusView'):$('formView');el.classList.remove('view-in');void el.offsetWidth;el.classList.add('view-in');
  if(v)loadStatus();
  window.scrollTo({top:0,behavior:'smooth'});
}
function loadStatus(){
  $('tbody').innerHTML='<tr><td colspan="6"><div class="empty-s"><div class="spinner-border text-primary mb-2"></div><div>Loading…</div></div></td></tr>';
  google.script.run.withSuccessHandler(function(r){STAT=r;renderStatus();})
    .withFailureHandler(function(e){$('tbody').innerHTML='<tr><td colspan="6"><div class="empty-s text-danger">'+esc(e.message||e)+'</div></td></tr>';}).getStatus();
}
function countUp(id,to){
  var el=$(id),from=+el.textContent||0,t0=performance.now();
  (function f(t){var k=Math.min(1,(t-t0)/600);el.textContent=Math.round(from+(to-from)*k);if(k<1)requestAnimationFrame(f);})(t0);
}
function renderStatus(){
  var ss=STAT.sessions.length?STAT.sessions:D.sessions;
  $('thead').innerHTML='<tr><th>Date</th><th class="l">Teacher / Subject</th>'+ss.map(function(s){return '<th>S'+esc(s.replace(/\D/g,'').replace(/^0/,''))+'</th>';}).join('')+'</tr>';
  var fs=$('fSchool').value,fd=$('fDate').value,ft=$('fText').value.toLowerCase();
  var rows=STAT.rows.filter(function(r){return(!fs||r.school===fs)&&(!fd||r.date===fd)&&(!ft||(r.teacher+' '+r.subject+' '+r.school).toLowerCase().indexOf(ft)>=0);});
  var full=0,part=0;
  var html=rows.map(function(r,idx){
    var n=0,p=String(r.date).split('-');
    var cells=ss.map(function(s){
      if(r.sessions[s]){n++;return '<td><span class="chip ok" title="'+esc(fmtStamp(r.sessions[s]))+'"><i class="bi bi-check-lg"></i></span></td>';}
      return '<td><span class="chip no"><i class="bi bi-dash"></i></span></td>';
    }).join('');
    if(n===ss.length)full++;else part++;
    return '<tr style="animation-delay:'+Math.min(idx*30,500)+'ms"><td class="dt"><b>'+esc(p[2]||'')+'</b><span>'+esc((MON[+p[1]-1]||'')+" '"+String(p[0]||'').slice(2))+'</span></td>'+
      '<td class="inf"><b>'+esc(r.teacher)+'</b><span>'+esc(r.subject)+'</span><small>'+esc(r.school)+'</small>'+
      '<div class="d-flex align-items-center gap-2 mt-1"><div class="mini flex-grow-1"><i style="width:'+Math.round(n/ss.length*100)+'%"></i></div><span class="mini-n">'+n+'/'+ss.length+'</span></div></td>'+cells+'</tr>';
  }).join('');
  countUp('stA',rows.length);countUp('stB',full);countUp('stC',part);
  $('tbody').innerHTML=html||'<tr><td colspan="6"><div class="empty-s"><i class="bi bi-inbox"></i>No feedback submitted yet.</div></td></tr>';
}
