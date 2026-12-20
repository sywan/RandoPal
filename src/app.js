import {randomInt,shuffle,parseNames,makeGroups,planTeamMatches,makeTeamMatches,assignRoles,makeReviewCircuit,drawIdeaPair,makeBingoCard,fairTurnIndex,makeMixerRounds,seatAvailable,makeSeatGrid,seatNeighborIndices,chooseSeparatedSeats,assignSeats,assignSeatsByKey,extractGroupKey,seatGridRows,moveSeatAssignment,startBracket,completeBracket,advanceBracket,parseCsv,parseDelimited,makeRecordSet,parseEditorRecords,serializeTsv,sortRecordRows,splitFirstSpaceColumn,formatRecord} from './core.js?v=3';
import {initialState,loadState,saveState,backupState,isGeneratedSeatMap} from './storage.js?v=4';
import {captureSeatState,recordSeatState,restorePreviousSeatState} from './seat-history.js?v=1';
import {namesFromXlsx} from './xlsx.js';
import {LADDER_MAX_LANES,makeLadderSession,toggleRung,addRandomRung,traceLadder,lockLadder} from './ladder.js';
import {setLanguage,getLanguage,t,translateStatic,translateImportError,uiText} from './i18n.js?v=31';

const $=id=>document.getElementById(id);
const state={data:null,page:'playground',mode:'pick',display:'slot',orderDisplay:'list',groupDisplay:'grid',pairDisplay:'grid',reviewDisplay:'grid',roundsDisplay:'grid',roleTargetKind:'person',turnTargetKind:'person',bracketTargetKind:'team',ladderTargetKind:'person',orderRevealIndex:0,groupRevealIndex:0,pairRevealIndex:0,reviewRevealIndex:0,roundsRevealIndex:0,groupMethod:'count',pairMethod:'size',order:[],groups:[],pairings:[],taskDraws:[],rolesAssigned:[],previousRoles:[],reviewRounds:[],roundsResult:[],turnWinnerIndex:null,mixerPairs:[],twistIndices:[],bingoRows:[],bingoMarks:new Set(),running:false,editingNew:false,editorSelection:new Set([0]),editorColumnsSignature:'',editorSingleColumnName:'姓名',editorMode:'text',editorGrid:null,editorProtectedData:null,importTable:null,lastWinner:null};
const categories=[{id:'quick',key:'quickCategory',modes:['pick','task']},{id:'plan',key:'planCategory',modes:['order','group','role','ladder']},{id:'exchange',key:'exchangeCategory',modes:['pair','review']},{id:'creative',key:'creativeCategory',modes:['mixer','twist','bingo']},{id:'fair',key:'fairCategory',modes:['rounds','turn']},{id:'space',key:'spaceCategory',modes:['seat','bracket']}];
const activityMeta={pick:['✧','pickActivity','pickActivityHint','LUCKY PICK','pickTitle'],task:['▣','taskActivity','taskActivityHint','CHALLENGE DRAW','taskTitle'],order:['☷','orderActivity','orderActivityHint','RANDOM ORDER','orderTitle'],group:['♧','groupActivity','groupActivityHint','TEAM MAKER','groupTitle'],role:['✿','roleActivity','roleActivityHint','ROLE SHUFFLE','roleTitle'],pair:['⇄','pairActivity','pairActivityHint','TEAM MATCH','pairTitle'],review:['⟳','reviewActivity','reviewActivityHint','REVIEW CIRCUIT','reviewTitle'],mixer:['✣','mixerActivity','mixerActivityHint','IDEA MIXER','mixerTitle'],twist:['⚡','twistActivity','twistActivityHint','TWIST CARDS','twistTitleMain'],bingo:['▦','bingoActivity','bingoActivityHint','CONVERSATION BINGO','bingoTitle'],rounds:['↝','roundsActivity','roundsActivityHint','MIXER ROUNDS','roundsTitle'],turn:['◎','turnActivity','turnActivityHint','FAIR TURN','turnTitle'],seat:['▤','seatActivity','seatActivityHint','SEAT SHUFFLE','seatTitle'],bracket:['♜','bracketActivity','bracketActivityHint','BRACKET BUILDER','bracketTitle'],ladder:['╳','ladderActivity','ladderActivityHint','LADDER MATCH','ladderTitle']};
const selectedKey={person:'selectedId',team:'selectedTeamId',task:'selectedTaskId',role:'selectedRoleId',seat:'selectedSeatId',resource:'selectedResourceId'};
const demoRosterIds=new Set(initialState.rosters.map(r=>r.id));
const progressFields=['display','orderDisplay','groupDisplay','pairDisplay','reviewDisplay','roundsDisplay','roleTargetKind','turnTargetKind','bracketTargetKind','ladderTargetKind','orderRevealIndex','groupRevealIndex','pairRevealIndex','reviewRevealIndex','roundsRevealIndex','groupMethod','pairMethod','order','groups','pairings','taskDraws','rolesAssigned','previousRoles','reviewRounds','roundsResult','turnWinnerIndex','mixerPairs','twistIndices','bingoRows','lastWinner'];
const defaultProgress=Object.fromEntries(progressFields.map(key=>[key,structuredClone(state[key])]));
const progressControls=['excludePicked','groupNumber','pairNumber','taskNoRepeat','reviewRounds','roundsSize','roundsCount','bingoSize','seatRule','seatKeyRule'];
let toastTimer;
let audioContext;
let seatDownloadUrl=null,seatDownloadSession=null;
let seatMovePerson=null,seatMovePlans=new Map(),seatPointer=null,seatSuppressClick=false,seatDragGhost=null,seatScrollFrame=0;
let seatRenderedSettings=null;
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const idlePal=reducedMotion?'icons/guga-pal-hd.png':'icons/guga-pal-web-v056.webp?v=2';
function tone(frequency,duration=.07,delay=0,volume=.035){
  if(!state.data?.soundEnabled)return;
  try{
    audioContext ||= new (window.AudioContext||window.webkitAudioContext)();
    if(audioContext.state==='suspended')audioContext.resume();
    const start=audioContext.currentTime+delay,osc=audioContext.createOscillator(),gain=audioContext.createGain();
    osc.type='sine';osc.frequency.setValueAtTime(frequency,start);
    gain.gain.setValueAtTime(.001,start);gain.gain.exponentialRampToValueAtTime(volume,start+.01);gain.gain.exponentialRampToValueAtTime(.001,start+duration);
    osc.connect(gain).connect(audioContext.destination);osc.start(start);osc.stop(start+duration+.02);
  }catch(error){console.warn('Audio unavailable',error)}
}
function successSound(){tone(523,.12,0);tone(659,.12,.12);tone(784,.2,.24)}
function shuffleSound(){tone(392,.06,0);tone(494,.06,.07);tone(587,.07,.14)}
function renderSound(){const on=Boolean(state.data.soundEnabled);$('soundToggle').setAttribute('aria-pressed',String(on));$('soundToggle').title=t(on?'turnOffSound':'turnOnSound');$('soundToggle').querySelector('span').textContent=t(on?'soundOn':'soundOff')}
const currentKind=()=>['task','mixer','twist','bingo'].includes(state.mode)?'task':state.mode==='pair'||state.mode==='review'?'team':state.mode==='role'?state.roleTargetKind:state.mode==='turn'?state.turnTargetKind:state.mode==='bracket'?state.bracketTargetKind:state.mode==='ladder'?state.ladderTargetKind:'person';
const rosterForKind=kind=>state.data.rosters.find(r=>r.kind===kind&&r.id===state.data[selectedKey[kind]])||state.data.rosters.find(r=>r.kind===kind);
const roster=()=>rosterForKind(currentKind());
const rotationFor=r=>{const all=state.data.rotationHistory;const saved=all[r.id];if(!saved||!Array.isArray(saved.turns)||!Array.isArray(saved.mixer))all[r.id]={turns:[],mixer:[]};return all[r.id]};
const seatOverrides=r=>state.data.seatOverrides[r.id]??={};
const seatOpen=(r,i)=>Object.hasOwn(seatOverrides(r),i)?seatOverrides(r)[i]:seatAvailable(r.rows[i],r.columns);
const seatSession=(people=rosterForKind('person'),seats=rosterForKind('seat'))=>{const session=state.data.seatSessions[people.id]?.[seats.id];return session&&(session.rule||'none')===$('seatRule').value&&(session.keyRule||'none')===$('seatKeyRule').value?session:null};
const bracketFor=r=>Array.isArray(state.data.bracketSessions[r.id])?completeBracket(state.data.bracketSessions[r.id]):[];
const ladderKey=()=>`${rosterForKind(state.ladderTargetKind).id}:${rosterForKind('resource').id}`;
const ladderFor=()=>state.data.ladderSessions[ladderKey()];
const creativeSlot=mode=>({mixer:'topic',twist:'twist',bingo:'bingo'})[mode];
const creativeDeck=slot=>state.data.rosters.find(r=>r.kind==='task'&&r.id===state.data.creativeDecks[slot])||rosterForKind('task');
function renderCreativeDeckChoices(){
  for(const [id,slot] of [['mixerTopicDeck','topic'],['mixerFormatDeck','format'],['twistDeck','twist'],['bingoDeck','bingo']]){
    const select=$(id);select.replaceChildren(...state.data.rosters.filter(r=>r.kind==='task').map(r=>{const option=document.createElement('option');option.value=r.id;option.textContent=rosterName(r);return option}));select.value=creativeDeck(slot).id;
  }
}
const demoTasksEnglish=[['Sketch your idea in 60 seconds','No words allowed'],['Explain from another angle','Speak from a different role'],['Find a counterexample','Share how it changes the conclusion'],['Pitch in one sentence','State the most important value'],['Ask three questions','Choose the one worth discussing'],['Swap perspectives','Restate the other person’s idea first']];
const demoRolesEnglish=['Facilitator','Note taker','Presenter','Timekeeper','Questioner','Summarizer'];
const demoCreativeEnglish={
  'demo-topics':['Future classroom','Neighborhood café','Campus energy saving','Remote teamwork','City transport','Healthy lunch','Welcoming library','Rainy day activity','New student guide','Team ritual'],
  'demo-formats':['One-minute pitch','Four-panel comic','Wordless poster','Role play','Three-sentence story','Short debate','Paper prototype','News headline','Interview questions','Elevator pitch'],
  'demo-twists':['Time is suddenly cut in half','The budget shrinks by 30%','Beginners must be able to join','Add an audience with another view','Explain it with one image','Your partner suddenly changes','Use only materials nearby','Add an environmental constraint','Complete it outdoors','Choose a new presenter'],
  'demo-bingo':['Something new you learned','A place you want to visit','A favorite food','A skill you are good at','Your favorite season','Something you watched recently','A sport you want to try','A childhood game','Something you appreciate','Music you like','A problem you recently solved','A language you want to learn','The most interesting class','A successful collaboration','A small goal','An animal you like','Your best team activity','Something you want to invent','A daily habit','A favorite holiday','A skill you would trade','A recent surprise','A good question','A tool you use often','How you feel today']
};
function localizedRow(row,r){
  if(getLanguage()!=='en')return row;
  if(r.id==='demo-teams'&&row[1]===`第 ${row[0]} 組`)return [row[0],t('sampleTeamName',{index:row[0]}),...row.slice(2)];
  if(r.id==='demo-tasks'){const index=r.rows.indexOf(row);if(JSON.stringify(row)===JSON.stringify(initialState.rosters[2].rows[index]))return demoTasksEnglish[index]||row}
  if(r.id==='demo-roles'){const index=r.rows.indexOf(row);if(JSON.stringify(row)===JSON.stringify(initialState.rosters[3].rows[index]))return [demoRolesEnglish[index],...row.slice(1)]}
  if(r.id==='demo-resources'){const index=r.rows.indexOf(row),sample=initialState.rosters.find(item=>item.id===r.id);if(index>=0&&JSON.stringify(row)===JSON.stringify(sample?.rows[index]))return [`Resource ${String.fromCharCode(65+index)}`,...row.slice(1)]}
  if(demoCreativeEnglish[r.id]){const index=r.rows.indexOf(row),sample=initialState.rosters.find(item=>item.id===r.id);if(index>=0&&JSON.stringify(row)===JSON.stringify(sample?.rows[index]))return [demoCreativeEnglish[r.id][index],...row.slice(1)]}
  return row;
}
const label=(row,r=roster())=>formatRecord(localizedRow(row,r),r.columns,r.displayColumns);
const creativeRows=slot=>{const deck=creativeDeck(slot);return [...new Map(deck.rows.map(row=>[label(row,deck),row])).values()]};
const bingoPool=()=>creativeRows('bingo');
const sampleNameKeys={demo:'demoRoster','demo-teams':'demoTeamRoster','demo-tasks':'demoTaskRoster','demo-roles':'demoRoleRoster','demo-topics':'demoTopics','demo-formats':'demoFormats','demo-twists':'demoTwists','demo-bingo':'demoBingo','demo-seats':'demoSeats','demo-resources':'demoResources'};
const rosterName=r=>sampleNameKeys[r.id]&&r.name===initialState.rosters.find(item=>item.id===r.id)?.name?t(sampleNameKeys[r.id]):r.name;
const columnName=(name,r)=>r?.id==='demo'&&name==='姓名'?t('memberName'):r?.id==='demo-teams'&&name==='組別編號'?t('teamIdColumn'):r?.id==='demo-teams'&&name==='組名'?t('teamNameColumn'):r?.id==='demo-tasks'&&name==='任務'?t('taskColumn'):r?.id==='demo-tasks'&&name==='提示'?t('taskHintColumn'):r?.id==='demo-roles'&&name==='角色'?t('roleColumn'):r?.id==='demo-topics'&&name==='主題'?t('topicColumn'):r?.id==='demo-formats'&&name==='形式'?t('formatColumn'):r?.id==='demo-twists'&&name==='事件'?t('eventColumn'):r?.id==='demo-bingo'&&name==='話題'?t('promptColumn'):r?.id==='demo-seats'&&name==='座位'?t('seatColumn'):r?.id==='demo-seats'&&name==='狀態'?t('seatStatusColumn'):r?.id==='demo-resources'&&name==='資源'?t('resourceColumn'):name;
const defaultDisplay=(columns,kind='person')=>{
  if(kind==='seat'||kind==='resource')return [0];
  if(kind==='team'){
    const id=columns.findIndex(name=>/^(組別編號|組號|小組編號|team number|group number|team id|group id)$/i.test(name));
    const name=columns.findIndex(value=>/^(組名|小組名稱|隊名|team name|group name|name)$/i.test(value));
    return [...new Set([id,name].filter(i=>i>=0))].length?[...new Set([id,name].filter(i=>i>=0))]:columns.length>1?[0,1]:[0];
  }
  if(kind==='task'||kind==='role'){
    const pattern=kind==='task'?/^(任務|題目|挑戰|task|challenge|prompt)$/i:/^(角色|職責|role)$/i;
    const index=columns.findIndex(name=>pattern.test(name));return [index<0?0:index];
  }
  const index=columns.findIndex(name=>/^(姓名|名字|name|student name)$/i.test(name));return [index<0?0:index]
};
function notify(message){const el=$('toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2600)}
let progressReady=false;
function progressKey(){const data=state.data;return JSON.stringify([data.selectedId,data.selectedTeamId,data.selectedTaskId,data.selectedNormalTaskId,data.selectedRoleId,data.selectedSeatId,data.selectedResourceId,...Object.values(data.creativeDecks)])}
function captureProgress(){return {fields:Object.fromEntries(progressFields.map(key=>[key,structuredClone(state[key])])),bingoMarks:[...state.bingoMarks],controls:Object.fromEntries(progressControls.map(id=>[id,$(id).type==='checkbox'?$(id).checked:$(id).value]))}}
function rememberCurrentProgress(){if(!progressReady||!state.data.rememberProgress)return;state.data.playProgress??={sessions:{}};state.data.playProgress.sessions??={};state.data.playProgress.sessions[progressKey()]=captureProgress();state.data.lastMode=state.mode}
function restoreProgress(){
  if(!state.data.rememberProgress)return;
  const saved=state.data.playProgress?.sessions?.[progressKey()];if(!saved||typeof saved!=='object'||Array.isArray(saved))return;
  const fields=saved.fields;
  if(!fields||typeof fields!=='object'||Array.isArray(fields)||!Array.isArray(saved.bingoMarks)||!saved.controls||typeof saved.controls!=='object'||Array.isArray(saved.controls))return;
  for(const key of progressFields)if(Object.hasOwn(fields,key)){
    const value=fields[key],original=state[key];
    if(Array.isArray(original)?Array.isArray(value):original===null?value===null||typeof value==='number'||typeof value==='string'||typeof value==='object':typeof value===typeof original)state[key]=structuredClone(value);
  }
  state.bingoMarks=new Set(saved.bingoMarks);
  for(const [id,value] of Object.entries(saved.controls))if($(id)){$(id).type==='checkbox'?$(id).checked=Boolean(value):$(id).value=String(value)}
}
function persist(){rememberCurrentProgress();saveState(state.data).catch(()=>notify(t('storageError')))}
function renderRememberToggle(){const on=state.data.rememberProgress!==false,button=$('rememberProgress');button.setAttribute('aria-pressed',String(on));button.classList.toggle('off',!on);button.querySelector('span:last-child').textContent=t(on?'rememberOn':'rememberOff');button.title=t('rememberHelp')}
function renderContextToggle(){const collapsed=$('contextAside').classList.contains('collapsed'),button=$('contextToggle');$('contextAside').classList.toggle('collapsed',collapsed);document.querySelector('.work-grid').classList.toggle('context-collapsed',collapsed);button.setAttribute('aria-expanded',String(!collapsed));button.setAttribute('aria-label',t(collapsed?'expandContext':'collapseContext'));button.title=t(collapsed?'expandContext':'collapseContext');button.textContent=collapsed?'‹':'›';setText('contextMiniLabel',t('progressMini'));requestAnimationFrame(drawWheel)}
function setText(id,text){$(id).textContent=text}
function palSays(message){
  setText('palMessage',message);
  $('palArt').src=idlePal;
  $('palArt').classList.remove('pal-pop');void $('palArt').offsetWidth;$('palArt').classList.add('pal-pop');
}
function renderActivityBrowser(){
  const activeCategory=categories.find(category=>category.modes.includes(state.mode));
  setText('activityCount',t('activityCount',{count:Object.keys(activityMeta).length}));
  $('activityCategories').replaceChildren(...categories.map(category=>{
    const button=document.createElement('button');button.type='button';button.className='activity-category'+(category===activeCategory?' active':'');button.setAttribute('aria-pressed',String(category===activeCategory));button.textContent=`${t(category.key)}  ${category.modes.length}`;button.addEventListener('click',()=>setMode(category.modes[0]));return button;
  }));
  let pinned=null;
  const preview=(mode,keep=false)=>{if(pinned&&!keep&&pinned!==mode)return;const box=$('activityPreview');box.hidden=false;setText('activityPreviewTitle',t(activityMeta[mode][1]));setText('activityPreviewText',t(`${mode}Help`))};
  const hide=()=>{if(!pinned)$('activityPreview').hidden=true};
  $('activityPreview').hidden=true;
  $('activityChoices').replaceChildren(...activeCategory.modes.map(mode=>{
    const [icon,title,hint]=activityMeta[mode],tile=document.createElement('div'),button=document.createElement('button');tile.className='activity-tile';button.type='button';button.className='activity-choice'+(mode===state.mode?' active':'');button.setAttribute('aria-pressed',String(mode===state.mode));button.dataset.mode=mode;
    const symbol=document.createElement('span');symbol.className='activity-choice-icon';symbol.textContent=icon;
    const words=document.createElement('span');const strong=document.createElement('strong');strong.textContent=t(title);const small=document.createElement('small');small.textContent=t(hint);words.append(strong,small);button.append(symbol,words);button.addEventListener('click',()=>setMode(mode));
    const info=document.createElement('button');info.type='button';info.className='activity-info';info.textContent='i';info.setAttribute('aria-label',t('previewActivity',{name:t(title)}));info.setAttribute('aria-expanded','false');info.setAttribute('aria-controls','activityPreview');info.addEventListener('click',()=>{pinned=pinned===mode?null:mode;document.querySelectorAll('.activity-info').forEach(item=>item.setAttribute('aria-expanded',String(item===info&&pinned===mode)));if(pinned)preview(mode,true);else $('activityPreview').hidden=true});
    tile.addEventListener('mouseenter',()=>preview(mode));tile.addEventListener('mouseleave',hide);tile.addEventListener('focusin',()=>preview(mode));tile.addEventListener('focusout',event=>{if(!tile.contains(event.relatedTarget))hide()});tile.append(button,info);return tile;
  }));
}
function renderRosterStudio(){
  const generated=state.data.rosters.filter(isGeneratedSeatMap),cleanup=$('cleanupGeneratedSeats');cleanup.hidden=!generated.length;cleanup.textContent=t('cleanupGeneratedSeats',{count:generated.length});
  $('studioRosterList').replaceChildren(...state.data.rosters.map(r=>{
    const card=document.createElement('article');card.className='studio-card';
    const heading=document.createElement('div');heading.className='studio-card-head';
    const title=document.createElement('h3');title.textContent=rosterName(r);
    const badge=document.createElement('span');badge.textContent=r.id===roster().id?t('activeRoster'):t(({person:'members',team:'teams',task:'tasks',role:'roles',seat:'seats',resource:'resources'})[r.kind],{count:r.rows.length});heading.append(title,badge);
    const summary=document.createElement('p');summary.textContent=t(({person:'rosterSummary',team:'teamRosterSummary',task:'taskRosterSummary',role:'roleRosterSummary',seat:'seatRosterSummary',resource:'resourceRosterSummary'})[r.kind],{members:r.rows.length,columns:r.columns.length,fields:r.displayColumns.map(i=>columnName(r.columns[i],r)).join(getLanguage()==='en'?', ':'、')});
    const actions=document.createElement('div');actions.className='studio-card-actions';
    const use=document.createElement('button');use.type='button';use.className='primary-button';use.textContent=t('useInPlayground');use.addEventListener('click',()=>{selectRoster(r.id);showPage('playground')});
    const edit=document.createElement('button');edit.type='button';edit.className='secondary-button';edit.textContent=t('editRoster');edit.addEventListener('click',()=>openEditor(false,r.kind,r.id));
    actions.append(use,edit);
    if(canDeleteRoster(r)){const remove=document.createElement('button');remove.type='button';remove.className='studio-delete';remove.textContent=t('deleteRosterAction');remove.setAttribute('aria-label',t('deleteRosterNamed',{name:rosterName(r)}));remove.addEventListener('click',()=>deleteRosterById(r.id));actions.append(remove)}
    card.append(heading,summary,actions);return card;
  }));
}
function showPage(page){
  if(document.body.classList.contains('stage-view')||document.body.classList.contains('popup-view'))page='playground';
  state.page=page;const pages={playground:['workspace','homeLink',uiText('隨機遊樂場')],studio:['rosterStudio','rosterStudioLink',uiText('名單工作室')],ideas:['ideasLab','ideasLink',uiText('玩法靈感')]};
  for(const [key,[section,link]] of Object.entries(pages)){$(section).classList.toggle('hidden',key!==page);$(link).classList.toggle('active',key===page)}
  setText('pageName',pages[page][2]);$('openTab').classList.toggle('hidden',page!=='playground');
  if(page==='studio')renderRosterStudio();
  document.querySelector('.content').scrollTo({top:0});closeSidebarDrawer();
}
function applyPreset(preset){
  const options={warmup:['pick','slot'],wheel:['pick','wheel'],cards:['pick','cards'],present:['order','reveal'],teams:['group','reveal'],peer:['pair','reveal'],challenge:['task',null],roles:['role',null],circuit:['review','reveal'],mixer:['mixer',null],twist:['twist',null],bingo:['bingo',null],rounds:['rounds',null],turn:['turn',null],seat:['seat',null],bracket:['bracket',null],ladder:['ladder',null]};
  const [mode,display]=options[preset];showPage('playground');setMode(mode);
  if(mode==='pick')setDisplay(display);else if(mode==='order')setOrderDisplay(display);else if(mode==='group')setGroupDisplay(display);else if(mode==='pair')setPairDisplay(display);else if(mode==='review')setReviewDisplay(display);
  palSays(t(({warmup:'warmupPal',wheel:'wheelPal',cards:'cardsPal',present:'presentPal',teams:'teamsPal',peer:'peerPal',challenge:'challengePal',roles:'rolesPal',circuit:'circuitPal',mixer:'mixerPal',twist:'twistPal',bingo:'bingoPal',rounds:'roundsPal',turn:'turnReadyHint',seat:'seatPal',bracket:'bracketPal',ladder:'ladderPal'})[preset]));
}
function renderContext(){
  const r=roster(),count=r.rows.length;
  ['pick','order','group','pair'].forEach(mode=>$(mode+'Context').classList.toggle('hidden',state.mode!==mode));
  $('extraContext').classList.toggle('hidden',!['task','role','review','mixer','twist','bingo','rounds','turn','seat','bracket','ladder'].includes(state.mode));
  const titles={pick:['✧',uiText('抽選進度')],order:['☷',t('orderProgressTitle')],group:['♧',t('groupPlan')],pair:['⇄',t('pairPlan')],task:['▣',t('taskPlan')],role:['✿',t('rolePlan')],review:['⟳',t('reviewPlan')],mixer:['✣',t('mixerActivity')],twist:['⚡',t('twistActivity')],bingo:['▦',t('bingoActivity')],rounds:['↝',t('roundsActivity')],turn:['◎',t('turnActivity')],seat:['▤',t('seatActivity')],bracket:['♜',t('bracketActivity')],ladder:['╳',t('ladderActivity')]};
  setText('contextIcon',titles[state.mode][0]);setText('contextTitle',titles[state.mode][1]);
  setText('orderContextNumber',state.order.length||count);
  setText('orderContextDetail',state.order.length?t('orderProgressDetail',{count:state.order.length,progress:state.orderDisplay==='reveal'?t('orderRevealed',{count:state.orderRevealIndex}):t('fullListReady')}):(uiText('產生順序後，這裡會顯示完成進度。')));
  const target=Math.max(1,Math.floor(Number($('groupNumber').value)||1));
  const planned=count?Math.min(count,state.groupMethod==='count'?target:Math.ceil(count/target)):0;
  const sizes=state.groups.length?state.groups.map(group=>group.length):Array.from({length:planned},(_,i)=>Math.floor(count/planned)+(i<count%planned?1:0));
  setText('groupContextNumber',state.groups.length||planned);
  setText('groupContextCaption',t(state.groups.length?'groupsMade':'groupsPlanned',{count:state.groups.length||planned}));
  setText('groupContextDetail',state.groups.length?t('groupProgressDetail',{count,progress:state.groupDisplay==='reveal'?t('groupsRevealed',{count:state.groupRevealIndex}):t('groupOverviewReady')}):t('groupBalance',{count}));
  $('groupSizePreview').replaceChildren(...sizes.slice(0,12).map((size,i)=>{const chip=document.createElement('span');chip.textContent=t('groupSize',{index:i+1,count:size});return chip}));
  const plan=planTeamMatches(count,state.pairMethod,$('pairNumber').value),pairSizes=state.pairings.length?state.pairings.map(match=>match.length):plan.sizes;
  setText('pairContextNumber',state.pairings.length||plan.count);
  setText('pairContextCaption',pairText(state.pairings.length?'pairsMade':'pairsPlanned',state.pairings.length||plan.count));
  setText('pairContextDetail',count<2?t('needTwoTeams'):state.pairings.length?t('pairProgressDetail',{count,progress:state.pairDisplay==='reveal'?pairText('pairsRevealed',state.pairRevealIndex):t('pairOverviewReady')}):pairText('pairPlanHint',plan.count,{min:Math.min(...plan.sizes),max:Math.max(...plan.sizes)}));
  $('pairSizePreview').replaceChildren(...pairSizes.slice(0,12).map((size,i)=>{const chip=document.createElement('span');chip.textContent=t('pairSize',{index:i+1,count:size});return chip}));
  if(state.mode==='task'){
    const left=$('taskNoRepeat').checked?count-r.picked.length:count;
    setText('extraContextNumber',left);setText('extraContextCaption',t('taskLeft',{count:left}));setText('extraContextDetail',state.taskDraws.length?t('taskDone',{count:state.taskDraws.length}):t('taskHint'));
  }else if(state.mode==='role'){
    const roles=rosterForKind('role').rows.length,assigned=state.rolesAssigned.length;
    setText('extraContextNumber',assigned||Math.min(count,roles));setText('extraContextCaption',assigned?t('roleDone',{count:assigned}):t('rolePlan'));
    setText('extraContextDetail',t('roleReady',{roles,targets:count}));
  }else if(state.mode==='review'){
    const rounds=state.reviewRounds.length||Math.min(Math.max(1,Math.floor(Number($('reviewRounds').value)||1)),Math.max(0,count-1));
    setText('extraContextNumber',rounds);setText('extraContextCaption',state.reviewRounds.length?t('reviewDone',{rounds}):t('reviewPlan'));
    setText('extraContextDetail',t('reviewReady',{rounds,teams:count}));
  }else if(state.mode==='mixer'){
    const total=creativeRows('topic').length*creativeRows('format').length-(creativeDeck('topic').id===creativeDeck('format').id?creativeRows('topic').length:0);
    setText('extraContextNumber',Math.max(0,total-state.mixerPairs.length));setText('extraContextCaption',t('mixerRemaining'));setText('extraContextDetail',t('mixerUsed',{count:state.mixerPairs.length}));
  }else if(state.mode==='twist'){
    setText('extraContextNumber',Math.max(0,creativeRows('twist').length-state.twistIndices.length));setText('extraContextCaption',t('twistRemaining'));setText('extraContextDetail',t('twistUsed',{count:state.twistIndices.length}));
  }else if(state.mode==='bingo'){
    setText('extraContextNumber',state.bingoMarks.size);setText('extraContextCaption',t('bingoMarked'));setText('extraContextDetail',t('bingoCardCount',{count:state.bingoRows.length}));
  }else if(state.mode==='rounds'){
    setText('extraContextNumber',rotationFor(r).mixer.length);setText('extraContextCaption',t('roundsStored'));setText('extraContextDetail',t('roundsCurrent',{count:rotationFor(r).mixer.length}));
  }else if(state.mode==='turn'){
    const history=rotationFor(r).turns;setText('extraContextNumber',history.length);setText('extraContextCaption',t('turnRecorded'));setText('extraContextDetail',t('turnPeople',{count:r.rows.length}));
  }else if(state.mode==='seat'){
    const seats=rosterForKind('seat'),open=seats.rows.filter((_,i)=>seatOpen(seats,i)).length;setText('extraContextNumber',open);setText('extraContextCaption',t('seatAvailableCount'));setText('extraContextDetail',t('seatPlan',{people:count,seats:seats.rows.length}));
  }else if(state.mode==='bracket'){
    const rounds=bracketFor(r);setText('extraContextNumber',rounds.length);setText('extraContextCaption',t('bracketRoundsCount'));setText('extraContextDetail',t('bracketParticipants',{count:r.rows.length}));
  }else if(state.mode==='ladder'){
    const session=ladderFor(),rungs=session?.rungs.length||0;setText('extraContextNumber',session?.revealed.length||0);setText('extraContextCaption',t('ladderRevealedCount'));setText('extraContextDetail',t(rungs===1?'ladderContextOne':'ladderContext',{count:r.rows.length,rungs}));
  }
  setText('contextPalText',({pick:uiText('咕嘎陪你抽出幸運兒！'),order:t('orderPal'),group:t('groupPal'),pair:t('pairPal'),task:t('taskPal'),role:t('rolePal'),review:t('reviewPal'),mixer:t('mixerPal'),twist:t('twistPal'),bingo:t('bingoPal'),rounds:t('roundsPal'),turn:t('turnContextPal'),seat:t('seatPal'),bracket:t('bracketPal'),ladder:t('ladderPal')})[state.mode]);
}
function renderRosterChoices(){
  const selected=roster();
  const control=$('playRosterControl');
  if(state.mode==='seat')$('seatSettingsBody').prepend(control);
  else $('cardTop').insertBefore(control,$('cardTop').querySelector('.card-top-actions'));
  $('playRosterControl').hidden=['mixer','twist','bingo'].includes(state.mode);
  setText('playRosterLabel',t(({person:'playPeopleRoster',team:'playTeamRoster',task:'playTaskRoster'})[currentKind()]||'playPeopleRoster'));
  $('rosterSelect').replaceChildren(...state.data.rosters.filter(r=>r.kind===currentKind()).map(r=>{const o=document.createElement('option');o.value=r.id;o.textContent=rosterName(r);return o}));
  $('rosterSelect').value=selected.id;
  const sidebarItem=r=>{const b=document.createElement('button');b.type='button';b.className='roster-item'+(r.id===selected.id?' active':'');b.textContent=({person:'',team:'⇄ ',task:'▣ ',role:'✿ ',seat:'▤ ',resource:'╳ '})[r.kind]+rosterName(r);b.title=t('manageRosterTitle');b.addEventListener('click',()=>{showPage('studio');document.querySelectorAll('.studio-card')[state.data.rosters.indexOf(r)]?.scrollIntoView({block:'nearest'});closeSidebarDrawer()});return b};
  const samples=state.data.rosters.filter(r=>demoRosterIds.has(r.id));
  $('rosterList').replaceChildren(...state.data.rosters.filter(r=>!demoRosterIds.has(r.id)&&!isGeneratedSeatMap(r)).map(sidebarItem));
  $('sampleRosterList').replaceChildren(...samples.map(sidebarItem));
  setText('sampleRosterSummary',t('sampleRosters',{count:samples.length}));
  $('roleDeckSelect').replaceChildren(...state.data.rosters.filter(r=>r.kind==='role').map(r=>{const option=document.createElement('option');option.value=r.id;option.textContent=rosterName(r);return option}));
  $('roleDeckSelect').value=rosterForKind('role').id;$('roleTargetKind').value=state.roleTargetKind;$('turnTargetKind').value=state.turnTargetKind;
  $('seatRosterSelect').replaceChildren(...state.data.rosters.filter(r=>r.kind==='seat').map(r=>{const option=document.createElement('option');option.value=r.id;option.textContent=rosterName(r);return option}));$('seatRosterSelect').value=rosterForKind('seat').id;$('bracketTargetKind').value=state.bracketTargetKind;
  $('ladderResourceSelect').replaceChildren(...state.data.rosters.filter(r=>r.kind==='resource').map(r=>{const option=document.createElement('option');option.value=r.id;option.textContent=rosterName(r);return option}));$('ladderResourceSelect').value=rosterForKind('resource').id;$('ladderTargetKind').value=state.ladderTargetKind;
  renderCreativeDeckChoices();
}
function renderStats(){
  const r=roster(),remaining=r.rows.filter((_,i)=>!r.picked.includes(i));
  setText('rosterNameLabel',rosterName(r));setText('totalCount',r.rows.length);setText('remainingCount',remaining.length);setText('pickedCount',t(r.picked.length===1?'person':'people',{count:r.picked.length}));setText('countPill',t(({person:'members',team:'teams',task:'tasks',role:'roles',resource:'resources'})[r.kind],{count:r.rows.length}));
  const pickedRows=r.picked.map(i=>r.rows[i]).filter(Boolean).map(row=>label(row,r));
  const chips=(document.body.classList.contains('stage-view')?pickedRows:pickedRows.slice(-9)).reverse();
  $('pickedList').replaceChildren(...(chips.length?chips.map(name=>{const s=document.createElement('span');s.textContent=name;return s}):[(()=>{const s=document.createElement('span');s.className='empty-chip';s.textContent=t('noPick');return s})()]));
  $('pickBtn').disabled=state.running||!r.rows.length;
  $('orderBtn').disabled=!rosterForKind('person').rows.length;$('groupBtn').disabled=!rosterForKind('person').rows.length;$('pairBtn').disabled=rosterForKind('team').rows.length<2;
  $('taskBtn').disabled=!rosterForKind('task').rows.length;$('roleBtn').disabled=!r.rows.length||!rosterForKind('role').rows.length;$('reviewBtn').disabled=rosterForKind('team').rows.length<2;
  $('mixerBtn').disabled=!creativeRows('topic').length||!creativeRows('format').length||creativeDeck('topic').id===creativeDeck('format').id&&creativeRows('topic').length<2;
  $('twistBtn').disabled=!creativeRows('twist').length;
  $('roundsBtn').disabled=rosterForKind('person').rows.length<2;$('turnBtn').disabled=!r.rows.length;
  $('seatBtn').disabled=!rosterForKind('person').rows.length||!rosterForKind('seat').rows.some((_,i)=>seatOpen(rosterForKind('seat'),i));$('bracketBtn').disabled=rosterForKind(state.bracketTargetKind).rows.length<2;
  const bingoNeed=Number($('bingoSize').value)**2;$('bingoBtn').disabled=bingoPool().length<bingoNeed;setText('bingoHint',t('bingoNeed',{count:bingoNeed,available:bingoPool().length}));
  setText('roleHint',t('roleHint',{roles:Math.min(rosterForKind('role').rows.length,r.rows.length),targets:r.rows.length}));
  const maxReviewRounds=Math.max(1,rosterForKind('team').rows.length-1);$('reviewRounds').max=String(maxReviewRounds);
  if(Number($('reviewRounds').value)>maxReviewRounds)$('reviewRounds').value=String(maxReviewRounds);
  setText('reviewHint',t('reviewHint',{count:Math.max(0,rosterForKind('team').rows.length-1)}));
  updatePairHint();
  if(state.display!=='wheel')drawWheel();
}
function render(){renderRosterChoices();renderStats();renderRosterStudio();renderActivityBrowser();renderTaskResult();renderRoleResult();renderReviewResult();renderMixerResult();renderTwistResult();renderBingoResult();renderRoundsResult();renderTurnResult();renderSeatBoard();renderBracketResult();renderLadder();drawWheel();renderSound()}
function renderLanguageSwitch(){
  $('languageSwitch').dataset.language=getLanguage();
  document.querySelectorAll('.language-option').forEach(button=>{
    const selected=button.dataset.language===getLanguage();
    button.setAttribute('aria-checked',String(selected));button.tabIndex=selected?0:-1;
  });
}
function renderLocalized(){
  translateStatic();renderLanguageSwitch();renderRememberToggle();renderContextToggle();render();setMode(state.mode);updateGroupMethod(state.groupMethod);updatePairMethod(state.pairMethod);
  setText('pageName',({playground:uiText('隨機遊樂場'),studio:uiText('名單工作室'),ideas:uiText('玩法靈感')})[state.page]);
  if(state.order.length)renderOrderResult();else setText('orderResult',uiText('點擊下方按鈕產生順序'));
  if(state.groups.length)renderGroupResult();else setText('groupResult',uiText('點擊下方按鈕產生分組'));
  if(state.pairings.length)renderPairResult();else setText('pairResult',uiText('點擊下方按鈕產生配對'));
  renderOrderReveal();renderGroupReveal();renderPairReveal();renderTaskResult();renderRoleResult();renderReviewResult();renderMixerResult();renderTwistResult();renderBingoResult();renderRoundsResult();renderTurnResult();renderSeatBoard();renderBracketResult();renderLadder();
  if(state.lastWinner){setText('slotName',state.lastWinner);setText('stageSub',t('pickedSub',{name:state.lastWinner}));setText('pickNote',t('pickedNote',{name:state.lastWinner}));setText('pickBtn',t('pickAgain'));setText('palMessage',t('pickedPal',{name:state.lastWinner}))}
  else{setText('slotName',uiText('點擊開始抽選'));setText('stageSub',uiText('每個人都有一樣的機會'));setText('pickBtn',uiText('開始抽選')+' →');setText('palMessage',uiText('嗨！選個玩法，我陪你一起玩。'))}
  if($('rosterDialog').open){updateEditorCount();renderEditorKind()}updateProjectionButton();
}
function syncLanguage(data){
  if(!data||data.language===state.data.language)return;
  state.data.language=data.language;setLanguage(data.language);renderLocalized();
}
function changeLanguage(code){
  if(state.running||code===getLanguage())return;
  state.data.language=code;setLanguage(code);persist();renderLocalized();
}
function closeSidebarDrawer(){document.querySelector('.sidebar').classList.remove('open');if(matchMedia('(max-width:650px)').matches){$('menuBtn').setAttribute('aria-expanded','false');$('menuBtn').setAttribute('aria-label',t('expandSidebar'));$('menuBtn').title=t('expandSidebar')}}
function selectRoster(id){
  if(state.running)return;
  const selected=state.data.rosters.find(r=>r.id===id);if(!selected)return;
  persist();
  state.data[selectedKey[selected.kind]]=id;
  if(selected.kind==='task'&&creativeSlot(state.mode))state.data.creativeDecks[creativeSlot(state.mode)]=id;
  else if(selected.kind==='task')state.data.selectedNormalTaskId=id;
  if(selected.kind==='role')setMode('role');
  else if(selected.kind==='seat')setMode('seat');
  else if(state.mode==='role'&&['person','team'].includes(selected.kind)){state.roleTargetKind=selected.kind;setMode('role')}
  else if(state.mode==='turn'&&['person','team'].includes(selected.kind)){state.turnTargetKind=selected.kind;setMode('turn')}
  else if(state.mode==='bracket'&&['person','team'].includes(selected.kind)){state.bracketTargetKind=selected.kind;setMode('bracket')}
  else if(state.mode==='ladder'&&['person','team'].includes(selected.kind)){state.ladderTargetKind=selected.kind;setMode('ladder')}
  else if(selected.kind==='resource')setMode('ladder');
  else if(selected.kind!==currentKind())setMode(({person:'group',team:'pair',task:'task'})[selected.kind]);
  clearResults();restoreProgress();persist();renderLocalized();closeSidebarDrawer();
}
function clearResults(){
  state.order=[];state.groups=[];state.pairings=[];state.taskDraws=[];state.rolesAssigned=[];state.previousRoles=[];state.reviewRounds=[];state.roundsResult=[];state.roundsRevealIndex=0;state.turnWinnerIndex=null;state.mixerPairs=[];state.twistIndices=[];state.bingoRows=[];state.bingoMarks.clear();
  state.lastWinner=null;setText('pickBtn',uiText('開始抽選')+' →');setText('slotName',uiText('點擊開始抽選'));setText('stageSub',uiText('每個人都有一樣的機會'));setText('pickNote','');
  document.querySelectorAll('.mystery-card').forEach(card=>{card.classList.remove('selected');card.querySelector('.card-front').textContent=''});
  $('orderResult').className='result-list empty-result';$('orderResult').classList.toggle('hidden',state.orderDisplay!=='list');setText('orderResult',uiText('點擊下方按鈕產生順序'));
  $('groupResult').className='group-result empty-result';$('groupResult').classList.toggle('hidden',state.groupDisplay!=='grid');setText('groupResult',uiText('點擊下方按鈕產生分組'));
  $('pairResult').className='group-result empty-result';$('pairResult').classList.toggle('hidden',state.pairDisplay!=='grid');setText('pairResult',uiText('點擊下方按鈕產生配對'));
  state.orderRevealIndex=0;state.groupRevealIndex=0;state.pairRevealIndex=0;state.reviewRevealIndex=0;renderOrderReveal();renderGroupReveal();renderPairReveal();renderTaskResult();renderRoleResult();renderReviewResult();renderMixerResult();renderTwistResult();renderBingoResult();renderRoundsResult();renderTurnResult();renderSeatBoard();renderBracketResult();
  for(const id of ['copyOrder','copyGroup','copyPair','copyTask','copyRole','copyReview','copyMixer','copyTwist','copyRounds','copyTurn','exportOrder','exportGroup','exportPair','exportTask','exportRole','exportReview','exportMixer','exportTwist','exportBingo','exportRounds','exportTurn','printBingo'])$(id).disabled=true;
  renderContext();
}
function setMode(mode){if(state.mode==='task'&&mode!=='task')state.data.selectedNormalTaskId=state.data.selectedTaskId;state.mode=mode;const slot=creativeSlot(mode);if(slot)state.data.selectedTaskId=creativeDeck(slot).id;else if(mode==='task')state.data.selectedTaskId=state.data.selectedNormalTaskId;document.body.classList.toggle('stage-pick',mode==='pick');document.body.classList.toggle('seat-active',mode==='seat');for(const key of Object.keys(activityMeta))$(key+'Panel').classList.toggle('hidden',key!==mode);setText('cardKicker',activityMeta[mode][3]);setText('cardTitle',t(activityMeta[mode][4]));setText('activityHelpTitle',t(activityMeta[mode][1]));setText('activityHelpText',t(`${mode}Help`));$('activityHelpPanel').hidden=true;$('activityHelpBtn').setAttribute('aria-expanded','false');$('activityHelpBtn').setAttribute('aria-label',t('showActivityHelp',{name:t(activityMeta[mode][1])}));renderActivityBrowser();renderRosterChoices();renderStats();renderRosterStudio();renderContext()}
function setDisplay(display){if(state.running)return;state.display=display;document.querySelectorAll('[data-display]').forEach(b=>b.classList.toggle('selected',b.dataset.display===display));$('slotStage').classList.toggle('hidden',display!=='slot');$('wheelStage').classList.toggle('hidden',display!=='wheel');$('cardStage').classList.toggle('hidden',display!=='cards');drawWheel()}
function setOrderDisplay(display){state.orderDisplay=display;document.querySelectorAll('[data-order-display]').forEach(b=>b.classList.toggle('selected',b.dataset.orderDisplay===display));$('orderResult').classList.toggle('hidden',display!=='list');$('orderReveal').classList.toggle('hidden',display!=='reveal');renderOrderReveal();renderContext()}
function setGroupDisplay(display){state.groupDisplay=display;document.querySelectorAll('[data-group-display]').forEach(b=>b.classList.toggle('selected',b.dataset.groupDisplay===display));$('groupResult').classList.toggle('hidden',display!=='grid');$('groupReveal').classList.toggle('hidden',display!=='reveal');renderGroupReveal();renderContext()}
function setPairDisplay(display){state.pairDisplay=display;document.querySelectorAll('[data-pair-display]').forEach(b=>b.classList.toggle('selected',b.dataset.pairDisplay===display));$('pairResult').classList.toggle('hidden',display!=='grid');$('pairReveal').classList.toggle('hidden',display!=='reveal');renderPairReveal();renderContext()}
function animateReveal(id){const card=$(id);card.classList.remove('revealed');void card.offsetWidth;card.classList.add('revealed')}
function renderOrderReveal(){
  const total=state.order.length,index=state.orderRevealIndex;
  $('revealOrderBtn').disabled=!total||index>=total;
  setText('orderProgress',total?t('orderRevealProgress',{done:Math.min(index,total),total}):(uiText('尚未產生順序')));
  if(!total){setText('orderRevealNumber','?');setText('orderRevealName',uiText('產生順序後，點擊揭曉'));setText('orderRevealHint',uiText('每次揭曉一位'))}
  else if(index===0){setText('orderRevealNumber','READY');setText('orderRevealName',t('orderRevealFirst'));setText('orderRevealHint',t('orderReady'))}
  else{setText('orderRevealNumber',t('rank',{index}));setText('orderRevealName',label(state.order[index-1],rosterForKind('person')));setText('orderRevealHint',index<total?t('revealNextPerson'):t('allRevealed'))}
}
function revealOrder(){if(state.orderRevealIndex>=state.order.length)return;state.orderRevealIndex++;renderOrderReveal();renderContext();animateReveal('revealOrderBtn');tone(523,.09);tone(659,.12,.1)}
function renderGroupReveal(){
  const total=state.groups.length,index=state.groupRevealIndex;
  $('revealGroupBtn').disabled=!total||index>=total;
  setText('groupProgress',total?t('groupRevealProgress',{done:Math.min(index,total),total}):(uiText('尚未產生分組')));
  if(!total){setText('groupRevealNumber','?');setText('groupRevealName',uiText('產生分組後，點擊揭曉'));setText('groupRevealMembers',uiText('每次揭曉一組'))}
  else if(index===0){setText('groupRevealNumber','READY');setText('groupRevealName',t('groupRevealFirst'));setText('groupRevealMembers',t('groupsReady'))}
  else{setText('groupRevealNumber',t('groupNumber',{index}));setText('groupRevealName',t('groupCard',{index,count:state.groups[index-1].length}));setText('groupRevealMembers',state.groups[index-1].map(row=>label(row,rosterForKind('person'))).join(getLanguage()==='en'?', ':'、'))}
}
function revealGroup(){if(state.groupRevealIndex>=state.groups.length)return;state.groupRevealIndex++;renderGroupReveal();renderContext();animateReveal('revealGroupBtn');tone(523,.09);tone(659,.12,.1)}
function renderPairReveal(){
  const total=state.pairings.length,index=state.pairRevealIndex;
  $('revealPairBtn').disabled=!total||index>=total;
  setText('pairProgress',total?pairText('pairRevealProgress',total,{done:Math.min(index,total),total}):uiText('尚未產生配對'));
  if(!total){setText('pairRevealNumber','?');setText('pairRevealName',uiText('產生配對後，點擊揭曉'));setText('pairRevealTeams',uiText('每次揭曉一對'))}
  else if(index===0){setText('pairRevealNumber','READY');setText('pairRevealName',t('pairRevealFirst'));setText('pairRevealTeams',t('pairsReady'))}
  else{setText('pairRevealNumber',t('pairNumber',{index}));setText('pairRevealName',t('pairCard',{index,count:state.pairings[index-1].length}));setText('pairRevealTeams',state.pairings[index-1].map(row=>label(row,rosterForKind('team'))).join(getLanguage()==='en'?', ':'、'))}
}
function revealPair(){if(state.pairRevealIndex>=state.pairings.length)return;state.pairRevealIndex++;renderPairReveal();renderContext();animateReveal('revealPairBtn');tone(523,.09);tone(659,.12,.1)}
function drawWheel(){
  const canvas=$('wheelCanvas'),ctx=canvas.getContext('2d'),r=roster();if(!ctx)return;
  const names=r.rows.filter((_,i)=>!$('excludePicked').checked||!r.picked.includes(i)).map(row=>label(row,r));
  const list=names.length?names:[t('emptyRoster')];const colors=['#72b9ee','#90d0f4','#b0ddf8','#a7cff0','#7daee5','#91c8ed'];
  const size=Math.max(32,Math.round(canvas.clientWidth)||380),dpr=Math.min(window.devicePixelRatio||1,2),center=size/2,radius=center-5;
  canvas.width=Math.round(size*dpr);canvas.height=Math.round(size*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);ctx.translate(center,center);
  const slice=2*Math.PI/list.length,textRadius=radius*.66,fontSize=list.length<=10?Math.min(23,Math.max(17,size*.055)):list.length<=18?Math.min(18,Math.max(14,size*.044)):14;
  list.forEach((name,i)=>{
    const start=-Math.PI/2+i*slice,end=start+slice,angle=start+slice/2;
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,radius,start,end);ctx.closePath();ctx.fillStyle=colors[i%colors.length];ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2.5;ctx.stroke();
    const text=list.length>20?String(i+1):name.length>8?name.slice(0,7)+'…':name;
    const maxWidth=Math.max(22,2*textRadius*Math.sin(slice/2)*.9);
    ctx.fillStyle='#173d75';ctx.font=`700 ${fontSize}px "Noto Sans TC","PingFang TC",sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(text,Math.cos(angle)*textRadius,Math.sin(angle)*textRadius,maxWidth);
  });
}
function celebrate(){if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;const stage=state.display==='wheel'?$('wheelStage'):state.display==='cards'?$('cardStage'):$('slotStage');for(let i=0;i<20;i++){const bit=document.createElement('span');bit.className='confetti';bit.style.left=`${35+randomInt(30)}%`;bit.style.top='45%';bit.style.background=['#5dabeb','#ffd675','#9ed7bc','#f99bb4'][i%4];bit.style.setProperty('--x',`${randomInt(300)-150}px`);bit.style.setProperty('--y',`${randomInt(220)-80}px`);stage.append(bit);setTimeout(()=>bit.remove(),1000)}}
function pick(cardIndex=null){
  if(state.running)return;const r=roster(),exclude=$('excludePicked').checked;let pool=r.rows.map((_,i)=>i).filter(i=>!exclude||!r.picked.includes(i));
  if(!pool.length){notify(t('roundComplete'));return}
  if(state.display==='wheel')drawWheel();
  const winnerIndex=pool[randomInt(pool.length)],winner=label(r.rows[winnerIndex],r);state.running=true;$('pickBtn').disabled=true;setText('pickNote',t('picking'));
  const duration=window.matchMedia('(prefers-reduced-motion: reduce)').matches?100:2200;
  shuffleSound();
  if(state.display==='slot'){
    let step=0;const timer=setInterval(()=>{setText('slotName',label(r.rows[pool[randomInt(pool.length)]],r));if(step++%4===0)tone(420+randomInt(5)*45,.035)},65);
    setTimeout(()=>{clearInterval(timer);finishPick(r,winner,winnerIndex,exclude)},duration);
  }else if(state.display==='wheel'){
    const wheel=$('wheelCanvas');wheel.style.transition='none';wheel.style.transform='rotate(0deg)';void wheel.offsetHeight;
    const wedge=360/pool.length,target=360-(pool.indexOf(winnerIndex)+.5)*wedge;
    wheel.style.transition=`transform ${duration}ms cubic-bezier(.12,.74,.18,1)`;wheel.style.transform=`rotate(${1440+target}deg)`;
    const ticks=setInterval(()=>tone(420+randomInt(4)*50,.04),260);
    setTimeout(()=>{clearInterval(ticks);finishPick(r,winner,winnerIndex,exclude)},duration);
  }else{
    const selected=cardIndex??randomInt(3);
    document.querySelectorAll('.mystery-card').forEach(card=>{card.classList.remove('selected');card.querySelector('.card-front').textContent=''});
    const chosen=document.querySelector(`[data-card="${selected}"]`);
    setTimeout(()=>{chosen.querySelector('.card-front').textContent=winner;chosen.classList.add('selected');finishPick(r,winner,winnerIndex,exclude)},Math.min(duration,750));
  }
}
function finishPick(r,winner,index,exclude){if(exclude)r.picked.push(index);state.running=false;state.lastWinner=winner;setText('slotName',winner);setText('stageSub',t('pickedSub',{name:winner}));setText('pickNote',t('pickedNote',{name:winner}));setText('pickBtn',t('pickAgain'));persist();renderStats();palSays(t('pickedPal',{name:winner}));successSound();celebrate()}
function renderOrderResult(){
  const r=rosterForKind('person');const items=state.order.map((row,i)=>{const div=document.createElement('div');div.className='result-item';const b=document.createElement('b');b.textContent=String(i+1).padStart(2,'0');const span=document.createElement('span');span.textContent=label(row,r);div.append(b,span);return div});
  $('orderResult').className='result-list';$('orderResult').classList.toggle('hidden',state.orderDisplay!=='list');$('orderResult').replaceChildren(...items);$('copyOrder').disabled=false;$('exportOrder').disabled=false;renderOrderReveal();renderContext();
}
function generateOrder(){const r=roster();state.order=shuffle(r.rows);state.orderRevealIndex=0;shuffleSound();renderOrderResult();palSays(t('orderDonePal'))}
function updateGroupMethod(method){state.groupMethod=method;document.querySelectorAll('[data-group-method]').forEach(b=>b.classList.toggle('active',b.dataset.groupMethod===method));setText('groupNumberLabel',t(method==='count'?'groupCountLabel':'groupSizeLabel'));updateGroupHint()}
function updateGroupHint(){setText('groupHint',t(state.groupMethod==='count'?'groupCountHint':'groupSizeHint',{count:$('groupNumber').value}));renderContext()}
function renderGroupResult(){
  const r=rosterForKind('person');const cards=state.groups.map((group,i)=>{const div=document.createElement('div');div.className='group-card';const b=document.createElement('b');b.textContent=t('groupCard',{index:i+1,count:group.length});div.append(b,...group.map(row=>{const span=document.createElement('span');span.textContent=label(row,r);return span}));return div});
  $('groupResult').className='group-result';$('groupResult').classList.toggle('hidden',state.groupDisplay!=='grid');$('groupResult').replaceChildren(...cards);$('copyGroup').disabled=false;$('exportGroup').disabled=false;renderGroupReveal();renderContext();
}
function generateGroups(){const r=roster();state.groups=makeGroups(r.rows,state.groupMethod,$('groupNumber').value);state.groupRevealIndex=0;shuffleSound();renderGroupResult();palSays(t('groupDonePal',{count:state.groups.length}))}
function pairText(key,count,values={}){return t(count===1?`${key}One`:key,{count,...values})}
function clearPairings(){if(!state.pairings.length)return;state.pairings=[];state.pairRevealIndex=0;$('pairResult').className='group-result empty-result';$('pairResult').classList.toggle('hidden',state.pairDisplay!=='grid');setText('pairResult',uiText('點擊下方按鈕產生配對'));$('copyPair').disabled=true;$('exportPair').disabled=true;renderPairReveal()}
function updatePairMethod(method){if(state.pairMethod!==method)clearPairings();state.pairMethod=method;document.querySelectorAll('[data-pair-method]').forEach(b=>b.classList.toggle('active',b.dataset.pairMethod===method));setText('pairNumberLabel',t(method==='count'?'pairCountLabel':'pairSizeLabel'));updatePairHint()}
function updatePairHint(){const r=rosterForKind('team'),plan=planTeamMatches(r.rows.length,state.pairMethod,$('pairNumber').value);setText('pairHint',r.rows.length<2?t('needTwoTeams'):pairText('pairPlanHint',plan.count,{min:Math.min(...plan.sizes),max:Math.max(...plan.sizes)}));renderContext()}
function renderPairResult(){
  const r=rosterForKind('team');const cards=state.pairings.map((match,i)=>{const div=document.createElement('div');div.className='group-card';const b=document.createElement('b');b.textContent=t('pairCard',{index:i+1,count:match.length});div.append(b,...match.map(row=>{const span=document.createElement('span');span.textContent=label(row,r);return span}));return div});
  $('pairResult').className='group-result';$('pairResult').classList.toggle('hidden',state.pairDisplay!=='grid');$('pairResult').replaceChildren(...cards);$('copyPair').disabled=false;$('exportPair').disabled=false;renderPairReveal();renderContext();
}
function generatePairings(){const r=rosterForKind('team');if(r.rows.length<2){notify(t('needTwoTeams'));return}state.pairings=makeTeamMatches(r.rows,state.pairMethod,$('pairNumber').value);state.pairRevealIndex=0;shuffleSound();renderPairResult();palSays(pairText('pairDonePal',state.pairings.length))}
function renderTaskResult(){
  const r=rosterForKind('task'),last=state.taskDraws.at(-1);
  if(last){const parts=r.displayColumns.map(i=>localizedRow(last,r)[i]).filter(Boolean);setText('taskStageTitle',parts[0]||'—');setText('taskStageDetail',parts.slice(1).join(' · ')||t('taskDone',{count:state.taskDraws.length}))}
  else{setText('taskStageTitle',uiText('準備開箱'));setText('taskStageDetail',uiText('按下按鈕，看看這次要挑戰什麼！'))}
  $('taskStage').classList.toggle('opened',Boolean(last));
  $('taskHistory').replaceChildren(...(state.taskDraws.length?[(()=>{const heading=document.createElement('b');heading.textContent=t('taskHistoryTitle');return heading})(),...state.taskDraws.map((row,i)=>{const item=document.createElement('span');item.textContent=`${i+1}. ${label(row,r)}`;return item})]:[]));
  $('copyTask').disabled=!last;$('exportTask').disabled=!last;
}
function drawTask(){
  if(state.running)return;const r=rosterForKind('task'),exclude=$('taskNoRepeat').checked,pool=r.rows.map((_,i)=>i).filter(i=>!exclude||!r.picked.includes(i));
  if(!pool.length){notify(t('taskEmpty'));return}
  const index=pool[randomInt(pool.length)];state.running=true;$('taskBtn').disabled=true;$('taskStage').classList.remove('opened');setText('taskStageTitle','✦ ✦ ✦');setText('taskStageDetail','');shuffleSound();
  setTimeout(()=>{if(exclude)r.picked.push(index);state.taskDraws.push(r.rows[index]);state.running=false;$('taskBtn').disabled=false;persist();renderTaskResult();renderStats();palSays(t('taskPickedPal',{name:label(r.rows[index],r)}));successSound()},reducedMotion?80:520);
}
function renderRoleResult(){
  if(!state.rolesAssigned.length){$('roleResult').className='assignment-list empty-result';setText('roleResult',uiText('點擊下方按鈕分派角色'))}
  else{
    const targetRoster=rosterForKind(state.roleTargetKind),deck=rosterForKind('role');
    $('roleResult').className='assignment-list';$('roleResult').replaceChildren(...state.rolesAssigned.map(({target,role})=>{const card=document.createElement('div');card.className='assignment-item';const who=document.createElement('b');who.textContent=label(target,targetRoster);const arrow=document.createElement('span');arrow.textContent='→';const job=document.createElement('strong');job.textContent=label(role,deck);card.append(who,arrow,job);return card}));
  }
  $('copyRole').disabled=!state.rolesAssigned.length;$('exportRole').disabled=!state.rolesAssigned.length;
}
function generateRoles(){
  const targets=rosterForKind(state.roleTargetKind).rows,roles=rosterForKind('role').rows;
  if(!targets.length||!roles.length){notify(t('needRoleTargets'));return}
  state.rolesAssigned=assignRoles(targets,roles,state.previousRoles);state.previousRoles=state.rolesAssigned;shuffleSound();renderRoleResult();renderContext();palSays(t('roleAssignedPal'));
}
function renderReviewReveal(){
  const total=state.reviewRounds.length,index=state.reviewRevealIndex,r=rosterForKind('team');$('revealReviewBtn').disabled=!total||index>=total;
  setText('reviewProgress',total?t('reviewRevealProgress',{done:index,total}):uiText('尚未產生互評路線'));
  if(!total){setText('reviewRevealNumber','?');setText('reviewRevealTitle',uiText('產生後，逐輪揭曉'));setText('reviewRevealPairs',uiText('每次揭曉一輪'))}
  else if(!index){setText('reviewRevealNumber','READY');setText('reviewRevealTitle',t('reviewRevealFirst'));setText('reviewRevealPairs',t('reviewReadyText'))}
  else{setText('reviewRevealNumber',t('reviewRound',{index}));setText('reviewRevealTitle',t('reviewRound',{index}));$('reviewRevealPairs').replaceChildren(...state.reviewRounds[index-1].map(({reviewer,subject})=>{const item=document.createElement('span');item.textContent=t('reviewLink',{from:label(reviewer,r),to:label(subject,r)});return item}))}
}
function renderReviewResult(){
  const r=rosterForKind('team');
  if(!state.reviewRounds.length){$('reviewResult').className='review-result empty-result';setText('reviewResult',uiText('點擊下方按鈕產生互評路線'))}
  else{$('reviewResult').className='review-result';$('reviewResult').replaceChildren(...state.reviewRounds.map((round,i)=>{const card=document.createElement('article');card.className='review-round';const heading=document.createElement('b');heading.textContent=t('reviewRound',{index:i+1});card.append(heading,...round.map(({reviewer,subject})=>{const line=document.createElement('span');line.textContent=t('reviewLink',{from:label(reviewer,r),to:label(subject,r)});return line}));return card}))}
  $('reviewResult').classList.toggle('hidden',state.reviewDisplay!=='grid');$('reviewReveal').classList.toggle('hidden',state.reviewDisplay!=='reveal');$('copyReview').disabled=!state.reviewRounds.length;$('exportReview').disabled=!state.reviewRounds.length;renderReviewReveal();
}
function setReviewDisplay(display){state.reviewDisplay=display;document.querySelectorAll('[data-review-display]').forEach(b=>b.classList.toggle('selected',b.dataset.reviewDisplay===display));renderReviewResult();renderContext()}
function clearReview(){state.reviewRounds=[];state.reviewRevealIndex=0;renderReviewResult();renderContext()}
function generateReview(){
  const r=rosterForKind('team');if(r.rows.length<2){notify(t('needReviewTeams'));return}
  state.reviewRounds=makeReviewCircuit(r.rows,$('reviewRounds').value);state.reviewRevealIndex=0;shuffleSound();renderReviewResult();renderContext();palSays(t('reviewAssignedPal'));
}
function revealReview(){if(state.reviewRevealIndex>=state.reviewRounds.length)return;state.reviewRevealIndex++;renderReviewReveal();animateReveal('revealReviewBtn');renderContext();tone(523,.09);tone(659,.12,.1)}
function renderMixerResult(){
  const topic=creativeDeck('topic'),format=creativeDeck('format'),topics=creativeRows('topic'),formats=creativeRows('format'),last=state.mixerPairs.at(-1);
  setText('mixerTopic',last?label(topics[last[0]],topic):'？');setText('mixerFormat',last?label(formats[last[1]],format):'？');
  $('mixerHistory').replaceChildren(...state.mixerPairs.map((pair,i)=>{const chip=document.createElement('span');chip.textContent=`${i+1}. ${label(topics[pair[0]],topic)} + ${label(formats[pair[1]],format)}`;return chip}));
  $('copyMixer').disabled=!last;$('exportMixer').disabled=!last;
  const total=topics.length*formats.length-(topic.id===format.id?topics.length:0);
  setText('mixerHint',t('mixerHint',{left:Math.max(0,total-state.mixerPairs.length),total}));
}
function generateMixer(){
  const topic=creativeDeck('topic'),format=creativeDeck('format'),pair=drawIdeaPair(creativeRows('topic'),creativeRows('format'),state.mixerPairs,topic.id===format.id);
  if(!pair){notify(t('mixerEmpty'));return}state.mixerPairs.push(pair);shuffleSound();renderMixerResult();renderContext();palSays(t('mixerPal'));
}
function renderTwistResult(){
  const deck=creativeDeck('twist'),rows=creativeRows('twist'),index=state.twistIndices.at(-1),last=index===undefined?null:rows[index];
  if(last){const parts=deck.displayColumns.map(i=>localizedRow(last,deck)[i]).filter(Boolean);setText('twistTitle',parts[0]||'—');setText('twistDetail',parts.slice(1).join(' · ')||t('twistUsed',{count:state.twistIndices.length}))}
  else{setText('twistTitle',t('twistReady'));setText('twistDetail',t('twistReadyHint'))}
  $('twistStage').classList.toggle('opened',Boolean(last));$('twistHistory').replaceChildren(...state.twistIndices.map((i,n)=>{const chip=document.createElement('span');chip.textContent=`${n+1}. ${label(rows[i],deck)}`;return chip}));
  $('copyTwist').disabled=!last;$('exportTwist').disabled=!last;setText('twistHint',t('twistHint',{left:Math.max(0,rows.length-state.twistIndices.length)}));
}
function generateTwist(){
  const pool=creativeRows('twist').map((_,i)=>i).filter(i=>!state.twistIndices.includes(i));if(!pool.length){notify(t('twistEmpty'));return}
  state.twistIndices.push(pool[randomInt(pool.length)]);shuffleSound();renderTwistResult();renderContext();palSays(t('twistPal'));
}
function bingoWins(size){
  if(!state.bingoRows.length)return 0;const marked=state.bingoMarks,lines=[];
  for(let n=0;n<size;n++){lines.push(Array.from({length:size},(_,i)=>n*size+i));lines.push(Array.from({length:size},(_,i)=>i*size+n))}
  lines.push(Array.from({length:size},(_,i)=>i*size+i),Array.from({length:size},(_,i)=>i*size+size-1-i));
  return lines.filter(line=>line.every(i=>marked.has(i))).length;
}
function renderBingoResult(){
  const board=$('bingoBoard'),size=Number($('bingoSize').value),deck=creativeDeck('bingo');board.style.setProperty('--bingo-size',size);
  if(!state.bingoRows.length){board.replaceChildren((()=>{const p=document.createElement('p');p.textContent=t('bingoReady');return p})());setText('bingoHint',t('bingoNeed',{count:size*size,available:bingoPool().length}))}
  else{
    board.replaceChildren(...state.bingoRows.map((row,i)=>{const cell=document.createElement('button');cell.type='button';cell.className='bingo-cell'+(state.bingoMarks.has(i)?' marked':'');cell.setAttribute('aria-pressed',String(state.bingoMarks.has(i)));cell.textContent=label(row,deck);cell.addEventListener('click',()=>{const before=bingoWins(size);state.bingoMarks.has(i)?state.bingoMarks.delete(i):state.bingoMarks.add(i);renderBingoResult();renderContext();if(bingoWins(size)>before)successSound()});return cell}));
    setText('bingoHint',t('bingoProgress',{marked:state.bingoMarks.size,total:state.bingoRows.length,lines:bingoWins(size)}));
  }
  $('printBingo').disabled=!state.bingoRows.length;$('exportBingo').disabled=!state.bingoRows.length;
}
function generateBingo(){
  const size=Number($('bingoSize').value);state.bingoRows=makeBingoCard(bingoPool(),size);if(!state.bingoRows.length){notify(t('bingoNeed',{count:size*size,available:bingoPool().length}));return}
  state.bingoMarks.clear();shuffleSound();renderBingoResult();renderContext();palSays(t('bingoPal'));
}
function roundCard(round,index,r){
  const card=document.createElement('article');card.className='rotation-round';const heading=document.createElement('h4');heading.textContent=t('rotationRound',{index:index+1});card.append(heading);
  const tables=document.createElement('div');tables.className='rotation-tables';tables.append(...round.map((group,i)=>{const table=document.createElement('div');table.className='rotation-table';const title=document.createElement('b');title.textContent=t('rotationTable',{index:i+1,count:group.length});table.append(title,...group.map(person=>{const item=document.createElement('span');item.textContent=label(r.rows[person],r);return item}));return table}));card.append(tables);return card;
}
function renderRoundsResult(){
  const r=rosterForKind('person'),history=rotationFor(r).mixer;state.roundsResult=history;
  const grid=$('roundsResult'),reveal=$('roundsReveal'),visible=state.roundsDisplay==='grid';grid.classList.toggle('hidden',!visible);reveal.classList.toggle('hidden',visible);
  grid.className='rotation-rounds'+(history.length?'':' empty-result')+(visible?'':' hidden');grid.replaceChildren(...(history.length?history.map((round,i)=>roundCard(round,i,r)):[document.createTextNode(t('roundsReady'))]));
  const shown=Math.min(state.roundsRevealIndex,history.length);setText('roundsProgress',history.length?t('roundsProgress',{shown,total:history.length}):t('roundsReadyShort'));
  $('roundsRevealContent').replaceChildren(...history.slice(0,shown).map((round,i)=>roundCard(round,i,r)));$('revealRoundsBtn').disabled=!history.length||shown>=history.length;
  $('copyRounds').disabled=!history.length;$('exportRounds').disabled=!history.length;setText('roundsHint',t('roundsHistory',{count:history.length}));
}
function generateRounds(){
  const r=rosterForKind('person');if(r.rows.length<2){notify(t('needRotationPeople'));return}
  const history=rotationFor(r),next=makeMixerRounds(r.rows.length,$('roundsSize').value,$('roundsCount').value,history.mixer);history.mixer.push(...next);state.roundsRevealIndex=0;persist();shuffleSound();renderRoundsResult();renderContext();palSays(t('roundsPal'));
}
function renderTurnResult(){
  const r=rosterForKind(state.turnTargetKind),history=rotationFor(r).turns,counts=r.rows.map((_,i)=>history.filter(value=>value===i).length),last=history.at(-1);
  setText('turnWinner',last===undefined?t('turnReady'):label(r.rows[last],r));setText('turnDetail',history.length?t('turnLast',{count:history.length}):t('turnReadyHint'));
  $('turnStage').classList.toggle('opened',history.length>0);setText('turnHint',history.length?t(history.length===1?'turnSummaryOne':'turnSummary',{count:history.length,min:Math.min(...counts),max:Math.max(...counts)}):t('turnFirstHint'));
  $('turnLedger').replaceChildren(...r.rows.map((row,i)=>{const line=document.createElement('div');line.className='turn-ledger-item'+(i===last?' latest':'');const name=document.createElement('span');name.textContent=label(row,r);const count=document.createElement('b');count.textContent=t(counts[i]===1?'turnOnce':'turnTimes',{count:counts[i]});line.append(name,count);return line}));
  $('copyTurn').disabled=!history.length;$('exportTurn').disabled=!history.length;
}
function generateTurn(){
  const r=rosterForKind(state.turnTargetKind),history=rotationFor(r).turns,index=fairTurnIndex(r.rows.length,history);if(index<0){notify(t('needTurnTargets'));return}
  history.push(index);persist();shuffleSound();renderTurnResult();renderContext();palSays(t('turnPal',{name:label(r.rows[index],r)}));successSound();
}
function saveSeatSession(session){const people=rosterForKind('person'),seats=rosterForKind('seat');state.data.seatSessions[people.id]??={};state.data.seatSessions[people.id][seats.id]=session}
function clearSeatSessions(seatId){for(const sessions of Object.values(state.data.seatSessions))delete sessions[seatId]}
function recordSeatUndo(settings=seatRenderedSettings){
  const seatId=rosterForKind('seat').id,rule=settings?.seatId===seatId?settings.rule:$('seatRule').value,keyRule=settings?.seatId===seatId?settings.keyRule:$('seatKeyRule').value;
  recordSeatState(state.data,seatId,captureSeatState(state.data,seatId,rule,keyRule));
}
function undoSeatChange(){
  const seatId=rosterForKind('seat').id,snapshot=restorePreviousSeatState(state.data,seatId);
  if(!snapshot)return;
  $('seatRule').value=snapshot.rule;$('seatKeyRule').value=snapshot.keyRule;
  persist();renderSeatBoard();renderContext();renderStats();notify(t('seatUndoDone'));
}
function syncSeatGridInputs(){
  const seats=rosterForKind('seat'),columns=seats.layoutColumns||4;
  $('seatGridColumns').value=String(Math.min(16,columns));
  $('seatGridRows').value=String(Math.min(16,seats.layoutRows||Math.ceil(seats.rows.length/columns)));
}
function createSeatGrid(){
  const rows=Number($('seatGridRows').value),columns=Number($('seatGridColumns').value),grid=makeSeatGrid(rows,columns);
  if(!grid.length){notify(t('seatGridInvalid'));return}
  const current=rosterForKind('seat');let id;
  if(isGeneratedSeatMap(current)){id=current.id;clearRelatedSessions(current);Object.assign(current,{name:t('generatedSeatMap',{rows,columns}),columns:[t('seatNameColumn')],rows:grid,layoutRows:rows,layoutColumns:columns,generatedSeatMap:true,displayColumns:[0],picked:[]})}
  else{id=crypto.randomUUID();state.data.rosters.push({id,kind:'seat',name:t('generatedSeatMap',{rows,columns}),columns:[t('seatNameColumn')],rows:grid,layoutRows:rows,layoutColumns:columns,generatedSeatMap:true,displayColumns:[0],picked:[]})}
  state.data.selectedSeatId=id;persist();renderLocalized();notify(t('seatGridCreated',{count:grid.length}));
}
function clearSeatMove(){
  seatMovePerson=null;seatMovePlans.clear();
  cancelAnimationFrame(seatScrollFrame);seatScrollFrame=0;seatDragGhost?.remove();seatDragGhost=null;
  for(const cell of $('seatBoard').children)cell.classList.remove('move-source','move-valid','move-invalid','move-hover');
  $('seatBoard').classList.remove('moving');
}
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&seatMovePerson!==null)clearSeatMove()});
function seatDragTarget(x,y){
  const board=$('seatBoard'),cell=document.elementFromPoint(x,y)?.closest('.seat-cell');
  return cell&&board.contains(cell)?cell:null;
}
function updateSeatDragVisual(){
  if(!seatPointer?.dragging)return;
  const {x,y}=seatPointer,board=$('seatBoard'),target=seatDragTarget(x,y);
  for(const cell of board.children)cell.classList.toggle('move-hover',cell===target);
  if(!seatDragGhost)return;
  seatDragGhost.classList.toggle('allowed',Boolean(target&&seatMovePlans.get(Number(target.dataset.seat))));
  seatDragGhost.classList.toggle('denied',Boolean(target&&!seatMovePlans.get(Number(target.dataset.seat))));
  seatDragGhost.style.left=`${Math.max(8,Math.min(x+18,innerWidth-seatDragGhost.offsetWidth-8))}px`;
  seatDragGhost.style.top=`${y>innerHeight-95?y-seatDragGhost.offsetHeight-18:y+18}px`;
}
function scrollSeatDrag(){
  if(!seatPointer?.dragging){seatScrollFrame=0;return}
  const {x,y}=seatPointer,board=$('seatBoard'),content=document.querySelector('.content'),viewport=content?.getBoundingClientRect();
  const edgeSpeed=(value,min,max)=>value<min+64?-Math.min(22,(min+64-value)*.35):value>max-64?Math.min(22,(value-max+64)*.35):0;
  if(viewport&&content.scrollHeight>content.clientHeight)content.scrollTop+=edgeSpeed(y,viewport.top,viewport.bottom);
  else if(document.scrollingElement.scrollHeight>innerHeight)window.scrollBy(0,edgeSpeed(y,0,innerHeight));
  const bounds=board.getBoundingClientRect();
  if(y>=bounds.top&&y<=bounds.bottom&&board.scrollWidth>board.clientWidth)board.scrollLeft+=edgeSpeed(x,bounds.left,bounds.right);
  if(x>=bounds.left&&x<=bounds.right&&board.scrollHeight>board.clientHeight)board.scrollTop+=edgeSpeed(y,bounds.top,bounds.bottom);
  updateSeatDragVisual();seatScrollFrame=requestAnimationFrame(scrollSeatDrag);
}
function showSeatDragGhost(person,source){
  const people=rosterForKind('person'),seats=rosterForKind('seat'),ghost=document.createElement('div');
  ghost.className='seat-drag-ghost';ghost.setAttribute('aria-hidden','true');
  const sparkle=document.createElement('span'),text=document.createElement('span');sparkle.textContent='✦';text.textContent=`${label(people.rows[person],people)} · ${label(seats.rows[source],seats)}`;
  ghost.append(sparkle,text);document.body.append(ghost);seatDragGhost=ghost;updateSeatDragVisual();
}
function startSeatMove(person){
  const people=rosterForKind('person'),seats=rosterForKind('seat'),session=seatSession(people,seats);
  if(!session?.assignments?.some(item=>item.person===person))return;
  seatMovePerson=person;seatMovePlans=new Map();
  const available=seats.rows.flatMap((_,i)=>seatOpen(seats,i)?[i]:[]),keys=people.rows.map(row=>extractGroupKey(row,people.groupKey));
  for(let i=0;i<seats.rows.length;i++){
    const plan=moveSeatAssignment(session.assignments,person,i,available,seats.layoutColumns||4,seats.rows.length,session.rule||'none',session.keyRule||'none',keys);
    seatMovePlans.set(i,plan);
    $('seatBoard').children[i]?.classList.toggle('move-valid',Boolean(plan));
    $('seatBoard').children[i]?.classList.toggle('move-invalid',!plan);
  }
  $('seatBoard').classList.add('moving');
  const source=session.assignments.find(item=>item.person===person).seat;
  $('seatBoard').children[source]?.classList.add('move-source');
  notify(t('seatMovePick',{person:label(people.rows[person],people)}));
}
function finishSeatMove(target){
  const people=rosterForKind('person'),seats=rosterForKind('seat'),session=seatSession(people,seats),plan=seatMovePlans.get(target);
  if(seatMovePerson===null||!session||!plan){notify(t('seatMoveBlocked'));return false}
  if(session.assignments.find(item=>item.person===seatMovePerson).seat===target){clearSeatMove();return true}
  const before=new Map(session.assignments.map(item=>[item.person,item.seat]));
  const moved=plan.filter(item=>before.get(item.person)!==item.seat).length;
  recordSeatUndo();
  session.assignments=plan;saveSeatSession(session);clearSeatMove();persist();renderSeatBoard();renderContext();notify(t('seatMoveDone',{count:moved}));return true;
}
function renderSeatBoard(){
  if(seatMovePerson!==null)clearSeatMove();
  const seats=rosterForKind('seat'),people=rosterForKind('person'),board=$('seatBoard'),open=seats.rows.filter((_,i)=>seatOpen(seats,i)).length,rule=$('seatRule').value,columns=seats.layoutColumns||4;
  const keyConfig=people.groupKey,keyValues=people.rows.map(row=>extractGroupKey(row,keyConfig)),keyReady=Boolean(keyConfig?.enabled&&keyValues.length&&keyValues.every(Boolean));
  $('seatKeyRule').disabled=!keyReady;if(!keyReady&&$('seatKeyRule').value!=='none')$('seatKeyRule').value='none';
  const session=seatSession(people,seats);
  if(!state.seatSettingsInitialized){$('seatSettings').open=!session;state.seatSettingsInitialized=true}
  setText('seatSettingsSummary',[rosterName(people),`${seats.layoutRows||Math.ceil(seats.rows.length/columns)} × ${columns}`, $('seatRule').selectedOptions[0]?.textContent, $('seatKeyRule').value==='none'?'':$('seatKeyRule').selectedOptions[0]?.textContent].filter(Boolean).join(' · '));
  setText('seatKeyHint',keyReady?t('seatKeyReady',{column:columnName(people.columns[keyConfig.column],people),start:keyConfig.start,end:keyConfig.end,groups:new Set(keyValues).size}):t('seatKeySetup'));
  if(seatDownloadUrl&&session!==seatDownloadSession)clearSeatDownload();
  board.style.setProperty('--seat-columns',columns);setText('seatFront',t('seatFront'));setText('seatRuleHint',t('seatRuleHint'+rule));const occupant=new Map((session?.assignments||[]).map(pair=>[pair.seat,pair.person]));
  const reserved=new Set();if(rule!=='none')for(const index of occupant.keys())for(const neighbor of seatNeighborIndices(index,columns,seats.rows.length,rule))if(!occupant.has(neighbor))reserved.add(neighbor);
  board.replaceChildren(...seats.rows.map((row,i)=>{
    const available=seatOpen(seats,i),held=available&&reserved.has(i),cell=document.createElement('button');
    cell.type='button';cell.className='seat-cell'+(available?'':' blocked')+(held?' spacing-reserved':'');cell.dataset.seat=String(i);
    cell.setAttribute('aria-pressed',String(!available));cell.setAttribute('aria-label',t('seatToggle',{seat:label(row,seats),status:t(available?(held?'seatReserved':'seatOpen'):'seatClosed')}));
    const name=document.createElement('b');name.textContent=label(row,seats);const status=document.createElement('small');status.textContent=t(available?(held?'seatReserved':'seatOpen'):'seatClosed');cell.append(name,status);
    if(occupant.has(i)){
      const person=occupant.get(i),who=document.createElement('strong');who.textContent=label(people.rows[person],people);cell.append(who);
      cell.dataset.person=String(person);cell.title=t('seatMoveTitle');
      cell.setAttribute('aria-label',`${label(row,seats)}：${who.textContent}。${t('seatMoveTitle')}`);
    }
    cell.addEventListener('click',()=>{
      if(seatSuppressClick)return;
      if(seatMovePerson!==null){finishSeatMove(i);return}
      if(occupant.has(i)){startSeatMove(occupant.get(i));return}
      recordSeatUndo();seatOverrides(seats)[i]=!available;clearSeatSessions(seats.id);persist();renderSeatBoard();renderContext();renderStats();
    });
    return cell;
  }));
  board.onpointerdown=event=>{
    const cell=event.target.closest('.seat-cell');if(!cell||cell.dataset.person===undefined||event.button!==0)return;
    seatPointer={id:event.pointerId,x:event.clientX,y:event.clientY,startX:event.clientX,startY:event.clientY,person:Number(cell.dataset.person),source:Number(cell.dataset.seat),dragging:false};
  };
  board.onpointermove=event=>{
    if(!seatPointer||seatPointer.id!==event.pointerId)return;
    seatPointer.x=event.clientX;seatPointer.y=event.clientY;
    if(!seatPointer.dragging&&Math.hypot(event.clientX-seatPointer.startX,event.clientY-seatPointer.startY)>7){
      seatPointer.dragging=true;startSeatMove(seatPointer.person);board.setPointerCapture(event.pointerId);
      showSeatDragGhost(seatPointer.person,seatPointer.source);seatScrollFrame=requestAnimationFrame(scrollSeatDrag);
    }
    if(!seatPointer.dragging)return;
    event.preventDefault();updateSeatDragVisual();
  };
  board.onpointerup=event=>{
    if(!seatPointer||seatPointer.id!==event.pointerId)return;
    const dragged=seatPointer.dragging;seatPointer=null;if(!dragged)return;
    const target=seatDragTarget(event.clientX,event.clientY);
    if(!target){notify(t('seatMoveBlocked'));clearSeatMove()}
    else if(!finishSeatMove(Number(target.dataset.seat)))clearSeatMove();
    seatSuppressClick=true;setTimeout(()=>seatSuppressClick=false,0);
  };
  board.onpointercancel=()=>{seatPointer=null;clearSeatMove()};
  board.onlostpointercapture=()=>{if(seatPointer?.dragging){seatPointer=null;clearSeatMove()}};
  const unseated=(session?.unseated||[]).map(i=>label(people.rows[i],people));$('seatUnseated').replaceChildren(...(unseated.length?[(()=>{const heading=document.createElement('b');heading.textContent=t('seatUnseated',{count:unseated.length});return heading})(),...unseated.map(name=>{const item=document.createElement('span');item.textContent=name;return item})]:session?[(()=>{const item=document.createElement('span');item.textContent=t('seatEveryone');return item})()]:[]));
  setText('seatHint',t('seatHint',{open,people:people.rows.length})+(session&&rule!=='none'?' '+t('seatSpacingResult',{assigned:session.assignments.length,capacity:session.capacity}):'')+(session?.keyRule&&session.keyRule!=='none'?' '+t('seatKeyResult',{assigned:session.assignments.length,unseated:session.unseated.length}):'')+(session?' '+t('seatMoveInstruction'):''));$('copySeat').disabled=!session?.assignments?.length;$('exportSeat').disabled=false;
  const undoCount=state.data.seatUndo?.[seats.id]?.length||0;
  $('undoSeat').disabled=!undoCount;setText('undoSeat',t('seatUndoSteps',{count:undoCount}));
  seatRenderedSettings={seatId:seats.id,rule:$('seatRule').value,keyRule:$('seatKeyRule').value};
}
function generateSeats(){
  const seats=rosterForKind('seat'),people=rosterForKind('person'),open=seats.rows.flatMap((_,i)=>seatOpen(seats,i)?[i]:[]);if(!people.rows.length||!open.length){notify(t('seatNeed'));return}
  const rule=$('seatRule').value,candidates=chooseSeparatedSeats(open,seats.layoutColumns||4,seats.rows.length,rule);
  const keyRule=$('seatKeyRule').value,keys=people.rows.map(row=>extractGroupKey(row,people.groupKey));
  if(keyRule!=='none'&&(!people.groupKey?.enabled||keys.some(key=>!key))){notify(t('seatKeySetup'));return}
  const result=keyRule==='none'?assignSeats(people.rows.length,candidates):assignSeatsByKey(keys,candidates,seats.layoutColumns||4,seats.rows.length,keyRule);
  recordSeatUndo();
  saveSeatSession({...result,rule,keyRule,capacity:candidates.length});persist();shuffleSound();renderSeatBoard();renderContext();palSays(t('seatPal'));
  $('seatSettings').open=false;
}
function chooseBracketWinner(roundIndex,matchIndex,winner){
  const r=rosterForKind(state.bracketTargetKind),rounds=bracketFor(r),match=rounds[roundIndex]?.[matchIndex];
  if(!match||match.winner===winner||!advanceBracket(rounds,roundIndex,matchIndex,winner))return;
  persist();renderBracketResult();renderContext();tone(659,.1);if(rounds.at(-1)[0].winner!==null)successSound();
}
function renderBracketResult(){
  const r=rosterForKind(state.bracketTargetKind),rounds=bracketFor(r),board=$('bracketResult');board.className='bracket-board'+(rounds.length?'':' empty-result');
  if(!rounds.length){setText('bracketResult',t('bracketReady'));setText('bracketHint',t('bracketFirstHint'))}
  else{
    const column=206,gap=64,pitch=132,header=42,matchHeight=116,championWidth=176;
    const center=(roundIndex,matchIndex)=>header+pitch*2**roundIndex*(matchIndex+.5);
    const width=rounds.length*(column+gap)+championWidth,height=header+pitch*rounds[0].length+22;
    const canvas=document.createElement('div');canvas.className='bracket-canvas';canvas.style.width=`${width}px`;canvas.style.height=`${height}px`;
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('bracket-connectors');svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.setAttribute('aria-hidden','true');
    for(let roundIndex=0;roundIndex<rounds.length-1;roundIndex++)for(let matchIndex=0;matchIndex<rounds[roundIndex].length;matchIndex++){
      const fromX=roundIndex*(column+gap)+column,midX=fromX+gap/2,toX=(roundIndex+1)*(column+gap),fromY=center(roundIndex,matchIndex),toY=center(roundIndex+1,Math.floor(matchIndex/2));
      const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',`M ${fromX} ${fromY} H ${midX} V ${toY} H ${toX}`);path.setAttribute('class','bracket-connector'+(rounds[roundIndex][matchIndex].winner!==null?' advanced':''));svg.append(path);
    }
    const final=rounds.at(-1)[0],finalY=center(rounds.length-1,0),lastX=(rounds.length-1)*(column+gap)+column;
    const championLine=document.createElementNS('http://www.w3.org/2000/svg','path');championLine.setAttribute('d',`M ${lastX} ${finalY} H ${rounds.length*(column+gap)}`);championLine.setAttribute('class','bracket-connector'+(final.winner!==null?' advanced':''));svg.append(championLine);canvas.append(svg);
    rounds.forEach((round,roundIndex)=>{const section=document.createElement('section');section.className='bracket-round';section.style.left=`${roundIndex*(column+gap)}px`;section.style.width=`${column}px`;const title=document.createElement('h4');title.textContent=t('rotationRound',{index:roundIndex+1});section.append(title);
      round.forEach((match,matchIndex)=>{const item=document.createElement('div');item.className='bracket-match'+(match.winner!==null?' complete':'');item.style.top=`${center(roundIndex,matchIndex)-matchHeight/2}px`;item.dataset.round=roundIndex;item.dataset.match=matchIndex;const heading=document.createElement('small');heading.textContent=t('bracketMatch',{index:matchIndex+1});item.append(heading);
        [match.a,match.b].forEach((entrant,side)=>{if(entrant===null){const placeholder=document.createElement('span');placeholder.className='bracket-bye';placeholder.textContent=side===1&&match.winner!==null?t('bracketBye'):t('bracketWaiting');item.append(placeholder);return}
          const choice=document.createElement('button');choice.type='button';choice.className='bracket-choice'+(match.winner===entrant?' winner':'')+(match.winner===null&&roundIndex>0?' arrived':'');choice.textContent=label(r.rows[entrant],r);choice.disabled=match.a===null||match.b===null;choice.setAttribute('aria-pressed',String(match.winner===entrant));if(!choice.disabled)choice.addEventListener('click',()=>chooseBracketWinner(roundIndex,matchIndex,entrant));item.append(choice)});
        section.append(item)});canvas.append(section)});
    const champion=document.createElement('div');champion.className='bracket-champion'+(final.winner!==null?' crowned':'');champion.style.left=`${rounds.length*(column+gap)}px`;champion.style.top=`${finalY-matchHeight/2}px`;champion.textContent=final.winner!==null?t('bracketChampion',{name:label(r.rows[final.winner],r)}):t('bracketChampionWaiting');canvas.append(champion);board.replaceChildren(canvas);
    const completed=rounds.flat().filter(match=>match.winner!==null&&match.b!==null).length,total=rounds.reduce((sum,round,index)=>sum+round.filter((match,matchIndex)=>index===0?match.b!==null:Boolean(rounds[index-1][matchIndex*2+1])).length,0);setText('bracketHint',t('bracketProgress',{rounds:rounds.length,completed,total}));
  }
  $('copyBracket').disabled=!rounds.length;$('exportBracket').disabled=!rounds.length;
}
function generateBracket(){const r=rosterForKind(state.bracketTargetKind);if(r.rows.length<2){notify(t('bracketNeed'));return}state.data.bracketSessions[r.id]=startBracket(r.rows.length);persist();shuffleSound();renderBracketResult();renderContext();palSays(t('bracketPal'))}
function ladderReady(){const target=rosterForKind(state.ladderTargetKind),resources=rosterForKind('resource');return target.rows.length>=2&&target.rows.length===resources.rows.length&&target.rows.length<=LADDER_MAX_LANES}
function ladderHint(){const target=rosterForKind(state.ladderTargetKind),resources=rosterForKind('resource'),session=ladderFor();
  if(target.rows.length!==resources.rows.length)return t('ladderMismatch',{targets:target.rows.length,resources:resources.rows.length});
  if(target.rows.length<2)return t('ladderNeedTwo');
  if(target.rows.length>LADDER_MAX_LANES)return t('ladderTooMany',{max:LADDER_MAX_LANES,count:target.rows.length});
  if(!session)return t('ladderStartHint');
  if(session.locked&&session.revealed.length===session.count)return t('ladderAllDone');
  return session.locked?t('ladderLockedHint',{done:session.revealed.length,total:session.count}):t(session.rungs.length===1?'ladderDrawHintOne':'ladderDrawHint',{rungs:session.rungs.length});
}
function ladderMatchRows(){const session=ladderFor();if(!session)return [];const target=rosterForKind(state.ladderTargetKind),resources=rosterForKind('resource');return session.revealed.map(start=>{const end=traceLadder(start,session.rungs,session.count,session.levels).end;return {start,end,target:target.rows[start],resource:resources.rows[session.resourceOrder[end]]}})}
function renderLadder(){
  const target=rosterForKind(state.ladderTargetKind),resources=rosterForKind('resource'),session=ladderFor(),board=$('ladderBoard');setText('ladderHint',ladderHint());
  $('ladderNew').disabled=!ladderReady()||!!session;$('ladderReset').disabled=!session;$('ladderAddOne').disabled=!session||session.locked;$('ladderAddFive').disabled=!session||session.locked;$('ladderUndo').disabled=!session||session.locked||!session.rungs.length;$('ladderLock').disabled=!session||session.locked||!session.rungs.length;$('ladderRevealAll').disabled=!session?.locked||session.revealed.length===session.count;$('copyLadder').disabled=!session?.revealed.length;$('exportLadder').disabled=!session?.revealed.length;
  if(!session){board.className='ladder-board empty-result';setText('ladderBoard',t('ladderEmpty'));$('ladderResults').replaceChildren();return}
  board.className='ladder-board'+(session.locked?' locked':'');
  const width=Math.max(560,session.count*82),height=Math.max(340,session.levels*29),ns='http://www.w3.org/2000/svg',x=lane=>(lane+.5)*width/session.count,y=level=>level*height/(session.levels+1);
  const previousScroll=board.querySelector('.ladder-scroll')?.scrollLeft||0,scroller=document.createElement('div');scroller.className='ladder-scroll';const frame=document.createElement('div');frame.className='ladder-frame';frame.style.width=`${width}px`;
  const top=document.createElement('div');top.className='ladder-labels ladder-top';top.style.gridTemplateColumns=`repeat(${session.count},minmax(0,1fr))`;
  top.replaceChildren(...target.rows.map((row,i)=>{const button=document.createElement('button');button.type='button';button.className='ladder-person'+(session.revealed.includes(i)?' revealed':'')+(session.focused===i?' focused':'');button.textContent=label(row,target);button.disabled=!session.locked;button.setAttribute('aria-pressed',String(session.focused===i));button.title=session.locked?t('ladderTraceTitle',{name:label(row,target)}):t('ladderBeforeLock');button.addEventListener('click',()=>revealLadder(i));return button}));
  const track=document.createElement('div');track.className='ladder-track';track.style.height=`${height}px`;const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.setAttribute('aria-hidden','true');
  for(let i=0;i<session.count;i++){const line=document.createElementNS(ns,'line');line.setAttribute('x1',x(i));line.setAttribute('x2',x(i));line.setAttribute('y1','0');line.setAttribute('y2',height);line.setAttribute('class','ladder-rail');svg.append(line)}
  for(const rung of session.rungs){const line=document.createElementNS(ns,'line');line.setAttribute('x1',x(rung.gap));line.setAttribute('x2',x(rung.gap+1));line.setAttribute('y1',y(rung.level+1));line.setAttribute('y2',y(rung.level+1));line.setAttribute('class','ladder-rung');svg.append(line)}
  const routes=session.revealed.filter(start=>start!==session.focused);if(session.revealed.includes(session.focused))routes.push(session.focused);
  for(const start of routes){const route=traceLadder(start,session.rungs,session.count,session.levels);const path=document.createElementNS(ns,'path');path.setAttribute('d',route.points.map(([lane,level],index)=>`${index?'L':'M'} ${x(lane)} ${y(level)}`).join(' '));path.setAttribute('class','ladder-trace'+(session.focused===start?' focused fresh':' overview'));path.setAttribute('stroke',`hsl(${(start*59+198)%360} 76% 43%)`);path.setAttribute('pathLength','100');svg.append(path)}track.append(svg);
  if(!session.locked)for(let level=0;level<session.levels;level++)for(let gap=0;gap<session.count-1;gap++){
    const chosen=session.rungs.some(rung=>rung.level===level&&rung.gap===gap),slot=document.createElement('button');slot.type='button';slot.className='ladder-slot'+(chosen?' chosen':'');slot.style.left=`${(gap+1)*100/session.count}%`;slot.style.top=`${(level+1)*100/(session.levels+1)}%`;slot.style.width=`${100/session.count}%`;slot.textContent=chosen?'−':'+';slot.setAttribute('aria-label',t(chosen?'ladderRemoveRung':'ladderAddRung',{level:level+1,gap:gap+1,next:gap+2}));slot.addEventListener('click',()=>{const next=toggleRung(session.rungs,level,gap,session.count,session.levels);if(next===session.rungs){notify(t('ladderCollision'));return}session.rungs=next;persist();tone(chosen?392:587,.07);renderLadder();renderContext()});track.append(slot)
  }
  const endOfRevealed=new Set(session.revealed.map(start=>traceLadder(start,session.rungs,session.count,session.levels).end));const bottom=document.createElement('div');bottom.className='ladder-labels ladder-bottom';bottom.style.gridTemplateColumns=`repeat(${session.count},minmax(0,1fr))`;
  bottom.replaceChildren(...session.resourceOrder.map((resourceIndex,i)=>{const item=document.createElement('button');item.type='button';item.disabled=!session.locked;item.textContent=label(resources.rows[resourceIndex],resources);item.className=endOfRevealed.has(i)?'revealed':'';item.setAttribute('aria-label',session.locked?t('ladderTraceUp',{index:i+1}):t('ladderBeforeLock'));item.addEventListener('click',()=>{const start=Array.from({length:session.count},(_,index)=>index).find(index=>traceLadder(index,session.rungs,session.count,session.levels).end===i);if(start!==undefined)revealLadder(start)});return item}));frame.append(top,track,bottom);scroller.append(frame);board.replaceChildren(scroller);scroller.scrollLeft=previousScroll;
  $('ladderResults').replaceChildren(...ladderMatchRows().map(item=>{const card=document.createElement('div');card.className='ladder-result-card'+(session.focused===item.start?' focused':'');const left=document.createElement('b');left.textContent=label(item.target,target);const arrow=document.createElement('span');arrow.textContent='→';const right=document.createElement('strong');right.textContent=label(item.resource,resources);card.append(left,arrow,right);return card}));
}
function revealLadder(start){const session=ladderFor();if(!session?.locked)return;const fresh=!session.revealed.includes(start);if(fresh)session.revealed.push(start);session.focused=start;persist();tone(659,.13);renderLadder();renderContext();if(fresh&&session.revealed.length===session.count)successSound()}
function createLadder(){if(!ladderReady()){notify(ladderHint());return}state.data.ladderSessions[ladderKey()]=makeLadderSession(rosterForKind(state.ladderTargetKind).rows.length);persist();renderLadder();renderContext();palSays(t('ladderPal'))}
function randomLadderRungs(amount){const session=ladderFor();if(!session||session.locked)return;let added=0;for(let i=0;i<amount;i++){const next=addRandomRung(session.rungs,session.count,session.levels);if(next===session.rungs)break;session.rungs=next;added++}if(!added){notify(t('ladderFull'));return}persist();shuffleSound();renderLadder();renderContext()}
function lockCurrentLadder(){const session=ladderFor();if(!session||session.locked||!session.rungs.length)return;state.data.ladderSessions[ladderKey()]=lockLadder(session);persist();tone(587,.1);renderLadder();renderContext();palSays(t('ladderLockedPal'))}
function triggerDownload(url,filename,revoke=true){
  const a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();
  if(revoke)setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function clearSeatDownload(){
  if(seatDownloadUrl)URL.revokeObjectURL(seatDownloadUrl);
  seatDownloadUrl=null;seatDownloadSession=null;
  const link=$('seatDownloadLink');link.hidden=true;link.removeAttribute('href');
}
function offerSeatDownload(url,filename,session){
  clearSeatDownload();seatDownloadUrl=url;seatDownloadSession=session;
  const link=$('seatDownloadLink');link.href=url;link.download=filename;link.hidden=false;
  notify(t('seatDownloadReady',{filename}));
  triggerDownload(url,filename,false);
}
function downloadCsv(filename,columns,rows,seatSessionForDownload=null){
  const safe=value=>{let text=String(value??'');if(/^[=+@-]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"'};
  const csv='\uFEFF'+[...(columns?[columns]:[]),...rows].map(row=>row.map(safe).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  if(seatSessionForDownload)offerSeatDownload(url,filename,seatSessionForDownload);
  else triggerDownload(url,filename);
}
function seatMapRows(){
  const people=rosterForKind('person'),seats=rosterForKind('seat'),session=seatSession(people,seats);
  return seatGridRows(seats.rows,seats.layoutColumns||4,session?.assignments||[],people.rows,row=>label(row,people));
}
function exportSeatPng(){
  const seats=rosterForKind('seat'),people=rosterForKind('person'),session=seatSession(people,seats),columns=seats.layoutColumns||4,rowCount=Math.ceil(seats.rows.length/columns),cellWidth=190,cellHeight=104,gap=10,margin=32;
  const width=Math.max(530,margin*2+columns*cellWidth+(columns-1)*gap),height=171+rowCount*(cellHeight+gap)+26;
  const scale=Math.min(2,4000/width),canvas=document.createElement('canvas');canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
  const ctx=canvas.getContext('2d');if(!ctx){notify(t('seatPngError'));return}ctx.scale(scale,scale);
  ctx.fillStyle='#f5fbff';ctx.fillRect(0,0,width,height);
  ctx.fillStyle='#194b77';ctx.font='bold 28px system-ui, sans-serif';ctx.fillText(t('seatMapTitle'),margin,47);
  const stageWidth=Math.min(width-margin*2,320),stageX=(width-stageWidth)/2;
  ctx.fillStyle='#c7e8fc';ctx.beginPath();ctx.roundRect(stageX,74,stageWidth,48,12);ctx.fill();ctx.strokeStyle='#8dc6e9';ctx.lineWidth=2;ctx.stroke();ctx.fillStyle='#225f8f';ctx.font='bold 20px system-ui, sans-serif';ctx.textAlign='center';ctx.fillText(t('seatFront'),width/2,105);ctx.textAlign='left';
  const occupied=new Map((session?.assignments||[]).map(({seat,person})=>[seat,person])),reserved=new Set();
  for(const index of occupied.keys())for(const nearby of seatNeighborIndices(index,columns,seats.rows.length,$('seatRule').value))if(!occupied.has(nearby))reserved.add(nearby);
  const clipText=(value,maxWidth)=>{const chars=Array.from(String(value));while(chars.length&&ctx.measureText(chars.join('')).width>maxWidth)chars.pop();return chars.length<Array.from(String(value)).length?chars.join('')+'…':chars.join('')};
  const wrapText=(value,maxWidth)=>{const chars=Array.from(String(value)),lines=[''];for(const char of chars){const current=lines.length-1;if(ctx.measureText(lines[current]+char).width>maxWidth&&lines[current])lines.push('');lines[lines.length-1]+=char}return lines};
  seats.rows.forEach((_,index)=>{
    const row=Math.floor(index/columns),column=index%columns,x=margin+column*(cellWidth+gap),y=138+row*(cellHeight+gap),open=seatOpen(seats,index),gapSeat=open&&reserved.has(index),person=occupied.has(index)?people.rows[occupied.get(index)]:null;
    ctx.fillStyle=open?(gapSeat?'#ecf6fc':'#ffffff'):'#e4eaf0';ctx.strokeStyle=open?(gapSeat?'#c9dfef':'#aebdca'):'#b8ddf5';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(x,y,cellWidth,cellHeight,11);ctx.fill();ctx.stroke();
    if(person){ctx.fillStyle='#174e7e';ctx.font='bold 18px system-ui, sans-serif';const lines=wrapText(label(person,people),cellWidth-22);ctx.fillText(lines[0],x+11,y+48);if(lines[1])ctx.fillText(lines.length>2?clipText(lines.slice(1).join(''),cellWidth-22):lines[1],x+11,y+75)}
  });
  canvas.toBlob(blob=>{if(!blob){notify(t('seatPngError'));return}offerSeatDownload(URL.createObjectURL(blob),`${seats.name}-${t('seatFile')}.png`,session)},'image/png');
}
async function copy(text){try{await navigator.clipboard.writeText(text);notify(t('copySuccess'))}catch{notify(t('copyError'))}}
function editorData(){
  if(state.editorMode==='grid'){
    const raw=state.editorGrid;
    const columns=raw.columns.map((name,i)=>String(name).trim()||(getLanguage()==='en'?`Column ${i+1}`:`欄位 ${i+1}`));
    const rows=raw.rows.map(row=>columns.map((_,i)=>String(row[i]??'').trim())).filter(row=>row.some(Boolean));
    return {columns,rows};
  }
  return parseEditorRecords($('rosterText').value,{hasHeader:$('editorTextHasHeader').checked,defaultColumn:state.editorSingleColumnName,locale:getLanguage(),allowCsv:!['task','role'].includes($('rosterKind').value)||$('editorTextHasHeader').checked});
}
function insertEditorRow(index){
  state.editorGrid.rows.splice(index,0,state.editorGrid.columns.map(() => ''));
  renderEditorGrid();updateEditorCount();
  $('editorGrid').querySelectorAll('tbody tr')[index]?.querySelector('input')?.focus();
}
function nextEditorColumnName(columns){
  let number=1,name;
  do{name=getLanguage()==='en'?`Column ${number}`:`欄位 ${number}`;number++}while(columns.includes(name));
  return name;
}
function insertEditorColumn(index){
  const grid=state.editorGrid;
  grid.columns.splice(index,0,nextEditorColumnName(grid.columns));
  grid.rows.forEach(row=>row.splice(index,0,''));
  state.editorSelection=new Set([...state.editorSelection].map(value=>value>=index?value+1:value));
  state.editorColumnsSignature=JSON.stringify(grid.columns);
  renderEditorGrid();updateEditorCount();
  $('editorGrid').querySelectorAll('thead input')[index]?.focus();
}
function pasteEditorHeaders(columnIndex,text){
  const cells=parseDelimited(text,'\t');if(!cells.length)return;
  const grid=state.editorGrid,width=Math.max(...cells.map(row=>row.length));
  while(grid.columns.length<columnIndex+width)grid.columns.push(nextEditorColumnName(grid.columns));
  grid.rows.forEach(row=>{while(row.length<grid.columns.length)row.push('')});
  cells[0].forEach((value,c)=>{grid.columns[columnIndex+c]=value});
  while(grid.rows.length<cells.length-1)grid.rows.push(grid.columns.map(() => ''));
  cells.slice(1).forEach((source,r)=>source.forEach((value,c)=>{grid.rows[r][columnIndex+c]=value}));
  renderEditorGrid();updateEditorCount();
}
function pasteEditorCells(rowIndex,columnIndex,text){
  const cells=parseDelimited(text,'\t');
  if(!cells.length)return;
  const grid=state.editorGrid,width=Math.max(...cells.map(row=>row.length));
  while(grid.columns.length<columnIndex+width)grid.columns.push(nextEditorColumnName(grid.columns));
  grid.rows.forEach(row=>{while(row.length<grid.columns.length)row.push('')});
  while(grid.rows.length<rowIndex+cells.length)grid.rows.push(grid.columns.map(() => ''));
  cells.forEach((source,r)=>source.forEach((value,c)=>{grid.rows[rowIndex+r][columnIndex+c]=value}));
  renderEditorGrid();updateEditorCount();
}
function renderEditorGrid(){
  const grid=state.editorGrid,table=document.createElement('table');table.className='editor-table';
  const head=document.createElement('thead'),header=document.createElement('tr');
  const rowHeading=document.createElement('th');rowHeading.className='editor-row-actions';rowHeading.textContent=t('gridRowActions');header.append(rowHeading);
  grid.columns.forEach((name,column)=>{
    const th=document.createElement('th'),input=document.createElement('input');
    input.value=name;input.setAttribute('aria-label',t('gridColumnName',{number:column+1}));input.placeholder=t('gridColumnName',{number:column+1});
    input.addEventListener('input',()=>{grid.columns[column]=input.value;updateEditorCount()});
    input.addEventListener('paste',event=>{const text=event.clipboardData?.getData('text/plain')||'';if(!/[\t\r\n]/.test(text))return;event.preventDefault();pasteEditorHeaders(column,text)});
    th.append(input);
    const controls=document.createElement('div');controls.className='grid-header-actions';
    const insert=document.createElement('button');insert.type='button';insert.className='grid-insert';insert.textContent='+';insert.title=t('gridInsertColumnBefore',{number:column+1});insert.setAttribute('aria-label',insert.title);insert.addEventListener('click',()=>insertEditorColumn(column));controls.append(insert);
    for(const direction of ['asc','desc']){const sort=document.createElement('button');sort.type='button';sort.className='grid-sort';sort.textContent=direction==='asc'?'↑':'↓';sort.title=t(direction==='asc'?'gridSortAsc':'gridSortDesc',{column:name});sort.setAttribute('aria-label',sort.title);sort.addEventListener('click',()=>{grid.rows=sortRecordRows(grid.rows,column,direction,getLanguage());renderEditorGrid();updateEditorCount()});controls.append(sort)}
    const remove=document.createElement('button');remove.type='button';remove.className='grid-remove';remove.textContent='×';remove.title=t('gridRemoveColumn');remove.setAttribute('aria-label',t('gridRemoveColumnNumber',{number:column+1}));remove.disabled=grid.columns.length===1;remove.addEventListener('click',()=>{grid.columns.splice(column,1);grid.rows.forEach(row=>row.splice(column,1));state.editorSelection=new Set([...state.editorSelection].filter(i=>i!==column).map(i=>i>column?i-1:i));renderEditorGrid();updateEditorCount()});controls.append(remove);
    th.append(controls);header.append(th);
  });
  const endHeading=document.createElement('th');endHeading.className='editor-end-column';const append=document.createElement('button');append.type='button';append.className='grid-insert';append.textContent='+';append.title=t('gridAppendColumn');append.setAttribute('aria-label',append.title);append.addEventListener('click',()=>insertEditorColumn(grid.columns.length));endHeading.append(append);header.append(endHeading);head.append(header);table.append(head);
  const body=document.createElement('tbody');grid.rows.forEach((row,rowIndex)=>{
    const tr=document.createElement('tr'),actions=document.createElement('td');actions.className='editor-row-actions';
    const insert=document.createElement('button');insert.type='button';insert.className='grid-insert';insert.textContent='+';insert.title=t('gridInsertBefore',{number:rowIndex+1});insert.setAttribute('aria-label',insert.title);insert.addEventListener('click',()=>insertEditorRow(rowIndex));actions.append(insert);
    const remove=document.createElement('button');remove.type='button';remove.className='grid-remove';remove.textContent='×';remove.title=t('gridRemoveRow');remove.setAttribute('aria-label',t('gridRemoveRowNumber',{number:rowIndex+1}));remove.addEventListener('click',()=>{grid.rows.splice(rowIndex,1);renderEditorGrid();updateEditorCount()});actions.append(remove);tr.append(actions);
    grid.columns.forEach((_,column)=>{const td=document.createElement('td'),input=document.createElement('input');input.value=row[column]??'';input.setAttribute('aria-label',t('gridCellLabel',{row:rowIndex+1,column:column+1}));input.addEventListener('input',()=>{row[column]=input.value;updateEditorCount()});input.addEventListener('paste',event=>{const text=event.clipboardData?.getData('text/plain')||'';if(!/[\t\r\n]/.test(text))return;event.preventDefault();pasteEditorCells(rowIndex,column,text)});td.append(input);tr.append(td)});
    const endCell=document.createElement('td');endCell.className='editor-end-column';tr.append(endCell);body.append(tr);
  });table.append(body);$('editorGrid').replaceChildren(table);
  setText('editorGridSize',t('gridSize',{columns:grid.columns.length,rows:grid.rows.length}));$('splitEditorFirstSpace').disabled=grid.columns.length!==1;
}
function editorWouldLoseColumns(data){
  const prior=state.editorProtectedData;
  return state.editorMode==='text'&&prior&&data.columns.length<prior.columns.length&&prior.rows.some(row=>row.slice(data.columns.length).some(value=>String(value??'').trim()));
}
function setEditorMode(mode){
  if(mode===state.editorMode)return;
  if(mode==='grid'){const data=editorData();if(editorWouldLoseColumns(data)){notify(t('editorColumnLoss'));return}state.editorGrid={columns:[...data.columns],rows:data.rows.map(row=>[...row])};if(!state.editorGrid.rows.length)state.editorGrid.rows.push(state.editorGrid.columns.map(() => ''))}
  else{const data=editorData();state.editorProtectedData=structuredClone(data);$('rosterText').value=serializeTsv(data.columns,data.rows);$('editorTextHasHeader').checked=true}
  state.editorMode=mode;$('editorTextSection').hidden=mode!=='text';$('editorGridSection').hidden=mode!=='grid';$('editorModeText').setAttribute('aria-pressed',String(mode==='text'));$('editorModeGrid').setAttribute('aria-pressed',String(mode==='grid'));if(mode==='grid')renderEditorGrid();updateEditorCount();
}
function renderFieldChoices(columns){
  const choices=columns.map((column,i)=>{const item=document.createElement('label');item.className='field-choice';const input=document.createElement('input');input.type='checkbox';input.checked=state.editorSelection.has(i);input.addEventListener('change',()=>{if(input.checked)state.editorSelection.add(i);else state.editorSelection.delete(i)});const span=document.createElement('span');span.textContent=column;item.append(input,span);return item});
  $('fieldChoices').replaceChildren(...choices);
}
function readEditorGroupKey(){return {enabled:$('groupKeyEnabled').checked,column:Number($('groupKeyColumn').value),start:Number($('groupKeyStart').value),end:Number($('groupKeyEnd').value)}}
function renderGroupKeyPreview(data){
  $('groupKeyFields').hidden=$('rosterKind').value!=='person';
  if($('groupKeyFields').hidden)return;
  const select=$('groupKeyColumn'),previous=select.dataset.preferred??select.value,previousName=select.selectedOptions[0]?.textContent;delete select.dataset.preferred;
  select.replaceChildren(...data.columns.map((column,index)=>{const option=document.createElement('option');option.value=String(index);option.textContent=column;return option}));
  const matching=data.columns.indexOf(previousName);select.value=matching>=0?String(matching):data.columns[Number(previous)]!==undefined?previous:'0';
  const config=readEditorGroupKey();
  if(!config.enabled){setText('groupKeyPreview',t('groupKeyOff'));return}
  if(!Number.isInteger(config.start)||!Number.isInteger(config.end)||config.start<1||config.end<config.start){setText('groupKeyPreview',t('groupKeyInvalid'));return}
  const keys=data.rows.map(row=>extractGroupKey(row,config)),counts=new Map();keys.filter(Boolean).forEach(key=>counts.set(key,(counts.get(key)||0)+1));
  const examples=[...counts].slice(0,8).map(([key,count])=>`${key} × ${count}`).join(' · ');
  setText('groupKeyPreview',t('groupKeyPreview',{groups:counts.size,missing:keys.filter(key=>!key).length,examples}));
}
function renderEditorKind(){
  const kind=$('rosterKind').value;
  setText('rosterRowsLabel',t(({person:'personRowsLabel',team:'teamRowsLabel',task:'taskRowsLabel',role:'roleRowsLabel',seat:'seatRowsLabel',resource:'resourceRowsLabel'})[kind]));
  setText('rosterRowsHelp',t(({person:'personRowsHelp',team:'teamRowsHelp',task:'taskRowsHelp',role:'roleRowsHelp',seat:'seatRowsHelp',resource:'resourceRowsHelp'})[kind]));
  $('rosterText').placeholder=t(({person:'personRowsPlaceholder',team:'teamRowsPlaceholder',task:'taskRowsPlaceholder',role:'roleRowsPlaceholder',seat:'seatRowsPlaceholder',resource:'resourceRowsPlaceholder'})[kind]);
}
function openEditor(isNew=false,kind=currentKind(),rosterId=null){
  if(state.running)return;state.editingNew=isNew;const r=state.data.rosters.find(item=>item.id===rosterId)||rosterForKind(kind);state.editorRosterId=isNew?null:r.id;$('rosterKind').value=kind;$('rosterKind').disabled=!isNew;$('rosterNameInput').value=isNew?t(({person:'newRoster',team:'newTeamRoster',task:'newTaskRoster',role:'newRoleRoster',seat:'newSeatRoster',resource:'newResourceRoster'})[kind]):r.name;
  state.editorMode='text';state.editorGrid=null;state.editorProtectedData=isNew?null:structuredClone({columns:r.columns,rows:r.rows});$('editorTextSection').hidden=false;$('editorGridSection').hidden=true;$('editorModeText').setAttribute('aria-pressed','true');$('editorModeGrid').setAttribute('aria-pressed','false');
  $('rosterText').value=isNew?'':r.columns.length===1?r.rows.map(row=>row[0]).join('\n'):serializeTsv(r.columns,r.rows);
  $('editorTextHasHeader').checked=!isNew&&r.columns.length>1;
  state.editorSelection=new Set(isNew?[0]:r.displayColumns);state.editorSingleColumnName=isNew?t(({person:'nameColumn',team:'teamNameColumn',task:'taskColumn',role:'roleColumn',seat:'seatNameColumn',resource:'resourceColumn'})[kind]):r.columns[0];state.editorColumnsSignature=JSON.stringify(isNew?[state.editorSingleColumnName]:r.columns);state.importTable=null;$('firstRowHeader').checked=false;$('firstRowHeader').disabled=false;
  $('groupKeyEnabled').checked=!isNew&&Boolean(r.groupKey?.enabled);$('groupKeyStart').value=String(r.groupKey?.start||1);$('groupKeyEnd').value=String(r.groupKey?.end||1);$('groupKeyColumn').dataset.preferred=String(r.groupKey?.column||0);
  $('deleteRoster').hidden=isNew||!canDeleteRoster(r);renderEditorKind();updateEditorCount();if(kind==='person'&&(isNew||r.columns.length>1))setEditorMode('grid');$('rosterDialog').showModal();
}
function updateEditorCount(){const data=editorData(),signature=JSON.stringify(data.columns);if(signature!==state.editorColumnsSignature){const old=JSON.parse(state.editorColumnsSignature||'[]'),visibleNames=old.filter((_,i)=>state.editorSelection.has(i)),kept=data.columns.flatMap((name,i)=>visibleNames.includes(name)?[i]:[]);state.editorSelection=new Set(kept.length?kept:old.length===data.columns.length?[...state.editorSelection].filter(i=>i<data.columns.length):defaultDisplay(data.columns,$('rosterKind').value));state.editorColumnsSignature=signature}setText('editorCount',t(({person:'editorCount',team:'editorTeamCount',task:'taskEditorCount',role:'roleEditorCount',seat:'seatEditorCount',resource:'resourceEditorCount'})[$('rosterKind').value],{rows:data.rows.length,columns:data.columns.length}));$('insertHeaderRow').disabled=$('editorTextHasHeader').checked;renderFieldChoices(data.columns);renderGroupKeyPreview(data)}
function saveEditor(event){
  event.preventDefault();const name=$('rosterNameInput').value.trim(),data=editorData();
  if(!name){notify(t('enterRosterName'));return}if(editorWouldLoseColumns(data)){notify(t('editorColumnLoss'));return}if(!data.rows.length){notify(t('needRow'));return}
  const groupKey=$('rosterKind').value==='person'?readEditorGroupKey():null;
  if(groupKey?.enabled&&(groupKey.column<0||groupKey.column>=data.columns.length||!Number.isInteger(groupKey.start)||!Number.isInteger(groupKey.end)||groupKey.start<1||groupKey.end<groupKey.start||data.rows.some(row=>!extractGroupKey(row,groupKey)))){notify(t('groupKeySaveInvalid'));return}
  const displayColumns=[...state.editorSelection].filter(i=>i<data.columns.length).sort((a,b)=>a-b);
  if(!displayColumns.length){notify(t('needDisplayColumn'));return}
  persist();
  if(state.editingNew){const id=crypto.randomUUID(),kind=$('rosterKind').value;state.data.rosters.push({id,kind,name,...data,displayColumns,picked:[],...(groupKey?{groupKey}:{})});state.data[selectedKey[kind]]=id;const slot=kind==='task'?creativeSlot(state.mode):null;if(slot)state.data.creativeDecks[slot]=id;else if(kind==='task')state.data.selectedNormalTaskId=id;const activeMode=state.mode==='rounds'&&kind==='person'||state.mode==='turn'&&['person','team'].includes(kind)||state.mode==='seat'&&['person','seat'].includes(kind)||state.mode==='bracket'&&['person','team'].includes(kind)||state.mode==='ladder'&&['person','team','resource'].includes(kind);if(state.mode==='turn'&&activeMode)state.turnTargetKind=kind;if(state.mode==='bracket'&&activeMode)state.bracketTargetKind=kind;if(state.mode==='ladder'&&['person','team'].includes(kind))state.ladderTargetKind=kind;setMode(slot||activeMode?state.mode:({person:'group',team:'pair',task:'task',role:'role',seat:'seat',resource:'ladder'})[kind])}
  else{const r=state.data.rosters.find(item=>item.id===state.editorRosterId);Object.assign(r,{name,...data,displayColumns,picked:[],...(groupKey?{groupKey}:{})});if(r.kind==='seat'){r.generatedSeatMap=false;if(r.layoutColumns)r.layoutRows=Math.ceil(r.rows.length/r.layoutColumns)}clearRelatedSessions(r)}
  clearResults();restoreProgress();persist();if($('rosterKind').value==='seat')syncSeatGridInputs();renderLocalized();$('rosterDialog').close();notify(t('rosterSaved'));
}
function clearRelatedSessions(r){delete state.data.rotationHistory[r.id];delete state.data.bracketSessions[r.id];for(const key of Object.keys(state.data.ladderSessions))if(key.split(':').includes(r.id))delete state.data.ladderSessions[key];for(const key of Object.keys(state.data.playProgress?.sessions||{})){try{if(JSON.parse(key).includes(r.id))delete state.data.playProgress.sessions[key]}catch{}}if(r.kind==='seat'){delete state.data.seatOverrides[r.id];delete state.data.seatUndo?.[r.id];clearSeatSessions(r.id)}if(r.kind==='person'){delete state.data.seatSessions[r.id];state.data.seatUndo={}}}
async function cleanupGeneratedSeats(){
  const targets=state.data.rosters.filter(isGeneratedSeatMap);
  if(!targets.length)return;
  if(!confirm(t('confirmCleanupGeneratedSeats',{count:targets.length,names:targets.map(r=>r.name).join('、')})))return;
  try{await backupState()}catch(error){console.warn('Could not back up seat maps',error);notify(t('cleanupBackupFailed'));return}
  const ids=new Set(targets.map(r=>r.id));targets.forEach(clearRelatedSessions);
  state.data.rosters=state.data.rosters.filter(r=>!ids.has(r.id));
  if(ids.has(state.data.selectedSeatId))state.data.selectedSeatId=rosterForKind('seat').id;
  syncSeatGridInputs();clearResults();persist();renderLocalized();notify(t('cleanupGeneratedDone',{count:targets.length}));
}
function canDeleteRoster(r){return Boolean(r&&!demoRosterIds.has(r.id))}
async function deleteRosterById(id){
  const selected=state.data.rosters.find(r=>r.id===id);
  if(!canDeleteRoster(selected))return;
  if(!confirm(t('confirmDeleteRoster',{name:rosterName(selected)})))return;
  try{await saveState(state.data);await backupState()}catch(error){console.warn('Could not back up roster before deletion',error);notify(t('deleteBackupFailed'));return}
  state.data.rosters=state.data.rosters.filter(r=>r.id!==id);
  if(!state.data.rosters.some(r=>r.kind===selected.kind)){
    const sample=initialState.rosters.find(r=>r.kind===selected.kind);
    if(sample)state.data.rosters.push(structuredClone(sample));
  }
  clearRelatedSessions(selected);
  const fallback=state.data.rosters.find(r=>r.kind===selected.kind);
  if(state.data[selectedKey[selected.kind]]===id)state.data[selectedKey[selected.kind]]=fallback.id;
  if(selected.kind==='task'){
    const taskFallback=state.data.rosters.find(r=>r.kind==='task').id;
    if(state.data.selectedNormalTaskId===id)state.data.selectedNormalTaskId=taskFallback;
    for(const slot of Object.keys(state.data.creativeDecks))if(state.data.creativeDecks[slot]===id)state.data.creativeDecks[slot]=taskFallback;
  }
  clearResults();restoreProgress();persist();renderLocalized();if($('rosterDialog').open)$('rosterDialog').close();notify(t('rosterDeleted'));
}
function deleteRoster(){return deleteRosterById(state.editorRosterId)}
async function importFile(file){
  if(!file)return;
  try{
    let table;const ext=file.name.split('.').pop().toLowerCase();
    if(ext==='xlsx')table=await namesFromXlsx(file);
    else if(ext==='csv')table=parseCsv((await file.text()).replace(/^\uFEFF/,''));
    else if(ext==='txt')table=parseNames(await file.text()).map(name=>[name]);
    else throw new Error(t('fileType'));
    if(!table.length)throw new Error(t('emptyFile'));
    state.importTable=table;$('firstRowHeader').disabled=ext==='txt';if(ext==='txt')$('firstRowHeader').checked=false;
    if(state.editingNew||['newRoster','newTeamRoster','newTaskRoster','newRoleRoster'].some(key=>$('rosterNameInput').value===t(key)))$('rosterNameInput').value=file.name.replace(/\.[^.]+$/,'');
    applyImportPreview();
  }catch(error){notify(translateImportError(error.message)||t('importFailed'))}finally{$('importFile').value=''}
}
function applyImportPreview(){
  if(!state.importTable)return;
  const data=makeRecordSet(state.importTable,$('firstRowHeader').checked,getLanguage());
  if(!data.rows.length){$('rosterText').value='';if(state.editorMode==='grid'){state.editorGrid={columns:[...data.columns],rows:[data.columns.map(()=>'')]};renderEditorGrid()}updateEditorCount();notify(t('noDataRows'));return}
  state.editorSingleColumnName=data.columns[0];state.editorProtectedData=structuredClone(data);
  $('rosterText').value=data.columns.length===1?data.rows.map(row=>row[0]).join('\n'):serializeTsv(data.columns,data.rows);
  $('editorTextHasHeader').checked=data.columns.length>1;if(state.editorMode==='grid'){state.editorGrid={columns:[...data.columns],rows:data.rows.map(row=>[...row])};renderEditorGrid()}state.editorSelection=new Set(defaultDisplay(data.columns,$('rosterKind').value));state.editorColumnsSignature=JSON.stringify(data.columns);if(state.editorMode==='text'&&data.columns.length>1)setEditorMode('grid');else updateEditorCount();notify(t('importPreview',{rows:data.rows.length,columns:data.columns.length}));
}
function updateProjectionButton(){const active=document.body.classList.contains('stage-view');$('openTab').firstChild.textContent=active?'↙ ':'↗ ';$('openTab').querySelector('span').textContent=active?t('backToNormal'):(uiText('投影模式'));$('openTab').title=t(active?'backToNormal':'switchProjection');$('openTab').setAttribute('aria-pressed',String(active))}
function openTab(){
  const url=new URL('index.html',location.href);
  if(document.body.classList.contains('stage-view')){
    document.body.classList.remove('stage-view');url.searchParams.delete('view');history.replaceState(null,'',url);updateProjectionButton();renderStats();requestAnimationFrame(drawWheel);return;
  }
  url.searchParams.set('view','stage');url.searchParams.set('mode',state.mode);url.searchParams.set('display',state.display);url.searchParams.set('orderDisplay',state.orderDisplay);url.searchParams.set('groupDisplay',state.groupDisplay);url.searchParams.set('pairDisplay',state.pairDisplay);url.searchParams.set('reviewDisplay',state.reviewDisplay);
  if(document.body.classList.contains('popup-view'))window.open(url.href,'_blank','noopener');
  else{document.body.classList.add('stage-view');history.replaceState(null,'',url);updateProjectionButton();renderStats();requestAnimationFrame(drawWheel)}
}
function setupSidebar(){
  const shell=document.querySelector('.app-shell'),sidebar=document.querySelector('.sidebar'),handle=$('sidebarResize'),button=$('menuBtn');
  let width=Math.max(180,Math.min(360,Number(localStorage.getItem('randopal-sidebar-width'))||244));
  const applyWidth=next=>{width=Math.max(180,Math.min(360,Math.round(next)));shell.style.setProperty('--sidebar-width',`${width}px`);handle.setAttribute('aria-valuenow',String(width));requestAnimationFrame(drawWheel)};
  applyWidth(width);
  const setCollapsed=collapsed=>{shell.classList.toggle('sidebar-collapsed',collapsed);button.setAttribute('aria-expanded',String(!collapsed));button.setAttribute('aria-label',collapsed?t('expandSidebar'):(uiText('收合側邊欄')));button.title=collapsed?t('expandSidebar'):(uiText('收合側邊欄'));button.textContent=collapsed?'☰':'☰';requestAnimationFrame(drawWheel)};
  setCollapsed(localStorage.getItem('randopal-sidebar-collapsed')==='true');
  if(matchMedia('(max-width:650px)').matches){button.setAttribute('aria-expanded','false');button.setAttribute('aria-label',t('expandSidebar'));button.title=t('expandSidebar')}
  button.addEventListener('click',()=>{
    if(matchMedia('(max-width:650px)').matches){sidebar.classList.toggle('open');const open=sidebar.classList.contains('open');button.setAttribute('aria-expanded',String(open));button.setAttribute('aria-label',open?(uiText('收合側邊欄')):t('expandSidebar'));button.title=open?(uiText('收合側邊欄')):t('expandSidebar');return}
    const collapsed=!shell.classList.contains('sidebar-collapsed');setCollapsed(collapsed);localStorage.setItem('randopal-sidebar-collapsed',String(collapsed));
  });
  handle.addEventListener('pointerdown',event=>{if(shell.classList.contains('sidebar-collapsed'))return;event.preventDefault();handle.setPointerCapture(event.pointerId);handle.classList.add('dragging')});
  handle.addEventListener('pointermove',event=>{if(!handle.hasPointerCapture(event.pointerId))return;applyWidth(event.clientX)});
  handle.addEventListener('pointerup',event=>{if(!handle.hasPointerCapture(event.pointerId))return;handle.releasePointerCapture(event.pointerId);handle.classList.remove('dragging');localStorage.setItem('randopal-sidebar-width',String(width))});
  handle.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();applyWidth(event.key==='Home'?180:event.key==='End'?360:width+(event.key==='ArrowLeft'?-12:12));localStorage.setItem('randopal-sidebar-width',String(width))});
}
function clearCurrentGame(){
  const r=roster();
  switch(state.mode){
    case 'pick':r.picked=[];state.lastWinner=null;break;
    case 'order':state.order=[];state.orderRevealIndex=0;break;
    case 'group':state.groups=[];state.groupRevealIndex=0;break;
    case 'pair':state.pairings=[];state.pairRevealIndex=0;break;
    case 'task':r.picked=[];state.taskDraws=[];break;
    case 'role':state.rolesAssigned=[];state.previousRoles=[];break;
    case 'review':state.reviewRounds=[];state.reviewRevealIndex=0;break;
    case 'mixer':state.mixerPairs=[];break;
    case 'twist':state.twistIndices=[];break;
    case 'bingo':state.bingoRows=[];state.bingoMarks.clear();break;
    case 'rounds':rotationFor(rosterForKind('person')).mixer=[];state.roundsRevealIndex=0;break;
    case 'turn':rotationFor(rosterForKind(state.turnTargetKind)).turns=[];state.turnWinnerIndex=null;break;
    case 'seat':{const people=rosterForKind('person'),seats=rosterForKind('seat');recordSeatUndo();delete state.data.seatSessions[people.id]?.[seats.id];delete state.data.seatOverrides[seats.id];break}
    case 'bracket':delete state.data.bracketSessions[r.id];break;
    case 'ladder':delete state.data.ladderSessions[ladderKey()];break;
  }
  persist();renderLocalized();notify(t('progressCleared'));
}
function bind(){
  $('rememberProgress').addEventListener('click',()=>{state.data.rememberProgress=!state.data.rememberProgress;if(!state.data.rememberProgress)state.data.playProgress=null;persist();renderRememberToggle()});
  $('clearGameProgress').addEventListener('click',clearCurrentGame);
  $('contextToggle').addEventListener('click',()=>{const collapsed=!$('contextAside').classList.contains('collapsed');$('contextAside').classList.toggle('collapsed',collapsed);localStorage.setItem('randopal-context-collapsed',String(collapsed));renderContextToggle()});
  $('activityHelpBtn').addEventListener('click',()=>{const panel=$('activityHelpPanel'),open=panel.hidden;panel.hidden=!open;$('activityHelpBtn').setAttribute('aria-expanded',String(open))});
  document.querySelectorAll('.language-option').forEach(button=>button.addEventListener('click',()=>changeLanguage(button.dataset.language)));
  $('languageSwitch').addEventListener('keydown',event=>{
    const choices={ArrowLeft:'zh-Hant',ArrowUp:'zh-Hant',Home:'zh-Hant',ArrowRight:'en',ArrowDown:'en',End:'en'};
    const target=choices[event.key];if(!target)return;
    event.preventDefault();changeLanguage(target);
    document.querySelector(`.language-option[data-language="${target}"]`).focus();
  });
  document.querySelectorAll('[data-display]').forEach(b=>b.addEventListener('click',()=>setDisplay(b.dataset.display)));
  document.querySelectorAll('[data-order-display]').forEach(b=>b.addEventListener('click',()=>setOrderDisplay(b.dataset.orderDisplay)));
  document.querySelectorAll('[data-group-display]').forEach(b=>b.addEventListener('click',()=>setGroupDisplay(b.dataset.groupDisplay)));
  document.querySelectorAll('[data-pair-display]').forEach(b=>b.addEventListener('click',()=>setPairDisplay(b.dataset.pairDisplay)));
  document.querySelectorAll('[data-review-display]').forEach(b=>b.addEventListener('click',()=>setReviewDisplay(b.dataset.reviewDisplay)));
  document.querySelectorAll('[data-rounds-display]').forEach(b=>b.addEventListener('click',()=>{state.roundsDisplay=b.dataset.roundsDisplay;document.querySelectorAll('[data-rounds-display]').forEach(item=>item.classList.toggle('selected',item===b));renderRoundsResult()}));
  document.querySelectorAll('[data-card]').forEach(b=>b.addEventListener('click',()=>pick(Number(b.dataset.card))));
  $('revealOrderBtn').addEventListener('click',revealOrder);$('revealGroupBtn').addEventListener('click',revealGroup);$('revealPairBtn').addEventListener('click',revealPair);$('revealReviewBtn').addEventListener('click',revealReview);
  document.querySelectorAll('[data-group-method]').forEach(b=>b.addEventListener('click',()=>updateGroupMethod(b.dataset.groupMethod)));
  document.querySelectorAll('[data-pair-method]').forEach(b=>b.addEventListener('click',()=>updatePairMethod(b.dataset.pairMethod)));
  $('rosterSelect').addEventListener('change',e=>selectRoster(e.target.value));$('addRoster').addEventListener('click',()=>openEditor(true));['editRoster','editRosterAside'].forEach(id=>$(id).addEventListener('click',()=>openEditor()));$('rosterForm').addEventListener('submit',saveEditor);$('rosterText').addEventListener('input',updateEditorCount);$('editorTextHasHeader').addEventListener('change',updateEditorCount);$('insertHeaderRow').addEventListener('click',()=>{const data=editorData();$('rosterText').value=serializeTsv(data.columns,data.rows);$('editorTextHasHeader').checked=true;updateEditorCount();$('rosterText').focus()});$('editorModeText').addEventListener('click',()=>setEditorMode('text'));$('editorModeGrid').addEventListener('click',()=>setEditorMode('grid'));$('addEditorColumn').addEventListener('click',()=>insertEditorColumn(state.editorGrid.columns.length));$('addEditorRow').addEventListener('click',()=>insertEditorRow(state.editorGrid.rows.length));$('addEditorRowTop').addEventListener('click',()=>insertEditorRow(0));$('splitEditorFirstSpace').addEventListener('click',()=>{const split=splitFirstSpaceColumn(editorData(),getLanguage());if(!split){notify(t('gridSplitUnavailable'));return}state.editorGrid=split;state.editorSelection=new Set(defaultDisplay(split.columns,$('rosterKind').value));state.editorColumnsSignature=JSON.stringify(split.columns);renderEditorGrid();updateEditorCount();notify(t('gridSplitDone'))});for(const id of ['groupKeyEnabled','groupKeyColumn','groupKeyStart','groupKeyEnd'])$(id).addEventListener('input',()=>renderGroupKeyPreview(editorData()));$('rosterKind').addEventListener('change',updateEditorCount);$('closeDialog').addEventListener('click',()=>$('rosterDialog').close());$('cancelDialog').addEventListener('click',()=>$('rosterDialog').close());$('deleteRoster').addEventListener('click',deleteRoster);$('importButton').addEventListener('click',()=>$('importFile').click());$('importFile').addEventListener('change',e=>importFile(e.target.files[0]));
  $('firstRowHeader').addEventListener('change',applyImportPreview);
  $('rosterKind').addEventListener('change',()=>{state.editorSingleColumnName=t(({person:'nameColumn',team:'teamNameColumn',task:'taskColumn',role:'roleColumn',seat:'seatNameColumn',resource:'resourceColumn'})[$('rosterKind').value]);state.editorColumnsSignature='';renderEditorKind();updateEditorCount()});
  $('pickBtn').addEventListener('click',()=>pick());$('excludePicked').addEventListener('change',drawWheel);$('resetPool').addEventListener('click',()=>{if(state.running)return;roster().picked=[];persist();renderStats();notify(t('resetDone'))});$('orderBtn').addEventListener('click',generateOrder);$('groupBtn').addEventListener('click',generateGroups);$('groupNumber').addEventListener('input',updateGroupHint);
  $('pairBtn').addEventListener('click',generatePairings);$('pairNumber').addEventListener('input',()=>{clearPairings();updatePairHint()});
  $('taskBtn').addEventListener('click',drawTask);$('taskNoRepeat').addEventListener('change',renderStats);$('resetTasks').addEventListener('click',()=>{const r=rosterForKind('task');r.picked=[];state.taskDraws=[];persist();renderTaskResult();renderStats();notify(t('taskReset'))});
  $('roleBtn').addEventListener('click',generateRoles);$('roleTargetKind').addEventListener('change',event=>{state.roleTargetKind=event.target.value;state.rolesAssigned=[];state.previousRoles=[];renderLocalized()});
  $('roleDeckSelect').addEventListener('change',event=>{persist();state.data.selectedRoleId=event.target.value;clearResults();restoreProgress();persist();renderLocalized()});$('editRoleDeck').addEventListener('click',()=>openEditor(false,'role'));
  $('reviewBtn').addEventListener('click',generateReview);$('reviewRounds').addEventListener('input',()=>{clearReview();renderStats()});
  $('roundsBtn').addEventListener('click',generateRounds);$('resetRounds').addEventListener('click',()=>{rotationFor(rosterForKind('person')).mixer=[];state.roundsRevealIndex=0;persist();renderRoundsResult();renderContext();notify(t('roundsReset'))});$('revealRoundsBtn').addEventListener('click',()=>{state.roundsRevealIndex++;renderRoundsResult();tone(659,.1)});
  $('turnBtn').addEventListener('click',generateTurn);$('turnTargetKind').addEventListener('change',event=>{state.turnTargetKind=event.target.value;state.turnWinnerIndex=null;renderLocalized()});$('resetTurn').addEventListener('click',()=>{rotationFor(rosterForKind(state.turnTargetKind)).turns=[];persist();renderTurnResult();renderContext();notify(t('turnReset'))});
  $('seatBtn').addEventListener('click',generateSeats);
  $('undoSeat').addEventListener('click',undoSeatChange);
  $('seatRosterSelect').addEventListener('change',event=>{state.data.selectedSeatId=event.target.value;syncSeatGridInputs();persist();renderSeatBoard();renderStats();renderContext()});
  $('createSeatGrid').addEventListener('click',createSeatGrid);$('editSeatRoster').addEventListener('click',()=>openEditor(false,'seat'));
  for(const id of ['seatRule','seatKeyRule'])$(id).addEventListener('change',()=>{const seats=rosterForKind('seat');recordSeatUndo();clearSeatSessions(seats.id);persist();renderSeatBoard();renderContext();renderStats()});
  $('resetSeatBlocks').addEventListener('click',()=>{const seats=rosterForKind('seat');recordSeatUndo();delete state.data.seatOverrides[seats.id];clearSeatSessions(seats.id);persist();renderSeatBoard();renderStats();renderContext();notify(t('seatReset'))});
  $('seatExportFormat').addEventListener('change',renderSeatBoard);
  $('bracketBtn').addEventListener('click',generateBracket);$('bracketTargetKind').addEventListener('change',event=>{state.bracketTargetKind=event.target.value;renderLocalized()});$('resetBracket').addEventListener('click',()=>{delete state.data.bracketSessions[rosterForKind(state.bracketTargetKind).id];persist();renderBracketResult();renderContext();notify(t('bracketReset'))});
  $('ladderTargetKind').addEventListener('change',event=>{state.ladderTargetKind=event.target.value;renderLocalized()});$('ladderResourceSelect').addEventListener('change',event=>{persist();state.data.selectedResourceId=event.target.value;restoreProgress();persist();renderLocalized()});$('newLadderResources').addEventListener('click',()=>openEditor(true,'resource'));$('editLadderResources').addEventListener('click',()=>openEditor(false,'resource'));
  $('ladderNew').addEventListener('click',createLadder);$('ladderAddOne').addEventListener('click',()=>randomLadderRungs(1));$('ladderAddFive').addEventListener('click',()=>randomLadderRungs(5));$('ladderUndo').addEventListener('click',()=>{const session=ladderFor();if(!session||session.locked||!session.rungs.length)return;session.rungs.pop();persist();renderLadder();renderContext()});$('ladderLock').addEventListener('click',lockCurrentLadder);$('ladderRevealAll').addEventListener('click',()=>{const session=ladderFor();if(!session?.locked)return;session.revealed=Array.from({length:session.count},(_,i)=>i);session.focused=null;persist();successSound();renderLadder();renderContext()});$('ladderReset').addEventListener('click',createLadder);
  for(const [id,slot] of [['mixerTopicDeck','topic'],['mixerFormatDeck','format'],['twistDeck','twist'],['bingoDeck','bingo']])$(id).addEventListener('change',event=>{persist();state.data.creativeDecks[slot]=event.target.value;if(slot!=='format')state.data.selectedTaskId=event.target.value;clearResults();restoreProgress();persist();renderLocalized()});
  $('editMixerDeck').addEventListener('click',()=>{state.data.selectedTaskId=creativeDeck('topic').id;openEditor(false,'task')});$('editTwistDeck').addEventListener('click',()=>{state.data.selectedTaskId=creativeDeck('twist').id;openEditor(false,'task')});$('editBingoDeck').addEventListener('click',()=>{state.data.selectedTaskId=creativeDeck('bingo').id;openEditor(false,'task')});
  $('mixerBtn').addEventListener('click',generateMixer);$('resetMixer').addEventListener('click',()=>{state.mixerPairs=[];renderMixerResult();renderContext()});
  $('twistBtn').addEventListener('click',generateTwist);$('resetTwist').addEventListener('click',()=>{state.twistIndices=[];renderTwistResult();renderContext()});
  $('bingoSize').addEventListener('change',()=>{state.bingoRows=[];state.bingoMarks.clear();renderStats();renderBingoResult();renderContext()});$('bingoBtn').addEventListener('click',generateBingo);$('resetBingo').addEventListener('click',()=>{state.bingoMarks.clear();renderBingoResult();renderContext()});$('printBingo').addEventListener('click',()=>window.print());
  $('copyOrder').addEventListener('click',()=>copy(state.order.map((row,i)=>`${i+1}. ${label(row)}`).join('\n')));
  $('copyGroup').addEventListener('click',()=>copy(state.groups.map((group,i)=>`${t('groupNumber',{index:i+1})}\n${group.map(row=>label(row)).join(getLanguage()==='en'?', ':'、')}`).join('\n\n')));
  $('copyPair').addEventListener('click',()=>copy(state.pairings.map((match,i)=>`${t('pairNumber',{index:i+1})}\n${match.map(row=>label(row,rosterForKind('team'))).join(getLanguage()==='en'?', ':'、')}`).join('\n\n')));
  $('copyTask').addEventListener('click',()=>copy(state.taskDraws.map((row,i)=>`${i+1}. ${label(row,rosterForKind('task'))}`).join('\n')));
  $('copyRole').addEventListener('click',()=>copy(state.rolesAssigned.map(({target,role})=>`${label(target,rosterForKind(state.roleTargetKind))} → ${label(role,rosterForKind('role'))}`).join('\n')));
  $('copyReview').addEventListener('click',()=>copy(state.reviewRounds.map((round,i)=>`${t('reviewRound',{index:i+1})}\n${round.map(({reviewer,subject})=>t('reviewLink',{from:label(reviewer,rosterForKind('team')),to:label(subject,rosterForKind('team'))})).join('\n')}`).join('\n\n')));
  $('copyMixer').addEventListener('click',()=>copy(state.mixerPairs.map((pair,i)=>`${i+1}. ${label(creativeRows('topic')[pair[0]],creativeDeck('topic'))} + ${label(creativeRows('format')[pair[1]],creativeDeck('format'))}`).join('\n')));
  $('copyTwist').addEventListener('click',()=>copy(state.twistIndices.map((i,n)=>`${n+1}. ${label(creativeRows('twist')[i],creativeDeck('twist'))}`).join('\n')));
  $('copyRounds').addEventListener('click',()=>{const r=rosterForKind('person');copy(rotationFor(r).mixer.map((round,i)=>`${t('rotationRound',{index:i+1})}\n${round.map((group,j)=>`${t('rotationTable',{index:j+1,count:group.length})}: ${group.map(person=>label(r.rows[person],r)).join(getLanguage()==='en'?', ':'、')}`).join('\n')}`).join('\n\n'))});
  $('copyTurn').addEventListener('click',()=>{const r=rosterForKind(state.turnTargetKind);copy(rotationFor(r).turns.map((person,i)=>`${i+1}. ${label(r.rows[person],r)}`).join('\n'))});
  $('copySeat').addEventListener('click',()=>{const people=rosterForKind('person'),seats=rosterForKind('seat'),session=seatSession(people,seats);copy((session?.assignments||[]).map(pair=>`${label(seats.rows[pair.seat],seats)} → ${label(people.rows[pair.person],people)}`).join('\n'))});
  $('copyBracket').addEventListener('click',()=>{const r=rosterForKind(state.bracketTargetKind);copy(bracketFor(r).map((round,i)=>`${t('rotationRound',{index:i+1})}\n${round.map((match,j)=>`${t('bracketMatch',{index:j+1})}: ${match.a===null?t('bracketWaiting'):label(r.rows[match.a],r)} / ${match.b===null?i===0&&match.winner!==null?t('bracketBye'):t('bracketWaiting'):label(r.rows[match.b],r)} → ${match.winner===null?'—':label(r.rows[match.winner],r)}`).join('\n')}`).join('\n\n'))});
  $('copyLadder').addEventListener('click',()=>{const target=rosterForKind(state.ladderTargetKind),resources=rosterForKind('resource');copy(ladderMatchRows().map((item,i)=>`${i+1}. ${label(item.target,target)} → ${label(item.resource,resources)}`).join('\n'))});
  $('exportOrder').addEventListener('click',()=>downloadCsv(`${roster().name}-${t('orderFile')}.csv`,[t('orderColumn'),...roster().columns],state.order.map((row,i)=>[i+1,...row])));
  $('exportGroup').addEventListener('click',()=>downloadCsv(`${roster().name}-${t('groupFile')}.csv`,[t('groupColumn'),...roster().columns],state.groups.flatMap((group,i)=>group.map(row=>[i+1,...row]))));
  $('exportPair').addEventListener('click',()=>{const r=rosterForKind('team');downloadCsv(`${r.name}-${t('pairFile')}.csv`,[t('pairColumn'),...r.columns],state.pairings.flatMap((match,i)=>match.map(row=>[i+1,...row])))});
  $('exportTask').addEventListener('click',()=>{const r=rosterForKind('task');downloadCsv(`${r.name}-${t('taskFile')}.csv`,r.columns,state.taskDraws)});
  $('exportRole').addEventListener('click',()=>{const target=rosterForKind(state.roleTargetKind),roles=rosterForKind('role');downloadCsv(`${roles.name}-${t('roleFile')}.csv`,[...target.columns.map(column=>`${t('roleTargetColumn')} · ${column}`),...roles.columns.map(column=>`${t('roleColumn')} · ${column}`)],state.rolesAssigned.map(pair=>[...pair.target,...pair.role]))});
  $('exportReview').addEventListener('click',()=>{const r=rosterForKind('team');downloadCsv(`${r.name}-${t('reviewFile')}.csv`,[t('reviewRoundColumn'),...r.columns.map(column=>`${t('reviewerColumn')} · ${column}`),...r.columns.map(column=>`${t('revieweeColumn')} · ${column}`)],state.reviewRounds.flatMap((round,i)=>round.map(({reviewer,subject})=>[i+1,...reviewer,...subject]))) });
  $('exportMixer').addEventListener('click',()=>{const a=creativeDeck('topic'),b=creativeDeck('format'),left=creativeRows('topic'),right=creativeRows('format');downloadCsv(`${t('mixerFile')}.csv`,[t('orderColumn'),...a.columns.map(c=>`${t('topicColumn')} · ${c}`),...b.columns.map(c=>`${t('formatColumn')} · ${c}`)],state.mixerPairs.map(([i,j],n)=>[n+1,...left[i],...right[j]]))});
  $('exportTwist').addEventListener('click',()=>{const deck=creativeDeck('twist'),rows=creativeRows('twist');downloadCsv(`${deck.name}-${t('twistFile')}.csv`,[t('orderColumn'),...deck.columns],state.twistIndices.map((i,n)=>[n+1,...rows[i]]))});
  $('exportBingo').addEventListener('click',()=>{const deck=creativeDeck('bingo'),size=Number($('bingoSize').value);downloadCsv(`${deck.name}-${t('bingoFile')}.csv`,[t('bingoRowColumn'),t('bingoColColumn'),t('bingoMarkedColumn'),...deck.columns],state.bingoRows.map((row,i)=>[Math.floor(i/size)+1,i%size+1,state.bingoMarks.has(i)?t('yes'):t('no'),...row]))});
  $('exportRounds').addEventListener('click',()=>{const r=rosterForKind('person');downloadCsv(`${r.name}-${t('roundsFile')}.csv`,[t('reviewRoundColumn'),t('rotationTableColumn'),...r.columns],rotationFor(r).mixer.flatMap((round,i)=>round.flatMap((group,j)=>group.map(person=>[i+1,j+1,...r.rows[person]]))))});
  $('exportTurn').addEventListener('click',()=>{const r=rosterForKind(state.turnTargetKind),counts=Array(r.rows.length).fill(0);downloadCsv(`${r.name}-${t('turnFile')}.csv`,[t('orderColumn'),...r.columns,t('turnCountColumn')],rotationFor(r).turns.map((person,i)=>[i+1,...r.rows[person],++counts[person]]))});
  $('exportSeat').addEventListener('click',()=>{const people=rosterForKind('person'),seats=rosterForKind('seat'),session=seatSession(people,seats),format=$('seatExportFormat').value;
    if(!session?.assignments?.length){notify(t('seatExportNeedResult'));return}
    if(format==='png'){exportSeatPng();return}
    if(format==='grid'){downloadCsv(`${seats.name}-${t('seatFile')}-grid.csv`,null,seatMapRows(),session);return}
    downloadCsv(`${people.name}-${t('seatFile')}.csv`,[...seats.columns.map(c=>`${t('seatColumn')} · ${c}`),...people.columns.map(c=>`${t('personColumn')} · ${c}`)],session.assignments.map(pair=>[...seats.rows[pair.seat],...people.rows[pair.person]]),session)});
  $('exportBracket').addEventListener('click',()=>{const r=rosterForKind(state.bracketTargetKind);downloadCsv(`${r.name}-${t('bracketFile')}.csv`,[t('reviewRoundColumn'),t('bracketMatchColumn'),t('bracketSideColumn'),...r.columns,t('bracketWonColumn')],bracketFor(r).flatMap((round,i)=>round.flatMap((match,j)=>[match.a,match.b].flatMap((entrant,k)=>entrant===null?[]:[[i+1,j+1,k+1,...r.rows[entrant],match.winner===null?'':match.winner===entrant?t('yes'):t('no')]]))))});
  $('exportLadder').addEventListener('click',()=>{const target=rosterForKind(state.ladderTargetKind),resources=rosterForKind('resource');downloadCsv(`${target.name}-${t('ladderFile')}.csv`,[...target.columns.map(column=>`${t('ladderDemandColumn')} · ${column}`),...resources.columns.map(column=>`${t('ladderResourceColumn')} · ${column}`)],ladderMatchRows().map(item=>[...item.target,...item.resource]))});
  $('openTab').addEventListener('click',openTab);$('homeLink').addEventListener('click',()=>showPage('playground'));
  $('rosterStudioLink').addEventListener('click',()=>showPage('studio'));$('ideasLink').addEventListener('click',()=>showPage('ideas'));
  $('studioAdd').addEventListener('click',()=>openEditor(true));$('studioImport').addEventListener('click',()=>{openEditor(true);$('importFile').click()});$('cleanupGeneratedSeats').addEventListener('click',cleanupGeneratedSeats);
  document.querySelectorAll('[data-preset]').forEach(button=>button.addEventListener('click',()=>applyPreset(button.dataset.preset)));
  $('soundToggle').addEventListener('click',()=>{state.data.soundEnabled=!state.data.soundEnabled;persist();renderSound();if(state.data.soundEnabled)tone(659,.1)});
  let saveQueued=false;const scheduleSave=()=>{if(saveQueued)return;saveQueued=true;queueMicrotask(()=>{saveQueued=false;if(progressReady)persist()})};
  document.addEventListener('click',scheduleSave);document.addEventListener('change',scheduleSave);document.addEventListener('input',scheduleSave);
}
try{
state.data=await loadState();setLanguage(state.data.language);translateStatic();bind();restoreProgress();syncSeatGridInputs();if(reducedMotion){$('palArt').src=idlePal;document.querySelector('.context-pal img').src=idlePal}try{render()}catch(error){console.warn('Saved progress could not be rendered; retrying without game progress',error);try{await backupState()}catch(backupError){console.warn('Could not create an automatic backup',backupError)}state.data.playProgress=null;state.data.lastMode='pick';state.data.rotationHistory={};state.data.seatSessions={};state.data.bracketSessions={};state.data.ladderSessions={};for(const [key,value] of Object.entries(defaultProgress))state[key]=structuredClone(value);state.bingoMarks=new Set();render()}const params=new URLSearchParams(location.search),view=params.get('view');setMode(Object.hasOwn(activityMeta,params.get('mode'))?params.get('mode'):state.data.rememberProgress&&Object.hasOwn(activityMeta,state.data.lastMode)?state.data.lastMode:'pick');setDisplay(['slot','wheel','cards'].includes(params.get('display'))?params.get('display'):state.display);setOrderDisplay(['list','reveal'].includes(params.get('orderDisplay'))?params.get('orderDisplay'):state.orderDisplay);setGroupDisplay(['grid','reveal'].includes(params.get('groupDisplay'))?params.get('groupDisplay'):state.groupDisplay);setPairDisplay(['grid','reveal'].includes(params.get('pairDisplay'))?params.get('pairDisplay'):state.pairDisplay);setReviewDisplay(['grid','reveal'].includes(params.get('reviewDisplay'))?params.get('reviewDisplay'):state.reviewDisplay);document.querySelectorAll('[data-rounds-display]').forEach(button=>button.classList.toggle('selected',button.dataset.roundsDisplay===state.roundsDisplay));if(view==='stage')document.body.classList.add('stage-view');else if(view==='popup'||location.protocol==='chrome-extension:')document.body.classList.add('popup-view');setupSidebar();$('contextAside').classList.toggle('collapsed',localStorage.getItem('randopal-context-collapsed')==='true');renderLocalized();progressReady=true;requestAnimationFrame(drawWheel);window.addEventListener('resize',()=>requestAnimationFrame(drawWheel));window.addEventListener('pagehide',persist);window.addEventListener('storage',event=>{if(event.key==='randopal-state-v1'&&event.newValue){try{syncLanguage(JSON.parse(event.newValue))}catch{}}});if(typeof chrome!=='undefined'&&chrome.storage?.onChanged)chrome.storage.onChanged.addListener(changes=>{const data=changes['randopal-state-v1']?.newValue;if(data)syncLanguage(typeof data==='string'?JSON.parse(data):data)});
}catch(error){console.error('RandoPal could not start',error);const panel=$('bootError');panel.hidden=false;panel.querySelector('strong').textContent=getLanguage()==='en'?'RandoPal could not finish starting':'RandoPal 啟動時發生錯誤';panel.querySelector('p').textContent=getLanguage()==='en'?'Your local rosters have not been removed. Open the repair tool to back up your data and clear only game progress.':'您的本機名單尚未被刪除。請開啟修復工具，先備份資料，再只清除遊戲進度。';panel.querySelector('a').textContent=getLanguage()==='en'?'Open repair tool':'開啟修復工具';}
