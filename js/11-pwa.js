    /* ═══════════════════════════════════════
       PWA — SERVICE WORKER
    ═══════════════════════════════════════ */
    // Browsers refuse service workers loaded from blob: URLs, so the old inline-blob
    // registration always failed. Register the real sw.js file (see sw.js for caching rules).
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      // Fails harmlessly where service workers are not allowed (sandboxed previews, some browsers)
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
    }
