(function () {
  try {
    var root = document.documentElement;
    var scheme = localStorage.getItem('mantine-color-scheme-value');

    if (scheme === 'auto') {
      scheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }

    var resolved = scheme === 'light' ? 'light' : 'dark';
    root.setAttribute('data-mantine-color-scheme', resolved);
    root.classList.toggle('dark', resolved === 'dark');
    root.style.colorScheme = resolved;
    root.setAttribute('data-theme-variant', localStorage.getItem('theme_variant') || 'standard');
  } catch {
    // storage blocked; defaults apply on mount
  }
})();
