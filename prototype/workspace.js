'use strict';
const $=s=>document.querySelector(s);
const content=$('#content'), modal=$('dialog');
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const icons={
  arrow:'M4 12h16m-6-6 6 6-6 6',plus:'M5 12h14M12 5v14',close:'M6 6l12 12M18 6 6 18',
  wand:'M10 3Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 3ZM19 2v6M16 5h6',
  shelf:'M4 4v16M9 4v16M14 5l6 14',search:'M17 10a7 7 0 1 0-14 0 7 7 0 1 0 14 0ZM15 15l6 6',
  edit:'M5 15 17 3l4 4L9 19l-5 1zM14 6l4 4',tick:'M4 12l5 5L20 6',
  filter:'M3 6h5M12 6h9M3 18h9M16 18h5M8 3v6h4V3zM12 15v6h4v-6z',
  star:'M12 3l2.9 5.8 6.4 1-4.6 4.6 1 6.4-5.7-3-5.7 3 1-6.4-4.6-4.6 6.4-1z'
};
const icon=name=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`;
const pages=['工作台','达人发现','达人库','智能筛选','建联管理'];
const fans=p=>p.fans===null?'粉丝未知':(p.fans>=10000?+(p.fans/10000).toFixed(2)+' 万':p.fans)+' 粉丝';
const avatar=p=>`<span class="avatar c${+p.id.slice(1)%4}">${p.name[0]}</span>`;
const empty=(text,action='')=>`<div class="empty">${text}${action}</div>`;
const btn=(label,action,cls='',disabled=false)=>`<button type="button" class="${cls}" onclick="${action}" ${disabled?'disabled':''}>${label}</button>`;
const heading=(label,actions='')=>`<div class="row heading"><h1>${label}</h1><div class="tools">${actions}</div></div>`;
const badge=p=>`<span class="badge r${assess(p).rank}">${assess(p).label}</span>`;
const options=(items,val)=>items.map(s=>`<option ${s===val?'selected':''}>${esc(s)}</option>`).join('');
const openProfile=p=>`profile('${p.id}')`;
const editBtn=()=>btn(icon('edit')+'修改需求','editRules()','link');
const newFilters=()=>({q:'',source:'',tier:'',topic:'',field:'',stage:'',city:'',fans:'',engagement:'',recent:''});
let page=0, tab=0, filters=newFilters(),more=false,libTab=0,libQuery='',selected='',draftBrief='',timer;
function toast(text){
  const box=$('#notice');
  box.textContent=text;box.hidden=false;
  clearTimeout(timer);timer=setTimeout(()=>box.hidden=true,2600);
}
function dialog(title,body,style=''){
  modal.className=style;
  $('#detail').innerHTML=`<div class="row dialogTop"><h2 id="dialogTitle">${title}</h2><button aria-label="关闭" onclick="modal.close()" class="close">${icon('close')}</button></div>${body}`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function go(index){
  modal.close();$('#notice').hidden=true;page=index;render();window.scrollTo(0,0);
}
function switchTask(i){
  state.active=i;filters=newFilters();tab=0;selected='';draftBrief='';save();go(page);
}
function render(){
  $('nav').innerHTML=pages.map((s,i)=>`<button onclick="go(${i})" ${i===page?'aria-current="page"':''}>${s}</button>`).join('');
  $('#context').innerHTML=`<div class="tools">京东卫浴 <span>/</span><select aria-label="当前任务" onchange="switchTask(this.selectedIndex)">${options(products.map(s=>s+'焕新'),product()+'焕新')}</select></div>
    <div class="tools"><span id="storage">本地模拟 · ${canSave?'仅本机保存':'未能保存，刷新会丢失'}</span>${btn('重置演示','resetDemo()','link muted')}</div>`;
  [home,discovery,library,review,contactPage][page]();
}
function resetDemo(){
  dialog('重置演示数据？',`<p>将清除本浏览器中两个演示任务的入库、收藏、候选、复核和建联记录，恢复初始样本。</p><div class="actions">${btn('取消','modal.close()')}${btn('确认重置','resetAll()','danger')}</div>`);
}
function resetAll(){
  state=initialState();libTab=0;libQuery='';blind=null;more=false;page=0;switchTask(0);
}
function ribbon(){
  const ctx=$('canvas').getContext('2d');
  for(let i=0;i<72;i++){
    ctx.beginPath();ctx.moveTo(0,830+i*2);
    ctx.bezierCurveTo(530,720-i*11,710,-100+i*15,1260,110+i*3);
    ctx.strokeStyle=`hsla(${248+i},88%,68%,.34)`;ctx.lineWidth=1.8;ctx.stroke();
  }
}
function home(){
  const r=task().rules;
  const quick=['旧房翻新','适老改造','卫浴预算'];
  const top=ranked(merged()).filter(p=>assess(p).rank===0);
  const count=pool().filter(stale).length;
  content.innerHTML=`<div class="hero"><canvas width="1200" height="760" aria-hidden="true"></canvas>
    <div class="composer"><h1>今天想找什么样的达人？</h1>
    <form class="prompt" onsubmit="event.preventDefault();editRules(true)">
      <textarea id="brief" aria-label="推广需求" oninput="draftBrief=this.value" placeholder="比如，找正在翻新老房、能实拍${product()}安装的小红书素人…">${esc(draftBrief)}</textarea>
      <div class="row"><span class="scope">${icon('shelf')}自有库 + 外部发现</span><button class="primary">${icon('wand')}智能找人</button></div>
    </form>
    <div class="tools examples">试试${quick.map((s,i)=>btn(s,`useExample(${i})`)).join('')}</div></div></div>
    <div class="taskLine row"><div><strong>${product()}焕新</strong>${editBtn()}<p>${esc(r.text||'按已确认条件匹配')}</p></div>
      <div class="tools">${btn(`候选 <b>${task().pool.length}</b>${count?' · '+count+' 待重审':''}`,'go(3)')}${btn(`建联 <b>${contacts().length}</b>`,'go(4)')}</div></div>
    <div class="row subhead"><h2>本次优先推荐 <small>${top.length} 位</small></h2>${btn('查看全部达人 '+icon('arrow'),'discoverTab(1)','link')}</div>
    ${top.length?cards(top.slice(0,4)):empty('暂无优先人选，可以放宽条件或手动挑选。',editBtn())}`;
  ribbon();
}
function useExample(i){
  draftBrief=['找正在翻新老房的素人，实拍'+product()+'安装','找为父母做适老改造的家庭博主','找分享卫浴预算的达人，使用品牌素材做采购清单'][i];
  $('#brief').value=draftBrief;$('#brief').focus();
}
const checkGroup=(key,list,values)=>`<div class="tools choices">${list.map(x=>`<label><input type="checkbox" name="${key}" value="${x}" ${values.includes(x)?'checked':''}>${x}</label>`).join('')}</div>`;
function editRules(parse=false){
  const text=parse?draftBrief.trim():'';
  const i=/花洒/.test(text)?1:/马桶|坐便/.test(text)?0:state.active;
  const r=text?analyze(text):state.campaigns[i].rules;
  const number=(key,label,min)=>`<label>${label}<input name="${key}" type="number" min="${min}" step="${key==='limit'?1:'0.01'}" placeholder="待补充" value="${esc(r[key])}"></label>`;
  dialog('确认推广需求',`<form id="ruleForm" onsubmit="event.preventDefault();applyRules(this)">
    <label>需求原文<textarea name="text" rows="3">${esc(r.text)}</textarea></label>
    <div class="row"><small>${text?'已按关键词提取，请核对':'当前任务的设置'} · 仅演示两种商品</small>${btn('重新提取','draftBrief=this.form.elements.text.value;editRules(true)','link')}</div>
    <div class="fields"><label>推广商品<select name="product">${options(products,products[i])}</select></label>
    <label>合作形式<select name="method">${options(['不限形式','实景共创','品牌素材'],r.method)}</select></label></div>
    <div class="fields">${number('price','商品单价（元）',0)}${number('budget','合作预算（元）',0)}${number('limit','目标人数',1)}</div>
    <b>优先方向</b><small>　可多选，留空不限</small>${checkGroup('topics',subjects,r.topics)}
    <b>优先层级</b>${checkGroup('tiers',tiers,r.tiers)}
    <div class="hint">模拟建议 · 先查自有库，再合并外部结果。商品、方向、层级和合作形式参与推荐，价格、预算和目标人数仅作记录。变更筛选条件后需复核原判断。</div>
    <div class="actions">${btn('取消','modal.close()')}<button class="primary">开始匹配达人 ${icon('arrow')}</button></div></form>`);
}
function applyRules(form){
  const f=new FormData(form);
  const c=state.campaigns[products.indexOf(f.get('product'))];
  const next={...Object.fromEntries(f),tiers:f.getAll('tiers'),topics:f.getAll('topics')};
  delete next.product;
  if(['method','topics','tiers'].some(k=>JSON.stringify(c.rules[k])!==JSON.stringify(next[k])))c.revision++;
  c.rules=next;page=1;switchTask(state.campaigns.indexOf(c));
}
function cover(p){
  return `<span class="cover"><img src="covers/${isNewPost(p)?6585758:p.photo}.jpg" alt="" loading="lazy"><span>${p.topic} · 12-${date(p)}</span></span>`;
}
function pickBtn(p){
  if(rejected(p))return btn('拒绝停止','','',true);
  if(order(p))return btn('查看建联',`selected='${p.id}';go(4)`,'soft');
  return shortlisted(p)?btn(icon('tick')+'移出候选',`pick('${p.id}')`,'soft'):btn(icon('plus')+'加入候选',`pick('${p.id}')`,'outline');
}
function cards(list){
  return `<div class="cards">${list.map(p=>`<article class="card" data-id="${p.id}">
    <button class="cardInfo" onclick="${openProfile(p)}">${cover(p)}<span class="caption">
    <span class="by">${avatar(p)}<b>${p.name}</b><small>${fans(p)}</small></span>
    <strong>${latest(p)}</strong><span class="reason">${page===1&&tab!==0?badge(p)+' ':''}${assess(p).reason}</span></span></button>
    <div class="cardBar"><small>${source(p)}</small>${pickBtn(p)}</div>
    </article>`).join('')}</div>`;
}
function pick(id,onlySave=false){
  const p=byId.get(id), fresh=!owned(p);
  let msg;
  if(shortlisted(p)&&!onlySave){
    if(order(p))return;
    task().pool=task().pool.filter(x=>x!==id);
    msg='已移出本次候选，达人档案仍在库中';
  }else{
    admit(p,!onlySave);msg=onlySave?'已存入自有达人库':fresh?'已加入候选并存入自有库':'已加入当前任务候选';
  }
  save();render();
  if(modal.open)profile(id);else toast(msg);
}
function discoverTab(i){
  tab=i;filters=newFilters();more=false;go(1);
}
function matchQuery(p,q){
  return [p.name,p.id,p.note,p.previous,latest(p),p.topic,p.city,stage(p)].join(' ').toLowerCase().includes(q.toLowerCase().trim());
}
function visible(){
  const f=filters;
  return ranked(tab===2?pool():merged()).filter(p=>{
    if(tab===0&&assess(p).rank!==0)return false;
    if(f.source==='自有库'&&!owned(p)||f.source==='外部新发现'&&owned(p)||f.source==='外部命中'&&!externalHits.includes(p.id))return false;
    if(f.stage&&stage(p)!==f.stage||!matchQuery(p,f.q))return false;
    if(['city','tier','field','topic'].some(k=>f[k]&&p[k]!==f[k]))return false;
    if(f.fans&&f.fans!==(p.fans==null?'未知':p.fans<10000?'1 万以下':p.fans<100000?'1 万至 10 万':'10 万及以上'))return false;
    if(f.engagement&&(p.engagement==null||p.engagement<parseInt(f.engagement)))return false;
    return !f.recent||25-date(p)<parseInt(f.recent);
  });
}
function selectFilter(key,label,list){
  return `<select aria-label="${label}" onchange="filters.${key}=this.value;showMatches()"><option value="">${label}</option>${options(list,filters[key])}</select>`;
}
function tabs(names,action,current){
  return `<div class="tabs">${names.map((name,i)=>btn(name,`${action}(${i})`,i===current?'chosen':'')).join('')}</div>`;
}
function searchBox(label,value,handler){
  return `<label class="search">${icon('search')}<input type="search" aria-label="${label}" value="${esc(value)}" placeholder="${label}" oninput="${handler}"></label>`;
}
function discovery(){
  const r=task().rules, dupe=externalHits.filter(id=>state.library.includes(id)).length;
  content.innerHTML=heading('达人发现',editBtn())+
    `<div class="summary"><b>${product()}焕新</b>　${[...r.topics,...r.tiers,r.method].join(' · ')}${r.limit?' · 目标 '+esc(r.limit)+' 位':''}
    <p>自有库 ${state.library.length} 位，外部模拟命中 ${externalHits.length} 位，合并 ${dupe} 位重复达人，共 ${merged().length} 位</p></div>
    ${tabs(['AI 推荐','全部达人','已加入候选 '+task().pool.length],'discoverTab',tab)}
    <div class="filters">
    ${searchBox('搜索昵称、作品或代号',filters.q,'filters.q=this.value;showMatches()')}
    ${selectFilter('source','全部来源',['自有库','外部新发现','外部命中'])}
    ${selectFilter('stage','装修阶段',[...new Set(creators.map(stage))])}
    ${selectFilter('tier','达人层级',tiers)}${selectFilter('topic','内容方向',subjects)}
    ${btn(icon('filter')+(more?'收起':'更多筛选'),'more=!more;discovery()')}${btn('重置','filters=newFilters();discovery()','link')}
    ${more?`<div class="tools extra">${selectFilter('field','达人类型',['同业','异业'])}
    ${selectFilter('city','地区',[...new Set(creators.map(p=>p.city))])}${selectFilter('fans','粉丝量',['1 万以下','1 万至 10 万','10 万及以上','未知'])}
    ${selectFilter('engagement','平均互动',['100 以上','500 以上','1000 以上'])}
    ${selectFilter('recent','最近活跃',['3 天内','7 天内'])}<small>以模拟日期 12 月 25 日为准</small></div>`:''}</div>
    <div id="matches"></div>
    <div class="dock row"><div>候选 <b>${task().pool.length}</b> 位 <small>外部达人加入候选后自动入库</small></div>${btn('进入智能筛选 '+icon('arrow'),'go(3)','primary',!task().pool.length)}</div>`;
  showMatches();
}
function showMatches(){
  const rows=visible();
  const count=rows.filter(p=>!shortlisted(p)&&!rejected(p)).length;
  $('#matches').innerHTML=`<div class="row count"><span>${rows.length} 位${tab===0?'优先推荐 · 先展示库内达人':''}</span>
    ${count?btn('加入当前结果（'+count+'）','pickAll()','link'):''}</div>`+
    (rows.length?cards(rows):empty('没有符合条件的达人',btn('查看全部达人','discoverTab(1)','outline')));
}
function pickAll(){
  for(const p of visible())if(!rejected(p))admit(p,true);
  save();render();toast(`本次候选共 ${task().pool.length} 位`);
}
function timeline(p){
  const notes=[[p.day-7,p.previous],[p.day,p.note]];
  if(isNewPost(p))notes.push([25,latest(p)]);
  return `<ol class="timeline">${notes.map(([d,s],i)=>`<li><small>12-${d}　${p.id}-N${i+1}</small><p>${s}</p></li>`).reverse().join('')}</ol>`;
}
function toggleStar(id){
  const p=byId.get(id);
  if(starred(p))state.stars=state.stars.filter(x=>x!==id);
  else{admit(p,false);state.stars.push(id)}
  save();render();profile(id);
}
function simulate(id){
  if(id==='A01')state.installed=!state.installed;
  if(id==='A03')state.missing=!state.missing;
  save();render();if(modal.open)profile(id);
}
function simulator(p){
  if(p.id==='A01')return btn(state.installed?'撤回完工模拟':'模拟收到完工新帖',"simulate('A01')",'link');
  if(p.id==='A03')return btn(state.missing?'恢复受众证据':'移除受众证据',"simulate('A03')",'link');
  return '';
}
function profile(id){
  const p=byId.get(id),a=assess(p);
  const records=state.campaigns.map((c,i)=>{
    const o=c.orders[id],d=c.decisions[id];
    if(!d&&!o&&!c.pool.includes(id))return '';
    return `<article><b>${products[i]} · ${o?.status||d?.value||'候选中'}</b>
      ${d?[...d.history,d].map(item=>`<p>${item.suggestion} → 商务${item.value}　${esc(item.reason)}</p>`).join(''):''}
      ${o?`<small>${o.events.map(esc).join(' → ')}</small>`:''}</article>`;
  }).join('');
  dialog(p.name,`<div class="by">${avatar(p)}${p.id}　${p.city} · ${p.field} · ${p.tier} · ${fans(p)}</div>
    <p>${source(p)}　近十篇平均互动 ${p.engagement??'未知'}</p>
    <div class="summary">${badge(p)}　${product()} · ${stage(p)}
      <p>${a.reason}</p><p>待核实 · ${p.question}</p></div>
    <div class="row subhead"><h3>作品时间线</h3>${simulator(p)}</div>${timeline(p)}
    <h3>受众线索</h3><p>${audience(p)||'未知，暂无可用评论'}</p>
    <small>模拟评论仅作需求线索，受众占比和合作意愿未知。</small>
    <h3>任务记录</h3>${records||'<small>暂无合作或复核记录</small>'}
    <div class="actions">${btn(icon('star')+(starred(p)?'已收藏':'收藏'),`toggleStar('${id}')`,starred(p)?'soft':'')}
    ${!owned(p)?btn('存入达人库',`pick('${id}',true)`):''}${pickBtn(p)}</div>`,'drawer');
}
function libChange(i){libTab=i;libQuery='';library()}
function library(){
  content.innerHTML=heading('达人库',btn('发现新达人 '+icon('arrow'),'discoverTab(1)','outline'))+
    `<div class="row">${tabs(['全部 '+state.library.length,'达人动态','收藏 '+state.stars.length,'建联记录'],'libChange',libTab)}
     ${searchBox('搜索库内达人',libQuery,'libQuery=this.value;libraryResults()')}</div>
     <div id="libList"></div>`;
  libraryResults();
}
function libraryResults(){
  const list=state.library.map(id=>byId.get(id)).filter(p=>matchQuery(p,libQuery)&&
    (libTab!==2||starred(p))&&(libTab!==3||state.campaigns.some(c=>c.orders[p.id]))).sort((a,b)=>date(b)-date(a));
  const test=libTab===1?`<div class="summary">模拟动态 · 查看更新对推荐的影响
    <div class="tools">小鹿 ${simulator(byId.get('A01'))}　桃子 ${simulator(byId.get('A03'))}</div></div>`:'';
  $('#libList').innerHTML=test+(list.length?`<div class="sheet">${list.map(p=>`<article class="dataRow">
    <button class="person" onclick="${openProfile(p)}">${avatar(p)}<span><b>${p.name}</b><small>${p.id} · ${fans(p)}</small></span></button>
    <button class="story" onclick="${openProfile(p)}">${latest(p)}<small>12-${date(p)} · ${source(p)}${starred(p)?' · 已收藏':''}</small></button>
    <div>${badge(p)}<small>${libTab===3?state.campaigns.map((c,i)=>c.orders[p.id]?products[i]+' '+c.orders[p.id].status:'').filter(Boolean).join(' · '):assess(p).reason}</small></div>
    ${pickBtn(p)}</article>`).join('')}</div>`:empty('当前没有匹配的档案',btn('查看全部档案','libChange(0)')));
}
function review(){
  const list=ranked(pool()),n=draftable().length;
  const limit=task().rules.limit;
  const approved=list.filter(approval).length;
  content.innerHTML=heading('智能筛选',btn('继续选人','discoverTab(1)','link')+btn('独立盲评','startBlind()','',!list.length));
  if(!list.length){
    content.innerHTML+=empty('本次任务暂无候选达人',btn('去达人发现','discoverTab(0)','primary'));return;
  }
  content.innerHTML+=`<div class="summary row"><b>${product()} · 候选 ${list.length} 位</b>
    <span>${levels.map((l,i)=>l+' '+list.filter(p=>assess(p).rank===i).length).join('　')}</span>
    <b>商务通过 ${approved}${limit?' / 目标 '+esc(limit):''} 位</b></div>
    <div class="sheet">${list.map(p=>{
      const vote=decision(p),o=order(p);
      return `<article class="dataRow reviewRow" data-id="${p.id}">
        <button class="person" onclick="${openProfile(p)}">${avatar(p)}<span><b>${p.name}</b><small>${p.id} · ${fans(p)}</small></span></button>
        <div>${stage(p)}<small>${p.tier} · ${p.topic}</small></div>
        <button class="story" onclick="${openProfile(p)}">${badge(p)}<small>${assess(p).reason}</small></button>
        <div>${stale(p)?'<strong class="warn">需重审</strong> ':''}${vote?'商务'+vote.value:'待复核'}<small>${esc(vote?.reason)||o?.status||''}</small></div>
        <div class="tools">${rejected(p)||terminal.includes(o?.status)?btn('查看记录',openProfile(p)):
        btn(vote?'调整判断':'复核',`judge('${p.id}')`,'outline')}${o?btn('建联',`selected='${p.id}';go(4)`,'link'):btn('移出',`pick('${p.id}')`,'link muted')}</div>
      </article>`;
    }).join('')}</div>
    <div class="row dock"><small>仅将已通过且未建单的候选人转入建联</small>
     ${btn(n?`生成 ${n} 份建联草稿`:'查看建联管理','batch()','primary',!n&&!contacts().length)}</div>`;
}
function batch(){
  selected=draftable()[0]?.id||'';createOrders();save();go(4);
}
function judge(id){
  const p=byId.get(id),a=assess(p);
  dialog('商务复核 · '+p.name,`<div class="summary">${badge(p)}　${a.reason}
    <p>待核实 · ${p.question}</p></div>${timeline(p)}
    <p>受众线索 · ${audience(p)||'未知'}</p>
    ${decision(p)?`<p>上次判断 · ${decision(p).value}　${esc(decision(p).reason)}</p>`:''}
    <form onsubmit="event.preventDefault();submitVote('${id}',event.submitter.value)">
    <label>复核原因 <small>暂缓、驳回或与建议不同时必填</small>
    <input id="reason" oninput="this.setCustomValidity('')" placeholder="补充证据或记录分歧"></label>
    <div class="actions"><button value="驳回">驳回</button><button value="暂缓">暂缓</button><button value="通过" class="primary">通过</button></div></form>`);
}
function submitVote(id,value){
  const p=byId.get(id),why=$('#reason');
  if((value!=='通过'||assess(p).rank!==0)&&!why.value.trim()){
    why.setCustomValidity('请说明复核原因');why.reportValidity();return;
  }
  record(p,value,why.value.trim());save();modal.close();render();
}
// 盲评按代号独立排序，结束前隐藏页面上的推荐。评测结果仅用于对照。
let blind=null;
function startBlind(){
  const rows=pool().sort((a,b)=>a.id.localeCompare(b.id));
  blind={rows,started:Date.now(),votes:[]};blindView();
}
function blindView(){
  const {rows,votes,started}=blind,p=rows[votes.length];
  if(!p){
    const recommended=rows.filter(x=>assess(x).rank===0);
    const accepted=votes.filter((v,i)=>assess(rows[i]).rank===0&&v.value==='认可').length;
    dialog('盲评对照',`<p>推荐中认可 ${recommended.length?accepted+' / '+recommended.length:'暂无推荐'}　耗时 ${Math.round((Date.now()-started)/1000)} 秒</p>
      <small>仅作本轮对照，不改变商务判断。</small>${rows.map((x,i)=>`<article>${x.id} · ${votes[i].value}　${badge(x)}
        <p>${esc(votes[i].why)}　${assess(x).reason}</p></article>`).join('')}`,'blind');
    return;
  }
  dialog(`独立盲评　${votes.length+1} / ${rows.length}`,`<small>仅本轮有效，关闭即退出。提交全部后显示建议。</small>
    <h3>${p.id} · ${p.tier} · ${fans(p)}</h3>${timeline(p)}<p>受众线索 · ${audience(p)||'未知'}</p>
    <label>判断依据<input id="reason" placeholder="暂缓或驳回时必填" oninput="this.setCustomValidity('')"></label>
    <div class="actions">${['驳回','暂缓','认可'].map(x=>btn(x,`blindVote('${x}')`,x==='认可'?'primary':'')).join('')}</div>`,'blind');
}
function blindVote(value){
  const field=$('#reason'),why=field.value.trim();
  if(value!=='认可'&&!why){field.setCustomValidity('请填写原因');field.reportValidity();return}
  blind.votes.push({value,why});blindView();
}
function contactPage(){
  const list=contacts();
  content.innerHTML=heading('建联管理',btn('返回智能筛选','go(3)','link'));
  if(!list.length){
    content.innerHTML+=empty('还没有建联单。先在智能筛选中通过候选人，再生成草稿。',btn('查看候选','go(3)','primary'));return;
  }
  if(!list.some(p=>p.id===selected))selected=list[0].id;
  const p=byId.get(selected),o=order(p);
  const closed=terminal.includes(o.status),blocked=!approval(p)||rejected(p);
  const ready=o.status==='待审核';
  const next=ready?'确认渠道并审核':o.status==='待联系'?'模拟已联系':'模拟回复';
  content.innerHTML+=`<div class="split"><div class="sheet contactList">${list.map(x=>
    btn(`${avatar(x)}<span>${x.name}<small>${order(x).status}${!approval(x)&&!terminal.includes(order(x).status)?' · 已暂停':''}</small></span>`,`selected='${x.id}';contactPage()`,selected===x.id?'soft':'')).join('')}</div>
    <section><div class="row"><h2>${p.name} · ${o.status}</h2>${btn('查看档案',openProfile(p),'link')}</div>
    <p>负责人 · ${closed?(o.status==='拒绝停止'?'停止跟进':'商务接手'):'李春江'}　${product()}焕新</p>
    ${!closed&&blocked?`<div class="hint">${rejected(p)?'已明确拒绝，停止跟进。':'当前判断未通过或已变化，已暂停建联。'+btn('重新复核',`judge('${p.id}')`,'link')}</div>`:''}
    <div class="fields"><label>建联渠道<select id="channel" ${!ready||blocked?'disabled':''} onchange="changeChannel(this.value)">
    <option value="">请选择渠道</option>${options(['小红书私信','蒲公英邀约','商务已有渠道'],o.channel)}</select></label>
    <label>合作形式<select ${!ready||blocked?'disabled':''} onchange="changeMode(this.value)">${options(['实景共创','品牌素材'],o.mode)}</select></label></div>
    <label>邀约草稿<textarea id="draft" rows="5" ${!ready||blocked?'readonly':''} oninput="updateDraft(this.value)">${esc(o.drafts[o.mode])}</textarea></label>
    <small>仅模拟记录，全程不会发送消息。${ready?'审核前可编辑，修改自动保存在本地。':''}</small>
    <div class="actions">${!closed&&!rejected(p)?btn('模拟拒绝','advance(true)','link muted'):''}
    ${!closed&&!blocked?btn(next,'advance(false)','primary'):''}</div>
    <h3>跟进记录</h3><ol class="timeline">${o.events.map(x=>`<li>${esc(x)}</li>`).join('')}</ol></section></div>`;
}
function changeChannel(value){task().orders[selected].channel=value;save()}
function changeMode(value){task().orders[selected].mode=value;save();contactPage()}
function updateDraft(value){const o=task().orders[selected];o.drafts[o.mode]=value;save()}
function advance(stop){
  const p=byId.get(selected),o=order(p);
  if(!o||terminal.includes(o.status)||rejected(p))return;
  if(stop){
    o.status='拒绝停止';
    o.events.push('拒绝本次邀约，停止跟进');
  }else{
    if(!approval(p))return;
    if(!o.channel){toast('请先选择建联渠道');$('#channel').focus();return}
    if(!o.drafts[o.mode].trim()){toast('请填写邀约草稿');$('#draft').focus();return}
    o.status={'待审核':'待联系','待联系':'已联系','已联系':'已回复转商务'}[o.status];
    o.events.push(`${o.channel} · ${o.status}`);
  }
  save();render();
}
render();
