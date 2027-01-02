const STORAGE_KEY = 'nexus.superplatform.v1';
const starters = {
  python: 'def main():\n    print("Hello from NEXUS Developer Studio")\n\nif __name__ == "__main__":\n    main()\n',
  csharp: 'using System;\n\nclass Program\n{\n    static void Main()\n    {\n        Console.WriteLine("Hello from NEXUS Developer Studio");\n    }\n}\n'
};
const blueprints = [
  {id:'social',name:'Social network',description:'Profiles, feed, posts, comments, reactions and moderation.',pages:['Home feed','Profile','Messages','Notifications'],features:['Posts and comments','Reactions','Follow relationships','Report and block']},
  {id:'video',name:'Video hub',description:'A creator-focused video library and channel experience.',pages:['Discover','Channels','Watch page','Playlists'],features:['Video catalog','Playlists','Captions and chapters','Creator analytics']},
  {id:'community',name:'Community workspace',description:'Communities, channels, threads, events and voice rooms.',pages:['Community home','Channels','Events','Member directory'],features:['Text channels','Threads and reactions','Voice/video rooms','Roles and moderation']},
  {id:'mail',name:'Mail workspace',description:'An email-style inbox with labels, drafts and search.',pages:['Inbox','Sent','Drafts','Settings'],features:['Labels and folders','Drafts','Search and filters','Provider connection required']},
  {id:'dashboard',name:'Business dashboard',description:'A configurable dashboard for operations and team workflows.',pages:['Overview','Reports','Tasks','Settings'],features:['Metrics cards','Task board','Reports','Role-based access']},
  {id:'custom',name:'Blank application',description:'Start with a clean application specification.',pages:['Home'],features:['Custom pages','Reusable components','Data collections','Workflows']}
];
function readProjects(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}');}catch{return {};}}
function writeProjects(value){localStorage.setItem(STORAGE_KEY,JSON.stringify(value));}
function node(tag,cls,...children){const n=document.createElement(tag);if(cls)n.className=cls;for(const child of children){if(child===undefined||child===null)continue;if(child instanceof Node)n.append(child);else n.append(document.createTextNode(String(child)));}return n;}
function action(label,cls,fn){const b=node('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;}
function download(name,content,type='text/plain'){const url=URL.createObjectURL(new Blob([content],{type}));const a=node('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function card(title,description){const c=node('section','card');c.append(node('h3','',title),node('p','sub',description));return c;}

export function renderDeveloperStudio(root,{language='en',notify=()=>{}}={}){
  const ar=language==='ar', tr=(en,arabic)=>ar?arabic:en;
  const projects=readProjects(), ids=Object.keys(projects);
  let active=ids[0]||'starter-python';
  if(!projects[active])projects[active]={id:active,name:'Python starter',language:'python',files:{'main.py':starters.python},updatedAt:new Date().toISOString()};
  const project=()=>projects[active];
  const header=card(tr('NEXUS Developer Studio','استوديو برمجة NEXUS'),tr('A browser-based project workspace for Python and C#. Files are saved in this browser profile.','مساحة برمجة داخل المتصفح للغتي Python وC#. تُحفظ الملفات في هذا المتصفح.'));
  const warning=node('p','studio-notice',tr('Execution is intentionally disabled until an isolated Python/.NET sandbox is configured. This editor does not run code on the NEXUS server.','تشغيل الأكواد متوقف عمدًا حتى تجهيز بيئة معزولة وآمنة لـ Python و.NET. هذا المحرر لا يشغّل كودك على خادم NEXUS.'));
  header.append(warning);
  const toolbar=node('div','row');
  const languageSelect=node('select','tool');
  for(const [v,label] of [['python','Python'],['csharp','C#']]){const o=node('option','',label);o.value=v;languageSelect.append(o);}
  languageSelect.value=project().language;
  const projectSelect=node('select','tool');
  const refreshProjects=()=>{projectSelect.replaceChildren();for(const p of Object.values(projects)){const o=node('option','',p.name);o.value=p.id;projectSelect.append(o);}projectSelect.value=active;};
  refreshProjects();
  const saveButton=action(tr('Save project','حفظ المشروع'),'primary',()=>{project().updatedAt=new Date().toISOString();writeProjects(projects);status.textContent=tr('Saved in this browser.','تم الحفظ في هذا المتصفح.');});
  const status=node('span','sub',tr('Local project','مشروع محلي'));
  toolbar.append(projectSelect,languageSelect,action(tr('New project','مشروع جديد'),'tool',()=>{const id='project-'+Date.now();projects[id]={id,name:tr('Untitled project','مشروع جديد'),language:languageSelect.value,files:{[languageSelect.value==='python'?'main.py':'Program.cs']:starters[languageSelect.value]},updatedAt:new Date().toISOString()};active=id;writeProjects(projects);refreshProjects();drawEditor();}),saveButton,action(tr('Download source','تنزيل الكود'),'tool',()=>download(project().language==='python'?'main.py':'Program.cs',editor.value)));
  const editorCard=node('section','card studio-editor-card');
  const fileBar=node('div','row');const fileName=node('input','tool');fileName.value=Object.keys(project().files)[0];fileName.setAttribute('aria-label',tr('File name','اسم الملف'));
  const editor=node('textarea','code-editor');editor.spellcheck=false;editor.setAttribute('aria-label',tr('Code editor','محرر الأكواد'));
  const output=node('pre','studio-output',tr('Output and diagnostics will appear here when a sandbox runtime is connected.','ستظهر النتائج والأخطاء هنا بعد ربط بيئة التشغيل المعزولة.'));
  const drawEditor=()=>{languageSelect.value=project().language;fileName.value=Object.keys(project().files)[0]|| (project().language==='python'?'main.py':'Program.cs');editor.value=project().files[fileName.value]||starters[project().language];};
  drawEditor();
  fileName.addEventListener('change',()=>{if(!project().files[fileName.value])project().files[fileName.value]='';editor.value=project().files[fileName.value];writeProjects(projects);});
  editor.addEventListener('input',()=>{project().files[fileName.value]=editor.value;writeProjects(projects);});
  languageSelect.addEventListener('change',()=>{project().language=languageSelect.value;const filename=languageSelect.value==='python'?'main.py':'Program.cs';if(!project().files[filename])project().files[filename]=starters[languageSelect.value];drawEditor();});
  projectSelect.addEventListener('change',()=>{active=projectSelect.value;drawEditor();});
  fileBar.append(node('span','eyebrow',tr('PROJECT FILE','ملف المشروع')),fileName,action(tr('Add file','إضافة ملف'),'tool',()=>{const name=prompt(tr('New file name','اسم الملف الجديد'));if(!name||name.includes('/')||name.includes('\\'))return;project().files[name]='';writeProjects(projects);fileName.value=name;editor.value='';}));
  const editorActions=node('div','row');
  editorActions.append(action(tr('Run code','تشغيل الكود'),'tool',()=>{output.textContent=tr('Runtime unavailable: connect a restricted Python or .NET sandbox before running user code.','بيئة التشغيل غير متاحة: يجب ربط بيئة Python أو .NET معزولة قبل تشغيل كود المستخدم.');}));
  editorActions.append(action(tr('Export project JSON','تصدير المشروع JSON'),'tool',()=>download('nexus-project.json',JSON.stringify(project(),null,2),'application/json')));
  editorCard.append(fileBar,editor,editorActions,output);
  const languageInfo=card(tr('Runtime targets','لغات التشغيل'),tr('Python and C# project editing is available. Secure execution, package installation and terminal access are not enabled yet.','تحرير مشاريع Python وC# متاح. تشغيل الأكواد وتثبيت الحزم والطرفية غير مفعّلة حتى الآن.'));
  languageInfo.append(node('p','sub','Python: isolated CPython runtime required.  C#: isolated .NET SDK runtime required.'));
  root.append(header,toolbar,editorCard,languageInfo);
}

export function renderAppBuilder(root,{language='en',notify=()=>{}}={}){
  const ar=language==='ar',tr=(en,arabic)=>ar?arabic:en;
  const projects=readProjects();
  const title=node('h2','',tr('NEXUS App Builder','منشئ تطبيقات NEXUS'));
  const intro=node('p','sub',tr('Describe the product you want, choose a blueprint, and create an editable application specification with a live structural preview.','اكتب وصف التطبيق الذي تريده، واختر قالبًا، وأنشئ مواصفات قابلة للتعديل مع معاينة للهيكل.'));
  const form=card(tr('Create an application blueprint','إنشاء مخطط تطبيق'));
  const name=node('input','tool');name.placeholder=tr('Application name','اسم التطبيق');name.value='My NEXUS App';
  const prompt=node('textarea','app-prompt');prompt.placeholder=tr('Example: Build a private community app with profiles, group chat, events and a video library.','مثال: أنشئ تطبيق مجتمع خاصًا بملفات شخصية ومحادثات جماعية وفعاليات ومكتبة فيديو.');
  const select=node('select','tool');
  for(const b of blueprints){const o=node('option','',tr(b.name,({ 'Social network':'شبكة اجتماعية','Video hub':'منصة فيديو','Community workspace':'مساحة مجتمع','Mail workspace':'مساحة بريد','Business dashboard':'لوحة أعمال','Blank application':'تطبيق فارغ'})[b.name]));o.value=b.id;select.append(o);}
  const preview=node('div','app-blueprint-preview');
  const renderPreview=()=>{const blueprint=blueprints.find(x=>x.id===select.value)||blueprints[0];preview.replaceChildren();preview.append(node('div','eyebrow',tr('LIVE BLUEPRINT PREVIEW','معاينة المخطط')),node('h3','',name.value||tr('Untitled app','تطبيق بدون اسم')),node('p','sub',tr(blueprint.description,blueprint.description)),node('div','app-preview-pages',...blueprint.pages.map(p=>node('span','pill',p))),node('h4','',tr('Included capabilities','الإمكانيات المقترحة')));for(const f of blueprint.features)preview.append(node('div','member','✓  '+f));};
  const spec=()=>{const b=blueprints.find(x=>x.id===select.value)||blueprints[0];return {schemaVersion:1,name:name.value.trim()||'Untitled app',description:prompt.value.trim(),blueprint:b.id,pages:b.pages,features:b.features,createdAt:new Date().toISOString(),status:'draft',notes:['Original NEXUS implementation; not a copy of third-party source code.','Review authentication, authorization, privacy and data retention before publishing.']};};
  const save=action(tr('Save blueprint','حفظ المخطط'),'primary',()=>{const s=spec();specs.unshift(s);localStorage.setItem('nexus.appbuilder.specs.v1',JSON.stringify(specs.slice(0,50)));notify(tr('Blueprint saved locally.','تم حفظ المخطط محليًا.'));});
  const exportButton=action(tr('Export app specification','تصدير مواصفات التطبيق'),'tool',()=>download('nexus-app-spec.json',JSON.stringify(spec(),null,2),'application/json'));
  select.addEventListener('change',renderPreview);name.addEventListener('input',renderPreview);
  form.append(node('label','field',tr('App name','اسم التطبيق')),name,node('label','field',tr('Starting blueprint','القالب الأساسي')),select,node('label','field',tr('What should this app do?','ماذا يجب أن يفعل التطبيق؟')),prompt,preview,node('div','row'));
  form.lastChild.append(save,exportButton);
  const note=card(tr('How generation works','كيف يعمل البناء'),tr('This first builder creates a structured, portable specification and preview. It does not clone Facebook, YouTube, Gmail or other products, and it does not publish a production app automatically. Future generation can turn approved specs into NEXUS components and API schemas.','ينشئ هذا الإصدار الأول مواصفات منظمة قابلة للنقل ومعاينة. لا يستنسخ فيسبوك أو يوتيوب أو Gmail ولا ينشر تطبيقًا جاهزًا تلقائيًا. يمكن لاحقًا تحويل المواصفات المعتمدة إلى مكونات NEXUS وواجهات API.'));
  root.append(title,intro,form,note);renderPreview();
}
