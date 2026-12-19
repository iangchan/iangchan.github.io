// The light/dark button in the header.
//
// Until the visitor presses it, the page follows their system setting (and keeps following it
// if that changes). Pressing it sets data-theme on <html>, which the stylesheet uses in place
// of the system setting, and remembers the choice for later visits. The inline script in
// index.html's <head> applies a remembered choice before the page draws.
//
// It's a toggle button named "Dark theme": pressed means the page is dark.

const root = document.documentElement;
const button = document.querySelector('[data-testid="theme-toggle"]');
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function currentTheme() {
  return root.dataset.theme ?? (systemDark.matches ? 'dark' : 'light');
}

function render() {
  const dark = currentTheme() === 'dark';
  button.setAttribute('aria-pressed', String(dark));
  button.title = dark ? 'Switch to light theme' : 'Switch to dark theme';
}

if (button) {
  button.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try {
      localStorage.setItem('theme', next);
    } catch {
      // Storage blocked: the choice lasts until the page is closed.
    }
    render();
  });
  systemDark.addEventListener('change', render);
  render();
  button.hidden = false;
}
