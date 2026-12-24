/* Sets night or day before the page is drawn, so it never flashes. Loaded in the head of every page. */
(function (root) {
  root.classList.add('js');
  var saved; try { saved = localStorage.getItem('light'); } catch (e) { /* private window: fine */ }
  root.dataset.light = saved === 'day' || saved === 'night' ? saved : matchMedia('(prefers-color-scheme: light)').matches ? 'day' : 'night';
})(document.documentElement);
