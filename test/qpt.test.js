const test = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const qpt = createRequire(__filename)('../web/qpt.js');

const item = { url: 'https://news.tvbs.com.tw/cars/4032757', titles: [{ t: 'A\n第二行' }, { t: 'B' }] };

function parse(link) {
  const u = new URL(link);
  return { origin: u.origin, path: u.pathname, url: u.searchParams.get('url'), title: u.searchParams.get('title'), keys: [...u.searchParams.keys()] };
}

test('buildLink 指向小編工具箱新站，帶網址與目前輪播那版的改標（含換行）', () => {
  const m = parse(qpt.buildLink(item, 0));
  assert.equal(m.origin, 'https://newscard-hstool.pages.dev');
  assert.equal(m.path, '/');
  assert.equal(m.url, item.url);
  assert.equal(m.title, 'A\n第二行');
  assert.equal(parse(qpt.buildLink(item, 1)).title, 'B');
});

test('buildLink 沒有改標時省略 title，只帶網址', () => {
  assert.deepEqual(parse(qpt.buildLink({ url: item.url, titles: [] }, 0)).keys, ['url']);
  assert.deepEqual(parse(qpt.buildLink({ url: item.url }, 0)).keys, ['url']);
  assert.deepEqual(parse(qpt.buildLink({ url: item.url, titles: [{ t: '' }] }, 0)).keys, ['url']);
});

test('buildLink 的網址與標題要完整編碼（& # ? 空白不會截斷參數）', () => {
  const m = parse(qpt.buildLink({ url: 'https://news.tvbs.com.tw/x/1?a=1&b=2', titles: [{ t: 'Q&A #1 ?= 好' }] }, 0));
  assert.equal(m.url, 'https://news.tvbs.com.tw/x/1?a=1&b=2');
  assert.equal(m.title, 'Q&A #1 ?= 好');
  assert.deepEqual(m.keys, ['url', 'title']);
});

test('buildLink 只接受 https://news.tvbs.com.tw/ 的網址，其餘回傳空字串', () => {
  for (const u of ['', null, undefined, 'not a url', 'http://news.tvbs.com.tw/x/1', 'https://example.com/x/1',
    'https://news.tvbs.com.tw.evil.com/x/1', 'https://user:pw@news.tvbs.com.tw/x/1', 'javascript:alert(1)']) {
    assert.equal(qpt.buildLink({ url: u, titles: [{ t: 'T' }] }, 0), '', String(u));
  }
  assert.equal(qpt.buildLink(null, 0), '');
});
