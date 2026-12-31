import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { emptyMusic, updateMusic } from './music.js';
import { createAdvancedStore, isAdvancedCommand } from './advanced-store.js';
import { createMiniStore, isMiniCommand } from './miniapps.js';
import { createCreatorStore, isCreatorCommand } from './creators.js';
import { createGamingStore, isGamingCommand } from './gaming.js';
import { createAutomationStore, isAutomationCommand } from './automations.js';
import { initialState, addChannel, addCommunity, addMessage, addReply, togglePin, parseThemeManifest, parseBotManifest } from '../web/core.js';

export function createStore(path = ':memory:') {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS meta (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS communities (id TEXT PRIMARY KEY, name TEXT NOT NULL, position INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS channels (id TEXT PRIMARY KEY, community TEXT NOT NULL REFERENCES communities(id), name TEXT NOT NULL, kind TEXT NOT NULL, position INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, channel TEXT NOT NULL REFERENCES channels(id), author TEXT NOT NULL, author_id TEXT, text TEXT NOT NULL, time TEXT NOT NULL, reply_to TEXT, pinned INTEGER NOT NULL, position INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS reactions (message TEXT NOT NULL REFERENCES messages(id), actor TEXT NOT NULL, PRIMARY KEY(message, actor));
    CREATE TABLE IF NOT EXISTS attachments (id TEXT PRIMARY KEY, name TEXT NOT NULL, mime TEXT NOT NULL, content BLOB NOT NULL, message_id TEXT);
    CREATE TABLE IF NOT EXISTS themes (id TEXT PRIMARY KEY, manifest TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bots (id TEXT PRIMARY KEY, manifest TEXT NOT NULL, installed INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS music_state (id INTEGER PRIMARY KEY, state TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS messages_channel_position ON messages(channel, position);
    PRAGMA user_version = 8;
  `);
  function write(s, revision) {
    db.exec('BEGIN');
    try {
      db.exec('DELETE FROM reactions; DELETE FROM messages; DELETE FROM channels; DELETE FROM communities; DELETE FROM meta; DELETE FROM themes; DELETE FROM bots;');
      if (s.music) db.prepare('INSERT OR REPLACE INTO music_state VALUES (1, ?)').run(JSON.stringify(s.music));
      const bot=db.prepare('INSERT INTO bots VALUES (?, ?, ?)');
      for(const item of s.bots || []) bot.run(item.id,JSON.stringify(item),Number((s.installedBots || []).includes(item.id)));
      const theme=db.prepare('INSERT INTO themes VALUES (?, ?)');
      for(const item of s.themes || []) theme.run(item.id,JSON.stringify(item));
      const community = db.prepare('INSERT INTO communities VALUES (?, ?, ?)');
      const channel = db.prepare('INSERT INTO channels VALUES (?, ?, ?, ?, ?)');
      const message = db.prepare('INSERT INTO messages VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
      const reaction = db.prepare('INSERT INTO reactions VALUES (?, ?)');
      s.communities.forEach((c,i)=>community.run(c.id,c.name,i));
      s.channels.forEach((c,i)=>channel.run(c.id,c.community || 'home',c.name,c.kind,i));
      s.messages.forEach((m,i)=>message.run(m.id,m.channel,m.author,m.authorId || null,m.text,m.time,m.replyTo || null,Number(!!m.pinned),i));
      const link=db.prepare('UPDATE attachments SET message_id=? WHERE id=?');
      for (const m of s.messages) for (const a of m.attachments || []) link.run(m.id,a.id);
      db.exec('DELETE FROM attachments WHERE message_id IS NOT NULL AND message_id NOT IN (SELECT id FROM messages)');
      for (const [id,actors] of Object.entries(s.reactions)) for (const actor of actors) reaction.run(id,actor);
      db.prepare('INSERT INTO meta VALUES (1, ?)').run(revision);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
  const advanced=createAdvancedStore(db), mini=createMiniStore(db), creators=createCreatorStore(db), gaming=createGamingStore(db), automations=createAutomationStore(db);
  if (!db.prepare('SELECT revision FROM meta WHERE id=1').get()) write(initialState(),0);
  const seedTheme=db.prepare('INSERT OR IGNORE INTO themes VALUES (?, ?)');
  for(const theme of initialState().themes) seedTheme.run(theme.id,JSON.stringify(theme));
  function read() {
    const revision = db.prepare('SELECT revision FROM meta WHERE id=1').get().revision;
    const communities = db.prepare('SELECT id,name FROM communities ORDER BY position').all();
    const channels = db.prepare('SELECT id,community,name,kind FROM channels ORDER BY position').all();
    const messages = db.prepare('SELECT id,channel,author,author_id,text,time,reply_to,pinned FROM messages ORDER BY position').all().map(m=>({
      id:m.id,channel:m.channel,author:m.author,text:m.text,time:m.time,
      ...(m.author_id ? {authorId:m.author_id} : {}), ...(m.reply_to ? {replyTo:m.reply_to} : {}), ...(m.pinned ? {pinned:true} : {})
    }));
    const byId=new Map(messages.map(m=>[m.id,m]));
    for (const a of db.prepare('SELECT id,name,mime,length(content) AS size,message_id FROM attachments WHERE message_id IS NOT NULL').all()) {
      const m=byId.get(a.message_id);
      if(m) (m.attachments ||= []).push({id:a.id,name:a.name,mime:a.mime,size:a.size});
    }
    const reactions = {};
    for (const row of db.prepare('SELECT message,actor FROM reactions').all()) (reactions[row.message] ||= []).push(row.actor);
    const themes=db.prepare('SELECT manifest FROM themes ORDER BY rowid').all().map(row=>JSON.parse(row.manifest));
    const botRows=db.prepare('SELECT id,manifest,installed FROM bots ORDER BY rowid').all();
    const bots=botRows.map(row=>JSON.parse(row.manifest)), installedBots=botRows.filter(row=>row.installed).map(row=>row.id);
    const musicRow=db.prepare('SELECT state FROM music_state WHERE id=1').get();
    const music=musicRow ? JSON.parse(musicRow.state) : emptyMusic();
    return { revision, data:{communities,channels,messages,reactions,themes,bots,installedBots,music,advanced:{...advanced.read(),miniApps:mini.read(),creators:creators.read(),gaming:gaming.read(),automations:automations.read()}} };
  }
  function apply(command) {
    const { revision, data } = read();
    if(command.type==='message' && command.clientMessageId) {
      if(typeof command.clientMessageId!=='string' || !/^[a-zA-Z0-9-]{16,80}$/.test(command.clientMessageId))
        throw new Error('Invalid message identifier.');
      if(data.messages.some(m=>m.id===command.clientMessageId))return {revision,data};
    }
    if(isAutomationCommand(command.type)){automations.apply(command,data.channels);return read();}
    if(isGamingCommand(command.type)){gaming.apply(command);return read();}
    if(isCreatorCommand(command.type)){creators.apply(command);return read();}
    if(isMiniCommand(command.type)){mini.apply(command);return read();}
    if(isAdvancedCommand(command.type)){advanced.apply(command,data.communities);return read();}
    const s = { ...data, active:command.channel, community:command.community || 'home' };
    let next = s;
    let selection;
    switch (command.type) {
      case 'music-add':
      case 'music-play':
      case 'music-pause':
      case 'music-next':
      case 'music-remove': {
        const findAudio=id=>{
          const a=db.prepare('SELECT id,name,mime FROM attachments WHERE id=? AND message_id IS NOT NULL').get(String(id));
          return a && a.mime.startsWith('audio/') ? {id:a.id,name:a.name} : null;
        };
        next={...s,music:updateMusic(s.music,command,findAudio)};break;
      }
      case 'theme-publish': {
        const theme=parseThemeManifest({...command.manifest,author:command.name});
        next={...s,themes:[...s.themes.filter(t=>t.id!==theme.id),theme]};
        break;
      }
      case 'bot-publish': {
        const bot=parseBotManifest({...command.manifest,author:command.name});
        next={...s,bots:[...s.bots.filter(b=>b.id!==bot.id),bot]};break;
      }
      case 'bot-install':
      case 'bot-remove': {
        if(!s.bots.some(b=>b.id===command.id))throw new Error('Bot not found.');
        const ids=s.installedBots.filter(id=>id!==command.id);
        if(command.type==='bot-install') {
          const bot=s.bots.find(b=>b.id===command.id);
          if(s.bots.some(b=>ids.includes(b.id) && b.trigger===bot.trigger)) throw new Error('That command is already installed.');
          ids.push(command.id);
        }
        next={...s,installedBots:ids};break;
      }
      case 'community':
        next = addCommunity(s, String(command.name || ''));
        selection = { community:next.community, channel:next.active }; break;
      case 'channel':
        if (!s.communities.some(c=>c.id===s.community)) throw new Error('Community not found.');
        next = addChannel(s,String(command.name || ''),command.kind);
        selection = { community:next.community, channel:next.active }; break;
      case 'message':
      case 'reply': {
        const attachments=(Array.isArray(command.attachments) ? command.attachments : []).map(id=>{
          const a=db.prepare('SELECT id,name,mime,length(content) AS size FROM attachments WHERE id=? AND message_id IS NULL').get(id);
          if(!a) throw new Error('Attachment not found.');
          return a;
        });
        next = command.type==='reply' ? addReply(s,command.parent,String(command.text || '')) : addMessage(s,String(command.text || ''),attachments);
        if(command.type==='reply' && attachments.length) next.messages.at(-1).attachments=attachments;
        const m = next.messages.at(-1);
        if(command.type==='message' && command.clientMessageId)m.id=command.clientMessageId;
        m.author = String(command.name || 'Guest').trim().slice(0,40) || 'Guest';
        m.authorId = String(command.actor || 'guest').slice(0,80);
        if(command.type==='message') {
          const assistant=m.text.trim().toLowerCase();
          if(assistant==='/assistant' || assistant.startsWith('/assistant ')) {
            const topic=assistant.slice('/assistant'.length).trim();
            const reply=topic==='channels'
              ? 'Channels: '+s.channels.filter(c=>c.community===s.community).map(c=>'#'+c.name).join(', ')
              : topic==='music'
                ? 'Open Music bot to add shared audio. Use /music play, /music pause or /music next in the browser.'
                : 'NEXUS assistant commands: /assistant channels, /assistant music, /assistant help.';
            next={...next,messages:[...next.messages,{id:randomUUID(),channel:s.active,
              author:'NEXUS Assistant',text:reply,time:new Date().toISOString()}]};
            break;
          }
          if(!m.text.trim().startsWith('/')) {
            const matches=automations.match(m);
            if(matches.length)next={...next,messages:[...next.messages,...matches.map(rule=>({
              id:randomUUID(),channel:m.channel,author:rule.name,text:rule.response,time:new Date().toISOString(),replyTo:m.id
            }))]};
          }
          const bot=s.bots.find(b=>s.installedBots.includes(b.id) && m.text.split(/\s/)[0]===b.trigger);
          if(bot) {
            next={...next,messages:[...next.messages,{id:randomUUID(),channel:s.active,author:bot.name,
              text:bot.response,time:new Date().toISOString()}]};
          }
        }
        break;
      }
      case 'pin':
        if (!s.messages.some(m=>m.id===command.id)) throw new Error('Message not found.');
        next = togglePin(s,command.id); break;
      case 'reaction': {
        if (!s.messages.some(m=>m.id===command.id)) throw new Error('Message not found.');
        const actor=String(command.actor || 'guest').slice(0,80), actors=s.reactions[command.id] || [];
        next = { ...s, reactions:{ ...s.reactions, [command.id]:actors.includes(actor) ? actors.filter(a=>a!==actor) : [...actors,actor] } };
        break;
      }
      case 'edit': {
        const text=String(command.text || '').trim();
        if (!text || text.length>4000 || !s.messages.some(m=>m.id===command.id)) throw new Error('Invalid message.');
        next = { ...s, messages:s.messages.map(m=>m.id===command.id ? {...m,text} : m) }; break;
      }
      case 'delete':
        next = { ...s, messages:s.messages.filter(m=>m.id!==command.id), reactions:{...s.reactions} };
        delete next.reactions[command.id]; break;
      default: throw new Error('Unknown operation.');
    }
    write(next,revision+1);
    return { ...read(), ...(selection ? { selection } : {}) };
  }
  function upload({name,mime,content}) {
    const bytes=Buffer.from(String(content || ''),'base64');
    if(!name || !bytes.length || bytes.length>5*1024*1024) throw new Error('Choose a file up to 5 MB.');
    const id=randomUUID(), filename=String(name).slice(0,200), type=String(mime || 'application/octet-stream').slice(0,100);
    db.prepare('INSERT INTO attachments VALUES (?, ?, ?, ?, NULL)').run(id,filename,type,bytes);
    return {id,name:filename,mime:type,size:bytes.length};
  }
  function attachment(id) { return db.prepare('SELECT name,mime,content FROM attachments WHERE id=? AND (message_id IS NOT NULL OR id IN (SELECT attachment FROM drive_files))').get(id); }
  return { read, apply, upload, attachment, db, close:()=>db.close() };
}
