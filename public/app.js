// Synthetic preview only. All untrusted text is inserted as textContent.
const $=id=>document.getElementById(id);
let token=null,screen='Account',hidden=true,epoch=0,busy=false,authMode='Sign in';
const navs=['Account','Discover','Matches','Messages','Safety','Plus','Moderation'];
const feedback=text=>{$('feedback').textContent=text;};
function el(tag,text,cls){const n=document.createElement(tag);if(text!=null)n.textContent=String(text);if(cls)n.className=cls;return n;}
function button(text,action,primary=false){const b=el('button',text,primary?'primary':'');b.type='button';b.addEventListener('click',()=>run(action));return b;}
function tile(title){const t=el('article',null,'tile');t.append(el('h2',title));return t;}
async function api(path,body,auth=true){
 const ownEpoch=epoch;
 const r=await fetch('/api/v1/'+path,{method:body===undefined?'GET':'POST',cache:'no-store',credentials:'omit',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(auth&&token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await r.json();if(ownEpoch!==epoch)throw Error('View changed');
 if(!r.ok){if(r.status===401&&auth){token=null;reset();}throw Error(data.error||'Request failed');}return data;
}
async function run(action){if(busy)return;busy=true;const start=epoch;feedback('');try{await action();}catch(e){if(e.message!=='View changed'&&(start===epoch||(!hidden&&token)))feedback(e.message);}finally{busy=false;}}
function reset(){epoch++;token=null;hidden=true;$('workspace').hidden=true;$('view').replaceChildren();$('shield').hidden=true;$('gate').hidden=false;feedback('');renderAuth();}
function conceal(){if(!token)return;epoch++;hidden=true;$('workspace').hidden=true;$('view').replaceChildren();$('shield').hidden=false;feedback('');}
function show(){if(!token||document.visibilityState!=='visible'||!document.hasFocus())return;hidden=false;epoch++;$('gate').hidden=true;$('shield').hidden=true;$('workspace').hidden=false;return render();}
async function logout(){try{if(token)await api('id/logout',{});}finally{reset();}}
function field(name,label,type='text',value='',options){const wrap=el('div');const id='field-'+name+'-'+Math.random().toString(36).slice(2);const l=el('label',label);l.htmlFor=id;let input;
 if(type==='select'){input=el('select');for(const option of options){const o=el('option',option.label||option);o.value=option.value||option;input.append(o);}}
 else if(type==='textarea')input=el('textarea');else{input=el('input');input.type=type;}
 input.name=name;input.id=id;if(type==='checkbox'){input.checked=!!value;l.prepend(input);wrap.append(l);}else{if(value!==''||type!=='select')input.value=value;wrap.append(l,input);}return wrap;}
function form(parent,fields,submit,action){const f=el('form');for(const spec of fields)f.append(field(...spec));const b=el('button',submit,'primary');b.type='submit';f.append(b);
 f.addEventListener('submit',e=>{e.preventDefault();const values=Object.fromEntries(new FormData(f));for(const c of f.querySelectorAll('input[type=checkbox]'))values[c.name]=c.checked;for(const p of f.querySelectorAll('input[type=password]'))p.value='';run(()=>action(values));});parent.append(f);return f;}
function renderAuth(){const tabs=$('auth-nav'),root=$('auth-form');tabs.replaceChildren();root.replaceChildren();for(const mode of ['Sign in','Register','Verify email','Recover','Reset password']){const b=button(mode,()=>{authMode=mode;renderAuth();},mode===authMode);tabs.append(b);}
 const email=['email','Synthetic email','email'],password=['password','Password (15+ characters)','password'];
 if(authMode==='Sign in')form(root,[email,password],'Sign in',async v=>{const r=await api('id/login',v,false);token=r.token;$('gate').hidden=true;screen='Account';if(document.hasFocus())await show();else conceal();});
 if(authMode==='Register')form(root,[email,password,['adultDeclaration','I am 18 or older','checkbox']],'Create test account',async v=>{await api('id/register',v,false);authMode='Verify email';renderAuth();feedback('Check the local development terminal for the synthetic verification token.');});
 if(authMode==='Verify email')form(root,[['token','Verification token','password']],'Verify',async v=>{await api('id/verify-email',v,false);authMode='Sign in';renderAuth();feedback('Email verified. Sign in.');});
 if(authMode==='Recover')form(root,[email],'Request recovery',async v=>{await api('id/recover',v,false);authMode='Reset password';renderAuth();feedback('If eligible, instructions appear in the local test terminal.');});
 if(authMode==='Reset password')form(root,[['token','Recovery token','password'],password],'Reset password',async v=>{await api('id/reset-password',v,false);authMode='Sign in';renderAuth();feedback('Password reset. Sign in again.');});
}
function list(parent,items,renderItem,empty='Nothing here yet.'){if(!items?.length){parent.append(el('p',empty,'muted'));return;}const grid=el('div',null,'tiles');for(const item of items)grid.append(renderItem(item));parent.append(grid);}
function actionRow(parent,items){const row=el('div',null,'actions');for(const [label,action,primary] of items)row.append(button(label,action,primary));parent.append(row);}
function statusText(value){return value?'Complete':'Not complete';}
async function render(){if(!token||hidden)return;const mark=epoch,view=$('view');view.replaceChildren();$('heading').textContent=screen;const nav=$('member-nav');nav.replaceChildren();for(const name of navs){const b=button(name,async()=>{screen=name;epoch++;await render();},name===screen);b.setAttribute('aria-current',String(name===screen));nav.append(b);}
 const fresh=()=>mark===epoch&&!hidden;
 if(screen==='Account'){
  const me=await api('id/me');if(!fresh())return;const t=tile('Membership status');t.append(el('p','Email: '+statusText(me.emailVerified)),el('p','Age assurance: '+statusText(me.ageAssured)),el('p','Eligibility: '+statusText(me.eligibilityAttested)),el('p','Account: '+me.state),el('p','Profile visibility: '+(me.discoverable?'Visible':'Hidden')),el('p','An operator must create synthetic adult assurance and activate test accounts. No self-activation is available.','muted'));view.append(t);
  const a=tile('Eligibility and consent');form(a,[['attestation','I voluntarily declare that I am a virgin or practise celibacy','checkbox'],['explicitConsent','I explicitly consent to processing my eligibility declaration in this synthetic preview','checkbox']],'Save declaration',async v=>{await api('id/attest',{...v,policyVersion:'preview-v1'});await render();});
  actionRow(a,[['Withdraw consent',async()=>{if(confirm('Withdraw eligibility and hide your profile?')){await api('id/withdraw',{});await render();}}]]);view.append(a);
  const p=tile('Profile onboarding');form(p,[['displayName','Display name'],['gender','Gender','select','man',['man','woman','nonbinary','other']],['preferred','Partner preference','select','woman',['man','woman','nonbinary','other']],['bio','About you','textarea'],['city','City']],'Save profile',async v=>{await api('id/onboarding',{displayName:v.displayName,gender:v.gender,preferredPartners:[v.preferred],bio:v.bio,city:v.city});feedback('Profile saved. Set your relationship preferences next.');});view.append(p);
  const prefs=tile('Relationship preferences');form(prefs,[['intention','Intention','select','long_term',[{label:'Long-term relationship',value:'long_term'},{label:'Marriage',value:'marriage'},{label:'Getting to know someone',value:'getting_to_know'}]],['interests','Interests (comma separated; reading, music, fitness, travel, cooking, nature, art, volunteering, learning, family)']],'Save preferences',async v=>{await api('match/preferences',{intention:v.intention,interests:v.interests.split(',').map(s=>s.trim()).filter(Boolean)});feedback('Preferences saved.');});
  actionRow(prefs,[['Grant discovery consent',async()=>{await api('id/discovery-consent',{granted:true,policyVersion:'preview-v1'});feedback('Discovery consent recorded.');}],['Show profile',async()=>{await api('match/visibility',{enabled:true});feedback('Profile visible.');}],['Hide profile',async()=>{await api('match/visibility',{enabled:false});feedback('Profile hidden.');}]]);view.append(prefs);
  const del=tile('Delete account');form(del,[['password','Confirm password','password']],'Delete test account',async v=>{if(confirm('Permanently delete this test account?')){await api('id/delete',v);reset();}});view.append(del);
 }else if(screen==='Discover'||screen==='Matches'){
  const data=await api(screen==='Discover'?'match/discover':'match/matches');if(!fresh())return;
  list(view,data.profiles||data.matches,item=>{const t=tile(item.displayName);t.append(el('p',item.intention),el('p',item.bio||''),el('p',item.city||''));if(item.score!=null)t.append(el('p','Compatibility: '+item.score+'/100 (heuristic)'));
   actionRow(t,[[screen==='Discover'?'Like':'Unmatch',async()=>{const op=screen==='Discover'?'like':'unmatch';if(op==='unmatch'&&!confirm('End this match?'))return;const r=await api('match/'+op,{targetId:item.id});await render();feedback(r.matched?'Mutual match created.':'Saved.');},true],['Block',async()=>{if(confirm('Block this account?')){await api('match/block',{targetId:item.id});await render();}}],['Report',()=>report(item.id)]]);return t;},'No eligible accounts to show.');
 }else if(screen==='Messages'){
  const d=await api('connect/inbox');if(!fresh())return;
  list(view,d.conversations,item=>{const t=tile(item.displayName);t.append(el('p',item.unreadCount+' unread'));t.append(button('Open conversation',()=>conversation(item),true));return t;},'No active conversations.');
 }else if(screen==='Safety'){
  const reports=await api('secure/reports'),blocks=await api('match/blocks');if(!fresh())return;
  const t=tile('Your reports');list(t,reports.reports,r=>{const row=el('div');row.append(el('p',r.category+' · '+r.state));return row;});view.append(t);const b=tile('Blocked accounts');list(b,blocks.blockedIds,id=>{const row=el('div');row.append(el('p',id),button('Unblock',async()=>{await api('match/unblock',{targetId:id});await render();}));return row;});view.append(b);
 }else if(screen==='Plus'){
  const catalog=await api('plus/catalog'),s=await api('plus/status'),history=await api('plus/history');if(!fresh())return;
  const t=tile('VIRGINS '+s.plan.toUpperCase());t.append(el('p','Core matching, messaging and safety remain free.'),el('p','Proposed price: £'+(catalog.plus.amountMinor/100).toFixed(2)+' per month · synthetic only · no automatic renewal'),el('p',s.periodEnd?'Access until '+new Date(s.periodEnd).toLocaleDateString('en-GB'):'No paid term'));
  if(!s.premium)form(t,[['accepted','Accept preview terms: no real charge or automatic renewal','checkbox']],'Create test checkout',async v=>{const r=await api('plus/checkout',{plan:catalog.plus.code,termsVersion:catalog.plus.termsVersion,accepted:v.accepted,clientId:crypto.randomUUID()});feedback('Test checkout '+r.state+'. No live provider enabled.');});
  else form(t,[['theme','Profile theme','select',s.theme,['classic','lavender','forest','midnight']]],'Save theme',async v=>{await api('plus/theme',v);feedback('Theme preference saved.');});
  actionRow(t,[['Cancel',async()=>{if(confirm('Cancel pending checkout or paid term renewal?')){await api('plus/cancel',{});await render();}}]]);view.append(t);const h=tile('Billing history');list(h,history.history,r=>el('p','£'+(r.amountMinor/100).toFixed(2)+' · '+r.state));view.append(h);
 }else if(screen==='Moderation'){
  const d=await api('secure/admin/queue');if(!fresh())return;
  list(view,d.reports,item=>{const t=tile(item.category);t.append(el('p','Priority '+item.priority+' · '+item.state));form(t,[['resolution','Resolution','select','dismissed',['dismissed','warning','suspended']]],'Resolve report',async v=>{if(confirm('Resolve this report?')){await api('secure/admin/resolve',{reportId:item.id,resolution:v.resolution});await render();}});return t;},'No reports in queue.');
 }}
async function report(id){const view=$('view');view.replaceChildren();const t=tile('Report account');form(t,[['category','Reason','select','scam',['scam','harassment','underage','impersonation','other']]],'Submit report',async v=>{await api('secure/report',{targetId:id,category:v.category});await render();feedback('Report submitted.');});view.append(t,button('Back',render));}
async function conversation(item,beforeId){const mark=epoch;const d=await api('connect/history',{targetId:item.id,...(beforeId?{beforeId}:{})});if(mark!==epoch||hidden)return;const view=$('view');view.replaceChildren();const t=tile(item.displayName);for(const m of [...d.messages].reverse()){const msg=el('div',m.body,'message'+(m.isMine?' mine':''));msg.append(el('small',' '+new Date(m.sentAt).toLocaleString('en-GB')+(m.readAt?' · Read':'')));if(!m.isMine&&!m.readAt)msg.append(button('Mark read',async()=>{await api('connect/read',{targetId:item.id,messageId:m.id});await conversation(item,beforeId);}));t.append(msg);}if(d.nextBeforeId)t.append(button('Older messages',()=>conversation(item,d.nextBeforeId)));form(t,[['body','Message','textarea']],'Send',async v=>{await api('connect/send',{targetId:item.id,body:v.body,clientId:crypto.randomUUID()});await conversation(item);});actionRow(t,[['Refresh',()=>conversation(item)],['Report',()=>report(item.id)],['Back to inbox',render]]);view.append(t);}
$('theme').addEventListener('click',()=>{const dark=document.documentElement.dataset.theme!=='dark';document.documentElement.dataset.theme=dark?'dark':'light';$('theme').textContent=dark?'Light mode':'Dark mode';});
$('resume').addEventListener('click',()=>run(show));$('conceal').addEventListener('click',conceal);$('logout').addEventListener('click',()=>run(logout));$('shield-logout').addEventListener('click',()=>run(logout));
window.addEventListener('blur',conceal);window.addEventListener('pagehide',conceal);window.addEventListener('beforeprint',conceal);document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')conceal();});
renderAuth();
