(() => {
  'use strict';
  const canvas = document.querySelector('#game'), ctx = canvas.getContext('2d');
  const W = 1280, H = 780;
  canvas.width = W; canvas.height = H;
  const $ = (s) => document.querySelector(s);
  const ui = { start:$('#start-screen'), end:$('#end-screen'), pause:$('#paused-screen'), prompt:$('#prompt'), toast:$('#toast'), health:$('#health-readout'), healthFill:$('#health-fill'), healthNote:$('#health-note'), noise:$('#noise-meter'), noiseWord:$('#noise-word'), fuseCount:$('#fuse-count'), steps:[$('#step-fuses'),$('#step-install'),$('#step-escape')], creature:$('#creature-status'), distance:$('#threat-distance'), danger:$('#danger-tag'), note:$('#creature-note'), location:$('#location-text'), timer:$('#clock'), footer:$('#footer-state'), frame:$('#game-frame'), touch:$('#touch-controls') };
  const rand = (a,b) => a + Math.random()*(b-a), clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  const keys = new Set(), touch = {up:false,down:false,left:false,right:false,run:false};
  let mode='title', coop=false, elapsed=0, lastFrame=0, toastTimer=0, soundOn=true, audio=null, roarTimer=0, noise=0, dinoState='patrol', lastKnown={x:640,y:130}, lostTimer=0, attackCooldown=0, animation=0, installed=0, gateOpen=false, round=1, soundTimer=0, escapeHold=0;
  const station={x:548,y:292,w:184,h:157,door:{x:640,y:449,w:44,h:17},panel:{x:640,y:352}};
  const fuses=[{x:198,y:208},{x:1037,y:195},{x:1010,y:618}];
  const patrol=[{x:900,y:390},{x:1000,y:460},{x:870,y:555},{x:730,y:510},{x:870,y:268},{x:1040,y:350}];
  const obstacles=[];
  let seed=42711; const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
  // Scatter the forest while keeping routes and important landmarks clear.
  for(let i=0;i<145;i++){
    const x=55+random()*1170,y=65+random()*660;
    if((x>505&&x<775&&y>247&&y<475)||fuses.some(f=>Math.hypot(x-f.x,y-f.y)<72)||Math.hypot(x-640,y-670)<100||Math.hypot(x-640,y-70)<80)continue;
    if(Math.abs(y-385)<40 && x>260&&x<1040)continue;
    obstacles.push({x,y,r:12+random()*13,size:.75+random()*.5,variant:random()});
  }
  const players=[];
  let dino={x:890,y:368,vx:0,vy:0,angle:2.2,target:0,step:0};
  function resetRound(){
    players.length=0; players.push(makePlayer(1,605,666)); if(coop)players.push(makePlayer(2,675,666));
    dino={x:880,y:370,vx:0,vy:0,angle:2.2,target:0,step:0};
    fuses.forEach(f=>f.taken=false); installed=0;gateOpen=false;elapsed=0;noise=0;dinoState='patrol';lastKnown={x:640,y:130};lostTimer=0;attackCooldown=0;roarTimer=0;escapeHold=0;
    ui.end.classList.add('hidden');ui.pause.classList.add('hidden');ui.start.classList.add('hidden');ui.frame.classList.add('running');ui.footer.textContent='IN THE FIELD';
    ui.touch.classList.toggle('touch-visible',matchMedia('(pointer: coarse)').matches);
    mode='playing';lastFrame=performance.now();
    showToast(coop?'Two of you. One way out.':'Stay quiet. Something is out there.');
  }
  function makePlayer(id,x,y){return{id,x,y,hp:100,alive:true,angle:-Math.PI/2,invuln:0,escaped:false,step:0}}
  // Title-screen fallback; resetRound replaces this with live player vitals.
  ui.health.innerHTML='100<span>%</span>';ui.healthFill.style.width='100%';ui.healthNote.textContent="YOU'RE HOLDING UP. FOR NOW.";
  function showToast(text){ui.toast.textContent=text;ui.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>ui.toast.classList.remove('show'),2450)}
  function audioTone(freq,duration,type='sine',volume=.05){if(!soundOn)return;try{audio=audio||new(window.AudioContext||window.webkitAudioContext)();const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(volume,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+duration)}catch(_){}}
  function blip(){audioTone(570,.08,'triangle',.035);setTimeout(()=>audioTone(850,.13,'sine',.025),65)}
  function togglePause(){if(mode==='playing'){mode='paused';ui.pause.classList.remove('hidden');ui.footer.textContent='PAUSED'}else if(mode==='paused'){mode='playing';ui.pause.classList.add('hidden');lastFrame=performance.now();ui.footer.textContent='IN THE FIELD'}}
  function begin(){resetRound()}
  function setCoop(){if(mode!=='title')return;coop=!coop;$('#coop-btn').classList.toggle('selected',coop);$('#coop-btn').innerHTML=coop?'✓ &nbsp; LOCAL PARTNER ADDED':'＋ &nbsp; ADD A LOCAL PARTNER';$('#mode-label').textContent=coop?'◉ &nbsp; LOCAL CO-OP · 2 PLAYERS':'◉ &nbsp; SINGLE PLAYER'}
  $('#start-btn').addEventListener('click',begin);$('#coop-btn').addEventListener('click',setCoop);$('#resume-btn').addEventListener('click',togglePause);$('#pause-btn').addEventListener('click',togglePause);
  $('#restart-btn').addEventListener('click',()=>{round++;$('#round-label').textContent=`OPERATION ${String(round).padStart(2,'0')}`;begin()});
  $('#sound-btn').addEventListener('click',()=>{soundOn=!soundOn;$('#sound-btn').classList.toggle('active',!soundOn);$('#sound-btn').textContent=soundOn?'♫':'♪';if(soundOn)audioTone(660,.07)});
  document.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys.add(e.key.toLowerCase());if(e.key.toLowerCase()==='e'||e.key==='Enter')interact();if(e.key==='Escape')togglePause();});
  document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  document.querySelectorAll('.dpad button').forEach(b=>{const d=b.dataset.dir;const down=e=>{e.preventDefault();touch[d]=true};const up=e=>{e.preventDefault();touch[d]=false};b.addEventListener('pointerdown',down);b.addEventListener('pointerup',up);b.addEventListener('pointerleave',up);b.addEventListener('pointercancel',up)});
  $('#touch-run').addEventListener('pointerdown',e=>{e.preventDefault();touch.run=true});['pointerup','pointerleave','pointercancel'].forEach(ev=>$('#touch-run').addEventListener(ev,e=>{e.preventDefault();touch.run=false}));$('#touch-action').addEventListener('pointerdown',e=>{e.preventDefault();interact()});
  function pointInStation(p){return p.x>station.x&&p.x<station.x+station.w&&p.y>station.y&&p.y<station.y+station.h}
  function clearLine(a,b){for(const t of obstacles){const dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;if(!l)continue;const k=clamp(((t.x-a.x)*dx+(t.y-a.y)*dy)/l,0,1);if(Math.hypot(a.x-(a.x+k*dx),a.y-(a.y+k*dy))<t.r*.75)return false}return true}
  function nearPanel(p){return Math.hypot(p.x-station.panel.x,p.y-station.panel.y)<58&&pointInStation(p)}
  function interact(){if(mode!=='playing')return;let nearest=null,nd=Infinity;for(const f of fuses){if(!f.taken){const d=Math.hypot(players[0].x-f.x,players[0].y-f.y);if(d<nd){nearest=f;nd=d}}}
    const active=players.filter(p=>p.alive&&!p.escaped);for(const p of active){for(const f of fuses){const d=Math.hypot(p.x-f.x,p.y-f.y);if(!f.taken&&d<42){f.taken=true;blip();showToast(`Fuse recovered · ${fuses.filter(x=>x.taken).length} of 3`);noise=Math.max(noise,.35);updateUI();return}}}
    const user=active.find(p=>nearPanel(p));if(user){const count=fuses.filter(f=>f.taken).length;if(count===0){showToast('The generator is dead. Find the fuses.');return}if(installed<3){installed=count;gateOpen=installed===3;audioTone(290,.45,'sawtooth',.035);showToast(gateOpen?'Power restored. The north gate is open.':'Fuse bank restored. One way out.');noise=.55;updateUI();return}showToast('Power is live. Get to the north gate.');return}
    const p=active[0];if(p&&Math.hypot(p.x-station.panel.x,p.y-station.panel.y)<120){showToast('RANGER STATION · get inside to reach the generator');return}showToast('Nothing to use here.');
  }
  function setPrompt(){if(mode!=='playing')return;let text='';for(const p of players){if(!p.alive||p.escaped)continue;const f=fuses.find(x=>!x.taken&&Math.hypot(p.x-x.x,p.y-x.y)<45);if(f){text='[ E ]  PICK UP FUSE';break}if(nearPanel(p)){text=installed<3?'[ E ]  INSTALL FUSES':'POWER RESTORED · REACH THE NORTH GATE';break}}
    ui.prompt.textContent=text;ui.prompt.classList.toggle('show',!!text)}
  function endGame(won){mode='ended';ui.end.classList.remove('hidden');ui.footer.textContent=won?'EXTRACTED':'LOST IN THE WOODS';ui.touch.classList.remove('touch-visible');ui.prompt.classList.remove('show');$('#end-kicker').textContent=won?'MISSION COMPLETE':'SIGNAL LOST';$('#end-title').innerHTML=won?'YOU MADE IT <em>OUT.</em>':'THE WOODS <em>KEEP YOU.</em>';$('#end-copy').textContent=won?'The last signal is yours to send. For tonight, you made it home.':'The forest falls quiet again. Maybe next time, keep your head down.';$('#end-stats').innerHTML=`<div><strong>${fmtTime(elapsed)}</strong>SURVIVED</div><div><strong>${fuses.filter(f=>f.taken).length}/3</strong>FUSES FOUND</div><div><strong>${coop?'2 PLAYERS':'SOLO'}</strong>FIELD TEAM</div>`;if(won){blip();audioTone(720,.55,'sine',.04)}else audioTone(90,.8,'sawtooth',.045)}
  function fmtTime(s){return`${String(Math.floor(s/60)).padStart(2,'0')}:${String(Math.floor(s%60)).padStart(2,'0')}`}
  function movesFor(p){if(p.id===1)return{x:(keys.has('d')?1:0)-(keys.has('a')?1:0)+(touch.right?1:0)-(touch.left?1:0),y:(keys.has('s')?1:0)-(keys.has('w')?1:0)+(touch.down?1:0)-(touch.up?1:0),run:keys.has('shift')||touch.run};return{x:(keys.has('arrowright')?1:0)-(keys.has('arrowleft')?1:0),y:(keys.has('arrowdown')?1:0)-(keys.has('arrowup')?1:0),run:keys.has('.')||keys.has('shift')}}
  function canStand(x,y,r=11,fromX=x,fromY=y){if(x<28+r||x>W-28-r||y>H-25-r)return false;if(y<35+r&&!(gateOpen&&x>600&&x<680))return false;
    for(const t of obstacles)if(Math.hypot(x-t.x,y-t.y)<r+t.r*.72)return false;
    const left=station.x,right=station.x+station.w,top=station.y,bottom=station.y+station.h;
    const inRoom=x>left+12&&x<right-12&&y>top+12&&y<bottom-12;
    const wasInRoom=fromX>left+12&&fromX<right-12&&fromY>top+12&&fromY<bottom-12;
    const doorX=x>station.door.x-station.door.w/2+3&&x<station.door.x+station.door.w/2-3;
    const crossingDoor=doorX&&x>left&&x<right&&y>bottom-52&&y<bottom+35;
    if(inRoom&&!wasInRoom&&!crossingDoor)return false;
    if(!inRoom&&x>left-r&&x<right+r&&y>top-r&&y<bottom+r&&!crossingDoor&&!wasInRoom)return false;
    if(wasInRoom&&!inRoom&&!crossingDoor)return false;
    return true;
  }
  function update(dt){if(mode!=='playing')return;elapsed+=dt;attackCooldown=Math.max(0,attackCooldown-dt);roarTimer=Math.max(0,roarTimer-dt);soundTimer=Math.max(0,soundTimer-dt);animation+=dt;
    let movingNoise=0;for(const p of players){if(!p.alive||p.escaped)continue;p.invuln=Math.max(0,p.invuln-dt);const m=movesFor(p),len=Math.hypot(m.x,m.y);if(!len)continue;const nx=m.x/len,ny=m.y/len,run=m.run&&p.hp>0,speed=run?202:132;p.angle=Math.atan2(ny,nx);const tx=p.x+nx*speed*dt,ty=p.y+ny*speed*dt;
      if(canStand(tx,p.y))p.x=tx;if(canStand(p.x,ty))p.y=ty;p.step+=dt*(run?12:7);movingNoise=Math.max(movingNoise,run?.74:.16);
    }
    noise=Math.max(movingNoise,noise-dt*.55);
    const targets=players.filter(p=>p.alive&&!p.escaped);
    let visible=null,heard=null,best=Infinity;
    for(const p of targets){const d=dist(dino,p);if(d<310&&clearLine(dino,p)&&!pointInStation(p)&&d<best){visible=p;best=d}if(noise>.27&&d<340&&d<best){heard=p;best=d}}
    if(visible){dinoState='chase';lastKnown={x:visible.x,y:visible.y};lostTimer=0}
    else if(dinoState==='chase'){lostTimer+=dt;if(heard){lastKnown={x:heard.x,y:heard.y};lostTimer=0}else if(lostTimer>3.8){dinoState='investigate';lostTimer=0}}
    else if(heard){dinoState='investigate';lastKnown={x:heard.x,y:heard.y};lostTimer=0}
    else if(dinoState==='investigate'){lostTimer+=dt;if(lostTimer>4.5){dinoState='return';lostTimer=0}}
    if(dinoState==='patrol'||dinoState==='return'){
      const target=dinoState==='patrol'?patrol[dino.target]:patrol[0];moveDino(target,dt,dinoState==='return'?105:74);
      if(dist(dino,target)<24){if(dinoState==='return'){dinoState='patrol';dino.target=0}else dino.target=(dino.target+1)%patrol.length}
    }else moveDino(lastKnown,dt,dinoState==='chase'?116:84);
    // The predator cannot enter the ranger station, even if a player takes shelter there.
    if(pointInStation(dino)){const options=[{x:station.x-18,y:dino.y},{x:station.x+station.w+18,y:dino.y},{x:dino.x,y:station.y-18},{x:dino.x,y:station.y+station.h+18}];options.sort((a,b)=>dist(dino,a)-dist(dino,b));dino.x=options[0].x;dino.y=options[0].y}
    if(dinoState==='chase'){
      for(const p of targets){const d=dist(dino,p);if(d<34&&attackCooldown<=0){p.hp=Math.max(0,p.hp-24);p.invuln=1.05;attackCooldown=1.05;noise=1;audioTone(72,.32,'sawtooth',.055);showToast(p.id===1?'It caught you. MOVE!':'Your partner is hit! MOVE!');if(p.hp<=0){p.alive=false;showToast(coop?`Player ${p.id} is down!`:'The Hollow got you.');if(!players.some(q=>q.alive))endGame(false)}updateUI();break}}
    }
    if(dinoState==='chase'&&roarTimer<=0){audioTone(105,.4,'sawtooth',.025);roarTimer=5.5}
    if(gateOpen){const survivors=players.filter(p=>p.alive&&!p.escaped);for(const p of survivors){if(p.y<40&&p.x>600&&p.x<680){p.escaped=true;showToast(coop?`Player ${p.id} reached the gate.`:'The gate is open. Go!')}}if(survivors.length>0&&survivors.every(p=>p.escaped))endGame(true)}
    ui.timer.textContent=fmtTime(elapsed);ui.danger.classList.toggle('visible',dinoState==='chase');ui.frame.classList.toggle('danger',dinoState==='chase');
    const closest=targets.reduce((a,p)=>!a||dist(dino,p)<dist(dino,a)?p:a,null),d=closest?dist(dino,closest):999;
    ui.creature.textContent=dinoState==='chase'?'HUNTING':dinoState==='investigate'?'INVESTIGATING':dinoState==='return'?'RETURNING':'PATROLLING';$('.pulse').classList.toggle('alert',dinoState==='chase');ui.distance.textContent=d<150?`${Math.round(d)} M · CLOSE`:d<999?`${Math.round(d)} M`:'UNKNOWN';ui.note.textContent=dinoState==='chase'?'It has your scent. Break line of sight or get inside.':dinoState==='investigate'?'It heard something. Stay still and let it pass.':'Keep your distance. It reacts to sound and movement.';
    setPrompt();updateUI();
  }
  function moveDino(target,dt,speed){const dx=target.x-dino.x,dy=target.y-dino.y,l=Math.hypot(dx,dy)||1;dino.angle=Math.atan2(dy,dx);const nx=dino.x+dx/l*speed*dt,ny=dino.y+dy/l*speed*dt;if(canDino(nx,dino.y))dino.x=nx;if(canDino(dino.x,ny))dino.y=ny;dino.step+=dt*(dinoState==='chase'?14:8)}
  function canDino(x,y){if(x<35||x>W-35||y<40||y>H-28)return false;for(const t of obstacles)if(Math.hypot(x-t.x,y-t.y)<20+t.r*.6)return false;if(x>station.x-12&&x<station.x+station.w+12&&y>station.y-12&&y<station.y+station.h+12)return false;return true}
  function updateUI(){const alive=players.filter(p=>p.alive);const val=alive.length?Math.round(alive.reduce((n,p)=>n+p.hp,0)/alive.length):0;ui.health.innerHTML=`${val}<span>%</span>`;ui.healthFill.style.width=`${val}%`;ui.healthFill.classList.toggle('low',val<40);ui.healthNote.textContent=val>70?'YOU\'RE HOLDING UP. FOR NOW.':val>35?'YOU\'RE HURT. GET TO THE STATION.':'CRITICAL. YOU NEED TO HIDE.';ui.noiseWord.textContent=noise>.62?'LOUD':noise>.28?'AUDIBLE':'QUIET';ui.noiseWord.style.color=noise>.62?'var(--red)':noise>.28?'#e4ae70':'var(--lime)';[...ui.noise.children].forEach((i,n)=>{i.className=n<Math.ceil(noise*12)?(noise>.62?'hot':'on'):''});const n=fuses.filter(f=>f.taken).length;ui.fuseCount.textContent=`${String(n).padStart(2,'0')} / 03`;['fuse-0','fuse-1','fuse-2'].forEach((id,i)=>{const el=$(`#${id}`);el.classList.toggle('collected',i<n);el.querySelector('b').textContent=i<n?'✓':'—'});ui.steps[0].classList.toggle('done',n===3);ui.steps[0].classList.toggle('current',n<3);ui.steps[1].classList.toggle('done',installed===3);ui.steps[1].classList.toggle('current',n===3&&installed<3);ui.steps[2].classList.toggle('current',gateOpen);ui.steps[2].classList.toggle('done',players.some(p=>p.escaped));ui.location.textContent=players.some(p=>p.alive&&pointInStation(p))?'RANGER STATION · SAFE ZONE':gateOpen&&players.some(p=>p.alive&&p.y<160)?'NORTH GATE · EXIT ROUTE':'BLACK PINE · FOREST';}
  function draw(){ctx.clearRect(0,0,W,H);drawGround();drawTrail();drawBoundary();drawStation();drawFuses();for(const t of obstacles.slice().sort((a,b)=>a.y-b.y))drawTree(t);drawDino();players.forEach(drawPlayer);drawMapDetails();}
  function drawGround(){ctx.fillStyle='#263b2c';ctx.fillRect(0,0,W,H);for(let i=0;i<800;i++){const x=random()*W,y=random()*H;ctx.fillStyle=i%3?'rgba(126,145,83,.06)':'rgba(12,26,18,.11)';ctx.fillRect(x,y,1+random()*2,1+random()*2)}
    ctx.fillStyle='rgba(105,129,73,.12)';ctx.beginPath();ctx.ellipse(640,390,330,235,0,0,Math.PI*2);ctx.fill();
    // Soft pools of cold moonlight through the canopy.
    const g=ctx.createRadialGradient(260,140,10,260,140,310);g.addColorStop(0,'rgba(172,193,140,.13)');g.addColorStop(1,'rgba(172,193,140,0)');ctx.fillStyle=g;ctx.fillRect(0,0,600,440);
    ctx.fillStyle='rgba(13,25,18,.22)';ctx.fillRect(0,0,W,22);ctx.fillRect(0,H-20,W,20);
  }
  function drawTrail(){ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#574d34';ctx.lineWidth=63;ctx.beginPath();ctx.moveTo(630,740);ctx.bezierCurveTo(500,640,700,545,642,450);ctx.bezierCurveTo(590,385,480,330,420,235);ctx.stroke();ctx.beginPath();ctx.moveTo(640,465);ctx.bezierCurveTo(800,410,840,280,1020,220);ctx.stroke();ctx.beginPath();ctx.moveTo(647,472);ctx.bezierCurveTo(820,520,910,590,1010,646);ctx.stroke();ctx.strokeStyle='#81704c';ctx.lineWidth=50;ctx.globalAlpha=.31;ctx.stroke();ctx.globalAlpha=1;ctx.strokeStyle='#b09b6c';ctx.lineWidth=2;ctx.setLineDash([3,14]);ctx.beginPath();ctx.moveTo(630,740);ctx.bezierCurveTo(500,640,700,545,642,450);ctx.bezierCurveTo(590,385,480,330,420,235);ctx.stroke();ctx.restore();
    // Leaf litter flecks around clearings.
    for(let i=0;i<100;i++){const x=random()*W,y=random()*H;ctx.fillStyle=i%2?'#b49b5d25':'#c3b2761a';ctx.beginPath();ctx.ellipse(x,y,2,1,random()*3,0,Math.PI*2);ctx.fill()}
  }
  function drawBoundary(){ctx.save();ctx.strokeStyle='#a8996e';ctx.globalAlpha=.55;ctx.lineWidth=3;ctx.setLineDash([11,9]);ctx.strokeRect(27,28,W-54,H-56);ctx.setLineDash([]);ctx.strokeStyle='#d9c786';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(28,28);ctx.lineTo(595,28);ctx.moveTo(685,28);ctx.lineTo(W-28,28);ctx.stroke();ctx.fillStyle='#a5b598';ctx.font='10px "DM Mono"';ctx.textAlign='center';ctx.fillText(gateOpen?'NORTH GATE · POWERED':'NORTH GATE · LOCKED',640,16);if(gateOpen){ctx.shadowColor='#c7e36a';ctx.shadowBlur=18;ctx.strokeStyle='#c7e36a';ctx.lineWidth=2;ctx.strokeRect(601,21,78,14);ctx.shadowBlur=0}else{for(let x=601;x<680;x+=12){ctx.beginPath();ctx.moveTo(x,20);ctx.lineTo(x,36);ctx.strokeStyle='#d89b63';ctx.lineWidth=2;ctx.stroke()}}ctx.restore()}
  function drawStation(){const s=station;ctx.save();ctx.fillStyle='#0e1a14aa';ctx.fillRect(s.x-8,s.y+10,s.w+16,s.h+13);ctx.fillStyle='#857b5b';ctx.fillRect(s.x-8,s.y-8,s.w+16,s.h+16);ctx.fillStyle='#b6a67b';ctx.fillRect(s.x,s.y,s.w,s.h);ctx.fillStyle='#766d54';ctx.fillRect(s.x+8,s.y+9,s.w-16,s.h-18);ctx.fillStyle='#988d69';ctx.fillRect(s.x+15,s.y+17,s.w-30,s.h-34);ctx.fillStyle='#202d25';ctx.fillRect(s.x+24,s.y+27,s.w-48,s.h-54);
    // floor planks and floor-safe glow
    for(let y=s.y+35;y<s.y+s.h-34;y+=17){ctx.strokeStyle='#c5b88720';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(s.x+29,y);ctx.lineTo(s.x+s.w-29,y);ctx.stroke()}
    ctx.fillStyle='#252d25';ctx.fillRect(s.panel.x-25,s.panel.y-24,50,48);ctx.strokeStyle='#98ae67';ctx.lineWidth=2;ctx.strokeRect(s.panel.x-25,s.panel.y-24,50,48);ctx.fillStyle=installed===3?'#c7e36a':'#b7b988';ctx.shadowColor=installed===3?'#c7e36a':'#acb575';ctx.shadowBlur=installed===3?15:7;ctx.beginPath();ctx.arc(s.panel.x,s.panel.y-8,4,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#bac5a4';ctx.font='8px "DM Mono"';ctx.textAlign='center';ctx.fillText('GENERATOR',s.panel.x,s.panel.y+10);ctx.fillStyle='#101a14';ctx.fillRect(s.door.x-s.door.w/2,s.y+s.h-4,s.door.w,13);ctx.strokeStyle='#d7ca91';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(s.x+7,s.y+8);ctx.lineTo(s.x+31,s.y-10);ctx.lineTo(s.x+s.w-31,s.y-10);ctx.lineTo(s.x+s.w-7,s.y+8);ctx.stroke();ctx.fillStyle='#e2d6ad';ctx.font='bold 10px "DM Mono"';ctx.textAlign='center';ctx.fillText('RANGER STATION',s.x+s.w/2,s.y-19);ctx.fillStyle='#c1bc95';ctx.font='7px "DM Mono"';ctx.fillText('SAFE ZONE',s.x+s.w/2,s.y+s.h-18);ctx.restore()}
  function drawFuses(){fuses.forEach((f,i)=>{if(f.taken)return;const pulse=.5+Math.sin(animation*3+i)*.22;ctx.save();ctx.globalAlpha=.26+pulse*.35;ctx.fillStyle='#d9eb81';ctx.beginPath();ctx.arc(f.x,f.y,25+pulse*9,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;ctx.shadowColor='#d9eb81';ctx.shadowBlur=17;ctx.translate(f.x,f.y);ctx.rotate(-.35);ctx.fillStyle='#d5e78a';ctx.fillRect(-4,-12,8,24);ctx.fillStyle='#596347';ctx.fillRect(-3,-9,6,4);ctx.fillRect(-3,5,6,4);ctx.shadowBlur=0;ctx.fillStyle='#e3efad';ctx.font='8px "DM Mono"';ctx.textAlign='center';ctx.fillText(`FUSE 0${i+1}`,0,25);ctx.restore()})}
  function drawTree(t){ctx.save();ctx.translate(t.x,t.y);const r=t.r*t.size;ctx.fillStyle='#101a13aa';ctx.beginPath();ctx.ellipse(5,10,r*1.2,r*.76,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#55462f';ctx.fillRect(-4,2,8,r*.9);ctx.fillStyle=t.variant<.4?'#1e3929':t.variant<.75?'#23412d':'#2d4930';ctx.beginPath();ctx.arc(-r*.22,-r*.14,r*.78,0,Math.PI*2);ctx.arc(r*.28,-r*.2,r*.72,0,Math.PI*2);ctx.arc(0,-r*.48,r*.72,0,Math.PI*2);ctx.fill();ctx.fillStyle='rgba(105,141,78,.32)';ctx.beginPath();ctx.arc(-r*.25,-r*.47,r*.44,Math.PI*1.05,Math.PI*1.9);ctx.fill();ctx.fillStyle='#172c20';ctx.beginPath();ctx.arc(r*.4,-r*.08,r*.35,0,Math.PI*2);ctx.fill();ctx.restore()}
  function drawDino(){ctx.save();ctx.translate(dino.x,dino.y);ctx.rotate(dino.angle);const bob=Math.sin(dino.step)*2;ctx.fillStyle='#08100c88';ctx.beginPath();ctx.ellipse(1,15,32,17,0,0,Math.PI*2);ctx.fill();ctx.translate(0,bob);ctx.fillStyle='#39493b';ctx.beginPath();ctx.moveTo(-12,-12);ctx.lineTo(-50,-5);ctx.lineTo(-66,1);ctx.lineTo(-37,6);ctx.lineTo(-12,7);ctx.ellipse(1,0,25,17,-.1,0,Math.PI*2);ctx.fill();ctx.fillStyle='#58694b';ctx.beginPath();ctx.ellipse(3,-5,19,11,-.1,0,Math.PI*2);ctx.fill();ctx.fillStyle='#43533e';ctx.beginPath();ctx.moveTo(10,-10);ctx.lineTo(24,-14);ctx.lineTo(34,-12);ctx.lineTo(47,-8);ctx.lineTo(40,-1);ctx.lineTo(24,1);ctx.lineTo(16,9);ctx.closePath();ctx.fill();ctx.fillStyle='#28372d';ctx.beginPath();ctx.moveTo(26,0);ctx.lineTo(45,-1);ctx.lineTo(38,3);ctx.lineTo(28,3);ctx.fill();ctx.fillStyle='#f1bd75';ctx.shadowColor='#f1bd75';ctx.shadowBlur=8;ctx.beginPath();ctx.arc(30,-9,2.1,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;for(const x of [-8,12]){ctx.strokeStyle='#303c30';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(x,11);ctx.lineTo(x-4+Math.sin(dino.step)*2,20);ctx.stroke();ctx.strokeStyle='#847453';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-6,20);ctx.lineTo(x+1,20);ctx.stroke()}ctx.fillStyle='#c2b889';for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(-17+i*8,-14);ctx.lineTo(-13+i*8,-20);ctx.lineTo(-9+i*8,-13);ctx.fill()}ctx.restore()}
  function drawPlayer(p){if(!p.alive)return;ctx.save();ctx.translate(p.x,p.y);ctx.fillStyle='#07100b99';ctx.beginPath();ctx.ellipse(0,9,12,7,0,0,Math.PI*2);ctx.fill();if(p.invuln>0&&Math.floor(animation*12)%2===0)ctx.globalAlpha=.38;ctx.rotate(p.angle+Math.PI/2);ctx.fillStyle=p.id===1?'#c0c68b':'#83b4b0';ctx.beginPath();ctx.ellipse(0,0,8,11,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#343d32';ctx.fillRect(-6,1,12,6);ctx.fillStyle='#d4be91';ctx.beginPath();ctx.arc(0,-6,5.2,0,Math.PI*2);ctx.fill();ctx.fillStyle='#20271e';ctx.fillRect(-4,-12,8,3);ctx.restore();ctx.fillStyle=p.id===1?'#e6e8c8':'#bce6e1';ctx.font='8px "DM Mono"';ctx.textAlign='center';ctx.fillText(p.id===1?'YOU':'P2',p.x,p.y-18);if(p.hp<100){ctx.fillStyle='#111a14';ctx.fillRect(p.x-12,p.y+15,24,3);ctx.fillStyle=p.hp<40?'#f16e58':'#c7e36a';ctx.fillRect(p.x-12,p.y+15,24*p.hp/100,3)}}
  function drawMapDetails(){ctx.save();ctx.globalAlpha=.72;ctx.fillStyle='#d3c591';ctx.font='8px "DM Mono"';ctx.textAlign='center';ctx.fillText('OLD SERVICE ROAD',494,420);ctx.fillText('NORTH TRAIL',861,295);ctx.fillText('CAMP CLEARING',918,578);ctx.fillStyle='#8da98b';ctx.font='15px "DM Mono"';ctx.fillText('N',1196,55);ctx.strokeStyle='#a9bc9a';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(1196,62);ctx.lineTo(1196,82);ctx.moveTo(1196,62);ctx.lineTo(1192,68);ctx.moveTo(1196,62);ctx.lineTo(1200,68);ctx.stroke();ctx.restore()}
  function frame(now){const dt=Math.min((now-lastFrame)/1000,.04);lastFrame=now;if(mode==='playing')update(dt);draw();requestAnimationFrame(frame)}
  updateUI();requestAnimationFrame(frame);
})();
