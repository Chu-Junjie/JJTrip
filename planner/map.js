'use strict';
const map=L.map('map',{zoomControl:false,zoomSnap:0.1,zoomDelta:.75,minZoom:2,maxZoom:19,worldCopyJump:true,attributionControl:false}).setView([22.29,114.16],14);
L.control.attribution({prefix:false}).addTo(map);
const attribution='© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const streets=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution});
const coords=(x,y)=>map.unproject([(3346+x/4096)*256,(1787+y/4096)*256],12);
const box=L.latLngBounds(coords(1120,490),coords(6240,5610));
const harbour=L.imageOverlay('planner/harbour.webp',box,{attribution:'<a href="https://openfreemap.org/">OpenFreeMap</a> · © OpenMapTiles · '+attribution});
const names=L.layerGroup(),paths=L.layerGroup().addTo(map);
let picking=false,pendingStop=null,pins=[],base='auto',places=false,marks=false,failed=false;
const labels=[
  [22.3067,114.1674,'佐敦'],[22.2991,114.172,'尖沙咀'],[22.3046,114.157,'西九龙'],
  [22.283,114.1597,'中环'],[22.2858,114.148,'上环'],[22.2795,114.166,'金钟'],[22.2778,114.175,'湾仔'],
  [22.281,114.1856,'铜锣湾'],[22.289,114.139,'西营盘'],[22.2908,114.1292,'石塘咀'],
  [22.2826,114.1266,'坚尼地城'],[22.3014,114.183,'红磡'],[22.3138,114.169,'油麻地'],
  [22.2696,114.149,'山顶'],[22.29,114.165,'维 多 利 亚 港','sea'],[22.296,114.137,'西区海底隧道','minor'],
  [22.29835,114.1693,'九龙公园','park'],[22.2771,114.161,'香港公园','park'],[22.2715,114.1721,'跑马地','minor'],
  [22.2718,114.1364,'薄扶林郊野公园','park'],[22.27,114.1642,'香港仔郊野公园','park'],
  [22.2814,114.1369,'香港大学','minor'],[22.3036,114.176,'香港理工大学','minor'],
  [22.2934,114.1695,'钟楼','minor'],[22.2874,114.1614,'中环码头','minor'],[22.284,114.1714,'会展中心','minor'],
  [22.2803,114.1551,'动植物公园','park'],[22.309,114.161,'柯士甸道西','minor'],
  [22.30,114.1596,'博物馆道','minor'],[22.3054,114.1716,'弥敦道','minor'],[22.2893,114.1478,'干诺道西','minor'],
  [22.2844,114.1434,'般咸道','minor'],[22.2774,114.1502,'马己仙峡道','minor'],[22.2814,114.1789,'告士打道','minor'],
  [22.315,114.155,'奥运'],[22.322,114.17,'旺角'],[22.258,114.15,'香港仔']
];
for(const [lat,lng,name,kind=''] of labels){
  L.marker([lat,lng],{interactive:false,keyboard:false,pane:'overlayPane',icon:L.divIcon({className:'label '+kind,html:`<span>${name}</span>`,iconSize:[0,0]})}).addTo(names);
}
function switchBase(){
  const use=base==='auto'&&!failed&&map.getZoom()<=16&&box.contains(map.getBounds());
  if(use){
    streets.remove();harbour.addTo(map);names.addTo(map);$('#offline').hidden=true;
    $('#map').classList.toggle('fine',map.getZoom()>=14.4);
  }else{names.remove();harbour.remove();streets.addTo(map)}
}
harbour.on('error',()=>{failed=true;switchBase()});
streets.on('tileerror',()=>{if(map.hasLayer(streets))$('#offline').hidden=false});
streets.on('tileload',()=>$('#offline').hidden=true);
map.on('moveend resize',switchBase);
function addPin(p,i){
  const pin=L.marker([p.lat,p.lng],{title:p.name,alt:p.name,riseOnHover:true,zIndexOffset:1000,icon:L.divIcon({
    className:'routePin',iconSize:[36,44],iconAnchor:[18,43],
    html:`<div class="drop"><span>${i+1}</span></div><span class="pinText">${esc(p.name)}</span>`
  })}).addTo(paths);
  pins[i]=pin;pin.on('click',()=>detail(i));
}
function highlight(i){
  for(const [j,p] of pins.entries())if(p){
    p.getElement().classList.toggle('active',j===i);p.setZIndexOffset(i===j?2500:1000);
  }
  document.querySelectorAll('article').forEach((el,j)=>el.classList.toggle('active',j===i));
}
function updateMap(refit){
  picking=false;pendingStop=null;document.body.classList.remove('picking');$('#picking').hidden=true;
  paths.clearLayers();pins=[];
  const list=day().stops,points=list.filter(point).map(p=>[p.lat,p.lng]);
  if(refit){
    if(points.length>1){
      const small=map.getSize().y<460 || map.getSize().x<485;
      map.fitBounds(points,{paddingTopLeft:small?[49,96]:[95,144],paddingBottomRight:small?[56,54]:[100,100],maxZoom:15.4,animate:false});
    }else{
      const p=points[0]||trip();
      if(points.length||point(p))map.setView(points[0]||[p.lat,p.lng],points.length?15:12,{animate:false});
      else map.setView([23,42],2,{animate:false});
    }
  }
  switchBase();
  for(const [i,p] of list.entries()){
    if(!point(p))continue;
    if(point(list[i-1])){
      const a=list[i-1],line=[[a.lat,a.lng],[p.lat,p.lng]];
      L.polyline(line,{weight:8,color:'white',opacity:.95,interactive:false}).addTo(paths);
      L.polyline(line,{weight:4,color:'#2462fb',dashArray:'8 9',interactive:false}).addTo(paths);
    }
    addPin(p,i);
  }
  const extra=[...(marks?state.favorites:[]),...(places?guide:[])];
  for(const [i,p] of extra.entries()){
    if(!point(p)||list.some(s=>same(p,s))||extra.slice(0,i).some(s=>same(p,s)))continue;
    L.marker([p.lat,p.lng],{title:p.name,icon:L.divIcon({className:'extra',iconSize:[30,30],html:icon(saved(p)?'Heart':types[p.type]||'MapPin')})}).addTo(paths).on('click',()=>stopForm(-1,p));
  }
}
map.on('click',e=>{
  if(!picking)return highlight(-1);
  const {lat,lng}=e.latlng.wrap(),draft=pendingStop;
  pendingStop=null;mapAction('cancel-pick');
  stopForm(draft?.i??-1,{...draft?.p,lat:+lat.toFixed(6),lng:+lng.toFixed(6)});
  if(draft)$('[name=day]').value=draft.p.day;
});
function mapAction(action,n){
  switch(action){
    case 'focus':
      if(!pins[n])return stopForm(n);
      highlight(n);map.panTo(pins[n].getLatLng());return;
    case 'layers':
      return open('地图图层',row('base-auto','自动 · 维港插画底图与世界街道',base==='auto'?'CircleCheck':'Map')+row('base-street','仅显示街道地图',base==='street'?'CircleCheck':'Globe2')+'<h3>在地图上叠加</h3>'+row('guide',places?'隐藏手绘版推荐地点':'显示手绘版推荐地点',places?'CircleCheck':'MapPin')+row('marks',marks?'隐藏收藏':'显示收藏',marks?'CircleCheck':'Heart')+'<p class="muted">虚线表示地点顺序和直线距离。请在地点详情打开地图查看实际路线。</p>');
    case 'base-auto':case 'base-street':base=action.slice(5);switchBase();return close();
    case 'marks':case 'guide':
      if(action==='marks')marks=!marks;else places=!places;
      updateMap(false);return close();
    case 'pick':
      close();document.body.classList.remove('expanded');picking=true;
      document.body.classList.add('picking');$('#picking').hidden=false;return;
    case 'cancel-pick':
      document.body.classList.remove('picking');picking=false;$('#picking').hidden=true;
      if(pendingStop){
        const {i,p}=pendingStop;pendingStop=null;stopForm(i,p);
        $('[name=day]').value=p.day;
      }
      return;
    case 'fit':return updateMap(true);
    case 'in':return map.zoomIn();
    case 'out':return map.zoomOut();
    case 'locate':return map.locate({setView:true,maxZoom:15,timeout:10000});
  }
}
map.on('locationerror',()=>toast('未能定位，请允许浏览器获取位置或手动搜索'));
let userDot;
map.on('locationfound',e=>{userDot?.remove();userDot=L.circleMarker(e.latlng,{radius:8,color:'white',fillColor:'#1158f0',fillOpacity:1}).addTo(map)});
new ResizeObserver(()=>map.invalidateSize()).observe($('#map'));
render();
if(locked)toast('存档读取失败，已暂停自动保存以保护原数据');
