// ══ INPUT ══
function getMenuActions(){
  const acts=[];
  if(hasSavedRun())acts.push({y:H/2-36,act:()=>loadSavedRun()});
  acts.push({y:H/2+8,act:()=>scene='charsel'});
  acts.push({y:H/2+52,act:()=>scene='guide'});
  return acts;
}
function handleClick(mx,my){
  if(scene==='menu'){
    getMenuActions().forEach(({y,act})=>{if(mx>=W/2-80&&mx<=W/2+80&&my>=y&&my<=y+34)act();});
  }
  if(scene==='charsel'){
    // Left arrow click
    const arrowLx=W/2-180, arrowRx=W/2+180, arrowY=H/2-10;
    if(dist2(mx,my,arrowLx,arrowY)<30*30)charSel=(charSel-1+CHARS.length)%CHARS.length;
    // Right arrow click
    if(dist2(mx,my,arrowRx,arrowY)<30*30)charSel=(charSel+1)%CHARS.length;
    // Play button
    const btnW=130,btnH=28,btnX=W/2-btnW/2,btnY=H-38;
    if(mx>=btnX&&mx<=btnX+btnW&&my>=btnY&&my<=btnY+btnH)initGame();
    // Character icon click to confirm
    const iconX=W/2,iconY=H/2-10;
    if(dist2(mx,my,iconX,iconY)<38*38)initGame();
  }
  if(scene==='guide'){
    const tabs=[0,1,2];tabs.forEach(i=>{const tx=W/2-((3-1)*100)/2+i*100;if(mx>=tx-46&&mx<=tx+46&&my>=32&&my<=54)guideTab=i;});
    if(guideTab===2){
      const tc=Math.ceil(CHARS.length/2);
      if(mx>=30&&mx<=66&&my>=H/2-16&&my<=H/2+16)guideCharPage=Math.max(0,guideCharPage-1);
      if(mx>=W-66&&mx<=W-30&&my>=H/2-16&&my<=H/2+16)guideCharPage=Math.min(tc-1,guideCharPage+1);
    }
  }
  if(scene==='endlesschoice'){
    if(mx>=W/2-150&&mx<=W/2+150){
      if(my>=H/2+10&&my<=H/2+66){nextFloor();scene='game';}
      else if(my>=H/2+80&&my<=H/2+136){if(typeof recordRunAndClearSave==='function')recordRunAndClearSave();scene='menu';}
    }
  }
  if(scene==='game'&&state&&!state.showInv){
    const room=state.map[state.currentRoom];
    if(room.type==='shop'&&room.shopItems)room.shopItems.forEach(it=>{if(!it.sold&&it._near)buyShop(it);});
  }
}

function buyShop(it){const p=state.p1;if(p.coins>=it.price){p.coins-=it.price;addItem(p,it.def);it.sold=true;showMsg(`Comprato: ${it.def.name}!`,RARITY[it.def.rar||'common'].color);}else showMsg('Monete insufficienti!','#f44');}

window.addEventListener('keydown',e=>{
  let mk=e.key; if(mk.length===1) mk=mk.toLowerCase();
  keys[mk]=true;const k=e.key;
  if((k==='F5'||k==='F9')&&(scene==='game'||scene==='pause')){
    e.preventDefault();
    if(k==='F5')saveCurrentRun();
    else if(!loadSavedRun())showMsg('Nessun salvataggio trovato.','#f44');
    return;
  }
  if(scene==='menu'){
    if(k==='Enter')scene='charsel';
    if((k==='c'||k==='C')&&hasSavedRun())loadSavedRun();
    if(k==='g'||k==='G')scene='guide';
  }
  else if(scene==='charsel'){
    if(k==='ArrowLeft')charSel=(charSel-1+CHARS.length)%CHARS.length;
    if(k==='ArrowRight')charSel=(charSel+1)%CHARS.length;
    if(k==='Enter')initGame();if(k==='Escape')scene='menu';
  }
  else if(scene==='guide'){
    if(k==='ArrowLeft'){if(guideTab===2)guideCharPage=Math.max(0,guideCharPage-1);}
    if(k==='ArrowRight'){if(guideTab===2)guideCharPage=Math.min(Math.ceil(CHARS.length/2)-1,guideCharPage+1);}
    if(k==='1')guideTab=0;if(k==='2')guideTab=1;if(k==='3')guideTab=2;
    if(k==='Enter'||k==='Escape'){scene='menu';}
  }
  else if(scene==='endlesschoice'){
    if(k==='Enter'){nextFloor();scene='game';}
    if(k==='Escape'){if(typeof recordRunAndClearSave==='function')recordRunAndClearSave();scene='menu';}
  }
  else if(scene==='gameover'){if(k==='Enter')initGame(state.charIdx);if(k==='Escape')scene='menu';}
  else if(scene==='pause'){
    if(k==='p'||k==='P'||k==='Escape')scene='game';
    if(k==='r'||k==='R'){if(typeof recordRunAndClearSave==='function')recordRunAndClearSave();initGame(state.charIdx);}
    if(k==='m'||k==='M'){if(typeof recordRunAndClearSave==='function')recordRunAndClearSave();scene='menu';}
  }
  else if(scene==='game'){
    if(k==='Tab'){e.preventDefault();state.showInv=!state.showInv;}
    if(k==='p'||k==='P'||k==='Escape')scene='pause';
    if(k==='Shift'){e.preventDefault();if(!state.showInv)tryDash('p1');}
    if(k==='Enter'&&state.isCoop)tryDash('p2');
    if(k==='r'||k==='R'){if(typeof recordRunAndClearSave==='function')recordRunAndClearSave();initGame(state.charIdx);}
    if((k==='q'||k==='Q')&&state.showInv&&state.isCoop)state.invTarget=state.invTarget===1?2:1;
    if((k==='e'||k==='E')&&!state.showInv){const room=state.map[state.currentRoom];if(room.type==='shop'&&room.shopItems)room.shopItems.forEach(it=>{if(!it.sold&&it._near)buyShop(it);});}
  }
  if(k==='Shift'||k==='Tab')e.preventDefault();
});

window.addEventListener('keyup',e=>{
  let mk=e.key; if(mk.length===1) mk=mk.toLowerCase();
  keys[mk]=false;
});

window.addEventListener('wheel', e => {
  if (scene === 'charsel') {
    if(e.deltaY>0)charSel=(charSel+1)%CHARS.length;
    else charSel=(charSel-1+CHARS.length)%CHARS.length;
  }
  if (scene === 'game' && state && state.showInv) {
    invScroll = Math.max(0, invScroll + Math.sign(e.deltaY) * 52);
    const maxScroll = Math.max(0, Math.ceil(state.p1.inv.length / 6) * 52 - 400);
    invScroll = Math.min(invScroll, maxScroll);
  }
});

window.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) / scale;
  mouse.y = (e.clientY - r.top) / scale;
});

window.addEventListener('mousedown', () => {
  mouse.down = true;
  handleClick(mouse.x, mouse.y);
});

window.addEventListener('mouseup', () => {
  mouse.down = false;
});
