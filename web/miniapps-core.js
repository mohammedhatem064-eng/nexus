export const WIDGET_TYPES=['notes','checklist','counter'];
function label(value,max,name) {
  if(typeof value!=='string' || !value.trim() || value.trim().length>max)throw new Error(name+' must contain 1–'+max+' characters.');
  return value.trim();
}
export function normalizeMiniApp(input) {
  if(!input || !Array.isArray(input.widgets) || !input.widgets.length || input.widgets.length>12)
    throw new Error('Add 1–12 widgets.');
  const seen=new Set();
  const widgets=input.widgets.map(w=>{
    const id=label(w.id,80,'Widget ID');
    if(!/^[a-z0-9][a-z0-9_-]*$/i.test(id) || seen.has(id) || !WIDGET_TYPES.includes(w.type))throw new Error('Invalid widget.');
    seen.add(id);
    const result={id,type:w.type,label:label(w.label,80,'Widget name')};
    if(w.type==='checklist') {
      if(!Array.isArray(w.items) || !w.items.length || w.items.length>30)throw new Error('Add 1–30 checklist items.');
      result.items=w.items.map(x=>label(x,120,'Checklist item'));
      if(new Set(result.items).size!==result.items.length)throw new Error('Checklist items must be unique.');
    }
    return result;
  });
  return {name:label(input.name,80,'App name'),description:String(input.description || '').trim().slice(0,300),widgets};
}
export function miniValues(def,previous) {
  const values={};
  for(const w of def.widgets) {
    const old=previous?.definition.widgets.find(x=>x.id===w.id && x.type===w.type);
    const value=old?previous.values[w.id]:undefined;
    if(w.type==='notes')values[w.id]=typeof value==='string'?value:'';
    if(w.type==='counter')values[w.id]=Number.isSafeInteger(value)?value:0;
    if(w.type==='checklist')values[w.id]=w.items.map(item=>!!(old && value?.[old.items.indexOf(item)]));
  }
  return values;
}
export function updateMiniValue(app,change) {
  const w=app.definition.widgets.find(x=>x.id===change.widget);
  if(!w)throw new Error('Widget not found.');
  const values={...app.values};
  if(w.type==='notes') {
    if(typeof change.value!=='string' || change.value.length>4000)throw new Error('Notes must be at most 4000 characters.');
    values[w.id]=change.value;
  } else if(w.type==='counter') {
    if(![-1,1].includes(change.delta))throw new Error('Invalid counter change.');
    values[w.id]=Math.max(-1000000,Math.min(1000000,values[w.id]+change.delta));
  } else {
    if(!Number.isInteger(change.index) || change.index<0 || change.index>=w.items.length || typeof change.value!=='boolean')
      throw new Error('Invalid checklist change.');
    values[w.id]=[...values[w.id]];values[w.id][change.index]=change.value;
  }
  return values;
}