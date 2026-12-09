// Only this module knows about browser-specific extension APIs.
(() => {
  'use strict';
  const firefox = globalThis.browser;
  const chromium = globalThis.chrome;
  const extension = firefox || chromium;
  globalThis.startPageBrowser = Object.freeze({
    isFirefox: Boolean(firefox),
    storage: extension?.storage?.local,
    async topSites() {
      if (firefox?.topSites) return firefox.topSites.get({ limit: 8 });
      if (chromium?.topSites) {
        return new Promise((resolve, reject) => {
          chromium.topSites.get(sites => {
            if (chromium.runtime?.lastError) reject(new Error(chromium.runtime.lastError.message));
            else resolve(sites || []);
          });
        });
      }
      return [];
    },
    faviconUrl(pageUrl) {
      // Firefox has no Chromium _favicon endpoint. Never use an external
      // favicon service: it would disclose the user's saved URLs.
      if (firefox || !chromium?.runtime?.getURL) return null;
      const url = new URL(chromium.runtime.getURL('/_favicon/'));
      url.searchParams.set('pageUrl', pageUrl);
      url.searchParams.set('size', '32');
      return url.href;
    },
  });
})();
