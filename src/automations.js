import { randomUUID } from 'node:crypto';
const TYPES=new Set(['automation-save','automation-toggle']);
export const isAutomationCommand=type=>TYPES.has(type);
function text(value,max,label) {
  if(typeof value!=='string' || !value.trim() || value.trim().length>max)throw new Error(label+' is required and must be at most '+max+' characters.');
  return value.trim();
}
export function createAutomationStore(db) {
  db.exec('CREATE TABLE IF NOT EXISTS automations (id TEXT PRIMARY KEY, name TEXT NOT NULL, phrase TEXT NOT NULL, response TEXT NOT NULL, channel TEXT NOT NULL, enabled INTEGER NOT NULL)');
  function read() {
    return db.prepare('SELECT * FROM automations ORDER BY rowid').all().map(r=>({...r,enabled:!!r.enabled}));
  }
  function apply(command,channels) {
    let statement;
    if(command.type==='automation-save') {
      const name=text(command.rule?.name,80,'Rule name'),phrase=text(command.rule?.phrase,120,'Phrase'),
        response=text(command.rule?.response,1000,'Response'),channel=String(command.rule?.channel || '');
      if(channel && !channels.some(c=>c.id===channel && c.kind==='text'))throw new Error('Text channel not found.');
      const id=command.id || randomUUID(), existing=read().find(r=>r.id===id);
      if(command.id && !existing)throw new Error('Rule not found.');
      statement=()=>db.prepare('INSERT OR REPLACE INTO automations VALUES (?, ?, ?, ?, ?, ?)')
        .run(id,name,phrase,response,channel,Number(existing?.enabled ?? true));
    } else if(command.type==='automation-toggle') {
      if(typeof command.enabled!=='boolean' || !read().some(r=>r.id===command.id))throw new Error('Invalid rule.');
      statement=()=>db.prepare('UPDATE automations SET enabled=? WHERE id=?').run(Number(command.enabled),command.id);
    } else throw new Error('Unknown automation operation.');
    db.exec('BEGIN');
    try {statement();db.exec('UPDATE meta SET revision=revision+1 WHERE id=1; COMMIT');}
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  function match(message) {
    const text=message.text.toLocaleLowerCase();
    return read().filter(r=>r.enabled && (!r.channel || r.channel===message.channel) && text.includes(r.phrase.toLocaleLowerCase())).slice(0,5);
  }
  return {read,apply,match};
}