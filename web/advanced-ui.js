import { validateConfig, normalizeLayout, PANEL_TYPES, summarizeWorkspace } from './advanced-core.js';

export function createAdvancedUI(ctx) {
  const {getState,el,btn,field,input,modal,command,render,go,notify,downloadJson,openMessage}=ctx;
  const tr=(en,ar)=>getState().language==='ar'?ar:en;
  let os=null, stage=null, windows=[], activePreset='';
  const labels=()=>({chat:tr('Chat','الدردشة'),inbox:tr('Inbox','الوارد'),music:tr('Music','الموسيقى'),
    people:tr('People','الأشخاص'),miniapps:tr('Mini apps','التطبيقات المصغرة'),moments:tr('Moments','اللحظات'),events:tr('Events','الفعاليات')});
  const adv=()=>getState().advanced || {moments:[],events:[],layouts:[],history:[]};
  const date=n=>new Date(n).toLocaleString(getState().language);
  const localDate=n=>{
    const d=new Date(n);return new Date(n-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
  };
  const button=(en,ar,cls,fn)=>btn(tr(en,ar),cls,fn);
  function formModal(title,build) {
    const form=el('form'), error=el('p','error');
    const submit=button('Save','حفظ','primary',()=>form.requestSubmit());
    build(form,error,submit);
    form.append(error,submit);
    modal(title,form);
  }
  function newMoment() {
    formModal(tr('New moment','لحظة جديدة'),(form,error)=>{
      const body=el('textarea');body.maxLength=1000;body.required=true;
      const hours=el('select');
      for(const h of [1,24,72]){const o=el('option','',h+' h');o.value=h;hours.append(o);}
      hours.value='24';
      form.append(field(tr('Moment','اللحظة'),body),field(tr('Expires after','تنتهي بعد'),hours));
      form.onsubmit=async e=>{e.preventDefault();try {
        await command('moment-create',{text:body.value,hours:Number(hours.value)});
        document.querySelector('#dialog').close();render();
      } catch(ex){error.textContent=ex.message;}};
    });
  }
  function newEvent() {
    formModal(tr('New event','فعالية جديدة'),(form,error)=>{
      const title=input(), description=el('textarea'), start=input(localDate(Date.now()+3600000)), end=input(localDate(Date.now()+7200000));
      title.required=true;title.maxLength=100;description.maxLength=1000;
      start.type=end.type='datetime-local';start.required=end.required=true;
      form.append(field(tr('Title','العنوان'),title),field(tr('Description','الوصف'),description),
        field(tr('Starts','البداية'),start),field(tr('Ends','النهاية'),end));
      form.onsubmit=async e=>{e.preventDefault();try {
        await command('event-create',{title:title.value,description:description.value,
          start:new Date(start.value).toISOString(),end:new Date(end.value).toISOString()});
        document.querySelector('#dialog').close();render();
      } catch(ex){error.textContent=ex.message;}};
    });
  }
  function momentsList(parent) {
    const items=adv().moments.filter(m=>m.community===getState().community && m.expiresAt>Date.now());
    if(!items.length)parent.append(el('p','sub',tr('No active moments.','لا توجد لحظات نشطة.')));
    for(const m of items) {
      const card=el('div','card');
      card.append(el('strong','',m.author),el('p','text',m.text),
        el('div','sub',tr('Expires ','تنتهي ')+date(m.expiresAt)));parent.append(card);
      setTimeout(()=>card.remove(),Math.max(0,m.expiresAt-Date.now()));
    }
  }
  function eventsList(parent) {
    const items=adv().events.filter(e=>e.community===getState().community && e.end>Date.now()).sort((a,b)=>a.start-b.start);
    if(!items.length)parent.append(el('p','sub',tr('No upcoming events.','لا توجد فعاليات قادمة.')));
    for(const e of items) {
      const card=el('div','card');
      card.append(el('h3','',e.title),el('p','text',e.description),el('div','sub',date(e.start)+' — '+date(e.end)));
      const attendees=e.attendees || [], current=attendees.find(a=>a.name===getState().displayName)?.status || 'none';
      card.append(el('p','sub',tr('Going ','سيحضر ')+attendees.filter(a=>a.status==='going').length+
        ' · '+tr('Maybe ','ربما ')+attendees.filter(a=>a.status==='maybe').length));
      const row=el('div','row');
      for(const [status,en,ar] of [['going','Going','سأحضر'],['maybe','Maybe','ربما'],['none','Clear RSVP','إلغاء الرد']]) {
        row.append(button(en,ar,current===status?'primary':'tool',async()=>{
          try{await command('event-rsvp',{id:e.id,status});render();}catch(ex){notify(ex);}
        }));
      }
      card.append(row);parent.append(card);
    }
  }
  const inboxFilters={q:'',author:'',channel:'',after:'',before:'',pinned:false,attachments:false};
  function renderInbox(panel) {
    const filters=el('div','advanced-filters'), q=input(inboxFilters.q), author=input(inboxFilters.author),
      channel=el('select'), after=input(inboxFilters.after), before=input(inboxFilters.before),
      pinned=input(), attachments=input();
    q.placeholder=tr('Search messages','ابحث في الرسائل');author.placeholder=tr('Author','الكاتب');
    after.type=before.type='date';pinned.type=attachments.type='checkbox';
    pinned.checked=inboxFilters.pinned;attachments.checked=inboxFilters.attachments;
    const all=el('option','',tr('All channels','كل القنوات'));all.value='';channel.append(all);
    for(const c of getState().channels.filter(c=>c.kind==='text')) {
      const o=el('option','',((getState().communities.find(g=>g.id===c.community)?.name)||'')+' / #'+c.name);
      o.value=c.id;channel.append(o);
    }
    channel.value=inboxFilters.channel;
    filters.append(q,author,channel,field(tr('From','من'),after),field(tr('To','إلى'),before),
      field(tr('Pinned only','المثبتة فقط'),pinned),field(tr('With attachments','بمرفقات'),attachments));
    const list=el('div'), count=el('p','sub');
    panel.append(el('p','sub',tr('Search messages across this workspace. External services are not connected.',
      'ابحث في رسائل المساحة. الخدمات الخارجية غير متصلة.')),filters,count,list);
    let timer, sequence=0;
    const draw=async()=>{
      const seq=++sequence, params=new URLSearchParams();
      for(const key of ['q','author','channel','after','before'])if(inboxFilters[key]) {
        const value=key==='after'?inboxFilters[key]+'T00:00:00':key==='before'?inboxFilters[key]+'T23:59:59.999':inboxFilters[key];
        params.set(key,value);
      }
      for(const key of ['pinned','attachments'])if(inboxFilters[key])params.set(key,'true');
      try {
        const response=await fetch('/api/search?'+params);
        const data=await response.json();if(!response.ok)throw new Error(data.error || 'Search failed.');
        if(seq!==sequence || !panel.isConnected)return;
        count.textContent=tr('Matches shown ','النتائج المعروضة ')+data.results.length;list.replaceChildren();
        for(const m of data.results) {
          const s=getState(),c=s.channels.find(x=>x.id===m.channel);if(!c)continue;
          const group=s.communities.find(g=>g.id===c.community), card=el('div','card');
          card.append(el('div','eyebrow',(group?.name || '')+' / #'+c.name),el('strong','',m.author),
            el('p','text',m.text || tr('Attachment','مرفق')),
            button('Open conversation','فتح المحادثة','tool',()=>openMessage(m,c)));list.append(card);
        }
      } catch(ex){if(seq===sequence)count.textContent=ex.message;}
    };
    for(const [key,n] of Object.entries({q,author,channel,after,before,pinned,attachments}))n.oninput=()=>{
      inboxFilters[key]=n.type==='checkbox'?n.checked:n.value;
      ++sequence;clearTimeout(timer);timer=setTimeout(draw,180);
    };
    queueMicrotask(draw);
  }
  function renderDNA(panel) {
    const a=adv(), editor=el('textarea','dna-editor'), error=el('p','error'), row=el('div','row');
    editor.value=JSON.stringify(a.config,null,2);editor.spellcheck=false;
    panel.append(el('p','sub',tr('Portable workspace configuration. Imports create a new revision.','إعدادات قابلة للنقل. ينشئ الاستيراد إصدارًا جديدًا.')),editor,error,row);
    const file=el('input');file.type='file';file.accept='.json,.config';file.hidden=true;
    file.onchange=async()=>{try {
      if(file.files[0])editor.value=JSON.stringify(validateConfig(JSON.parse(await file.files[0].text())),null,2);
      error.textContent='';
    }catch(ex){error.textContent=ex.message;}};
    row.append(button('Validate and apply','تحقق وطبّق','primary',async()=>{
      try {const config=validateConfig(JSON.parse(editor.value));await command('config-import',{config});render();}
      catch(ex){error.textContent=ex.message;}
    }),button('Export','تصدير','tool',()=>downloadJson(adv().config,'nexus.config.json')),
      button('Open file','فتح ملف','tool',()=>file.click()),file);
    panel.append(el('h3','',tr('Revision history','سجل الإصدارات')));
    for(const h of a.history || []) {
      const r=el('div','card row');
      r.append(el('span','sub',h.id==='baseline'?tr('Baseline','الأساس'):date(h.createdAt)),
        button('Restore','استعادة','tool',async()=>{try{await command('config-rollback',{id:h.id});render();}catch(ex){notify(ex);}}));
      panel.append(r);
    }
  }
  function localAssistant(panel,scope) {
    const provider=el('select'), task=el('select'), language=el('select'), text=el('textarea'),
      output=el('pre','ai-output'), status=el('p','sub');
    text.maxLength=12000;text.rows=6;
    for(const [value,en,ar] of [['summary','Summarize','تلخيص'],['translate','Translate','ترجمة'],['assist','Ask assistant','اسأل المساعد']]) {
      const o=el('option','',tr(en,ar));o.value=value;task.append(o);
    }
    for(const [value,en,ar] of [['en','English','الإنجليزية'],['ar','Arabic','العربية']]) {
      const o=el('option','',tr(en,ar));o.value=value;language.append(o);
    }
    language.value=getState().language;
    const generate=button('Generate','توليد','primary',async()=>{
      if(!provider.value || !text.value.trim()){status.textContent=tr('Choose a model and enter text.','اختر موديلًا وأدخل النص.');return;}
      generate.disabled=true;status.textContent=tr('Generating…','جارٍ التوليد…');output.textContent='';
      try {
        const response=await fetch('/api/assistant/generate',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({model:provider.value,task:task.value,text:text.value,language:language.value})});
        const result=await response.json();if(!response.ok)throw new Error(result.error || 'Generation failed.');
        output.textContent=result.response;status.textContent=tr('Model response','رد الموديل');
      }catch(ex){status.textContent=ex.message;}finally{generate.disabled=false;}
    });
    generate.disabled=true;
    const connect=button('Load local models','تحميل الموديلات المحلية','tool',async()=>{
      status.textContent=tr('Connecting…','جارٍ الاتصال…');
      try{
        const response=await fetch('/api/assistant/models'), result=await response.json();
        if(!response.ok)throw new Error(result.error || 'Provider unavailable.');
        provider.replaceChildren();
        for(const name of result.models){const o=el('option','',name);o.value=name;provider.append(o);}
        generate.disabled=!result.models.length;
        status.textContent=result.models.length?tr('Local models loaded.','تم تحميل قائمة الموديلات المحلية.'):
          tr('No local models found.','لم يتم العثور على موديلات محلية.');
      }catch(ex){generate.disabled=true;status.textContent=ex.message;}
    });
    const card=el('div','card');
    card.append(el('h3','',tr('Local AI with Ollama','ذكاء اصطناعي محلي عبر Ollama')),
      el('p','sub',tr('Choose a model and review the text before generating. Only the text entered here is sent to the configured local Ollama service.',
        'اختر الموديل وراجع النص قبل التوليد. يُرسل النص المكتوب هنا فقط إلى خدمة Ollama المحلية.')),
      connect,button('Prepare selected messages','تجهيز الرسائل المحددة','tool',()=>{
        const s=getState(), channels=new Set(s.channels.filter(c=>c.community===s.community).map(c=>c.id));
        text.value=s.messages.filter(m=>scope.value?m.channel===scope.value:channels.has(m.channel)).slice(-100)
          .map(m=>m.author+': '+m.text).join('\n').slice(-12000);
        status.textContent=tr('Review the text before generating.','راجع النص قبل التوليد.');
      }),field(tr('Model','الموديل'),provider),field(tr('Task','المهمة'),task),
      field(tr('Translation language','لغة الترجمة'),language),field(tr('Input text','النص'),text),generate,status,output);
    panel.append(card);
  }
  function renderAssistant(panel) {
    const s=getState(), scope=el('select'), results=el('div');
    const all=el('option','',tr('Current community','المجتمع الحالي'));all.value='';scope.append(all);
    for(const c of s.channels.filter(c=>c.community===s.community && c.kind==='text')) {
      const o=el('option','','#'+c.name);o.value=c.id;scope.append(o);
    }
    panel.append(el('p','sub',tr('Local extractive summaries use selected workspace messages.',
      'الملخص المحلي يختار مقتطفات من رسائل المساحة.')),
      field(tr('Scope','النطاق'),scope),button('Summarize recent messages','لخص الرسائل الأخيرة','primary',()=>{
        const current=getState();
        const channels=new Set(current.channels.filter(c=>c.community===current.community).map(c=>c.id));
        const messages=current.messages.filter(m=>scope.value?m.channel===scope.value:channels.has(m.channel)).slice(-100);
        const summary=summarizeWorkspace(messages);
        results.replaceChildren();
        if(!summary.length)results.append(el('p','sub',tr('No messages to summarize.','لا توجد رسائل لتلخيصها.')));
        for(const item of summary) {
          const m=messages.find(x=>x.id===item.id), c=current.channels.find(x=>x.id===m?.channel);
          const card=el('div','card');card.append(el('strong','',item.author),el('p','text',item.excerpt));
          if(m && c)card.append(button('Open source','فتح المصدر','tool',()=>openMessage(m,c)));
          results.append(card);
        }
      }),results);
    localAssistant(panel,scope);
  }
  function renderDrive(panel) {
    const folder=input('General'), picker=el('input'), filter=input(), list=el('div'), error=el('p','error');
    picker.type='file';picker.hidden=true;filter.placeholder=tr('Filter files or folders','تصفية الملفات والمجلدات');
    const draw=()=>{
      list.replaceChildren();
      const q=filter.value.trim().toLowerCase();
      const files=(adv().drive || []).filter(f=>(f.name+' '+f.folder).toLowerCase().includes(q));
      if(!files.length)list.append(el('p','sub',tr('No matching files.','لا توجد ملفات مطابقة.')));
      for(const f of files) {
        const card=el('div','card'), link=el('a','tool',tr('Download','تنزيل'));
        link.href='/api/attachments/'+encodeURIComponent(f.id);link.download=f.name;
        card.append(el('div','eyebrow',f.folder),el('strong','',f.name),
          el('p','sub',Math.ceil(f.size/1024)+' KiB · '+date(f.createdAt)),link);list.append(card);
      }
    };
    picker.onchange=async()=>{
      const file=picker.files[0];if(!file)return;
      if(file.size>5*1024*1024){error.textContent=tr('File limit is 5 MB.','الحد الأقصى 5 ميجابايت.');return;}
      try {
        error.textContent=tr('Uploading…','جارٍ الرفع…');
        const id=await ctx.uploadFile(file);
        await command('drive-add',{id,folder:folder.value});error.textContent='';draw();
      }catch(ex){error.textContent=ex.message;}
      finally{picker.value='';}
    };
    filter.oninput=draw;
    panel.append(field(tr('Folder name','اسم المجلد'),folder),button('Upload file','رفع ملف','primary',()=>picker.click()),
      picker,error,filter,list);draw();
  }
  function renderOperations(panel) {
    const details=el('div'), error=el('p','error');
    const load=async()=>{
      try {
        const response=await fetch('/api/operations'), s=await response.json();
        if(!response.ok)throw new Error(s.error || 'Unable to load status.');
        details.replaceChildren();
        for(const [label,value] of [
          [tr('Uptime (seconds)','مدة التشغيل بالثواني'),s.uptimeSeconds],
          [tr('Completed requests','الطلبات المكتملة'),s.requests],
          [tr('Server errors','أخطاء الخادم'),s.serverErrors],
          [tr('Average response (ms)','متوسط الاستجابة بالمللي ثانية'),s.averageMs],
          [tr('Maximum response (ms)','أقصى استجابة بالمللي ثانية'),s.maxMs],
          [tr('Memory (MiB)','الذاكرة'),s.memoryMiB],
          [tr('Last backup this session','آخر نسخة خلال التشغيل'),s.lastBackup?
            date(s.lastBackup.time)+(s.lastBackup.verified?' ✓':' — '+s.lastBackup.error):tr('None','لا توجد')]
        ]){const card=el('div','card row');card.append(el('strong','',label),el('span','sub',value));details.append(card);}
        backup.disabled=!s.backupsAvailable;error.textContent='';
      }catch(ex){error.textContent=ex.message;}
    };
    const backup=button('Create verified backup','إنشاء نسخة والتحقق منها','primary',async()=>{
      backup.disabled=true;try{
        const response=await fetch('/api/operations/backup',{method:'POST'}), result=await response.json();
        if(!response.ok)throw new Error(result.error || 'Backup failed.');
        await load();
      }catch(ex){error.textContent=ex.message;backup.disabled=false;}
    });
    panel.append(el('p','sub',tr('Runtime metrics reset when the server restarts. Backups are stored beside the database.',
      'تُصفّر مقاييس التشغيل عند إعادة تشغيل الخادم. تُحفظ النسخ بجانب قاعدة البيانات.')),
      button('Refresh','تحديث','tool',load),backup,error,details);
    load();
  }
  function renderPanel(panel,page) {
    if(page==='moments') {panel.append(button('New moment','لحظة جديدة','primary',newMoment));momentsList(panel);}
    if(page==='events') {panel.append(button('New event','فعالية جديدة','primary',newEvent));eventsList(panel);}
    if(page==='dna')renderDNA(panel);
    if(page==='assistant')renderAssistant(panel);
    if(page==='operations')renderOperations(panel);
    if(page==='drive')renderDrive(panel);
    if(page==='os') {
      panel.append(el('p','sub',tr('Arrange floating panels and save named layouts.','رتب اللوحات العائمة واحفظ تخطيطات بأسماء.')),
        button('Open workspace OS','فتح مساحة العمل','primary',openOS));
    }
  }
  function closeOS() {
    if(os)os.remove();os=null;stage=null;windows=[];activePreset='';
  }
  function fillWindow(w) {
    const body=w.body,s=getState();body.replaceChildren();
    if(w.type==='miniapps')return ctx.miniUI.embedded(body);
    if(w.type==='moments')return momentsList(body);
    if(w.type==='events')return eventsList(body);
    if(w.type==='people') {
      for(const name of [...new Set(s.messages.map(m=>m.author))])body.append(el('p','',name));
    } else if(w.type==='music') {
      const room=s.music || {queue:[]};
      body.append(el('p','',room.queue[0]?.name || tr('Queue empty','القائمة فارغة')),
        button(room.playing?'Pause':'Play',room.playing?'إيقاف مؤقت':'تشغيل','tool',async()=>{
          try{await command(room.playing?'music-pause':'music-play');refresh();}catch(ex){notify(ex);}
        }),button('Next','التالي','tool',async()=>{try{await command('music-next');refresh();}catch(ex){notify(ex);}}));
    } else {
      const messages=(w.type==='chat'?s.messages.filter(m=>m.channel===s.active):s.messages).slice(-20);
      for(const m of messages) {
        const p=el('div','os-message');p.append(el('strong','',m.author),el('p','text',m.text));body.append(p);
      }
      if(w.type==='chat') {
        const form=el('form','os-compose'), text=input(), send=button('Send','إرسال','primary',()=>form.requestSubmit());
        text.placeholder=tr('Message','رسالة');form.append(text,send);body.append(form);
        form.onsubmit=async e=>{e.preventDefault();if(!text.value.trim())return;try{
          await command('message',{text:text.value,attachments:[]});text.value='';fillWindow(w);w.body.querySelector('input')?.focus();refresh();
        }catch(ex){notify(ex);}};
      }
    }
  }
  function geometry(w) {
    const r=w.node.getBoundingClientRect(), b=stage.getBoundingClientRect();
    return {type:w.type,x:Math.max(0,r.left-b.left),y:Math.max(0,r.top-b.top),width:r.width,height:r.height};
  }
  function addWindow(p) {
    if(!stage || windows.length>=12)return;
    const node=el('section','os-window'), head=el('header','os-window-head'), body=el('div','os-window-body');
    const w={type:p.type,node,body};
    node.style.left=Math.max(0,Math.min(p.x,Math.max(0,stage.clientWidth-240)))+'px';
    node.style.top=Math.max(0,Math.min(p.y,Math.max(0,stage.clientHeight-180)))+'px';
    node.style.width=Math.min(p.width,Math.max(240,stage.clientWidth))+'px';
    node.style.height=Math.min(p.height,Math.max(180,stage.clientHeight))+'px';
    head.append(el('strong','',labels()[p.type]),button('Close','إغلاق','tool',()=>{
      node.remove();windows=windows.filter(x=>x!==w);
    }));
    node.append(head,body);stage.append(node);windows.push(w);
    node.onpointerdown=()=>{node.style.zIndex=String(10+windows.indexOf(w));for(const x of windows)if(x!==w)x.node.style.zIndex='5';};
    head.onpointerdown=e=>{
      if(e.target.closest('button'))return;
      e.preventDefault();const initial=geometry(w),x=e.clientX,y=e.clientY;
      head.setPointerCapture(e.pointerId);
      head.onpointermove=ev=>{
        node.style.left=Math.max(0,Math.min(stage.clientWidth-80,initial.x+ev.clientX-x))+'px';
        node.style.top=Math.max(0,Math.min(stage.clientHeight-40,initial.y+ev.clientY-y))+'px';
      };
      head.onpointerup=head.onpointercancel=()=>{head.onpointermove=null;};
    };
    fillWindow(w);
  }
  function openOS() {
    if(os)return;
    os=el('div','nexus-os');const bar=el('div','os-bar'), picker=el('select'), presets=el('select');
    stage=el('div','os-stage');
    for(const type of PANEL_TYPES){const o=el('option','',labels()[type]);o.value=type;picker.append(o);}
    const loadOptions=()=>{
      presets.replaceChildren();
      const blank=el('option','',tr('Choose preset','اختر تخطيطًا'));blank.value='';presets.append(blank);
      for(const l of adv().layouts){const o=el('option','',l.name);o.value=l.name;presets.append(o);}
      presets.value=activePreset;
    };
    const load=l=>{for(const w of windows)w.node.remove();windows=[];for(const p of l.panels)addWindow(p);};
    presets.onchange=()=>{const l=adv().layouts.find(x=>x.name===presets.value);if(l){activePreset=l.name;load(l);}};
    const savePreset=()=>{
      const form=el('form'), name=input(activePreset), error=el('p','error');
      name.required=true;form.append(field(tr('Preset name','اسم التخطيط'),name),error);
      form.append(button('Save','حفظ','primary',()=>form.requestSubmit()));
      form.onsubmit=async e=>{e.preventDefault();try{
        const layout=normalizeLayout({name:name.value,panels:windows.map(geometry)});
        await command('layout-save',{layout});activePreset=layout.name;loadOptions();document.querySelector('#dialog').close();
      }catch(ex){error.textContent=ex.message;}};
      modal(tr('Save preset','حفظ التخطيط'),form);
    };
    bar.append(el('strong','','NEXUS OS'),picker,button('Add panel','إضافة لوحة','tool',()=>addWindow({
      type:picker.value,x:30+windows.length*24,y:30+windows.length*24,width:340,height:320})),
      presets,button('Save preset','حفظ التخطيط','tool',savePreset),
      button('Delete preset','حذف التخطيط','tool',async()=>{
        if(!activePreset || !confirm(tr('Delete this preset?','حذف هذا التخطيط؟')))return;
        try{await command('layout-delete',{name:activePreset});activePreset='';loadOptions();}catch(ex){notify(ex);}
      }),button('Exit','خروج','tool',closeOS));
    os.append(bar,stage);document.body.append(os);loadOptions();
    const saved=adv().layouts.find(l=>l.name===activePreset);
    if(saved)load(saved);else {addWindow({type:'chat',x:24,y:24,width:380,height:360});
      addWindow({type:'inbox',x:420,y:60,width:340,height:340});}
  }
  function refresh() {
    if(!os)return;
    for(const w of windows)if(w.type!=='miniapps' && (!w.body.querySelector('input:focus,textarea:focus') || !document.activeElement.value))fillWindow(w);
  }
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey && e.altKey && e.code==='KeyN'){e.preventDefault();if(os)closeOS();else if(adv().config?.modules.includes('workspaceOS') && adv().config.flags.workspaceOS!==false)openOS();}
    else if(e.key==='Escape' && os && !document.querySelector('#dialog').open)closeOS();
  });
  return {renderPanel,renderInbox,refresh,openOS};
}