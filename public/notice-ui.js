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

(function initHostingerBannerRemoval() {
  const BANNER_SELECTOR = [
    'div.bar[role="note"][aria-label="Hosting notice"]',
    'div.bar a[href*="hostinger.com"][href*="free-trial-banner"]'
  ].join(',');

  const removeHostingerBanner = (root = document) => {
    const matches = new Set();

    root.querySelectorAll?.(BANNER_SELECTOR).forEach((el) => {
      const bar = el.matches?.('div.bar') ? el : el.closest('div.bar');
      if (bar) matches.add(bar);
    });

    matches.forEach((bar) => bar.remove());
  };

  const start = () => {
    removeHostingerBanner(document);

    if (!document.documentElement || typeof MutationObserver === 'undefined') {
      return;
    }

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE) continue;
          if (node.matches?.('div.bar') || node.querySelector?.(BANNER_SELECTOR)) {
            removeHostingerBanner(document);
            return;
          }
        }
      }
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();
