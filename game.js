(() => {
  'use strict';
  function drawPrompt(){
    const p=state.players[0];if(!p?.alive||paused)return;
    let text='';if(inHouse(p)){if(state.fuses.every(f=>f.found)&&state.installed<3)text='INSTALL A FUSE AT THE FIELD PANEL';else if(state.doorOpen&&Math.hypot(p.x-EXIT.x,p.y-HOUSE.y)<175)text='OPEN BLAST DOOR · ESCAPE';else if(state.fuses.every(f=>f.found))text='ALL FUSES INSTALLED · GET TO THE NORTH DOOR';else text='SAFEHOUSE · THE REX CANNOT ENTER';}
    else{const f=state.fuses.find(q=>!q.found&&dist(p,q)<75);if(state.doorOpen&&Math.hypot(p.x-(EXIT.x+EXIT.w/2),p.y-(HOUSE.y-4))<75)text='ESCAPE · PRESS E';else if(f)text=`FUSE ${f.index+1} · PICK UP`;else if(state.fuses.every(q=>q.found))text='RETURN TO THE SAFEHOUSE';}
    const el=$('prompt');if(text){el.hidden=false;el.innerHTML=`<kbd>${innerWidth<800?'TAP':'E'}</kbd>${text}`;}else el.hidden=true;
  }

  function frame(now){const dt=Math.min(.033,(now-lastFrame)/1000||0);lastFrame=now;update(dt);draw();requestAnimationFrame(frame);}

  $('start-btn').addEventListener('click',()=>{startAudio();playStart();});
  $('players-btn').addEventListener('click',setDuo);
  $('pause-btn').addEventListener('click',()=>togglePause());
  $('resume-btn').addEventListener('click',()=>togglePause(false));
  $('restart-btn').addEventListener('click',()=>reset());
  $('again-btn').addEventListener('click',()=>reset());
  $('sound-btn').addEventListener('click',()=>{muted=!muted;$('sound-btn').textContent=muted?'×':'♫';if(!muted)startAudio();});

  const joy=$('joystick');let joyPointer=null;
  joy?.addEventListener('pointerdown',e=>{joyPointer=e.pointerId;joy.setPointerCapture(e.pointerId);updateJoy(e);});
  joy?.addEventListener('pointermove',e=>{if(e.pointerId===joyPointer)updateJoy(e);});
  joy?.addEventListener('pointerup',()=>{joyPointer=null;touch.x=0;touch.y=0;joy.querySelector('.joy-knob').style.transform='translate(-50%, -50%)';});
  function updateJoy(e){const r=joy.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;let dx=e.clientX-cx,dy=e.clientY-cy;const l=Math.hypot(dx,dy),max=r.width*.32;if(l>max){dx=dx/l*max;dy=dy/l*max;}touch.x=dx/max;touch.y=dy/max;joy.querySelector('.joy-knob').style.transform=`translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;}
  $('touch-action')?.addEventListener('pointerdown',e=>{e.preventDefault();interact(0);});
  $('touch-run')?.addEventListener('pointerdown',e=>{e.preventDefault();touch.run=true;});
  $('touch-run')?.addEventListener('pointerup',()=>{touch.run=false;});
  $('touch-run')?.addEventListener('pointercancel',()=>{touch.run=false;});

  draw();requestAnimationFrame(frame);
})();
