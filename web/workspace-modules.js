const KEY='nexus.web.modules.preview.v1';
const catalog={
 social:{title:'Social space',ar:'المساحة الاجتماعية',desc:'A starter feed for posts, comments and creator profiles.',items:['Feed layout','Post composer','Profile cards','Community guidelines']},
 video:{title:'Video hub',ar:'مركز الفيديو',desc:'A starter library for channels, playlists and video discovery.',items:['Discover page','Channel pages','Watch-later list','Creator workspace']},
 mail:{title:'Unified mail',ar:'البريد الموحد',desc:'A mail-style workspace shell. Real email requires a connected provider.',items:['Inbox and folders','Draft composer','Labels and filters','Provider connection (not configured)']},
 tasks:{title:'Tasks and projects',ar:'المهام والمشروعات',desc:'A lightweight planning board for personal and team work.',items:['To do','In progress','Done','Project overview']},
 calendar:{title:'Calendar',ar:'التقويم',desc:'A calendar workspace concept for events and meetings.',items:['Month view','Upcoming events','Meeting agenda','Invitations']},
 notes:{title:'Notes and documents',ar:'الملاحظات والمستندات',desc:'A starter knowledge space for notes and documents.',items:['Quick notes','Document library','Shared pages','Collections']},
 whiteboard:{title:'Team whiteboard',ar:'السبورة المشتركة',desc:'A collaborative canvas concept for ideas and diagrams.',items:['Canvas area','Sticky notes','Connectors','Export board']}
};
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function button(label,fn){const b=el('button','tool',label);b.type='button';b.addEventListener('click',fn);return b;}
export function renderWorkspaceModule(root,key,{language='en'}={}){
 const item=catalog[key];if(!item)return;
 const ar=language==='ar',tr=(en,arabic)=>ar?arabic:en;
 const card=el('section','card');card.append(el('h2','',tr(item.title,item.ar)),el('p','sub',tr(item.desc,item.desc)));
 const notice=el('p','studio-notice',tr('Initial web UI only. No server persistence, external provider, real-time collaboration or production workflow is connected yet.','واجهة ويب أولية فقط. لا يوجد حفظ على الخادم أو ربط بمزود خارجي أو تعاون لحظي أو سير عمل إنتاجي حتى الآن.'));
 card.append(notice);
 const grid=el('div','module-preview-grid');
 for(const label of item.items){const tile=el('div','module-preview-tile');tile.append(el('strong','',label),el('p','sub',tr('Interface placeholder','عنصر واجهة مبدئي')));grid.append(tile);}
 card.append(grid);
 const stateKey=KEY+'.'+key;let saved='';try{saved=localStorage.getItem(stateKey)||'';}catch{}
 const draft=el('textarea','module-draft',saved);draft.placeholder=tr('Write a sample note or planning draft…','اكتب ملاحظة أو مسودة تخطيط…');
 const actions=el('div','row');actions.append(button(tr('Save local draft','حفظ مسودة محلية'),()=>{try{localStorage.setItem(stateKey,draft.value);status.textContent=tr('Saved in this browser only.','تم الحفظ في هذا المتصفح فقط.');}catch{status.textContent=tr('Local storage is unavailable.','التخزين المحلي غير متاح.');}}));
 const status=el('span','sub',tr('Preview module','وحدة معاينة'));actions.append(status);
 card.append(el('label','field',tr('Scratchpad','مساحة تدوين')),draft,actions);
 root.append(card);
}
