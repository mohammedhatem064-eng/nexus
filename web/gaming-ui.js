export function createGamingUI(ctx) {
  const {getState,el,btn,field,input,modal,command,render}=ctx;
  const tr=(a,b)=>getState().language==='ar'?b:a;
  const button=(a,b,cls,fn)=>btn(tr(a,b),cls,fn);
  const data=()=>getState().advanced?.gaming || {profiles:[],achievements:[]};
  function edit(achievement=false) {
    const name=getState().displayName, profile=data().profiles.find(p=>p.name===name);
    const form=el('form'), first=input(), second=el('textarea'), error=el('p','error');
    if(achievement) {
      first.placeholder=tr('Game','اللعبة');first.required=true;first.maxLength=80;
      second.placeholder=tr('Achievement title','عنوان الإنجاز');second.required=true;second.maxLength=100;second.rows=2;
      const description=el('textarea');description.maxLength=500;description.rows=3;
      form.append(field(tr('Game','اللعبة'),first),field(tr('Achievement title','عنوان الإنجاز'),second),
        field(tr('Description','الوصف'),description),error,
        button('Save achievement','حفظ الإنجاز','primary',()=>form.requestSubmit()));
      form.onsubmit=async e=>{e.preventDefault();try{
        await command('gaming-achievement',{game:first.value,title:second.value,description:description.value});
        document.querySelector('#dialog').close();render();
      }catch(ex){error.textContent=ex.message;}};
    } else {
      first.value=profile?.handle || name;first.required=true;first.maxLength=40;
      second.value=(profile?.games || []).join('\n');second.rows=5;
      form.append(field(tr('Gaming handle','اسم اللاعب'),first),field(tr('Games, one per line','الألعاب، واحدة في كل سطر'),second),
        error,button('Save profile','حفظ الملف','primary',()=>form.requestSubmit()));
      form.onsubmit=async e=>{e.preventDefault();try{
        await command('gaming-profile',{handle:first.value,games:second.value.split('\n').map(x=>x.trim()).filter(Boolean)});
        document.querySelector('#dialog').close();render();
      }catch(ex){error.textContent=ex.message;}};
    }
    modal(achievement?tr('Record achievement','تسجيل إنجاز'):tr('Gaming profile','ملف اللاعب'),form);
  }
  function panel(parent) {
    const name=getState().displayName, profile=data().profiles.find(p=>p.name===name), row=el('div','row');
    row.append(button(profile?'Edit profile':'Create profile',profile?'تعديل الملف':'إنشاء ملف','primary',()=>edit()));
    if(profile)row.append(button('Record achievement','تسجيل إنجاز','tool',()=>edit(true)));
    parent.append(el('p','sub',tr('Profiles and achievements are entered locally.',
      'تُدخل الملفات والإنجازات محليًا.')),row);
    for(const p of data().profiles) {
      const card=el('div','card');card.append(el('h3','',p.handle),el('p','sub',p.name),el('p','text',p.games.join(' · ')));
      for(const a of data().achievements.filter(x=>x.name===p.name)) {
        const badge=el('div','mini-achievement');
        badge.append(el('strong','',a.game+' · '+a.title),el('p','sub',a.description));card.append(badge);
      }
      parent.append(card);
    }
    if(!data().profiles.length)parent.append(el('p','sub',tr('No gaming profiles yet.','لا توجد ملفات لاعبين بعد.')));
  }
  return {panel};
}