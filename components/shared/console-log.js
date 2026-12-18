/* Console banner and network log, loaded first on every page.
   Each fetch prints "-> METHOD url" when sent and "<- ... status in ms" when answered,
   so a request still in progress is the one with no reply yet. */
(function () {
  if (window.__blueListConsole) return;
  window.__blueListConsole = true;

  try {
    var mono = "font-family:'JetBrains Mono',Consolas,monospace;white-space:pre;";
    var title = mono + 'color:#e08a4f;font-weight:bold;';
    console.log('%c             (\\     /)', mono);
    console.log('%c             ( \\___/ )', mono);
    console.log("%c              (='.'=)%c    Blue List", mono, title);
    console.log('%c              (")_(")', mono);
  } catch (e) { /* no console */ }

  if (typeof window.fetch !== 'function') return;
  var nativeFetch = window.fetch.bind(window);
  var seq = 0;
  // Polled in the background: logged only when slow or failed.
  var QUIET_RE = /\/(?:build-info\.json|api\/(?:[^?]*\/)?(?:status|health))(?:[?#]|$)/i;
  var SLOW_MS = 500;
  // The console gets pasted into bug reports: never print credentials carried by a URL.
  var SECRET_RE = /([?&#](?:[\w-]*token|key|apikey|api_key|code|state|secret|client_secret|sig|signature|password|auth)=)[^&#]*/gi;

  function redact(text) {
    return String(text).replace(SECRET_RE, function (all, name) { return name + '***'; })
      .replace(/\/bot\d+:[\w-]+/g, '/bot***');
  }

  window.fetch = function (input, init) {
    var id = ++seq;
    var method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
    var url = redact((input && input.url) || input);
    var line = method + ' ' + url;
    var quiet = method === 'GET' && QUIET_RE.test(url);
    var start = performance.now();
    var elapsed = function () { return (performance.now() - start).toFixed(1) + 'ms'; };
    if (!quiet) console.log('[bl:net] #' + id + ' -> ' + line);

    return nativeFetch(input, init).then(function (response) {
      var slow = performance.now() - start >= SLOW_MS;
      if (!quiet || slow || !response.ok) {
        if (quiet) console.log('[bl:net] #' + id + ' -> ' + line);
        (response.ok ? console.log : console.warn)(
          '[bl:net] #' + id + ' <- ' + line + ' ' + response.status + (response.ok ? '' : ' (error)') + ' in ' + elapsed());
      }
      return response;
    }, function (error) {
      var aborted = error && error.name === 'AbortError';
      (aborted ? console.log : console.warn)(
        '[bl:net] #' + id + ' <- ' + line + (aborted ? ' aborted' : ' failed') + ' in ' + elapsed());
      throw error;
    });
  };
})();
