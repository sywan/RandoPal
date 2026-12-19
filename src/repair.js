const KEY='randopal-state-v1';
const $=id=>document.getElementById(id);
const extension=typeof chrome!=='undefined'&&Boolean(chrome.storage?.local);
async function read(){return extension?(await chrome.storage.local.get(KEY))[KEY]:localStorage.getItem(KEY)}
async function write(key,value){if(extension)await chrome.storage.local.set({[key]:value});else localStorage.setItem(key,typeof value==='string'?value:JSON.stringify(value))}
let raw,parsed,backedUp=false;
try{
  raw=await read();
  try{parsed=typeof raw==='string'?JSON.parse(raw):raw}catch{parsed=null}
  if(raw!==undefined&&raw!==null)$('downloadBackup').disabled=false;
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw new Error('找不到可修復的 RandoPal 資料。');
  const rosters=Array.isArray(parsed.rosters)?parsed.rosters:[];
  $('summary').textContent=`儲存位置：${extension?'Chrome 擴充功能':'此網站'} · 名單：${rosters.length} 份 · 已儲存進度：${Object.keys(parsed.playProgress?.sessions||{}).length} 局`;
}catch(error){$('summary').textContent=error.message||'資料讀取失敗。';$('status').textContent='請勿清除瀏覽器資料；目前沒有修改任何內容。若能下載備份，請保留檔案供後續檢查。'}
$('downloadBackup').addEventListener('click',()=>{
  if(raw===undefined||raw===null)return;
  const file=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),origin:location.origin,data:parsed??raw},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(file),link=document.createElement('a');link.href=url;link.download=`RandoPal-backup-${new Date().toISOString().slice(0,10)}.json`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  backedUp=true;$('repairProgress').disabled=!parsed;$('status').textContent=parsed?'已送出完整備份下載。確認檔案已保存後，可修復進度。':'已送出原始資料備份下載。這份資料無法自動解析，因此未提供自動修復。';
});
$('repairProgress').addEventListener('click',async()=>{
  if(!backedUp)return;
  $('repairProgress').disabled=true;
  try{
    const backupKey=`randopal-backup-${Date.now()}`;
    await write(backupKey,raw);
    const repaired={...parsed,playProgress:null,lastMode:'pick',rotationHistory:{},seatSessions:{},bracketSessions:{},ladderSessions:{}};
    if(Array.isArray(repaired.rosters))repaired.rosters=repaired.rosters.map(roster=>roster&&typeof roster==='object'?{...roster,picked:[]}:roster);
    await write(KEY,repaired);
    $('status').textContent='已修復這個瀏覽器設定檔的遊戲進度；名單仍保留。原始資料也已另存於本機備份鍵。現在請返回 RandoPal 並重新整理。';
  }catch(error){$('status').textContent=`修復失敗：${error.message}`;$('repairProgress').disabled=false}
});
