/* Screen-layout switcher (1 / 2 / 4 / 6 screens), shared by index.html and multi.html */
(function () {
  var ICON = {
    1: '<rect x="3" y="4" width="18" height="16" rx="2"/>',
    2: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16"/>',
    4: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M3 12h18"/>',
    6: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 4v16M3 12h18"/>',
  };
  window.mountLayouts = function (el, current, onPick) {
    el.innerHTML = [1, 2, 4, 6].map(function (n) {
      var t = n === 1 ? '1 screen (full size)' : n + ' screens';
      return '<button data-n="' + n + '" class="' + (n === current ? 'on' : '') + '" title="' + t + '" aria-label="' + t + '">' +
        '<svg viewBox="0 0 24 24" class="ic">' + ICON[n] + '</svg><span>' + n + '</span></button>';
    }).join('');
    el.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var n = +b.dataset.n; if (n !== current) onPick(n);
    });
  };
})();
