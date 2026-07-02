// ══ SAVE SYSTEM ══
const SAVE_KEY  = 'coa_run';
const SCORE_KEY = 'coa_scores';
const DEFAULT_SCORES = {bestFloor:0,bestKills:0,bestTime:0,totalRuns:0};

function getSaveScores(){
  try{
    const d=localStorage.getItem(SCORE_KEY);
    return d?{...DEFAULT_SCORES,...JSON.parse(d)}:{...DEFAULT_SCORES};
  }
  catch(e){ return {...DEFAULT_SCORES}; }
}

function saveBestScore(){
  if(!state||!state.p1)return;
  const sc=getSaveScores();
  sc.totalRuns=(sc.totalRuns||0)+1;
  const floorReached=(state.floorIdx||0)+1;
  if(floorReached>sc.bestFloor)sc.bestFloor=floorReached;
  if(state.p1.kills>sc.bestKills)sc.bestKills=state.p1.kills;
  if(state.time>sc.bestTime)sc.bestTime=state.time;
  try{ localStorage.setItem(SCORE_KEY,JSON.stringify(sc)); }catch(e){}
}
function recordRunAndClearSave(){
  saveBestScore();
  deleteSavedRun();
}

function _serP(p){
  if(!p)return null;
  return{
    charIdx:p.charIdx, hp:p.hp, maxHp:p.maxHp, dmg:p.dmg, spd:p.spd,
    fr:p.fr, coins:p.coins, kills:p.kills, lvl:p.lvl,
    barrier:p.barrier, bspd:p.bspd, bulletLife:p.bulletLife,
    bounces:p.bounces, fx:{...p.fx}, dashMaxCd:p.dashMaxCd,
    inv:p.inv.map(en=>({id:en.id,count:en.count})),
    lustKills:p.lustKills||0, graveExtra:p.graveExtra||0,
  };
}

function _deserP(data,ox=0,oy=0){
  if(!data)return null;
  const p=mkPlayer(data.charIdx,ox,oy);
  p.hp=data.hp; p.maxHp=data.maxHp; p.dmg=data.dmg; p.spd=data.spd;
  p.fr=data.fr; p.coins=data.coins; p.kills=data.kills; p.lvl=data.lvl;
  p.barrier=data.barrier; p.bspd=data.bspd;
  p.bulletLife=data.bulletLife; p.bounces=data.bounces;
  p.fx={...data.fx}; p.dashMaxCd=data.dashMaxCd;
  p.lustKills=data.lustKills||0; p.graveExtra=data.graveExtra||0;
  p.inv=[];
  (data.inv||[]).forEach(sv=>{ const def=ITEMS.find(i=>i.id===sv.id); if(def)p.inv.push({id:sv.id,count:sv.count,def}); });
  return p;
}

function saveCurrentRun(silent=false,force=false){
  if(!state||(!force&&(scene!=='game'&&scene!=='pause')))return false;
  try{
    const data={
      charIdx:state.charIdx, floorIdx:state.floorIdx, isCoop:state.isCoop,
      p1:_serP(state.p1), p2:_serP(state.p2),
      smallKeys:state.smallKeys||0, hasBigKey:state.hasBigKey||false,
      totalCoins:state.totalCoins, roomsVisited:state.roomsVisited,
      time:state.time, savedAt:Date.now(),
    };
    localStorage.setItem(SAVE_KEY,JSON.stringify(data));
    if(!silent)showMsg('Partita salvata! 💾','#4af');
    return true;
  }catch(e){ showMsg('Errore salvataggio!','#f44'); return false; }
}

function hasSavedRun(){
  try{return !!localStorage.getItem(SAVE_KEY);}
  catch(e){return false;}
}

function getSavedInfo(){
  try{
    const raw=localStorage.getItem(SAVE_KEY);
    if(!raw)return null;
    return JSON.parse(raw);
  }catch(e){return null;}
}

function loadSavedRun(){
  try{
    const raw=localStorage.getItem(SAVE_KEY);
    if(!raw)return false;
    const data=JSON.parse(raw);
    charSel=data.charIdx;
    const p1=_deserP(data.p1,data.isCoop?-20:0,0);
    const p2=data.isCoop?_deserP(data.p2,20,0):null;
    state={
      map:genMap(data.floorIdx), currentRoom:'0,0',
      charIdx:data.charIdx, isCoop:data.isCoop,
      p1,p2, bullets:[],eBullets:[],particles:[],
      shootCd1:0,shootCd2:0, transition:null,msg:null,
      floorIdx:data.floorIdx,
      showInv:false,invHover:null,invTarget:1,
      totalCoins:data.totalCoins||0, roomsVisited:data.roomsVisited||0,
      time:data.time||0,
      smallKeys:data.smallKeys||0, hasBigKey:data.hasBigKey||false,
      itemChoice:null,
    };
    invScroll=0;
    scene='game';
    const fl=getFloor(data.floorIdx);
    showMsg(`Partita caricata! ${fl.name} — Piano ${data.floorIdx+1}`,'#4af');
    return true;
  }catch(e){ console.error('Load error:',e); localStorage.removeItem(SAVE_KEY); return false; }
}

function deleteSavedRun(){
  localStorage.removeItem(SAVE_KEY);
}
