// Real local form/controller with authored source/Auth responses. External
// requests are blocked; transfer never reaches a real account or database.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const film = { id: 'imdb:tt1596343', imdbId: 'tt1596343', title: 'Fast Five', year: 2011 };
const href = 'https://tv.apple.com/ua/movie/authored-first/umc.cmc.authoredfirst?at=First%2fCase&x=1&x=2#Exact';
const secondHref = 'https://tv.apple.com/ua/movie/authored-second/umc.cmc.authoredsecond?at=Second%2fCase&x=1&x=2#Exact';
const oldHref = 'https://manual.example.invalid/old?case=%2f#Keep';
const row = (url = href, id = 'first') => ({ id: 'authored:' + id, filmId: film.id, identityStatus: 'matched', country: 'UA',
  provider: { key: 'appletvplus', sourceName: 'Apple TV+' }, provenance: { source: 'AUTHORED' },
  access: { state: 'reported', value: 'subscription' }, audio: { state: 'reported-positive' },
  subtitles: { state: 'reported-positive' }, conflicts: [], link: { href: url } });
const sdk = `
window.authoredLogin=false; window.authoredDBWrites=[]; window.authoredRole='owner';
window.supabase={createClient:()=>({auth:{
  getSession:async()=>({data:{session:authoredLogin?{access_token:'AUTHORED',user:{id:'authored-user'}}:null}}),
  getUser:async()=>({data:{user:authoredLogin?{id:'authored-user'}:null}}),
  onAuthStateChange:fn=>{window.authoredAuthEvent=fn;return{data:{subscription:{unsubscribe(){}}}}}
},from:name=>({select:()=>{const q={eq:()=>q,maybeSingle:async()=>({data:{role:authoredRole}}),
  single:async()=>({data:{display_name:'Authored'}})};return q;},
  insert:fields=>{authoredDBWrites.push({name,fields});throw Error('Authored Save forbidden');},
  update:fields=>{authoredDBWrites.push({name,fields});throw Error('Authored Save forbidden');}
})})};`;

test('transfer UX in the real local form: fast path, replacement, retained URL and accessible return',
  { skip: !process.env.PLAYWRIGHT_MODULE_PATH, timeout: 240000 }, async t => {
    if (process.env.M4_SCREENSHOT_DIR) await mkdir(process.env.M4_SCREENSHOT_DIR, { recursive: true });
    const root = resolve(import.meta.dirname, '..');
    const server = createServer(async (req, res) => {
      try {
        const file = resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
        if (!file.startsWith(root + sep)) throw Error('outside fixture');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', ({ '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml' })[extname(file)] ?? 'text/plain');
        res.end(await readFile(file));
      } catch { res.writeHead(404).end(); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(() => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE_PATH).href);
    const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true });
    t.after(() => browser.close());

    async function setup(t, width, options = {}) {
      const state = { discoveries: 0, applyChecks: 0, mode: 'allow', pending: [], remote: [],
        rows: options.rows ?? [row()] };
      const context = await browser.newContext({ viewport: { width, height: width <= 480 ? 812 : 900 }, serviceWorkers: 'block' });
      t.after(async () => { state.pending.splice(0).forEach(resolve => resolve()); await context.close(); });
      await context.addInitScript(() => {
        const realNow = Date.now.bind(Date); window.authoredOffset = 0;
        Date.now = () => realNow() + window.authoredOffset;
      });
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.hostname === 'cdn.jsdelivr.net') return route.fulfill({ contentType: 'text/javascript', body: sdk });
        if (url.origin !== origin) { state.remote.push(url.hostname); return route.abort(); }
        if (url.pathname === '/.netlify/functions/media-advice') {
          const request = route.request().postDataJSON();
          if (request.action === 'apply-capability') {
            state.applyChecks++;
            if (state.mode === 'hold') await new Promise(resolve => state.pending.push(resolve));
            return route.fulfill(state.mode === 'deny' ? { status: 403, json: { status: 'access-unavailable' } } : { json: { mykola_media_advice: true } });
          }
          if (request.action !== 'discover') return route.fulfill({ json: { mykola_media_advice: true } });
          state.discoveries++;
          return route.fulfill({ json: { result: { film, rows: state.rows, sources: [], unmapped: [],
            capabilities: { mykola_media_advice: true, mykola_media_advice_diagnostics: false } } } });
        }
        return route.continue();
      });
      const page = await context.newPage();
      page.on('dialog', dialog => dialog.accept());
      await page.goto(origin + '/app.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !!mediaAdviceController && !!mediaAdviceAccessPreparation);
      await page.evaluate(({ film, options }) => {
        document.getElementById('appLoader').style.display = 'none'; mainView.style.display = 'block';
        currentUser = { id: 'authored-user' }; currentRole = 'owner'; currentGroupId = 'authored-group'; authoredLogin = true;
        const selected = { id: 'authored-list', group_id: 'authored-group', imdb_url: `https://imdb.com/title/${film.imdbId}`,
          title: film.title, year: film.year, status: options.status ?? 'wishlist', recommended_medium: options.medium ?? '',
          purchase_url: options.url ?? '', owned_medium: 'Blu-ray', added_by: 'Authored owner' };
        movies = [selected];
        if (options.add) {
          resetFormMode(); formPanel.style.display = 'block'; showAddFormButton.style.display = 'none';
          document.getElementById('imdb_url').value = selected.imdb_url;
          document.getElementById('title').value = selected.title; document.getElementById('year').value = selected.year;
          document.getElementById('recommended_medium').value = selected.recommended_medium;
          document.getElementById('purchase_url').value = selected.purchase_url;
          document.getElementById('added_by').value = selected.added_by;
          establishMediaAdvice();
        } else startEditMovie('authored-list');
      }, { film, options: { add: !!options.add, medium: options.medium, url: options.url, status: options.status } });
      await page.evaluate(() => prepareMediaAdviceAccess({ force: true }));
      await page.locator('#mediaAdviceEntry').click();
      await page.getByRole('button', { name: 'Обрати', exact: true }).waitFor();
      return { page, state };
    }
    const choose = page => page.getByRole('button', { name: 'Обрати', exact: true });
    const apply = page => page.getByRole('button', { name: 'Перенести в картку', exact: true });
    const back = page => page.getByRole('button', { name: 'Назад до порад', exact: true });
    async function returned(page, state, medium, url, { unchanged = false, add = false } = {}) {
      await page.waitForFunction(() => !mediaAdviceController.dialog.open);
      assert.equal(await page.locator('#recommended_medium').inputValue(), medium);
      assert.equal(await page.locator('#purchase_url').inputValue(), url);
      assert.equal(await page.locator('#recommended_medium').isEditable(), true);
      assert.equal(await page.locator('#purchase_url').isEditable(), true);
      const notice = page.locator('#mediaAdviceTransferStatus');
      assert.equal(await notice.isVisible(), true);
      assert.equal(await notice.getAttribute('role'), 'status');
      assert.equal(await notice.getAttribute('aria-live'), 'polite');
      assert.equal(await notice.getAttribute('aria-atomic'), 'true');
      assert.equal(await notice.evaluate(e => e === document.activeElement), true);
      const text = await notice.innerText();
      if (unchanged) assert.match(text, /вже|не змін/i, 'same values are described truthfully');
      else {
        assert.match(text, /перенес/i);
        assert.ok(text.includes(add ? 'Додати' : 'Зберегти зміни'), 'use the actual current form button');
      }
      assert.equal(await page.evaluate(() => authoredDBWrites.length), 0, 'transfer does not Save');
      assert.equal(state.discoveries, 1);
      assert.deepEqual(state.remote, []);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
    const cases = [
      { name: 'new card empty fields', add: true, changes: false },
      { name: 'existing card empty fields', changes: false },
      { name: 'same medium adds only URL', medium: 'Apple TV / iTunes', changes: false },
      { name: 'same values', medium: 'Apple TV / iTunes', url: href, changes: false, unchanged: true },
      { name: 'replace only medium', medium: 'DVD', url: href, changes: ['recommended_medium'] },
      { name: 'replace only URL', medium: 'Apple TV / iTunes', url: oldHref, changes: ['purchase_url'] },
      { name: 'replace both fields', medium: 'DVD', url: oldHref, changes: ['recommended_medium', 'purchase_url'] },
      { name: 'missing URL keeps old', medium: 'DVD', url: oldHref, rows: [row(null)], changes: ['recommended_medium'], retained: true },
      { name: 'unsafe URL keeps old', medium: 'DVD', url: oldHref, rows: [row('javascript:alert(1)')], changes: ['recommended_medium'], retained: true },
      { name: 'missing URL same medium is no-op', medium: 'Apple TV / iTunes', url: oldHref, rows: [row(null)], changes: false, retained: true, unchanged: true },
      { name: 'explicit clear', medium: 'Apple TV / iTunes', url: oldHref, rows: [row(null)], clear: true, changes: ['purchase_url'] },
      { name: 'non-wishlist medium becomes editable', status: 'watched', changes: false },
      { name: 'exact selected second URL', rows: [row(), row(secondHref, 'second')], changes: false, second: true },
    ];
    for (const width of [375, 1280]) for (const scenario of cases) await t.test(`${scenario.name} / ${width}px`, async t => {
      const { page, state } = await setup(t, width, scenario);
      if (scenario.second) {
        const select = page.locator('.media-advice-link-select');
        assert.equal(await select.locator('option').count(), 2);
        for (const value of ['1', '0', '1']) await select.selectOption(value);
      }
      if (scenario.clear) {
        const clear = page.locator('.media-advice-actions input[type=checkbox]');
        assert.equal(await clear.isChecked(), false);
        assert.match(await page.locator('.media-advice-actions').innerText(), /очистити.*посилання/i);
        await clear.check();
      }
      await choose(page).focus(); await page.keyboard.press('Enter');
      if (scenario.changes) {
        const preview = page.locator('.media-advice-preview');
        assert.equal(await preview.getByRole('heading', { name: 'Оновити картку?', exact: true }).count(), 1);
        assert.equal(await preview.locator('h3').evaluate(e => e === document.activeElement), true);
        const text = await preview.innerText();
        assert.equal(text.includes('Рекомендований носій:'), scenario.changes.includes('recommended_medium'));
        assert.equal(await preview.locator('.media-advice-preview-links').count(), scenario.changes.includes('purchase_url') ? 1 : 0);
        assert.doesNotMatch(text, /Тип доступу:|Джерело:|Українське аудіо:|Українські субтитри:/);
        if (scenario.name === 'replace both fields' && process.env.M4_SCREENSHOT_DIR) {
          await page.locator('.media-advice-dialog').screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/transfer-replacement-${width}.png`, animations: 'disabled' });
        }
        if (scenario.changes.includes('purchase_url')) {
          assert.doesNotMatch(text, /https?:/);
          await preview.getByText('Повні адреси', { exact: true }).click();
          assert.ok((await preview.innerText()).includes(scenario.url));
          if (!scenario.clear) assert.ok((await preview.innerText()).includes(href));
        }
        assert.equal(await page.locator('.media-advice-dialog').evaluate(e => e.scrollWidth <= e.clientWidth), true);
        assert.equal(await page.evaluate(() => authoredDBWrites.length), 0);
        await apply(page).click();
      } else assert.equal(await page.locator('.media-advice-preview').count(), 0);
      const outputURL = scenario.clear ? '' : scenario.retained ? oldHref : scenario.second ? secondHref : href;
      await returned(page, state, 'Apple TV / iTunes', outputURL, scenario);
      if (scenario.name === 'replace both fields' && process.env.M4_SCREENSHOT_DIR) {
        await page.locator('#movieForm').screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/transfer-returned-form-${width}.png`, animations: 'disabled' });
      }
      if (scenario.status) assert.deepEqual(await page.evaluate(() => [document.getElementById('status').value, document.getElementById('owned_medium').value]), ['watched', 'Blu-ray']);
      if (scenario.retained) assert.ok((await page.locator('#mediaAdviceTransferStatus').innerText()).includes('посилання'));
      await page.clock.install(); await page.clock.fastForward(60000);
      assert.equal(await page.locator('#mediaAdviceTransferStatus').isVisible(), true, 'notice has no short dismissal timer');
      await page.locator('#mediaAdviceEntry').click();
      assert.equal(state.discoveries, 1, 'returning preserves the previous result');
      if (scenario.second) assert.equal(await page.locator('.media-advice-link-select').inputValue(), '1');
    });

    for (const mode of ['fast-form-edit', 'fast-cancel', 'fast-group', 'fast-user', 'fast-rights', 'fast-denied', 'fast-stale', 'fast-double', 'replace-cancel', 'replace-edit', 'selection-changed']) await t.test(`pending guards: ${mode}`, async t => {
      const replacing = mode.startsWith('replace-');
      const { page, state } = await setup(t, 375, { medium: replacing ? 'DVD' : '', url: replacing ? oldHref : '', rows: mode === 'selection-changed' ? [row(), row(secondHref, 'second')] : undefined });
      state.mode = 'hold';
      await choose(page).click();
      if (replacing) await apply(page).click();
      await page.waitForFunction(() => document.querySelector('.media-advice-dialog').open);
      while (state.applyChecks !== 1) await new Promise(resolve => setTimeout(resolve, 5));
      if (mode === 'fast-double') { await choose(page).evaluate(e => e.click()); assert.equal(state.applyChecks, 1); }
      if (mode.endsWith('form-edit') || mode === 'replace-edit') await page.evaluate(() => document.getElementById('purchase_url').value = 'https://manual.example.invalid/changed');
      if (mode.endsWith('cancel')) {
        if (replacing) await back(page).click(); else await page.keyboard.press('Escape');
      }
      if (mode === 'fast-group') await page.evaluate(() => { currentGroupId = 'different-group'; mediaAdviceController.refresh(); });
      if (mode === 'fast-user') await page.evaluate(() => { currentUser = { id: 'another-user' }; mediaAdviceController.refresh(); });
      if (mode === 'fast-rights') await page.evaluate(() => { currentRole = 'viewer'; mediaAdviceController.editingAccessChanged(); });
      if (mode === 'fast-stale') await page.evaluate(() => { authoredOffset = 31 * 60 * 1000; });
      if (mode === 'fast-denied') state.mode = 'deny';
      if (mode === 'selection-changed') await page.locator('.media-advice-link-select').selectOption('1');
      state.pending.splice(0).forEach(resolve => resolve());
      if (mode === 'fast-double') await returned(page, state, 'Apple TV / iTunes', href);
      else {
        await page.waitForTimeout(60);
        assert.equal(await page.locator('#recommended_medium').inputValue(), replacing ? 'DVD' : '');
        assert.equal(await page.locator('#purchase_url').inputValue(), mode.endsWith('form-edit') || mode === 'replace-edit' ? 'https://manual.example.invalid/changed' : replacing ? oldHref : '');
        assert.equal(await page.locator('#mediaAdviceTransferStatus').isVisible(), false);
      }
      assert.equal(await page.evaluate(() => authoredDBWrites.length), 0);
      assert.equal(state.discoveries, 1); assert.deepEqual(state.remote, []);
    });

    for (const width of [375, 1280]) await t.test(`stale fast-path candidate must be reviewed / ${width}px`, async t => {
      const { page, state } = await setup(t, width);
      await page.evaluate(async () => { authoredOffset = 31 * 60 * 1000; await mediaAdviceController.refresh(); });
      assert.equal(await page.locator('.media-advice-stale').isVisible(), true);
      await choose(page).click();
      const preview = page.locator('.media-advice-preview');
      assert.equal(await preview.isVisible(), true);
      assert.match(await preview.innerText(), /попередні результати|актуальність/i);
      assert.equal(state.applyChecks, 0, 'stale candidate cannot enter fast authorization');
      await back(page).click();
      assert.equal(await page.locator('.media-advice-stale').isVisible(), true);
      assert.equal(await choose(page).evaluate(e => e === document.activeElement), true);
      await choose(page).click(); await apply(page).click();
      await returned(page, state, 'Apple TV / iTunes', href);
    });
  });
