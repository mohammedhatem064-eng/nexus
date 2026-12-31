import { randomUUID } from 'node:crypto';
import { normalizeMiniApp, miniValues, updateMiniValue } from '../web/miniapps-core.js';

const TYPES=new Set(['mini-create','mini-edit','mini-change']);
export const isMiniCommand=type=>TYPES.has(type);
export function createMiniStore(db) {
  db.exec('CREATE TABLE IF NOT EXISTS mini_apps (id TEXT PRIMARY KEY, document TEXT NOT NULL, updated_at INTEGER NOT NULL)');
  function read() {
    return db.prepare('SELECT document FROM mini_apps ORDER BY updated_at DESC, rowid DESC').all().map(r=>JSON.parse(r.document));
  }
  function apply(command) {
    let app;
    if(command.type==='mini-create') {
      const definition=normalizeMiniApp(command.definition);
      app={id:randomUUID(),version:1,definition,values:miniValues(definition)};
    } else {
      const row=db.prepare('SELECT document FROM mini_apps WHERE id=?').get(String(command.id));
      if(!row)throw new Error('Mini app not found.');
      app=JSON.parse(row.document);
      if(command.type==='mini-edit') {
        if(command.version!==app.version)throw new Error('App changed. Reopen the editor and try again.');
        const definition=normalizeMiniApp(command.definition);
        app.values=miniValues(definition,app);app.definition=definition;
      } else if(command.type==='mini-change') {
        if(command.version!==app.version)throw new Error('App changed. Refresh and try again.');
        app.values=updateMiniValue(app,command.change);
      }
      else throw new Error('Unknown mini app operation.');
      app.version++;
    }
    db.exec('BEGIN');
    try {
      db.prepare('INSERT OR REPLACE INTO mini_apps VALUES (?, ?, ?)').run(app.id,JSON.stringify(app),Date.now());
      db.exec('UPDATE meta SET revision=revision+1 WHERE id=1; COMMIT');
    }catch(error){db.exec('ROLLBACK');throw error;}
  }
  return {read,apply};
}