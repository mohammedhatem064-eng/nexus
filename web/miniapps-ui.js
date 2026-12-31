import { WIDGET_TYPES, normalizeMiniApp } from './miniapps-core.js';

export function createMiniUI(ctx) {
  const {getState,el,btn,field,input,modal,command,render,notify,reload}=ctx;
  const tr=(a,b)=>getState().language==='ar'?b:a;
  const b=(a,ar,cls,fn)=>btn(tr(a,ar),cls,fn);
  const apps=()=>getState().advanced?.miniApps || [];
  const id=()=>crypto.randomUUID();
  const typeName=t=>({notes:tr('Notes','ملاحظات'),checklist:tr('Checklist','قائمة مهام'),counter:tr('Counter','عداد')})[t];
  let selected=null;const noteDrafts=new Map();
  function edit(existing) {
    const draft=existing?structuredClone(existing.definition):{name:'',description:'',widgets:[]};
    const form=el('form','mini-builder'), name=input(draft.name), description=input(draft.description), widgets=el('div'),
      error=el('p','error'), tools=el('div','row');
    name.required=true;name.maxLength=80;description.maxLength=300;
    const add=type=>{
      if(draft.widgets.length>=12){error.textContent=tr('Maximum 12 widgets.','الحد الأقصى 12 عنصرًا.');return;}
      draft.widgets.push({id:id(),type,label:typeName(type),...(type==='checklist'?{items:[tr('First task','المهمة الأولى')]}:{})});
      draw();
    };
    function draw() {
      widgets.replaceChildren();
      draft.widgets.forEach((w,i)=>{
        const card=el('div','card mini-widget-editor'), title=input(w.label), actions=el('div','row');
        title.maxLength=80;title.required=true;title.oninput=()=>w.label=title.value;
        card.append(el('strong','',typeName(w.type)),field(tr('Widget name','اسم العنصر'),title));
        if(w.type==='checklist') {
          const items=el('textarea');items.value=w.items.join('\n');items.rows=4;
          items.oninput=()=>w.items=items.value.split('\n').map(x=>x.trim()).filter(Boolean);
          card.append(field(tr('One task per line','مهمة في كل سطر'),items));
        }
        const move=offset=>{const j=i+offset;if(j<0 || j>=draft.widgets.length)return;
          [draft.widgets[i],draft.widgets[j]]=[draft.widgets[j],draft.widgets[i]];draw();};
        actions.append(b('Up','أعلى','tool',()=>move(-1)),b('Down','أسفل','tool',()=>move(1)),
          b('Remove','إزالة','tool',()=>{draft.widgets.splice(i,1);draw();}));
        card.append(actions);widgets.append(card);
      });
    }
    for(const type of WIDGET_TYPES)tools.append(btn('+ '+typeName(type),'tool',()=>add(type)));
    form.append(field(tr('App name','اسم التطبيق'),name),field(tr('Description','الوصف'),description),
      el('h3','',tr('Widgets','العناصر')),tools,widgets,error,
      b('Save app','حفظ التطبيق','primary',()=>form.requestSubmit()));
    form.onsubmit=async e=>{e.preventDefault();try{
      draft.name=name.value;draft.description=description.value;
      const definition=normalizeMiniApp(draft), before=new Set(apps().map(a=>a.id));
      if(existing)await command('mini-edit',{id:existing.id,version:existing.version,definition});
      else await command('mini-create',{definition});
      selected=existing?.id || apps().find(a=>!before.has(a.id))?.id || null;
      document.querySelector('#dialog').close();render();
    }catch(ex){error.textContent=ex.message;}};
    draw();modal(existing?tr('Edit mini app','تعديل التطبيق'):tr('Build mini app','إنشاء تطبيق مصغر'),form);
  }
  function viewer(parent,appId) {
    const draw=()=>{
      const app=apps().find(a=>a.id===appId);parent.replaceChildren();
      if(!app){parent.append(el('p','sub',tr('App not found.','التطبيق غير موجود.')));return;}
      parent.append(el('h3','',app.definition.name),el('p','sub',app.definition.description));
      for(const w of app.definition.widgets) {
        const card=el('div','card mini-widget'), error=el('p','error');
        card.append(el('strong','',w.label));
        const change=async payload=>{
          try{const {clearDraft,...changeData}=payload;
            await command('mini-change',{id:app.id,version:app.version,change:{widget:w.id,...changeData}});
            if(clearDraft)noteDrafts.delete(clearDraft);draw();}
          catch(ex){error.textContent=ex.message;
            error.append(btn(tr('Refresh','تحديث'),'tool',async()=>{try{await reload();draw();}catch(e){notify(e);}}));}
        };
        if(w.type==='notes') {
          const text=el('textarea');text.value=app.values[w.id];text.maxLength=4000;text.rows=4;
          card.append(text,b('Save notes','حفظ الملاحظات','tool',()=>change({value:text.value,clearDraft:key})));
        } else if(w.type==='counter') {
          const row=el('div','row');
          row.append(b('Decrease','إنقاص','tool',()=>change({delta:-1})),el('strong','',app.values[w.id]),
            b('Increase','زيادة','tool',()=>change({delta:1})));card.append(row);
        } else {
          w.items.forEach((item,index)=>{
            const check=input();check.type='checkbox';check.checked=app.values[w.id][index];
            const line=el('label','mini-check');line.append(check,el('span','',item));card.append(line);
            check.onchange=()=>change({index,value:check.checked});
          });
        }
        card.append(error);parent.append(card);
      }
    };
    draw();return draw;
  }
  function panel(parent) {
    parent.append(b('Build mini app','إنشاء تطبيق مصغر','primary',()=>edit()));
    const app=apps().find(a=>a.id===selected);
    if(app) {
      const row=el('div','row'),body=el('div');
      row.append(b('All apps','كل التطبيقات','tool',()=>{selected=null;render();}),
        b('Edit','تعديل','tool',()=>edit(app)));parent.append(row,body);viewer(body,app.id);return;
    }
    if(!apps().length)parent.append(el('p','sub',tr('Create an app from notes, checklists and counters.',
      'أنشئ تطبيقًا من الملاحظات وقوائم المهام والعدادات.')));
    for(const a of apps()) {
      const card=el('div','card');
      card.append(el('h3','',a.definition.name),el('p','sub',a.definition.description),
        b('Open','فتح','tool',()=>{selected=a.id;render();}));parent.append(card);
    }
  }
  function embedded(parent) {
    parent.replaceChildren();
    if(!apps().length){parent.append(el('p','sub',tr('Create a mini app in the main workspace first.',
      'أنشئ تطبيقًا مصغرًا في المساحة الرئيسية أولًا.')));return;}
    const picker=el('select'),body=el('div');
    for(const a of apps()){const o=el('option','',a.definition.name);o.value=a.id;picker.append(o);}
    const draw=()=>viewer(body,picker.value);
    picker.onchange=draw;parent.append(picker,body);draw();
  }
  return {panel,embedded};
}