/* Shared by every week page: sign-in from the main site, saving, drafts, recorder.
   A student who signed in on index.html is signed in here too, because both files are on the same site. */
const EPP=(()=>{
  const API_URL='https://script.google.com/macros/s/AKfycbyE_kgJ9BKjp2_t7GdWp7uCuFDofMfT_tevggd6NTMyASREYxN8KdH75K18UHqHWkZWsw/exec'; /* the same address as API_URL in index.html */
  const $=i=>document.getElementById(i);
  const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
  const E={week:1,user:null,settings:null,group:null,work:{},groupWork:[],all:[],live:false,ticket:null,post:null,$,store};
  E.call=async(action,p)=>{
    let r;
    try{const f=await fetch(API_URL,{method:'POST',body:JSON.stringify({action,token:store.get('epp_token'),p:p||{}})});r=await f.json()}
    catch(e){throw new Error('No connection to the server. Check your internet and try again.')}
    if(r&&r.ok)return r.data;
    if(r&&r.error==='SESSION'){E.live=false;const e=new Error('Your session ended. Sign in again on the main site, then come back. Your answers are kept on this device.');e.session=true;throw e}
    throw new Error(r&&r.error||'Something went wrong.');
  };
  /* Loads the student's session and earlier answers. Without a session the page still works, but saves nothing. */
  E.init=async week=>{
    E.week=week;if(!store.get('epp_token'))return false;
    try{
      const [b,w]=await Promise.all([E.call('boot'),E.call('weekWork',{week})]);
      E.live=true;E.user=b.user;E.settings=b.settings;E.group=w.group;E.groupWork=w.groupWork;E.all=w.all||[];w.mine.forEach(r=>E.work[r.kind]=r);
      E.ticket=b.responses.find(r=>r.kind==='ticket'&&Number(r.week)===week)||null;E.post=b.responses.find(r=>r.kind==='post'&&Number(r.week)===week)||null;
      return true;
    }catch(e){E.error=e.message;return false}
  };
  E.lecturer=()=>!!E.user&&E.user.role==='lecturer';
  /* Drafts: every field with an id inside root is kept on this device, separately for each student. */
  const dk=()=>'epp_w'+E.week+'_'+(E.user?E.user.email:'guest');
  E.draft=()=>{try{return JSON.parse(store.get(dk())||'{}')}catch(e){return {}}};
  E.keep=(k,v)=>{const d=E.draft();d[k]=v;store.set(dk(),JSON.stringify(d))};
  E.fields=()=>{const d=E.draft();document.querySelectorAll('main input[type=text][id],main textarea[id]').forEach(e=>{if(d[e.id]!=null)e.value=d[e.id];e.addEventListener('input',()=>E.keep(e.id,e.value))})};
  /* Saves one task. text = what the lecturer reads; f = the values that fill the page again. */
  E.save=async(part,text,f,file)=>{
    const r=await E.call('saveWork',{week:E.week,part,answer:JSON.stringify({text,f:f||{}}),file});
    if(!r.preview)E.work['work-'+part]=r;return r;
  };
  E.saved=part=>{try{return JSON.parse(E.work['work-'+part].answer).f}catch(e){return null}};
  E.sender=(btn,msg,fn)=>{btn.addEventListener('click',async()=>{
    msg.className='err';msg.textContent='';
    let job;try{job=fn()}catch(e){msg.textContent=e.message;return}
    if(!E.live){msg.textContent=E.error||'Not saved: you are not signed in. Sign in on the main site to send your work.';if(job.after)job.after();return}
    btn.disabled=true;msg.className='muted';msg.textContent='Sending…';
    try{const r=await job.run();msg.className='ok';msg.textContent=r&&r.preview?'Lecturer view: not saved.':(job.done||'Sent. You can change it and send it again.');if(job.after)job.after()}
    catch(e){msg.className='err';msg.textContent=e.message}
    btn.disabled=!!job.once&&msg.className==='ok';
  })};
  /* One-choice buttons. Returns {get,set}. */
  E.choice=(el,opts,onpick)=>{let v=null;el.classList.add('seg');
    el.replaceChildren(...opts.map(([val,label])=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.v=val;b.setAttribute('aria-pressed','false');b.onclick=()=>{set(val);onpick&&onpick(val,b)};return b}));
    const set=x=>{v=x;for(const b of el.children)b.setAttribute('aria-pressed',String(b.dataset.v===String(x)))};
    return {get:()=>v,set,el}};
  /* Voice recorder with an upload button for phones or browsers that cannot record. Returns {file()}. */
  E.recorder=(el,name,maxSec)=>{
    el.innerHTML='<div class="send"><button type="button" class="btn">Start recording</button><span class="muted" role="status">Up to '+Math.round(maxSec/60*10)/10+' minutes.</span></div><audio controls hidden></audio><label class="f">Or choose a recording from your device<input type="file" accept="audio/*" style="display:block;margin-top:6px;max-width:100%"></label>';
    const [b,s,a,i]=['button','span','audio','input'].map(q=>el.querySelector(q));let rec,blob=null,h;
    const show=x=>{blob=x;a.src=URL.createObjectURL(x);a.hidden=false};
    i.onchange=()=>{if(i.files[0]){if(i.files[0].size>10485760){s.textContent='Use a file smaller than 10 MB.';i.value='';return}show(i.files[0]);s.textContent='File ready. Listen, then send it.'}};
    b.onclick=async()=>{
      if(rec&&rec.state==='recording'){rec.stop();return}
      try{
        const st=await navigator.mediaDevices.getUserMedia({audio:true}),parts=[];let t=0;
        rec=new MediaRecorder(st,{audioBitsPerSecond:64000});rec.ondataavailable=e=>parts.push(e.data);
        rec.onstop=()=>{clearInterval(h);st.getTracks().forEach(x=>x.stop());show(new Blob(parts,{type:rec.mimeType||'audio/webm'}));b.textContent='Record again';s.textContent='Recording ready. Listen, then send it.'};
        rec.start();b.textContent='Stop';s.textContent='Recording 0:00';
        h=setInterval(()=>{t++;s.textContent='Recording '+Math.floor(t/60)+':'+String(t%60).padStart(2,'0');if(t>=maxSec)rec.stop()},1000);
      }catch(e){s.textContent='The microphone is not available here. Record with your phone, then choose the file below.'}
    };
    return {ready:()=>!!blob,file:()=>new Promise((ok,no)=>{const r=new FileReader(),m=blob.type||'audio/webm';r.onload=()=>ok({name:blob.name||name+(/mp4|m4a/.test(m)?'.m4a':/ogg/.test(m)?'.ogg':'.webm'),mime:m.split(';')[0],data:String(r.result).split(',')[1]});r.onerror=()=>no(new Error('The recording could not be read. Try again.'));r.readAsDataURL(blob)})};
  };
  /* Reads a word aloud with the device's own English voice. */
  E.say=(word,msg)=>{
    const S=window.speechSynthesis,no='No English voice on this device. Your lecturer will read the words.';if(!S){msg.textContent=no;return}
    const v=S.getVoices(),x=v.find(q=>/^en[-_]GB/i.test(q.lang))||v.find(q=>/^en/i.test(q.lang));if(v.length&&!x){msg.textContent=no;return}
    S.cancel();for(let k=0;k<2;k++){const u=new SpeechSynthesisUtterance(word);u.lang='en-GB';if(x)u.voice=x;u.rate=.8;u.onerror=e=>{if(!/cancel|interrupt/.test(e.error))msg.textContent=no};S.speak(u)}
  };
  /* Steps: one section at a time, named in the address (#map). */
  E.steps=()=>{
    const all=[...document.querySelectorAll('main>section')],links=[...document.querySelectorAll('#steps a')];
    all.forEach((s,i)=>{const n=document.createElement('div');n.className='next';const mk=(j,t,c)=>{const a=document.createElement('a');a.className='btn '+c;a.href='#'+all[j].id;a.textContent=t;n.append(a)};if(i)mk(i-1,'Back','alt');if(i<all.length-1)mk(i+1,'Next','');s.append(n)});
    const go=()=>{const id=location.hash.slice(1),k=Math.max(0,all.findIndex(s=>s.id===id));all.forEach((s,i)=>s.hidden=i!==k);links.forEach((a,i)=>{a.classList.toggle('on',i===k);i===k?a.setAttribute('aria-current','step'):a.removeAttribute('aria-current')});links[k].scrollIntoView({block:'nearest',inline:'center'});scrollTo(0,0)};
    addEventListener('hashchange',go);go();
  };
  E.sent=id=>{const a=document.querySelector('#steps a[href="#'+id+'"]');if(a)a.classList.add('done')};
  /* The lecturer opens and closes the exit ticket and post-lesson task on the main site; look every 30 seconds. */
  E.watch=fn=>{fn();setInterval(async()=>{if(document.hidden||!E.live)return;try{E.settings=await E.call('status');fn()}catch(e){}},30000)};
  E.homework=()=>(E.settings&&E.settings.homework||[]).find(h=>h.week===E.week);
  E.open=k=>E.live&&!E.lecturer()&&(k==='post'?!!E.homework():E.settings.week===E.week&&E.settings.open[k]);
  return E;
})();
