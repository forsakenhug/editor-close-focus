import assert from 'node:assert/strict';
import test, { before, after } from 'node:test';
import { pathToFileURL } from 'node:url';
import { checkEditorClose } from './check.mjs';
const pw = await import(process.env.PLAYWRIGHT_ENTRY
  ? pathToFileURL(process.env.PLAYWRIGHT_ENTRY).href : 'playwright');
const engine = process.env.CLOSE_BROWSER || 'msedge';
let browser;
before(async () => { browser = engine === 'msedge' ? await pw.chromium.launch({ channel: 'msedge' }) : await pw[engine].launch(); });
after(async () => { await browser?.close(); });

async function fixture(t, mode = 'fixed', action = 'escape') {
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.setContent(`
    <button id="previous">Previous</button><section id="panel">
    <button id="trigger">Edit status</button><div id="editor" hidden><button id="option">Ready</button></div>
    <button id="next">Next in panel</button></section>
    <style>#editor{transition:opacity 140ms linear} #editor.closing{opacity:0}</style>
    <script>
    const trigger = document.querySelector('#trigger'), editor = document.querySelector('#editor');
    const option = document.querySelector('#option'), next = document.querySelector('#next');
    const mode = ${JSON.stringify(mode)};
    trigger.onclick = () => { editor.hidden = false; option.focus(); };
    function closeEditor() {
      if (mode === 'stays-open') return;
      // A one-frame probe runs while the closing editor still owns focus.
      if (mode === 'early') requestAnimationFrame(() => {
        if (document.activeElement === document.body) trigger.focus();
      });
      if (mode === 'reordered') next.tabIndex = -1;
      const finish = () => {
        editor.hidden = true;
        if (mode === 'wrong') next.focus();
        else if (mode !== 'early') trigger.focus();
      };
      if (mode === 'immediate') finish();
      else {
        editor.addEventListener('transitionend', finish, { once: true });
        editor.classList.add('closing');
      }
    }
    option.onclick = closeEditor;
    option.onkeydown = event => {
      if (event.key === 'Escape') { event.stopPropagation(); closeEditor(); }
    };
    </script>
  `);
  return () => checkEditorClose(page, {
    trigger: page.locator('#trigger'), editor: page.locator('#editor'), next: page.locator('#next'),
    close: () => action === 'pointer' ? page.locator('#option').click()
      : page.keyboard.press(action === 'enter' ? 'Enter' : 'Escape'),
    timeout: 750,
  });
}

for (const action of ['escape', 'enter', 'pointer']) {
  test(`restores after the CSS exit via ${action}`, async t => { await (await fixture(t, 'fixed', action))(); });
}
test('also handles an immediate close', async t => { await (await fixture(t, 'immediate'))(); });
test('catches the one-frame probe racing the exit', async t => {
  await assert.rejects(await fixture(t, 'early'), /without restoring focus/);
});
test('catches focus moving to the wrong control', async t => {
  await assert.rejects(await fixture(t, 'wrong'), /without restoring focus/);
});
test('catches a broken continuation order', async t => {
  await assert.rejects(await fixture(t, 'reordered'), /Tab after closing/);
});
test('does not pass if the editor never closes', async t => {
  await assert.rejects(await fixture(t, 'stays-open'), /waitFor/);
});

test('can focus the next row when the original row was deleted', async t => {
  const page = await browser.newPage();
  page.setDefaultTimeout(1200);
  t.after(() => page.close());
  await page.setContent(`<div id="row"><button id="trigger">Track menu</button><div id="menu" hidden><button id="delete">Delete track</button></div></div><button id="replacement">Next track</button><button id="after">Mute</button><script>
    const menu=document.querySelector('#menu'), output=document.querySelector('#replacement');
    document.querySelector('#trigger').onclick=()=>{ menu.hidden=false; menu.querySelector('button').focus(); };
    menu.querySelector('button').onclick=()=>{ document.querySelector('#row').remove(); output.focus(); };
  </script>`);
  await checkEditorClose(page, {
    trigger:page.locator('#trigger'), editor:page.locator('#menu'), focusAfter:page.locator('#replacement'),
    next:page.locator('#after'), close:()=>page.keyboard.press('Enter'),
  });
});

test('does not silently accept page focus when the focused row is removed', async t => {
  const page = await browser.newPage();
  page.setDefaultTimeout(1200);
  t.after(() => page.close());
  await page.setContent(`<div id="row"><button id="trigger">Track menu</button><div id="menu" hidden><button id="delete">Delete track</button></div></div><button id="replacement">Next track</button><script>
    const menu=document.querySelector('#menu');
    document.querySelector('#trigger').onclick=()=>{ menu.hidden=false; menu.querySelector('button').focus(); };
    menu.querySelector('button').onclick=()=>document.querySelector('#row').remove();
  </script>`);
  await assert.rejects(checkEditorClose(page, {
    trigger:page.locator('#trigger'), editor:page.locator('#menu'), focusAfter:page.locator('#replacement'),
    close:()=>page.keyboard.press('Enter'),
  }), /without moving focus to the expected control/);
});

async function layeredFixture(t, mode, entry, exit) {
  const page = await browser.newPage({ viewport: {width:320,height:568}, reducedMotion: 'reduce' });
  t.after(() => page.close());
  await page.setContent(
    '<button id="menu">Menu</button><button id="guest">Guest book</button><button id="next">Info</button>' +
    '<nav hidden><button id="open">Projects</button></nav><article hidden tabindex="-1"><div id="paper" tabindex="0" style="height:180px;overflow:auto"><div style="height:1400px">Long text</div></div><button id="back">Back to booth</button></article><button id="backdrop" hidden>Backdrop</button>' +
    '<script>const mode='+JSON.stringify(mode)+';let nav=document.querySelector("nav"),book=document.querySelector("article"),paper=document.querySelector("#paper"),menu=document.querySelector("#menu"),guest=document.querySelector("#guest"),backdrop=document.querySelector("#backdrop");let opener;menu.onclick=()=>{nav.hidden=false;nav.querySelector("button").focus()};function show(from){opener=from;nav.hidden=true;book.hidden=false;backdrop.hidden=false;(mode==="scroll" ? book : paper).focus();}document.querySelector("#open").onclick=()=>show(menu);guest.onclick=()=>show(guest);function close(){book.hidden=true;backdrop.hidden=true;if(mode==="ok"||mode==="scroll")opener.focus();}document.querySelector("#back").onclick=close;backdrop.onclick=close;book.onkeydown=e=>{if(e.key==="Escape")close()};</script>'
  );
  const trigger=page.locator(entry==='menu'?'#menu':'#guest');
  return () => checkEditorClose(page,{
    trigger,
    editor:page.locator('article'),
    open:async()=>{
      await page.keyboard.press('Enter');
      if(entry==='menu')await page.keyboard.press('Enter');
    },
    beforeClose:async()=>{
      const paper=page.locator('#paper');
      assert.ok(await paper.evaluate(el=>el===document.activeElement),'Scroll region did not receive initial focus');
      await page.keyboard.press('ArrowDown');
      await page.waitForFunction(()=>document.querySelector('#paper').scrollTop>0,{},{timeout:1200});
    },
    close:()=>exit==='escape'?page.keyboard.press('Escape'):page.locator(exit==='back'?'#back':'#backdrop').click(),
    next:page.locator(entry==='menu'?'#guest':'#next'),
  });
}
for(const entry of ['menu','guest']) {
  for(const exit of ['escape','back','backdrop']) {
    test('layered '+entry+' restores focus via '+exit, async t=>{await(await layeredFixture(t,'ok',entry,exit))();});
  }
}
test('layered checker catches focus falling to body',async t=>{
  await assert.rejects(await layeredFixture(t,'lost','menu','escape'),/without restoring focus/);
});
test('layered checker catches wrong scroll focus before dismissal',async t=>{
  await assert.rejects(await layeredFixture(t,'scroll','menu','escape'),/Scroll region did not receive initial focus/);
});
