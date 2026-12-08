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
  const featured = document.querySelector('#featured');
  const featuredProducts = document.querySelector('#featured-products');

  const normalize = (value) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const compact = (value) => normalize(value).replaceAll(' ', '');
  const catalog = Array.isArray(window.DUCOR_PRODUCTS)
    ? window.DUCOR_PRODUCTS.map((product) => ({
      ...product,
      searchName: compact(product.name),
    }))
    : null;

  function productLink(product) {
    const params = new URLSearchParams({ id: product.id, cat: product.category });
    const link = document.createElement('a');
    link.href = '/product.html?' + params;
    return link;
  }

  function arrowIcon() {
    const namespace = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(namespace, 'svg');
    const use = document.createElementNS(namespace, 'use');
    icon.setAttribute('aria-hidden', 'true');
    use.setAttribute('href', '#icon-arrow');
    icon.append(use);
    return icon;
  }

  function renderSearch() {
    const query = normalize(searchInput.value);
    searchResults.replaceChildren();
    searchPanel.hidden = !query;
    if (!query) {
      searchStatus.textContent = '';
      return;
    }
    if (!navigator.onLine) {
      searchStatus.textContent = 'Reconnect to search the Ducor catalog.';
      return;
    }
    if (!catalog) {
      searchStatus.textContent = 'The catalog could not load. Refresh the page to try again.';
      return;
    }

    const phrase = compact(query);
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

    for (const product of shown) {
      const item = document.createElement('li');
      const link = productLink(product);
      const text = document.createElement('span');
      const name = document.createElement('strong');
      const category = document.createElement('small');
      name.textContent = product.name;
      category.textContent = categories[product.category];
      text.append(name, category);
      link.append(text, arrowIcon());
      item.append(link);
      searchResults.append(item);
    }
  }

  function renderFeatured() {
    for (const id of ['otc002', 'vit008', 'otc056']) {
      const product = catalog?.find((entry) => entry.id === id);
      const photo = product && window.productJpgUrl?.(product.id);
      if (!photo) continue;

      const link = productLink(product);
      const image = document.createElement('img');
      const label = document.createElement('span');
      const name = document.createElement('strong');
      link.className = 'product-card';
      image.src = photo;
      image.alt = '';
      image.loading = 'lazy';
      image.width = 320;
      image.height = 200;
      image.addEventListener('error', () => { image.hidden = true; });
      name.textContent = product.name;
      label.append(name, arrowIcon());
      link.append(image, label);
      featuredProducts.append(link);
    }
  }

  function updateConnectivity() {
    offlineNotice.hidden = navigator.onLine;
    featured.hidden = !navigator.onLine || !featuredProducts.childElementCount;
    renderSearch();
  }

  searchInput.addEventListener('input', renderSearch);
  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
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
      searchInput.scrollIntoView({ block: 'center' });
      searchInput.focus({ preventScroll: true });
    });
  }
  window.addEventListener('online', updateConnectivity);
  window.addEventListener('offline', updateConnectivity);
  window.addEventListener('pageshow', updateConnectivity);
  renderFeatured();
  updateConnectivity();

  const installButton = document.querySelector('#install');
  const installHelp = document.querySelector('#install-help');
  const installSteps = document.querySelector('#install-steps');
  const standalone = window.matchMedia('(display-mode: standalone)');
  let installPrompt;

  installButton.hidden = standalone.matches || navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
  });
  window.addEventListener('appinstalled', () => { installButton.hidden = true; });
  installButton.addEventListener('click', async () => {
    if (installPrompt) {
      const prompt = installPrompt;
      installPrompt = null;
      await prompt.prompt();
      return;
    }
    const isiOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    installSteps.textContent = isiOS
      ? 'Open this page in Safari. Tap Share, then Add to Home Screen and Add.'
      : 'In Chrome or Edge, open the browser menu and choose Install app or Add to Home screen when available.';
    installHelp.showModal();
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/app/sw.js', { scope: '/app/' }).catch((error) => {
      console.warn('Ducor offline app shell could not register:', error);
    });
  }
})();
