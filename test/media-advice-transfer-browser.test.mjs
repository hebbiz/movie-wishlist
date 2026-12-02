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
function compositeColor(foreground, background) {
  const channels = foreground.match(/[\d.]+/g).map(Number), behind = background.match(/[\d.]+/g).slice(0, 3).map(Number);
  const alpha = channels[3] ?? 1;
  return `rgb(${channels.slice(0, 3).map((value, index) => value * alpha + behind[index] * (1 - alpha)).join(', ')})`;
}
function contrastRatio(foreground, background) {
  const luminance = color => color.match(/[\d.]+/g).slice(0, 3).map(Number)
    .map(value => value / 255).map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [.2126, .7152, .0722][index], 0);
  const values = [luminance(compositeColor(foreground, background)), luminance(background)].sort((a, b) => b - a);
  return (values[0] + .05) / (values[1] + .05);
}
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
  { skip: !process.env.PLAYWRIGHT_MODULE_PATH, timeout: 480000 }, async t => {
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

    async function activate(page, target, method) {
      if (method === 'touch') {
        await target.scrollIntoViewIfNeeded();
        const rect = await target.boundingBox(); assert.ok(rect);
        await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
      } else {
        await target.focus(); await page.keyboard.press('Enter');
      }
    }

    async function setup(t, width, options = {}) {
      const state = { discoveries: 0, applyChecks: 0, mode: 'allow', pending: [], remote: [],
        before: { recommended_medium: options.medium ?? '', purchase_url: options.url ?? '' },
        rows: options.rows ?? [row()] };
      const context = await browser.newContext({ viewport: { width, height: options.height ?? (width <= 480 ? 812 : 900) },
        isMobile: !!options.isMobile, hasTouch: !!options.isMobile,
        deviceScaleFactor: options.deviceScaleFactor ?? 1,
        reducedMotion: options.reducedMotion ?? 'no-preference', serviceWorkers: 'block' });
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
          cancelEditButton.style.display = 'block';
          document.getElementById('imdb_url').value = selected.imdb_url;
          document.getElementById('title').value = selected.title; document.getElementById('year').value = selected.year;
          document.getElementById('recommended_medium').value = selected.recommended_medium;
          document.getElementById('purchase_url').value = selected.purchase_url;
          document.getElementById('added_by').value = selected.added_by;
          establishMediaAdvice();
        } else startEditMovie('authored-list');
      }, { film, options: { add: !!options.add, medium: options.medium, url: options.url, status: options.status } });
      await page.evaluate(() => prepareMediaAdviceAccess({ force: true }));
      if (options.entryAtTop) state.beforeOpening = await page.evaluate(() => {
        // Authored long content represents an ordinary populated movie grid.
        // Capture the negative viewport control and open in the same browser
        // task: locator auto-scrolling must not reposition the entry between.
        const spacer = document.createElement('div'); spacer.style.height = '1500px'; spacer.setAttribute('aria-hidden', 'true');
        mainView.append(spacer);
        const entry = document.getElementById('mediaAdviceEntry');
        entry.scrollIntoView({ block: 'start', behavior: 'instant' });
        // The compact entry may begin just above the URL field's bottom edge.
        // Establish the intended offscreen control explicitly at every width;
        // do not rely on the former full-width button's position below it.
        const targetBottom = Math.max(...['recommended_medium', 'purchase_url'].map(id => document.getElementById(id).getBoundingClientRect().bottom));
        if (targetBottom >= 0) window.scrollBy(0, targetBottom + 12);
        const before = ['recommended_medium', 'purchase_url'].map(id => {
          const rect = document.getElementById(id).getBoundingClientRect(); return { id, top: rect.top, bottom: rect.bottom };
        });
        entry.focus({ preventScroll: true }); entry.click(); return before;
      });
      else if (options.inputMethod === 'keyboard') {
        await page.locator('#purchase_url').focus(); await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'mediaAdviceEntry', 'ordinary Tab navigation reaches the advice entry');
        assert.equal(await page.locator('#mediaAdviceEntry').evaluate(button => button.matches(':focus-visible')), true);
        // Chromium reports this 1.5px CSS outline as 1px at both tested DPRs.
        const entryFocus = await page.locator('#mediaAdviceEntry').evaluate(button => {
          const style = getComputedStyle(button);
          return { width: style.outlineWidth, offset: style.outlineOffset, kind: style.outlineStyle,
            color: style.outlineColor, background: getComputedStyle(formPanel).backgroundColor };
        });
        assert.deepEqual({ width: entryFocus.width, offset: entryFocus.offset, kind: entryFocus.kind }, { width: '1px', offset: '2px', kind: 'solid' },
        'keyboard focus remains visible with the lighter form accent at the selected pixel density');
        assert.ok(contrastRatio(entryFocus.color, entryFocus.background) >= 3, 'keyboard focus retains contrast against the card');
        await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'added_by', 'Tab continues to the next ordinary form field');
        await page.keyboard.press('Shift+Tab');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'mediaAdviceEntry', 'ordinary Shift+Tab also reaches the advice entry');
        assert.equal(await page.locator('#mediaAdviceEntry').evaluate(button => button.matches(':focus-visible')), true);
        await page.keyboard.press('Enter');
      } else if (options.inputMethod === 'neutral-input') {
        // A non-focusing activation begins with the input active. Returning
        // must still avoid reopening its keyboard. This authored DOM lifecycle
        // is not a claim about physical Safari.
        await page.locator('#purchase_url').focus();
        await page.locator('#mediaAdviceEntry').evaluate(button => button.click());
      } else if (options.inputMethod === 'touch') await activate(page, page.locator('#mediaAdviceEntry'), 'touch');
      else await page.locator('#mediaAdviceEntry').click();
      await page.getByRole('button', { name: 'Обрати', exact: true }).waitFor();
      return { page, state };
    }
    const choose = page => page.getByRole('button', { name: 'Обрати', exact: true });
    const apply = page => page.getByRole('button', { name: 'Перенести в картку', exact: true });
    const back = page => page.getByRole('button', { name: 'Назад до порад', exact: true });
    const accents = page => page.locator('.media-advice-transferred-field');
    const announcement = page => page.locator('#mediaAdviceTransferAnnouncement');
    async function watchReturnFocus(page) {
      await page.evaluate(() => {
        window.authoredReturnFocusEvents = [];
        document.addEventListener('focusin', event => authoredReturnFocusEvents.push({
          id: event.target.id, tag: event.target.tagName, dialogOpen: mediaAdviceController.dialog.open,
        }), { capture: true });
      });
    }
    async function assertNoEntryOrHeadingReturnFocus(page) {
      const events = await page.evaluate(() => authoredReturnFocusEvents);
      assert.equal(events.filter(event => ['mediaAdviceEntry', 'formTitle'].includes(event.id)).length, 0,
        `return never focuses the advice entry or card heading, including native close restoration: ${JSON.stringify(events)}`);
    }
    async function highlightedFields(page) { return accents(page).evaluateAll(fields => fields.map(field => field.id).sort()); }
    async function feedbackStructure(page) {
      const structure = await page.locator('#mediaAdviceTransferStatus').evaluate(element => {
        const style = getComputedStyle(element);
        return { previous: element.previousElementSibling?.id, role: element.getAttribute('role'), live: element.getAttribute('aria-live'),
          atomic: element.getAttribute('aria-atomic'), hidden: element.hasAttribute('hidden'), ariaHidden: element.getAttribute('aria-hidden'), tabindex: element.getAttribute('tabindex'),
          background: style.backgroundColor, border: style.borderStyle };
      });
      assert.deepEqual(structure, { previous: 'submitButton', role: null, live: null, atomic: null,
        hidden: false, ariaHidden: 'true', tabindex: null, background: 'rgba(0, 0, 0, 0)', border: 'none' }, 'visual hint reserves space after Save without a separate colored panel or duplicated AT content');
      assert.deepEqual(await announcement(page).evaluate(element => ({ previous: element.previousElementSibling?.id,
        role: element.getAttribute('role'), live: element.getAttribute('aria-live'), atomic: element.getAttribute('aria-atomic'),
        hidden: element.hasAttribute('hidden'), className: element.className })), {
        previous: 'mediaAdviceTransferStatus', role: 'status', live: 'polite', atomic: 'true', hidden: false, className: 'media-advice-sr-only'
      }, 'a separate always-mounted live region announces the hint once');
      assert.equal(await page.locator('#submitButton').evaluate(button =>
        (button.getAttribute('aria-describedby') ?? '').split(/\s+/).some(id => ['mediaAdviceTransferStatus', 'mediaAdviceTransferAnnouncement'].includes(id))), false,
      'Save focus must not repeat the live hint through aria-describedby');
    }
    async function feedbackLayout(page) {
      return page.evaluate(() => {
        const hint = document.getElementById('mediaAdviceTransferStatus'), cancel = document.getElementById('cancelEditButton');
        return { form: movieForm.getBoundingClientRect().height, panel: formPanel.getBoundingClientRect().height,
          hint: hint.getBoundingClientRect().height, cancel: cancel.getBoundingClientRect().top + scrollY };
      });
    }
    async function assertLayoutStable(page, before) {
      const after = await feedbackLayout(page);
      for (const key of Object.keys(before)) assert.ok(Math.abs(after[key] - before[key]) <= 0.5,
        `${key} geometry remains stable throughout prepared hint, fade and focus`);
    }
    async function assertFeedbackCleared(page) {
      assert.equal(await page.locator('#mediaAdviceTransferStatus').textContent(), '');
      assert.equal(await announcement(page).textContent(), '');
      assert.equal(await page.locator('#mediaAdviceTransferStatus').evaluate(element =>
        ['is-pending', 'is-revealing', 'is-success'].some(name => element.classList.contains(name))), false);
      assert.deepEqual(await highlightedFields(page), []);
    }
    async function hintPhase(page, currentTime) {
      const effect = await page.locator('#mediaAdviceTransferStatus').evaluate((element, currentTime) => {
        const animations = element.getAnimations().filter(animation => animation instanceof CSSAnimation && animation.effect.getTiming().duration === 800);
        if (animations.length !== 1) throw Error('Expected exactly one real800ms hint CSSAnimation');
        const animation = animations[0], frames = animation.effect.getKeyframes().map(frame => ({ offset: frame.computedOffset, opacity: frame.opacity }));
        // CSS uses the compositor clock; hold a real animation phase without
        // inserting replacement styles or racing host rendering time.
        animation.pause(); animation.currentTime = currentTime;
        return { duration: animation.effect.getTiming().duration, frames, opacity: getComputedStyle(element).opacity };
      }, currentTime);
      assert.deepEqual({ duration: effect.duration, frames: effect.frames }, {
        duration: 800, frames: [{ offset: 0, opacity: '0' }, { offset: 1, opacity: '1' }]
      });
      return Number(effect.opacity);
    }
    async function feedbackVisible(page) {
      const geometry = await page.evaluate(() => ['submitButton', 'mediaAdviceTransferStatus'].map(id => {
        const rect = document.getElementById(id).getBoundingClientRect();
        return { id, top: rect.top, bottom: rect.bottom, viewport: window.innerHeight };
      }));
      for (const rect of geometry) assert.ok(rect.top >= -0.5 && rect.bottom <= rect.viewport + 0.5,
        `${rect.id} stays vertically visible after automatic focus`);
    }
    async function returnViewport(page) {
      return page.evaluate(() => {
        const viewport = visualViewport, top = viewport?.offsetTop ?? 0, height = viewport?.height ?? innerHeight;
        const rect = element => { const value = element.getBoundingClientRect(); return { top: value.top, bottom: value.bottom, height: value.height }; };
        const root = document.scrollingElement ?? document.documentElement;
        return { top, bottom: top + height, height, width: innerWidth, y: scrollY, maxY: Math.max(0, root.scrollHeight - root.clientHeight),
          panel: rect(formPanel), save: rect(submitButton), hint: rect(document.getElementById('mediaAdviceTransferStatus')),
          cancel: rect(cancelEditButton), fields: ['recommended_medium', 'purchase_url'].map(id => ({ id, ...rect(document.getElementById(id)) })) };
      });
    }
    function assertMobileReturnViewport(after, before, { noOp = false } = {}) {
      assert.ok(after.width <= 480);
      if (before.panel.height <= before.height + 0.5) {
        const targetY = Math.min(Math.max(0, before.y + before.panel.top - before.top), before.maxY);
        assert.ok(Math.abs(after.y - targetY) <= 1, 'a fitting mobile card aligns to the visual viewport top within document scroll bounds');
        assert.ok(after.panel.top >= after.top - 1 && after.panel.bottom <= after.bottom + 1, 'the complete mobile card fits onscreen');
      } else {
        assert.ok(after.panel.height > after.height + 0.5, 'oversized card fallback does not compress or hide the form');
        for (const field of noOp ? [] : after.fields) assert.ok(field.top >= after.top && field.bottom <= after.bottom,
          `${field.id} remains in the oversized card's nearest transfer range`);
      }
      for (const key of ['save', 'hint', 'cancel']) assert.ok(after[key].height > 0 && after[key].top >= after.top - 1 && after[key].bottom <= after.bottom + 1,
        `${key} remains onscreen after mobile return`);
    }
    async function eventually(page, predicate, message) {
      for (let attempt = 0; attempt < 100; attempt++) {
        if (await page.evaluate(predicate)) return;
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      assert.fail(message);
    }
    async function pauseClock(page) {
      const now = await page.evaluate(() => Date.now());
      await page.clock.install({ time: now });
      const installedNow = await page.evaluate(() => Date.now());
      // Browser protocol scheduling under parallel load can exceed100ms.
      // No app request is in flight here; this buffer remains within freshness.
      await page.clock.pauseAt(installedNow + 1000);
    }
    async function finishReveal(page) {
      for (let elapsed = 0; elapsed <= 700; elapsed += 16) {
        if (!await page.evaluate(() => !!mediaAdviceTransferFeedback?.scrolling)) return;
        await page.clock.runFor(16);
      }
      assert.fail('owned viewport reveal should finish within its600ms sequence and initial frame');
    }
    async function beginAccent(page) {
      await finishReveal(page);
      // The normal accent intentionally starts after two paint frames. Move
      // the paused browser clock to the actual accent start. The prefilled
      // visual hint deliberately exists before these paint frames.
      for (let elapsed = 0; elapsed <= 50; elapsed++) {
        if (await accents(page).count() || await announcement(page).textContent()) return;
        await page.clock.runFor(1);
      }
      assert.fail('accent or immediate no-op/reduced-motion hint should begin within two frames');
    }
    async function transferWithoutReplacement(page, { advanceFrames = true, advanceClosing = true } = {}) {
      await choose(page).evaluate(button => button.click());
      await eventually(page, () => !mediaAdviceController.dialog.open || mediaAdviceController.dialog.dataset.mediaAdviceClosing === 'true',
        'authorized transfer should begin closing without committing the form early');
      if (!advanceClosing) return;
      if (await page.evaluate(() => mediaAdviceController.dialog.open)) await page.clock.fastForward(180);
      await eventually(page, () => !mediaAdviceController.dialog.open, 'authorized transfer should return to the local form');
      if (advanceFrames) await beginAccent(page);
    }
    async function localOnly(page, state, expectedURL = href) {
      assert.equal(await page.locator('#purchase_url').inputValue(), expectedURL);
      assert.equal(await page.evaluate(() => authoredDBWrites.length), 0, 'feedback never performs Save');
      assert.equal(state.discoveries, 1, 'feedback never repeats discovery');
      assert.deepEqual(state.remote, []);
    }
    async function watchLateSaveFocus(page) {
      await page.evaluate(() => {
        window.authoredLateSaveFocusCalls = 0;
        const nativeFocus = HTMLElement.prototype.focus;
        HTMLElement.prototype.focus = function (...args) {
          if (this.id === 'submitButton') authoredLateSaveFocusCalls++;
          return nativeFocus.apply(this, args);
        };
      });
    }
    async function focusSnapshot(page) {
      return page.evaluate(() => {
        const active = document.activeElement;
        return { id: active.id, visible: active.getClientRects().length > 0 && getComputedStyle(active).visibility !== 'hidden' };
      });
    }
    async function assertNoLateSaveFocus(page, previous) {
      assert.equal(await page.evaluate(() => authoredLateSaveFocusCalls), 0, 'cleanup never attempts to focus Save, even while it is hidden');
      const next = await page.evaluate(() => ({ id: document.activeElement.id, body: document.activeElement === document.body }));
      if (previous.visible) assert.equal(next.id, previous.id);
      else assert.ok(next.id === previous.id || next.body, 'a hidden focused child may be blurred natively to BODY');
    }
    async function applyGeometry(trigger) {
      return trigger.evaluate(button => {
        const dialog = button.closest('dialog'), rect = element => {
          if (!element) return null; const value = element.getBoundingClientRect();
          return { top: value.top, left: value.left, width: value.width, height: value.height };
        };
        return { dialog: rect(dialog), answer: rect(dialog.querySelector('.media-advice-answer')),
          preview: rect(dialog.querySelector('.media-advice-preview')), button: rect(button), scroll: dialog.scrollTop, window: scrollY,
          notice: dialog.querySelector('.media-advice-notice')?.textContent ?? '' };
      });
    }
    function assertApplyGeometry(actual, expected) {
      for (const key of ['dialog', 'answer', 'preview', 'button']) {
        if (expected[key] === null) assert.equal(actual[key], null);
        else for (const dimension of Object.keys(expected[key])) assert.ok(Math.abs(actual[key][dimension] - expected[key][dimension]) <= 0.5,
          `${key}.${dimension} stays fixed while authorization is pending and the same view fades`);
      }
      assert.equal(actual.scroll, expected.scroll); assert.equal(actual.window, expected.window); assert.equal(actual.notice, expected.notice);
    }
    async function returned(page, state, medium, url, { unchanged = false, add = false } = {}) {
      await page.waitForFunction(() => !mediaAdviceController.dialog.open);
      assert.equal(await page.locator('#recommended_medium').inputValue(), medium);
      assert.equal(await page.locator('#purchase_url').inputValue(), url);
      assert.equal(await page.locator('#recommended_medium').isEditable(), true);
      assert.equal(await page.locator('#purchase_url').isEditable(), true);
      const notice = page.locator('#mediaAdviceTransferStatus');
      const output = { recommended_medium: medium, purchase_url: url };
      const changed = Object.keys(output).filter(field => output[field] !== state.before[field]).sort();
      if (changed.length) await page.waitForFunction(() => !!document.querySelector('.media-advice-transferred-field'));
      assert.deepEqual(await highlightedFields(page), changed, 'only fields whose local values actually changed receive the accent');
      await feedbackStructure(page);
      await page.waitForFunction(() => document.activeElement === document.getElementById('submitButton'));
      await feedbackVisible(page);
      assert.deepEqual(await highlightedFields(page), [], 'normal-motion accent ends before Save receives focus');
      assert.equal(await notice.isVisible(), true);
      assert.equal(await notice.evaluate(element => getComputedStyle(element).opacity), '1');
      assert.equal(await notice.evaluate(element => getComputedStyle(element).color), unchanged ? 'rgb(185, 185, 185)' : 'rgb(188, 224, 187)');
      const text = await notice.innerText();
      assert.equal(await announcement(page).textContent(), text);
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
        await page.screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/transfer-returned-form-${width}.png`, animations: 'disabled' });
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
        await page.waitForTimeout(260);
        assert.equal(await page.locator('#recommended_medium').inputValue(), replacing ? 'DVD' : '');
        assert.equal(await page.locator('#purchase_url').inputValue(), mode.endsWith('form-edit') || mode === 'replace-edit' ? 'https://manual.example.invalid/changed' : replacing ? oldHref : '');
        await assertFeedbackCleared(page);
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

    for (const width of [375, 1280]) await t.test(`changed-field accent then compact Save hint / ${width}px`, async t => {
      const { page, state } = await setup(t, width);
      await pauseClock(page);
      await page.evaluate(() => {
        window.authoredFeedbackWrites = []; window.authoredFeedbackScrolls = []; window.authoredFeedbackFocus = [];
        const hint = document.getElementById('mediaAdviceTransferStatus'), live = document.getElementById('mediaAdviceTransferAnnouncement');
        window.authoredHintObserver = new MutationObserver(records => {
          for (const record of records) if (live.textContent.trim()) authoredFeedbackWrites.push(live.textContent);
        });
        authoredHintObserver.observe(live, { childList: true, characterData: true, subtree: true });
        const nativeScroll = Element.prototype.scrollIntoView;
        Element.prototype.scrollIntoView = function (options) {
          if (['submitButton', 'mediaAdviceTransferStatus'].includes(this.id)) authoredFeedbackScrolls.push({ id: this.id, options });
          return nativeScroll.call(this, options);
        };
        const nativeFocus = HTMLElement.prototype.focus;
        HTMLElement.prototype.focus = function (options) {
          if (this.id === 'submitButton') {
            const buttonRect = this.getBoundingClientRect(), hintRect = hint.getBoundingClientRect();
            authoredFeedbackFocus.push({ visible: buttonRect.top >= 0 && hintRect.bottom <= innerHeight,
              preventScroll: options?.preventScroll, announcementBeforeFocus: live.textContent });
          }
          return nativeFocus.call(this, options);
        };
      });
      await transferWithoutReplacement(page, { advanceFrames: false });
      const prepared = await feedbackLayout(page);
      assert.ok(prepared.hint > 0, 'exact visual hint height is reserved before the restored form paints');
      assert.match(await page.locator('#mediaAdviceTransferStatus').textContent(), /Пораду перенесено/);
      assert.equal(await page.locator('#mediaAdviceTransferStatus').evaluate(element => getComputedStyle(element).opacity), '0');
      if (process.env.M4_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/transfer-stage-${width}-prepared.png` });
      await beginAccent(page);
      assert.deepEqual(await highlightedFields(page), ['purchase_url', 'recommended_medium']);
      await feedbackStructure(page);
      assert.equal(await announcement(page).textContent(), '', 'prepared visual content is not announced prematurely');
      assert.equal(await page.evaluate(() => authoredFeedbackWrites.length), 0);
      assert.notEqual(await page.evaluate(() => document.activeElement.id), 'submitButton');
      const accentStyle = await page.locator('#purchase_url').evaluate(element => {
        const style = getComputedStyle(element); return { animation: style.animationName, duration: style.animationDuration, border: style.borderColor };
      });
      assert.notEqual(accentStyle.animation, 'none');
      assert.equal(accentStyle.duration, '2.4s');
      await page.clock.fastForward(1199);
      await assertLayoutStable(page, prepared);
      assert.equal(await announcement(page).textContent(), '');
      assert.equal(await page.locator('#mediaAdviceTransferStatus').evaluate(element => getComputedStyle(element).opacity), '0');
      assert.equal(await page.evaluate(() => authoredFeedbackWrites.length), 0);
      assert.notEqual(await page.evaluate(() => document.activeElement.id), 'submitButton');
      await page.clock.fastForward(1);
      assert.equal(await hintPhase(page, 0), 0);
      assert.equal(await announcement(page).textContent(), '', 'visual reveal does not announce speech that later focus could interrupt');
      await assertLayoutStable(page, prepared);
      if (process.env.M4_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/transfer-stage-${width}-1200-controlled-phase0.png` });
      const partialOpacity = await hintPhase(page, 400);
      assert.ok(partialOpacity > 0 && partialOpacity < 1, 'the actual hint animation has a gradual intermediate phase');
      await page.clock.fastForward(800);
      assert.equal(await hintPhase(page, 800), 1);
      assert.equal(await announcement(page).textContent(), '');
      assert.notEqual(await page.evaluate(() => document.activeElement.id), 'submitButton');
      await assertLayoutStable(page, prepared);
      if (process.env.M4_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/transfer-stage-${width}-2000-controlled-phase800.png` });
      await page.clock.fastForward(399);
      if (width === 1280) await page.evaluate(() => {
        const button = document.getElementById('submitButton').getBoundingClientRect();
        window.scrollTo(0, Math.max(0, window.scrollY + button.top - innerHeight / 2));
      });
      await page.clock.fastForward(1);
      assert.deepEqual(await highlightedFields(page), []);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
      await feedbackVisible(page);
      await assertLayoutStable(page, prepared);
      assert.match(await page.locator('#mediaAdviceTransferStatus').innerText(), /Пораду перенесено.*Натисніть «Зберегти зміни»/);
      const movement = await page.evaluate(() => ({ focus: authoredFeedbackFocus, scrolls: authoredFeedbackScrolls, writes: authoredFeedbackWrites }));
      assert.equal(movement.writes.length, 1, 'completion updates the nonempty live region exactly once');
      assert.deepEqual(movement.focus.map(call => call.preventScroll), [true]);
      assert.deepEqual(movement.focus.map(call => call.announcementBeforeFocus), [''], 'the one announcement follows the final focus attempt');
      assert.ok(movement.scrolls.length <= 1, 'automatic focus reveals Save/hint at most once');
      if (movement.focus[0].visible) assert.equal(movement.scrolls.length, 0, 'already visible Save/hint preserves the viewport');
      if (width === 1280) assert.equal(movement.focus[0].visible, true, 'desktop control explicitly exercises the already-visible case');
      for (const call of movement.scrolls) assert.deepEqual(call.options, { block: 'nearest', behavior: 'instant' });
      if (process.env.M4_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/transfer-stage-${width}-2400.png` });
      await page.clock.fastForward(60000);
      assert.match(await page.locator('#mediaAdviceTransferStatus').innerText(), /перенесено/);
      assert.equal(await page.evaluate(() => authoredFeedbackWrites.length), 1, 'persistent hint is not reannounced by another nonempty update');
      await localOnly(page, state);
    });

    for (const width of [375, 1280]) await t.test(`reduced motion has immediate hint/focus and static accent / ${width}px`, async t => {
      const { page, state } = await setup(t, width, { reducedMotion: 'reduce' });
      await pauseClock(page); await transferWithoutReplacement(page);
      assert.deepEqual(await highlightedFields(page), ['purchase_url', 'recommended_medium']);
      assert.deepEqual(await accents(page).evaluateAll(fields => fields.map(field => getComputedStyle(field).animationName)), ['none', 'none']);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
      assert.match(await page.locator('#mediaAdviceTransferStatus').innerText(), /перенесено/);
      await feedbackStructure(page);
      assert.equal(await announcement(page).textContent(), await page.locator('#mediaAdviceTransferStatus').textContent());
      assert.equal(await page.locator('#mediaAdviceTransferStatus').evaluate(element => getComputedStyle(element).animationName), 'none');
      await page.clock.fastForward(699); assert.equal(await accents(page).count(), 2);
      await page.clock.fastForward(1); assert.equal(await accents(page).count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
      await localOnly(page, state);
    });

    await t.test('same values receive immediate truthful hint and focus without an accent', async t => {
      const { page, state } = await setup(t, 375, { medium: 'Apple TV / iTunes', url: href });
      await pauseClock(page); await transferWithoutReplacement(page);
      assert.deepEqual(await highlightedFields(page), []);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
      assert.match(await page.locator('#mediaAdviceTransferStatus').innerText(), /вже є у формі.*не змінено/);
      assert.equal(await announcement(page).textContent(), await page.locator('#mediaAdviceTransferStatus').textContent());
      await page.clock.fastForward(1000);
      assert.deepEqual(await highlightedFields(page), []);
      await localOnly(page, state);
    });

    await t.test('a repeated transfer restarts only the newly changed field accent and pending focus', async t => {
      const { page, state } = await setup(t, 375);
      await pauseClock(page); await transferWithoutReplacement(page);
      await page.clock.fastForward(300);
      await page.locator('#mediaAdviceEntry').evaluate(button => button.click());
      await eventually(page, () => !!document.querySelector('.media-advice-actions'), 'retained result should reopen');
      await assertFeedbackCleared(page);
      // The user clears one local field; selecting the retained exact row fills it again.
      await page.evaluate(() => document.getElementById('purchase_url').value = '');
      await transferWithoutReplacement(page);
      assert.deepEqual(await highlightedFields(page), ['purchase_url']);
      await page.clock.fastForward(1199);
      assert.equal(await announcement(page).textContent(), '', 'the cancelled first timer cannot publish the second transfer announcement');
      assert.equal(await page.locator('#mediaAdviceTransferStatus').evaluate(element => element.classList.contains('is-pending')), true);
      assert.notEqual(await page.evaluate(() => document.activeElement.id), 'submitButton');
      await page.clock.fastForward(1);
      assert.equal(await page.locator('#mediaAdviceTransferStatus').evaluate(element => element.classList.contains('is-revealing')), true);
      assert.equal(await announcement(page).textContent(), '');
      await page.clock.fastForward(1200);
      assert.deepEqual(await highlightedFields(page), []);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
      assert.equal(state.applyChecks, 2);
      await localOnly(page, state);
    });

    for (const interaction of ['pointerdown', 'keydown', 'focusin', 'input', 'wheel', 'touchstart', 'blur', 'hidden']) await t.test(`early ${interaction} prevents delayed focus theft`, async t => {
      const { page, state } = await setup(t, 375);
      await pauseClock(page); await transferWithoutReplacement(page);
      await page.clock.fastForward(200);
      await page.evaluate(interaction => {
        const other = document.getElementById('added_by');
        if (interaction === 'focusin') other.focus();
        else if (interaction === 'input') { other.value = 'Authored edit'; other.dispatchEvent(new Event('input', { bubbles: true })); }
        else if (interaction === 'blur') window.dispatchEvent(new Event('blur'));
        else if (interaction === 'hidden') {
          Object.defineProperty(document, 'hidden', { configurable: true, value: true });
          Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
          document.dispatchEvent(new Event('visibilitychange'));
        } else document.dispatchEvent(new Event(interaction, { bubbles: true }));
      }, interaction);
      const previousFocus = await page.evaluate(() => document.activeElement.id);
      const previousScroll = await page.evaluate(() => window.scrollY);
      await page.clock.fastForward(2200);
      assert.deepEqual(await highlightedFields(page), []);
      assert.equal(await page.evaluate(() => document.activeElement.id), previousFocus);
      assert.notEqual(previousFocus, 'submitButton');
      assert.equal(await page.evaluate(() => window.scrollY), previousScroll, 'cancelled automatic focus does not move the viewport after the interaction');
      assert.match(await page.locator('#mediaAdviceTransferStatus').textContent(), /перенесено/, 'interaction cancels automatic focus, not the save reminder');
      assert.equal(await announcement(page).textContent(), await page.locator('#mediaAdviceTransferStatus').textContent());
      await localOnly(page, state);
    });

    for (const change of ['close-form', 'direct-hide', 'reset', 'group', 'user', 'reopen-form', 'reopen-advice', 'target-edit']) await t.test(`feedback cleanup on ${change} leaves no late focus`, async t => {
      const { page, state } = await setup(t, 375);
      await pauseClock(page); await transferWithoutReplacement(page);
      await page.clock.fastForward(200);
      await watchLateSaveFocus(page);
      await page.evaluate(({ change, oldHref }) => {
        if (change === 'close-form') document.getElementById('cancelEditButton').click();
        if (change === 'direct-hide') formPanel.style.display = 'none';
        if (change === 'reset') document.getElementById('movieForm').reset();
        if (change === 'group') { currentGroupId = 'another-group'; mediaAdviceController.refresh(); }
        if (change === 'user') { currentUser = { id: 'another-user' }; mediaAdviceController.refresh(); }
        if (change === 'reopen-form') startEditMovie('authored-list');
        if (change === 'reopen-advice') document.getElementById('mediaAdviceEntry').click();
        if (change === 'target-edit') {
          const input = document.getElementById('purchase_url'); input.value = oldHref; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus();
        }
      }, { change, oldHref });
      const previousFocus = await focusSnapshot(page);
      await page.clock.fastForward(3000);
      await assertFeedbackCleared(page);
      await assertNoLateSaveFocus(page, previousFocus);
      assert.equal(await page.evaluate(() => authoredDBWrites.length), 0);
      assert.equal(state.discoveries, 1);
      assert.deepEqual(state.remote, []);
    });

    for (const [width, height, isMobile] of [[375, 812, true], [420, 912, true], [1280, 900, false]]) {
      for (const motion of ['no-preference', 'reduce']) await t.test(`offscreen changed fields revealed before accent / ${width}px / ${motion}`, async t => {
        const { page, state } = await setup(t, width, { height, isMobile, entryAtTop: true, reducedMotion: motion });
        assert.ok(state.beforeOpening.every(field => field.bottom < 0), 'authored long-page control starts with both targets above the viewport');
        await pauseClock(page);
        await page.evaluate(() => {
          window.authoredRevealCalls = [];
          const nativeBy = window.scrollBy, nativeTo = window.scrollTo, nativeIntoView = Element.prototype.scrollIntoView;
          window.scrollBy = function (...args) {
            const before = scrollY, result = nativeBy.apply(this, args);
            if (document.getElementById('mediaAdviceTransferStatus').textContent && scrollY !== before) authoredRevealCalls.push({ kind: 'scrollBy', from: before, to: scrollY, at: performance.now() });
            return result;
          };
          window.scrollTo = function (...args) {
            const before = scrollY, result = nativeTo.apply(this, args);
            if (document.getElementById('mediaAdviceTransferStatus').textContent) authoredRevealCalls.push({ kind: 'scrollTo', from: before, to: scrollY, at: performance.now() });
            return result;
          };
          Element.prototype.scrollIntoView = function (options) {
            if (['recommended_medium', 'purchase_url', 'submitButton', 'mediaAdviceTransferStatus'].includes(this.id)) {
              authoredRevealCalls.push({ kind: 'scrollIntoView', id: this.id, options });
            }
            return nativeIntoView.call(this, options);
          };
        });
        await transferWithoutReplacement(page, { advanceFrames: false });
        await finishReveal(page);
        const geometry = await page.evaluate(() => {
          const viewport = visualViewport, top = viewport?.offsetTop ?? 0, bottom = top + (viewport?.height ?? innerHeight);
          return ['recommended_medium', 'purchase_url'].map(id => {
            const rect = document.getElementById(id).getBoundingClientRect(); return { id, top: rect.top, bottom: rect.bottom, viewportTop: top, viewportBottom: bottom };
          });
        });
        // Read geometry BEFORE any screenshot. A locator screenshot used to
        // scroll the form and conceal this regression in the earlier suite.
        for (const rect of geometry) assert.ok(rect.top >= rect.viewportTop && rect.bottom <= rect.viewportBottom,
          `${rect.id} is onscreen before its accent begins`);
        if (motion === 'no-preference') {
          assert.deepEqual(await highlightedFields(page), [], 'restored form receives a paint before animation starts');
          assert.equal(await announcement(page).textContent(), '');
          await beginAccent(page);
          assert.notEqual(await page.evaluate(() => document.activeElement.id), 'submitButton');
        } else assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
        assert.deepEqual(await highlightedFields(page), ['purchase_url', 'recommended_medium']);
        if (motion === 'no-preference') {
          const animationFacts = await accents(page).evaluateAll(fields => fields.map(field => {
            const animations = field.getAnimations().filter(animation => animation.animationName === 'mediaAdviceTransferField');
            if (animations.length !== 1) throw Error('Expected exactly one actual transfer CSSAnimation');
            const animation = animations[0], duration = animation.effect.getTiming().duration;
            const heldFrames = animation.effect.getKeyframes().filter(frame => [0.2, 0.35].includes(frame.computedOffset)).map(frame => ({
              offset: frame.computedOffset,
              colors: ['borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor'].map(property => frame[property] ?? frame.borderColor)
            }));
            // Playwright's JS clock does not control the compositor's CSS
            // timeline. Hold the real animation at exact phases rather than
            // inserting replacement styles or relying on host rendering time.
            animation.pause();
            const phases = [0, 240, 600, 1200, 2000, 2400].map(at => {
              animation.currentTime = at;
              return { at, color: getComputedStyle(field).borderColor };
            });
            animation.currentTime = 600;
            return { duration, heldFrames, phases };
          }));
          for (const animation of animationFacts) {
            assert.deepEqual({ duration: animation.duration, heldFrames: animation.heldFrames }, {
              duration: 2400, heldFrames: [0.2, 0.35].map(offset => ({ offset, colors: Array(4).fill('rgb(214, 178, 94)') }))
            }, 'actual applied CSS keyframes gently reach and briefly hold the gold accent');
            const colors = animation.phases.map(phase => phase.color), base = colors[0];
            const distance = color => Math.hypot(...color.match(/[\d.]+/g).slice(0, 3).map((value, index) => Number(value) - Number(base.match(/[\d.]+/g)[index])));
            assert.notEqual(base, 'rgb(214, 178, 94)', 'accent starts at the normal field color instead of flashing gold immediately');
            assert.ok(distance(colors[1]) > 0 && distance(colors[1]) < distance(colors[2]), 'the real240ms warm-in is intermediate');
            assert.equal(colors[2], 'rgb(214, 178, 94)');
            assert.ok(distance(colors[3]) > distance(colors[4]) && distance(colors[3]) < distance(colors[2]), 'gold is already fading when the hint begins at1200ms and keeps softening during its800ms reveal');
            assert.equal(colors[5], base, 'accent returns to the underlying field style without an end snap');
          }
          if (process.env.M4_SCREENSHOT_DIR) for (const phase of [240, 480]) {
            await accents(page).evaluateAll((fields, phase) => {
              for (const field of fields) field.getAnimations().find(animation => animation.animationName === 'mediaAdviceTransferField').currentTime = phase;
            }, phase);
            await page.screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/transfer-visible-accent-${width}-controlled-phase${phase}.png` });
          }
          await accents(page).evaluateAll(fields => {
            for (const field of fields) field.getAnimations().find(animation => animation.animationName === 'mediaAdviceTransferField').currentTime = 600;
          });
        }
        await page.clock.fastForward(100);
        const colors = await accents(page).evaluateAll(fields => fields.map(field => getComputedStyle(field).borderColor));
        assert.deepEqual(colors, ['rgb(214, 178, 94)', 'rgb(214, 178, 94)'], 'normal motion holds the real CSS phase at600ms; reduced motion has an immediate static accent');
        const revealCalls = await page.evaluate(() => authoredRevealCalls);
        if (motion === 'reduce') assert.deepEqual(revealCalls.map(call => call.kind), ['scrollBy'], 'reduced motion reveals the needed range once without animation');
        else {
          assert.ok(revealCalls.length > 1 && revealCalls.every(call => call.kind === 'scrollTo'), 'normal reveal is a coordinated series of owned frames');
          const direction = Math.sign(revealCalls.at(-1).to - revealCalls[0].from), total = Math.abs(revealCalls.at(-1).to - revealCalls[0].from);
          assert.ok(revealCalls.every(call => Math.sign(call.to - call.from) === direction || call.to === call.from), 'owned frames progress monotonically without overshoot or bounce');
          assert.ok(Math.max(...revealCalls.map(call => Math.abs(call.to - call.from))) < total, 'no frame performs the whole reveal as an instant jump');
          const started = revealCalls[0].at, duration = revealCalls.at(-1).at - started;
          assert.ok(duration >= 600 && duration <= 620, 'the one calm reveal occupies600ms plus at most one frame');
          const fractionAt = elapsed => {
            const closest = revealCalls.reduce((best, call) => Math.abs(call.at - started - elapsed) < Math.abs(best.at - started - elapsed) ? call : best);
            return Math.abs(closest.to - revealCalls[0].from) / total;
          };
          assert.ok(fractionAt(100) > 0 && fractionAt(100) < 0.1, 'the first100ms ease into motion without a fast initial jump');
          assert.ok(fractionAt(300) > 0.4 && fractionAt(300) < 0.6, 'the middle of the reveal carries most of the movement');
          assert.ok(fractionAt(500) > 0.9 && fractionAt(500) < 1, 'the last100ms ease gently into the exact target');
        }
        if (process.env.M4_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/transfer-visible-accent-${width}-${motion}-${motion === 'no-preference' ? 'controlled-phase600' : 'static'}.png` });
        if (motion === 'no-preference') {
          await page.clock.fastForward(1100);
          assert.equal(await announcement(page).textContent(), '');
          await page.clock.fastForward(1200);
        } else await page.clock.fastForward(600);
        assert.deepEqual(await highlightedFields(page), []);
        assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
        await feedbackVisible(page);
        assert.deepEqual(await page.evaluate(() => authoredRevealCalls), revealCalls, 'completion does not scroll again when the anticipated Save hint fits');
        await localOnly(page, state);
      });
    }

    for (const action of ['pointerdown', 'focusin', 'close-form', 'group', 'reopen-advice', 'target-edit']) await t.test(`pending paint frames are guarded on ${action}`, async t => {
      const { page, state } = await setup(t, 420, { height: 912, isMobile: true, entryAtTop: true });
      await pauseClock(page);
      await transferWithoutReplacement(page, { advanceFrames: false });
      assert.deepEqual(await highlightedFields(page), [], 'the pending accent has not started before two paint frames');
      await watchLateSaveFocus(page);
      await page.evaluate(({ action, oldHref }) => {
        if (action === 'pointerdown') document.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        if (action === 'focusin') document.getElementById('added_by').focus();
        if (action === 'close-form') document.getElementById('cancelEditButton').click();
        if (action === 'group') { currentGroupId = 'different-group'; mediaAdviceController.refresh(); }
        if (action === 'reopen-advice') document.getElementById('mediaAdviceEntry').click();
        if (action === 'target-edit') {
          const input = document.getElementById('purchase_url'); input.value = oldHref; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus();
        }
      }, { action, oldHref });
      const focus = await focusSnapshot(page), scroll = await page.evaluate(() => scrollY);
      if (['pointerdown', 'focusin'].includes(action)) await beginAccent(page);
      await page.clock.fastForward(3000);
      assert.deepEqual(await highlightedFields(page), []);
      await assertNoLateSaveFocus(page, focus);
      assert.equal(await page.evaluate(() => scrollY), scroll, 'pending paint callbacks never add a late scroll');
      if (['pointerdown', 'focusin'].includes(action)) assert.match(await page.locator('#mediaAdviceTransferStatus').textContent(), /перенесено/);
      else await assertFeedbackCleared(page);
      assert.equal(await page.evaluate(() => authoredDBWrites.length), 0);
      assert.equal(state.discoveries, 1); assert.deepEqual(state.remote, []);
    });

    for (const stage of ['pending-paint', 'hint-fade']) await t.test(`switching to reduced motion during ${stage} announces once and cancels the long sequence`, async t => {
      const { page, state } = await setup(t, 375);
      await pauseClock(page);
      await page.evaluate(() => {
        window.authoredMotionAnnouncements = [];
        const live = document.getElementById('mediaAdviceTransferAnnouncement');
        new MutationObserver(records => {
          for (const record of records) if (live.textContent) authoredMotionAnnouncements.push(live.textContent);
        }).observe(live, { childList: true, subtree: true, characterData: true });
      });
      await transferWithoutReplacement(page, { advanceFrames: false });
      const prepared = await feedbackLayout(page);
      if (stage === 'hint-fade') {
        await beginAccent(page); await page.clock.fastForward(1200); await page.clock.fastForward(400);
        assert.equal(await page.locator('#mediaAdviceTransferStatus').evaluate(element => element.classList.contains('is-revealing')), true);
      }
      assert.equal(await announcement(page).textContent(), '');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await eventually(page, () => !!document.getElementById('mediaAdviceTransferAnnouncement').textContent,
        'a motion preference change should immediately finish visual/live feedback');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
      assert.deepEqual(await highlightedFields(page), ['purchase_url', 'recommended_medium']);
      assert.deepEqual(await accents(page).evaluateAll(fields => fields.map(field => getComputedStyle(field).animationName)), ['none', 'none']);
      assert.equal(await page.locator('#mediaAdviceTransferStatus').evaluate(element => getComputedStyle(element).opacity), '1');
      assert.equal(await page.locator('#mediaAdviceTransferStatus').evaluate(element => getComputedStyle(element).animationName), 'none');
      assert.equal(await page.evaluate(() => authoredMotionAnnouncements.length), 1);
      await assertLayoutStable(page, prepared);
      await page.clock.fastForward(699); assert.equal(await accents(page).count(), 2);
      await page.clock.fastForward(1); assert.equal(await accents(page).count(), 0);
      await page.clock.fastForward(5000);
      assert.equal(await page.evaluate(() => authoredMotionAnnouncements.length), 1, 'cancelled old timers cannot repeat the announcement');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
      await localOnly(page, state);
    });

    for (const action of ['reset', 'group', 'reopen-advice', 'target-edit']) await t.test(`interrupting the hint fade on ${action} clears every pending effect`, async t => {
      const { page, state } = await setup(t, 420, { height: 912, isMobile: true, entryAtTop: true });
      await pauseClock(page); await transferWithoutReplacement(page);
      await page.clock.fastForward(1200); await page.clock.fastForward(200);
      assert.equal(await page.locator('#mediaAdviceTransferStatus').evaluate(element => element.classList.contains('is-revealing')), true);
      assert.equal(await announcement(page).textContent(), '', 'speech waits for completion, even while the visual hint fades in');
      await watchLateSaveFocus(page);
      await page.evaluate(({ action, oldHref }) => {
        if (action === 'reset') document.getElementById('movieForm').reset();
        if (action === 'group') { currentGroupId = 'different-group'; mediaAdviceController.refresh(); }
        if (action === 'reopen-advice') document.getElementById('mediaAdviceEntry').click();
        if (action === 'target-edit') {
          const input = document.getElementById('purchase_url'); input.value = oldHref; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus();
        }
      }, { action, oldHref });
      const previous = await focusSnapshot(page);
      await page.clock.fastForward(5000);
      await assertFeedbackCleared(page);
      await assertNoLateSaveFocus(page, previous);
      assert.equal(await page.evaluate(() => authoredDBWrites.length), 0);
      assert.equal(state.discoveries, 1); assert.deepEqual(state.remote, []);
    });

    for (const [width, height, isMobile] of [[375, 812, true], [420, 912, true], [1280, 900, false]]) {
      for (const replacing of [false, true]) await t.test(`stable authorization and180ms close before local commit / ${width}px / ${replacing ? 'replacement' : 'fast'}`, async t => {
        const { page, state } = await setup(t, width, { height, isMobile, ...(replacing ? { medium: 'DVD', url: oldHref } : {}) });
        if (replacing) await choose(page).click();
        const trigger = replacing ? apply(page) : choose(page);
        await trigger.scrollIntoViewIfNeeded();
        await page.waitForTimeout(350); // Let the initial authored chat bubbles settle before measuring pending UI.
        await pauseClock(page); state.mode = 'hold';
        await page.evaluate(() => {
          window.authoredNativeCloseViews = [];
          const nativeClose = HTMLDialogElement.prototype.close;
          HTMLDialogElement.prototype.close = function (...args) {
            authoredNativeCloseViews.push({ previewVisible: !!this.querySelector('.media-advice-preview') && !this.querySelector('.media-advice-preview').hidden,
              chatHidden: this.querySelector('.media-advice-chat')?.hidden });
            return nativeClose.apply(this, args);
          };
        });
        const before = await applyGeometry(trigger), originalText = await trigger.textContent();
        await trigger.evaluate(button => { button.focus({ preventScroll: true }); button.click(); });
        for (let attempt = 0; state.applyChecks !== 1 && attempt < 100; attempt++) await new Promise(resolve => setTimeout(resolve, 10));
        assert.equal(state.applyChecks, 1);
        assertApplyGeometry(await applyGeometry(trigger), before);
        assert.equal(await trigger.textContent(), originalText); assert.equal(await trigger.isDisabled(), true);
        assert.equal(await trigger.evaluate(button => getComputedStyle(button).color), 'rgba(0, 0, 0, 0)', 'the spinner replaces the visible label without changing its accessible name');
        assert.equal(await page.getByRole('button', { name: originalText.trim(), exact: true }).count(), 1);
        assert.equal(await trigger.getAttribute('aria-busy'), 'true'); assert.equal(await trigger.getAttribute('data-apply-pending'), 'true');
        const spinner = await trigger.evaluate(button => { const style = getComputedStyle(button, '::after'); return { position: style.position, animation: style.animationName, width: style.width, height: style.height }; });
        assert.deepEqual(spinner, { position: 'absolute', animation: 'mediaAdviceApplySpin', width: '18px', height: '18px' });
        const pendingStatus = page.locator('.media-advice-dialog > .media-advice-sr-only[role=status]');
        assert.match(await pendingStatus.textContent(), /Перевіряю доступ перед перенесенням/);
        assert.equal(await pendingStatus.evaluate(element => element.closest('.media-advice-chat')), null, 'pending speech lives outside the measured chat');
        if (process.env.M4_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/transfer-pending-${width}-${replacing ? 'replacement' : 'fast'}.png` });
        state.pending.splice(0).forEach(resolve => resolve());
        await eventually(page, () => mediaAdviceController.dialog.dataset.mediaAdviceClosing === 'true', 'authorized transfer should fade the existing view');
        assertApplyGeometry(await applyGeometry(trigger), before);
        assert.equal(await page.locator('#recommended_medium').inputValue(), replacing ? 'DVD' : '');
        assert.equal(await page.locator('#purchase_url').inputValue(), replacing ? oldHref : '');
        assert.equal(await page.locator('#mediaAdviceTransferStatus').textContent(), '', 'form feedback is not prepared before the fade commits');
        const closeEffects = await page.locator('.media-advice-dialog').evaluate(dialog => {
          const effects = dialog.getAnimations().filter(animation => animation.animationName === 'mediaAdviceClose');
          if (!effects.length) throw Error('Expected the actual closing CSSAnimation');
          const result = effects.map(animation => ({ duration: animation.effect.getTiming().duration,
            frames: animation.effect.getKeyframes().map(frame => ({ offset: frame.computedOffset, opacity: frame.opacity })) }));
          for (const animation of effects) { animation.pause(); animation.currentTime = 90; }
          const backdrop = getComputedStyle(dialog, '::backdrop');
          return { result, opacity: Number(getComputedStyle(dialog).opacity), backdropAnimation: backdrop.animationName, backdropDuration: backdrop.animationDuration };
        });
        for (const effect of closeEffects.result) assert.deepEqual(effect, { duration: 180, frames: [{ offset: 0, opacity: '1' }, { offset: 1, opacity: '0' }] });
        assert.ok(closeEffects.opacity > 0 && closeEffects.opacity < 1);
        assert.equal(closeEffects.backdropAnimation, 'mediaAdviceClose'); assert.equal(closeEffects.backdropDuration, '0.18s');
        await page.clock.fastForward(179);
        assert.equal(await page.evaluate(() => mediaAdviceController.dialog.open), true);
        assert.equal(await page.locator('#purchase_url').inputValue(), replacing ? oldHref : '');
        assert.equal(await announcement(page).textContent(), '');
        if (process.env.M4_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/transfer-closing-${width}-${replacing ? 'replacement' : 'fast'}-controlled-phase90.png` });
        await page.clock.fastForward(1);
        await eventually(page, () => !mediaAdviceController.dialog.open, 'fade completion closes before announcing transferred form values');
        assert.equal(await page.locator('#recommended_medium').inputValue(), 'Apple TV / iTunes');
        assert.equal(await page.locator('#purchase_url').inputValue(), href);
        assert.match(await page.locator('#mediaAdviceTransferStatus').textContent(), /Пораду перенесено/);
        if (replacing) assert.deepEqual(await page.evaluate(() => authoredNativeCloseViews[0]), { previewVisible: true, chatHidden: true }, 'replacement preview remains intact until native close');
        await localOnly(page, state);
      });
    }

    for (const action of ['escape', 'preview-back', 'group', 'user', 'rights', 'form-edit', 'native-close', 'reopen']) await t.test(`closing phase revalidates ${action} before committing`, async t => {
      const replacing = action === 'preview-back';
      const { page, state } = await setup(t, 420, { height: 912, isMobile: true, ...(replacing ? { medium: 'DVD', url: oldHref } : {}) });
      if (replacing) await choose(page).click();
      await pauseClock(page);
      if (replacing) await apply(page).evaluate(button => button.click());
      else await transferWithoutReplacement(page, { advanceClosing: false });
      await eventually(page, () => mediaAdviceController.dialog.dataset.mediaAdviceClosing === 'true', 'authorized apply should be closing');
      assert.equal(await page.locator('#mediaAdviceTransferStatus').textContent(), '');
      await page.evaluate(action => {
        if (action === 'escape') mediaAdviceController.dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
        if (action === 'preview-back') [...mediaAdviceController.dialog.querySelectorAll('button')].find(button => button.textContent === 'Назад до порад').click();
        if (action === 'group') { currentGroupId = 'changed-group'; mediaAdviceController.refresh(); }
        if (action === 'user') { currentUser = { id: 'changed-user' }; mediaAdviceController.refresh(); }
        if (action === 'rights') { currentRole = 'viewer'; mediaAdviceController.editingAccessChanged(); }
        if (action === 'form-edit') document.getElementById('purchase_url').value = 'https://manual.example.invalid/during-close?exact=%2f#Keep';
        if (action === 'native-close' || action === 'reopen') mediaAdviceController.dialog.close();
        if (action === 'reopen') document.getElementById('mediaAdviceEntry').click();
      }, action);
      await page.clock.fastForward(1000);
      assert.equal(await page.locator('#recommended_medium').inputValue(), replacing ? 'DVD' : '');
      assert.equal(await page.locator('#purchase_url').inputValue(), action === 'form-edit' ? 'https://manual.example.invalid/during-close?exact=%2f#Keep' : replacing ? oldHref : '');
      await assertFeedbackCleared(page);
      assert.equal(await page.locator('[data-media-advice-closing]').count(), 0); assert.equal(await page.locator('[data-apply-pending]').count(), 0);
      assert.equal(await page.evaluate(() => authoredDBWrites.length), 0);
      assert.equal(state.discoveries, 1); assert.deepEqual(state.remote, []);
    });

    await t.test('owned viewport movement follows the mobile card or desktop URL fallback and stops when the user interacts', async t => {
      for (const [width, height, isMobile] of [[420, 912, true], [1280, 900, false]]) for (const interrupted of [false, true]) {
        const { page, state } = await setup(t, width, { height, isMobile, entryAtTop: true, medium: 'Apple TV / iTunes' });
        await pauseClock(page); await transferWithoutReplacement(page, { advanceFrames: false });
        const beforeViewport = await returnViewport(page);
        const before = await page.evaluate(() => ({ y: scrollY, urlTop: document.getElementById('purchase_url').getBoundingClientRect().top,
          mediumBottom: document.getElementById('recommended_medium').getBoundingClientRect().bottom, scrolling: mediaAdviceTransferFeedback?.scrolling }));
        assert.equal(before.scrolling, true); assert.ok(before.urlTop < 0 && before.mediumBottom < 0);
        const delta = width <= 480 && beforeViewport.panel.height <= beforeViewport.height + 0.5
          ? beforeViewport.panel.top - beforeViewport.top : before.urlTop - 12;
        if (interrupted) {
          await page.clock.runFor(300);
          const partial = await page.evaluate(() => ({ y: scrollY, scrolling: mediaAdviceTransferFeedback?.scrolling }));
          assert.equal(partial.scrolling, true); assert.notEqual(partial.y, before.y);
          assert.ok(Math.abs(partial.y - before.y) < Math.abs(delta), 'an intermediate frame never completes the entire card or fallback reveal');
          await page.evaluate(() => document.dispatchEvent(new Event('wheel', { bubbles: true })));
          await beginAccent(page);
          assert.equal(await page.evaluate(() => scrollY), partial.y, 'user interaction cancels remaining owned scroll frames');
          await page.clock.fastForward(2400);
          assert.equal(await page.evaluate(() => scrollY), partial.y);
          assert.notEqual(await page.evaluate(() => document.activeElement.id), 'submitButton');
        } else {
          await finishReveal(page);
          const after = await page.evaluate(() => ({ y: scrollY, urlTop: document.getElementById('purchase_url').getBoundingClientRect().top,
            mediumBottom: document.getElementById('recommended_medium').getBoundingClientRect().bottom }));
          if (isMobile) assertMobileReturnViewport(await returnViewport(page), beforeViewport);
          else {
            assert.ok(Math.abs(after.urlTop - 12) <= 1, 'desktop keeps the changed URL at its existing nearest viewport inset');
            assert.ok(after.mediumBottom < 0, 'desktop does not include an unchanged medium in its fallback reveal range');
          }
          assert.ok(Math.abs(after.y - (before.y + delta)) <= 1);
          await beginAccent(page);
          assert.deepEqual(await highlightedFields(page), ['purchase_url']);
          await page.clock.fastForward(2400);
          assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
        }
        assert.equal(await announcement(page).textContent(), await page.locator('#mediaAdviceTransferStatus').textContent());
        await localOnly(page, state);
      }
    });

    await t.test('closing the form during its owned reveal cancels every remaining scroll frame', async t => {
      const { page, state } = await setup(t, 375, { height: 812, isMobile: true, entryAtTop: true });
      await pauseClock(page); await transferWithoutReplacement(page, { advanceFrames: false });
      await page.clock.runFor(300);
      assert.equal(await page.evaluate(() => mediaAdviceTransferFeedback?.scrolling), true);
      await watchLateSaveFocus(page);
      await page.evaluate(() => {
        resetFormMode(); window.authoredLateRevealCalls = [];
        const nativeTo = window.scrollTo;
        window.scrollTo = function (...args) { authoredLateRevealCalls.push(args); return nativeTo.apply(this, args); };
      });
      const scroll = await page.evaluate(() => scrollY), focus = await focusSnapshot(page);
      await page.clock.fastForward(4000);
      assert.equal(await page.evaluate(() => scrollY), scroll);
      assert.deepEqual(await page.evaluate(() => authoredLateRevealCalls), []);
      await assertFeedbackCleared(page); await assertNoLateSaveFocus(page, focus);
      assert.equal(await page.evaluate(() => authoredDBWrites.length), 0);
      assert.equal(state.discoveries, 1); assert.deepEqual(state.remote, []);
    });

    const mobileReturns = [
      ...[[375, 812], [420, 912], [375, 667]].flatMap(([width, height]) => ['add', 'edit'].map(kind => ({ width, height, kind, motion: 'no-preference' }))),
      { width: 420, height: 912, kind: 'add', motion: 'reduce' },
      { width: 375, height: 667, kind: 'edit', motion: 'reduce' },
      { width: 420, height: 912, kind: 'no-op', motion: 'no-preference' },
      { width: 375, height: 667, kind: 'no-op', motion: 'no-preference' },
    ];
    for (const scenario of mobileReturns) await t.test(`mobile whole-card fit or oversized fallback / ${scenario.width}x${scenario.height} / ${scenario.kind} / ${scenario.motion}`, async t => {
      const noOp = scenario.kind === 'no-op', replacing = scenario.kind === 'edit';
      const { page, state } = await setup(t, scenario.width, { height: scenario.height, isMobile: true, entryAtTop: true,
        reducedMotion: scenario.motion, add: scenario.kind === 'add', medium: noOp ? 'Apple TV / iTunes' : replacing ? 'DVD' : '',
        url: noOp ? href : replacing ? oldHref : '' });
      await pauseClock(page);
      if (replacing) {
        await choose(page).evaluate(button => button.click());
        await apply(page).evaluate(button => button.click());
        await eventually(page, () => !mediaAdviceController.dialog.open || mediaAdviceController.dialog.dataset.mediaAdviceClosing === 'true', 'replacement should finish authorization');
        if (await page.evaluate(() => mediaAdviceController.dialog.open)) await page.clock.fastForward(180);
        await eventually(page, () => !mediaAdviceController.dialog.open, 'authorized replacement should return to the form');
      } else await transferWithoutReplacement(page, { advanceFrames: false });
      const before = await returnViewport(page), prepared = await feedbackLayout(page);
      assert.ok(before.cancel.height > 0, 'fixture preserves the real Add/Edit return button');
      await finishReveal(page);
      assertMobileReturnViewport(await returnViewport(page), before, { noOp });
      await assertLayoutStable(page, prepared);
      if (scenario.motion === 'no-preference' && !noOp) assert.deepEqual(await highlightedFields(page), [], 'fit positioning completes before changed fields animate');
      if (process.env.M4_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/mobile-card-${scenario.width}-${scenario.height}-${scenario.kind}-${scenario.motion}-positioned.png` });
      await beginAccent(page);
      assert.deepEqual(await highlightedFields(page), noOp ? [] : ['purchase_url', 'recommended_medium']);
      if (!noOp) await page.clock.fastForward(scenario.motion === 'reduce' ? 700 : 2400);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
      assertMobileReturnViewport(await returnViewport(page), before, { noOp });
      await assertLayoutStable(page, prepared);
      assert.equal(await page.locator('#purchase_url').inputValue(), href);
      assert.equal(await page.locator('#recommended_medium').inputValue(), 'Apple TV / iTunes');
      const text = await page.locator('#mediaAdviceTransferStatus').textContent();
      if (noOp) assert.match(text, /вже є у формі.*не змінено/);
      else assert.ok(text.includes(scenario.kind === 'add' ? 'Додати' : 'Зберегти зміни'));
      assert.equal(await announcement(page).textContent(), text);
      if (process.env.M4_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/mobile-card-${scenario.width}-${scenario.height}-${scenario.kind}-${scenario.motion}-complete.png` });
      await localOnly(page, state);
    });

    for (const [width, height, method] of [[375, 812, 'touch'], [420, 912, 'touch'], [1280, 900, 'keyboard']]) {
      for (const motion of ['no-preference', 'reduce']) for (const exit of ['back', 'escape']) await t.test(`manual ${exit} returns neutrally without entry or heading focus or page scroll / ${width}px / ${motion}`, async t => {
        const { page, state } = await setup(t, width, { height, isMobile: method === 'touch', inputMethod: method,
          reducedMotion: motion, add: true, medium: 'DVD', url: oldHref });
        await watchReturnFocus(page);
        const beforeY = await page.evaluate(() => scrollY);
        if (exit === 'escape') await page.keyboard.press('Escape');
        else await activate(page, page.getByRole('button', { name: '← До картки', exact: true }), method);
        await eventually(page, () => !mediaAdviceController.dialog.open, 'manual return closes the native dialog');
        await page.waitForTimeout(100);
        await assertNoEntryOrHeadingReturnFocus(page);
        assert.equal(await page.evaluate(() => document.activeElement === document.body), true, 'manual return leaves neutral document focus without highlighting a control or opening a mobile keyboard');
        assert.equal(await page.locator('#formTitle').getAttribute('tabindex'), null, 'the card heading does not become an automatic focus target');
        assert.equal(await page.locator('#mediaAdviceEntry').evaluate(button => button.matches(':focus-visible')), false);
        assert.ok(Math.abs(await page.evaluate(() => scrollY) - beforeY) <= .5, 'manual return preserves the page scroll position');
        assert.equal(await page.locator('#recommended_medium').inputValue(), 'DVD');
        await assertFeedbackCleared(page);
        assert.equal(state.applyChecks, 0, 'manual return does not authorize or apply a transfer');
        await localOnly(page, state, oldHref);
      });
    }

    await t.test('non-focusing entry activation returns neutrally and never refocuses a text input after transfer', async t => {
      const { page, state } = await setup(t, 420, { height: 912, isMobile: true, add: true, inputMethod: 'neutral-input' });
      await watchReturnFocus(page);
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(() => mediaAdviceController.dialog.open), false);
      assert.equal(await page.evaluate(() => document.activeElement === document.body), true, 'manual close leaves neutral document focus instead of opening the keyboard');
      await assertNoEntryOrHeadingReturnFocus(page);
      await page.locator('#mediaAdviceEntry').evaluate(button => button.click());
      await choose(page).waitFor();
      await pauseClock(page); await watchLateSaveFocus(page);
      await page.evaluate(() => {
        window.authoredTextInputReturnFocus = [];
        document.addEventListener('focusin', event => {
          if (event.target.matches('input, textarea, select')) authoredTextInputReturnFocus.push(event.target.id);
        });
      });
      await transferWithoutReplacement(page);
      const settledY = await page.evaluate(() => scrollY);
      await page.clock.fastForward(2400);
      assert.deepEqual(await page.evaluate(() => authoredTextInputReturnFocus), [], 'successful return does not focus the original text input, even briefly');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
      assert.equal(await page.evaluate(() => authoredLateSaveFocusCalls), 1);
      assert.equal(await page.evaluate(() => scrollY), settledY);
      assert.equal(await page.locator('#mediaAdviceEntry').evaluate(button => button.matches(':focus-visible')), false);
      await assertNoEntryOrHeadingReturnFocus(page);
      await localOnly(page, state); assert.equal(state.applyChecks, 1);
    });

    for (const kind of ['add', 'edit']) for (const width of [375, 420, 1280]) for (const motion of ['no-preference', 'reduce']) {
      const method = width < 480 ? 'touch' : 'keyboard';
      await t.test(`native input transfer focuses the form action without transient advice-entry focus / ${kind} / ${width}px / ${method} / ${motion}`, async t => {
        const { page, state } = await setup(t, width, { height: width === 375 ? 812 : width === 420 ? 912 : 900, isMobile: method === 'touch',
          // HiDPI emulation supplements the default-density controls. This
          // remains a local browser test, not a physical-device verification.
          deviceScaleFactor: 2,
          inputMethod: method, reducedMotion: motion, add: kind === 'add', medium: kind === 'edit' ? 'DVD' : '', url: kind === 'edit' ? oldHref : '' });
        assert.equal(await page.evaluate(() => devicePixelRatio), 2);
        await pauseClock(page); await watchLateSaveFocus(page); await watchReturnFocus(page);
        await page.evaluate(() => {
          window.authoredPostTransferInputs = [];
          document.addEventListener('focusin', event => {
            if (event.target.matches('input, textarea, select')) authoredPostTransferInputs.push(event.target.id);
          });
        });
        await activate(page, choose(page), method);
        if (kind === 'edit') { await apply(page).waitFor(); await activate(page, apply(page), method); }
        await eventually(page, () => !mediaAdviceController.dialog.open || mediaAdviceController.dialog.dataset.mediaAdviceClosing === 'true', 'native input should finish authorization');
        if (await page.evaluate(() => mediaAdviceController.dialog.open)) await page.clock.fastForward(180);
        await eventually(page, () => !mediaAdviceController.dialog.open, 'native input should return to the form');
        await beginAccent(page);
        const settledY = await page.evaluate(() => scrollY);
        await page.clock.fastForward(motion === 'reduce' ? 700 : 2400);
        assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton', 'real focus reaches the current Add/Save action');
        await assertNoEntryOrHeadingReturnFocus(page);
        assert.equal(await page.locator('#submitButton').innerText(), kind === 'add' ? 'Додати' : 'Зберегти зміни');
        const actionFocus = await page.locator('#submitButton').evaluate(button => {
          const style = getComputedStyle(button);
          return { width: style.outlineWidth, offset: style.outlineOffset, kind: style.outlineStyle,
            color: style.outlineColor, background: getComputedStyle(formPanel).backgroundColor };
        });
        assert.deepEqual({ width: actionFocus.width, offset: actionFocus.offset, kind: actionFocus.kind },
          { width: '1px', offset: '2px', kind: 'solid' }, 'the final form action uses the same light, visible focus accent');
        assert.ok(contrastRatio(actionFocus.color, actionFocus.background) >= 3, 'final action focus retains contrast against the card');
        assert.equal(await page.evaluate(() => authoredLateSaveFocusCalls), 1);
        assert.deepEqual(await page.evaluate(() => authoredPostTransferInputs), [], 'automatic feedback never focuses an input or asks for a mobile keyboard');
        assert.equal(await page.evaluate(() => scrollY), settledY, 'final focus does not add another viewport movement');
        const entry = page.getByRole('button', { name: 'поради Миколи', exact: true });
        assert.equal(await entry.count(), 1, 'decorative icon does not change the accessible button name');
        if (method === 'touch') {
          const rect = await entry.boundingBox(); assert.ok(rect);
          await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
        }
        const icon = await entry.evaluate(button => {
          const svg = button.querySelector('svg'), rect = svg?.getBoundingClientRect(), bounds = button.getBoundingClientRect(), style = getComputedStyle(button);
          const field = document.getElementById('purchase_url').getBoundingClientRect();
          const label = button.querySelector('.media-advice-entry-label');
          const range = document.createRange(); if (label) range.selectNodeContents(label);
          return { active: document.activeElement === button, visibleFocus: button.matches(':focus-visible'), background: style.backgroundColor,
            outline: style.outlineStyle, textColor: style.color, borderWidth: style.borderTopWidth,
            fontSize: style.fontSize, fontWeight: style.fontWeight, fontFamily: style.fontFamily,
            actionFontFamily: getComputedStyle(document.getElementById('submitButton')).fontFamily,
            gap: style.columnGap, iconFill: svg && getComputedStyle(svg.querySelector('path')).fill,
            cardBackground: getComputedStyle(formPanel).backgroundColor,
            decorative: svg?.getAttribute('aria-hidden'), focusable: svg?.getAttribute('focusable'), width: rect?.width, height: rect?.height,
            layoutWidth: svg?.clientWidth, layoutHeight: svg?.clientHeight,
            viewBox: svg && [svg.viewBox.baseVal.x, svg.viewBox.baseVal.y, svg.viewBox.baseVal.width, svg.viewBox.baseVal.height],
            paths: svg?.querySelectorAll(':scope > path').length,
            fillRule: svg?.querySelector('path')?.getAttribute('fill-rule'),
            rasterOrMask: !!svg?.querySelector('image, foreignObject, mask, filter'),
            drawingFits: !!svg && [...svg.querySelectorAll('path')].every(path => {
              const box = path.getBBox(), view = svg.viewBox.baseVal;
              return box.x >= view.x && box.y >= view.y && box.x + box.width <= view.x + view.width && box.y + box.height <= view.y + view.height;
            }),
            fits: !!rect && rect.left >= bounds.left && rect.right <= bounds.right && rect.top >= bounds.top && rect.bottom <= bounds.bottom,
            tapHeight: bounds.height, compact: bounds.width < field.width,
            rightAligned: Math.abs(bounds.right - field.right) <= .5 && (!label || Math.abs(label.getBoundingClientRect().right - field.right) <= .5),
            labelLines: label ? range.getClientRects().length : 0, overflow: button.scrollWidth > button.clientWidth + 1 };
        });
        assert.deepEqual({ active: icon.active, visibleFocus: icon.visibleFocus, background: icon.background },
          { active: false, visibleFocus: false, background: 'rgba(0, 0, 0, 0)' }, 'the compact advice action returns to its ordinary transparent background without retained focus');
        assert.equal(icon.outline, 'none', 'the entry no longer retains its former focus ring');
        assert.deepEqual({ decorative: icon.decorative, focusable: icon.focusable, width: icon.layoutWidth, height: icon.layoutHeight },
          { decorative: 'true', focusable: 'false', width: 15, height: 13 }, 'the accepted decorative vector keeps its compact layout slot');
        assert.ok(Math.abs(icon.width - 15) <= .01 && Math.abs(icon.height - 13) <= .01, 'the accepted icon remains unscaled and proportional');
        assert.equal(icon.gap, '6px', 'the icon keeps its existing spacing before the label');
        assert.equal(icon.fontSize, '13px');
        assert.equal(icon.fontWeight, '600');
        assert.equal(icon.fontFamily, icon.actionFontFamily, 'the advice entry uses the same font family as the adjacent form action');
        assert.deepEqual(icon.viewBox, [528, 612, 992, 824]);
        assert.equal(icon.paths, 1, 'the approved supplied icon stays a direct vector path');
        assert.equal(icon.fillRule, 'evenodd'); assert.equal(icon.rasterOrMask, false, 'the icon is not rasterized or rendered through an offscreen mask');
        assert.equal(icon.drawingFits, true, 'the supplied vector stays inside the cropped SVG viewport');
        assert.equal(icon.tapHeight, 44, 'the existing touch height is unchanged');
        assert.ok(icon.compact && icon.rightAligned && icon.labelLines === 1, 'the compact single-line action stays aligned to the URL field right edge');
        assert.ok(icon.fits && !icon.overflow, 'the supplied icon stays inside the actual mobile/desktop button');
        const buttonBackground = compositeColor(icon.background, icon.cardBackground);
        assert.equal(icon.textColor, 'rgb(214, 178, 94)');
        assert.equal(icon.borderWidth, '0px');
        assert.equal(icon.iconFill, icon.textColor, 'the supplied vector shares the current text gold');
        const normalContrast = contrastRatio(icon.textColor, buttonBackground);
        assert.ok(normalContrast >= 4.5, 'compact-action text retains contrast against the card');
        if (method === 'keyboard') {
          assert.equal(await page.evaluate(() => matchMedia('(hover: hover)').matches), true);
          await entry.hover();
          const hover = await entry.evaluate(button => {
            const style = getComputedStyle(button);
            return { color: style.color, background: style.backgroundColor, borderWidth: style.borderTopWidth, height: button.getBoundingClientRect().height };
          });
          assert.equal(hover.background, 'rgba(0, 0, 0, 0)');
          assert.equal(hover.borderWidth, '0px');
          assert.equal(hover.color, 'rgb(228, 198, 117)');
          assert.ok(contrastRatio(hover.color, compositeColor(hover.background, icon.cardBackground)) >= 4.5,
            'a real fine-pointer hover preserves contrast against the composited background');
          assert.equal(hover.height, 44, 'hover does not resize the touch target');
          assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton', 'hover does not move the final focus');
          await page.mouse.move(0, 0);
        }
        console.log('Compact Mykola action', JSON.stringify({ kind, width, method, motion, textContrast: Number(normalContrast.toFixed(2)), tapHeight: icon.tapHeight }));
        assert.equal(await announcement(page).textContent(), await page.locator('#mediaAdviceTransferStatus').textContent());
        if (method === 'keyboard') {
          await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => document.activeElement.id), 'cancelEditButton');
          await page.keyboard.press('Shift+Tab'); assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
        }
        if (process.env.M4_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.M4_SCREENSHOT_DIR}/compact-action-focus-${kind}-${width}-${method}-${motion}.png` });
        await localOnly(page, state); assert.equal(state.applyChecks, 1);
      });
    }

    for (const kind of ['add', 'edit']) for (const motion of ['no-preference', 'reduce']) {
      await t.test(`real touch on another form field retains ownership after transfer / ${kind} / ${motion}`, async t => {
        const { page, state } = await setup(t, 420, { height: 912, isMobile: true, inputMethod: 'touch', reducedMotion: motion,
          add: kind === 'add', medium: kind === 'edit' ? 'DVD' : '', url: kind === 'edit' ? oldHref : '' });
        await pauseClock(page); await watchReturnFocus(page);
        await activate(page, choose(page), 'touch');
        if (kind === 'edit') { await apply(page).waitFor(); await activate(page, apply(page), 'touch'); }
        await eventually(page, () => !mediaAdviceController.dialog.open || mediaAdviceController.dialog.dataset.mediaAdviceClosing === 'true', 'touch transfer should complete authorization');
        if (await page.evaluate(() => mediaAdviceController.dialog.open)) await page.clock.fastForward(180);
        await eventually(page, () => !mediaAdviceController.dialog.open, 'touch transfer should reveal the local form');
        await beginAccent(page); await watchLateSaveFocus(page);
        await activate(page, page.locator('#added_by'), 'touch');
        const ownedY = await page.evaluate(() => scrollY);
        assert.equal(await page.evaluate(() => document.activeElement.id), 'added_by');
        await page.clock.fastForward(4000);
        assert.equal(await page.evaluate(() => document.activeElement.id), 'added_by', 'the user keeps focus after actual touch input');
        assert.equal(await page.evaluate(() => authoredLateSaveFocusCalls), 0, 'no later automatic Save focus follows user interaction');
        assert.equal(await page.evaluate(() => scrollY), ownedY);
        await assertNoEntryOrHeadingReturnFocus(page);
        assert.equal(await announcement(page).textContent(), await page.locator('#mediaAdviceTransferStatus').textContent());
        await localOnly(page, state);
      });
    }

    for (const kind of ['add', 'edit']) for (const motion of ['no-preference', 'reduce']) {
      await t.test(`native neutral BODY focus reset still reaches the form action / ${kind} / ${motion}`, async t => {
        const { page, state } = await setup(t, 420, { height: 912, isMobile: true, inputMethod: 'touch', reducedMotion: motion,
          add: kind === 'add', medium: kind === 'edit' ? 'DVD' : '', url: kind === 'edit' ? oldHref : '' });
        await pauseClock(page); await watchLateSaveFocus(page);
        await page.evaluate(() => {
          const original = mediaAdviceTransferRevealDelta;
          mediaAdviceTransferRevealDelta = fields => {
            const delta = original(fields), anchor = document.activeElement, feedback = mediaAdviceTransferFeedback;
            // Model a native focus reset after the feedback captured its return
            // anchor. This timing also exercises the immediate reduced path.
            anchor.blur();
            window.authoredNeutralFocusReset = { anchor: anchor.id, body: document.activeElement === document.body,
              interacted: feedback.interacted, context: !!mediaAdviceContext() };
            mediaAdviceTransferRevealDelta = original;
            return delta;
          };
        });
        await activate(page, choose(page), 'touch');
        if (kind === 'edit') { await apply(page).waitFor(); await activate(page, apply(page), 'touch'); }
        await eventually(page, () => !mediaAdviceController.dialog.open || mediaAdviceController.dialog.dataset.mediaAdviceClosing === 'true', 'touch transfer should reach its closing phase');
        if (await page.evaluate(() => mediaAdviceController.dialog.open)) await page.clock.fastForward(180);
        await eventually(page, () => !mediaAdviceController.dialog.open, 'touch transfer should return to the form');
        await beginAccent(page);
        const settledY = await page.evaluate(() => scrollY);
        await page.clock.fastForward(motion === 'reduce' ? 700 : 2400);
        assert.deepEqual(await page.evaluate(() => authoredNeutralFocusReset),
          { anchor: '', body: true, interacted: false, context: true });
        assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
        assert.equal(await page.evaluate(() => authoredLateSaveFocusCalls), 1);
        assert.equal(await page.evaluate(() => scrollY), settledY);
        await localOnly(page, state);
      });
    }

    await t.test('neutral BODY focus never overrides a real touch elsewhere in the form', async t => {
      const { page, state } = await setup(t, 420, { height: 912, isMobile: true, inputMethod: 'touch', add: true });
      await pauseClock(page); await transferWithoutReplacement(page); await watchLateSaveFocus(page);
      await activate(page, page.locator('#formTitle'), 'touch');
      const ownership = await page.evaluate(() => {
        document.activeElement.blur();
        return { interacted: mediaAdviceTransferFeedback.interacted, body: document.activeElement === document.body, y: scrollY };
      });
      assert.equal(ownership.interacted, true); assert.equal(ownership.body, true);
      await page.clock.fastForward(4000);
      assert.equal(await page.evaluate(() => document.activeElement === document.body), true);
      assert.equal(await page.evaluate(() => authoredLateSaveFocusCalls), 0);
      assert.equal(await page.evaluate(() => scrollY), ownership.y);
      await localOnly(page, state);
    });

    for (const elapsed of [0, 80]) await t.test(`native return-anchor restoration preserves owned reveal and Save focus / ${elapsed}ms`, async t => {
      const { page, state } = await setup(t, 420, { height: 912, isMobile: true, entryAtTop: true, add: true });
      await pauseClock(page); await transferWithoutReplacement(page, { advanceFrames: false });
      if (elapsed) await page.clock.runFor(elapsed);
      const before = await returnViewport(page);
      await watchLateSaveFocus(page);
      const restored = await page.evaluate(() => {
        const anchor = document.activeElement, feedback = mediaAdviceTransferFeedback, key = JSON.stringify(mediaAdviceContext()), events = [];
        const capture = event => events.push({ type: event.type, targetWindow: event.target === window,
          target: event.target.id, targetBody: event.target === document.body, trusted: event.isTrusted });
        window.addEventListener('blur', capture, { capture: true, once: true });
        document.addEventListener('focusin', capture, { capture: true, once: true });
        // A native focus lifecycle can restore the same return anchor without
        // pointer/key input. This control does not claim Safari emitted it.
        anchor.blur(); anchor.focus({ preventScroll: true });
        window.authoredRestoredFeedback = feedback;
        return { anchor: anchor.id, bodyAnchor: anchor === document.body, sameActive: document.activeElement === anchor, sameContext: key === JSON.stringify(mediaAdviceContext()),
          interacted: feedback.interacted, scrolling: feedback.scrolling, events };
      });
      assert.equal(restored.anchor, ''); assert.equal(restored.bodyAnchor, true); assert.equal(restored.sameActive, true); assert.equal(restored.sameContext, true);
      assert.deepEqual(restored.events, [
        { type: 'blur', targetWindow: false, target: '', targetBody: true, trusted: true },
        { type: 'focusin', targetWindow: false, target: '', targetBody: true, trusted: true },
      ]);
      assert.equal(restored.interacted, false, 'native restoration is not mistaken for new user intent');
      assert.equal(restored.scrolling, true, 'owned reveal remains active after restoration');
      assert.equal(await page.evaluate(() => scrollY), before.y, 'restoring focus uses preventScroll');
      await beginAccent(page);
      assertMobileReturnViewport(await returnViewport(page), before);
      await page.clock.fastForward(2400);
      assert.equal(await page.evaluate(() => authoredRestoredFeedback.interacted), false);
      assert.equal(await page.evaluate(() => authoredLateSaveFocusCalls), 1);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
      // Retain the measured thin outline at the default pixel density too.
      assert.equal(await page.locator('#submitButton').evaluate(button => getComputedStyle(button).outlineWidth), '1px');
      assert.equal(await announcement(page).textContent(), await page.locator('#mediaAdviceTransferStatus').textContent());
      await localOnly(page, state);
    });

    await t.test('hidden-child blur and redundant same-anchor focusin do not acquire user interaction ownership', async t => {
      const { page, state } = await setup(t, 420, { height: 912, isMobile: true, entryAtTop: true, add: true });
      await pauseClock(page); await transferWithoutReplacement(page, { advanceFrames: false });
      const before = await returnViewport(page);
      await watchLateSaveFocus(page);
      const unchanged = await page.evaluate(() => {
        const anchor = document.activeElement, hidden = mediaAdviceController.dialog.querySelector('button'), feedback = mediaAdviceTransferFeedback;
        const hiddenChild = hidden.getClientRects().length === 0;
        hidden.dispatchEvent(new FocusEvent('blur', { bubbles: false, relatedTarget: anchor }));
        anchor.dispatchEvent(new FocusEvent('focusin', { bubbles: true, relatedTarget: anchor }));
        return { hiddenChild, sameActive: document.activeElement === anchor, interacted: feedback.interacted };
      });
      assert.deepEqual(unchanged, { hiddenChild: true, sameActive: true, interacted: false });
      await beginAccent(page);
      assertMobileReturnViewport(await returnViewport(page), before);
      await page.clock.fastForward(2400);
      assert.equal(await page.evaluate(() => authoredLateSaveFocusCalls), 1);
      assert.equal(await page.evaluate(() => document.activeElement.id), 'submitButton');
      await localOnly(page, state);
      for (const control of ['window-blur', 'other-control-focus']) {
        const { page, state } = await setup(t, 420, { height: 912, isMobile: true, entryAtTop: true, add: true });
        await pauseClock(page); await transferWithoutReplacement(page, { advanceFrames: false });
        await watchLateSaveFocus(page);
        const ownership = await page.evaluate(control => {
          if (control === 'window-blur') window.dispatchEvent(new Event('blur'));
          else document.getElementById('added_by').focus({ preventScroll: true });
          return { interacted: mediaAdviceTransferFeedback.interacted, active: document.activeElement.id, y: scrollY };
        }, control);
        assert.equal(ownership.interacted, true, `${control} still cancels automatic navigation`);
        await beginAccent(page); await page.clock.fastForward(2400);
        assert.equal(await page.evaluate(() => authoredLateSaveFocusCalls), 0);
        assert.equal(await page.evaluate(() => document.activeElement.id), ownership.active);
        assert.equal(await page.evaluate(() => scrollY), ownership.y);
        await localOnly(page, state);
      }
    });
  });
