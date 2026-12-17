const test = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const qpt = createRequire(__filename)('../web/qpt.js');

const TB = 'https://toolbox-site.19jpz-3.workers.dev';
const item = { url: 'https://news.tvbs.com.tw/cars/4032757', titles: [{ t: 'A\n第二行' }, { t: 'B' }] };

// 假 window：記錄監聽；open 回傳假視窗（可記錄 postMessage），也可設成回 null（被封鎖）
function fakeWin(opts) {
  opts = opts || {};
  const listeners = [];
  const w = { posted: [], postMessage(msg, target) { if (opts.throwOnPost) throw new Error('x'); w.posted.push({ msg, target }); } };
  const win = {
    w, opened: [],
    open(url, name, features) { win.opened.push({ url, name, features }); return opts.blocked ? null : w; },
    addEventListener(type, fn) { if (type === 'message') listeners.push(fn); },
    removeEventListener(type, fn) { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); },
    emit(event) { listeners.slice().forEach((fn) => fn(event)); },
    listenerCount() { return listeners.length; }
  };
  return win;
}
function fakeTimers() {
  const pending = [];
  return {
    setTimeout(fn, ms) { pending.push({ fn, ms, live: true }); return pending.length - 1; },
    clearTimeout(id) { if (pending[id]) pending[id].live = false; },
    fire() { pending.filter((p) => p.live).forEach((p) => { p.live = false; p.fn(); }); },
    pending
  };
}
const ready = (win, over) => ({ source: win.w, origin: TB, data: Object.assign({ source: 'tbx-shell', type: 'handoff-ready', v: 1, nonce: 'n-123' }, over) });
const run = (win, t, pos, it) => qpt.send({ win, item: it || item, pos: pos || 0, setTimeout: t.setTimeout, clearTimeout: t.clearTimeout });

test('開的是工具箱首頁，且「不帶 noopener」（要保留 window.opener 才能握手）', async () => {
  const win = fakeWin(), t = fakeTimers();
  const p = run(win, t);
  assert.equal(win.opened.length, 1);
  assert.equal(win.opened[0].url, TB + '/');
  assert.equal(win.opened[0].name, '_blank');
  assert.equal(win.opened[0].features, undefined);
  win.emit(ready(win));
  await p;
});

test('收到正確的 ready → 送出網址與目前版本的改標；targetOrigin 寫死工具箱、nonce 原樣帶回；只送一次並移除監聽', async () => {
  const win = fakeWin(), t = fakeTimers();
  const p = run(win, t, 1);
  win.emit(ready(win));
  assert.deepEqual(await p, { status: 'sent' });
  assert.equal(win.w.posted.length, 1);
  assert.equal(win.w.posted[0].target, TB);
  assert.deepEqual(win.w.posted[0].msg, { source: 'hottopic', type: 'handoff', v: 1, nonce: 'n-123', url: item.url, title: 'B' });
  assert.equal(win.listenerCount(), 0);
  win.emit(ready(win, { nonce: 'n-456' }));
  assert.equal(win.w.posted.length, 1, '之後再收到 ready 也不會再送');
});

test('第 1 版標題含換行原樣帶；沒有改標就省略 title', async () => {
  const a = fakeWin(), ta = fakeTimers();
  const pa = run(a, ta, 0); a.emit(ready(a)); await pa;
  assert.equal(a.w.posted[0].msg.title, 'A\n第二行');
  const b = fakeWin(), tb = fakeTimers();
  const pb = run(b, tb, 0, { url: item.url, titles: [] }); b.emit(ready(b)); await pb;
  assert.equal('title' in b.w.posted[0].msg, false);
});

test('不是剛開的那個視窗、origin 不對、格式不對、沒有 nonce 的訊息一律忽略，不送資料', async () => {
  const win = fakeWin(), t = fakeTimers();
  const p = run(win, t);
  win.emit({ source: {}, origin: TB, data: ready(win).data });                       // 別的視窗
  win.emit({ source: win.w, origin: 'https://evil.example', data: ready(win).data }); // origin 不對
  win.emit({ source: win.w, origin: TB + '.evil.example', data: ready(win).data });
  win.emit(ready(win, { source: 'other' }));
  win.emit(ready(win, { type: 'x' }));
  win.emit(ready(win, { v: 2 }));
  win.emit(ready(win, { nonce: '' }));
  win.emit(ready(win, { nonce: 5 }));
  win.emit({ source: win.w, origin: TB, data: null });
  assert.equal(win.w.posted.length, 0);
  assert.equal(win.listenerCount(), 1, '還在等正確的 ready');
  t.fire();
  assert.deepEqual(await p, { status: 'timeout' });
});

test('逾時 → timeout，移除監聽，之後遲到的 ready 不會再送', async () => {
  const win = fakeWin(), t = fakeTimers();
  const p = run(win, t);
  assert.equal(t.pending[0].ms, qpt.TIMEOUT_MS);
  t.fire();
  assert.deepEqual(await p, { status: 'timeout' });
  assert.equal(win.listenerCount(), 0);
  win.emit(ready(win));
  assert.equal(win.w.posted.length, 0);
});

test('window.open 被封鎖（回 null）→ blocked，不留監聽與計時器', async () => {
  const win = fakeWin({ blocked: true }), t = fakeTimers();
  assert.deepEqual(await run(win, t), { status: 'blocked' });
  assert.equal(win.listenerCount(), 0);
  assert.equal(t.pending.length, 0);
});

test('postMessage 丟例外 → failed', async () => {
  const win = fakeWin({ throwOnPost: true }), t = fakeTimers();
  const p = run(win, t);
  win.emit(ready(win));
  assert.deepEqual(await p, { status: 'failed' });
  assert.equal(win.listenerCount(), 0);
});

test('只收 https://news.tvbs.com.tw/ 的網址：其餘 bad_url，連視窗都不開', async () => {
  for (const u of ['', null, undefined, 'not a url', 'http://news.tvbs.com.tw/x/1', 'https://example.com/x/1',
    'https://news.tvbs.com.tw.evil.com/x/1', 'https://user:pw@news.tvbs.com.tw/x/1', 'javascript:alert(1)']) {
    const win = fakeWin(), t = fakeTimers();
    assert.deepEqual(await run(win, t, 0, { url: u, titles: [{ t: 'T' }] }), { status: 'bad_url' }, String(u));
    assert.equal(win.opened.length, 0);
  }
  assert.deepEqual(await qpt.send({ win: fakeWin(), item: null, pos: 0 }), { status: 'bad_url' });
});
