const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const pagePath = path.resolve(__dirname, '../index.html');
const source = fs.readFileSync(pagePath,'utf8');
assert.doesNotMatch(source, /\p{Script=Han}/u, 'the shipped game should use English throughout');
const model = source.match(/<script id="model">([\s\S]*?)<\/script>/)[1];
const game = source.match(/<script id="game-script">([\s\S]*?)<\/script>/)[1];
const {levels, solve, afterPour, won, pourAmount} = vm.runInNewContext(model+game.slice(0,game.indexOf('  const chapters ='))+'\nreturn {levels, solve, afterPour, won, pourAmount};})();');

const paths = levels.map((initial, i) => {
  assert.equal(initial.filter(t => !t.length).length,2);
  const counts = new Map();
  for (const t of initial) for (const color of t) counts.set(color,(counts.get(color)||0)+1);
  assert.equal(counts.size, initial.length-2);
  for (const sum of counts.values()) assert.equal(sum,4);
  const result = solve(initial, 8000);
  assert.equal(result.status,'solved',`level ${i+1}`);
  const final = result.moves.reduce((state,[from,to,n])=>{
    assert.equal(pourAmount(state,from,to),n);
    return afterPour(state,from,to,n);
  },initial);
  assert(won(final),`level ${i+1} solution`);
  return result.moves;
});
assert(paths.every((p,i)=>!i || p.length >= paths[i-1].length));
assert.equal(pourAmount([[0,1,1],[1,1,1]],0,1),1);
assert.equal(pourAmount([[0,1],[0]],0,1),0);
assert.equal(pourAmount([[0,1,1],[]],0,1),2);
assert.equal(pourAmount([[0,1,1],[1,1,1,1]],0,1),0);
assert.equal(pourAmount([[0,1,1],[]],1,0),0);
console.log('Solved all levels:',paths.map(p=>p.length).join(', '));

if (!process.argv.includes('--browser')) process.exit(0);

const {chromium} = require('playwright-core');

(async () => {
  const executablePath = process.env.TIDELAB_CHROMIUM_EXECUTABLE;
  const browser = await chromium.launch({headless:true, ...(executablePath ? {executablePath} : {})});
  try {
    const ctx = await browser.newContext({viewport:{width:1440,height:900}});
    const page = await ctx.newPage();
    const errors = [], requests = [];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>requests.push(r.url()));
    const url = pathToFileURL(pagePath).href;
    await page.goto(url);

    const tube = i => page.locator('.tube').nth(i);
    const moves = () => page.locator('#moves').textContent();
    const waitMoves = n => page.waitForFunction(n=>document.querySelector('#moves').textContent===String(n).padStart(2,'0'), n);
    const clickMove = async (a,b) => {await tube(a).click(); await tube(b).click();};
    if (process.argv.includes('--quick-input')) {
      await clickMove(0,3);
      await page.waitForSelector('#fx');
      await page.locator('.tube').evaluateAll(buttons=>{ buttons[1].click(); buttons[0].click(); });
      await page.waitForSelector('#fx',{state:'hidden'});
      assert.equal(await moves(),'02','both pours should count when the second pair is tapped during the first');
      await page.locator('#reset').click();
      await clickMove(0,3);
      await page.locator('.tube').evaluateAll(buttons=>{ buttons[3].click(); buttons[4].click(); });
      await waitMoves(2);
      assert.match(await tube(3).getAttribute('aria-label'),/empty/);
      assert.match(await tube(4).getAttribute('aria-label'),/Bay Blue, Bay Blue$/);
      await page.locator('#reset').click();
      await clickMove(0,3);
      await tube(1).click();
      await waitMoves(1);
      assert.equal(await tube(1).getAttribute('aria-pressed'),'true','a queued source remains selected after the animation');
      await tube(0).click();
      await waitMoves(2);
      console.log('Both rapid pours counted.');
      return;
    }
    assert.equal(await page.locator('.tube').count(),5);
    assert.equal(await moves(),'00');
    assert(await page.locator('#undo').isDisabled());
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    assert.equal(await page.title(),'Tide Lab');
    await tube(0).click();
    await page.getByRole('button',{name:'Rules',exact:true}).click();
    const rules = page.getByRole('dialog',{name:'How to Play'});
    assert(await rules.isVisible());
    const ruleText = await rules.innerText();
    assert.match(ruleText,/empty tube or one with the same top color and room left/);
    assert.match(ruleText,/four units/);
    await rules.getByRole('button',{name:'Got it'}).click();
    assert(!await rules.isVisible());
    assert.equal(await tube(0).getAttribute('aria-pressed'),'true');
    assert.equal(await moves(),'00');
    await page.keyboard.press('Escape');
    await tube(3).click();
    assert.match(await page.locator('#message').textContent(),/empty/);
    await tube(0).click(); await tube(1).click();
    assert.match(await page.locator('#message').textContent(),/is full/);
    assert.equal(await tube(1).getAttribute('aria-pressed'),'true');
    await page.keyboard.press('Escape');
    await page.locator('#hint').click();
    await page.waitForSelector('.hint-source');
    assert.match(await page.locator('#message').textContent(), /tube 01 into tube 04/);
    await clickMove(0,3);
    await page.waitForSelector('#fx');

    await waitMoves(1);
    assert.match(await tube(3).getAttribute('aria-label'),/Bay Blue, Bay Blue$/);
    await page.keyboard.press('z');
    await waitMoves(0);
    await clickMove(0,3);
    await waitMoves(1);
    await page.reload();
    assert.equal(await moves(),'01');
    await page.locator('#reset').click();
    await waitMoves(0);
    await clickMove(0,3);
    await page.waitForSelector('#fx');
    await page.setViewportSize({width:1000,height:820});
    await waitMoves(1);
    assert(!await page.locator('#fx').isVisible());
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('tidelab-water-sort-v1')).moves.length),1);
    await page.locator('#reset').click();
    await waitMoves(0);
    await clickMove(2,3);
    await waitMoves(1);
    await clickMove(2,4);
    await waitMoves(2);
    assert.match(await page.locator('#message').textContent(),/Poured 3 units/);
    await page.locator('#reset').click();
    await waitMoves(0);
    await clickMove(0,3);
    await waitMoves(1);
    await clickMove(1,0);
    await waitMoves(2);
    await clickMove(0,4);
    await waitMoves(3);
    assert.match(await tube(0).getAttribute('aria-label'),/empty/);
    assert.match(await tube(4).getAttribute('aria-label'),/Coral Orange, Coral Orange, Coral Orange, Coral Orange, sorted/);
    await page.locator('#reset').click();
    await waitMoves(0);
    for (const [i,[from,to]] of [[1,3],[2,4],[2,1]].entries()) {
      await clickMove(from,to);
      await waitMoves(i+1);
    }
    assert.match(await tube(1).getAttribute('aria-label'),/Bay Blue, Lemon Yellow, Lemon Yellow, Lemon Yellow$/);
    assert.match(await tube(2).getAttribute('aria-label'),/bottom to top, Lemon Yellow$/);
    await page.locator('#reset').click();
    await waitMoves(0);
    for (let i=0;i<paths[0].length;i++) {
      await clickMove(...paths[0][i]);
      await waitMoves(i+1);
    }
    assert(await page.locator('#win-dialog').isVisible());

    await page.locator('#win-next').click();
    assert.match(await page.locator('#level-title').textContent(),/02/);
    await page.locator('#map').click();
    assert.equal(await page.locator('.level-button').count(),18);
    assert.equal(await page.locator('.level-button:disabled').count(),16);
    await page.locator('.level-button').first().click();
    assert.match(await page.locator('#level-title').textContent(),/01/);
    await page.locator('#settings').click();
    await page.locator('#patterns').click();
    await page.locator('#sound').click();
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'),'true');
    await page.getByRole('button',{name:'Close settings'}).click();
    await page.reload();
    assert.equal(await page.locator('#patterns').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#progress-count').textContent(),'01 / 18');
    assert.equal(errors.length,0,errors.join('\n'));
    assert(requests.every(x => !/^https?:/.test(x)),requests.join('\n'));
    console.log('Offline: 1–4 units, animated pour, resize cancels animation with one commit, invalid moves, undo, hint, reset, unlock, settings, persistence.');

    const narrow = await browser.newContext({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:1,hasTouch:true,reducedMotion:'reduce'});
    const mobile = await narrow.newPage();
    await mobile.goto(url);

    const fitsPortrait = p => p.evaluate(()=>{
      const stage = document.querySelector('.stage').getBoundingClientRect();
      const board = document.querySelector('.board').getBoundingClientRect();
      const toolbar = document.querySelector('.toolbar').getBoundingClientRect();
      const tubes = [...document.querySelectorAll('.tube')].map(b=>b.getBoundingClientRect());
      return document.documentElement.scrollWidth===innerWidth && Math.abs(stage.width/stage.height-9/16)<.001 &&
        stage.top>=-1 && stage.bottom<=innerHeight+1 && toolbar.bottom<=stage.bottom && tubes.every(r=>
          r.left>=board.left && r.right<=board.right && r.top>=board.top && r.bottom<=board.bottom && r.width>=44 && r.height>=44);
    });
    assert(await fitsPortrait(mobile));
    assert.deepEqual(await mobile.locator('.tube-row').evaluateAll(r=>r.map(row=>row.children.length)),[3,2]);
    await mobile.emulateMedia({reducedMotion:'no-preference'});
    for (const i of [0,3,1,0]) await mobile.locator('.tube').nth(i).tap();
    await mobile.waitForFunction(()=>document.querySelector('#moves').textContent==='02');
    await mobile.locator('#reset').tap();
    await mobile.emulateMedia({reducedMotion:'reduce'});
    await mobile.locator('.tube').nth(0).tap();
    await mobile.locator('.tube').nth(3).tap();
    await mobile.waitForFunction(()=>document.querySelector('#moves').textContent==='01');
    assert(!await mobile.locator('#fx').isVisible());
    await mobile.evaluate(()=>{const record={level:17,best:Array.from({length:18},(_,i)=>i<17 ? 27 : null)}; localStorage.setItem('tidelab-water-sort-v1',JSON.stringify(record));});
    await mobile.reload();
    assert.equal(await mobile.locator('.tube').count(),10);
    assert.deepEqual(await mobile.locator('.tube-row').evaluateAll(r=>r.map(row=>row.children.length)),[2,3,2,3]);
    assert(await fitsPortrait(mobile));

    await mobile.locator('#hint').tap();
    await mobile.waitForSelector('.hint-source');
    for (let i=0;i<paths[17].length;i++) {
      const [from,to] = paths[17][i];
      await mobile.locator('.tube').nth(from).tap();
      await mobile.locator('.tube').nth(to).tap();
    }
    assert.match(await mobile.locator('#win-title').textContent(),/All Levels Complete!/);
    await mobile.locator('#win-next').tap();
    assert(await mobile.locator('#map-dialog').isVisible());
    assert.equal(await mobile.locator('.level-button:disabled').count(),0);
    assert.equal(await mobile.locator('#progress-count').textContent(),'18 / 18');
    console.log('Mobile emulation: rapid touch input, reduced motion, four-row layout and level 18 completion.');
    await mobile.keyboard.press('Escape');
    for (const [width,height] of [[320,568],[375,667],[390,693],[390,844],[700,820],[1440,900]]) {
      await mobile.setViewportSize({width,height});
      assert(await fitsPortrait(mobile),`level 18 portrait bounds at ${width}×${height}`);
    }
    await mobile.setViewportSize({width:320,height:568});
    await mobile.locator('#map').tap();
    assert(await mobile.locator('.level-button').evaluateAll(buttons=>buttons.every(b=>b.offsetWidth>=44 && b.offsetHeight>=44)));
    await mobile.getByRole('button',{name:'Close levels'}).tap();
    assert(await mobile.locator('.top-button').evaluateAll(buttons=>buttons.every(b=>b.offsetWidth>=44 && b.offsetHeight>=44)));
    await mobile.getByRole('button',{name:'Rules',exact:true}).tap();
    const mobileRules = mobile.getByRole('dialog',{name:'How to Play'});
    assert(await mobileRules.isVisible());
    await mobileRules.getByRole('button',{name:'Got it'}).tap();
    assert(!await mobileRules.isVisible());
    console.log('English rules, controls and accessibility labels verified on desktop and at 320 px.');
    console.log('9:16 layout verified at 320×568, 375×667, 390×693, 390×844, 700×820, and 1440×900.');
    await narrow.close();
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
