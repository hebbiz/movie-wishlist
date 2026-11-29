import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { pathToFileURL } from 'node:url';

test('pending authorization cannot apply a revoked selection token', { skip: !process.env.PLAYWRIGHT_MODULE_PATH }, async t => {
  const root = resolve(import.meta.dirname, '..');
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path === '/') return res.end('<button id="entry">Entry</button><input id="medium" value="DVD"><input id="url" value="https://old.example/"><div id="other">OTHER CHAT</div>');
    const file = resolve(root, '.' + path);
    if (!file.startsWith(root + (process.platform === 'win32' ? '\\' : '/'))) return res.writeHead(403).end();
    try { res.setHeader('content-type', extname(file) === '.mjs' ? 'text/javascript' : 'text/plain'); res.end(await readFile(file)); } catch { res.writeHead(404).end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => new Promise(r => { server.closeAllConnections(); server.close(r); }));
  const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE_PATH).href);
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true });
  t.after(() => browser.close());
  for (const mode of ['cancel', 'escape', 'close', 'new-selection', 'form-edit', 'apply']) await t.test(mode, async t => {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 } }); t.after(() => page.close());
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.evaluate(async () => {
      const { createMediaAdvice } = await import('/src/media-advice/media-advice.mjs');
      const row = { id: 'authored', identityStatus: 'matched', provider: { key: 'apple', name: 'Apple TV Store' }, link: { href: 'https://click.justwatch.com/a?authored=%2F&ref=EXACT' } };
      const other = {...row,id:'authored-tracking',link:{href:'https://click.justwatch.com/other?ref=AUTHOR%2fONLY'}};
      window.writes = 0; window.sourceCalls = 0;
      window.authoredOpened=[];window.open=(...args)=>{authoredOpened.push(args);return null;};
      window.control = createMediaAdvice({ document, entry: document.querySelector('#entry'),
        context: () => ({ userId: 'u', groupId: 'g', imdbId: 'tt1234567', formSession: 's' }), capability: async () => true,
        validateApply: () => new Promise(r => window.releaseApply = r),
        discover: async () => { window.sourceCalls++; return { rows: [row,other] }; },
        readForm: () => ({ recommended_medium: document.querySelector('#medium').value, purchase_url: document.querySelector('#url').value }),
        writeForm: fields => { window.writes++; document.querySelector('#medium').value = fields.recommended_medium; document.querySelector('#url').value = fields.purchase_url; },
      });
    });
    await page.locator('#entry').click();
    await page.getByRole('button', { name: 'Обрати', exact: true }).waitFor();
    assert.equal(await page.locator('.media-advice-row').count(),1);
    assert.equal(await page.locator('.media-advice-variant-select').count(),0);
    assert.equal(await page.locator('.media-advice-row input[type=checkbox]').count(),0);
    await page.getByRole('button',{name:'Відкрити посилання',exact:true}).click();
    assert.deepEqual(await page.evaluate(()=>authoredOpened),[['https://click.justwatch.com/a?authored=%2F&ref=EXACT','_blank','noopener,noreferrer']]);
    assert.equal(await page.evaluate(()=>writes),0);
    assert.equal(await page.evaluate(()=>sourceCalls),1);
    await page.getByRole('button', { name: 'Обрати', exact: true }).click();
    assert.match(await page.locator('.media-advice-preview').innerText(),/Посилання буде замінено\./);
    assert.doesNotMatch(await page.locator('.media-advice-preview').innerText(),/https?:/);
    assert.equal(await page.locator('.media-advice-preview details').evaluate(e=>e.open),false);
    await page.locator('.media-advice-preview').getByText('Повні адреси',{exact:true}).click();
    const addresses=await page.locator('.media-advice-preview details').innerText();
    assert.ok(addresses.includes('https://old.example/'));
    assert.ok(addresses.includes('https://click.justwatch.com/a?authored=%2F&ref=EXACT'));
    await page.getByRole('button', { name: 'Перенести в картку' }).click();
    await page.waitForFunction(() => typeof releaseApply === 'function');
    if (mode === 'cancel' || mode === 'new-selection') await page.getByRole('button', { name: 'Назад до порад' }).click();
    if (mode === 'escape') await page.keyboard.press('Escape');
    if (mode === 'close') await page.evaluate(() => control.dialog.close());
    if (mode === 'new-selection') await page.getByRole('button', { name: 'Обрати', exact: true }).click();
    if (mode === 'form-edit') await page.evaluate(() => document.querySelector('#url').value = 'https://manual.example/');
    await page.evaluate(async () => { releaseApply(true); await new Promise(r => setTimeout(r, 0)); });
    await page.waitForTimeout(250);
    const applied=mode==='apply';
    assert.equal(await page.evaluate(() => writes), applied ? 1 : 0);
    assert.equal(await page.locator('#medium').inputValue(), applied ? 'Apple TV / iTunes' : 'DVD');
    assert.equal(await page.locator('#url').inputValue(), mode === 'apply' ? 'https://click.justwatch.com/a?authored=%2F&ref=EXACT' : mode === 'form-edit' ? 'https://manual.example/' : 'https://old.example/');
    assert.equal(await page.evaluate(() => sourceCalls), 1);
    assert.equal(await page.locator('#other').textContent(), 'OTHER CHAT');
  });

  for (const mode of ['timeout-fast', 'timeout-replacement', 'closing-cancel', 'closing-selection', 'closing-form-edit', 'closing-rights', 'closing-context', 'reduced-apply']) await t.test(mode, async t => {
    const page = await browser.newPage({ viewport: { width: 375, height: 812 }, reducedMotion: mode === 'reduced-apply' ? 'reduce' : 'no-preference' });
    t.after(() => page.close());
    await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
    await page.goto(`http://127.0.0.1:${server.address().port}`);
    await page.addStyleTag({ content: await readFile(resolve(root, 'styles.css'), 'utf8') });
    await page.evaluate(async mode => {
      const { createMediaAdvice } = await import('/src/media-advice/media-advice.mjs');
      const row = { id: 'authored:pending', identityStatus: 'matched', country: 'UA', provider: { key: 'apple', sourceName: 'Apple TV Store' },
        link: { href: 'https://click.justwatch.com/a?authored=%2F&ref=EXACT#Keep' } };
      window.writes = 0; window.sourceCalls = 0; window.pendingCalls = []; window.transfers = []; window.canWrite = true;
      window.scope = { userId: 'u', groupId: 'g', imdbId: 'tt1234567', formSession: 's' };
      if (mode === 'timeout-fast') { document.querySelector('#medium').value = ''; document.querySelector('#url').value = ''; }
      window.control = createMediaAdvice({ document, entry: document.querySelector('#entry'), context: () => scope,
        capability: async () => true, canApply: () => canWrite,
        validateApply: (context, { signal }) => new Promise(resolve => pendingCalls.push({ signal, resolve })),
        discover: async () => { sourceCalls++; return { rows: [row] }; },
        readForm: () => ({ recommended_medium: document.querySelector('#medium').value, purchase_url: document.querySelector('#url').value }),
        writeForm: fields => { writes++; document.querySelector('#medium').value = fields.recommended_medium; document.querySelector('#url').value = fields.purchase_url; },
        onTransfer: value => transfers.push({ changed: value.changed, dialogOpen: control.dialog.open }),
      });
    }, mode);
    await page.locator('#entry').click();
    await page.getByRole('button', { name: 'Обрати', exact: true }).waitFor();
    if (mode !== 'timeout-fast') await page.getByRole('button', { name: 'Обрати', exact: true }).click();
    const trigger = page.getByRole('button', { name: mode === 'timeout-fast' ? 'Обрати' : 'Перенести в картку', exact: true });
    const now = await page.evaluate(() => Date.now()); await page.clock.install({ time: now });
    const installedNow = await page.evaluate(() => Date.now()); await page.clock.pauseAt(installedNow + 1000);
    const waitFor = async predicate => {
      for (let attempt = 0; attempt < 100; attempt++) {
        if (await page.evaluate(predicate)) return;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      assert.fail('standalone controller state did not settle');
    };
    await trigger.evaluate(button => button.click());
    await waitFor(() => pendingCalls.length === 1);
    assert.equal(await page.evaluate(() => pendingCalls[0].signal instanceof AbortSignal), true);
    assert.equal(await trigger.getAttribute('aria-busy'), 'true');
    if (mode.startsWith('timeout-')) {
      await page.clock.fastForward(4999);
      assert.equal(await page.evaluate(() => writes), 0); assert.equal(await trigger.isDisabled(), true);
      assert.equal(await page.evaluate(() => pendingCalls[0].signal.aborted), false);
      await page.clock.fastForward(1);
      await waitFor(() => !!document.querySelector('.media-advice-notice')?.textContent.includes('Не вдалося перевірити доступ'));
      assert.equal(await page.evaluate(() => pendingCalls[0].signal.aborted), true);
      await page.evaluate(() => pendingCalls[0].resolve(true));
      await page.clock.fastForward(1000);
      assert.equal(await page.evaluate(() => writes), 0); assert.equal(await page.evaluate(() => transfers.length), 0);
      assert.equal(await page.locator('[data-apply-pending],[data-media-advice-closing]').count(), 0);
      // A fresh explicit choice retries authorization only, retaining discovery.
      await page.getByRole('button', { name: 'Обрати', exact: true }).evaluate(button => button.click());
      if (mode === 'timeout-replacement') await page.getByRole('button', { name: 'Перенести в картку', exact: true }).evaluate(button => button.click());
      await waitFor(() => pendingCalls.length === 2);
      await page.evaluate(() => pendingCalls[1].resolve(true));
      await waitFor(() => control.dialog.dataset.mediaAdviceClosing === 'true');
      assert.equal(await page.evaluate(() => writes), 0);
      await page.clock.fastForward(180);
      await waitFor(() => !control.dialog.open);
      assert.equal(await page.evaluate(() => writes), 1);
      assert.deepEqual(await page.evaluate(() => transfers), [{ changed: true, dialogOpen: false }]);
      assert.equal(await page.locator('#url').inputValue(), 'https://click.justwatch.com/a?authored=%2F&ref=EXACT#Keep');
    } else {
      await page.evaluate(() => pendingCalls[0].resolve(true));
      if (mode === 'reduced-apply') {
        await waitFor(() => !control.dialog.open);
        assert.equal(await page.evaluate(() => writes), 1);
        assert.deepEqual(await page.evaluate(() => transfers), [{ changed: true, dialogOpen: false }]);
        assert.equal(await page.locator('[data-media-advice-closing]').count(), 0);
      } else {
        await waitFor(() => control.dialog.dataset.mediaAdviceClosing === 'true');
        await page.clock.fastForward(90);
        assert.equal(await page.evaluate(() => writes), 0); assert.equal(await page.evaluate(() => transfers.length), 0);
        await page.evaluate(mode => {
          if (mode === 'closing-cancel') control.dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
          if (mode === 'closing-selection') [...control.dialog.querySelectorAll('button')].find(button => button.textContent === 'Назад до порад').click();
          if (mode === 'closing-form-edit') document.querySelector('#url').value = 'https://manual.example/during-close?exact=%2f#Keep';
          if (mode === 'closing-rights') { canWrite = false; control.editingAccessChanged(); }
          if (mode === 'closing-context') { scope = { ...scope, groupId: 'other' }; control.refresh(); }
        }, mode);
        if (mode === 'closing-selection') await page.getByRole('button', { name: 'Обрати', exact: true }).evaluate(button => button.click());
        await page.clock.fastForward(1000);
        assert.equal(await page.evaluate(() => writes), 0); assert.equal(await page.evaluate(() => transfers.length), 0);
        assert.equal(await page.locator('#medium').inputValue(), 'DVD');
        assert.equal(await page.locator('#url').inputValue(), mode === 'closing-form-edit' ? 'https://manual.example/during-close?exact=%2f#Keep' : 'https://old.example/');
        assert.equal(await page.evaluate(() => pendingCalls[0].signal.aborted), true);
        assert.equal(await page.locator('[data-apply-pending],[data-media-advice-closing]').count(), 0);
      }
    }
    assert.equal(await page.evaluate(() => sourceCalls), 1); assert.equal(await page.locator('#other').textContent(), 'OTHER CHAT');
  });
});

