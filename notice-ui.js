(() => {
  const init = () => {
    const overlay = document.getElementById('appNoticeOverlay');
    const message = document.getElementById('appNoticeMessage');
    const close = document.getElementById('appNoticeClose');
    const ok = document.getElementById('appNoticeOk');
    if (!overlay || !message || !close || !ok) return;

    let previousFocus = null;
    const hide = () => {
      overlay.classList.add('hidden');
      if (previousFocus && typeof previousFocus.focus === 'function') previousFocus.focus();
    };
    const show = (value) => {
      previousFocus = document.activeElement;
      message.textContent = String(value ?? 'حدث خطأ ما.');
      overlay.classList.remove('hidden');
      ok.focus();
    };

    close.addEventListener('click', hide);
    ok.addEventListener('click', hide);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) hide();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !overlay.classList.contains('hidden')) hide();
    });

    // Keep existing app error handling, but present notices in the site's own UI.
    window.alert = show;
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
