// Before the first paint, so the saved theme does not flash. A file, not inline: the CSP allows no inline script.
try {
  var theme = localStorage.getItem('wgames.theme');
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  if (localStorage.getItem('wgames.contrast') === 'true')
    document.documentElement.dataset.contrast = 'more';
} catch (e) {}
