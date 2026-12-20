import test from 'node:test';
import assert from 'node:assert/strict';
import {SEAT_UNDO_LIMIT,captureSeatState,recordSeatState,restorePreviousSeatState} from '../src/seat-history.js';

test('seat undo restores the assignment and availability before several edits',()=>{
  const data={seatOverrides:{map:{2:false}},seatSessions:{classA:{map:{assignments:[{person:0,seat:0}],rule:'none'}},classB:{map:{assignments:[{person:0,seat:1}],rule:'none'}}},seatUndo:{}};
  recordSeatState(data,'map',captureSeatState(data,'map','none','none'));
  data.seatOverrides.map[0]=false;delete data.seatSessions.classA.map;delete data.seatSessions.classB.map;
  recordSeatState(data,'map',captureSeatState(data,'map','none','none'));
  data.seatOverrides.map[1]=false;
  restorePreviousSeatState(data,'map');
  assert.deepEqual(data.seatOverrides.map,{0:false,2:false});
  restorePreviousSeatState(data,'map');
  assert.deepEqual(data.seatOverrides.map,{2:false});
  assert.deepEqual(data.seatSessions.classA.map.assignments,[{person:0,seat:0}]);
  assert.deepEqual(data.seatSessions.classB.map.assignments,[{person:0,seat:1}]);
  assert.equal(restorePreviousSeatState(data,'map'),null);
});

test('seat undo is bounded and isolated by seat map',()=>{
  const data={seatOverrides:{},seatSessions:{},seatUndo:{}};
  for(let i=0;i<SEAT_UNDO_LIMIT+3;i++)recordSeatState(data,'one',{overrides:null,sessions:{},rule:String(i),keyRule:'none'});
  recordSeatState(data,'two',{overrides:null,sessions:{},rule:'four',keyRule:'none'});
  assert.equal(data.seatUndo.one.length,SEAT_UNDO_LIMIT);
  assert.equal(data.seatUndo.one[0].rule,'3');
  assert.equal(restorePreviousSeatState(data,'two').rule,'four');
  assert.equal(data.seatUndo.one.length,SEAT_UNDO_LIMIT);
});
