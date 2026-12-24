(function () {
  var theme;
  try { theme = localStorage.getItem('clyvora-theme'); } catch (error) { /* Storage is optional. */ }
  if (theme !== 'dark' && theme !== 'light') theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  if (theme === 'dark') document.querySelector('meta[name="theme-color"]').setAttribute('content', '#171816');
})();
