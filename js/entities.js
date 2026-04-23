// ══ MAKE PLAYER ══
function mkPlayer(ci,ox=0,oy=0){
  const ch=CHARS[ci];
  const p={
    x:W/2+ox,y:H/2+oy,r:12,
    spd:ch.stats.spd,hp:ch.stats.hp,maxHp:ch.stats.hp,
    dmg:ch.stats.dmg,kills:0,lvl:1,fr:ch.stats.fr,
    inv:[],coins:0,fx:{},barrier:0,
    dashCd:0,dashMaxCd:1.0,dashing:0,dashVx:0,dashVy:0,invincible:0,
    bspd:1.0,bulletLife:1.0,bounces:0,charIdx:ci,
    lustKills:0,graveExtra:0,
  };
  // Passives
  if(ch.id==='zara') p.fx.poison=true;
  if(ch.id==='rex')  p.fx.explode=true;
  if(ch.id==='echo') {p.fx.wallBounce=true;p.bounces=1;}
  if(ch.id==='finn') p.bounces=2;
  if(ch.id==='vael') p.fx.homing=true;
  if(ch.id==='torr') p.fx.split=true;
  if(ch.id==='omen') p.fx.aura=true;
  if(ch.id==='dust') {p.fx.poison=true;p.fx.burn=true;}
  if(ch.id==='grave'){p.hp=1; const hi=ITEMS.find(i=>i.id==='heart'); if(hi) hi.apply(p); }
  if(ch.id==='pyro') p.fx.burn=true;
  if(ch.id==='frost') p.fx.freeze=true;
  if(ch.id==='luna') p.fx.vampire=true;
  if(ch.id==='ninja') p.bulletLife=0.3;
  if(ch.id==='sniper') {p.bulletLife=2.5; p.bspd=2.0;}
  if(ch.id==='mech') p.fx.explode=true;
  if(ch.id==='sol') {p.fx.aura=true; p.barrier=1;}
  if(ch.id==='jester') {
    const pool=ITEMS.filter(it=>it.rar==='rare');
    if(pool.length) {
       const item = pool[Math.floor(Math.random()*pool.length)];
       p.inv.push({id:item.id,count:1,def:item}); item.apply(p);
    }
  }
  // ── NEW CHARACTER PASSIVES ──
  if(ch.id==='wraith') {p.fx.wraith=true; p.fx.wraithTimer=0; p.fx.wraithPhase=false;}
  if(ch.id==='alch') p.fx.doubleHeal=true;
  if(ch.id==='berserk') p.fx.berserk=true;
  if(ch.id==='summoner') {p.fx.summoner=true; p.fx.summonKills=0;}
  if(ch.id==='chrono') p.fx.chronoDash=true;
  if(ch.id==='plague') {p.fx.plagueDash=true; p.fx.poison=true;}
  if(ch.id==='mimic') {
    // Copy a random existing character's passive
    const others=CHARS.filter(c=>c.id!=='mimic'&&c.id!=='duo'&&c.passive!=='Nessuno');
    if(others.length){
      const pick=others[Math.floor(Math.random()*others.length)];
      p.fx.mimicSrc=pick.id;
      // Apply that character's passive
      if(pick.id==='zara') p.fx.poison=true;
      if(pick.id==='rex'||pick.id==='mech') p.fx.explode=true;
      if(pick.id==='vael') p.fx.homing=true;
      if(pick.id==='torr') p.fx.split=true;
      if(pick.id==='pyro') p.fx.burn=true;
      if(pick.id==='frost') p.fx.freeze=true;
      if(pick.id==='luna') p.fx.vampire=true;
      if(pick.id==='sol') {p.fx.aura=true; p.barrier=1;}
    }
  }
  if(ch.id==='gambler') p.fx.gambler=true;
  if(ch.id==='voidc') {p.fx.voidAbsorb=true; p.fx.voidTimer=0;}
  return p;
}

// ══ SPAWN ══
function spawnEnemies(isBoss){
  if(isBoss){
    const fl=getFloor(state.floorIdx),def=BDEFS[fl.bossId]||BDEFS.slime,lvl=state.floorIdx+1;
    const e={x:W/2,y:165,type:'boss',elite:false,r:def.r,
      hp:def.hpB+lvl*55,maxHp:def.hpB+lvl*55,spd:def.spdB+lvl*5,
      color:def.color,isBoss:true,dmgM:2.2,coinM:1,
      shoot:false,keep:false,sCd:0,sI:0,pDmg:0,pCol:'#fff',
      frozen:0,poisoned:0,burning:0,bossName:def.name,_def:def};
    def.init(e);return[e];
  }
  const fi=state.floorIdx;
  // Harder: more enemies per room, higher base stats
  const n=5+Math.min(fi,7)+Math.floor(Math.random()*3),list=[];
  const types=fi<2?['normal','fast']:fi<4?['normal','fast','tank','shooter']:fi<6?['normal','fast','tank','shooter','bomber']:['normal','fast','tank','shooter','bomber','healer','shield'];
  const Ws=types.map((t,i)=>({t,w:Math.max(1,5-i+Math.floor(fi/2))}));
  const tot=Ws.reduce((s,e)=>s+e.w,0);
  for(let i=0;i<n;i++){let r=Math.random()*tot,ch='normal';for(const w of Ws){r-=w.w;if(r<=0){ch=w.t;break;}}list.push(mkEnemy(ch,Math.random()<0.08+fi*0.025));}
  return list;
}

function mkEnemy(type,elite=false){
  const t=ET[type],fi=state.floorIdx;
  // Harder base values
  const bHp=38+fi*22,bSpd=78+fi*10;
  const ref=state.p1;
  let x,y,tries=0;
  do{x=WALL+40+Math.random()*(W-WALL*2-80);y=WALL+40+Math.random()*(H-WALL*2-80);tries++;}
  while(dist2(x,y,ref.x,ref.y)<155*155&&tries<30);
  return{x,y,type,elite,r:elite?t.r+5:t.r,
    hp:Math.round(bHp*t.hpM*(elite?2.6:1)),maxHp:Math.round(bHp*t.hpM*(elite?2.6:1)),
    spd:Math.round(bSpd*t.sM*(elite?1.3:1)),color:elite?'#f0a000':t.color,
    dmgM:t.dM*(elite?1.7:1),coinM:t.cM*(elite?3:1),isBoss:false,
    shoot:t.shoot,keep:t.keep,sCd:t.shoot?(t.si*Math.random()):0,
    sI:t.si||0,pDmg:t.pd||0,pCol:t.pc||'#fff',frozen:0,poisoned:0,burning:0};
}

// ══ ADD ITEM ══
function addItem(p,def){
  if(p.charIdx===1&&(def.id==='heart'||def.id==='pill'))p.hp=Math.min(p.hp+15,p.maxHp);
  // Alchemist: double healing items
  if(p.fx.doubleHeal&&(def.id==='heart'||def.id==='pill'||def.id==='heart2'||def.id==='potion'||def.id==='holyampoule'||def.id==='vial')){
    def.apply(p); // apply twice
  }
  // Gambler: 50/50 double or nothing
  if(p.fx.gambler){
    if(Math.random()<0.5){def.apply(p);showMsg('DOPPIO!','#ff0');} else {showMsg('NULLA!','#c00');return;}
  }
  const ex=p.inv.find(e=>e.id===def.id&&def.stack);
  if(ex){ex.count++;def.apply(p);}
  else{p.inv.push({id:def.id,count:1,def});def.apply(p);}
}

function hurtPlayer(p,dmg){
  if(p.barrier>0){p.barrier--;showMsg('Barriera spezzata!','#88f');p.invincible=0.6;return;}
  // Grave passive: gain dmg from damage received
  if(CHARS[p.charIdx].id==='grave'){p.graveExtra=(p.graveExtra||0)+dmg*0.3;if(p.graveExtra>1){p.dmg+=Math.floor(p.graveExtra);p.graveExtra-=Math.floor(p.graveExtra);}}
  p.hp-=dmg;p.invincible=Math.max(p.invincible,0.1);
  if(p.hp<=0){
    if(p.fx.ankh&&p.fx.ankh>0){p.hp=Math.floor(p.maxHp*0.5);p.fx.ankh--;showMsg('Respawn!','#ff0');p.invincible=2;return;}
    p.hp=0;
  }
}

function doShoot(p,tx,ty){
  const a=Math.atan2(ty-p.y,tx-p.x);
  const bspd=445*(p.bspd||1),blife=1.1*(p.bulletLife||1);
  const ch=CHARS[p.charIdx];
  const col=p.fx.explode?'#f90':p.fx.freeze?'#8ff':p.fx.poison?'#6f4':p.fx.burn?'#f84':'#ffe066';
  const bfx={freeze:p.fx.freeze,poison:p.fx.poison,explode:p.fx.explode,burn:p.fx.burn,
    pierce:ch.shoot==='pierce',homing:p.fx.homing||ch.shoot==='homing',
    aura:p.fx.aura,bounceLeft:p.bounces||0,splitOnHit:ch.id==='torr'};
  const mk=(an,dmg=p.dmg)=>({x:p.x,y:p.y,vx:Math.cos(an)*bspd,vy:Math.sin(an)*bspd,r:5,dmg,life:blife,color:col,...bfx});
  if(ch.shoot==='fan'){[a-0.3,a,a+0.3].forEach(an=>state.bullets.push(mk(an,p.dmg*0.8)));}
  else if(ch.shoot==='bounce'){const b=mk(a);b.bounceLeft=(p.bounces||0)+2;state.bullets.push(b);}
  else if(ch.shoot==='triple'){[-0.2,0,0.2].forEach(off=>state.bullets.push(mk(a+off,p.dmg*0.9)));}
  else if(ch.shoot==='twin'){state.bullets.push(mk(a,p.dmg*0.55));state.bullets.push(mk(a+Math.PI,p.dmg*0.55));}
  else if(ch.shoot==='orbit'){
    // bullet appears offset, travels toward target
    const offset=Math.PI/2;state.bullets.push(mk(a));
    setTimeout(()=>{if(state&&state.bullets.length<300)state.bullets.push(mk(a+0.3));},120);
  }
  else{state.bullets.push(mk(a));}
  if(p.fx.double)state.bullets.push(mk(a+0.18));
  if(p.fx.fanShot&&ch.shoot!=='fan'){[a-0.3,a+0.3].forEach(an=>state.bullets.push(mk(an)));}
  if(p.fx.split){setTimeout(()=>{if(state&&state.bullets){[a-0.45,a+0.45].forEach(an=>state.bullets.push(mk(an)));}},160);}
}

function tryDash(slot){
  const p=slot==='p1'?state.p1:state.p2;
  if(!p||p.dashCd>0||p.dashing>0)return;
  const inv=p.fx.inverted?-1:1;
  let dx=0,dy=0;
  if(slot==='p1'){if(keys['a']||keys['A'])dx-=inv;if(keys['d']||keys['D'])dx+=inv;if(keys['w']||keys['W'])dy-=inv;if(keys['s']||keys['S'])dy+=inv;}
  else{if(keys['ArrowLeft'])dx-=inv;if(keys['ArrowRight'])dx+=inv;if(keys['ArrowUp'])dy-=inv;if(keys['ArrowDown'])dy+=inv;}
  if(!dx&&!dy){const a=slot==='p1'?Math.atan2(mouse.y-p.y,mouse.x-p.x):0;dx=Math.cos(a);dy=Math.sin(a);}
  if(dx&&dy){dx*=0.707;dy*=0.707;}
  p.dashVx=dx*505;p.dashVy=dy*505;p.dashing=0.16;p.invincible=0.2;
  // Nyx: invisibility during dash
  if(CHARS[p.charIdx].id==='nyx')p.invincible=0.5;
  for(let i=0;i<5;i++){const a=Math.random()*Math.PI*2;state.particles.push({x:p.x,y:p.y,vx:Math.cos(a)*50,vy:Math.sin(a)*50,life:0.3,color:CHARS[p.charIdx].color});}
}

function doExplode(x,y,room){
  for(let i=room.enemies.length-1;i>=0;i--){const e=room.enemies[i];if(dist2(x,y,e.x,e.y)<75*75){e.hp-=state.p1.dmg*0.72;particle(e.x,e.y,'#f80',4);}}
  for(let i=0;i<10;i++){const a=i/10*Math.PI*2;state.particles.push({x,y,vx:Math.cos(a)*115,vy:Math.sin(a)*115,life:0.5,color:'#f80'});}
}

function killEnemy(room,i,e){
  if(!room.enemies[i]||room.enemies[i]!==e)return;
  particle(e.x,e.y,e.color,e.isBoss?22:e.elite?14:8);
  const coins=Math.round((e.isBoss?28+state.floorIdx*7:Math.floor(Math.random()*4)+1)*e.coinM);
  state.p1.coins+=coins;state.totalCoins+=coins;
  floatText(e.x,e.y,`+${coins}`,'#ffd700');
  [state.p1,state.p2].forEach(p=>{if(!p||p.hp<=0)return;if(p.fx.vampire){p.hp=Math.min(p.hp+3,p.maxHp);floatText(e.x,e.y-14,'+3hp','#e44');}if(p.fx.lust&&p.lustKills<20){p.spd+=5;p.lustKills++;floatText(e.x,e.y-22,'+vel','#f8a');}});
  // Summoner: track kills for ally spawning
  if(state.p1.fx.summoner){state.p1.fx.summonKills=(state.p1.fx.summonKills||0)+1;if(state.p1.fx.summonKills>=10){state.p1.fx.summonKills=0;bSpawn(state,state.p1.x+(Math.random()-0.5)*60,state.p1.y+(Math.random()-0.5)*60,'#8f8',60,100);showMsg('Alleato evocato!','#8a8');}}
  const dr=e.isBoss?1:e.elite?0.68:0.24;
  if(Math.random()<dr){const rar=e.isBoss?'legendary':rollRarity(e.elite?0.35:0);const pool=ITEMS.filter(it=>it.rar===rar);if(pool.length)room.items.push({x:e.x,y:e.y,r:13,def:pool[Math.floor(Math.random()*pool.length)]});}
  room.enemies.splice(i,1);state.p1.kills++;
  if(room.enemies.length===0){
    room.cleared=true;
    // Room clear bonus coins
    const bonus=2+Math.floor(state.floorIdx*0.8)+Math.floor(Math.random()*3);
    state.p1.coins+=bonus;state.totalCoins+=bonus;
    if(room.type==='boss'){
      room.trapdoor=true;
      if(state.floorIdx>=WIN_FLOOR){scene='endlesschoice';return;}
      showMsg(`${e.bossName||'Boss'} sconfitto! +${bonus}💰`,'#ff0');
    } else showMsg(`Stanza liberata! +${bonus}💰`,'#4f4');
  }
  checkLvl();
}

// ── BERSERK RAGE: computes bonus dmg based on missing HP ──
function getBerserkDmg(p){
  if(!p.fx.berserk)return 0;
  const missingRatio=1-(p.hp/p.maxHp);
  return Math.round(p.dmg*missingRatio*0.5); // up to +50% dmg at 1 HP
}

// ── CRITICAL HIT CHECK ──
function rollCrit(p){
  const chance=p.fx.crit||0.05; // 5% base
  return Math.random()<chance;
}
