export function createCreatorUI(ctx) {
  const {getState,el,btn,field,input,modal,command,render}=ctx;
  const tr=(a,b)=>getState().language==='ar'?b:a;
  const button=(a,b,cls,fn)=>btn(tr(a,b),cls,fn);
  const data=()=>getState().advanced?.creators || {profiles:[],reviews:[]};
  function profile(name,edit=false) {
    const s=getState(), p=data().profiles.find(x=>x.name===name), body=el('div');
    if(edit) {
      const form=el('form'), bio=el('textarea'), error=el('p','error');
      bio.value=p?.bio || '';bio.maxLength=500;bio.rows=5;
      form.append(el('strong','',name),field(tr('About you','نبذة عنك'),bio),error,
        button('Save profile','حفظ الملف','primary',()=>form.requestSubmit()));
      form.onsubmit=async e=>{e.preventDefault();try {
        await command('creator-profile',{bio:bio.value});document.querySelector('#dialog').close();render();
      }catch(ex){error.textContent=ex.message;}};
      return modal(tr('Creator profile','ملف المنشئ'),form);
    }
    body.append(el('h3','',name),el('p','text',p?.bio || tr('No profile biography yet.','لا توجد نبذة بعد.')));
    for(const [kind,items] of [['theme',s.themes || []],['bot',s.bots || []]]) {
      for(const item of items.filter(x=>x.author===name))body.append(el('p','sub',kind+' · '+item.name));
    }
    if(name===s.displayName)body.append(button('Edit profile','تعديل الملف','tool',()=>{
      document.querySelector('#dialog').close();profile(name,true);
    }));
    modal(tr('Creator profile','ملف المنشئ'),body);
  }
  function reviews(kind,item) {
    const body=el('div'), list=el('div'), form=el('form'), rating=el('select'), text=el('textarea'), error=el('p','error');
    const matches=data().reviews.filter(r=>r.kind===kind && r.itemId===item.id);
    const mine=matches.find(r=>r.author===getState().displayName);
    body.append(el('h3','',item.name));
    const average=matches.length?(matches.reduce((n,r)=>n+r.rating,0)/matches.length).toFixed(1):'—';
    body.append(el('p','sub',average+' / 5 · '+matches.length+' '+tr('reviews','تقييمات')),list);
    for(const r of matches) {
      const card=el('div','card');card.append(el('strong','',r.author+' · '+r.rating+'/5'),el('p','text',r.body));list.append(card);
    }
    for(let i=1;i<=5;i++){const o=el('option','',i+'/5');o.value=i;rating.append(o);}
    rating.value=String(mine?.rating || 5);text.value=mine?.body || '';text.maxLength=1000;text.rows=3;
    form.append(field(tr('Rating','التقييم'),rating),field(tr('Review','المراجعة'),text),error,
      button('Save review','حفظ المراجعة','primary',()=>form.requestSubmit()));
    form.onsubmit=async e=>{e.preventDefault();try {
      await command('market-review',{kind,itemId:item.id,rating:Number(rating.value),body:text.value});
      document.querySelector('#dialog').close();render();
    }catch(ex){error.textContent=ex.message;}};
    body.append(form);modal(tr('Marketplace reviews','مراجعات السوق'),body);
  }
  function actions(kind,item) {
    const row=el('div','row');
    row.append(button('Creator','المنشئ','tool',()=>profile(item.author)),
      button('Reviews','المراجعات','tool',()=>reviews(kind,item)));
    return row;
  }
  return {actions,editProfile:()=>profile(getState().displayName,true)};
}