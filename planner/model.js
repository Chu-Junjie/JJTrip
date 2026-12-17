'use strict';
const KEY='jjtrip.planner.1', LEGACY='jjtrip_mvp_v3';
const modes={步行:'Footprints',地铁:'TrainFront',公交:'Bus',驾车:'Car',轮渡:'Ship',缆车:'CableCar',骑行:'Bike',飞机:'Plane',其他:'ArrowRight'};
const types={景点:'Mountain',餐厅:'Utensils',小吃:'Coffee',拍照机位:'Camera',公园:'Trees',博物馆:'Landmark',购物:'ShoppingBag',交通:'TrainFront',酒店:'Hotel',机场:'Plane',高铁站:'TrainFront',其他:'MapPin'};
const pad=n=>String(n).padStart(2,'0');
function datePlus(s,n){
  const d=s ? new Date(s+'T12:00:00') : new Date();
  d.setDate(d.getDate()+n);
  return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
}
function shortDate(s){ return s.slice(5).replace('-','/'); }
function point(p){
  return p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat)<=90 && Math.abs(p.lng)<=180;
}
function distance(a,b){
  if(!point(a)||!point(b))return '';
  const r=Math.PI/180;
  const d=12742*Math.asin(Math.min(1,Math.sqrt(Math.sin((a.lat-b.lat)*r/2)**2+Math.cos(a.lat*r)*Math.cos(b.lat*r)*Math.sin((a.lng-b.lng)*r/2)**2)));
  return d<1 ? Math.round(d*1000)+' m' : d.toFixed(1)+' km';
}
const emptyDay=()=>({name:'',stops:[]});
const textValue=(s,max=100)=>typeof s==='string'?s.trim().slice(0,max):'';
function place(p){
  return {name:textValue(p.name),type:Object.hasOwn(types,p.type)?p.type:'其他',city:textValue(p.city),
    address:textValue(p.address,240),note:textValue(p.note,1500),hours:textValue(p.hours,200),photoTip:textValue(p.photoTip,240),
    id:textValue(p.id),...(point(p)?{lat:p.lat,lng:p.lng}:{})};
}
function stopData(p){
  return {...place(p),time:/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time)?p.time:'',
    cost:Number.isFinite(+p.cost)?Math.round(Math.min(1e9,Math.max(0,+p.cost))*100)/100:0,
    mode:Object.hasOwn(modes,p.mode)?p.mode:'',duration:textValue(p.duration,35)};
}
function sample(){
  const stops=(arr)=>arr.map(([id,time,mode='',duration='',cost=0])=>stopData({...guide.find(p=>p.id==='hk_'+id),time,mode,duration,cost}));
  return {name:'香港三日游',city:'香港',start:datePlus('',7),money:'HKD',sample:true,lat:22.29,lng:114.16,days:[
    {name:'维港两岸漫游',stops:stops([['mplus','10:00','','',120],['aos','12:30','驾车','15 分钟'],['starferry','14:00','轮渡','20 分钟',5],['lanfong','15:00','步行','18 分钟',60],['peak','17:30','缆车','45 分钟',88]])},
    {name:'老街与烟火气',stops:stops([['australia','09:30'],['artpark','11:00','公交'],['clocktower','15:00','步行'],['templestreet','18:00','地铁']])},
    {name:'港岛街拍',stops:stops([['kennedy','09:00'],['saiyingpun','11:00','地铁'],['pmq','14:30','公交'],['taikwun','16:30','步行']])}
  ]};
}
function validate(data){
  const bad=()=>{throw Error('这份存档格式不正确，原有行程已保留')};
  if(!Array.isArray(data?.trips)||!data.trips.length||!Array.isArray(data.favorites)) bad();
  const clean=p=>{if(!textValue(p?.name))bad();return stopData(p)};
  const trips=data.trips.map(t=>{
    if(!textValue(t?.name)||!textValue(t.city)||!Array.isArray(t.days)||!t.days.length||t.days.length>366 ||
      !/^\d{4}-\d\d-\d\d$/.test(t.start)||datePlus(t.start,0)!==t.start)bad();
    return {name:textValue(t.name),city:textValue(t.city),start:t.start,money:/^[A-Z]{3}$/.test(t.money)?t.money:'CNY',
      sample:!!t.sample,...(point(t)?{lat:t.lat,lng:t.lng}:{}),days:t.days.map(d=>({name:textValue(d.name),stops:d.stops.map(clean)}))};
  });
  const index=(n,max)=>Number.isInteger(n)&&n>=0&&n<max?n:0;
  const active=index(data.active,trips.length);
  return {trips,favorites:data.favorites.map(clean),active,day:index(data.day,trips[active].days.length)};
}
function fromClassic(data) {
  const trips=[],favorites=[];
  for (const c of Object.values(data?.cities||{})){
    if(!Array.isArray(c.places))continue;
    const list=c.places.map(p=>({...p,city:c.name}));
    favorites.push(...list.filter(p=>p.favorite));
    const days=(c.routePlans||[c]).filter(r=>r.route?.length).map(r=>({
      name:r.name||'', stops:r.route.map(id=>list.find(p=>p.id===id)).filter(Boolean)
    })).filter(d=>d.stops.length);
    if(days.length)trips.push({city:c.name,name:c.name+' · 手绘行程',start:datePlus('',0),days,money:({香港:'HKD',澳门:'MOP',新加坡:'SGD',吉隆坡:'MYR'})[c.name]||'CNY'});
  }
  if(!trips.length&&!favorites.length)throw Error('手绘版中没有可导入的路线或收藏');
  return validate({trips:trips.length?trips:[sample()],favorites});
}
if(typeof module!=='undefined')module.exports={datePlus,distance,validate,fromClassic,point};
