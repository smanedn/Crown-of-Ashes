// ══ MAP GEN ══
function genMap(fi){
  const rooms={},queue=[{gx:0,gy:0}];
  rooms['0,0']=mkRoom(0,0,'start');
  const n=8+Math.min(fi,6);let safe=0;
  while(Object.keys(rooms).length<n&&safe++<600){
    const src=queue[Math.floor(Math.random()*queue.length)];
    const d=Math.floor(Math.random()*4);
    const nx=src.gx+DIR[d].dx,ny=src.gy+DIR[d].dy,k=`${nx},${ny}`;
    if(!rooms[k]){rooms[k]=mkRoom(nx,ny,'normal');rooms[`${src.gx},${src.gy}`].doors[d]=true;rooms[k].doors[OPP[d]]=true;queue.push({gx:nx,gy:ny});}
  }
  let bk='0,0',md=0;
  for(const k in rooms){const[x,y]=k.split(',').map(Number);const d=Math.abs(x)+Math.abs(y);if(d>md){md=d;bk=k;}}
  rooms[bk].type='boss';
  const dead=Object.keys(rooms).filter(k=>k!=='0,0'&&rooms[k].type!=='boss'&&rooms[k].doors.filter(Boolean).length===1);
  if(dead.length)rooms[dead[Math.floor(Math.random()*dead.length)]].type='treasure';
  if(dead.length>1){const c=dead.filter(k=>rooms[k].type!=='treasure');if(c.length)rooms[c[0]].type='shop';}
  if(fi>=5&&dead.length>2){const c=dead.filter(k=>rooms[k].type==='normal');if(c.length&&Math.random()<0.45)rooms[c[0]].type='curse';}
  rooms['0,0'].visited=true;rooms['0,0'].cleared=true;
  return rooms;
}
function mkRoom(gx,gy,type){return{gx,gy,type,doors:[false,false,false,false],cleared:['start','treasure','shop','curse'].includes(type),visited:false,enemies:[],items:[],trapdoor:false,shopItems:null};}

function enterRoom(key,fromDir){
  const room=state.map[key];
  if(!room)return;
  room.visited=true;state.currentRoom=key;state.roomsVisited++;
  const {p1,p2,isCoop}=state;
  if(fromDir>=0){
    p1.x=ENTRY[fromDir].x;p1.y=ENTRY[fromDir].y;
    if(p2){p2.x=ENTRY[fromDir].x+22;p2.y=ENTRY[fromDir].y+22;}
  } else {p1.x=W/2;p1.y=H/2;if(p2){p2.x=W/2+22;p2.y=H/2+22;}}
  if(!room.cleared)room.enemies=spawnEnemies(room.type==='boss');
  if(room.type==='treasure'&&!room.items.length){
    const pool=ITEMS.filter(i=>i.rar==='legendary'||i.rar==='rare');
    room.items.push({x:W/2,y:H/2,r:15,def:pool[Math.floor(Math.random()*pool.length)]});
  }
  if(room.type==='shop'&&!room.shopItems)room.shopItems=genShop();
  if(room.type==='curse'&&!room.items.length){
    const pool=ITEMS.filter(i=>i.rar==='cursed');
    for(let i=0;i<3;i++){const def=pool[Math.floor(Math.random()*pool.length)];room.items.push({x:W/2-80+i*80,y:H/2,r:15,def});}
  }
  [p1,p2].forEach(p=>{
    if(!p)return;
    if(p.fx.stunEntry||p.fx.freezeEntry)room.enemies.forEach(e=>{e.frozen=Math.max(e.frozen||0,p.fx.freezeEntry?2:1);});
    if(p.fx.barrierEntry&&!room.cleared)p.barrier=Math.max(p.barrier||0,1);
  });
  state.bullets=[];state.eBullets=[];
}

function genShop(){
  const sc=1+state.floorIdx*0.25;
  const byR=r=>ITEMS.filter(i=>i.rar===r);
  const picks=[byR('common'),byR('rare'),Math.random()<0.38?byR('legendary'):byR('rare')].map(pool=>pool[Math.floor(Math.random()*pool.length)]);
  return picks.map((def,i)=>({def,price:Math.round(def.price*sc),sold:false,x:W/2-110+i*110,y:H/2+10,_near:false}));
}
