export function createOutbox(storage) {
  const key='nexus.text-outbox.v1';
  function read() {
    try {const value=JSON.parse(storage.getItem(key) || '[]');return Array.isArray(value)?value:[];}
    catch{return [];}
  }
  function write(items){storage.setItem(key,JSON.stringify(items));}
  function enqueue(item) {
    const items=read();
    if(!items.some(x=>x.clientMessageId===item.clientMessageId))items.push(item);
    write(items);
  }
  function remove(id){write(read().filter(x=>x.clientMessageId!==id));}
  function fail(id,error){write(read().map(x=>x.clientMessageId===id?{...x,error}:x));}
  function retry(id){write(read().map(x=>x.clientMessageId===id?{...x,error:''}:x));}
  return {read,enqueue,remove,fail,retry};
}