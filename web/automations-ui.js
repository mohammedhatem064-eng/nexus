export function createAutomationUI(ctx) {
  const {getState,el,btn,field,input,modal,command,render}=ctx;
  const tr=(a,b)=>getState().language==='ar'?b:a;
  const b=(a,ar,cls,fn)=>btn(tr(a,ar),cls,fn);
  const rules=()=>getState().advanced?.automations || [];
  function edit(rule) {
    const form=el('form'),name=input(rule?.name || ''),phrase=input(rule?.phrase || ''),
      response=el('textarea'),channel=el('select'),error=el('p','error');
    name.required=phrase.required=response.required=true;name.maxLength=80;phrase.maxLength=120;response.maxLength=1000;
    response.value=rule?.response || '';
    const all=el('option','',tr('All channels','كل القنوات'));all.value='';channel.append(all);
    for(const c of getState().channels.filter(c=>c.kind==='text')) {
      const o=el('option','','#'+c.name);o.value=c.id;channel.append(o);
    }
    channel.value=rule?.channel || '';
    form.append(field(tr('Rule name','اسم القاعدة'),name),field(tr('Message contains','الرسالة تحتوي على'),phrase),
      field(tr('Channel','القناة'),channel),field(tr('Automatic reply','الرد التلقائي'),response),error,
      b('Save rule','حفظ القاعدة','primary',()=>form.requestSubmit()));
    form.onsubmit=async e=>{e.preventDefault();try{
      await command('automation-save',{...(rule?{id:rule.id}:{}),rule:{name:name.value,phrase:phrase.value,
        channel:channel.value,response:response.value}});
      document.querySelector('#dialog').close();render();
    }catch(ex){error.textContent=ex.message;}};
    modal(rule?tr('Edit automation','تعديل الأتمتة'):tr('New automation','أتمتة جديدة'),form);
  }
  function panel(parent) {
    parent.append(el('p','sub',tr('Rules send a reply when a new message contains a phrase.',
      'ترسل القواعد ردًا عند احتواء رسالة جديدة على عبارة محددة.')),
      b('New rule','قاعدة جديدة','primary',()=>edit()));
    if(!rules().length)parent.append(el('p','sub',tr('No automation rules yet.','لا توجد قواعد بعد.')));
    for(const r of rules()) {
      const card=el('div','card'),row=el('div','row');
      card.append(el('h3','',r.name),el('p','text',r.phrase+' → '+r.response),
        el('p','sub',r.channel?'#'+(getState().channels.find(c=>c.id===r.channel)?.name || ''):tr('All channels','كل القنوات')));
      row.append(b('Edit','تعديل','tool',()=>edit(r)),
        b(r.enabled?'Disable':'Enable',r.enabled?'إيقاف':'تشغيل','tool',async()=>{
          try{await command('automation-toggle',{id:r.id,enabled:!r.enabled});render();}
          catch(ex){ctx.notify(ex);}
        }));card.append(row);parent.append(card);
    }
  }
  return {panel};
}