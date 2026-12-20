export const SEAT_UNDO_LIMIT=10;

export function captureSeatState(data,seatId,rule,keyRule){
  const sessions={};
  for(const [personId,bySeat] of Object.entries(data.seatSessions||{})){
    if(Object.hasOwn(bySeat||{},seatId))sessions[personId]=structuredClone(bySeat[seatId]);
  }
  return {
    overrides:Object.hasOwn(data.seatOverrides||{},seatId)?structuredClone(data.seatOverrides[seatId]):null,
    sessions,rule,keyRule
  };
}

export function recordSeatState(data,seatId,snapshot){
  data.seatUndo??={};
  const history=data.seatUndo[seatId]??=[];
  history.push(snapshot);
  if(history.length>SEAT_UNDO_LIMIT)history.splice(0,history.length-SEAT_UNDO_LIMIT);
  return history.length;
}

export function restorePreviousSeatState(data,seatId){
  const snapshot=data.seatUndo?.[seatId]?.pop();
  if(!snapshot)return null;
  if(snapshot.overrides===null)delete data.seatOverrides[seatId];
  else data.seatOverrides[seatId]=structuredClone(snapshot.overrides);
  for(const sessions of Object.values(data.seatSessions||{}))delete sessions[seatId];
  for(const [personId,session] of Object.entries(snapshot.sessions||{})){
    data.seatSessions[personId]??={};data.seatSessions[personId][seatId]=structuredClone(session);
  }
  return snapshot;
}
