(() => {
  const categories = {
    prescription: 'Prescription',
    otc: 'Over the Counter',
    vitamins: 'Vitamins',
  };
  const searchForm = document.querySelector('#product-search');
  const searchInput = document.querySelector('#medicine-search');
  const searchPanel = document.querySelector('#search-panel');
  const searchStatus = document.querySelector('#search-status');
  const searchResults = document.querySelector('#search-results');
  const offlineNotice = document.querySelector('#connection-notice');
  let catalog;
  let catalogLoading = false;

  const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  const hasOfflineCopy = () => 'serviceWorker' in navigator && !!navigator.serviceWorker.controller;

  function loadCatalog() {
    // Offline, the service worker may still have the catalog saved from an earlier visit.
    if (catalog || catalogLoading || (!navigator.onLine && !hasOfflineCopy())) return;
    catalogLoading = true;
    const script = document.createElement('script');
    script.src = '/assets/shop.js?v=20261127-search-dropdown';
    script.onload = () => {
      if (Array.isArray(window.DUCOR_PRODUCTS)) {
        catalog = window.DUCOR_PRODUCTS.map((product) => ({
          id: product.id,
          name: product.name,
          category: product.category,
          searchName: normalize(product.name).replace(/ /g, ''),
        }));
      }
      catalogLoading = false;
      renderSearch();
    };
    script.onerror = () => {
      script.remove();
      catalogLoading = false;
      renderSearch();
    };
    document.head.appendChild(script);
  }

  function renderSearch() {
    const query = normalize(searchInput.value);
    searchResults.textContent = '';
    searchPanel.hidden = !query;
    if (!query) {
      searchStatus.textContent = '';
      return;
    }
    if (!catalog && !navigator.onLine && !catalogLoading) {
      searchStatus.textContent = 'Reconnect to search the Ducor catalog.';
      return;
    }
    if (!catalog) {
      searchStatus.textContent = catalogLoading
        ? 'Loading the Ducor catalog…'
        : 'The catalog could not load. Tap Search to try again.';
      return;
    }

    const phrase = query.replace(/ /g, '');
    const words = query.split(' ');
    const matches = catalog
      .filter((product) => words.every((word) => product.searchName.includes(word)))
      .sort((a, b) => Number(b.searchName.startsWith(phrase)) - Number(a.searchName.startsWith(phrase))
        || a.name.localeCompare(b.name, 'en', { numeric: true }));
    const shown = matches.slice(0, 10);
    searchStatus.textContent = matches.length > shown.length
      ? 'Showing ' + shown.length + ' of ' + matches.length + ' results. Add a strength or more of the name to narrow your search.'
      : matches.length
        ? matches.length + (matches.length === 1 ? ' result' : ' results')
        : 'No matching medicines. Check the spelling or browse a category below.';

    const items = document.createDocumentFragment();
    for (const product of shown) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      const name = document.createElement('strong');
      const category = document.createElement('small');
      link.href = '/product.html?id=' + encodeURIComponent(product.id) + '&cat=' + encodeURIComponent(product.category);
      name.textContent = product.name;
      category.textContent = categories[product.category];
      link.appendChild(name);
      link.appendChild(category);
      item.appendChild(link);
      items.appendChild(item);
    }
    searchResults.appendChild(items);
  }

  function updateConnectivity() {
    offlineNotice.hidden = navigator.onLine;
    if (normalize(searchInput.value)) loadCatalog();
    renderSearch();
  }

  searchForm.hidden = false;
  searchInput.addEventListener('focus', loadCatalog);
  searchInput.addEventListener('input', renderSearch);
  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (normalize(searchInput.value)) loadCatalog();
    renderSearch();
    const firstResult = searchResults.querySelector('a');
    (firstResult || searchInput).focus();
  });
  searchInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !searchInput.value) return;
    searchInput.value = '';
    renderSearch();
  });
  for (const link of document.querySelectorAll('[data-search-link]')) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      searchInput.focus();
    });
  }
  // Pages outside /app/ are not stored for offline use. When the phone is offline,
  // keep the person in the app and point at the offline notice instead of a browser error page.
  document.addEventListener('click', (event) => {
    if (navigator.onLine || event.defaultPrevented || event.button !== 0
      || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    let link = event.target;
    while (link && link.nodeName !== 'A') link = link.parentNode;
    if (!link || !link.href || link.hasAttribute('data-search-link')) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || url.pathname.indexOf('/app/') === 0) return;
    event.preventDefault();
    offlineNotice.hidden = false;
    if (offlineNotice.scrollIntoView) offlineNotice.scrollIntoView({ block: 'center' });
  });

  // Offline, photos that are saved keep showing; only photos that could not load are hidden.
  const photos = document.querySelectorAll('.hero-photo, .categories img');
  const markPhoto = (img) => {
    img.classList.toggle('is-missing', img.complete && !img.naturalWidth);
  };
  for (const img of photos) {
    markPhoto(img);
    img.addEventListener('error', () => img.classList.add('is-missing'));
    img.addEventListener('load', () => img.classList.remove('is-missing'));
  }

  window.addEventListener('online', updateConnectivity);
  window.addEventListener('offline', updateConnectivity);
  window.addEventListener('pageshow', updateConnectivity);
  updateConnectivity();

  const installButton = document.querySelector('#install');
  const installHelp = document.querySelector('#install-help');
  const installTitle = document.querySelector('#install-title');
  const installSteps = document.querySelector('#install-steps');
  let installPrompt;

  function showInstallHelp() {
    const isiOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const ua = navigator.userAgent;
    // Apps like Facebook, Instagram and Messenger open links in their own browser, which cannot install apps.
    const inAppBrowser = /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Messenger|Line\/|MicroMessenger|; wv\)/.test(ua);
    const iOSOtherBrowser = isiOS && /CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
    installSteps.textContent = inAppBrowser
      ? (isiOS
        ? 'Open this page in Safari first: tap the menu (••• or the compass), choose Open in Safari, then tap Share and Add to Home Screen.'
        : 'Open this page in Chrome first: tap the menu (⋮ or •••), choose Open in Chrome or Open in browser, then choose Install app or Add to Home screen.')
      : iOSOtherBrowser
        ? 'Tap Share, then Add to Home Screen. If you do not see it, open this page in Safari and add it from there.'
        : isiOS
          ? 'In Safari, tap Share, then Add to Home Screen. If you see Open as Web App, leave it on, then tap Add.'
          : 'Open the browser menu and choose Install app or Add to Home screen if available. You can also keep using Ducor in your browser.';
    installHelp.hidden = false;
    installButton.setAttribute('aria-expanded', 'true');
    installTitle.focus();
  }

  function closeInstallHelp() {
    installHelp.hidden = true;
    installButton.setAttribute('aria-expanded', 'false');
  }

  installButton.hidden = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
  });
  window.addEventListener('appinstalled', () => {
    closeInstallHelp();
    installButton.hidden = true;
  });
  installButton.addEventListener('click', () => {
    if (installPrompt) {
      const prompt = installPrompt;
      installPrompt = null;
      try {
        Promise.resolve(prompt.prompt()).catch(showInstallHelp);
      } catch (error) {
        showInstallHelp();
      }
      return;
    }
    showInstallHelp();
  });
  document.querySelector('#install-done').addEventListener('click', () => {
    closeInstallHelp();
    installButton.focus();
  });

  if ('serviceWorker' in navigator) {
    const keepPhotosOffline = (registration) => {
      const worker = registration && registration.active;
      if (!worker) return;
      const send = (urls) => { if (urls.length) worker.postMessage({ type: 'cache-images', urls }); };
      const shown = [];
      for (const img of photos) {
        if (img.complete && img.naturalWidth) shown.push(img.currentSrc || img.src);
        else img.addEventListener('load', () => send([img.currentSrc || img.src]), { once: true });
      }
      send(shown);
    };
    const register = () => {
      navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' })
        .then(() => navigator.serviceWorker.ready)
        .then(keepPhotosOffline)
        .catch((error) => {
          console.warn('Ducor offline app shell could not register:', error);
        });
    };
    // Register after the page has loaded so the first visit on a slow connection is not slowed down.
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);
  }
})();
