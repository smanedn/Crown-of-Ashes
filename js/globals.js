const canvas=document.getElementById('c');
const ctx=canvas.getContext('2d');
const BW=720,BH=560;
let scale=1;

function resize(){
  scale=Math.min(window.innerWidth/BW,window.innerHeight/BH);
  canvas.width=Math.floor(BW*scale);
  canvas.height=Math.floor(BH*scale);
  ctx.setTransform(scale,0,0,scale,0,0);
}

const W=BW,H=BH,WALL=44,DOOR=58;
const DP=[{x:W/2-DOOR/2,y:0,w:DOOR,h:WALL+8},{x:W-WALL-8,y:H/2-DOOR/2,w:WALL+8,h:DOOR},{x:W/2-DOOR/2,y:H-WALL-8,w:DOOR,h:WALL+8},{x:0,y:H/2-DOOR/2,w:WALL+8,h:DOOR}];
const OPP=[2,3,0,1],DIR=[{dx:0,dy:-1},{dx:1,dy:0},{dx:0,dy:1},{dx:-1,dy:0}];
const ENTRY=[{x:W/2,y:WALL+34},{x:W-WALL-34,y:H/2},{x:W/2,y:H-WALL-34},{x:WALL+34,y:H/2}];
const mouse={x:W/2,y:H/2,down:false};

let state,keys={},animId,last=0;
let scene='menu',charSel=0;
let guideTab=0; // 0=controls, 1=rooms, 2=chars
let guideCharPage=0;
let invScroll=0;
let dmgFlash=0; // red overlay timer when player takes damage
// state also contains: smallKeys, hasBigKey, itemChoice (set in initGame/loadSavedRun)

const WIN_FLOOR=29;
