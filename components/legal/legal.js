// Language of the legal pages lives in the URL (?lang=en, or the older #en anchor).
(function () {
  var query = new URLSearchParams(location.search).get('lang');
  var lang = query === 'en' || (!query && location.hash === '#en') ? 'en' : 'fr';
  var html = document.documentElement;
  html.lang = lang;
  html.dataset.view = lang;
  document.title = document.querySelector('.lg-doc[lang="' + lang + '"] h1').textContent + ' · Blue List';
  document.querySelectorAll('[data-set-lang]').forEach(function (a) {
    if (a.dataset.setLang === lang) a.setAttribute('aria-current', 'true');
  });
  document.querySelectorAll('[data-keep-lang]').forEach(function (a) { a.search = '?lang=' + lang; });
})();
