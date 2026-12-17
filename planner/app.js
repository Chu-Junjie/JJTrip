'use strict';
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const icon=(id)=>`<svg class="icon" aria-hidden="true"><use href="#i${id}"/></svg>`;
document.querySelectorAll('[data-i]').forEach(i=>i.outerHTML=icon(i.dataset.i));
const button=(action,label,i='',cls='',idx='')=>`<button type="button" data-action="${action}" data-n="${idx}" class="${cls}">${i?icon(i):''}${label}</button>`;
const tool=(action,label,i,n='')=>`<button type="button" data-action="${action}" data-n="${n}" title="${label}" aria-label="${label}" class="tool">${icon(i)}</button>`;
const row=(action,label,i,n='')=>button(action,esc(label)+icon('ChevronRight'),i,'row',n);
const modal=$('#modal');
let state,locked=false,last,notice,results=[],pendingPoint,editTrip=false;
try{
  last=localStorage.getItem(KEY);
  if(last)state=validate(JSON.parse(last));
  else if(localStorage.getItem(LEGACY)){
    try{state=fromClassic(JSON.parse(localStorage.getItem(LEGACY)))}catch{}
  }
}catch{locked=true}
state??={trips:[sample()],active:0,day:0,favorites:[]};
const trip=()=>state.trips[state.active];
const day=()=>trip().days[state.day];
const cost=d=>Math.round(d.stops.reduce((sum,p)=>sum+p.cost,0)*100)/100;
const money=n=>(({CNY:'¥',USD:'US$',HKD:'HK$',JPY:'JP¥',EUR:'€',SGD:'S$',GBP:'£'})[trip().money]||trip().money+' ')+Number(n.toFixed(2)).toLocaleString('zh-CN');
const same=(a,b)=>a.name===b.name && a.lat===b.lat && a.lng===b.lng && a.city===b.city;
const saved=p=>state.favorites.some(q=>same(p,q));
function toast(s){
  clearTimeout(notice);$('#toast').hidden=false;$('#toast').textContent=s;
  notice=setTimeout(()=>$('#toast').hidden=true,4200);
}
function open(title,html){
  modal.innerHTML=`<div class="title"><h2 id="heading">${esc(title)}</h2>${tool('close','关闭','X')}</div><div class="content">${html}</div>`;
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
function close(){modal.close()}
function save(fn,refit=true){
  const prev=structuredClone(state);
  try{
    if(locked || localStorage.getItem(KEY)!==last)throw Error('本地存档已变化或无法读取，请导出备份后刷新');
    fn();
    const raw=JSON.stringify(state);
    localStorage.setItem(KEY,raw); last=raw;
  }catch(e){
    state=prev;
    alert(e.name==='QuotaExceededError'?'本机空间不足，请先导出文件。此次修改没有保存。':e.message);
    return false;
  }
  close();render(refit);return true;
}
function selectTrip(i){state.active=i;state.day=0}
function render(refit=true){
  const t=trip(),d=day();
  $('#banner').className=t.city.includes('香港')?'hongkong':'world';
  $('#banner').innerHTML=`<div class="tripLine"><button data-action="trips" title="切换行程"><h1>${esc(t.name)}</h1>${icon('ChevronDown')}</button>${tool('edit-trip','编辑行程','Pencil')}</div>
    <button data-action="edit-trip" class="tripDate">${icon('CalendarDays')}${t.start.replaceAll('-','.')} – ${shortDate(datePlus(t.start,t.days.length-1)).replace('/','.')} <b>·</b> ${t.days.length} 天</button>
    <button data-action="overview" class="budget">${icon('Wallet')}${money(t.days.reduce((n,d)=>n+cost(d),0))} <i>·</i> 行程总计 ${icon('ChevronRight')}</button>`;
  $('#days').innerHTML=t.days.map((_,i)=>button('day',`第 ${i+1} 天<small>${shortDate(datePlus(t.start,i))}</small>`,'',i===state.day?'selected':'',i)).join('')+tool('more-day','增加一天','Plus');
  const selected=$('#days .selected');
  if(selected.offsetLeft+selected.clientWidth>$('#days').scrollLeft+$('#days').clientWidth||selected.offsetLeft<$('#days').scrollLeft)$('#days').scrollLeft=selected.offsetLeft-16;
  $('#daily').innerHTML=`<button data-action="day-edit"><strong>${esc(d.name||t.city)}</strong>${icon('Pencil')}</button><button data-action="overview"><small>${d.stops.length} 站 · ${money(cost(d))}</small></button>`;
  $('#stops').innerHTML=d.stops.map((p,i)=>{
    const prev=d.stops[i-1],dist=prev&&distance(prev,p);
    return `<div class="item">
      ${prev?button('leg',esc([p.mode||'交通',p.duration,dist&&'直线 '+dist].filter(Boolean).join(' · ')),modes[p.mode]||'ArrowDown','leg',i):''}
      <article><button class="num" data-action="focus" data-n="${i}" aria-label="地图查看第 ${i+1} 站">${i+1}</button>
      <button class="stop" data-action="detail" data-n="${i}">
        <span class="type type-${types[p.type]}">${icon(types[p.type])}</span>
        <span class="copy"><strong>${esc(p.name)}</strong><small>${icon('Clock3')}${p.time||'待定'} <i>·</i> ${p.type}${p.cost?' <i>·</i> '+money(p.cost):''}${point(p)?'':' · 待定位'}</small></span>
      </button>${tool('edit-stop','编辑'+esc(p.name),'MoreHorizontal',i)}</article></div>`;
  }).join('')||`<div class="empty">${icon('MapPinPlus')}<b>今天想去哪里？</b>搜索地点、在地图选点，或手动添加。</div>`;
  $('#legend').innerHTML=`<b></b> 第 ${state.day+1} 天 <em></em> 直线示意`;
  updateMap(refit);
}
function navigateLink(p){
  const q=point(p)?p.lat+','+p.lng:[p.city,p.name,p.address].filter(Boolean).join(' ');
  return `<a class="secondary" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}">${icon('Navigation')}在地图中打开</a>`;
}
function detail(i){
  const p=day().stops[i];
  highlight(i);
  open(p.name,`<p class="muted">第 ${state.day+1} 天　${p.time||'时间待定'}　${p.type}　${money(p.cost)}</p>
    ${[p.address,p.note,p.hours,p.photoTip&&'拍照建议　'+p.photoTip].filter(Boolean).map(x=>`<p class="note">${esc(x)}</p>`).join('')}
    <div class="line">${navigateLink(p)}${button('favorite',saved(p)?'已收藏':'收藏','Heart',saved(p)?'liked secondary':'secondary',i)}</div>
    ${button('edit-stop','编辑地点与时间','Pencil','primary full',i)}`);
}
const field=(label,name,value='',attrs='')=>`<label>${label}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const select=(label,name,value,options)=>`<label>${label}<select name="${name}">${options.map(([val,title])=>`<option value="${esc(val)}" ${String(value)===String(val)?'selected':''}>${esc(title)}</option>`).join('')}</select></label>`;
const submit=s=>`<button class="primary full" type="submit">${s}</button>`;
function form(title,html,fn){
  open(title,`<form id="edit">${html}</form>`);
  $('#edit').onsubmit=e=>{e.preventDefault();fn(Object.fromEntries(new FormData(e.target)))};
}
function tripForm(edit=false){
  editTrip=edit;
  const t=edit?trip():{};
  pendingPoint=point(t)?{lat:t.lat,lng:t.lng}:null;
  form(edit?'编辑行程':'新建行程',`<div class="line end"><div class="grow">${field('目的地','city',t.city,'required maxlength="80" placeholder="城市、地区或多个目的地"')}</div>${button('find-city','查地图','Search','secondary')}</div>
    <div id="matches" class="matches"></div>
    ${field('行程名称','name',t.name,'maxlength="80" placeholder="可选，留空自动命名"')}
    <div class="grid">${field('出发日期','start',t.start||datePlus('',0),'required type="date" min="1900-01-01" max="9998-12-31"')}
    ${field('天数','length',t.days?.length||3,'required type="number" min="1" max="366"')}</div>
    ${field('记账币种','money',t.money||'CNY','required list="currency" maxlength="3" pattern="[A-Za-z]{3}"')}<datalist id="currency">${['CNY','USD','EUR','HKD','MOP','SGD','JPY','THB','GBP','MYR','KRW','AUD','TWD','CAD'].map(v=>`<option value="${v}">`).join('')}</datalist>
    <p class="muted">可直接填写任何目的地。创建时将通过 Photon 查找首站，也可点「查地图」自行选择。更换币种不会换算金额。</p>
    ${submit(edit?'保存修改':'创建行程')}
    ${edit?button('delete-trip','删除行程','Trash2','danger'):''}`,f=>{
    const city=f.city.trim(),n=+f.length;if(!city)return alert('请填写目的地');
    if(edit&&t.days.slice(n).some(d=>d.stops.length||d.name)&&!confirm('缩短行程将删除超出天数的安排，确定继续？'))return;
    const old=guide.find(p=>p.city===city);
    const pos=pendingPoint||(old?{lat:old.lat,lng:old.lng}:{});
    const next={city,...pos,start:f.start,money:f.money.toUpperCase(),name:f.name.trim()||city+n+'日游',
      days:Array.from({length:n},(_,i)=>t.days?.[i]||emptyDay())};
    const created=save(()=>{if(edit){state.trips[state.active]=next;state.day=Math.min(state.day,n-1)}else{state.trips.push(next);selectTrip(state.trips.length-1)}});
    if(created&&!point(next)&&!edit){
      const initial=map.getCenter();
      lookup(city.split(/[,，、→]/)[0],true).then(list=>{
        if(!list.length)throw Error();
        if(!state.trips.includes(next))return;
        const refit=trip()===next&&map.getCenter().equals(initial)&&!modal.open&&!picking&&!day().stops.some(point);
        if(refit)save(()=>Object.assign(next,{lat:list[0].lat,lng:list[0].lng}));
      }).catch(()=>{if(trip()===next&&!modal.open)toast('未能定位首站，行程已创建。可搜索地点或手动添加。')});
    }
  });
  $('[name=city]').oninput=()=>{pendingPoint=null;$('#matches').innerHTML=''};
  $('[name=city]').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();findCity()}};
}
function swap(i,by){
  const stops=day().stops;
  if(!stops[i+by])return;
  if(save(()=>{[stops[i],stops[i+by]]=[stops[i+by],stops[i]];clearLegs(stops,i,i+1,i+by,i+by+1)}))stopForm(i+by);
}
function clearLegs(stops,...indices){for(const i of indices)if(stops[i])Object.assign(stops[i],{mode:'',duration:''})}
function stopForm(i=-1,p=i<0?{}:day().stops[i]){
  const adding=i<0,stops=day().stops;
  form(adding?'添加地点':'编辑地点',`
  ${adding?'':`<div class="line">${i>0?button('up','上移','ArrowUp','secondary',i):''}${i<stops.length-1?button('down','下移','ArrowDown','secondary',i):''}${button('remove','移除','Trash2','danger',i)}</div>`}
  ${field('地点名称','name',p.name,'required maxlength="100" placeholder="想去的地方"')}
  <div class="grid">${select('放入行程','day',state.day,trip().days.map((d,i)=>[i,'第 '+(i+1)+' 天 · '+shortDate(datePlus(trip().start,i))]))}
  ${select('类型','type',p.type||'景点',Object.keys(types).map(k=>[k,k]))}
  ${field('到达时间','time',p.time,'type="time"')}${field('预计花费（'+trip().money+'）','cost',p.cost||'','type="number" min="0" max="1000000000" step="0.01" placeholder="0"')}</div>
  ${field('地址','address',p.address,'maxlength="240" placeholder="可选"')}
  <label>备注<textarea name="note" rows="2" maxlength="1500" placeholder="预订、必吃菜或拍照建议">${esc(p.note)}</textarea></label>
  ${adding?'':button('reposition','在地图上重新选点','MapPin','secondary full',i)}
  <details><summary>${point(p)?'查看或修改坐标':'填写坐标（可选）'}</summary><div class="grid">
  ${field('纬度','lat',p.lat,'type="number" min="-90" max="90" step="any"')}
  ${field('经度','lng',p.lng,'type="number" min="-180" max="180" step="any"')}</div></details>
  ${submit(adding?'加入行程':'保存地点')}`,f=>{
    if(!f.name.trim())return alert('请填写地点名称');
    if(Boolean(f.lat)!==Boolean(f.lng))return alert('请同时填写经度和纬度');
    const next=stopData({...p,...f,city:p.city||trip().city,lat:f.lat?+f.lat:null,lng:f.lng?+f.lng:null});
    save(()=>{
      if(!adding&&state.day===+f.day)stops[i]=next;
      else{
        if(!adding){stops.splice(i,1);clearLegs(stops,i)}
        state.day=+f.day;day().stops.push({...next,mode:'',duration:''});
      }
    });
  });
}

let searchID=0;
async function lookup(q,cityOnly=false){
  const params=new URLSearchParams({q,limit:'8'});
  if(!cityOnly){
    const pos=map.getCenter();params.set('lat',pos.lat);params.set('lon',pos.lng);
  }
  const res=await fetch('https://photon.komoot.io/api/?'+params,{signal:AbortSignal.timeout(10500)});
  if(!res.ok)throw Error();
  return (await res.json()).features.map(f=>{
    const p=f.properties,[lng,lat]=f.geometry.coordinates;
    const type=({restaurant:'餐厅',cafe:'小吃',hotel:'酒店',museum:'博物馆',park:'公园',station:'交通',aerodrome:'机场'})[p.osm_value]||'景点';
    return {lat,lng,name:p.name||p.street,type,city:p.city||p.name,address:[...new Set([p.country,p.state,p.city,p.district,p.street,p.housenumber].filter(Boolean))].join(' · ')};
  }).filter(p=>p.name&&point(p));
}
function resultHtml(list,action='result'){
  results=list;
  return list.map((p,i)=>button(action,`<span class="copy"><strong>${esc(p.name)}</strong><small>${esc(p.address||p.city||p.type)}</small></span>`+icon('Plus'),types[p.type]||'MapPin','row result',i)).join('');
}
async function findCity(){
  const el=$('#matches'),input=$('[name=city]'),q=input.value.trim(),id=++searchID;
  if(!q)return input.focus();
  el.textContent='正在查询地图…';
  try{
    const list=await lookup(q,true);
    if(id===searchID&&input.value.trim()===q&&el.isConnected)el.innerHTML=resultHtml(list,'city')||'没有找到匹配项，可以直接创建。';
  }catch{if(id===searchID)el.textContent='地图暂不可用，仍可直接保存目的地。'}
}
function search(){
  open('添加地点',`<form id="query" class="line"><input aria-label="搜索地点" type="search" placeholder="输入城市、景点或地址" autofocus><button class="primary">搜索</button></form>
    <div class="line">${button('manual','手动添加','Pencil','secondary')}${button('pick','地图选点','MapPinPlus','secondary')}${button('favorites','收藏夹','Heart','secondary')}</div>
    <div id="matches"></div><p class="muted">提交搜索时联网查询 Photon · © OpenStreetMap 贡献者</p>`);
  const input=$('#query input'),el=$('#matches');
  const local=()=>{
    searchID++;
    const q=input.value.toLowerCase().trim();
    const list=guide.filter(p=>q?[p.name,p.city,p.address,p.type].join(' ').toLowerCase().includes(q):trip().city.includes(p.city));
    el.innerHTML=`<h3>${q?'本地地点':'目的地推荐'}</h3>`+(resultHtml(list)||'输入名称后点搜索，或直接手动添加。');
    return list;
  };
  local();input.oninput=local;
  $('#query').onsubmit=async e=>{
    e.preventDefault();const q=input.value.trim(),matches=local(),id=++searchID;
    if(!q)return;
    el.insertAdjacentHTML('afterbegin','<p class="muted">正在查找…</p>');
    try{
      const list=await lookup(q);
      if(id===searchID&&el.isConnected)el.innerHTML='<h3>搜索结果</h3>'+(resultHtml([...matches,...list])||'没有找到结果，请补充城市或手动添加。');
    }catch{
      if(id===searchID&&el.isConnected)el.innerHTML='<p>在线查询暂不可用，可手动添加或选点。</p>'+resultHtml(matches);
    }
  };
}
function backups(){
  const c=recovery();
  open('存档与备份',`<h3>本机存档</h3><p class="muted">行程与收藏自动保存在当前浏览器。清除浏览数据前请先备份。</p>
    <div class="line">${button('export','导出文件','Download','secondary')}${button('import','导入文件','Upload','secondary')}</div>
    ${button('legacy','从手绘版导入路线和收藏','History','row')}
    <h3>加密云备份</h3><p class="muted">仅在点击备份时上传全部新版行程和收藏。每次备份会替换上次快照。恢复码能读取和修改备份，请私密保管，遗失无法找回。</p>
    ${c.code?`<p class="muted">上次操作　${esc(c.date)}</p>${button('show-code','查看恢复码','LockKeyhole','row')}`:''}
    ${button('push',c.code?'更新云备份':'创建云备份','CloudUpload','primary full')}
    ${button('pull','使用恢复码取回','CloudDownload','secondary full')}
    ${c.code?button('erase','删除云端备份','Trash2','danger'):''}<p id="status" role="status"></p>`);
}
function showCode(code){
  open('请保存恢复码',`<p>在另一台设备上打开「存档与备份」，选择「使用恢复码取回」。请勿分享恢复码。</p>
    ${field('恢复码','code',code,'readonly')}${button('copy','复制恢复码','Copy','primary full')}`);
}
async function sync(action,code){
  const c=recovery(),info=$('#status');
  if(action==='erase'&&!confirm('删除云端备份？本机行程会保留。'))return;
  if(action==='push'&&c.code&&!confirm('使用当前本机数据替换上次云备份？'))return;
  const controls=[...modal.querySelectorAll('button')];controls.forEach(b=>b.disabled=true);
  modal.oncancel=e=>e.preventDefault();
  info.textContent='正在连接… 免费服务休眠后唤醒可能需要约一分钟。';
  try{
    code ||= c.code||encode(crypto.getRandomValues(new Uint8Array(32)));
    const result=await cloud(({push:'PUT',pull:'GET',erase:'DELETE'})[action],code,action==='pull'?null:c.version,state);
    if(action==='erase'){
      localStorage.removeItem(CLOUD_KEY); close();toast('云端备份已删除');return;
    }
    if(action==='pull'&&!replaceData(result.data)) {info.textContent='本机数据未更改';return}
    try{localStorage.setItem(CLOUD_KEY,JSON.stringify({code,version:result.version,date:new Date().toLocaleString()}))}
    catch{showCode(code);return}
    if(action==='push')showCode(code);
    else toast('已恢复云备份');
  }catch(e){
    info.textContent=e instanceof TypeError?'网络连接失败，本机行程已保留':e.message;
  }finally{controls.forEach(b=>b.disabled=false);modal.oncancel=null}
}
function replaceData(next){
  if(!confirm(`将用 ${next.trips.length} 个行程和 ${next.favorites.length} 个收藏替换本机新版存档。确定已备份现有内容？`))return false;
  return save(()=>state=next);
}
$('#upload').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  try{
    if(file.size>15*1024*1024)throw Error();
    const d=JSON.parse(await file.text());replaceData(d.cities?fromClassic(d):validate(d));
  }catch{alert('无法读取，请使用 JJTrip 导出的有效 JSON 存档。')}
};
function act(action,n){
  const d=day(),t=trip(),p=d.stops[n];
  switch(action){
    case 'new':return tripForm();
    case 'edit-trip':return tripForm(true);
    case 'trips':return open('我的行程',state.trips.map((v,i)=>row('select',v.name+' · '+v.days.length+' 天',state.active===i?'CircleCheck':'CalendarDays',i)).join('')+button('new','新建行程','Plus','primary full'));
    case 'select':return save(()=>selectTrip(n));
    case 'delete-trip':
      if(confirm('确定删除「'+t.name+'」？'))save(()=>{state.trips.splice(state.active,1);if(!state.trips.length)state.trips.push(sample());selectTrip(0)});
      return;
    case 'day':$('#stops').scrollTop=0;return save(()=>state.day=n);
    case 'more-day':
      if(t.days.length>=366)return toast('单次行程最多 366 天');
      return save(()=>{state.day=t.days.length;t.days.push(emptyDay())});
    case 'day-edit':return form('第 '+(state.day+1)+' 天',field('当天主题','name',d.name,'maxlength="80" placeholder="例如 京都小巷漫步"')+submit('保存')+(t.days.length>1?button('delete-day','删除这一天','Trash2','danger'):''),f=>save(()=>d.name=f.name.trim(),false));
    case 'delete-day':
      if(t.days.length>1&&confirm('删除当天所有地点并将之后的日程提前一天？'))save(()=>{t.days.splice(state.day,1);state.day=Math.min(t.days.length-1,state.day)});
      return;
    case 'overview':return open('行程开销',t.days.map((d,i)=>row('day',`第 ${i+1} 天　${d.stops.length} 站　${money(cost(d))}`,'CalendarDays',i)).join('')+`<h3>预计合计　${money(t.days.reduce((s,d)=>s+cost(d),0))}</h3><p class="muted">按地点记录的预计费用汇总。示例费用和耗时仅供行程演示。</p>`);
    case 'close':return close();
    case 'add':case 'search':return search();
    case 'manual':return stopForm(-1,{name:$('#query input')?.value||''});
    case 'find-city':return findCity();
    case 'city':{
      const c=results[n];pendingPoint={lat:c.lat,lng:c.lng};$('[name=city]').value=c.name;
      $('#matches').textContent='已定位 · '+c.address;return;
    }
    case 'result':return stopForm(-1,results[n]);
    case 'detail':return detail(n);
    case 'edit-stop':return stopForm(n);
    case 'reposition':
      pendingStop={i:n,p:{...p,...Object.fromEntries(new FormData($('#edit')))}};
      return mapAction('pick');
    case 'leg':return form('前往 '+p.name,select('交通方式','mode',p.mode,[['','待定'],...Object.keys(modes).map(k=>[k,k])])+field('预计耗时','duration',p.duration,'placeholder="例如 20 分钟" maxlength="35"')+submit('保存交通'),f=>save(()=>Object.assign(p,f),false));
    case 'up':case 'down':return swap(n,action==='up'?-1:1);
    case 'remove':if(confirm('从行程移除「'+p.name+'」？'))save(()=>{d.stops.splice(n,1);clearLegs(d.stops,n)});return;
    case 'favorite':
      if(save(()=>{if(saved(p))state.favorites=state.favorites.filter(q=>!same(q,p));else state.favorites.push(place(p))},false))detail(n);
      return;
    case 'favorites':return open('收藏夹',state.favorites.length?state.favorites.map((q,i)=>`<div class="line">${row('reuse',q.name,'MapPin',i)}${tool('unfav','取消收藏','Heart',i)}</div>`).join(''):'<div class="empty">打开行程中的地点，点击「收藏」即可跨行程使用。</div>');
    case 'reuse':return stopForm(-1,state.favorites[n]);
    case 'unfav':if(confirm('取消收藏？')&&save(()=>state.favorites.splice(n,1),false))act('favorites');return;
    case 'backup':return backups();
    case 'legacy':try{return replaceData(fromClassic(JSON.parse(localStorage.getItem(LEGACY))))}catch{return alert('本浏览器下还没有手绘版路线或收藏，请先用原网址导出 JSON。')}
    case 'export':{
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));
      a.download='JJTrip-'+datePlus('',0)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);return;
    }
    case 'import':return $('#upload').click();
    case 'pull':return form('恢复云备份',field('请粘贴恢复码','code','','required autocomplete="off"')+submit('读取云备份')+'<p id="status" role="status"></p>',f=>sync('pull',f.code.trim()));
    case 'show-code':return showCode(recovery().code);
    case 'push':case 'erase':return sync(action);
    case 'copy':{
      const el=$('[name=code]');el.select();
      navigator.clipboard.writeText(el.value).then(()=>{$('[data-action=copy]').textContent='已复制'},()=>alert('请手动复制恢复码'));return;
    }
    case 'expand':return toggleSize();
    default:return mapAction(action,n);
  }
}
function toggleSize(){
  document.body.classList.toggle('expanded');
  setTimeout(()=>{map.invalidateSize();updateMap(true)},240);
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');
  if(b&&!b.disabled)act(b.dataset.action,+b.dataset.n);
});
document.addEventListener('keydown',e=>{
  if(modal.open)return;
  if(e.key==='/'){e.preventDefault();search()}
  if(e.key==='Escape')mapAction('cancel-pick');
});
let touchY;
$('.handle').ontouchstart=e=>touchY=e.touches[0].clientY;
$('.handle').ontouchend=e=>{
  const y=e.changedTouches[0].clientY-touchY;
  if(Math.abs(y)>20&&(y<0)!==document.body.classList.contains('expanded'))toggleSize();
};
