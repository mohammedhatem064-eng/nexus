const TYPES=new Set(['creator-profile','market-review']);
export const isCreatorCommand=type=>TYPES.has(type);
function nameOf(value) {
  if(typeof value!=='string' || !value.trim() || value.trim().length>40)throw new Error('Name must contain 1–40 characters.');
  return value.trim();
}
export function createCreatorStore(db) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS creator_profiles (name TEXT PRIMARY KEY, bio TEXT NOT NULL, updated_at INTEGER NOT NULL);'+
    'CREATE TABLE IF NOT EXISTS marketplace_reviews (kind TEXT NOT NULL, item_id TEXT NOT NULL, author TEXT NOT NULL, rating INTEGER NOT NULL, body TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(kind,item_id,author));'
  );
  function read() {
    return {
      profiles:db.prepare('SELECT name,bio,updated_at AS updatedAt FROM creator_profiles ORDER BY name').all(),
      reviews:db.prepare('SELECT kind,item_id AS itemId,author,rating,body,updated_at AS updatedAt FROM marketplace_reviews ORDER BY updated_at DESC').all()
    };
  }
  function apply(command) {
    const author=nameOf(command.name), now=Date.now();
    let statement;
    if(command.type==='creator-profile') {
      if(typeof command.bio!=='string' || command.bio.length>500)throw new Error('Bio must be at most 500 characters.');
      statement=()=>db.prepare('INSERT OR REPLACE INTO creator_profiles VALUES (?, ?, ?)').run(author,command.bio.trim(),now);
    } else if(command.type==='market-review') {
      const {kind,rating}=command, itemId=String(command.itemId || '');
      if(!['theme','bot'].includes(kind) || !db.prepare('SELECT id FROM '+(kind==='theme'?'themes':'bots')+' WHERE id=?').get(itemId))
        throw new Error('Marketplace item not found.');
      if(!Number.isInteger(rating) || rating<1 || rating>5 || typeof command.body!=='string' || command.body.length>1000)
        throw new Error('Choose 1–5 stars and a review of at most 1000 characters.');
      statement=()=>db.prepare('INSERT OR REPLACE INTO marketplace_reviews VALUES (?, ?, ?, ?, ?, ?)')
        .run(kind,itemId,author,rating,command.body.trim(),now);
    } else throw new Error('Unknown creator operation.');
    db.exec('BEGIN');
    try {statement();db.exec('UPDATE meta SET revision=revision+1 WHERE id=1; COMMIT');}
    catch(error){db.exec('ROLLBACK');throw error;}
  }
  return {read,apply};
}