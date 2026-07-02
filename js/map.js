// ══ MAP GEN — Zelda: A Link to the Past style ══

// BFS path between two room keys (traverses open/locked/biglock doors)
function bfsPath(rooms, start, end){
  const vis={[start]:null}, queue=[start];
  while(queue.length){
    const curr=queue.shift();
    if(curr===end)break;
    const[x,y]=curr.split(',').map(Number);
    for(let d=0;d<4;d++){
      if(!rooms[curr].doors[d])continue;
      const nk=`${x+DIR[d].dx},${y+DIR[d].dy}`;
      if(rooms[nk]&&!(nk in vis)){vis[nk]=curr;queue.push(nk);}
    }
  }
  if(!(end in vis))return null;
  const path=[];let curr=end;
  while(curr!==null){path.unshift(curr);curr=vis[curr];}
  return path;
}

function shuffle(arr){for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]];}return arr;}

function genMap(fi){
  const rooms={},queue=[{gx:0,gy:0}];
  rooms['0,0']=mkRoom(0,0,'start');
  const target=14+Math.min(fi,8)+Math.floor(Math.random()*4);
  let safe=0;
  while(Object.keys(rooms).length<target&&safe++<1200){
    const src=queue[Math.floor(Math.random()*queue.length)];
    const d=Math.floor(Math.random()*4);
    const nx=src.gx+DIR[d].dx,ny=src.gy+DIR[d].dy,k=`${nx},${ny}`;
    if(!rooms[k]){
      rooms[k]=mkRoom(nx,ny,'normal');
      rooms[`${src.gx},${src.gy}`].doors[d]='open';
      rooms[k].doors[OPP[d]]='open';
      queue.push({gx:nx,gy:ny});
    }
  }

  // Find boss room: farthest manhattan distance from start
  let bk='0,0',md=0;
  for(const k in rooms){const[x,y]=k.split(',').map(Number);const d=Math.abs(x)+Math.abs(y);if(d>md){md=d;bk=k;}}
  rooms[bk].type='boss';

  // BFS path start → boss
  const bossPath=bfsPath(rooms,'0,0',bk);

  // Dead ends (1 door, not start, not boss)
  const dead=Object.keys(rooms).filter(k=>k!=='0,0'&&rooms[k].type!=='boss'&&rooms[k].doors.filter(Boolean).length===1);
  shuffle(dead);

  // Assign special room types to dead ends
  let di=0;
  const assign=(type)=>{if(di<dead.length){rooms[dead[di]].type=type;di++;}};
  assign('bigkeyroom');           // Big Key — needed to enter boss room
  assign('treasure');             // Primary treasure room
  if(dead.length>5)assign('treasure'); // Second treasure room on later floors
  assign('shop');
  if(Math.random()<0.6)assign('challenge'); // Challenge room: bonus enemies → big coin reward
  assign('keyroom');              // Small key room 1
  if(dead.length>di)assign('keyroom'); // Small key room 2
  if(fi>=5&&dead.length>di&&Math.random()<0.5)assign('curse');
  // 1 secret room (shown as '?' on minimap until visited)
  if(dead.length>di){rooms[dead[di]].type='secret';rooms[dead[di]].isSecret=true;di++;}

  // ── Place locked doors ──
  // BigLock: door immediately before boss room
  if(bossPath&&bossPath.length>=2){
    const preK=bossPath[bossPath.length-2];
    const bossK=bossPath[bossPath.length-1];
    const[px,py]=preK.split(',').map(Number);
    const[bx,by]=bossK.split(',').map(Number);
    for(let d=0;d<4;d++){
      if(px+DIR[d].dx===bx&&py+DIR[d].dy===by){
        rooms[preK].doors[d]='biglock';
        rooms[bossK].doors[OPP[d]]='biglock';
        break;
      }
    }
  }
  // SmallLock: 1-2 locked doors on path at midpoint
  if(bossPath&&bossPath.length>=5){
    const lockIdx=Math.floor(bossPath.length*0.45);
    const rA=bossPath[lockIdx],rB=bossPath[lockIdx+1];
    if(rA&&rB){
      const[ax,ay]=rA.split(',').map(Number);
      const[bx2,by2]=rB.split(',').map(Number);
      for(let d=0;d<4;d++){
        if(ax+DIR[d].dx===bx2&&ay+DIR[d].dy===by2){
          rooms[rA].doors[d]='locked';
          rooms[rB].doors[OPP[d]]='locked';
          break;
        }
      }
      // Second lock if long path
      if(bossPath.length>=8){
        const lockIdx2=Math.floor(bossPath.length*0.7);
        const rC=bossPath[lockIdx2],rD=bossPath[lockIdx2+1];
        if(rC&&rD&&rC!==rA){
          const[cx,cy]=rC.split(',').map(Number);
          const[dx2,dy2]=rD.split(',').map(Number);
          for(let d=0;d<4;d++){
            if(cx+DIR[d].dx===dx2&&cy+DIR[d].dy===dy2){
              rooms[rC].doors[d]='locked';
              rooms[rD].doors[OPP[d]]='locked';
              break;
            }
          }
        }
      }
    }
  }

  rooms['0,0'].visited=true;
  rooms['0,0'].cleared=true;
  return rooms;
}

// Extended room factory
function mkRoom(gx,gy,type){
  const autoClear=['start','treasure','shop','curse','keyroom','bigkeyroom','secret','challenge'].includes(type);
  return{
    gx,gy,type,
    doors:[false,false,false,false], // false|'open'|'locked'|'biglock'
    cleared:autoClear,
    visited:false,
    enemies:[],items:[],
    trapdoor:false,
    shopItems:null,
    isSecret:false,
    challengeCleared:false,
  };
}

function enterRoom(key,fromDir){
  const room=state.map[key];
  if(!room)return;
  room.visited=true;state.currentRoom=key;state.roomsVisited++;
  const{p1,p2,isCoop}=state;
  if(fromDir>=0){
    p1.x=ENTRY[fromDir].x;p1.y=ENTRY[fromDir].y;
    if(p2){p2.x=ENTRY[fromDir].x+22;p2.y=ENTRY[fromDir].y+22;}
  } else {p1.x=W/2;p1.y=H/2;if(p2){p2.x=W/2+22;p2.y=H/2+22;}}

  // ── Spawn enemies (NEVER in treasure/shop/curse/keyroom/bigkeyroom/secret rooms) ──
  const noEnemyTypes=['treasure','shop','curse','keyroom','bigkeyroom','secret','start'];
  if(!room.cleared&&!noEnemyTypes.includes(room.type)){
    if(room.type==='challenge'){
      // Challenge: double-wave enemies for big coin reward
      room.enemies=spawnEnemies(false);
      const extra=spawnEnemies(false);
      extra.forEach(e=>{room.enemies.push(e);});
    } else {
      room.enemies=spawnEnemies(room.type==='boss');
    }
  }

  // ── Treasure room: prepare 2-item choice ──
  if(room.type==='treasure'&&!room.items.length&&!room.cleared){
    const pool=ITEMS.filter(i=>i.rar==='legendary'||i.rar==='rare');
    const picks=[];
    while(picks.length<2){
      const def=pool[Math.floor(Math.random()*pool.length)];
      if(!picks.find(p=>p.id===def.id))picks.push(def);
    }
    room.items=picks.map((def,i)=>({x:W/2-80+i*160,y:H/2,r:18,def}));
    room.cleared=false; // will be cleared after choice
  }

  // ── Shop ──
  if(room.type==='shop'&&!room.shopItems)room.shopItems=genShop();

  // ── Curse room ──
  if(room.type==='curse'&&!room.items.length){
    const pool=ITEMS.filter(i=>i.rar==='cursed');
    for(let i=0;i<3;i++){const def=pool[Math.floor(Math.random()*pool.length)];room.items.push({x:W/2-80+i*80,y:H/2,r:15,def});}
  }

  // ── Key rooms ──
  if(room.type==='keyroom'&&!room.items.length){
    room.items.push({x:W/2,y:H/2,r:16,def:{
      id:'_smallkey',name:'Chiave',icon:'🗝',color:'#fa0',rar:'rare',
      desc:'Apre una porta chiusa a chiave.',
      price:0,stack:false,
      apply:p=>{state.smallKeys=(state.smallKeys||0)+1;showMsg('Chiave raccolta! 🗝','#fa0');}
    }});
  }

  // ── Big Key room ──
  if(room.type==='bigkeyroom'&&!room.items.length&&!state.hasBigKey){
    room.items.push({x:W/2,y:H/2,r:20,def:{
      id:'_bigkey',name:'Grande Chiave',icon:'🔑',color:'#ff0',rar:'legendary',
      desc:'Apre la porta del Boss.',
      price:0,stack:false,
      apply:p=>{state.hasBigKey=true;showMsg('Grande Chiave ottenuta! 🔑','#ff0');}
    }});
  }

  // ── Secret room ──
  if(room.type==='secret'&&!room.items.length){
    const pool=ITEMS.filter(i=>i.rar==='rare'||i.rar==='legendary');
    const def=pool[Math.floor(Math.random()*pool.length)];
    room.items.push({x:W/2,y:H/2,r:16,def});
    room.items.push({x:W/2,y:H/2,r:16,def:{
      id:'bag',name:'Borsa monete',icon:'◉',color:'#fd0',rar:'common',
      desc:'+30 monete.',price:8,stack:true,apply:p=>{p.coins+=30;}
    }});
  }

  // Entry passives
  [p1,p2].forEach(p=>{
    if(!p)return;
    if(p.fx.stunEntry||p.fx.freezeEntry)room.enemies.forEach(e=>{e.frozen=Math.max(e.frozen||0,p.fx.freezeEntry?2:1);});
    if(p.fx.barrierEntry&&!room.cleared)p.barrier=Math.max(p.barrier||0,1);
  });

  state.bullets=[];state.eBullets=[];
}

function genShop(){
  const sc=1+state.floorIdx*0.25;
  const byR=r=>ITEMS.filter(i=>i.rar===r&&i.id!=='_smallkey'&&i.id!=='_bigkey');
  const picks=[byR('common'),byR('rare'),Math.random()<0.38?byR('legendary'):byR('rare')].map(pool=>pool[Math.floor(Math.random()*pool.length)]);
  return picks.map((def,i)=>({def,price:Math.round(def.price*sc),sold:false,x:W/2-110+i*110,y:H/2+10,_near:false}));
}
