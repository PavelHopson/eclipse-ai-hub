// Synthetic local UI QA; disposable Edge profile; clipboard is stubbed (no OS clipboard writes).
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.ECLIPSE_PLAYWRIGHT_PATH);
const base = 'http://127.0.0.1:4193';
const out = path.resolve(__dirname, '../.artifacts/project-memory-20260910');
const errors = [], external = [], mutations = [], checks = [];
const choosePage = (p, name) => p.getByRole('navigation').getByRole('button', { name, exact: true }).click();
async function overflow(p) {
  const sizes = await p.evaluate(() => { const main = document.querySelector('.eclipse-main-grid'); return { page: document.documentElement.scrollWidth, viewport: innerWidth, main: main.clientWidth, scroll: main.scrollWidth }; });
  assert.ok(sizes.page <= sizes.viewport + 1 && sizes.scroll <= sizes.main + 1, JSON.stringify(sizes));
}
async function add(p, body, source = 'Моё решение', topics = 'релиз') {
  await p.getByRole('textbox', { name: 'Что нужно помнить', exact: true }).fill(body);
  await p.getByRole('textbox', { name: 'Источник или основание', exact: true }).fill(source);
  await p.getByRole('textbox', { name: 'Темы через запятую', exact: true }).fill(topics);
  await p.getByRole('button', { name: 'Добавить на проверку', exact: true }).click();
}
(async () => {
  await fs.mkdir(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.ECLIPSE_BROWSER_PATH, headless: true });
  try {
    for (const width of [1440, 390, 320]) {
      const ctx = await browser.newContext({ viewport: { width, height: 1000 }, reducedMotion: width < 600 ? 'reduce' : 'no-preference' });
      await ctx.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.__memoryQaClipboard = text; } } });
      });
      await ctx.route('**/*', route => {
        const request = route.request(), url = new URL(request.url());
        if (!['GET', 'HEAD'].includes(request.method()) || url.pathname.startsWith('/api/')) { mutations.push(url.pathname); return route.abort(); }
        if (url.origin !== base && !['data:', 'blob:'].includes(url.protocol)) { external.push(url.origin); return route.abort(); }
        return route.continue();
      });
      const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
      let refuseDialog = false; p.on('dialog', dialog => refuseDialog ? dialog.dismiss() : dialog.accept());
      await p.goto(base); await choosePage(p, 'Память проектов');
      if (width < 600) assert.ok(await p.getByRole('button', { name: 'Развернуть меню', exact: true }).evaluate(el => {
        const button = el.getBoundingClientRect(), sidebar = el.closest('aside').getBoundingClientRect(); return button.right <= sidebar.right && button.left >= sidebar.left;
      }), 'Collapsed sidebar toggle overlaps the page');
      await p.getByRole('textbox', { name: 'Название нового проекта', exact: true }).fill('Eclipse Library');
      await p.getByRole('textbox', { name: 'Название нового проекта', exact: true }).press('Tab');
      assert.equal(await p.getByRole('button', { name: 'Создать проект памяти', exact: true }).evaluate(el => el === document.activeElement), true);
      await p.keyboard.press('Enter');
      const projectSelect = p.getByRole('combobox', { name: 'Текущий проект', exact: true }); const firstProject = await projectSelect.inputValue();
      await add(p, 'Демонстрация библиотеки 19 сентября.');
      const notes = p.locator('.memory-fact');
      assert.equal(await notes.count(), 1); assert.equal(await notes.first().getByRole('checkbox').isDisabled(), true);
      await notes.first().getByRole('button', { name: 'Подтвердить факт', exact: true }).click();
      await notes.first().getByRole('checkbox').check(); await p.getByRole('button', { name: 'Подготовить для сообщения (1)', exact: true }).click();
      const packet = p.getByRole('textbox', { name: 'Подготовленные факты', exact: true });
      assert.ok((await packet.inputValue()).includes('sourceContentTrusted'));
      await p.getByRole('button', { name: 'Скопировать текст', exact: true }).click();
      assert.ok((await p.evaluate(() => window.__memoryQaClipboard)).includes('19 сентября'));
      await notes.first().getByRole('button', { name: 'Изменить', exact: true }).click();
      await p.getByRole('textbox', { name: 'Что нужно помнить', exact: true }).fill('Демонстрация библиотеки 26 сентября.');
      await p.getByRole('button', { name: 'Сохранить на проверку', exact: true }).click();
      assert.equal(await packet.count(), 0); assert.equal(await notes.first().getByRole('checkbox').isDisabled(), true);
      await notes.first().getByRole('button', { name: 'Подтвердить факт', exact: true }).click();
      await p.getByRole('textbox', { name: 'Найти факт в этом проекте', exact: true }).fill('релиз'); assert.equal(await notes.count(), 1);
      await p.getByRole('textbox', { name: 'Найти факт в этом проекте', exact: true }).fill('бюджет'); assert.equal(await notes.count(), 0);
      await p.getByRole('textbox', { name: 'Найти факт в этом проекте', exact: true }).fill('');
      await notes.first().getByRole('button', { name: 'Убрать факт', exact: true }).click(); assert.equal(await notes.count(), 0);
      await p.getByRole('button', { name: 'Вернуть на проверку', exact: true }).click();
      assert.equal(await notes.first().getByRole('checkbox').isDisabled(), true);
      await notes.first().getByRole('button', { name: 'Подтвердить факт', exact: true }).click();
      await add(p, '<img src=x onerror=alert(1)>', 'https://example.invalid/reference', 'безопасность');
      assert.equal(await p.locator('.memory-page img').count(), 0); assert.equal(await p.locator('.memory-page a[href="https://example.invalid/reference"]').count(), 0);
      const download = p.waitForEvent('download'); await p.getByRole('button', { name: 'Скачать для сохранения', exact: true }).click();
      const raw = await fs.readFile(await (await download).path(), 'utf8'); const saved = JSON.parse(raw);
      assert.equal(saved.facts.length, 2); assert.equal(raw.includes('reviewed'), false);
      await p.getByRole('button', { name: 'Новый проект памяти', exact: true }).click();
      await p.getByRole('textbox', { name: 'Название нового проекта', exact: true }).fill('Eclipse Media');
      await p.getByRole('button', { name: 'Создать проект памяти', exact: true }).click(); assert.equal(await notes.count(), 0);
      await add(p, 'Ролик длится 30 секунд.');
      const secondProject = await projectSelect.inputValue();
      await p.getByRole('textbox', { name: 'Что нужно помнить', exact: true }).fill('Несохранённая правка');
      refuseDialog = true; await projectSelect.selectOption(firstProject); assert.equal(await projectSelect.inputValue(), secondProject);
      refuseDialog = false; await projectSelect.selectOption(firstProject); assert.equal(await notes.count(), 2);
      assert.equal(await p.getByRole('textbox', { name: 'Что нужно помнить', exact: true }).inputValue(), '');
      await choosePage(p, 'AI Builder'); await choosePage(p, 'Память проектов'); assert.equal(await notes.count(), 2);
      await p.getByRole('button', { name: 'Новый проект памяти', exact: true }).waitFor();
      await p.getByRole('heading', { name: 'Память проектов', exact: true }).scrollIntoViewIfNeeded();
      await overflow(p); await p.screenshot({ path: path.join(out, `memory-${width}.png`) });
      if (width < 600) { await p.locator('.memory-facts').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(out, `facts-${width}.png`) }); }
      await p.getByLabel('Открыть файл памяти').setInputFiles({ name: 'memory.json', mimeType: 'application/json', buffer: Buffer.from(raw) });
      await p.getByRole('button', { name: 'Добавить отдельным проектом', exact: true }).click();
      assert.notEqual(await projectSelect.inputValue(), firstProject); assert.equal(await notes.count(), 2);
      assert.equal(await notes.getByRole('button', { name: 'Подтвердить факт', exact: true }).count(), 2);
      const poisoned = { ...saved, facts: [{ ...saved.facts[0], reviewed: true }] };
      await p.getByLabel('Открыть файл памяти').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(poisoned)) });
      await p.getByRole('alert').filter({ hasText: 'неизвестные поля' }).waitFor(); assert.equal(await notes.count(), 2);
      await p.reload(); await choosePage(p, 'Память проектов');
      await p.getByRole('heading', { name: 'Начните с одного проекта', exact: true }).waitFor();
      await p.getByLabel('Открыть файл памяти').setInputFiles({ name: 'memory.json', mimeType: 'application/json', buffer: Buffer.from(raw) });
      await p.getByRole('button', { name: 'Добавить отдельным проектом', exact: true }).click(); assert.equal(await notes.count(), 2);
      assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter(key => /memory/i.test(key))), []);
      checks.push({ width, reducedMotion: width < 600, keyboardCreate: true, humanReview: true, revisionReset: true, keywordSearch: true, removeRestore: true, projectIsolation: true, dirtySwitchCancel: true, moduleNavigationRetainsMemory: true, fileRoundtrip: true, importNeverAutoApproves: true, invalidImportPreservesCurrent: true, reloadIsEmpty: true, inertHtmlAndUrls: true, clipboardStub: true, noHorizontalOverflow: true });
      await ctx.close();
    }
    assert.deepEqual(errors, []); assert.deepEqual(external, []); assert.deepEqual(mutations, []);
    const result = { checks, errors, external, mutations };
    await fs.writeFile(path.join(out, 'results.json'), JSON.stringify(result, null, 2)); console.log(JSON.stringify(result));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
