'use strict';
const storageKey='xingxuan.local.v3';
const levels=['优先联系','建议复核','暂缓邀约'];
const terminal=['已回复转商务','拒绝停止'];
const defaultRules=()=>({topics:[],tiers:[],method:'不限形式',limit:'',budget:'',price:'',text:''});
function initialState(){
  return {active:0,library:[...initialLibrary],stars:[],installed:false,missing:false,
    campaigns:products.map((name,i)=>({
      rules:analyze(i?'找正在装修、愿意实拍花洒安装的达人':'找正在翻新老房、自装或给父母改造卫生间的家庭，实拍 2999 元智能马桶的安装过程。'),
      pool:[],decisions:{},orders:{},revision:0
    }))};
}
let canSave=true;
function restore(){
  try{
    const data=JSON.parse(localStorage.getItem(storageKey));
    if(data?.campaigns?.length===products.length && data.library.every(id=>byId.has(id)))return data;
  }catch{canSave=false}
  return initialState();
}
let state=restore();
const task=()=>state.campaigns[state.active];
const product=()=>products[state.active];
const owned=p=>state.library.includes(p.id);
const shortlisted=p=>task().pool.includes(p.id);
const starred=p=>state.stars.includes(p.id);
const order=p=>task().orders[p.id];
const decision=p=>task().decisions[p.id];
const source=p=>!owned(p)?'外部新发现':externalHits.includes(p.id)?'库内 · 外部命中':'自有库';
const isNewPost=p=>p.id==='A01'&&state.installed;
const audience=p=>p.id==='A03'&&state.missing?'':p.audience;
const stage=p=>isNewPost(p)&&!state.active?'完工':p.stages[state.active];
const date=p=>isNewPost(p)?25:p.day;
const latest=p=>isNewPost(p)?'唯一的卫生间，今天把新马桶装好了！':p.note;
const pool=()=>task().pool.map(id=>byId.get(id));
const contacts=()=>Object.keys(task().orders).map(id=>byId.get(id));
const merged=()=>Array.from(new Set([...state.library,...externalHits]),id=>byId.get(id));
const rejected=p=>order(p)?.status==='拒绝停止';
const version=p=>[task().revision,stage(p),audience(p),rejected(p)].join('|');
const stale=p=>!!decision(p)&&decision(p).version!==version(p)&&!terminal.includes(order(p)?.status);
const approval=p=>decision(p)?.value==='通过'&&!stale(p)&&!rejected(p);
const draftable=()=>pool().filter(p=>approval(p)&&!order(p));
function save(){
  try{localStorage.setItem(storageKey,JSON.stringify(state));canSave=true}
  catch{canSave=false}
}
function admit(p,addToPool){
  if(!owned(p))state.library.push(p.id);
  if(addToPool&&!shortlisted(p)&&!rejected(p))task().pool.push(p.id);
}
function analyze(text){
  const rules={...defaultRules(),text};
  const subjectWords=[/翻新|老房|旧房|拆旧|水电|旧卫/,/适老|父母|爸妈|老人/,/清单|省钱|预算博主|采购预算|卫浴预算/,/自装|装修日记/,/家居|收纳/];
  rules.topics=subjects.filter((t,i)=>subjectWords[i].test(text));
  rules.tiers=tiers.filter(t=>text.includes(t)||t==='中部'&&text.includes('中小'));
  if(/实拍|实景|安装过程/.test(text))rules.method='实景共创';
  else if(/品牌素材|清单/.test(text))rules.method='品牌素材';
  const s=text.replace(/[,，](?=\d{3})/g,'');
  rules.limit=s.match(/(\d+)\s*(?:位|名|个达人)/)?.[1]||'';
  rules.budget=s.match(/(?:合作|投放|推广)?预算\s*(?:为|约|是)?\s*(\d+)\s*(?:元|块)/)?.[1]||'';
  rules.price=s.replace(/预算\s*(?:为|约|是)?\s*\d+\s*(?:元|块)/g,'').match(/(\d+(?:\.\d+)?)\s*(?:元|块)/)?.[1]||'';
  return rules;
}
// 推荐条件只改变建议，不会从「全部达人」中剔除账号。
function assess(p){
  const s=stage(p), r=task().rules;
  const mode=s==='清单'?'品牌素材':'实景共创';
  const why={
    '选购':`${product()}仍在选购，可核实下单时间`,
    '待开工':'有明确开工计划，适合提前沟通',
    '水电':'已有水电预留，需确认采购进度',
    '拆旧':'拆旧有实拍，仍需核实是否下单',
    '清单':'采购内容适合用授权素材做选购清单',
    '案例':'他人项目，拍摄授权和场地待核',
    '未知':`暂未找到自家${product()}换新的证据`,
    '已购':`${product()}已经下单，选购机会已过`,
    '完工':p.id==='A09'?'新帖是补发的旧视频，实际已完工':`同一场地的${product()}已安装`
  }[s];
  const result=(rank,reason)=>({rank,reason,mode,label:levels[rank]});
  if(rejected(p))return result(2,'已明确拒绝，停止跟进');
  if(['已购','完工'].includes(s))return result(2,why);
  if(['未知','案例'].includes(s))return result(1,why);
  if(!audience(p))return result(1,'受众线索不足，需人工核实');
  if(r.method!=='不限形式'&&r.method!==mode)return result(1,'作品适合'+mode+'，与需求形式不同');
  if(r.topics.length&&!r.topics.includes(p.topic))return result(1,`${p.topic}不在优先方向内`);
  if(r.tiers.length&&!r.tiers.includes(p.tier))return result(1,p.tier==='待核'?'粉丝量未知，需补核层级':'非优先达人层级');
  return result(0,why);
}
function ranked(list){
  return [...list].sort((a,b)=>assess(a).rank-assess(b).rank ||
    Number(owned(b))-Number(owned(a))||date(b)-date(a)||a.id.localeCompare(b.id));
}
function record(p,value,reason){
  if(rejected(p)||terminal.includes(order(p)?.status))return;
  const prev=decision(p);
  const history=prev?[...prev.history,{value:prev.value,reason:prev.reason,suggestion:prev.suggestion}]:[];
  task().decisions[p.id]={value,reason,version:version(p),suggestion:assess(p).label,history};
}
function draft(p,mode){
  const intro=`你好，看到你分享的《${isNewPost(p)&&state.active===1?p.note:latest(p)}》。`;
  const opening=p.topic==='适老改造'?'想了解一下家里长辈的使用习惯。':
    stage(p)==='选购'?`想问一下，你家的${product()}已经选好了吗？`:
    stage(p)==='水电'?'想了解一下水电改造后的安装安排。':'';
  return intro+(mode==='品牌素材'?
    `我们在筹备京东卫浴${product()}选购内容，想邀请你用品牌授权图片制作一份采购清单，注明素材来源。方便聊聊内容形式和报价吗？`:
    `${opening}我们想邀请你一起记录京东卫浴${product()}换新。近期有适合拍摄安装过程的场地吗？方便聊聊施工日期、合作档期和报价吗？`);
}
function createOrders(){
  for(const p of draftable()){
    task().orders[p.id]={status:'待审核',mode:assess(p).mode,channel:'',
      drafts:{'实景共创':draft(p,'实景共创'),'品牌素材':draft(p,'品牌素材')},events:['商务确认邀约，建立草稿']};
  }
}
