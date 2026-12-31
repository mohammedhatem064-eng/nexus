import { backup, DatabaseSync } from 'node:sqlite';
import { mkdirSync, existsSync, readdirSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';

export function createOperations(db, database) {
  const started=Date.now(), metrics={requests:0,errors:0,totalMs:0,maxMs:0};
  let lastBackup=null, pending=null, timer=null;
  const persistent=database!==':memory:';
  function observe(res) {
    const start=performance.now();
    res.once('finish',()=>{
      const elapsed=performance.now()-start;
      metrics.requests++;if(res.statusCode>=500)metrics.errors++;
      metrics.totalMs+=elapsed;metrics.maxMs=Math.max(metrics.maxMs,elapsed);
    });
  }
  function status() {
    const memory=process.memoryUsage();
    return {startedAt:started,uptimeSeconds:Math.floor((Date.now()-started)/1000),
      requests:metrics.requests,serverErrors:metrics.errors,
      averageMs:metrics.requests?Math.round(metrics.totalMs/metrics.requests):0,
      maxMs:Math.round(metrics.maxMs),memoryMiB:Math.round(memory.rss/1048576),
      backupsAvailable:persistent,lastBackup};
  }
  async function runBackup() {
    if(!persistent)throw new Error('Backups require a file database.');
    if(pending)return pending;
    pending=(async()=>{
      const folder=join(dirname(database),'backups');mkdirSync(folder,{recursive:true});
      const stamp=new Date().toISOString().replace(/[:.]/g,'-');
      const target=join(folder,'workspace-'+stamp+'.sqlite'), temporary=target+'.pending';
      await backup(db,temporary);
      const copy=new DatabaseSync(temporary,{readOnly:true});
      let revision;
      try {
        const check=copy.prepare('PRAGMA quick_check').all();
        if(check.length!==1 || check[0].quick_check!=='ok')throw new Error('Backup verification failed.');
        revision=copy.prepare('SELECT revision FROM meta WHERE id=1').get()?.revision;
        if(!Number.isInteger(revision))throw new Error('Backup has no workspace revision.');
      } finally {copy.close();}
      renameSync(temporary,target);
      lastBackup={time:Date.now(),revision,file:target,verified:true};return lastBackup;
    })();
    try{return await pending;}catch(error){lastBackup={time:Date.now(),verified:false,error:error.message};throw error;}
    finally{pending=null;}
  }
  function schedule() {
    if(!persistent || timer)return;
    const tick=()=>{
      const folder=join(dirname(database),'backups'), today=new Date().toISOString().slice(0,10);
      if(existsSync(folder) && readdirSync(folder).some(f=>f.startsWith('workspace-'+today) && f.endsWith('.sqlite')))return;
      runBackup().catch(()=>{});
    };
    timer=setInterval(tick,3600000);timer.unref();
    const first=setTimeout(tick,60000);first.unref();
    stopFirst=()=>clearTimeout(first);
  }
  let stopFirst=()=>{};
  async function stop() {
    if(timer)clearInterval(timer);stopFirst();
    if(pending)try{await pending;}catch{}
  }
  return {observe,status,runBackup,schedule,stop};
}