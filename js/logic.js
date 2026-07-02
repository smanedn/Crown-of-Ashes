// ══ INIT GAME ══
function initGame(ci){
  if(typeof deleteSavedRun==='function')deleteSavedRun();
  charSel=ci??charSel;
  const ch=CHARS[charSel];
  const isCoop=ch.coop;
  const p1=mkPlayer(charSel,isCoop?-20:0,0);
  const p2=isCoop?mkPlayer(charSel,20,0):null;
  state={
    map:genMap(0),currentRoom:'0,0',charIdx:charSel,isCoop,
    p1,p2,
    bullets:[],eBullets:[],particles:[],
    shootCd1:0,shootCd2:0,
    transition:null,msg:null,floorIdx:0,
    showInv:false,invHover:null,invTarget:1,
    totalCoins:0,roomsVisited:0,time:0,
  };
  scene='game';
}

// ══ UPDATE ══
function update(dt){
  if(scene!=='game')return;
  state.time+=dt;
  const {p1,p2,isCoop}=state;
  // Cursed/doom drain
  [p1,p2].forEach(p=>{
    if(!p)return;
    if(p.fx.cursed)p.hp-=1.2*dt;
    if(p.fx.doomed&&Date.now()>p.fx.doomed)p.hp=0;
    // Blood ring drain
    if(p.fx.bloodring)p.hp-=2*dt;
    // Regen
    if(p.fx.regen)p.hp=Math.min(p.hp+1*dt,p.maxHp);
    // Wraith intangibility cycling
    if(p.fx.wraith){
      p.fx.wraithTimer=(p.fx.wraithTimer||0)+dt;
      if(!p.fx.wraithPhase&&p.fx.wraithTimer>=5){p.fx.wraithPhase=true;p.fx.wraithTimer=0;p.invincible=1;showMsg('Incorporeo!','#b8e');}
      if(p.fx.wraithPhase&&p.fx.wraithTimer>=1){p.fx.wraithPhase=false;p.fx.wraithTimer=0;}
    }
    // Void absorb timer
    if(p.fx.voidAbsorb){p.fx.voidTimer=(p.fx.voidTimer||0)+dt;}
    if(p.hp<0)p.hp=0;
  });
  if(p1.hp<=0&&(!isCoop||!p2||p2.hp<=0)){
    if(typeof recordRunAndClearSave==='function')recordRunAndClearSave();
    scene='gameover';
    return;
  }

  if(state.showInv){updateInvHover();return;}
  if(state.transition){updateTr(dt);return;}
  const room=state.map[state.currentRoom];

  updatePlayer(p1,dt,'p1',room);
  if(isCoop&&p2&&p2.hp>0)updatePlayer(p2,dt,'p2',room);

  // Magnet
  [p1,p2].forEach(p=>{if(!p||!p.fx.magnet)return;room.items.forEach(it=>{const a=Math.atan2(p.y-it.y,p.x-it.x);it.x+=Math.cos(a)*130*dt;it.y+=Math.sin(a)*130*dt;});});

  // Bullets
  state.bullets=state.bullets.filter(b=>{
    b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;
    // Wall bounce
    const bl=b.bounceLeft||0;
    if(bl>0){
      if(b.x<WALL+b.r){b.vx=Math.abs(b.vx);b.bounceLeft--;b.x=WALL+b.r+1;}
      else if(b.x>W-WALL-b.r){b.vx=-Math.abs(b.vx);b.bounceLeft--;b.x=W-WALL-b.r-1;}
      if(b.y<WALL+b.r){b.vy=Math.abs(b.vy);b.bounceLeft--;b.y=WALL+b.r+1;}
      else if(b.y>H-WALL-b.r){b.vy=-Math.abs(b.vy);b.bounceLeft--;b.y=H-WALL-b.r-1;}
    }
    if(b.life<=0)return false;
    if(!(b.bounceLeft>0)&&(b.x<WALL||b.x>W-WALL||b.y<WALL||b.y>H-WALL))return false;
    // Homing
    if(b.homing&&room.enemies.length){
      let cl=null,cd=9e9;room.enemies.forEach(e=>{const d=dist2(b.x,b.y,e.x,e.y);if(d<cd){cd=d;cl=e;}});
      if(cl){const a=Math.atan2(cl.y-b.y,cl.x-b.x);const sp=Math.hypot(b.vx,b.vy);b.vx=b.vx*0.88+Math.cos(a)*sp*0.12;b.vy=b.vy*0.88+Math.sin(a)*sp*0.12;}
    }
    // Aura
    if(b.aura)room.enemies.forEach(e=>{if(dist2(b.x,b.y,e.x,e.y)<30*30)e.hp-=state.p1.dmg*0.18*dt;});
    // Orbit bullets — just travel normally
    for(let i=room.enemies.length-1;i>=0;i--){
      const e=room.enemies[i];
      if(dist2(b.x,b.y,e.x,e.y)<(e.r+b.r)*(e.r+b.r)){
        // Berserk rage bonus
        let dmg=b.dmg+getBerserkDmg(state.p1);
        // Critical hit
        if(rollCrit(state.p1)){dmg=Math.round(dmg*2);floatText(b.x,b.y-10,'CRIT!','#ff0');}
        // Boss damage bonus
        if(e.isBoss&&state.p1.fx.bossDmg)dmg=Math.round(dmg*1.25);
        e.hp-=dmg;particle(b.x,b.y,b.color,4);
        if(b.freeze)e.frozen=Math.max(e.frozen||0,2.2);
        if(b.poison)e.poisoned=Math.max(e.poisoned||0,4);
        if(b.burn)  e.burning=Math.max(e.burning||0,3);
        if(b.explode)doExplode(b.x,b.y,room);
        if(b.splitOnHit&&!b._split){b._split=true;const a2=Math.atan2(b.vy,b.vx);const sp=Math.hypot(b.vx,b.vy)*0.7;[-0.5,0.5].forEach(off=>{state.bullets.push({...b,vx:Math.cos(a2+off)*sp,vy:Math.sin(a2+off)*sp,life:0.5,_split:true});});}
        if(e.hp<=0)killEnemy(room,i,e);
        if(!b.pierce)return false;
      }
    }
    return true;
  });

  // Enemies
  const activePlayers=[p1,isCoop&&p2&&p2.hp>0?p2:null].filter(Boolean);
  for(let i=room.enemies.length-1;i>=0;i--){
    const e=room.enemies[i];
    if(e.poisoned>0){e.poisoned-=dt;e.hp-=7*dt;}
    if(e.burning>0) {e.burning-=dt; e.hp-=9*dt;}
    if(e.hp<=0){killEnemy(room,i,e);continue;}
    if(e.frozen>0){e.frozen-=dt;continue;}
    // Find nearest target
    let target=activePlayers[0];
    if(activePlayers.length>1&&dist2(e.x,e.y,activePlayers[1].x,activePlayers[1].y)<dist2(e.x,e.y,activePlayers[0].x,activePlayers[0].y))target=activePlayers[1];
    if(e.isBoss&&e._def){
      e._def.upd(e,dt,state);
      e.x=clamp(e.x,WALL+e.r,W-WALL-e.r);e.y=clamp(e.y,WALL+e.r,H-WALL-e.r);
    } else {
      const a=Math.atan2(target.y-e.y,target.x-e.x),sp=e.spd*(e.poisoned>0?0.5:1);
      if(e.keep){const diff=Math.sqrt(dist2(e.x,e.y,target.x,target.y))-185;const s=diff>0?sp:-sp*0.6;e.x+=Math.cos(a)*s*dt;e.y+=Math.sin(a)*s*dt;}
      else{e.x+=Math.cos(a)*sp*dt;e.y+=Math.sin(a)*sp*dt;}
      e.x=clamp(e.x,WALL+e.r,W-WALL-e.r);e.y=clamp(e.y,WALL+e.r,H-WALL-e.r);
      if(e.shoot){e.sCd-=dt;if(e.sCd<=0){e.sCd=e.sI*(0.75+Math.random()*0.5);const a2=Math.atan2(target.y-e.y,target.x-e.x);state.eBullets.push({x:e.x,y:e.y,vx:Math.cos(a2)*270,vy:Math.sin(a2)*270,r:5,dmg:e.pDmg,life:1.5,color:e.pCol});}}
      // Healer: heal nearby allies
      if(ET[e.type]&&ET[e.type].isHealer){
        room.enemies.forEach(ally=>{if(ally!==e&&dist2(e.x,e.y,ally.x,ally.y)<120*120&&ally.hp<ally.maxHp){ally.hp=Math.min(ally.hp+15*dt,ally.maxHp);}});
      }
    }
    activePlayers.forEach(p=>{
      if(p.fx.fly||p.invincible>0||p.dashing>0)return;
      if(dist2(e.x,e.y,p.x,p.y)<(e.r+p.r-2)*(e.r+p.r-2)){
        if(!e.shoot||e.isBoss){
          const extra=(p.fx.wrath?1.35:1)*(CHARS[p.charIdx].id==='bulk'?0.8:1);
          hurtPlayer(p,(e.isBoss?15:8)*e.dmgM*extra);
          p.invincible=0.5;
        }
      }
    });
  }

  // eBullets
  state.eBullets=state.eBullets.filter(b=>{
    b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;
    if(b.life<=0||b.x<WALL||b.x>W-WALL||b.y<WALL||b.y>H-WALL)return false;
    // Void absorb: absorb 1 enemy bullet every 3s
    if(p1.fx.voidAbsorb&&p1.fx.voidTimer>=3&&dist2(b.x,b.y,p1.x,p1.y)<60*60){
      p1.fx.voidTimer=0;
      const a=Math.atan2(b.vy,b.vx);
      state.bullets.push({x:p1.x,y:p1.y,vx:Math.cos(a+Math.PI)*350,vy:Math.sin(a+Math.PI)*350,r:6,dmg:p1.dmg*1.5,life:1.5,color:'#88f'});
      floatText(p1.x,p1.y-15,'ASSORBI!','#448');
      return false;
    }
    let hit=false;
    activePlayers.forEach(p=>{
      if(hit||p.fx.fly||p.invincible>0||p.dashing>0)return;
      // Wraith phase: intangible to bullets
      if(p.fx.wraithPhase)return;
      // Reflect: 20% chance to deflect
      if(p.fx.reflect&&Math.random()<0.2&&dist2(b.x,b.y,p.x,p.y)<(p.r+b.r+8)*(p.r+b.r+8)){
        b.vx*=-1;b.vy*=-1;b.life=1.5;b.dmg=p.dmg;
        state.bullets.push({...b,color:'#aef'});
        hit=true;return;
      }
      if(dist2(b.x,b.y,p.x,p.y)<(p.r+b.r)*(p.r+b.r)){
        const extra=(p.fx.wrath?1.35:1)*(CHARS[p.charIdx].id==='bulk'?0.8:1);
        hurtPlayer(p,b.dmg*extra);hit=true;
      }
    });
    return!hit;
  });

  state.particles=state.particles.filter(pt=>{pt.x+=pt.vx*dt;pt.y+=pt.vy*dt;pt.vx*=0.88;pt.vy*=0.88;pt.life-=dt;return pt.life>0;});
  if(state.msg)state.msg.t-=dt;
}

function updatePlayer(p,dt,slot,room){
  if(p.dashCd>0)p.dashCd=Math.max(0,p.dashCd-dt);
  if(p.invincible>0)p.invincible=Math.max(0,p.invincible-dt);
  const inv=p.fx.inverted?-1:1;
  let dx=0,dy=0;
  if(slot==='p1'){if(keys['a']||keys['A'])dx-=inv;if(keys['d']||keys['D'])dx+=inv;if(keys['w']||keys['W'])dy-=inv;if(keys['s']||keys['S'])dy+=inv;}
  else{if(keys['ArrowLeft'])dx-=inv;if(keys['ArrowRight'])dx+=inv;if(keys['ArrowUp'])dy-=inv;if(keys['ArrowDown'])dy+=inv;}
  if(dx&&dy){dx*=0.707;dy*=0.707;}

  // FIX: clear dash velocity completely when dash ends
  if(p.dashing>0){
    p.dashing-=dt;
    const isGhost=CHARS[p.charIdx]?.id==='shade';
    if(isGhost){p.x+=p.dashVx*dt;p.y+=p.dashVy*dt;}
    else{p.x=clamp(p.x+p.dashVx*dt,WALL+p.r,W-WALL-p.r);p.y=clamp(p.y+p.dashVy*dt,WALL+p.r,H-WALL-p.r);}
    if(p.dashing<=0){
      p.dashing=0;
      p.dashVx=0;  // ← KEY FIX: zero velocity on end
      p.dashVy=0;  // ← KEY FIX: zero velocity on end
      p.dashCd=p.dashMaxCd;
      p.x=clamp(p.x,WALL+p.r,W-WALL-p.r);p.y=clamp(p.y,WALL+p.r,H-WALL-p.r);
      // Chrono: slow nearby enemies on dash end
      if(p.fx.chronoDash){
        const room2=state.map[state.currentRoom];
        room2.enemies.forEach(e=>{if(dist2(p.x,p.y,e.x,e.y)<140*140){e.frozen=Math.max(e.frozen||0,1.5);}});
        showMsg('Tempo rallentato!','#4df');
      }
      // Plague: poison cloud on dash end
      if(p.fx.plagueDash){
        const room2=state.map[state.currentRoom];
        room2.enemies.forEach(e=>{if(dist2(p.x,p.y,e.x,e.y)<100*100){e.poisoned=Math.max(e.poisoned||0,4);e.burning=Math.max(e.burning||0,3);}});
        for(let i=0;i<8;i++){const a=i/8*Math.PI*2;state.particles.push({x:p.x,y:p.y,vx:Math.cos(a)*80,vy:Math.sin(a)*80,life:0.6,color:'#6a4'});}
        showMsg('Nube tossica!','#6a4');
      }
    }
  } else {
    // Normal movement only when fully done dashing
    p.x=clamp(p.x+dx*p.spd*dt,WALL+p.r,W-WALL-p.r);
    p.y=clamp(p.y+dy*p.spd*dt,WALL+p.r,H-WALL-p.r);
  }

  // Doors
  if(room.cleared&&p.dashing<=0&&slot==='p1'){
    for(let d=0;d<4;d++){
      if(!room.doors[d])continue;
      const dp=DP[d];
      if(rectCircle(dp.x,dp.y,dp.w,dp.h,p.x,p.y,p.r)){
        const[gx,gy]=state.currentRoom.split(',').map(Number);
        startTr(`${gx+DIR[d].dx},${gy+DIR[d].dy}`,OPP[d]);return;
      }
    }
  }
  if(slot==='p1'&&room.trapdoor&&dist2(p.x,p.y,W/2,H/2)<(p.r+24)*(p.r+24))nextFloor();

  // Shop proximity
  if(room.type==='shop'&&room.shopItems&&slot==='p1')room.shopItems.forEach(it=>{it._near=!it.sold&&dist2(p.x,p.y,it.x,it.y)<(p.r+30)*(p.r+30);});

  // Item pickup
  for(let i=room.items.length-1;i>=0;i--){
    const it=room.items[i];
    if(dist2(p.x,p.y,it.x,it.y)<(p.r+it.r)*(p.r+it.r)){
      addItem(p,it.def);
      showMsg(`${RARITY[it.def.rar||'common'].label}: ${it.def.name} — ${it.def.desc}`,RARITY[it.def.rar||'common'].color);
      room.items.splice(i,1);
    }
  }

  // Shoot
  const cdKey=slot==='p1'?'shootCd1':'shootCd2';
  state[cdKey]-=dt;
  if(slot==='p1'){
    if(mouse.down&&state[cdKey]<=0&&p.dashing<=0){doShoot(p,mouse.x,mouse.y);state[cdKey]=p.fr;}
  } else if(state.isCoop){
    const r2=state.map[state.currentRoom];
    if(r2.enemies.length&&state[cdKey]<=0&&p.dashing<=0){
      let cl=r2.enemies[0];r2.enemies.forEach(e=>{if(dist2(p.x,p.y,e.x,e.y)<dist2(p.x,p.y,cl.x,cl.y))cl=e;});
      doShoot(p,cl.x,cl.y);state[cdKey]=p.fr;
    }
  }
}

function nextFloor(){
  state.floorIdx++;
  state.map=genMap(state.floorIdx);state.currentRoom='0,0';
  const fl=getFloor(state.floorIdx);
  [state.p1,state.p2].forEach(p=>{if(!p)return;p.x=W/2;p.y=H/2;p.hp=Math.min(p.hp+22,p.maxHp);});
  state.bullets=[];state.eBullets=[];state.particles=[];
  const isE=state.floorIdx>WIN_FLOOR;
  showMsg(isE?`∞ ${fl.name} — Piano ${state.floorIdx+1}`:`${fl.name} — Piano ${state.floorIdx+1}/${WIN_FLOOR+1}`,isE?'#c0f':'#4af');
  if(typeof saveCurrentRun==='function')saveCurrentRun(true,true);
}

function checkLvl(){
  const p=state.p1;const thresh=[0,8,20,36,56,80,108,142,182,230];
  const lvl=thresh.filter(t=>p.kills>=t).length;
  if(lvl>p.lvl){p.lvl=lvl;p.dmg+=4;p.maxHp+=12;p.hp=Math.min(p.hp+20,p.maxHp);showMsg(`LEVEL UP ${p.lvl}!`,'#ff0');}
}

function startTr(tk,fd){state.transition={toKey:tk,fromDir:fd,t:0,phase:'out'};}
function updateTr(dt){const tr=state.transition;tr.t+=dt*5;if(tr.phase==='out'&&tr.t>=1){enterRoom(tr.toKey,tr.fromDir);tr.t=0;tr.phase='in';}if(tr.phase==='in'&&tr.t>=1)state.transition=null;}
function updateInvHover(){state.invHover=null;const p=state.invTarget===2&&state.p2?state.p2:state.p1;const cols=6,cs=52,gx=198,gy=32;p.inv.forEach((en,i)=>{const co=i%cols,ro=Math.floor(i/cols);const ix=gx+6+co*cs,iy=gy+20+ro*cs-invScroll;if(mouse.x>=ix&&mouse.x<=ix+cs-4&&mouse.y>=iy&&mouse.y<=iy+cs-4)state.invHover=en;});}
