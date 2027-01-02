import { initialState, selectCommunity, parseBrandConfig, parseThemeManifest, parseBotManifest, makeId, toggleSavedMessage } from './core.js';
import defaults from './config.js';
import { CallSession, VoiceActivityDetector } from './calls.js';
import { MusicPlayer } from './music.js';
import { createAdvancedUI } from './advanced-ui.js';
import { createMiniUI } from './miniapps-ui.js';
import { createCreatorUI } from './creators-ui.js';
import { createGamingUI } from './gaming-ui.js';
import { createAutomationUI } from './automations-ui.js';
import { createOutbox } from './outbox.js';
import { findMediaLink } from './media-links.js';
import { renderDeveloperStudio, renderAppBuilder } from './superplatform.js';
import { renderWorkspaceModule } from './workspace-modules.js';

const outbox=createOutbox(localStorage);
const key = 'nexus.workspace.v1';
const actorKey = 'nexus.actor.v1';
const actor = localStorage.getItem(actorKey) || makeId();
localStorage.setItem(actorKey,actor);
if (localStorage.getItem(key) && !localStorage.getItem('nexus.shared.v2')) {
  localStorage.setItem('nexus.previous-local.v1',localStorage.getItem(key));
}
let state;
try { state = JSON.parse(localStorage.getItem(key)) || { ...initialState(), ...defaults }; } catch { state = { ...initialState(), ...defaults }; }
state.communities ||= [{ id:'home', name:'NEXUS Studio' }];
state.community ||= 'home';
state.displayName ||= 'Guest ' + actor.slice(0,4);
state.installedThemes ||= [];
state.notifications ||= [];
state.savedMessages ||= [];
state.favoriteParticipants ||= [];
let revision=-1, connected=false;
let page = 'chat', query = '', navOpen = false, pendingFile=null;
let revealMessage=null;
let selectedPerson='';
let call=null, callView=null, callDetector=null;
const music=new MusicPlayer();
const sharedAudio=new Audio();
let sharedEnabled=false, sharedTrack=null;
function syncSharedMusic() {
  const room=state.music, track=room?.queue[0];
  if(!sharedEnabled || !track) {
    sharedAudio.pause();sharedTrack=null;return;
  }
  if(sharedTrack!==track.id) {
    sharedTrack=track.id;
    sharedAudio.src='/api/attachments/'+track.id;
  }
  const position=room.offset+(room.playing && room.startedAt ? Math.max(0,Date.now()-room.startedAt)/1000 : 0);
  if(sharedAudio.readyState>=1 && Math.abs(sharedAudio.currentTime-position)>1.5) {
    try { sharedAudio.currentTime=position; } catch {}
  }
  if(room.playing) sharedAudio.play().catch(()=>{});
  else sharedAudio.pause();
}
sharedAudio.addEventListener('loadedmetadata',syncSharedMusic);
sharedAudio.addEventListener('ended',()=>{
  if(sharedEnabled && state.music?.playing) action('music-next',{startedAt:state.music.startedAt});
});
const app = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const words = {
  en: { workspace:'Workspace', channels:'Text channels', voice:'Voice rooms', members:'Members', online:'Online', settings:'Settings', studio:'Developer Studio', build:'My NEXUS Build', search:'Search', send:'Send', welcome:'Welcome to the workspace', intro:'A shared space for conversations, ideas, and collaboration.', message:'Message', close:'Close', add:'Add channel', chat:'Chat', local:'Local workspace', no:'No messages yet', language:'Language', theme:'Theme' },
  ar: { workspace:'مساحة العمل', channels:'القنوات النصية', voice:'الغرف الصوتية', members:'الأعضاء', online:'متصل', settings:'الإعدادات', studio:'استوديو المطور', build:'بناء NEXUS الخاص بي', search:'بحث', send:'إرسال', welcome:'مرحباً بك في مساحة العمل', intro:'مساحة مشتركة للمحادثات والأفكار والتعاون.', message:'رسالة', close:'إغلاق', add:'إضافة قناة', chat:'الدردشة', local:'مساحة عمل محلية', no:'لا توجد رسائل بعد', language:'اللغة', theme:'المظهر' }
};
Object.assign(words.en,{outbox:'Outbox',automations:'Automations',gaming:'Gaming profiles',miniapps:'Mini apps',drive:'NEXUS Drive',operations:'Operations',assistant:'NEXUS Assistant',moments:'Moments',events:'Events',dna:'NEXUS DNA',os:'NEXUS OS',inbox:'Unified Inbox',market:'Marketplace',notifications:'Notifications',saved:'Saved messages',people:'People'});
Object.assign(words.en,{appbuilder:'App Builder',social:'Social space',video:'Video hub',mail:'Unified mail',tasks:'Tasks',calendar:'Calendar',notes:'Notes',whiteboard:'Whiteboard'});
Object.assign(words.ar,{social:'المساحة الاجتماعية',video:'مركز الفيديو',mail:'البريد الموحد',tasks:'المهام',calendar:'التقويم',notes:'الملاحظات',whiteboard:'السبورة',appbuilder:'منشئ التطبيقات',outbox:'الرسائل المعلقة',automations:'الأتمتة',gaming:'ملفات اللاعبين',miniapps:'التطبيقات المصغرة',drive:'ملفات NEXUS',operations:'التشغيل',assistant:'مساعد NEXUS',moments:'اللحظات',events:'الفعاليات',dna:'إعدادات NEXUS',os:'مساحة NEXUS',inbox:'صندوق الوارد الموحد',market:'سوق الإضافات',notifications:'الإشعارات',saved:'الرسائل المحفوظة',people:'الأشخاص'});
words.en.music='Music bot';words.ar.music='بوت الموسيقى';
words.en.local='Shared workspace';
words.ar.local='مساحة عمل مشتركة';
const t = k => words[state.language]?.[k] || words.en[k] || k;
const arabicUI={
  'Create community':'إنشاء مجتمع','Community name / اسم المجتمع':'اسم المجتمع',
  'Channel name / اسم القناة':'اسم القناة','Create / إنشاء':'إنشاء',
  'Reply':'رد','Pin':'تثبيت','Unpin':'إلغاء التثبيت','Edit':'تعديل','Delete':'حذف',
  'Delete message':'حذف الرسالة','Delete this message?':'حذف هذه الرسالة؟',
  'Edit message':'تعديل الرسالة','Save':'حفظ','Reply to message':'الرد على الرسالة',
  'Toggle reaction':'تبديل التفاعل','Attach file':'إرفاق ملف','Join voice call':'الانضمام لمكالمة صوتية',
  'Join video call':'الانضمام لمكالمة مرئية','Join voice room':'الانضمام للغرفة الصوتية',
  'Mute':'كتم','Unmute':'إلغاء الكتم','Camera':'الكاميرا','Share screen':'مشاركة الشاشة',
  'Stop sharing':'إيقاف المشاركة','Leave':'مغادرة','Close':'إغلاق','Remove':'إزالة',
  'Install':'تثبيت','Apply':'تطبيق','Export':'تصدير','Publish':'نشر',
  'Export JSON':'تصدير JSON','Import JSON':'استيراد JSON',
  'Create theme':'إنشاء مظهر','Create bot':'إنشاء بوت','Theme editor':'محرر المظهر','Bot editor':'محرر البوت',
  'Theme name':'اسم المظهر','Version':'الإصدار','Accent':'اللون','Mode':'النمط',
  'Dark':'داكن','Light':'فاتح','Description':'الوصف','Bot name':'اسم البوت','Command':'الأمر','Response':'الرد',
  'Workspace name':'اسم مساحة العمل','Display name':'الاسم المعروض',
  'Export configuration':'تصدير الإعدادات','Import configuration':'استيراد الإعدادات',
  'Configuration':'الإعدادات','Workspace modules':'وحدات مساحة العمل',
  'Messaging':'المراسلة','Themes':'المظاهر','Theme packages':'حزم المظاهر',
  'Plugin runtime':'تشغيل الإضافات','External connectors':'الربط الخارجي',
  'Available':'متاح','Planned':'مخطط','Marketplace':'سوق الإضافات','Theme Marketplace':'سوق المظاهر',
  'Mark all read':'تحديد الكل كمقروء','Read':'مقروء','Unread':'غير مقروء','Open conversation':'فتح المحادثة',
  'Previous local workspace':'مساحة العمل المحلية السابقة','Download backup':'تنزيل النسخة الاحتياطية',
  'Search extensions':'البحث في الإضافات','Search':'بحث','Pinned':'مثبت',
  'Replies and mentions will appear here.':'ستظهر الردود والإشارات هنا.',
  'Workspace theme marketplace. Themes change appearance only.':'سوق مظاهر مساحة العمل.',
  'Workspace marketplace for themes and command bots.':'سوق مظاهر وبوتات مساحة العمل.',
  'Recent activity across this NEXUS workspace. External connectors are not connected.':'آخر نشاط في مساحة العمل. خدمات الربط الخارجية غير متصلة.',
  'Local edition modules and their current status.':'وحدات النسخة المحلية وحالتها الحالية.',
  'Customize this local workspace branding. Export the configuration to reuse it.':'خصص هوية مساحة العمل وصدّر الإعدادات لإعادة استخدامها.',
  'Enter a name, version, accent and theme mode.':'أدخل الاسم والإصدار واللون ونمط المظهر.',
  'Enter a name, version, slash command and response.':'أدخل الاسم والإصدار والأمر والرد.',
  'Join this room to talk with other participants.':'انضم إلى الغرفة للتحدث مع المشاركين.',
  'Workspace participant':'مشارك في مساحة العمل','You':'أنت',
  'Enter ↵ · Shift + Enter for a new line':'إدخال للإرسال · Shift + Enter لسطر جديد',
  'Your earlier browser-only workspace is preserved as a JSON download.':'يمكنك تنزيل مساحة العمل السابقة من المتصفح بصيغة JSON.',
  'Call':'مكالمة','Participant':'مشارك',
  'Save message':'حفظ الرسالة','Remove saved message':'إزالة الرسالة المحفوظة',
  'No saved messages yet.':'لا توجد رسائل محفوظة بعد.',
  'Shared workspace':'مساحة عمل مشتركة','Connecting…':'جارٍ الاتصال…',
  'Save / حفظ':'حفظ','Attachment':'مرفق','Workspace':'مساحة العمل','Bot':'بوت',
  'Unable to connect to the workspace server.':'تعذر الاتصال بخادم مساحة العمل.',
  'Choose a file up to 5 MB.':'اختر ملفاً حتى 5 ميجابايت.',
  'Upload failed.':'فشل رفع الملف.','Unable to read file.':'تعذرت قراءة الملف.',
  'Favorite':'إضافة للمفضلة','Remove favorite':'إزالة من المفضلة',
  'Search people':'البحث عن أشخاص','No matching people.':'لا يوجد أشخاص مطابقون.',
  'Recent messages':'الرسائل الأخيرة',
  'Add audio files':'إضافة ملفات صوتية','Workspace audio':'صوتيات مساحة العمل',
  'Accent color':'لون الواجهة','Violet':'بنفسجي','Blue':'أزرق','Teal':'فيروزي','Green':'أخضر',
  'Orange':'برتقالي','Rose':'وردي','Current color':'اللون الحالي',
  'Corner style':'شكل الزوايا','Square':'مربّع','Soft':'ناعم','Round':'دائري',
  'Motion':'الحركة','Off':'بدون حركة','Subtle':'هادئة','Lively':'حيوية',
  'Import a site style':'استيراد طابع موقع','Public HTTPS URL':'رابط HTTPS عام',
  'Analyze website':'حلّل الموقع','Analyzing…':'جارٍ تحليل الموقع…',
  'The importer reads public colors and style hints only.':'نستورد الألوان وملامح التنسيق العامة فقط.',
  'Site style loaded. Adjust it in the preview, then publish.':'تم تحميل طابع الموقع. عدّله في المعاينة ثم انشره.',
  'Open Spotify player':'افتح مشغل Spotify',
  'Connected':'متصل','Connecting':'جارٍ الاتصال','Call ended':'انتهت المكالمة','Speaking':'يتحدث','Mic on':'الميكروفون مفتوح','Muted':'مكتوم','Call controls':'عناصر التحكم بالمكالمة',
  'Queue':'قائمة التشغيل','Play':'تشغيل','Pause':'إيقاف مؤقت','Next':'التالي',
  'Loop queue':'تكرار القائمة','No tracks queued.':'لا توجد مقاطع في القائمة.',
  'Local playback. Add your own audio files or audio shared in the workspace.':'تشغيل محلي. أضف ملفاتك الصوتية أو الصوتيات المشتركة في مساحة العمل.',
  'Music commands: /music, /music play, /music pause, /music next':'أوامر الموسيقى: /music و /music play و /music pause و /music next',
  'Shared queue':'قائمة التشغيل المشتركة','Enable listening':'تفعيل الاستماع','Stop listening':'إيقاف الاستماع',
  'Add to shared queue':'إضافة للقائمة المشتركة','Add to local queue':'إضافة للقائمة المحلية',
  'NEXUS Assistant':'مساعد NEXUS','Assistant commands':'أوامر المساعد',
  'Type /assistant help, /assistant channels or /assistant music in a text channel.':'اكتب /assistant help أو /assistant channels أو /assistant music في قناة نصية.',
};
const ui = value => state.language==='ar' ? arabicUI[value] || value : value;
function save() { localStorage.setItem(key, JSON.stringify(state)); }
function receive(result) {
  if (result.revision < revision) return;
  if(connected && result.revision>revision) {
    const known=new Set(state.messages.map(m=>m.id));
    for(const m of result.data.messages) {
      if(known.has(m.id) || m.authorId===actor)continue;
      const parent=result.data.messages.find(x=>x.id===m.replyTo);
      if(parent?.authorId===actor || m.text.includes('@'+state.displayName)) {
        state.notifications.unshift({id:m.id,read:false});
      }
    }
    state.notifications=state.notifications.slice(0,500);
  }
  revision=result.revision;
  const old=state, data=result.data;
  state={...old,...data};
  if(data.advanced && data.advanced.configRevision!=='baseline' &&
    old.appliedDnaRevision!==data.advanced.configRevision) {
    const c=data.advanced.config;
    state.brand=c.branding.name;state.language=c.branding.language;
    state.theme=c.theme.mode;state.accent=c.theme.accent;
    state.themeTokens={...defaultThemeTokens(c.theme.mode),...c.theme};
    state.appliedDnaRevision=data.advanced.configRevision;
  }
  advancedUI.refresh();
  syncSharedMusic();
  const selected=result.selection;
  if (selected) { state.community=selected.community;state.active=selected.channel; }
  if (!data.communities.some(c=>c.id===state.community)) state.community='home';
  if (!data.channels.some(c=>c.id===state.active && c.community===state.community)) {
    const first=data.channels.find(c=>c.community===state.community && c.kind==='text');
    state.active=first?.id || data.channels[0]?.id;
  }
  connected=true;
  localStorage.setItem('nexus.shared.v2','1');save();
}
async function refresh() {
  const response=await fetch('/api/workspace');
  if (!response.ok) throw new Error('Unable to load workspace.');
  const result=await response.json();
  if (result.revision > revision || !connected) { receive(result);if(['chat','inbox','saved','people','person','notifications','music','moments','events','drive'].includes(page) ||
      (page==='miniapps' && !document.activeElement?.matches('input,textarea,select'))) render(); }
}
let flushingOutbox=false;
async function flushOutbox() {
  if(flushingOutbox || !outbox.read().some(x=>!x.error))return;
  flushingOutbox=true;let changed=false;
  try {
    for(const item of outbox.read()) {
      if(item.error)continue;
      try {await command('message',item);outbox.remove(item.clientMessageId);changed=true;}
      catch(ex) {
        if(ex.status){outbox.fail(item.clientMessageId,ex.message);changed=true;continue;}
        break;
      }
    }
  } finally {flushingOutbox=false;if(changed && ['outbox','chat'].includes(page))render();}
}
function renderOutbox(panel) {
  const items=outbox.read();
  panel.append(el('p','sub',state.language==='ar'?'الرسائل النصية المعلقة تُرسل عند عودة الاتصال.':'Pending text messages are sent when the connection returns.'));
  if(!items.length)panel.append(el('p','sub',state.language==='ar'?'لا توجد رسائل معلقة.':'No pending messages.'));
  for(const item of items) {
    const card=el('div','card'),row=el('div','row');
    card.append(el('strong','','#'+(state.channels.find(c=>c.id===item.channel)?.name || item.channel)),
      el('p','text',item.text),el('p','sub',item.error || (state.language==='ar'?'في انتظار الإرسال':'Waiting to send')));
    row.append(btn(state.language==='ar'?'إعادة المحاولة':'Retry','tool',()=>{outbox.retry(item.clientMessageId);render();flushOutbox();}),
      btn(state.language==='ar'?'إزالة':'Remove','tool',()=>{
        if(confirm(state.language==='ar'?'إزالة الرسالة المعلقة؟':'Remove this pending message?')){outbox.remove(item.clientMessageId);render();}
      }));card.append(row);panel.append(card);
  }
  panel.append(btn(state.language==='ar'?'إرسال المعلق':'Send pending','primary',()=>flushOutbox()));
}
async function command(type, fields={}) {
  const response=await fetch('/api/commands',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({type,channel:state.active,community:state.community,actor,name:state.displayName,...fields})});
  const result=await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error || 'Unable to save changes.'),{status:response.status});
  receive(result);
}
function notify(error) {
  const notice=el('div','notice',error.message || String(error));
  document.body.append(notice);setTimeout(()=>notice.remove(),4500);
}
async function action(type, fields) {
  try { await command(type,fields);render(); } catch(error) { notify(error); }
}
function el(tag, cls, content) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (content !== undefined) n.textContent = content;
  return n;
}
function btn(label, cls, fn, title) {
  const n = el('button', cls, ui(label)); n.type = 'button';
  if (title) { n.title = ui(title); n.setAttribute('aria-label', ui(title)); }
  n.onclick = fn; return n;
}
function go(p) { page = p; query = ''; navOpen = false; render(); }
music.changed=()=>{if(page==='music')render();};
function musicCommand(text) {
  const command=text.trim().toLowerCase();
  if(!/^\/music(?:\s|$)/.test(command))return false;
  const action=command.slice(6).trim();
  if(state.music?.queue.length && ['play','pause','next'].includes(action))actionMusic('music-'+action);
  else if(action==='play')music.play();
  else if(action==='pause')music.audio.pause();
  else if(action==='next')music.next();
  go('music');
  if(action && !['play','pause','next'].includes(action))notify(new Error(ui('Music commands: /music, /music play, /music pause, /music next')));
  return true;
}
function actionMusic(type,fields={}) { return action(type,fields); }
function openMessage(m,c) {
  state.community=c.community || 'home';state.active=c.id;revealMessage=m.id;save();go('chat');
}
function peopleMessages(name) { selectedPerson=name;go('person'); }
function avatar(name, small = false) {
  const colors = { 'Maya Chen':'#8463c3', 'Ethan Brooks':'#397d9d', 'Amira Hassan':'#a66557', You:'#5867b2' };
  const a = el('div', 'avatar' + (small ? ' small' : ''), name.split(' ').map(s => s[0]).slice(0,2).join(''));
  a.style.background = colors[name] || '#65768d'; return a;
}
function section(label, action) {
  const n = el('div','section',label);
  if (action) n.append(btn('+','',action,t('add')));
  return n;
}
function modal(title, body) {
  dialog.oncancel=null;
  dialog.replaceChildren(el('h2','',ui(title)),body,btn(t('close'),'tool',()=>dialog.close()));
  dialog.showModal();
}
function field(label, input) { const f = el('label','field',ui(label)); f.append(input); return f; }
function input(value = '') { const n = el('input'); n.value = value; return n; }
function select(options, value) {
  const n = el('select');
  for (const [v,label] of options) { const o = el('option','',ui(label)); o.value = v; n.append(o); }
  n.value = value; return n;
}
const themeColors = [
  ['Violet','#8274f5'],['Blue','#3b82f6'],['Teal','#14b8a6'],
  ['Green','#22a06b'],['Orange','#f08c46'],['Rose','#e85d9e']
];
function themeColorPicker(value, onChange) {
  const root=el('div','theme-colors'), buttons=[];
  const known=themeColors.some(([,hex])=>hex.toLowerCase()===String(value).toLowerCase());
  const options=known?themeColors:[['Current color',value],...themeColors];
  let selected=value;
  const update=next=>{
    if(!buttons.some(([hex])=>hex.toLowerCase()===String(next).toLowerCase())) {
      const button=btn('Current color','theme-color-choice',()=>update(next),'Current color');
      button.style.setProperty('--swatch',next);
      root.prepend(button);buttons.unshift([next,button]);
    }
    selected=next;
    for(const [hex,button] of buttons) {
      const active=hex.toLowerCase()===String(next).toLowerCase();
      button.setAttribute('aria-pressed',String(active));
      button.classList.toggle('selected',active);
    }
    onChange(next);
  };
  for(const [name,hex] of options) {
    const button=btn(name,'theme-color-choice',()=>update(hex),name);
    button.style.setProperty('--swatch',hex);
    button.setAttribute('aria-pressed',String(hex.toLowerCase()===String(selected).toLowerCase()));
    if(hex.toLowerCase()===String(selected).toLowerCase())button.classList.add('selected');
    buttons.push([hex,button]);root.append(button);
  }
  return {element:root,get value(){return selected;},setValue:update};
}
function defaultThemeTokens(mode) {
  return mode==='dark'
    ? {background:'#11131b',panel:'#191c27',bubble:'#222633',border:'#2c303e',shape:'soft',motion:'subtle'}
    : {background:'#f5f6fb',panel:'#ffffff',bubble:'#e9eaf5',border:'#d8dbe8',shape:'soft',motion:'subtle'};
}
function applyTheme(theme) {
  state.theme=theme.mode;state.accent=theme.accent;
  state.themeTokens={...defaultThemeTokens(theme.mode),...theme};
  save();render();
}
function channelDialog(kind) {
  const form = el('form'), name = input(), error = el('p','error');
  name.required = true; name.maxLength = 40;
  form.append(field('Channel name / اسم القناة',name),error,btn('Create / إنشاء','primary',()=>form.requestSubmit()));
  form.onsubmit = async e => {
    e.preventDefault();
    try { await command('channel',{name:name.value,kind}); dialog.close(); go('chat'); }
    catch (err) { error.textContent = err.message; }
  };
  modal(t('add'),form); name.focus();
}
function communityDialog() {
  const form=el('form'), name=input(), error=el('p','error');
  name.required=true; name.maxLength=40;
  form.append(field('Community name / اسم المجتمع',name),error,btn('Create / إنشاء','primary',()=>form.requestSubmit()));
  form.onsubmit=async e=>{
    e.preventDefault();
    try { await command('community',{name:name.value}); dialog.close(); go('chat'); }
    catch(ex) { error.textContent=ex.message; }
  };
  modal('Create community',form); name.focus();
}
function render() {
  const draft=document.querySelector('.composer textarea')?.value || '';
  const focused=document.activeElement?.matches('.composer textarea');
  const caret=focused ? document.activeElement.selectionStart : 0;
  const previousFeed=document.querySelector('.feed');
  const sameChannel=previousFeed?.dataset.channel===state.active && page==='chat';
  const atBottom=previousFeed ? previousFeed.scrollHeight-previousFeed.scrollTop-previousFeed.clientHeight<48 : true;
  const previousScroll=previousFeed?.scrollTop || 0;
  document.documentElement.lang = state.language;
  document.documentElement.dir = state.language === 'ar' ? 'rtl' : 'ltr';
  document.body.className = state.theme === 'light' ? 'light' : '';
  document.documentElement.style.setProperty('--accent',state.accent);
  const tokens=state.themeTokens || {};
  for(const [key,property] of [['background','--bg'],['panel','--panel'],['bubble','--bubble'],['border','--line']]) {
    if(/^#[0-9a-f]{6}$/i.test(tokens[key] || '')) {
      document.documentElement.style.setProperty(property,tokens[key]);document.body.style.setProperty(property,tokens[key]);
    } else {document.documentElement.style.removeProperty(property);document.body.style.removeProperty(property);}
  }
  document.documentElement.dataset.shape=['square','soft','round'].includes(tokens.shape)?tokens.shape:'soft';
  document.documentElement.dataset.motion=['off','subtle','lively'].includes(tokens.motion)?tokens.motion:'subtle';
  const shell = el('div','shell'), rail = el('aside','rail'), side = el('aside','side' + (navOpen ? ' open' : ''));
  rail.append(el('div','mark',state.brand[0] || 'N'),el('div','divider'));
  for (const community of state.communities) {
    rail.append(btn(community.name.slice(0,2).toUpperCase(),state.community===community.id?'chosen':'',()=>{
      state=selectCommunity(state,community.id);save();go('chat');
    },community.name));
  }
  rail.append(btn('+','',communityDialog,'Create community'),el('div','divider'));
  for (const [p,icon,label] of [['chat','◈',t('chat')],['music','♫',t('music')],['inbox','▤',t('inbox')],['saved','☆',t('saved')],['people','♙',t('people')],['assistant','✦',t('assistant')],['moments','◷',t('moments')],['events','▦',t('events')],['os','▣',t('os')],['dna','⌁',t('dna')],['operations','◴',t('operations')],['drive','▱',t('drive')],['miniapps','◫',t('miniapps')],['gaming','♜',t('gaming')],['automations','↻',t('automations')],['outbox','⇧',t('outbox')],['notifications','♧',t('notifications')],['market','◇',t('market')],['studio','⌘',t('studio')],['appbuilder','▦',t('appbuilder')],['social','◎',t('social')],['video','▷',t('video')],['mail','✉',t('mail')],['tasks','☷',t('tasks')],['calendar','▦',t('calendar')],['notes','▤',t('notes')],['whiteboard','▧',t('whiteboard')],['build','▧',t('build')],['settings','⚙',t('settings')]]) {
    const config=state.advanced?.config;
    if(config && ((['moments','events','music','inbox','people'].includes(p) && !config.modules.includes(p)) ||
      (p==='os' && (!config.modules.includes('workspaceOS') || config.flags.workspaceOS===false))))continue;
    const item=btn(icon,page === p ? 'chosen' : '',()=>go(p),label);
    if((p==='notifications' && state.notifications.some(n=>!n.read)) || (p==='outbox' && outbox.read().length))item.append(el('span','notification-dot'));
    rail.append(item);
  }
  rail.append(el('div','spacer'),btn('☰','mobile-nav',()=>{navOpen=!navOpen;render();},t('workspace')));
  const head = el('div','workspace');
  head.append(el('div','eyebrow',t('workspace')),el('h2','',state.communities.find(c=>c.id===state.community)?.name || state.brand),el('div','sub',ui(connected?'Shared workspace':'Connecting…')));
  side.append(head);
  const nav = el('nav','nav');
  for (const [kind,label] of [['text','channels'],['voice','voice']]) {
    nav.append(section(t(label),()=>channelDialog(kind)));
    for (const c of state.channels.filter(c=>c.kind===kind && (c.community || 'home')===state.community)) {
      const b = btn('', 'channel' + (page==='chat' && state.active===c.id ? ' active' : ''),()=>{
        state.active=c.id; save(); go('chat');
      });
      b.append(el('span','symbol',kind==='text'?'#':'◖'),el('span','',c.name)); nav.append(b);
    }
  }
  side.append(nav);
  const profile = el('div','profile'); profile.append(avatar(state.displayName),el('div','sub',state.displayName),btn('⚙','tool',()=>go('settings'),t('settings'))); side.append(profile);
  const main = el('main','main'), top = el('header','top');
  top.append(btn('☰','tool mobile-nav',()=>{navOpen=!navOpen;render();},t('workspace')));
  const channel = state.channels.find(c=>c.id===state.active);
  const title = page==='chat' ? (channel?.name || 'general') : page==='person' ? selectedPerson : t(page);
  top.append(el('span','symbol',page==='chat'?'#':'◈'),el('h1','',title),el('span','pill',t('local')),el('div','spacer'));
  if (page==='chat') top.append(btn('⌕','tool',searchDialog,t('search')),
    btn('◉','tool',()=>openCall(false),'Join voice call'),btn('▣','tool',()=>openCall(true),'Join video call'));
  main.append(top);
  const feed = el('div','feed'); if(page==='chat')feed.dataset.channel=state.active;main.append(feed);
  if (page==='chat') renderChat(feed,main,channel);
  else renderPanel(feed);
  const members = el('aside','members');
  const names=[...new Set(state.messages.map(m=>m.author).concat(state.displayName))];
  members.append(section(t('members') + ' · ' + names.length));
  for (const name of names) {
    const m=el('div','member'), a=avatar(name,true), info=el('div');
    info.append(el('strong','',name),el('div','sub',ui(name===state.displayName?'You':'Workspace participant')));
    m.append(a,info); members.append(m);
  }
  shell.append(rail,side,main,members); app.replaceChildren(shell);
  if(page==='chat') feed.scrollTop=(!sameChannel || atBottom) ? feed.scrollHeight : previousScroll;
  if(page==='chat' && revealMessage) {
    const target=[...feed.querySelectorAll('[data-message]')].find(n=>n.dataset.message===revealMessage);
    if(target){target.scrollIntoView({block:'center'});target.classList.add('revealed');}
    revealMessage=null;
  }
  const composer=document.querySelector('.composer textarea');
  if(composer) { composer.value=draft;if(focused){composer.focus();composer.setSelectionRange(caret,caret);} }
}
function renderChat(feed,main,channel) {
  if (channel?.kind==='voice') {
    const card=el('div','hero'); card.append(el('h2','',channel.name),el('p','sub',ui('Join this room to talk with other participants.')),
      btn('Join voice room','primary',()=>openCall(false))); feed.append(card); return;
  }
  if (channel?.id==='general') {
    const hero=el('div','hero');
    hero.append(el('div','eyebrow',state.brand + ' / ' + t('workspace')),el('h2','',t('welcome')),el('p','',t('intro'))); feed.append(hero);
  }
  const messages=state.messages.filter(m=>m.channel===state.active && (!query || m.text.toLowerCase().includes(query.toLowerCase())));
  if (!messages.length) feed.append(el('p','sub',t('no')));
  let lastDay='';
  for (const m of messages) {
    const date=new Date(m.time), day=date.toLocaleDateString(state.language);
    if (day!==lastDay) { feed.append(el('div','date',day)); lastDay=day; }
    const row=el('article','message'), body=el('div','body'), meta=el('div','meta');
    row.dataset.message=m.id;
    meta.append(el('strong','',m.author),el('span','time',date.toLocaleTimeString(state.language,{hour:'2-digit',minute:'2-digit'})));
    body.append(meta,el('p','text',m.text));
    const media=findMediaLink(m.text);
    if(media) {
      const card=el('div','media-embed '+media.ratio);
      if(media.external) {
        const link=el('a','external-media-link',ui('Open Spotify player'));
        link.href=media.src;link.target='_blank';link.rel='noopener noreferrer';
        card.append(link);
      } else {
        const frame=el('iframe');
        frame.src=media.src;frame.title=media.title;frame.loading='lazy';
        frame.referrerPolicy='strict-origin-when-cross-origin';
        frame.allow='autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
        frame.allowFullscreen=true;card.append(frame);
      }
      body.append(card);
    }
    for(const a of m.attachments || []) {
      const url='/api/attachments/'+a.id;
      if(['image/png','image/jpeg','image/gif','image/webp'].includes(a.mime)) {
        const img=el('img','attachment-preview');img.src=url;img.alt=a.name;body.append(img);
      } else if(['audio/mpeg','audio/wav','audio/ogg','audio/webm','video/mp4','video/webm'].includes(a.mime)) {
        const media=el(a.mime.startsWith('audio/')?'audio':'video','attachment-preview');media.controls=true;media.src=url;body.append(media);
      }
      const link=el('a','attachment-link',a.name+' · '+Math.ceil(a.size/1024)+' KB');link.href=url;link.download=a.name;body.append(link);
    }
    if (m.pinned) meta.append(el('span','pill',ui('Pinned')));
    if (m.replyTo) {
      const parent=state.messages.find(x=>x.id===m.replyTo);
      if (parent) body.prepend(el('div','sub','↳ '+parent.author+': '+parent.text.slice(0,70)));
    }
    const actions=el('div','row');
    const reactions=Array.isArray(state.reactions[m.id]) ? state.reactions[m.id] : [], reacted=reactions.includes(actor);
    actions.append(btn(reactions.length?'♥ '+reactions.length:'♡', 'react' + (reacted?' on':''),()=>action('reaction',{id:m.id}),'Toggle reaction'));
    actions.append(btn('Reply','react',()=>replyDialog(m)),btn(m.pinned?'Unpin':'Pin','react',()=>action('pin',{id:m.id})));
    const saved=state.savedMessages.includes(m.id);
    actions.append(btn(saved?'★':'☆','react',()=>{toggleSaved(m.id);render();},saved?'Remove saved message':'Save message'));
    if (m.authorId===actor) {
      actions.append(btn('Edit','react',()=>editMessage(m)),btn('Delete','react',()=>{
        const box=el('div'); box.append(el('p','','Delete this message?'),btn('Delete','primary',async()=>{try{await command('delete',{id:m.id});dialog.close();render();}catch(error){notify(error);}}));modal('Delete message',box);
      }));
    }
    body.append(actions); row.append(avatar(m.author),body); feed.append(row);
  }
  const form=el('form','composer'), box=el('div','composebox'), text=el('textarea'), err=el('div','error');
  text.placeholder=t('message') + ' · ' + (channel?.name || 'general'); text.maxLength=4000; text.rows=1;
  const picker=el('input');picker.type='file';picker.hidden=true;
  picker.onchange=()=>{
    if(!picker.files[0])return;
    if(picker.files[0].size>5*1024*1024){notify(new Error('Choose a file up to 5 MB.'));return;}
    pendingFile=picker.files[0];render();
  };
  box.append(btn('＋','tool',()=>picker.click(),'Attach file'),picker,text,btn(t('send'),'primary',()=>form.requestSubmit()));
  form.append(box,err,el('div','hint',ui('Enter ↵ · Shift + Enter for a new line')));
  if(pendingFile) {
    const chip=el('div','row');chip.append(el('span','pill',pendingFile.name),btn('Remove','react',()=>{pendingFile=null;render();}));form.append(chip);
  }
  form.onsubmit=async e=>{
    e.preventDefault();const draft=text.value, file=pendingFile;if(!draft.trim() && !file)return;
    if(!file && musicCommand(draft)){text.value='';return;}
    const clientMessageId=file?null:makeId();
    const pending={clientMessageId,channel:state.active,community:state.community,actor,name:state.displayName,text:draft};
    text.value='';pendingFile=null;
    try {
      const attachments=file?[await uploadFile(file)]:[];
      await command('message',{text:draft,attachments,...(clientMessageId?{clientMessageId}:{})});query='';render();document.querySelector('.composer textarea')?.focus();
    } catch(ex) {
      if(!file && ex instanceof TypeError) {
        try{outbox.enqueue(pending);render();notify(state.language==='ar'?'حُفظت الرسالة للإرسال لاحقًا.':'Message queued for delivery.');return;}
        catch(storageError){notify(storageError);}
      }
      pendingFile=file;
      const current=document.querySelector('.composer textarea');if(current)current.value=draft;
      render();notify(ex);
    }
  };
  text.onkeydown=e=>{if(e.key==='Enter' && !e.shiftKey && !e.isComposing){e.preventDefault();form.requestSubmit();}};
  main.append(form);
}
async function openCall(video) {
  if(call){if(!dialog.open)dialog.showModal();return;}
  callView=el('div','call-view');
  const stage=el('div','call-stage'), controls=el('div','call-controls'), error=el('p','error');
  const header=el('div','call-header');
  header.append(el('div','call-live-dot'),el('span','pill',ui('Connecting')),el('span','sub',state.channels.find(c=>c.id===state.active)?.name || ''));
  callView.append(header,stage,controls,error);
  const update=()=>{
    if(!call)return;
    header.children[1].textContent=ui(call.closed?'Call ended':call.local?'Connected':'Connecting');
    stage.replaceChildren();
    const add=(id,label,stream,muted,audioStream=stream)=>{
      callDetector?.watch(id,audioStream);
      const speaking=callDetector?.isSpeaking(id) || false;
      const tile=el('article','call-tile'+(speaking?' speaking':''));
      const videoTrack=stream?.getVideoTracks().find(track=>track.readyState==='live'&&track.enabled&&!track.muted);
      if(videoTrack) {
        const v=el('video','call-video');v.autoplay=true;v.playsInline=true;v.muted=muted;v.srcObject=stream;tile.append(v);
      } else {
        const avatar=el('div','call-avatar');
        const hue=[...id].reduce((sum,char)=>sum+char.charCodeAt(0),0)%360;
        avatar.style.setProperty('--avatar-hue',String(hue));
        avatar.append(el('span','',label==='You'?'Y':label.replace(/\D/g,'') || label.slice(0,1).toUpperCase()));
        if(speaking)avatar.append(el('span','call-audio-wave','•••'));
        tile.append(avatar);
      }
      const micOn=audioStream?.getAudioTracks().some(track=>track.enabled&&track.readyState==='live') || false;
      const caption=el('div','call-caption');
      caption.append(el('strong','',label),el('span','call-mic-state'+(micOn?'':' off'),
        micOn?(speaking?ui('Speaking'):ui('Mic on')):ui('Muted')));
      tile.append(caption);stage.append(tile);
    };
    if(call.local)add('local','You',call.screen || call.local,true,call.local);
    let participant=1;
    for(const [peer,stream] of call.remote)add(peer,'Participant '+participant++,stream,false);
    controls.replaceChildren(
      btn(call.local?.getAudioTracks()[0]?.enabled?'Mute':'Unmute','tool',()=>call.mute()),
      btn('Camera','tool',()=>call.video().catch(e=>error.textContent=e.message)),
      btn(call.screen?'Stop sharing':'Share screen','tool',()=>call.share().catch(e=>error.textContent=e.message)),
      btn('Leave','primary',endCall));
  };
  callDetector=new VoiceActivityDetector(update);
  call=new CallSession(state.active,update,e=>{error.textContent=e.message;});
  dialog.replaceChildren(el('h2','','Call · '+(state.channels.find(c=>c.id===state.active)?.name || '')),callView);
  dialog.oncancel=e=>{e.preventDefault();endCall();};
  dialog.showModal();
  try {await call.start(video);update();}
  catch(e){error.textContent=e.message;call=null;callDetector?.stop();callDetector=null;controls.replaceChildren(btn('Close','tool',()=>dialog.close()));}
}
async function endCall() {
  const current=call;call=null;callDetector?.stop();callDetector=null;dialog.close();dialog.oncancel=null;
  if(current)await current.close();
}
async function uploadFile(file) {
  const content=await new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(new Error('Unable to read file.'));reader.readAsDataURL(file);
  });
  const res=await fetch('/api/attachments',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name:file.name,mime:file.type,content})});
  const result=await res.json();if(!res.ok)throw new Error(result.error || 'Upload failed.');
  return result.id;
}
function replyDialog(m) {
  const form=el('form'), text=el('textarea'), error=el('p','error');
  text.maxLength=4000; text.required=true; text.style.width='100%';
  form.append(el('p','sub',m.author+': '+m.text.slice(0,100)),text,error,btn('Reply','primary',()=>form.requestSubmit()));
  form.onsubmit=async e=>{
    e.preventDefault();
    try { await command('reply',{parent:m.id,text:text.value});dialog.close();render(); }
    catch(ex) { error.textContent=ex.message; }
  };
  modal('Reply to message',form);text.focus();
}
function editMessage(m) {
  const form=el('form'), text=el('textarea'); text.value=m.text; text.maxLength=4000; text.style.width='100%';
  form.append(text,btn('Save','primary',()=>form.requestSubmit()));
  form.onsubmit=async e=>{e.preventDefault();if(!text.value.trim())return;try{await command('edit',{id:m.id,text:text.value});dialog.close();render();}catch(error){notify(error);}};
  modal('Edit message',form);
}
function searchDialog() {
  const form=el('form'), q=input(query); q.placeholder=t('search');
  form.append(q,btn(t('search'),'primary',()=>form.requestSubmit()));
  form.onsubmit=e=>{e.preventDefault();query=q.value.trim();dialog.close();render();}; modal(t('search'),form);q.focus();
}
function toggleSaved(id) {
  state.savedMessages=toggleSavedMessage(state.savedMessages,id);
  save();
}
function renderPanel(feed) {
  const panel=el('div','panel'); feed.append(panel); panel.append(el('h2','',page==='person'?selectedPerson:t(page)));
  if(page==='outbox'){renderOutbox(panel);return;}
  if(page==='studio'){renderDeveloperStudio(panel,{language:state.language,notify:message=>{const n=el('p','sub',message);panel.prepend(n);}});return;}
  if(page==='appbuilder'){renderAppBuilder(panel,{language:state.language,notify:message=>{const n=el('p','sub',message);panel.prepend(n);}});return;}
  if(['social','video','mail','tasks','calendar','notes','whiteboard'].includes(page)){renderWorkspaceModule(panel,page,{language:state.language});return;}
  if(page==='automations'){automationUI.panel(panel);return;}
  if(page==='gaming'){gamingUI.panel(panel);return;}
  if(page==='miniapps'){miniUI.panel(panel);return;}
  if(['moments','events','dna','os','assistant','operations','drive'].includes(page)){advancedUI.renderPanel(panel,page);return;}
  if(page==='music') {
    const room=state.music || {queue:[],playing:false};
    const shared=el('div','card');
    shared.append(el('h3','',ui('Shared queue')));
    shared.append(btn(sharedEnabled?'Stop listening':'Enable listening','tool',()=>{
      sharedEnabled=!sharedEnabled;syncSharedMusic();render();
    }));
    if(room.queue.length) {
      shared.append(el('p','text',room.queue[0].name),
        btn(room.playing?'Pause':'Play','primary',()=>actionMusic(room.playing?'music-pause':'music-play')),
        btn('Next','tool',()=>actionMusic('music-next')));
      room.queue.forEach((track,index)=>{
        const row=el('div','row');row.append(el('span','sub',track.name),
          btn('Remove','react',()=>actionMusic('music-remove',{index})));shared.append(row);
      });
    } else shared.append(el('p','sub',ui('No tracks queued.')));
    panel.append(shared);
    panel.append(el('p','sub',ui('Local playback. Add your own audio files or audio shared in the workspace.')));
    const file=el('input');file.type='file';file.accept='audio/*';file.multiple=true;file.hidden=true;
    file.onchange=()=>{for(const f of Array.from(file.files || []))music.add(URL.createObjectURL(f),f.name,true);};
    panel.append(btn('Add audio files','primary',()=>file.click()),file);
    const player=el('div','card'), current=music.queue[music.index];
    if(current) {
      player.append(el('h3','',current.name));
      music.audio.controls=true;player.append(music.audio);
      const controls=el('div','row');
      controls.append(btn(music.audio.paused?'Play':'Pause','tool',()=>music.toggle()),
        btn('Next','tool',()=>music.next()));
      const loop=el('label','row'), check=el('input');check.type='checkbox';check.checked=music.loop;
      check.onchange=()=>{music.loop=check.checked;};loop.append(check,document.createTextNode(ui('Loop queue')));
      controls.append(loop);player.append(controls);
    } else player.append(el('p','sub',ui('No tracks queued.')));
    panel.append(player,el('h3','',ui('Queue')));
    music.queue.forEach((track,i)=>{
      const row=el('div','card');row.append(el('strong','',track.name),
        btn('Play','tool',()=>music.select(i)),btn('Remove','tool',()=>music.remove(i)));panel.append(row);
    });
    const audioFiles=state.messages.flatMap(m=>m.attachments || []).filter(a=>a.mime?.startsWith('audio/'));
    if(audioFiles.length)panel.append(el('h3','',ui('Workspace audio')));
    for(const a of audioFiles) {
      const row=el('div','card');row.append(el('strong','',a.name),
        btn('Add to shared queue','tool',()=>actionMusic('music-add',{id:a.id})),
        btn('Add to local queue','tool',()=>music.add('/api/attachments/'+a.id,a.name)));panel.append(row);
    }
  } else if(page==='people') {
    const filter=input();filter.placeholder=ui('Search people');panel.append(filter);
    const names=[...new Set(state.messages.map(m=>m.author).concat(state.displayName))]
      .sort((a,b)=>Number(state.favoriteParticipants.includes(b))-Number(state.favoriteParticipants.includes(a)) || a.localeCompare(b));
    const list=el('div'), empty=el('p','sub',ui('No matching people.'));panel.append(list,empty);
    const draw=()=>{
      const matches=names.filter(n=>n.toLowerCase().includes(filter.value.toLowerCase().trim()));
      empty.hidden=matches.length>0;list.replaceChildren();
      for(const name of matches) {
        const favorite=state.favoriteParticipants.includes(name),card=el('div','card');
        card.append(avatar(name),el('strong','',name),
          btn(favorite?'Remove favorite':'Favorite','tool',()=>{
            state.favoriteParticipants=toggleSavedMessage(state.favoriteParticipants,name);save();draw();
          }),btn('Recent messages','tool',()=>peopleMessages(name)));
        list.append(card);
      }
    };
    filter.oninput=draw;draw();
  } else if(page==='person') {
    panel.append(btn(t('people'),'tool',()=>go('people')),el('h3','',ui('Recent messages')));
    for(const m of [...state.messages].reverse().filter(m=>m.author===selectedPerson)) {
      const c=state.channels.find(x=>x.id===m.channel);if(!c)continue;
      const card=el('div','card');
      card.append(el('div','eyebrow','#'+c.name),el('p','text',m.text || ui('Attachment')),
        btn('Open conversation','tool',()=>openMessage(m,c)));
      panel.append(card);
    }
  } else if(page==='saved') {
    const saved=state.savedMessages.map(id=>state.messages.find(m=>m.id===id)).filter(Boolean).reverse();
    if(!saved.length)panel.append(el('p','sub',ui('No saved messages yet.')));
    for(const m of saved) {
      const c=state.channels.find(x=>x.id===m.channel);if(!c)continue;
      const card=el('div','card');
      card.append(el('div','eyebrow','#'+c.name),el('strong','',m.author),el('p','text',m.text || ui('Attachment')),
        btn('Open conversation','tool',()=>openMessage(m,c)),
        btn('Remove saved message','tool',()=>{toggleSaved(m.id);render();}));
      panel.append(card);
    }
  } else if(page==='notifications') {
    panel.append(btn('Mark all read','tool',()=>{state.notifications.forEach(n=>n.read=true);save();render();}));
    if(!state.notifications.length)panel.append(el('p','sub',ui('Replies and mentions will appear here.')));
    for(const n of state.notifications) {
      const m=state.messages.find(x=>x.id===n.id), c=state.channels.find(x=>x.id===m?.channel);
      if(!m || !c)continue;
      const card=el('div','card');
      card.append(el('div','eyebrow',ui(n.read?'Read':'Unread')),el('strong','',m.author),el('p','text',m.text),
        btn('Open conversation','tool',()=>{n.read=true;openMessage(m,c);}));
      panel.append(card);
    }
  } else if(page==='inbox') {
    advancedUI.renderInbox(panel);
} else if(page==='market') {
    panel.append(el('p','sub',ui('Workspace marketplace for themes and command bots.')));
    const filter=input();filter.placeholder=ui('Search extensions');
    panel.append(filter);
    const cards=[];
    for(const theme of state.themes || []) {
      const installed=state.installedThemes.includes(theme.id), card=el('div','card');
      card.append(el('div','eyebrow',theme.author+' · v'+theme.version),el('h3','',theme.name),
        el('p','sub',theme.description),el('div','theme-swatch'));
      card.lastChild.style.background=theme.accent;
      const actions=el('div','row');
      if(installed) {
        actions.append(btn('Apply','primary',()=>applyTheme(theme)),
          btn('Remove','tool',()=>{state.installedThemes=state.installedThemes.filter(id=>id!==theme.id);save();render();}));
      } else actions.append(btn('Install','primary',()=>{state.installedThemes.push(theme.id);save();render();}));
      actions.append(btn('Export','tool',()=>downloadJson(theme,theme.name+'.json')));
      card.append(actions,creatorUI.actions('theme',theme));panel.append(card);cards.push([card,theme]);
    }
    for(const bot of state.bots || []) {
      const installed=state.installedBots.includes(bot.id), card=el('div','card');
      card.append(el('div','eyebrow','Bot · '+bot.author+' · v'+bot.version),el('h3','',bot.name),
        el('p','sub',bot.description),el('p','',bot.trigger+' → '+bot.response));
      const row=el('div','row');
      row.append(btn(installed?'Remove':'Install','primary',()=>action(installed?'bot-remove':'bot-install',{id:bot.id})),
        btn('Export','tool',()=>downloadJson(bot,bot.name+'.json')));
      card.append(row,creatorUI.actions('bot',bot));panel.append(card);cards.push([card,bot]);
    }
    filter.oninput=()=>{const q=filter.value.toLowerCase();for(const [card,theme] of cards)card.hidden=!(theme.name+' '+theme.description).toLowerCase().includes(q);};
    panel.append(btn('Create theme','tool',()=>themeEditor()),btn('Create bot','tool',()=>botEditor()),
      btn('Creator profile','tool',()=>creatorUI.editProfile()));
  } else if (page==='settings' || page==='build') {
    const form=el('form','card'), brand=input(state.brand), theme=select([['dark','Dark'],['light','Light']],state.theme), lang=select([['en','English'],['ar','العربية']],state.language);
    const tokens=state.themeTokens || defaultThemeTokens(state.theme);
    const shape=select([['square','Square'],['soft','Soft'],['round','Round']],tokens.shape || 'soft');
    const motion=select([['off','Off'],['subtle','Subtle'],['lively','Lively']],tokens.motion || 'subtle');
    const accents=themeColorPicker(state.accent,()=>{});
    const displayName=input(state.displayName);displayName.maxLength=40;
    brand.maxLength=24; brand.required=true;
    if(page==='build') form.append(el('p','sub',ui('Customize this local workspace branding. Export the configuration to reuse it.')));
    if(page==='settings') form.append(field('Display name',displayName));
    form.append(field('Workspace name',brand),field('Accent color',accents.element),field(t('theme'),theme),
      field('Corner style',shape),field('Motion',motion),field(t('language'),lang),btn('Save / حفظ','primary',()=>form.requestSubmit()));
    form.onsubmit=e=>{e.preventDefault();const changedMode=theme.value!==state.theme;
      Object.assign(state,{displayName:displayName.value.trim() || state.displayName,brand:brand.value.trim() || 'NEXUS',accent:accents.value,theme:theme.value,language:lang.value,
        themeTokens:{...(changedMode?defaultThemeTokens(theme.value):tokens),shape:shape.value,motion:motion.value}});save();render();};
    panel.append(form);
    if(page==='settings' && localStorage.getItem('nexus.previous-local.v1')) {
      const backup=el('div','card');
      backup.append(el('h3','',ui('Previous local workspace')),el('p','sub',ui('Your earlier browser-only workspace is preserved as a JSON download.')),
        btn('Download backup','tool',()=>{
          const url=URL.createObjectURL(new Blob([localStorage.getItem('nexus.previous-local.v1')],{type:'application/json'}));
          const a=el('a');a.href=url;a.download='nexus-previous-workspace.json';a.click();URL.revokeObjectURL(url);
        }));
      panel.append(backup);
    }
    if(page==='build') {
      const card=el('div','card'); card.append(el('h3','',ui('Configuration')),btn('Export configuration','tool',()=>{
        const data={brand:state.brand,accent:state.accent,theme:state.theme,language:state.language,themeTokens:state.themeTokens};
        const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
        const a=el('a');a.href=url;a.download='nexus-config.json';a.click();URL.revokeObjectURL(url);
      }));
      const file=el('input'); file.type='file'; file.accept='.json,application/json'; file.hidden=true;
      const error=el('p','error');
      file.onchange=async()=>{
        if(!file.files[0]) return;
        try { Object.assign(state,parseBrandConfig(JSON.parse(await file.files[0].text())));save();render(); }
        catch(ex) { error.textContent=ex.message; }
      };
      card.append(btn('Import configuration','tool',()=>file.click()),file,error);
      panel.append(card);
    }
  } else if(page==='studio-legacy') {
    const card=el('div','card'); card.append(el('h3','',ui('Workspace modules')),el('p','sub',ui('Local edition modules and their current status.')));
    for(const [name,status] of [['Messaging','Available'],['Theme packages','Available'],['Plugin runtime','Planned'],['External connectors','Planned']]) {
      const row=el('div','member');row.append(el('strong','',ui(name)),el('span','pill',ui(status)));card.append(row);
    }
    const assistant=el('div','card');
    assistant.append(el('h3','',ui('NEXUS Assistant')),el('p','sub',ui('Assistant commands')),
      el('p','',ui('Type /assistant help, /assistant channels or /assistant music in a text channel.')));
    panel.append(card,assistant,btn(t('build'),'tool',()=>go('build')),btn('Theme editor','tool',()=>themeEditor()),btn('Bot editor','tool',()=>botEditor()),
      btn('Marketplace','tool',()=>go('market')));
  }
}
function botEditor(existing={}) {
  const form=el('form'), name=input(existing.name || ''), version=input(existing.version || '1.0.0'),
    trigger=input(existing.trigger || '/hello'), response=input(existing.response || ''),
    description=input(existing.description || ''), error=el('p','error');
  const manifest=()=>parseBotManifest({...existing,name:name.value,version:version.value,trigger:trigger.value,
    response:response.value,description:description.value,author:state.displayName});
  form.append(field('Bot name',name),field('Version',version),field('Command',trigger),
    field('Response',response),field('Description',description),error);
  const row=el('div','row');
  row.append(btn('Publish','primary',async()=>{
    try{await command('bot-publish',{manifest:manifest()});dialog.close();go('market');}
    catch(ex){error.textContent=ex.message;}
  }),btn('Export JSON','tool',()=>{
    try{const bot=manifest();downloadJson(bot,bot.name+'.json');}catch(ex){error.textContent=ex.message;}
  }));
  const file=el('input');file.type='file';file.accept='.json';file.hidden=true;
  file.onchange=async()=>{
    try{
      if(!file.files[0])return;
      const bot=parseBotManifest(JSON.parse(await file.files[0].text()));existing=bot;
      name.value=bot.name;version.value=bot.version;trigger.value=bot.trigger;response.value=bot.response;description.value=bot.description;
    }catch(ex){error.textContent=ex.message;}
  };
  row.append(btn('Import JSON','tool',()=>file.click()),file);form.append(row);
  form.onsubmit=e=>e.preventDefault();modal('Bot editor',form);
}
function downloadJson(value,name) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));
  const a=el('a');a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);
}
function themeEditor(existing={}) {
  const form=el('form'), name=input(existing.name || ''), version=input(existing.version || '1.0.0'),
    mode=select([['dark','Dark'],['light','Light']],existing.mode || 'dark'),
    shape=select([['square','Square'],['soft','Soft'],['round','Round']],existing.shape || 'soft'),
    motion=select([['off','Off'],['subtle','Subtle'],['lively','Lively']],existing.motion || 'subtle'),
    description=input(existing.description || ''), error=el('p','error');
  let refreshPreview=()=>{};
  const accents=themeColorPicker(existing.accent || '#8274f5',()=>refreshPreview());
  name.maxLength=40;description.maxLength=240;
  const preview=el('div','theme-preview'), previewTitle=el('strong','','NEXUS'), previewText=el('span','','A fresh look for your workspace'), previewButton=el('span','theme-preview-button','Open room');
  preview.append(el('div','theme-preview-brand','✦'),el('div','theme-preview-copy',undefined),previewButton);
  preview.children[1].append(previewTitle,previewText);
  refreshPreview=()=>{
    const base=defaultThemeTokens(mode.value);
    const values={...base,...existingTokens(),accent:accents.value,shape:shape.value,motion:motion.value};
    for(const [key,value] of Object.entries(values))if(['background','panel','bubble','border','accent'].includes(key))preview.style.setProperty('--preview-'+key,value);
    preview.dataset.shape=shape.value;preview.dataset.motion=motion.value;
  };
  mode.onchange=refreshPreview;shape.onchange=refreshPreview;motion.onchange=refreshPreview;
  const manifest=()=>parseThemeManifest({id:existing.id,name:name.value,version:version.value,
    accent:accents.value,mode:mode.value,shape:shape.value,motion:motion.value,
    ...existingTokens(),description:description.value,author:state.displayName});
  function existingTokens(){const base=existing.mode===mode.value?existing:defaultThemeTokens(mode.value);
    return Object.fromEntries(['background','panel','bubble','border'].map(key=>[key,base[key] || defaultThemeTokens(mode.value)[key]]));}
  const importUrl=input('');importUrl.type='url';importUrl.placeholder='https://example.com';importUrl.autocomplete='url';
  const importStatus=el('p','sub',ui('The importer reads public colors and style hints only.'));
  const importButton=btn('Analyze website','tool',async()=>{
    error.textContent='';importStatus.textContent=ui('Analyzing…');importButton.disabled=true;
    try {
      const response=await fetch('/api/themes/import',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:importUrl.value.trim()})});
      const result=await response.json();if(!response.ok)throw new Error(result.error || 'Unable to import this site.');
      const theme=parseThemeManifest({...result.theme,author:state.displayName});
      existing=theme;name.value=theme.name;version.value=theme.version;description.value=theme.description;
      mode.value=theme.mode;shape.value=theme.shape;motion.value=theme.motion;accents.setValue(theme.accent);
      refreshPreview();
      importStatus.textContent=ui('Site style loaded. Adjust it in the preview, then publish.');
    } catch(ex){error.textContent=ex.message;importStatus.textContent='';}
    finally {importButton.disabled=false;}
  });
  const importCard=el('div','site-import-card');
  importCard.append(el('h3','',ui('Import a site style')),field('Public HTTPS URL',importUrl),importButton,importStatus);
  form.append(field('Theme name',name),field('Version',version),field('Accent color',accents.element),field('Mode',mode),
    field('Corner style',shape),field('Motion',motion),field('Description',description),
    el('h3','',ui('Theme preview')),preview,importCard,error);
  refreshPreview();
  const actions=el('div','row');
  actions.append(btn('Publish','primary',async()=>{
    try {const theme=manifest();await command('theme-publish',{manifest:theme});dialog.close();go('market');}
    catch(ex){error.textContent=ex.message;}
  }),btn('Export JSON','tool',()=>{
    try {const theme=manifest();downloadJson(theme,theme.name+'.json');}catch(ex){error.textContent=ex.message;}
  }));
  const file=el('input');file.type='file';file.accept='.json';file.hidden=true;
  file.onchange=async()=>{
    try {
      if(!file.files[0])return;
      const theme=parseThemeManifest(JSON.parse(await file.files[0].text()));
      existing=theme;name.value=theme.name;version.value=theme.version;description.value=theme.description;
      accents.setValue(theme.accent);mode.value=theme.mode;shape.value=theme.shape;motion.value=theme.motion;refreshPreview();
    } catch(ex){error.textContent=ex.message;}
  };
  actions.append(btn('Import JSON','tool',()=>file.click()),file);form.append(actions);
  form.onsubmit=e=>e.preventDefault();modal('Theme editor',form);
}
const automationUI=createAutomationUI({getState:()=>state,el,btn,field,input,modal,command,render,notify});
const gamingUI=createGamingUI({getState:()=>state,el,btn,field,input,modal,command,render});
const creatorUI=createCreatorUI({getState:()=>state,el,btn,field,input,modal,command,render});
const miniUI=createMiniUI({getState:()=>state,el,btn,field,input,modal,command,render,notify,reload:refresh});
const advancedUI=createAdvancedUI({getState:()=>state,el,btn,field,input,modal,command,render,go,notify,downloadJson,openMessage,uploadFile,miniUI});
render();
refresh().catch(()=>notify(new Error('Unable to connect to the workspace server.')));
const events=new EventSource('/api/events');
events.onmessage=()=>refresh().catch(()=>{connected=false;});
events.onerror=()=>{connected=false;};

if('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/sw.js').catch(()=>{});
}
window.addEventListener('online',()=>flushOutbox());
events.addEventListener('open',()=>flushOutbox());
setInterval(()=>{if(outbox.read().length)flushOutbox();},15000);
