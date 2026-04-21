function toG(ex,ey){const r=canvas.getBoundingClientRect();return{x:(ex-r.left)/scale,y:(ey-r.top)/scale};}
function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function dist2(ax,ay,bx,by){return(ax-bx)*(ax-bx)+(ay-by)*(ay-by);}
function angTo(from,to){return Math.atan2(to.y-from.y,to.x-from.x);}
function rectCircle(rx,ry,rw,rh,cx,cy,cr){const nx=clamp(cx,rx,rx+rw),ny=clamp(cy,ry,ry+rh);return(cx-nx)*(cx-nx)+(cy-ny)*(cy-ny)<cr*cr;}
function showMsg(t,c){if(state)state.msg={text:t,color:c,t:2.8};}
function roundRect(x,y,w,h,r){
  ctx.beginPath();
  ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);
  ctx.arcTo(x+w,y,x+w,y+r,r);ctx.lineTo(x+w,y+h-r);
  ctx.arcTo(x+w,y+h,x+w-r,y+h,r);ctx.lineTo(x+r,y+h);
  ctx.arcTo(x,y+h,x,y+h-r,r);ctx.lineTo(x,y+r);
  ctx.arcTo(x,y,x+r,y,r);
  ctx.closePath();
}
function particle(x,y,color,n=6){
  for(let i=0;i<n;i++){
    const a=Math.random()*Math.PI*2,s=55+Math.random()*85;
    state.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:0.45+Math.random()*0.3,color});
  }
}
function floatText(x,y,text,color){
  state.particles.push({x,y,vx:(Math.random()-0.5)*25,vy:-52,life:1.1,color,isText:true,text});
}
