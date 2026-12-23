// Runs before the app. Browsers may refuse the login cookie when the panel is shown in the frame of another site, like
// the preview of an online editor. The frame then names itself in every request and the mock keeps the login for it.
(() => {
  const PARAMETER = 'mock_frame';

  let framed = false;
  try {
    void window.top.location.href;
  } catch {
    framed = true;
  }

  let id = null;
  try {
    // a window opened from the frame starts with a copy of this, and with it the login
    id = sessionStorage.getItem(PARAMETER);
    if (!id && framed) sessionStorage.setItem(PARAMETER, (id = Math.random().toString(36).slice(2)));
  } catch {
    // storage is refused as well, the name is the one thing left that survives a reload
    if (framed) id = window.name ||= Math.random().toString(36).slice(2);
  }
  if (!id) return;

  const named = (input) => {
    const url = new URL(input, window.location.href);
    if (url.host !== window.location.host || !/^\/(api|wings-proxy)\//.test(url.pathname)) return input;
    if (!url.searchParams.has(PARAMETER)) {
      url.search += `${url.search ? '&' : '?'}${PARAMETER}=${encodeURIComponent(id)}`;
    }
    return url.href;
  };

  const { open } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    return open.call(this, method, named(url), ...rest);
  };

  const { fetch } = window;
  window.fetch = (input, init) =>
    fetch(input instanceof Request ? new Request(named(input.url), input) : named(input), init);

  window.WebSocket = class extends WebSocket {
    constructor(url, protocols) {
      super(named(url), protocols);
    }
  };

  // logging in with an oauth provider leaves the page
  window.navigation?.addEventListener('navigate', (event) => {
    const url = named(event.destination.url);
    if (!event.cancelable || url === event.destination.url || event.downloadRequest !== null) return;
    if (new URL(event.destination.url).searchParams.has(PARAMETER)) return;
    event.preventDefault();
    window.location.href = url;
  });
})();
