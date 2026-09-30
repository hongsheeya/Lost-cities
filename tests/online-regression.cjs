const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'msedge'});
 const context=await browser.newContext({viewport:{width:1440,height:1000}}),p=await context.newPage();
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('http://localhost:5173/');await p.locator('main[data-ready=true]').waitFor();
 await p.screenshot({path:'.sites-runtime/menu.png',fullPage:true});
 await p.getByRole('button',{name:'게임 방법'}).click();await p.getByRole('dialog').waitFor();await p.keyboard.press('Escape');
 if(!process.env.SKIP_AI){ await p.getByRole('button',{name:/AI와 플레이/}).click();await p.getByRole('button',{name:/탐험 시작/}).click();await p.locator('.hand .card').first().waitFor();
 await p.screenshot({path:'.sites-runtime/table.png',fullPage:true});
 let rounds=0,moves=0,played=false;
 while(rounds<3){
  if(await p.locator('.result').count()){rounds++;if(rounds===3)break;await p.getByRole('button',{name:/다음 라운드/}).click();continue;}
  const cards=p.locator('.hand .card:enabled');
  if(await cards.count()){
   await cards.first().click();const play=p.locator('.my-expeditions .expedition:enabled').first();
   if(!played&&await play.count()){await play.click();played=true;}else await p.getByRole('button',{name:/버림 더미에 선택한 카드 버리기/}).click();
   await p.getByRole('button',{name:'덱에서 가져오기',exact:true}).click();moves++;
  }else await p.waitForTimeout(100);
  assert.ok(moves<400);
 }
 assert.ok(played);await p.screenshot({path:'.sites-runtime/ai-result.png',fullPage:true});await p.getByRole('button',{name:/다시 플레이/}).click();await p.locator('.hand .card').first().waitFor();
 console.log('AI browser: 3 rounds, play/discard/draw, result, rematch passed',moves);
 await p.getByRole('button',{name:'나가기',exact:true}).click(); }
 await p.getByRole('button',{name:/친구와 온라인 플레이/}).click();await p.getByRole('button',{name:/새로운 방 만들기/}).click();await p.locator('.room-code').waitFor();const code=(await p.locator('.room-code').innerText()).trim();
 const c2=await browser.newContext({viewport:{width:390,height:844}}),q=await c2.newPage();q.on('pageerror',e=>errors.push(e.message));await q.goto('http://localhost:5173/');await q.locator('main[data-ready=true]').waitFor();await q.getByRole('button',{name:/친구와 온라인 플레이/}).click();await q.getByLabel('ROOM CODE').fill(code);await q.getByRole('button',{name:'참가하기',exact:true}).click();await q.locator('.room-code').waitFor();
 await p.getByRole('button',{name:/게임 시작/}).click();await q.locator('.hand').waitFor();await q.screenshot({path:'.sites-runtime/mobile-table.png',fullPage:true});
 const call=(page,b)=>page.evaluate(async b=>{const s=JSON.parse(localStorage.getItem('lost-cities-session'));const r=await fetch('/api/room',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${s.token}`},body:JSON.stringify({...b,code:s.code})});return {status:r.status,data:await r.json()};},b);
 const av=(await call(p,{type:'sync'})).data,bv=(await call(q,{type:'sync'})).data;
 assert.equal(av.game.players[1].hand.length,0);assert.equal(bv.game.players[0].hand.length,0);assert.ok(!('deck' in av.game));
 const attack=await call(p,{type:'action',gameId:av.game.id,revision:av.game.revision,action:{type:'play',cardId:bv.game.players[1].hand[0].id}});assert.equal(attack.status,400);
 const outTurn=await call(q,{type:'action',gameId:bv.game.id,revision:bv.game.revision,action:{type:'discard',cardId:bv.game.players[1].hand[0].id}});assert.equal(outTurn.status,400);
 const score=await call(p,{type:'action',gameId:av.game.id,revision:av.game.revision,action:{type:'score',score:1000}});assert.equal(score.status,400);
 await q.reload();await q.locator('.hand').waitFor();assert.equal((await call(q,{type:'sync'})).data.game.id,av.game.id);
 let onlineRounds=0,onlineMoves=0;
 while(onlineRounds<3){
  if(await p.locator('.result').count()){onlineRounds++;if(onlineRounds===3)break;await p.getByRole('button',{name:/다음 라운드/}).click();await p.locator('.hand').waitFor();continue;}
  let active=null;for(const page of [p,q])if(await page.locator('.hand .card:enabled').count()){active=page;break;}
  if(!active){await p.waitForTimeout(100);continue;}
  await active.locator('.hand .card:enabled').first().click();
  if(onlineMoves===0)await active.locator('.my-expeditions .expedition:enabled').first().click();else await active.getByRole('button',{name:/버림 더미에 선택한 카드 버리기/}).click();
  await active.getByRole('button',{name:'덱에서 가져오기',exact:true}).click();onlineMoves++;if(onlineMoves%20===0)console.log("online moves",onlineMoves);
  assert.ok(onlineMoves<300);
 }
 await q.locator('.result').waitFor();const af=(await call(p,{type:'sync'})).data,bf=(await call(q,{type:'sync'})).data;assert.deepEqual(af.game.results,bf.game.results);assert.equal(af.game.results.length,3);
 await p.screenshot({path:'.sites-runtime/online-result.png',fullPage:true});
 await q.getByRole('button',{name:'나가기',exact:true}).click();await q.getByRole('button',{name:/친구와 온라인 플레이/}).waitFor();
 await p.getByRole('alert').filter({hasText:'방이 종료'}).waitFor();await p.getByRole('button',{name:'메인 메뉴',exact:true}).click();await p.getByRole('button',{name:/친구와 온라인 플레이/}).waitFor();
 assert.equal(await p.evaluate(()=>localStorage.getItem('lost-cities-session')),null);console.log('Closed-room result exit works for guest and host');
 const overflow=await q.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);assert.equal(overflow,false);
 console.log('Online browser: 3 rounds, sync, secure projections, attacks, refresh, mobile, closed-room exit passed',onlineMoves);
 assert.deepEqual(errors,[]);console.log('No browser runtime errors.');await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});



