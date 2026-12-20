export function randomInt(max){
  if(!Number.isSafeInteger(max)||max<1)throw new RangeError('max must be positive');
  const limit=Math.floor(0x100000000/max)*max;
  const value=new Uint32Array(1);
  do{crypto.getRandomValues(value)}while(value[0]>=limit);
  return value[0]%max;
}
export function shuffle(items){
  const result=[...items];
  for(let i=result.length-1;i>0;i--){const j=randomInt(i+1);[result[i],result[j]]=[result[j],result[i]]}
  return result;
}
export function parseNames(text){return text.split(/[\n\r,，、;；\t]+/).map(x=>x.trim()).filter(Boolean)}
export function makeGroups(items,method,number){
  if(!items.length)return [];
  const n=Math.max(1,Math.min(items.length,Math.floor(Number(number)||1)));
  const count=method==='size'?Math.ceil(items.length/n):n;
  const groups=Array.from({length:count},()=>[]);
  shuffle(items).forEach((item,i)=>groups[i%count].push(item));
  return groups;
}
export function planTeamMatches(total,method,number){
  if(total<2)return {count:0,sizes:[]};
  const requested=Math.max(1,Math.floor(Number(number)||1));
  // Every match needs at least two existing teams. An odd remainder joins a match.
  const count=Math.min(Math.floor(total/2),method==='size'?Math.ceil(total/Math.max(2,requested)):requested);
  const sizes=Array.from({length:count},(_,i)=>Math.floor(total/count)+(i<total%count?1:0));
  return {count,sizes};
}
export function makeTeamMatches(items,method,number){
  const {count}=planTeamMatches(items.length,method,number);
  if(!count)return [];
  const matches=Array.from({length:count},()=>[]);
  shuffle(items).forEach((item,i)=>matches[i%count].push(item));
  return matches;
}
export function assignRoles(targets,roles,previous=[]){
  if(!targets.length||!roles.length)return [];
  const selected=shuffle(targets).slice(0,roles.length);
  const prior=new Map(previous.map(({target,role})=>[JSON.stringify(target),JSON.stringify(role)]));
  let best=[],fewest=Infinity;
  for(let attempt=0;attempt<40;attempt++){
    const candidate=shuffle(roles).slice(0,selected.length).map((role,i)=>({target:selected[i],role}));
    const repeats=candidate.filter(({target,role})=>prior.get(JSON.stringify(target))===JSON.stringify(role)).length;
    if(repeats<fewest){best=candidate;fewest=repeats}
    if(!repeats)break;
  }
  return best;
}
export function makeReviewCircuit(teams,requestedRounds){
  if(teams.length<2)return [];
  const ordered=shuffle(teams),rounds=Math.min(teams.length-1,Math.max(1,Math.floor(Number(requestedRounds)||1)));
  return Array.from({length:rounds},(_,round)=>ordered.map((reviewer,i)=>({reviewer,subject:ordered[(i+round+1)%ordered.length]})));
}
export function drawIdeaPair(left,right,used=[],sameDeck=false){
  const choices=[];
  for(let a=0;a<left.length;a++)for(let b=0;b<right.length;b++){
    if(sameDeck&&a===b)continue;
    if(!used.some(pair=>pair[0]===a&&pair[1]===b))choices.push([a,b]);
  }
  return choices.length?choices[randomInt(choices.length)]:null;
}
export function makeBingoCard(rows,size){
  const count=Math.floor(Number(size));
  const unique=[...new Map(rows.map(row=>[JSON.stringify(row),row])).values()];
  if(![3,4,5].includes(count)||unique.length<count*count)return [];
  return shuffle(unique).slice(0,count*count);
}
export function fairTurnIndex(total,history=[]){
  if(!Number.isSafeInteger(total)||total<1)return -1;
  const counts=Array(total).fill(0);
  for(const index of history)if(Number.isInteger(index)&&index>=0&&index<total)counts[index]++;
  const fewest=Math.min(...counts),last=history.at(-1);
  let choices=counts.flatMap((count,i)=>count===fewest?[i]:[]);
  if(choices.length>1)choices=choices.filter(i=>i!==last);
  return choices[randomInt(choices.length)];
}
export function makeMixerRounds(total,requestedSize,requestedRounds,priorRounds=[]){
  if(!Number.isSafeInteger(total)||total<2)return [];
  const size=Math.max(2,Math.min(total,Math.floor(Number(requestedSize)||2)));
  const count=Math.min(10,Math.max(1,Math.floor(Number(requestedRounds)||1)));
  const tableCount=Math.ceil(total/size),history=[...priorRounds],result=[];
  const pairs=groups=>groups.flatMap(group=>group.flatMap((a,i)=>group.slice(i+1).map(b=>a<b?`${a}:${b}`:`${b}:${a}`)));
  const occurrences=new Map();for(const round of history)for(const pair of pairs(round))occurrences.set(pair,(occurrences.get(pair)||0)+1);
  for(let round=0;round<count;round++){
    let best=null,bestScore=Infinity;const previous=new Set(pairs(history.at(-1)||[]));
    for(let attempt=0;attempt<120;attempt++){
      const groups=Array.from({length:tableCount},()=>[]);
      shuffle(Array.from({length:total},(_,i)=>i)).forEach((person,i)=>groups[i%tableCount].push(person));
      const score=pairs(groups).reduce((sum,pair)=>sum+(occurrences.get(pair)||0)*4+(previous.has(pair)?3:0),0);
      if(score<bestScore){best=groups;bestScore=score}if(score===0)break;
    }
    result.push(best);history.push(best);for(const pair of pairs(best))occurrences.set(pair,(occurrences.get(pair)||0)+1);
  }
  return result;
}
export function seatAvailable(row,columns){
  const index=columns.findIndex(name=>/^(狀態|可用|availability|available|status)$/i.test(String(name).trim()));
  if(index<0)return true;
  const value=String(row[index]??'').trim().toLowerCase();
  return !/^(不可用|停用|封閉|否|無|0|no|false|blocked|unavailable|closed|disabled)$/i.test(value);
}
export function makeSeatGrid(rowCount,columnCount){
  const rows=Number(rowCount),columns=Number(columnCount);
  if(!Number.isInteger(rows)||!Number.isInteger(columns)||rows<1||rows>16||columns<1||columns>16)return [];
  return Array.from({length:rows},(_,row)=>Array.from({length:columns},(_,column)=>[`${String.fromCharCode(65+row)}${column+1}`])).flat();
}
const seatOffsets={
  none:[],horizontal:[[0,-1],[0,1]],vertical:[[-1,0],[1,0]],rowGap:[],columnGap:[],
  four:[[-1,0],[1,0],[0,-1],[0,1]],
  eight:[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]
};
export function seatNeighborIndices(index,columns,total,rule){
  if(!Number.isInteger(columns)||columns<1||!Number.isInteger(index)||index<0||index>=total)return [];
  const row=Math.floor(index/columns),column=index%columns;
  if(rule==='rowGap'||rule==='columnGap')return Array.from({length:total},(_,i)=>i).filter(i=>rule==='rowGap'?Math.abs(Math.floor(i/columns)-row)===1:Math.abs(i%columns-column)===1);
  return (seatOffsets[rule]||[]).flatMap(([dy,dx])=>{
    const nextColumn=column+dx,nextRow=row+dy,next=nextRow*columns+nextColumn;
    return nextColumn>=0&&nextColumn<columns&&nextRow>=0&&next<total?[next]:[];
  });
}
export function chooseSeparatedSeats(availableIndices,columns,total,rule){
  const available=[...new Set(availableIndices)].filter(index=>Number.isInteger(index)&&index>=0&&index<total);
  if(rule==='none'||!seatOffsets[rule])return available;
  let best=[];
  const tryOrder=order=>{
    const blocked=new Set(),chosen=[];
    for(const index of order){
      if(blocked.has(index))continue;
      chosen.push(index);blocked.add(index);
      for(const neighbor of seatNeighborIndices(index,columns,total,rule))blocked.add(neighbor);
    }
    if(chosen.length>best.length)best=chosen;
  };
  const priority=(index,rowParity,columnParity)=>{
    const row=Math.floor(index/columns),column=index%columns;
    if(rule==='horizontal')return column%2===columnParity;
    if(rule==='vertical')return row%2===rowParity;
    if(rule==='rowGap')return row%2===rowParity;
    if(rule==='columnGap')return column%2===columnParity;
    if(rule==='four')return (row+column)%2===rowParity;
    return row%2===rowParity&&column%2===columnParity;
  };
  for(const rowParity of [0,1])for(const columnParity of [0,1]){
    const preferred=available.filter(index=>priority(index,rowParity,columnParity));
    const other=available.filter(index=>!priority(index,rowParity,columnParity));
    tryOrder([...shuffle(preferred),...shuffle(other)]);
  }
  for(let attempt=0;attempt<80;attempt++)tryOrder(shuffle(available));
  return best;
}
export function assignSeats(personCount,availableIndices){
  const people=shuffle(Array.from({length:personCount},(_,i)=>i)),seats=shuffle(availableIndices);
  return {assignments:people.slice(0,seats.length).map((person,i)=>({person,seat:seats[i]})),unseated:people.slice(seats.length)};
}
export function extractGroupKey(row,config){
  if(!config?.enabled||!Number.isInteger(config.column)||!Number.isInteger(config.start)||!Number.isInteger(config.end)||config.start<1||config.end<config.start)return '';
  const characters=Array.from(String(row?.[config.column]??'').trim());
  return characters.length<config.end?'':characters.slice(config.start-1,config.end).join('');
}
// Multiple randomized passes keep the best valid layout. A full layout is returned when found.
export function assignSeatsByKey(keys,availableIndices,columns,total,rule){
  const available=[...new Set(availableIndices)].filter(index=>index>=0&&index<total);
  if(rule==='columnBands'||rule==='rowBands'){
    const lines=new Map();for(const seat of available){const line=rule==='columnBands'?seat%columns:Math.floor(seat/columns);if(!lines.has(line))lines.set(line,[]);lines.get(line).push(seat)}
    let best=[];
    for(let attempt=0;attempt<120;attempt++){
      const groups=new Map();keys.forEach((key,person)=>{if(!groups.has(key))groups.set(key,[]);groups.get(key).push(person)});
      for(const people of groups.values())people.splice(0,people.length,...shuffle(people));
      const assignments=[];let priorKey=null,priorLine=-2;
      for(const [line,seats] of [...lines].sort((a,b)=>a[0]-b[0])){
        const eligible=[...groups].filter(([key,people])=>people.length&&!(line===priorLine+1&&key===priorKey));
        if(!eligible.length){priorKey=null;priorLine=line;continue}
        const max=Math.max(...eligible.map(([,people])=>Math.min(people.length,seats.length)));
        const [key,people]=shuffle(eligible.filter(([,group])=>Math.min(group.length,seats.length)===max))[0];
        for(const seat of shuffle(seats).slice(0,people.length))assignments.push({person:people.pop(),seat});
        priorKey=key;priorLine=line;
      }
      if(assignments.length>best.length)best=assignments;
    }
    const seated=new Set(best.map(item=>item.person));return {assignments:best,unseated:keys.map((_,index)=>index).filter(index=>!seated.has(index))};
  }
  const neighbors=new Map(available.map(index=>[index,seatNeighborIndices(index,columns,total,rule)]));
  let best=[];
  // Parity classes are independent sets for the supported neighbor rules.
  const color=index=>{const row=Math.floor(index/columns),column=index%columns;return rule==='horizontal'?column%2:rule==='vertical'?row%2:rule==='four'?(row+column)%2:row%2*2+column%2};
  if(['horizontal','vertical','four','eight'].includes(rule)){
    const buckets=new Map();for(const seat of available){const group=color(seat);if(!buckets.has(group))buckets.set(group,[]);buckets.get(group).push(seat)}
    const keyGroups=new Map();keys.forEach((key,person)=>{if(!keyGroups.has(key))keyGroups.set(key,[]);keyGroups.get(key).push(person)});
    const entries=[...keyGroups];
    for(let attempt=0;attempt<Math.min(48,Math.max(8,entries.length*8));attempt++){
      const peopleGroups=attempt%2?shuffle(entries):[...entries].sort((a,b)=>b[1].length-a[1].length);
      const slots=shuffle([...buckets.values()]),candidate=[];
      for(const [key,people] of peopleGroups){
        let bestSlot=-1,bestFit=-1;
        for(let i=0;i<slots.length;i++){const fit=Math.min(people.length,slots[i].length);if(fit>bestFit){bestFit=fit;bestSlot=i}}
        if(bestSlot<0)break;
        const selected=shuffle(slots.splice(bestSlot,1)[0]);shuffle(people).slice(0,selected.length).forEach((person,i)=>candidate.push({person,seat:selected[i]}));
      }
      if(candidate.length>best.length)best=candidate;
    }
  }
  for(let attempt=0;attempt<180;attempt++){
    const remaining=new Map();keys.forEach((key,index)=>{if(!remaining.has(key))remaining.set(key,[]);remaining.get(key).push(index)});
    for(const group of remaining.values())group.splice(0,group.length,...shuffle(group));
    const occupied=new Map(),assignments=[];
    for(const seat of shuffle(available)){
      const choices=[...remaining].filter(([key,people])=>people.length&&!neighbors.get(seat).some(other=>occupied.get(other)===key));
      if(!choices.length)continue;
      const largest=Math.max(...choices.map(([,people])=>people.length));
      const [key,people]=shuffle(choices.filter(([,group])=>group.length===largest))[0];
      const person=people.pop();occupied.set(seat,key);assignments.push({person,seat});
      if(assignments.length===keys.length)break;
    }
    if(assignments.length>best.length)best=assignments;
    if(best.length===Math.min(keys.length,available.length))break;
  }
  const seated=new Set(best.map(item=>item.person));
  return {assignments:best,unseated:keys.map((_,index)=>index).filter(index=>!seated.has(index))};
}
export function validSeatAssignments(assignments,availableIndices,columns,total,spacingRule='none',keyRule='none',keys=[]){
  const available=new Set(availableIndices),occupied=new Map(),people=new Set();
  for(const {person,seat} of assignments){
    if(!Number.isInteger(person)||people.has(person)||!available.has(seat)||occupied.has(seat))return false;
    people.add(person);occupied.set(seat,person);
  }
  for(const {person,seat} of assignments){
    if(seatNeighborIndices(seat,columns,total,spacingRule).some(other=>occupied.has(other)))return false;
    if(keyRule==='none')continue;
    const key=keys[person];if(!key)return false;
    const row=Math.floor(seat/columns),column=seat%columns;
    for(const [other,neighbor] of occupied){
      if(other===seat)continue;
      const otherRow=Math.floor(other/columns),otherColumn=other%columns;
      if(keyRule==='rowBands'&&row===otherRow&&key!==keys[neighbor])return false;
      if(keyRule==='columnBands'&&column===otherColumn&&key!==keys[neighbor])return false;
      if(keyRule==='rowBands'&&Math.abs(row-otherRow)===1&&key===keys[neighbor])return false;
      if(keyRule==='columnBands'&&Math.abs(column-otherColumn)===1&&key===keys[neighbor])return false;
    }
    if(!['rowBands','columnBands'].includes(keyRule)&&seatNeighborIndices(seat,columns,total,keyRule).some(other=>occupied.has(other)&&keys[occupied.get(other)]===key))return false;
  }
  return true;
}
function seatFits(placed,person,seat,columns,total,spacingRule,keyRule,keys){
  const row=Math.floor(seat/columns),column=seat%columns;
  const spaced=new Set(seatNeighborIndices(seat,columns,total,spacingRule));
  const keyNeighbors=keyRule==='none'?null:new Set(seatNeighborIndices(seat,columns,total,keyRule));
  for(const item of placed){
    if(item.seat===seat||spaced.has(item.seat))return false;
    if(keyRule==='none')continue;
    const otherRow=Math.floor(item.seat/columns),otherColumn=item.seat%columns;
    if(keyRule==='rowBands'&&((row===otherRow&&keys[person]!==keys[item.person])||(Math.abs(row-otherRow)===1&&keys[person]===keys[item.person])))return false;
    if(keyRule==='columnBands'&&((column===otherColumn&&keys[person]!==keys[item.person])||(Math.abs(column-otherColumn)===1&&keys[person]===keys[item.person])))return false;
    if(keyNeighbors.has(item.seat)&&keys[person]===keys[item.person])return false;
  }
  return true;
}
// Keep the dragged person fixed. Prefer the existing layout; only reshuffle people
// whose old places no longer fit. Never reduce the number of seated people.
export function moveSeatAssignment(assignments,person,target,availableIndices,columns,total,spacingRule='none',keyRule='none',keys=[]){
  if(!assignments.some(item=>item.person===person)||!availableIndices.includes(target))return null;
  const source=assignments.find(item=>item.person===person).seat;
  if(source===target)return assignments.map(item=>({...item}));
  const displaced=assignments.find(item=>item.seat===target)?.person;
  const direct=assignments.map(item=>({person:item.person,seat:item.person===person?target:item.person===displaced?source:item.seat}));
  if(validSeatAssignments(direct,availableIndices,columns,total,spacingRule,keyRule,keys))return direct;
  const others=assignments.filter(item=>item.person!==person),available=[...new Set(availableIndices)].filter(seat=>seat!==target);
  for(let attempt=0;attempt<32;attempt++){
    const placed=[{person,seat:target}],pending=[];
    const order=attempt===0?[...others]:shuffle(others);
    for(const item of order){
      if(item.seat!==target&&seatFits(placed,item.person,item.seat,columns,total,spacingRule,keyRule,keys))placed.push({...item});
      else pending.push(item.person);
    }
    for(const next of pending){
      const old=others.find(item=>item.person===next).seat;
      const choices=[source,old,...shuffle(available)].filter((seat,index,list)=>list.indexOf(seat)===index&&!placed.some(item=>item.seat===seat));
      const seat=choices.find(value=>seatFits(placed,next,value,columns,total,spacingRule,keyRule,keys));
      if(seat===undefined)break;
      placed.push({person:next,seat});
    }
    if(placed.length===assignments.length&&validSeatAssignments(placed,availableIndices,columns,total,spacingRule,keyRule,keys))return placed;
  }
  return null;
}
export function seatGridRows(seats,columns,assignments,people,personLabel){
  const occupied=new Map(assignments.map(({seat,person})=>[seat,person]));
  const rows=[];
  for(let start=0;start<seats.length;start+=columns){
    rows.push(Array.from({length:columns},(_,offset)=>{
      const person=start+offset<seats.length?occupied.get(start+offset):undefined;
      return person===undefined?'':personLabel(people[person]);
    }));
  }
  return rows;
}
export function makeBracketRound(entrants){
  const matches=[];
  for(let i=0;i<entrants.length;i+=2)matches.push({a:entrants[i],b:entrants[i+1]??null,winner:entrants[i+1]===undefined?entrants[i]:null});
  return matches;
}
export function completeBracket(rounds){
  if(!rounds.length)return rounds;
  let size=rounds[0].length;
  for(let index=1;size>1;index++){
    size=Math.ceil(size/2);
    rounds[index]??=Array.from({length:size},()=>({a:null,b:null,winner:null}));
  }
  for(let index=1;index<rounds.length;index++)for(let matchIndex=0;matchIndex<rounds[index].length;matchIndex++){
    const match=rounds[index][matchIndex],left=rounds[index-1][matchIndex*2],right=rounds[index-1][matchIndex*2+1];
    match.a=left?.winner??null;match.b=right?.winner??null;
    if(right===undefined)match.winner=match.a;
    else if(match.winner!==match.a&&match.winner!==match.b)match.winner=null;
  }
  return rounds;
}
export function startBracket(total){
  if(total<2)return [];
  const slots=2**Math.ceil(Math.log2(total)),matchCount=slots/2,byes=slots-total,entrants=shuffle(Array.from({length:total},(_,i)=>i));
  const first=shuffle(Array.from({length:matchCount},(_,i)=>i<matchCount-byes
    ?{a:entrants[i*2],b:entrants[i*2+1],winner:null}
    :{a:entrants[(matchCount-byes)*2+i-(matchCount-byes)],b:null,winner:entrants[(matchCount-byes)*2+i-(matchCount-byes)]}));
  return completeBracket([first]);
}
export function advanceBracket(rounds,roundIndex,matchIndex,winner){
  const match=rounds[roundIndex]?.[matchIndex];
  if(!match||match.a===null||match.b===null||![match.a,match.b].includes(winner))return false;
  match.winner=winner;completeBracket(rounds);return true;
}
export function parseDelimited(text,delimiter=','){
  const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(ch==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++}else quoted=!quoted}
    else if(ch===delimiter&&!quoted){row.push(field);field=''}
    else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field=''}
    else field+=ch;
  }
  row.push(field);rows.push(row);
  return rows.filter(r=>r.some(x=>x.trim()));
}
export const parseCsv=text=>parseDelimited(text,',');
export function namesFromRows(rows){
  const first=rows.map(r=>String(r[0]??'').trim()).filter(Boolean);
  if(/^(name|names|姓名|名字|成員|學生姓名)$/i.test(first[0]||''))first.shift();
  return first;
}
export function makeRecordSet(table,hasHeader=true,locale='zh-Hant'){
  const nameLabel=locale==='en'?'Name':'姓名',columnLabel=i=>locale==='en'?`Column ${i}`:`欄位 ${i}`;
  const rows=table.filter(row=>row.some(value=>String(value??'').trim()));
  if(!rows.length)return {columns:[nameLabel],rows:[]};
  const width=Math.max(...rows.map(row=>row.length));
  if(width===1){const values=(hasHeader?rows.slice(1):rows).map(row=>String(row[0]??'').trim()).filter(Boolean);return {columns:[hasHeader?String(rows[0][0]??'').trim()||nameLabel:columnLabel(1)],rows:values.map(value=>[value])}}
  // A pasted header may have fewer delimiters than its data rows. Never let
  // that shorten the record width: the remaining fields still belong to rows.
  const rawHeaders=Array.from({length:width},(_,i)=>hasHeader?String(rows[0][i]??'').trim()||columnLabel(i+1):columnLabel(i+1));
  const columns=rawHeaders.map((header,i)=>rawHeaders.slice(0,i).includes(header)?`${header} ${i+1}`:header);
  return {columns,rows:(hasHeader?rows.slice(1):rows).map(row=>Array.from({length:columns.length},(_,i)=>String(row[i]??'').trim())).filter(row=>row.some(Boolean))};
}
export function parseEditorRecords(text,{hasHeader=false,defaultColumn='姓名',locale='zh-Hant',allowCsv=true}={}){
  const source=String(text??'').trim();
  if(!source)return {columns:[defaultColumn],rows:[]};
  const lines=source.split(/\r?\n/).filter(Boolean);
  const table=source.includes('\t')?parseDelimited(source,'\t'):allowCsv&&lines.some(line=>line.includes(','))?parseCsv(source):lines.map(value=>[value.trim()]);
  if(hasHeader)return makeRecordSet(table,true,locale);
  if(table.every(row=>row.length===1))return {columns:[defaultColumn],rows:table.map(row=>[String(row[0]??'').trim()]).filter(row=>row[0])};
  return makeRecordSet(table,false,locale);
}
export function serializeTsv(columns,rows){
  const quote=value=>{const s=String(value??'');return /[\t\r\n"]/.test(s)?`"${s.replaceAll('"','""')}"`:s};
  return [columns,...rows].map(row=>row.map(quote).join('\t')).join('\n');
}
export function sortRecordRows(rows,column,direction='asc',locale='zh-Hant'){
  const collator=new Intl.Collator(locale,{numeric:true,sensitivity:'base'});
  return [...rows].sort((left,right)=>{
    const a=String(left[column]??'').trim(),b=String(right[column]??'').trim();
    if(!a||!b)return !a&&!b?0:!a?1:-1;
    return collator.compare(a,b)*(direction==='desc'?-1:1);
  });
}
export function splitFirstSpaceColumn(data,locale='zh-Hant'){
  if(data.columns.length!==1)return null;
  const split=value=>String(value??'').trim().match(/^(\S+)\s+(.+)$/u);
  const rows=data.rows.map(row=>split(row[0]));
  if(rows.some(match=>!match))return null;
  const header=split(data.columns[0]);
  return {columns:header?[header[1],header[2]]:[data.columns[0],locale==='en'?'Column 2':'欄位 2'],rows:rows.map(match=>[match[1],match[2]])};
}
export function formatRecord(row,columns,visible){return visible.map(i=>row[i]).filter(Boolean).join(' · ')||'—'}
