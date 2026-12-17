/* 「直接產圖」連結產生器：把新聞網址與目前顯示的改標組成「小編工具箱」新站的網址
 * （https://newscard-hstool.pages.dev/?url=…&title=…）。新站載入時會自動把 url／title
 * 當成貼上的內容、抓文章並以該標題直出。這裡只組網址，不發請求、不改任何資料。語法限 ES2019 以內。 */
var HotNewsQpt = (function () {
  var BASE = 'https://newscard-hstool.pages.dev/';
  var NEWS_HOST = 'news.tvbs.com.tw';

  // 新站只接受 https://news.tvbs.com.tw/ 開頭的網址
  function isSupportedUrl(u) {
    try {
      var x = new URL(String(u || ''));
      return x.protocol === 'https:' && x.hostname.toLowerCase() === NEWS_HOST && !x.username && !x.password;
    } catch (e) { return false; }
  }

  // 目前輪播到第 pos 版的改標；沒有改標就不帶 title（只帶網址）
  function currentTitle(item, pos) {
    var t = item.titles && item.titles[pos];
    return t && typeof t.t === 'string' && t.t ? t.t : '';
  }

  // → 新站網址；網址不是 TVBS 新聞時回傳空字串
  function buildLink(item, pos) {
    if (!item || !isSupportedUrl(item.url)) return '';
    var q = 'url=' + encodeURIComponent(item.url);
    var title = currentTitle(item, pos);
    if (title) q += '&title=' + encodeURIComponent(title);
    return BASE + '?' + q;
  }

  return { BASE: BASE, isSupportedUrl: isSupportedUrl, buildLink: buildLink };
})();

if (typeof module !== 'undefined' && module.exports) { module.exports = HotNewsQpt; }
