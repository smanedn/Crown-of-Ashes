// ══ INIT ══
resize();
window.addEventListener('resize',resize);

last=performance.now();
animId=requestAnimationFrame(mainLoop);
