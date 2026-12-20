import test from 'node:test';
import assert from 'node:assert/strict';
import {shuffle,makeGroups,planTeamMatches,makeTeamMatches,assignRoles,makeReviewCircuit,drawIdeaPair,makeBingoCard,fairTurnIndex,makeMixerRounds,seatAvailable,makeSeatGrid,seatNeighborIndices,chooseSeparatedSeats,assignSeats,assignSeatsByKey,extractGroupKey,seatGridRows,validSeatAssignments,moveSeatAssignment,startBracket,makeBracketRound,completeBracket,advanceBracket,parseCsv,parseDelimited,namesFromRows,parseNames,makeRecordSet,parseEditorRecords,serializeTsv,sortRecordRows,splitFirstSpaceColumn,formatRecord} from '../src/core.js';

test('shuffling preserves all entries, including duplicate names',()=>{
  const input=['甲','甲','乙','丙'];
  for(let i=0;i<30;i++)assert.deepEqual(shuffle(input).sort(),[...input].sort());
});
test('groups preserve members and differ by at most one',()=>{
  const input=Array.from({length:23},(_,i)=>`成員 ${i}`);
  for(const [method,n,expected] of [['count',6,6],['size',4,6]]){
    const groups=makeGroups(input,method,n);
    assert.equal(groups.length,expected);
    assert.deepEqual(groups.flat().sort(),[...input].sort());
    assert.ok(Math.max(...groups.map(g=>g.length))-Math.min(...groups.map(g=>g.length))<=1);
  }
});
test('team matching keeps whole rows and never leaves one team alone',()=>{
  const teams=Array.from({length:5},(_,i)=>[String(i+1),`第 ${i+1} 組`,String(i+3)]);
  for(const [method,number] of [['size',2],['count',3]]){
    const matches=makeTeamMatches(teams,method,number);
    assert.equal(matches.length,2);
    assert.deepEqual(matches.map(match=>match.length).sort(),[2,3]);
    assert.deepEqual(matches.flat().sort((a,b)=>a[0]-b[0]),teams);
  }
  assert.deepEqual(planTeamMatches(8,'size',3).sizes,[3,3,2]);
  assert.deepEqual(makeTeamMatches([teams[0]],'size',2),[]);
});
test('role assignments keep each role unique and rotate on a second draw',()=>{
  const people=['甲','乙','丙','丁'].map(name=>[name]),roles=['主持','記錄','報告'].map(name=>[name]);
  const first=assignRoles(people,roles),second=assignRoles(people,roles,first);
  assert.equal(first.length,3);
  assert.equal(new Set(first.map(item=>item.target[0])).size,3);
  assert.equal(new Set(first.map(item=>item.role[0])).size,3);
  assert.equal(second.filter(item=>first.some(old=>old.target[0]===item.target[0]&&old.role[0]===item.role[0])).length,0);
});
test('review circuit assigns each team a different reviewer in each round',()=>{
  const teams=Array.from({length:5},(_,i)=>[String(i+1),`第 ${i+1} 組`]);
  const circuit=makeReviewCircuit(teams,9);
  assert.equal(circuit.length,4);
  for(const round of circuit){
    assert.equal(round.length,5);
    assert.ok(round.every(({reviewer,subject})=>reviewer!==subject));
    assert.deepEqual(round.map(pair=>pair.reviewer).sort((a,b)=>a[0]-b[0]),teams);
  }
  for(const team of teams){
    const subjects=circuit.flat().filter(pair=>pair.reviewer===team).map(pair=>pair.subject);
    assert.equal(new Set(subjects).size,4);
  }
});
test('idea mixer uses every pair once and skips self-pairs for one deck',()=>{
  const rows=['A','B','C'].map(value=>[value]),used=[];
  for(let i=0;i<6;i++){const pair=drawIdeaPair(rows,rows,used,true);assert.ok(pair);assert.notEqual(pair[0],pair[1]);used.push(pair)}
  assert.equal(new Set(used.map(pair=>pair.join(':'))).size,6);
  assert.equal(drawIdeaPair(rows,rows,used,true),null);
});
test('bingo cards have unique complete grids at supported sizes',()=>{
  const prompts=Array.from({length:25},(_,i)=>[String(i)]);
  for(const size of [3,4,5]){const card=makeBingoCard(prompts,size);assert.equal(card.length,size*size);assert.equal(new Set(card).size,size*size)}
  assert.deepEqual(makeBingoCard(prompts.slice(0,8),3),[]);
  assert.deepEqual(makeBingoCard([...prompts.slice(0,8),prompts[0]],3),[]);
  assert.deepEqual(makeBingoCard(prompts,6),[]);
});
test('fair turns balance selection counts and avoid an immediate repeat when tied',()=>{
  const history=[];
  for(let i=0;i<12;i++){const next=fairTurnIndex(3,history);assert.ok(next>=0&&next<3);if(i>0&&i%3!==0)assert.notEqual(next,history.at(-1));history.push(next)}
  assert.deepEqual([0,1,2].map(i=>history.filter(value=>value===i).length),[4,4,4]);
  assert.equal(fairTurnIndex(0,history),-1);
});
test('mixer rounds keep everyone at one table and avoid prior partners when possible',()=>{
  const prior=[[[0,1],[2,3]]],rounds=makeMixerRounds(4,2,2,prior);
  assert.equal(rounds.length,2);
  for(const round of rounds){assert.deepEqual(round.map(group=>group.length),[2,2]);assert.deepEqual(round.flat().sort((a,b)=>a-b),[0,1,2,3])}
  const pairs=[...prior,...rounds].flatMap(round=>round.map(group=>group.slice().sort((a,b)=>a-b).join(':')));
  assert.equal(new Set(pairs).size,6);
});
test('seat shuffle respects availability and accounts for people without seats',()=>{
  assert.deepEqual(makeSeatGrid(2,3),[['A1'],['A2'],['A3'],['B1'],['B2'],['B3']]);
  assert.deepEqual(makeSeatGrid(0,3),[]);
  assert.deepEqual(makeSeatGrid(2,17),[]);
  assert.equal(seatAvailable(['A1','不可用'],['座位','狀態']),false);
  assert.equal(seatAvailable(['A2','可用'],['座位','狀態']),true);
  assert.equal(seatAvailable(['B1','blocked'],['Seat','Status']),false);
  const result=assignSeats(5,[0,2,4]);
  assert.equal(result.assignments.length,3);
  assert.equal(result.unseated.length,2);
  assert.deepEqual([...result.assignments.map(item=>item.person),...result.unseated].sort((a,b)=>a-b),[0,1,2,3,4]);
  assert.deepEqual(result.assignments.map(item=>item.seat).sort((a,b)=>a-b),[0,2,4]);
});
test('manual seat moves preserve occupants and reject impossible spacing',()=>{
  const original=[{person:0,seat:0},{person:1,seat:2}],available=[0,1,2];
  assert.equal(moveSeatAssignment(original,0,1,available,3,3,'horizontal'),null);
  assert.deepEqual(original,[{person:0,seat:0},{person:1,seat:2}]);
  const swapped=moveSeatAssignment(original,0,2,available,3,3,'horizontal');
  assert.deepEqual(new Map(swapped.map(({person,seat})=>[person,seat])),new Map([[0,2],[1,0]]));
  assert.ok(validSeatAssignments(swapped,available,3,3,'horizontal'));
  assert.equal(moveSeatAssignment(original,0,1,[0,2],3,3,'none'),null);
});
test('manual seat moves honor grouping and retain the seated count',()=>{
  const original=[{person:0,seat:0},{person:1,seat:1},{person:2,seat:3}];
  const available=[0,1,2,3],keys=['A','B','A'];
  const moved=moveSeatAssignment(original,0,2,available,2,4,'none','horizontal',keys);
  assert.ok(moved);
  assert.equal(moved.length,original.length);
  assert.equal(moved.find(item=>item.person===0).seat,2);
  assert.ok(validSeatAssignments(moved,available,2,4,'none','horizontal',keys));
  assert.equal(moveSeatAssignment(original,0,2,[0,1,3],2,4,'none','horizontal',keys),null);
});
test('seat spacing rules keep neighboring seats empty and report overflow',()=>{
  const available=Array.from({length:9},(_,i)=>i);
  for(const [rule,count] of [['none',9],['horizontal',6],['vertical',6],['rowGap',6],['columnGap',6],['four',5],['eight',4]]){
    const chosen=chooseSeparatedSeats(available,3,9,rule);
    assert.equal(chosen.length,count,rule);
    const occupied=new Set(chosen);
    for(const seat of chosen)for(const neighbor of seatNeighborIndices(seat,3,9,rule))assert.ok(!occupied.has(neighbor),`${rule}: ${seat} touches ${neighbor}`);
    const assignment=assignSeats(9,chosen);
    assert.equal(assignment.assignments.length,count);
    assert.equal(assignment.unseated.length,9-count);
  }
  assert.deepEqual(seatNeighborIndices(2,3,9,'horizontal'),[1]);
  assert.deepEqual(seatNeighborIndices(4,3,9,'rowGap'),[0,1,2,6,7,8]);
  const blocked=chooseSeparatedSeats([0,1,2,3,5,6,7,8],3,9,'eight');
  assert.ok(!blocked.includes(4));
});
test('seat grid CSV keeps each person in the physical cell without seat metadata',()=>{
  const grid=seatGridRows([['A1'],['A2'],['B1'],['B2'],['C1']],2,[{seat:0,person:0},{seat:3,person:1}],[['李同學'],['王同學']],row=>row[0]);
  assert.deepEqual(grid,[['李同學',''],['','王同學'],['','']]);
});
test('grouping key extracts one-based character ranges and seats different keys apart',()=>{
  const config={enabled:true,column:0,start:2,end:3};
  assert.equal(extractGroupKey(['B144001','林同學'],config),'14');
  assert.equal(extractGroupKey(['B1','林同學'],config),'');
  const keys=['A','A','B','B'];
  const result=assignSeatsByKey(keys,[0,1,2,3],2,4,'four');
  assert.equal(result.assignments.length,4);
  const bySeat=new Map(result.assignments.map(({person,seat})=>[seat,keys[person]]));
  for(const [seat,key] of bySeat)for(const neighbor of seatNeighborIndices(seat,2,4,'four'))assert.notEqual(bySeat.get(neighbor),key);
  assert.equal(assignSeatsByKey([...Array(40).fill('A'),...Array(40).fill('B')],Array.from({length:80},(_,index)=>index),10,80,'four').assignments.length,80);
  const overflow=assignSeatsByKey(['A','A','A','A'],[0,1,2,3],2,4,'four');
  assert.equal(overflow.assignments.length+overflow.unseated.length,4);
  for(const {seat} of overflow.assignments)for(const neighbor of seatNeighborIndices(seat,2,4,'four'))assert.ok(!overflow.assignments.some(item=>item.seat===neighbor));
  const bands=assignSeatsByKey(['A','A','A','B','B','B'],[0,1,2,3,4,5],3,6,'columnBands');
  const bandKeys=new Map(bands.assignments.map(({person,seat})=>[seat,person<3?'A':'B']));
  for(let column=0;column<3;column++)assert.ok(new Set([bandKeys.get(column),bandKeys.get(column+3)].filter(Boolean)).size<=1);
  for(let column=0;column<2;column++)if(bandKeys.get(column)&&bandKeys.get(column+1))assert.notEqual(bandKeys.get(column),bandKeys.get(column+1));
});
test('bracket prebuilds every round and advances winners as soon as each match ends',()=>{
  const rounds=startBracket(5);
  assert.deepEqual(rounds.map(round=>round.length),[4,2,1]);
  assert.deepEqual(rounds[0].flatMap(match=>[match.a,match.b].filter(value=>value!==null)).sort((a,b)=>a-b),[0,1,2,3,4]);
  assert.equal(rounds[0].filter(match=>match.b===null&&match.winner===match.a).length,3);
  const played=rounds[0].findIndex(match=>match.b!==null),first=rounds[0][played];
  assert.equal(advanceBracket(rounds,0,played,first.a),true);
  assert.equal(rounds[1][Math.floor(played/2)][played%2?'b':'a'],first.a);
  const other=rounds[0].findIndex((match,index)=>index!==played&&match.winner!==null&&Math.floor(index/2)===Math.floor(played/2));
  if(other>=0){
    const next=rounds[1][Math.floor(played/2)];
    assert.equal(advanceBracket(rounds,1,Math.floor(played/2),first.a),true);
    assert.equal(rounds[2][0][Math.floor(played/2)?'b':'a'],first.a);
    assert.equal(advanceBracket(rounds,0,played,first.b),true);
    assert.equal(next.winner,null);
  }
  assert.deepEqual(makeBracketRound([2,4,1]),[{a:2,b:4,winner:null},{a:1,b:null,winner:1}]);
});
test('complete bracket reaches a champion and existing partial rounds remain usable',()=>{
  const rounds=startBracket(8);
  for(let roundIndex=0;roundIndex<rounds.length;roundIndex++)for(let matchIndex=0;matchIndex<rounds[roundIndex].length;matchIndex++){
    const match=rounds[roundIndex][matchIndex];
    assert.equal(advanceBracket(rounds,roundIndex,matchIndex,match.a),true);
  }
  assert.notEqual(rounds.at(-1)[0].winner,null);
  const legacy=[makeBracketRound([0,1,2,3,4])];
  assert.deepEqual(completeBracket(legacy).map(round=>round.length),[3,2,1]);
  assert.equal(legacy[1][1].winner,4);
});
test('CSV import handles quoted commas and a name header',()=>{
  const rows=parseCsv('姓名,組別\r\n"王,小明",A\r\n陳小華,B\r\n');
  assert.deepEqual(namesFromRows(rows),['王,小明','陳小華']);
  assert.deepEqual(parseNames('甲，乙\n丙'),['甲','乙','丙']);
});
test('multi-column records remain intact through parsing and grouping',()=>{
  const table=parseCsv('學號,姓名,備註\n001,王小明,甲組\n002,王小明,乙組');
  const data=makeRecordSet(table);
  assert.deepEqual(data.columns,['學號','姓名','備註']);
  assert.deepEqual(data.rows,[['001','王小明','甲組'],['002','王小明','乙組']]);
  assert.equal(formatRecord(data.rows[0],data.columns,[1]),'王小明');
  assert.equal(formatRecord(['003','','備註'],data.columns,[1]),'—');
  assert.deepEqual(makeGroups(data.rows,'count',2).flat().sort((a,b)=>a[0].localeCompare(b[0])),data.rows);
  assert.deepEqual(makeRecordSet(parseDelimited(serializeTsv(data.columns,data.rows),'\t')),data);
});
test('import header choice preserves or removes the first row as requested',()=>{
  const table=parseCsv('001,王小明\n002,陳小華');
  assert.deepEqual(makeRecordSet(table,false),{columns:['欄位 1','欄位 2'],rows:[['001','王小明'],['002','陳小華']]});
  assert.deepEqual(makeRecordSet(parseCsv('姓名\n王小明\n陳小華'),true),{columns:['姓名'],rows:[['王小明'],['陳小華']]});
  assert.deepEqual(makeRecordSet(parseCsv('王小明\n陳小華'),false),{columns:['欄位 1'],rows:[['王小明'],['陳小華']]});
});
test('a header typed with spaces cannot truncate later tab or CSV fields',()=>{
  const rows=[['工商管理學系','B1343031','林士琳'],['資訊管理學系','B1227240','李嘉軒']];
  const imported=makeRecordSet(rows,false);
  assert.deepEqual(imported.rows,rows);
  const tabText=`學系 學號 姓名\n${rows.map(row=>row.join('\t')).join('\n')}`;
  const tabResult=parseEditorRecords(tabText,{hasHeader:true});
  assert.equal(tabResult.columns.length,3);
  assert.deepEqual(tabResult.rows,rows);
  assert.deepEqual(parseEditorRecords(serializeTsv(tabResult.columns,tabResult.rows),{hasHeader:true}),tabResult);
  const csvResult=parseEditorRecords(`學系 學號 姓名\n${rows.map(row=>row.join(',')).join('\n')}`,{hasHeader:true});
  assert.deepEqual(csvResult.rows,rows);
  assert.deepEqual(makeRecordSet([['學系'],...rows],true).rows,rows);
});
test('sorting a roster moves complete records and leaves blank cells last',()=>{
  const rows=[['系所','B10','甲'],['系所','B2','乙'],['系所','','丙']];
  assert.deepEqual(sortRecordRows(rows,1,'asc').map(row=>row[2]),['乙','甲','丙']);
  assert.deepEqual(sortRecordRows(rows,1,'desc').map(row=>row[2]),['甲','乙','丙']);
  assert.deepEqual(rows[0],['系所','B10','甲']);
});
test('editor recognizes newly added headers and columns without losing rows',()=>{
  const single=parseEditorRecords('王小明\n陳小華',{defaultColumn:'姓名'});
  assert.deepEqual(single,{columns:['姓名'],rows:[['王小明'],['陳小華']]});
  assert.deepEqual(parseEditorRecords('姓名\n王小明\n陳小華',{hasHeader:true}),single);
  const expanded=parseEditorRecords('學號\t姓名\t系所\t年級\t備註\nB144001\t王小明\t資管\t一\tA\nM154002\t陳小華\t企管\t二\tB',{hasHeader:true});
  assert.deepEqual(expanded.columns,['學號','姓名','系所','年級','備註']);
  assert.equal(expanded.rows.length,2);
  assert.equal(expanded.rows[1][2],'企管');
  const noHeader=parseEditorRecords('B144001,王小明\nM154002,陳小華',{hasHeader:false});
  assert.deepEqual(noHeader.columns,['欄位 1','欄位 2']);
  assert.equal(noHeader.rows.length,2);
});
test('explicit first-space split keeps spaces inside names',()=>{
  const text='學號 姓名\nB1329069 BLAUTH LUKAS\nM1429039 Anuthida Wuthiphit';
  const parsed=parseEditorRecords(text,{hasHeader:true});
  const split=splitFirstSpaceColumn(parsed);
  assert.deepEqual(split.columns,['學號','姓名']);
  assert.deepEqual(split.rows,[['B1329069','BLAUTH LUKAS'],['M1429039','Anuthida Wuthiphit']]);
  assert.equal(splitFirstSpaceColumn({columns:['姓名'],rows:[['無空格']]}),null);
});
