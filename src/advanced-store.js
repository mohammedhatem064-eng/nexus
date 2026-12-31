import defaultDNA from '../web/default-dna.js';
import branding from '../web/config.js';
import { randomUUID } from 'node:crypto';
import { defaultConfig, validateConfig, makeMoment, makeEvent, normalizeLayout } from '../web/advanced-core.js';

const TYPES=new Set(['moment-create','event-create','event-rsvp','layout-save','layout-delete','config-import','config-rollback','drive-add']);
export function isAdvancedCommand(type) { return TYPES.has(type); }

export function createAdvancedStore(db) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS advanced_state (id INTEGER PRIMARY KEY, document TEXT NOT NULL);'+
    'CREATE TABLE IF NOT EXISTS config_history (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, document TEXT NOT NULL);'+
    'CREATE TABLE IF NOT EXISTS drive_files (attachment TEXT PRIMARY KEY REFERENCES attachments(id), folder TEXT NOT NULL, created_at INTEGER NOT NULL);'
  );
  const config=defaultDNA?validateConfig(defaultDNA):defaultConfig();
  if(!defaultDNA){config.branding={name:branding.brand,language:branding.language};
  config.theme={mode:branding.theme,accent:branding.accent};}
  const initial={moments:[],events:[],layouts:[],config,configRevision:'baseline'};
  db.prepare('INSERT OR IGNORE INTO advanced_state VALUES (1, ?)').run(JSON.stringify(initial));
  db.prepare('INSERT OR IGNORE INTO config_history VALUES (?, ?, ?)').run('baseline',0,JSON.stringify(initial.config));
  function raw() {
    return JSON.parse(db.prepare('SELECT document FROM advanced_state WHERE id=1').get().document);
  }
  function read(now=Date.now()) {
    const state=raw();
    state.moments=state.moments.filter(m=>m.expiresAt>now);
    state.drive=db.prepare('SELECT a.id,a.name,a.mime,length(a.content) AS size,d.folder,d.created_at AS createdAt FROM drive_files d JOIN attachments a ON a.id=d.attachment ORDER BY d.created_at DESC').all();
    state.history=db.prepare('SELECT id,created_at FROM config_history ORDER BY created_at DESC, rowid DESC LIMIT 20').all()
      .map(r=>({id:r.id,createdAt:r.created_at}));
    return state;
  }
  function apply(command, communities, now=Date.now()) {
    if(!isAdvancedCommand(command.type)) throw new Error('Unknown advanced operation.');
    const state=raw();
    state.moments=state.moments.filter(m=>m.expiresAt>now);
    if(['moment-create','event-create'].includes(command.type) &&
      !communities.some(c=>c.id===(command.community || 'home'))) throw new Error('Community not found.');
    let history,drive;
    switch(command.type) {
      case 'drive-add': {
        const id=String(command.id || '');
        if(!db.prepare('SELECT id FROM attachments WHERE id=?').get(id))throw new Error('File not found.');
        if(db.prepare('SELECT attachment FROM drive_files WHERE attachment=?').get(id))throw new Error('File already in Drive.');
        const folder=String(command.folder || 'General').trim();
        if(!folder || folder.length>80)throw new Error('Folder must contain 1–80 characters.');
        drive={id,folder};break;
      }
      case 'moment-create': state.moments.push(makeMoment(command,now,randomUUID()));break;
      case 'event-create': state.events.push(makeEvent(command,now,randomUUID()));break;
      case 'event-rsvp': {
        const event=state.events.find(e=>e.id===command.id);
        if(!event)throw new Error('Event not found.');
        const name=String(command.name || '').trim();
        if(!name || name.length>40 || !['going','maybe','none'].includes(command.status))throw new Error('Invalid RSVP.');
        if(event.end<=now)throw new Error('This event has ended.');
        event.attendees=(event.attendees || []).filter(a=>a.name!==name);
        if(command.status!=='none')event.attendees.push({name,status:command.status});
        break;
      }
      case 'layout-save': {
        const layout=normalizeLayout(command.layout);
        state.layouts=[...state.layouts.filter(l=>l.name!==layout.name),layout];break;
      }
      case 'layout-delete': state.layouts=state.layouts.filter(l=>l.name!==command.name);break;
      case 'config-import':
      case 'config-rollback': {
        let config;
        if(command.type==='config-import') config=validateConfig(command.config);
        else {
          const row=db.prepare('SELECT document FROM config_history WHERE id=?').get(String(command.id));
          if(!row) throw new Error('Configuration revision not found.');
          config=validateConfig(JSON.parse(row.document));
        }
        const id=randomUUID();
        state.config=config;state.configRevision=id;history={id,config};break;
      }
    }
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE advanced_state SET document=? WHERE id=1').run(JSON.stringify(state));
      if(drive)db.prepare('INSERT INTO drive_files VALUES (?, ?, ?)').run(drive.id,drive.folder,now);
      if(history) {
        db.prepare('INSERT INTO config_history VALUES (?, ?, ?)').run(history.id,now,JSON.stringify(history.config));
        db.exec("DELETE FROM config_history WHERE id <> 'baseline' AND id NOT IN (SELECT id FROM config_history WHERE id <> 'baseline' ORDER BY created_at DESC, rowid DESC LIMIT 19)");
      }
      db.exec('UPDATE meta SET revision=revision+1 WHERE id=1; COMMIT');
    } catch(e) { db.exec('ROLLBACK');throw e; }
  }
  return {read,apply};
}