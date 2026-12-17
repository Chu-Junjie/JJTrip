'use strict';
// The recovery key never leaves the browser. The API receives a separate capability and a sealed snapshot.
const CLOUD_KEY='jjtrip.cloud.1';
const api=location.hostname==='chu-junjie.github.io'?'https://jjtrip-junjie.onrender.com/api/backup':'/api/backup';
function encode(bytes){
  let s='';
  for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
function decode(s){return Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),x=>x.charCodeAt(0))}
function recovery(){
  try{return JSON.parse(localStorage.getItem(CLOUD_KEY))||{}}catch{return {}}
}
async function cloud(method,code,version,data){
  if(!crypto.subtle||!/^https?:$/.test(location.protocol))throw Error('请在 HTTPS 网站上使用云备份');
  if(!/^[\w-]{43}$/.test(code)||encode(decode(code))!==code)throw Error('请检查 43 位恢复码');
  const raw=decode(code);
  const auth=await crypto.subtle.digest('SHA-256',raw);
  const headers={Authorization:'Bearer '+Array.from(new Uint8Array(auth),b=>b.toString(16).padStart(2,'0')).join('')};
  if(version)headers['If-Match']=version;
  const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
  let body;
  if(method==='PUT'){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(data)));
    const bytes=new Uint8Array(12+cipher.byteLength);
    bytes.set(iv); bytes.set(new Uint8Array(cipher),12);
    body=encode(bytes);
  }
  const res=await fetch(api,{method,body,headers,signal:AbortSignal.timeout(90000)});
  if(!res.ok)throw Error(({404:'没有找到备份，请检查恢复码',409:'云端版本已变化，请先导出本机行程，再恢复最新备份',413:'存档过大，请使用文件备份',429:'操作过于频繁，请稍后重试'})[res.status]||'云服务暂不可用，请稍后重试或导出文件');
  const result=await res.json();
  if(method==='GET'){
    const bytes=decode(result.payload);
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12));
    result.data=validate(JSON.parse(new TextDecoder().decode(plain)));
  }
  return result;
}
