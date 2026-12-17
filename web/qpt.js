/* 「立即發布」傳送器：在新分頁開「小編工具箱」，等它發「準備好了」後，把新聞網址與目前顯示的改標
 * 用 postMessage 交給它。為了讓工具箱能確認「資料真的來自熱門新聞庫」，這裡有三個不能改的要點：
 *   1. 用 window.open 開，且不能加 noopener（要保留 window.opener，工具箱才能回頭發握手訊息）；
 *   2. 只接受「剛開的那個視窗」且 origin 就是工具箱的 ready 訊息；
 *   3. 回傳時 targetOrigin 寫死工具箱 origin（不用 '*'），並原樣帶回它給的一次性 nonce。
 * 工具箱那邊（socialmediaeditor 的 shell/handoff.js）以瀏覽器填的 event.origin 驗證寄件者。
 * 只開視窗與傳訊息，不發網路請求、不改任何資料。語法限 ES2019 以內。 */
var HotNewsQpt = (function () {
  var ORIGIN = 'https://toolbox-site.19jpz-3.workers.dev';
  var BASE = ORIGIN + '/';
  var NEWS_HOST = 'news.tvbs.com.tw';
  var TIMEOUT_MS = 15000;   // 工具箱訪客模式最多先等 1.5 秒才啟動，再加上載入時間

  // 這邊只放行 https://news.tvbs.com.tw/ 的網址（工具箱後端的白名單是 tvbs.com.tw）
  function isSupportedUrl(u) {
    try {
      var x = new URL(String(u || ''));
      return x.protocol === 'https:' && x.hostname.toLowerCase() === NEWS_HOST && !x.username && !x.password;
    } catch (e) { return false; }
  }

  // 目前輪播到第 pos 版的改標；沒有改標就回空字串（只送網址）
  function currentTitle(item, pos) {
    var t = item.titles && item.titles[pos];
    return t && typeof t.t === 'string' && t.t ? t.t : '';
  }

  // → Promise<{status:'sent'|'bad_url'|'blocked'|'timeout'|'failed'}>
  // 必須在使用者點擊的同一個事件裡同步呼叫（window.open 才不會被彈出視窗封鎖擋掉）
  function send(opts) {
    var win = opts.win, item = opts.item;
    if (!item || !isSupportedUrl(item.url)) return Promise.resolve({ status: 'bad_url' });
    var url = item.url, title = currentTitle(item, opts.pos);
    var st = opts.setTimeout || function (f, ms) { return setTimeout(f, ms); };
    var ct = opts.clearTimeout || function (id) { clearTimeout(id); };
    return new Promise(function (resolve) {
      var w = null, timer = null;
      function done(result) {
        win.removeEventListener('message', onMessage);
        if (timer !== null) ct(timer);
        resolve(result);
      }
      function onMessage(event) {
        if (!w || event.source !== w || event.origin !== ORIGIN) return;
        var d = event.data;
        if (!d || d.source !== 'tbx-shell' || d.type !== 'handoff-ready' || d.v !== 1 || typeof d.nonce !== 'string' || !d.nonce) return;
        var msg = { source: 'hottopic', type: 'handoff', v: 1, nonce: d.nonce, url: url };
        if (title) msg.title = title;
        try { w.postMessage(msg, ORIGIN); } catch (e) { done({ status: 'failed' }); return; }
        done({ status: 'sent' });
      }
      win.addEventListener('message', onMessage);
      w = win.open(BASE, '_blank');   // 刻意不帶 noopener
      if (!w) { done({ status: 'blocked' }); return; }
      timer = st(function () { timer = null; done({ status: 'timeout' }); }, opts.timeoutMs || TIMEOUT_MS);
    });
  }

  return { ORIGIN: ORIGIN, BASE: BASE, TIMEOUT_MS: TIMEOUT_MS, isSupportedUrl: isSupportedUrl, send: send };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = HotNewsQpt; }
