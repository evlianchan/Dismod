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
  const matchesBanner = (el) => {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (el.matches?.('div.bar[role="note"][aria-label="Hosting notice"]')) return true;
    if (el.matches?.('a[href*="hostinger.com"]')) return true;
    const text = (el.textContent || '').trim();
    return text.includes('This website is hosted on the Hostinger') && text.length < 300;
  };

  const removeFromRoot = (root) => {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    const toRemove = [];
    let current = walker.currentNode;

    while (current) {
      if (current.shadowRoot) {
        removeFromRoot(current.shadowRoot);
      }
      if (matchesBanner(current)) {
        const host = current.getRootNode?.()?.host;
        const target = current.closest?.('div.bar, [data-hostinger-banner], [class*="hostinger"]') || host || current;
        toRemove.push(target);
      }
      current = walker.nextNode();
    }

    for (const el of new Set(toRemove)) {
      try {
        el.remove();
      } catch {
        el.style.setProperty('display', 'none', 'important');
      }
    }
  };

  const run = () => {
    removeFromRoot(document);
  };

  run();

  if (typeof MutationObserver !== 'undefined') {
    const startObserver = () => {
      const target = document.documentElement || document.body;
      if (!target) return;
      const observer = new MutationObserver(run);
      observer.observe(target, { childList: true, subtree: true });
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startObserver, { once: true });
    } else {
      startObserver();
    }
  }

  setInterval(run, 1500);
})();
