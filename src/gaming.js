const TYPES=new Set(['gaming-profile','gaming-achievement']);
export const isGamingCommand=type=>TYPES.has(type);
function text(value,max,label,optional=false) {
  if(typeof value!=='string' || value.trim().length>max || (!optional && !value.trim()))
    throw new Error(label+' must contain '+(optional?'0':'1')+'–'+max+' characters.');
  return value.trim();
}
export function createGamingStore(db) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS gaming_profiles (name TEXT PRIMARY KEY, handle TEXT NOT NULL, games TEXT NOT NULL);'+
    'CREATE TABLE IF NOT EXISTS gaming_achievements (name TEXT NOT NULL, game TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(name,game,title));'
  );
  function read() {
    return {
      profiles:db.prepare('SELECT name,handle,games FROM gaming_profiles ORDER BY name').all()
        .map(p=>({...p,games:JSON.parse(p.games)})),
      achievements:db.prepare('SELECT name,game,title,description,created_at AS createdAt FROM gaming_achievements ORDER BY created_at DESC').all()
    };
  }
  function apply(command) {
    const name=text(command.name,40,'Name');
    let statement;
    if(command.type==='gaming-profile') {
      const handle=text(command.handle,40,'Gaming handle');
      if(!Array.isArray(command.games) || command.games.length>30)throw new Error('Choose up to 30 games.');
      const games=[...new Set(command.games.map(g=>text(g,80,'Game')))];
      statement=()=>db.prepare('INSERT OR REPLACE INTO gaming_profiles VALUES (?, ?, ?)').run(name,handle,JSON.stringify(games));
    } else if(command.type==='gaming-achievement') {
      const game=text(command.game,80,'Game'),title=text(command.title,100,'Achievement'),
        description=text(command.description || '',500,'Description',true);
      if(!db.prepare('SELECT name FROM gaming_profiles WHERE name=?').get(name))throw new Error('Create a gaming profile first.');
      statement=()=>db.prepare('INSERT OR REPLACE INTO gaming_achievements VALUES (?, ?, ?, ?, ?)').run(name,game,title,description,Date.now());
    } else throw new Error('Unknown gaming operation.');
    db.exec('BEGIN');
    try {statement();db.exec('UPDATE meta SET revision=revision+1 WHERE id=1; COMMIT');}
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  return {read,apply};
}