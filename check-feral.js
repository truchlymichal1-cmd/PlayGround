const { chromium } = require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
 const errors=[];page.on('console',m=>{if(m.type()==='error')errors.push('console '+m.text())});page.on('pageerror',e=>errors.push('pageerror '+e));
 await page.goto('http://127.0.0.1:4173',{waitUntil:'networkidle'});
 await page.screenshot({path:'/tmp/feral-title-desktop.png',fullPage:true});
 await page.click('#start-btn'); await page.waitForTimeout(800);
 await page.screenshot({path:'/tmp/feral-game-desktop.png',fullPage:true});
 console.log(JSON.stringify({titleHidden:await page.locator('#title-screen').evaluate(e=>e.hidden),hudHidden:await page.locator('#top-hud').evaluate(e=>e.hidden),objective:await page.locator('#objective').textContent(),canvas:await page.locator('#game').boundingBox(),errors}));
 await browser.close();
})();
