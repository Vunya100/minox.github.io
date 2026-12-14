(() => {
  'use strict';

  const $ = (selector, root = document) => (root || document).querySelector(selector);
  const $$ = (selector, root = document) => Array.from((root || document).querySelectorAll(selector));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HOST = 'minox.mineserver.xyz';
  const API_PRIMARY = 'https://api.mcstatus.io/v2/status/java/' + encodeURIComponent(HOST);
  const API_FALLBACK = 'https://api.mcsrvstat.us/3/' + encodeURIComponent(HOST);

  const topbar = $('#topbar');
  const backTop = $('#backTop');
  let scrollFrame = 0;

  function updateScrollUI() {
    const y = window.scrollY || window.pageYOffset || 0;
    if (topbar) {
      topbar.classList.toggle('is-scrolled', y > 14);
    }
    if (backTop) {
      backTop.classList.toggle('is-visible', y > 700);
    }
    scrollFrame = 0;
  }

  function requestScrollUI() {
    if (scrollFrame) {
      return;
    }
    scrollFrame = window.requestAnimationFrame(updateScrollUI);
  }

  window.addEventListener('scroll', requestScrollUI, { passive: true });
  updateScrollUI();

  backTop?.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
  });

  const sidebar = $('#sidebar');
  const overlay = $('#overlay');
  const menuToggle = $('#menuToggle');
  const sidebarClose = $('#sidebarClose');
  let lastFocused = null;

  function sidebarFocusable() {
    if (!sidebar) {
      return [];
    }
    return $$('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])', sidebar)
      .filter((element) => element.getClientRects().length > 0);
  }

  function openMenu() {
    if (!sidebar || !overlay || !menuToggle) {
      return;
    }
    lastFocused = document.activeElement;
    sidebar.classList.add('is-open');
    overlay.classList.add('is-visible');
    sidebar.removeAttribute('inert');
    sidebar.setAttribute('aria-hidden', 'false');
    menuToggle.setAttribute('aria-expanded', 'true');
    document.body.classList.add('menu-open');
    window.setTimeout(() => sidebarClose?.focus(), 60);
  }

  function closeMenu(restoreFocus = true) {
    if (!sidebar || !overlay || !menuToggle) {
      return;
    }
    sidebar.classList.remove('is-open');
    overlay.classList.remove('is-visible');
    sidebar.setAttribute('aria-hidden', 'true');
    sidebar.setAttribute('inert', '');
    menuToggle.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('menu-open');
    if (restoreFocus && lastFocused && typeof lastFocused.focus === 'function') {
      lastFocused.focus();
    }
  }

  menuToggle?.addEventListener('click', () => {
    if (!sidebar) {
      return;
    }
    if (sidebar.classList.contains('is-open')) {
      closeMenu();
    } else {
      openMenu();
    }
  });

  sidebarClose?.addEventListener('click', () => closeMenu());
  overlay?.addEventListener('click', () => closeMenu());

  $$('.side-link[href^="#"], .side-sub a[href^="#"], .sidebar-head .brand').forEach((link) => {
    link.addEventListener('click', () => closeMenu());
  });

  document.addEventListener('keydown', (event) => {
    if (!sidebar || !sidebar.classList.contains('is-open')) {
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    const items = sidebarFocusable();
    if (!items.length) {
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  const desktopQuery = window.matchMedia('(min-width: 1100px)');
  if (typeof desktopQuery.addEventListener === 'function') {
    desktopQuery.addEventListener('change', (event) => {
      if (event.matches && sidebar?.classList.contains('is-open')) {
        closeMenu(false);
      }
    });
  }

  let toastTimer = 0;
  function showToast(message) {
    const toast = $('#toast');
    if (!toast) {
      return;
    }
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
  }

  function fallbackCopy(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-9999px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch (error) {
      copied = false;
    }
    area.remove();
    return copied;
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) {
        return fallbackCopy(text);
      }
    }
    return fallbackCopy(text);
  }

  $$('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      const text = button.getAttribute('data-copy');
      if (!text) {
        return;
      }
      const copied = await copyText(text);
      if (!copied) {
        showToast('Не удалось скопировать. IP: ' + text);
        return;
      }
      showToast('IP скопирован: ' + text);
      const label = $('[data-copy-label]', button);
      if (label) {
        if (!button.dataset.copyOriginal) {
          button.dataset.copyOriginal = label.textContent;
        }
        label.textContent = 'Скопировано';
        button.classList.add('is-copied');
        window.clearTimeout(button.copyTimer);
        button.copyTimer = window.setTimeout(() => {
          label.textContent = button.dataset.copyOriginal;
          button.classList.remove('is-copied');
        }, 1800);
      }
    });
  });

  let activeTabName = 'donate';
  const spyLinks = $$('.side-link[href^="#"]');
  const navSpyLinks = $$('.topnav a[href^="#"], .mobile-dock-link[href^="#"]');
  const spySections = spyLinks
    .map((link) => $(link.getAttribute('href')))
    .filter(Boolean);

  if ('IntersectionObserver' in window && spySections.length) {
    const allSpyLinks = spyLinks.concat(navSpyLinks);
    const spyObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) {
          return;
        }
        const hash = '#' + entry.target.id;
        allSpyLinks.forEach((link) => {
          link.classList.toggle('is-active', link.getAttribute('href') === hash);
        });
      });
    }, { rootMargin: '-32% 0px -58% 0px', threshold: 0 });
    spySections.forEach((section) => spyObserver.observe(section));
  }

  const rulesSection = $('#rules');
  const levelButtons = $$('.level-btn');
  const punishHeads = $$('[data-punish-head]');
  const rulesLive = $('#rulesLive');

  function setPunishmentLevel(level) {
    const value = String(level);
    if (!['1', '2', '3'].includes(value)) {
      return;
    }
    rulesSection?.setAttribute('data-level', value);
    levelButtons.forEach((button) => {
      const active = button.dataset.level === value;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    punishHeads.forEach((head) => {
      head.textContent = 'Наказание - ' + value + '-е нарушение';
    });
    if (rulesLive) {
      rulesLive.textContent = 'Показаны наказания за ' + value + '-е нарушение.';
    }
  }

  levelButtons.forEach((button) => {
    button.addEventListener('click', () => setPunishmentLevel(button.dataset.level));
  });

  if (levelButtons.length) {
    setPunishmentLevel(1);
  }

  const ruleSections = $$('.rule-section');
  const toggleAllBtn = $('#toggleAllRules');

  function setRuleCollapsed(section, collapsed) {
    section.classList.toggle('is-collapsed', collapsed);
    const toggle = $('.rule-toggle', section);
    const panel = $('.rules-collapse', section);
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(!collapsed));
    }
    if (panel) {
      panel.setAttribute('aria-hidden', String(collapsed));
      if (collapsed) {
        panel.setAttribute('inert', '');
      } else {
        panel.removeAttribute('inert');
      }
    }
  }

  function allRulesCollapsed() {
    return ruleSections.length > 0 && ruleSections.every((section) => section.classList.contains('is-collapsed'));
  }

  function updateToggleAllBtn() {
    if (!toggleAllBtn) {
      return;
    }
    const collapsed = allRulesCollapsed();
    toggleAllBtn.textContent = collapsed ? 'Развернуть все' : 'Свернуть все';
    toggleAllBtn.setAttribute('aria-label', collapsed ? 'Развернуть все разделы правил' : 'Свернуть все разделы правил');
  }

  ruleSections.forEach((section) => {
    const toggle = $('.rule-toggle', section);
    toggle?.addEventListener('click', () => {
      setRuleCollapsed(section, !section.classList.contains('is-collapsed'));
      updateToggleAllBtn();
    });
  });

  toggleAllBtn?.addEventListener('click', () => {
    const collapsed = allRulesCollapsed();
    ruleSections.forEach((section) => setRuleCollapsed(section, !collapsed));
    updateToggleAllBtn();
  });

  ruleSections.forEach((section) => {
    if (section.hasAttribute('data-default-collapsed')) {
      setRuleCollapsed(section, true);
    }
  });

  updateToggleAllBtn();

  const rulesSearch = $('#rulesSearch');
  const rulesSearchClear = $('#rulesSearchClear');
  const rulesSearchCount = $('#rulesSearchCount');
  const rulesEmpty = $('#rulesEmpty');
  const rulesHint = $('#rulesHint');

  function normalizeRuleText(value) {
    return value.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }

  function applyRulesSearch() {
    if (!rulesSearch) {
      return;
    }
    const query = normalizeRuleText(rulesSearch.value);
    const active = query.length > 0;
    let visible = 0;

    ruleSections.forEach((section) => {
      let sectionVisible = 0;
      $$('.rule-table tbody tr', section).forEach((row) => {
        const matches = !query || normalizeRuleText(row.textContent).includes(query);
        row.hidden = !matches;
        if (matches) {
          sectionVisible += 1;
        }
      });
      section.hidden = active && sectionVisible === 0;
      if (active && sectionVisible > 0) {
        setRuleCollapsed(section, false);
      } else if (!active) {
        setRuleCollapsed(section, section.hasAttribute('data-default-collapsed'));
      }
      visible += sectionVisible;
    });

    if (rulesSearchClear) {
      rulesSearchClear.hidden = !active;
    }
    if (rulesHint) {
      rulesHint.hidden = active;
    }
    if (toggleAllBtn) {
      toggleAllBtn.hidden = active;
    }
    if (rulesEmpty) {
      rulesEmpty.hidden = !(active && visible === 0);
    }
    if (rulesSearchCount) {
      if (!active) {
        rulesSearchCount.textContent = '';
      } else if (visible === 0) {
        rulesSearchCount.textContent = 'Найдено правил: 0';
      } else {
        rulesSearchCount.textContent = 'Найдено правил: ' + visible;
      }
    }
    updateToggleAllBtn();
  }

  rulesSearch?.addEventListener('input', applyRulesSearch);
  rulesSearch?.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && rulesSearch.value) {
      event.preventDefault();
      rulesSearch.value = '';
      applyRulesSearch();
    }
  });
  rulesSearchClear?.addEventListener('click', () => {
    if (!rulesSearch) {
      return;
    }
    rulesSearch.value = '';
    applyRulesSearch();
    rulesSearch.focus();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const target = event.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
      return;
    }
    if (document.querySelector('dialog[open]') || !rulesSearch) {
      return;
    }
    event.preventDefault();
    rulesSearch.focus({ preventScroll: true });
    rulesSection?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  });

  $$('a[href^="#rules-"]').forEach((link) => {
    link.addEventListener('click', () => {
      const target = $(link.getAttribute('href'));
      if (target && target.classList.contains('rule-section') && target.classList.contains('is-collapsed')) {
        setRuleCollapsed(target, false);
        updateToggleAllBtn();
      }
    });
  });

  const revealItems = $$('.reveal');
  if (!reducedMotion && 'IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) {
          return;
        }
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.05, rootMargin: '0px 0px -24px 0px' });

    revealItems.forEach((element) => {
      const rect = element.getBoundingClientRect();
      if (rect.top > window.innerHeight * 0.92) {
        element.classList.add('will-reveal');
        revealObserver.observe(element);
      }
    });
  } else {
    revealItems.forEach((element) => element.classList.add('is-visible'));
  }

  const status = {
    dot: $('#statusDot'),
    text: $('#statusText'),
    time: $('#statusUpdated'),
    count: $('#onlineCount'),
    max: $('#onlineMax'),
    bar: $('#onlineBar'),
    motd: $('#serverMotd'),
    players: $('#playerList'),
    playersCount: $('#playersCount'),
    caption: $('#onlineCaption'),
    card: $('#serverCard'),
    refresh: $('#refreshStatus')
  };

  function setStatusClass(element, state) {
    if (!element) {
      return;
    }
    ['online', 'offline', 'checking', 'error'].forEach((name) => {
      element.classList.remove('is-' + name);
    });
    element.classList.add('is-' + state);
  }

  function timeLabel() {
    try {
      return new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    } catch (error) {
      return '';
    }
  }

  function cleanMotd(value) {
    const text = Array.isArray(value) ? value.join(' ') : String(value || '');
    return text
      .replace(/\u00a7[0-9a-fk-or]/gi, '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180);
  }

  function setCardStatus(state) {
    if (status.card) {
      status.card.dataset.status = state;
    }
  }

  function normalizePlayers(list) {
    if (!Array.isArray(list)) {
      return [];
    }
    return list
      .map((entry) => ({
        name: String(entry?.name_clean || entry?.name_raw || entry?.name || '').trim(),
        uuid: String(entry?.uuid || '').trim()
      }))
      .filter((player) => player.name)
      .slice(0, 60);
  }

  function avatarSources(player) {
    const key = player.name || player.uuid;
    if (!key) {
      return [];
    }
    const encoded = encodeURIComponent(key);
    return ['https://skinsystem.ely.by/skins/' + encoded];
  }

  function playerWord(count) {
    const mod10 = count % 10;
    const mod100 = count % 100;
    if (mod10 === 1 && mod100 !== 11) {
      return 'игрок';
    }
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
      return 'игрока';
    }
    return 'игроков';
  }

  function setCaption(count) {
    if (status.caption) {
      status.caption.textContent = playerWord(count) + ' онлайн';
    }
  }

  function renderPlayers(players, message) {
    if (!status.players) {
      return;
    }
    status.players.textContent = '';
    if (!players || !players.length) {
      const empty = document.createElement('li');
      empty.className = 'player-empty';
      empty.textContent = message || 'Сейчас на сервере нет игроков.';
      status.players.append(empty);
      return;
    }

    players.slice(0, 8).forEach((player) => {
      const item = document.createElement('li');
      item.className = 'player';

      const avatar = document.createElement('span');
      avatar.className = 'player-avatar';
      avatar.textContent = player.name.charAt(0).toUpperCase();

      const sources = avatarSources(player);
      if (sources.length) {
        const makeLayer = (layer) => {
          const image = document.createElement('img');
          image.alt = '';
          image.width = 192;
          image.height = 192;
          image.loading = 'lazy';
          image.decoding = 'async';
          image.referrerPolicy = 'no-referrer';
          image.className = 'avatar-layer avatar-' + layer;
          image.src = sources[0];
          return image;
        };
        const face = makeLayer('face');
        const hat = makeLayer('hat');
        const dropLayers = () => {
          face.remove();
          hat.remove();
        };
        face.addEventListener('error', dropLayers);
        hat.addEventListener('error', dropLayers);
        avatar.append(face, hat);
      }

      const name = document.createElement('span');
      name.className = 'player-name';
      name.textContent = player.name;

      const badge = document.createElement('span');
      badge.className = 'player-badge';
      badge.textContent = 'в игре';

      item.append(avatar, name, badge);
      status.players.append(item);
    });

    if (players.length > 8) {
      const rest = document.createElement('li');
      rest.className = 'player-empty';
      const restCount = players.length - 8;
      rest.textContent = 'И ещё ' + restCount + ' ' + playerWord(restCount);
      status.players.append(rest);
    }
  }

  function renderChecking(initial) {
    status.refresh?.classList.add('is-loading');
    if (!initial) {
      return;
    }
    setStatusClass(status.dot, 'checking');
    setCardStatus('checking');
    if (status.text) {
      status.text.textContent = 'Проверяем статус';
    }
    if (status.time) {
      status.time.textContent = '';
    }
    if (status.count) {
      status.count.textContent = '-';
    }
    if (status.max) {
      status.max.textContent = '-';
    }
    if (status.bar) {
      status.bar.style.width = '0%';
    }
    if (status.motd) {
      status.motd.textContent = 'Запрашиваем данные у сервера...';
    }
    if (status.playersCount) {
      status.playersCount.textContent = '-';
    }
    renderPlayers([], 'Загружаем список...');
  }

  function renderOnline(data) {
    const online = Math.max(0, Number(data.onlineCount) || 0);
    const max = Math.max(0, Number(data.maxPlayers) || 0);
    const percent = max > 0 ? Math.min(100, Math.round((online / max) * 100)) : 0;

    setStatusClass(status.dot, 'online');
    setCardStatus('online');
    if (status.text) {
      status.text.textContent = 'Сервер онлайн';
    }
    if (status.time) {
      status.time.textContent = 'обновлено в ' + timeLabel();
    }
    if (status.count) {
      status.count.textContent = String(online);
    }
    if (status.max) {
      status.max.textContent = String(max);
    }
    if (status.bar) {
      status.bar.style.width = percent + '%';
    }
    if (status.motd) {
      status.motd.textContent = data.motd || 'Сервер доступен. Подключайтесь!';
    }
    if (status.playersCount) {
      status.playersCount.textContent = String(online);
    }
    setCaption(online);
    renderPlayers(data.players, online > 0 ? 'Сервер не показывает список игроков.' : 'Сейчас на сервере нет игроков.');
    status.refresh?.classList.remove('is-loading');
  }

  function renderOffline() {
    setStatusClass(status.dot, 'offline');
    setCardStatus('offline');
    if (status.text) {
      status.text.textContent = 'Сервер офлайн';
    }
    if (status.time) {
      status.time.textContent = 'проверено в ' + timeLabel();
    }
    if (status.count) {
      status.count.textContent = '0';
    }
    if (status.max) {
      status.max.textContent = '0';
    }
    if (status.bar) {
      status.bar.style.width = '0%';
    }
    if (status.motd) {
      status.motd.textContent = 'Сервер сейчас недоступен. Проверьте адрес или попробуйте позже.';
    }
    if (status.playersCount) {
      status.playersCount.textContent = '0';
    }
    setCaption(0);
    renderPlayers([], 'Сервер офлайн - список игроков недоступен.');
    status.refresh?.classList.remove('is-loading');
  }

  function renderError() {
    setStatusClass(status.dot, 'error');
    setCardStatus('error');
    if (status.text) {
      status.text.textContent = 'Не удалось проверить статус';
    }
    if (status.time) {
      status.time.textContent = 'нет связи';
    }
    if (status.count) {
      status.count.textContent = '-';
    }
    if (status.max) {
      status.max.textContent = '-';
    }
    if (status.bar) {
      status.bar.style.width = '0%';
    }
    if (status.motd) {
      status.motd.textContent = 'Мониторинг временно недоступен. IP: ' + HOST;
    }
    if (status.playersCount) {
      status.playersCount.textContent = '-';
    }
    renderPlayers([], 'Не удалось загрузить список игроков.');
    status.refresh?.classList.remove('is-loading');
  }

  async function fetchJson(url, timeout = 9000) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
        cache: 'no-store'
      });
      if (!response.ok) {
        throw new Error('HTTP ' + response.status);
      }
      return await response.json();
    } finally {
      window.clearTimeout(timer);
    }
  }

  function normalizePrimary(payload) {
    if (!payload || !payload.online) {
      return { online: false };
    }
    return {
      online: true,
      onlineCount: Number(payload.players?.online) || 0,
      maxPlayers: Number(payload.players?.max) || 0,
      motd: cleanMotd(payload.motd?.clean || payload.motd?.raw),
      players: normalizePlayers(payload.players?.list)
    };
  }

  function normalizeFallback(payload) {
    if (!payload || !payload.online) {
      return { online: false };
    }
    return {
      online: true,
      onlineCount: Number(payload.players?.online) || 0,
      maxPlayers: Number(payload.players?.max) || 0,
      motd: cleanMotd(payload.motd?.clean),
      players: normalizePlayers(payload.players?.list)
    };
  }

  let statusLoading = false;
  let statusLastAt = 0;

  async function loadStatus() {
    if (statusLoading) {
      return;
    }
    statusLoading = true;
    renderChecking(statusLastAt === 0);

    let primary = null;
    let fallback = null;

    try {
      const payload = await fetchJson(API_PRIMARY);
      if (payload && typeof payload.online === 'boolean') {
        primary = normalizePrimary(payload);
      }
    } catch (error) {
      primary = null;
    }

    if (!primary || !primary.online) {
      try {
        const payload = await fetchJson(API_FALLBACK);
        if (payload && typeof payload.online === 'boolean') {
          fallback = normalizeFallback(payload);
        }
      } catch (error) {
        fallback = null;
      }
    }

    const result = fallback?.online ? fallback : primary || fallback || { error: true };
    statusLoading = false;
    statusLastAt = Date.now();

    if (result.error) {
      renderError();
    } else if (result.online) {
      renderOnline(result);
    } else {
      renderOffline();
    }
  }

  if (status.card) {
    status.refresh?.addEventListener('click', loadStatus);
    loadStatus();

    window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadStatus();
      }
    }, 60000);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - statusLastAt > 60000) {
        loadStatus();
      }
    });
  }

  const tabButtons = $$('.tab-btn');
  const tabPanels = $$('.tab-panel');
  const tablist = $('.tablist');
  const tabHashMap = { '#donate': 'donate', '#points': 'donate', '#ranks': 'donate' };

  function activateTab(name, updateHash) {
    if (!tabButtons.length) {
      return;
    }
    activeTabName = name;
    tabButtons.forEach((button) => {
      const active = button.dataset.tab === activeTabName;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    });
    tabPanels.forEach((panel) => {
      panel.hidden = panel.dataset.panel !== activeTabName;
    });
    const activeHash = '#donate';
    spyLinks.forEach((link) => {
      link.classList.toggle('is-active', link.getAttribute('href') === activeHash);
    });
    if (updateHash) {
      history.replaceState(null, '', activeHash);
    }
  }

  tabButtons.forEach((button) => {
    button.addEventListener('click', () => activateTab(button.dataset.tab, true));
  });

  tablist?.addEventListener('keydown', (event) => {
    const current = event.target.closest('.tab-btn');
    if (!current) {
      return;
    }
    const index = tabButtons.indexOf(current);
    let next = -1;
    if (event.key === 'ArrowRight') {
      next = (index + 1) % tabButtons.length;
    } else if (event.key === 'ArrowLeft') {
      next = (index - 1 + tabButtons.length) % tabButtons.length;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = tabButtons.length - 1;
    }
    if (next < 0) {
      return;
    }
    event.preventDefault();
    const button = tabButtons[next];
    activateTab(button.dataset.tab, true);
    button.focus();
  });

  $$('a[href^="#"]').forEach((link) => {
    const hash = link.getAttribute('href');
    if (!tabHashMap[hash]) {
      return;
    }
    link.addEventListener('click', (event) => {
      event.preventDefault();
      activateTab(tabHashMap[hash], true);
      const target = document.getElementById(hash.slice(1));
      if (target) {
        window.requestAnimationFrame(() => {
          target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
        });
      }
    });
  });

  const policyDialog = $('#policies');
  let policyTrigger = null;

  function openPolicies(targetId) {
    if (!policyDialog) {
      return;
    }
    policyTrigger = document.activeElement;
    if (sidebar?.classList.contains('is-open')) {
      closeMenu(false);
    }
    if (typeof policyDialog.showModal === 'function') {
      if (!policyDialog.open) {
        policyDialog.showModal();
      }
    } else {
      policyDialog.setAttribute('open', '');
    }
    document.body.classList.add('modal-open');
    const body = $('.policy-modal-body', policyDialog);
    const target = targetId && targetId !== 'top' ? document.getElementById(targetId) : null;
    if (body) {
      body.scrollTop = 0;
      if (target) {
        window.requestAnimationFrame(() => target.scrollIntoView({ block: 'start', behavior: 'auto' }));
      }
    }
    window.setTimeout(() => $('.modal-close', policyDialog)?.focus(), 60);
  }

  function closePolicies() {
    if (!policyDialog) {
      return;
    }
    if (typeof policyDialog.close === 'function' && policyDialog.open) {
      policyDialog.close();
    } else {
      policyDialog.removeAttribute('open');
    }
    document.body.classList.remove('modal-open');
  }

  $$('[data-policy-open]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      openPolicies(button.getAttribute('data-policy-open'));
    });
  });
  if (policyDialog) {
    $('[data-policy-close]', policyDialog)?.addEventListener('click', closePolicies);
  }
  policyDialog?.addEventListener('click', (event) => {
    if (event.target === policyDialog) {
      closePolicies();
    }
  });
  policyDialog?.addEventListener('close', () => {
    document.body.classList.remove('modal-open');
    if (policyTrigger && typeof policyTrigger.focus === 'function') {
      policyTrigger.focus();
    }
  });

  const faqDialog = $('#faqModal');
  let faqTrigger = null;

  function openFaq() {
    if (!faqDialog) {
      return;
    }
    faqTrigger = document.activeElement;
    if (sidebar?.classList.contains('is-open')) {
      closeMenu(false);
    }
    if (typeof faqDialog.showModal === 'function') {
      if (!faqDialog.open) {
        faqDialog.showModal();
      }
    } else {
      faqDialog.setAttribute('open', '');
    }
    document.body.classList.add('modal-open');
    const body = $('.policy-modal-body', faqDialog);
    if (body) {
      body.scrollTop = 0;
    }
    window.setTimeout(() => $('.modal-close', faqDialog)?.focus(), 60);
  }

  function closeFaq() {
    if (!faqDialog) {
      return;
    }
    if (typeof faqDialog.close === 'function' && faqDialog.open) {
      faqDialog.close();
    } else {
      faqDialog.removeAttribute('open');
    }
    document.body.classList.remove('modal-open');
  }

  $$('[data-faq-open]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      openFaq();
    });
  });
  if (faqDialog) {
    $('[data-faq-close]', faqDialog)?.addEventListener('click', closeFaq);
  }
  faqDialog?.addEventListener('click', (event) => {
    if (event.target === faqDialog) {
      closeFaq();
    }
  });
  faqDialog?.addEventListener('close', () => {
    document.body.classList.remove('modal-open');
    if (faqTrigger && typeof faqTrigger.focus === 'function') {
      faqTrigger.focus();
    }
  });

  // Deep link from the shop page: index.html#faq opens the Q/A dialog.
  function openDeepLink() {
    if (window.location.hash === '#faq') {
      openFaq();
    }
  }

  window.setTimeout(openDeepLink, 120);
  window.addEventListener('hashchange', openDeepLink);

  const settingsDialog = $('#settingsModal');
  const settingsToggle = $('#settingsToggle');
  const settingsSnow = $('#settingSnow');
  const settingsBlizzard = $('#settingBlizzard');
  const settingsMotion = $('#settingMotion');
  const settingsReset = $('#settingsReset');
  let settingsTrigger = null;

  const settingsStore = {
    get(key, fallback) {
      try {
        const value = localStorage.getItem(key);
        return value === null ? fallback : value === 'on';
      } catch (error) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, value ? 'on' : 'off');
      } catch (error) {}
    },
    clear() {
      try {
        ['minox:snow', 'minox:blizzard', 'minox:motion'].forEach((key) => localStorage.removeItem(key));
      } catch (error) {}
    },
  };

  function applyMotion(enabled) {
    document.documentElement.classList.toggle('no-motion', !enabled);
    snowApi()?.setMotion?.(enabled);
  }

  function snowApi() {
    return window.MinoxSnow || null;
  }

  function syncSnowControls() {
    if (settingsBlizzard) {
      settingsBlizzard.disabled = Boolean(settingsSnow && !settingsSnow.checked);
    }
  }

  function openSettings() {
    if (!settingsDialog) {
      return;
    }
    settingsTrigger = document.activeElement;
    const snow = snowApi();
    if (settingsSnow) {
      settingsSnow.checked = snow ? snow.enabled : settingsStore.get('minox:snow', true);
    }
    if (settingsBlizzard) {
      settingsBlizzard.checked = snow ? snow.blizzard : settingsStore.get('minox:blizzard', false);
    }
    if (settingsMotion) {
      settingsMotion.checked = settingsStore.get('minox:motion', true);
    }
    syncSnowControls();
    if (typeof settingsDialog.showModal === 'function') {
      if (!settingsDialog.open) {
        settingsDialog.showModal();
      }
    } else {
      settingsDialog.setAttribute('open', '');
    }
    document.body.classList.add('modal-open');
    window.setTimeout(() => $('.modal-close', settingsDialog)?.focus(), 60);
  }

  function closeSettings() {
    if (!settingsDialog) {
      return;
    }
    if (typeof settingsDialog.close === 'function' && settingsDialog.open) {
      settingsDialog.close();
    } else {
      settingsDialog.removeAttribute('open');
    }
    document.body.classList.remove('modal-open');
  }

  settingsToggle?.addEventListener('click', (event) => {
    event.preventDefault();
    openSettings();
  });
  $$('[data-settings-close]').forEach((button) => {
    button.addEventListener('click', closeSettings);
  });
  settingsDialog?.addEventListener('click', (event) => {
    if (event.target === settingsDialog) {
      closeSettings();
    }
  });
  settingsDialog?.addEventListener('close', () => {
    document.body.classList.remove('modal-open');
    if (settingsTrigger && typeof settingsTrigger.focus === 'function') {
      settingsTrigger.focus();
    }
  });

  settingsSnow?.addEventListener('change', () => {
    settingsStore.set('minox:snow', settingsSnow.checked);
    syncSnowControls();
    snowApi()?.setEnabled?.(settingsSnow.checked);
    showToast(settingsSnow.checked ? 'Снегопад включён.' : 'Снегопад выключен.');
  });
  settingsBlizzard?.addEventListener('change', () => {
    settingsStore.set('minox:blizzard', settingsBlizzard.checked);
    snowApi()?.set?.(settingsBlizzard.checked);
    showToast(settingsBlizzard.checked ? 'Метель включена.' : 'Метель выключена.');
  });
  settingsMotion?.addEventListener('change', () => {
    settingsStore.set('minox:motion', settingsMotion.checked);
    applyMotion(settingsMotion.checked);
  });
  settingsReset?.addEventListener('click', () => {
    if (settingsSnow) {
      settingsSnow.checked = true;
    }
    if (settingsBlizzard) {
      settingsBlizzard.checked = false;
    }
    if (settingsMotion) {
      settingsMotion.checked = true;
    }
    syncSnowControls();
    snowApi()?.setEnabled?.(true);
    snowApi()?.set?.(false);
    applyMotion(true);
    settingsStore.clear();
    showToast('Настройки сброшены.');
  });

  applyMotion(settingsStore.get('minox:motion', true));
  syncSnowControls();

  function openGameDialog(dialog) {
    if (!dialog) {
      return;
    }
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      dialog.setAttribute('open', '');
    }
    document.body.classList.add('modal-open');
  }

  function closeGameDialog(dialog) {
    if (!dialog) {
      return;
    }
    if (typeof dialog.close === 'function' && dialog.open) {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
    if (!document.querySelector('dialog[open]')) {
      document.body.classList.remove('modal-open');
    }
  }

  const snakeDialog = $('#snakeModal');
  const snakeCanvas = $('#snakeCanvas');
  const snakeCtx = snakeCanvas ? snakeCanvas.getContext('2d') : null;
  const snakeScore = $('#snakeScore');
  const snakeState = $('#snakeState');
  const snakePauseBtn = $('#snakePause');
  const snakeRestartBtn = $('#snakeRestart');
  const SNAKE_GRID = 16;
  const SNAKE_TICK = 120;
  let snakeBody = [];
  let snakeDir = { x: 1, y: 0 };
  let snakeNext = { x: 1, y: 0 };
  let snakeFood = { x: 8, y: 8 };
  let snakePoints = 0;
  let snakeTimer = 0;
  let snakeRunning = false;
  let snakeOver = false;
  let snakePrev = [];
  let snakeStepAt = 0;
  let snakeProgress = 1;
  let snakeRaf = 0;

  function snakeCellSize() {
    return snakeCanvas ? snakeCanvas.width / SNAKE_GRID : 0;
  }

  function placeSnakeFood() {
    let guard = 0;
    do {
      snakeFood = {
        x: Math.floor(Math.random() * SNAKE_GRID),
        y: Math.floor(Math.random() * SNAKE_GRID)
      };
      guard += 1;
    } while (guard < 400 && snakeBody.some((segment) => segment.x === snakeFood.x && segment.y === snakeFood.y));
  }

  function drawSnake() {
    if (!snakeCtx || !snakeCanvas) {
      return;
    }
    const size = snakeCanvas.width;
    const cell = snakeCellSize();
    snakeCtx.clearRect(0, 0, size, size);
    snakeCtx.fillStyle = '#04101f';
    snakeCtx.fillRect(0, 0, size, size);
    snakeCtx.strokeStyle = 'rgba(94, 220, 255, 0.055)';
    snakeCtx.lineWidth = 1;
    for (let i = 1; i < SNAKE_GRID; i += 1) {
      const at = Math.round(i * cell) + 0.5;
      snakeCtx.beginPath();
      snakeCtx.moveTo(at, 0);
      snakeCtx.lineTo(at, size);
      snakeCtx.stroke();
      snakeCtx.beginPath();
      snakeCtx.moveTo(0, at);
      snakeCtx.lineTo(size, at);
      snakeCtx.stroke();
    }

    const foodPad = Math.max(2, cell * 0.16);
    const foodPulse = 1 + Math.sin(performance.now() * 0.004) * 0.12;
    snakeCtx.fillStyle = '#ffc857';
    snakeCtx.shadowColor = 'rgba(255, 200, 87, 0.65)';
    snakeCtx.shadowBlur = 14;
    snakeCtx.beginPath();
    snakeCtx.arc((snakeFood.x + 0.5) * cell, (snakeFood.y + 0.5) * cell, cell * 0.3 * foodPulse, 0, Math.PI * 2);
    snakeCtx.fill();
    snakeCtx.shadowBlur = 0;

    snakeBody.forEach((segment, index) => {
      const pad = index === 0 ? foodPad * 0.7 : foodPad;
      const previous = snakePrev[index] || snakePrev[snakePrev.length - 1] || segment;
      const drawX = (previous.x + (segment.x - previous.x) * snakeProgress) * cell + pad;
      const drawY = (previous.y + (segment.y - previous.y) * snakeProgress) * cell + pad;
      const width = cell - pad * 2;
      const radius = Math.max(3, cell * 0.22);
      snakeCtx.fillStyle = index === 0 ? '#8df1ff' : 'rgba(47, 123, 255, ' + Math.max(0.35, 0.95 - index * 0.03) + ')';
      snakeCtx.beginPath();
      if (typeof snakeCtx.roundRect === 'function') {
        snakeCtx.roundRect(drawX, drawY, width, width, radius);
      } else {
        snakeCtx.rect(drawX, drawY, width, width);
      }
      snakeCtx.fill();
    });
  }

  function resetSnake() {
    snakeBody = [{ x: 7, y: 8 }, { x: 6, y: 8 }, { x: 5, y: 8 }];
    snakeDir = { x: 1, y: 0 };
    snakeNext = { x: 1, y: 0 };
    snakePoints = 0;
    snakeOver = false;
    snakePrev = snakeBody.map((segment) => ({ ...segment }));
    snakeProgress = 1;
    snakeStepAt = performance.now();
    if (snakeScore) {
      snakeScore.textContent = '0';
    }
    placeSnakeFood();
    drawSnake();
  }

  function stopSnake() {
    if (snakeTimer) {
      window.clearInterval(snakeTimer);
    }
    snakeTimer = 0;
    snakeRunning = false;
  }

  function endSnake() {
    snakeOver = true;
    stopSnake();
    if (snakeState) {
      snakeState.textContent = 'Игра окончена. Enter - заново';
    }
  }

  function startSnake() {
    stopSnake();
    if (snakeOver) {
      resetSnake();
    }
    snakeRunning = true;
    snakeStepAt = snakeProgress < 1
      ? performance.now() - snakeProgress * SNAKE_TICK
      : performance.now();
    if (snakeState) {
      snakeState.textContent = 'Игра';
    }
    if (snakePauseBtn) {
      snakePauseBtn.textContent = 'Пауза';
    }
    snakeTimer = window.setInterval(stepSnake, SNAKE_TICK);
  }

  function stepSnake() {
    if (!snakeRunning || snakeOver) {
      return;
    }
    snakePrev = snakeBody.map((segment) => ({ ...segment }));
    snakeStepAt = performance.now();
    snakeProgress = 0;
    snakeDir = snakeNext;
    const head = { x: snakeBody[0].x + snakeDir.x, y: snakeBody[0].y + snakeDir.y };
    if (head.x < 0 || head.y < 0 || head.x >= SNAKE_GRID || head.y >= SNAKE_GRID) {
      endSnake();
      return;
    }
    const hit = snakeBody.some((segment, index) => index < snakeBody.length - 1 && segment.x === head.x && segment.y === head.y);
    if (hit) {
      endSnake();
      return;
    }
    snakeBody.unshift(head);
    if (head.x === snakeFood.x && head.y === snakeFood.y) {
      snakePoints += 1;
      if (snakeScore) {
        snakeScore.textContent = String(snakePoints);
      }
      placeSnakeFood();
    } else {
      snakeBody.pop();
    }
  }

  function snakeLoop(now) {
    if (!snakeDialog?.open) {
      snakeRaf = 0;
      return;
    }
    if (snakeRunning) {
      snakeProgress = Math.min(1, (now - snakeStepAt) / SNAKE_TICK);
    }
    drawSnake();
    snakeRaf = requestAnimationFrame(snakeLoop);
  }

  function turnSnake(x, y) {
    if (!snakeRunning || snakeOver) {
      return;
    }
    if (x === -snakeDir.x && y === -snakeDir.y) {
      return;
    }
    snakeNext = { x, y };
  }

  function toggleSnakePause() {
    if (!snakeDialog || !snakeDialog.open) {
      return;
    }
    if (snakeOver) {
      resetSnake();
      startSnake();
      return;
    }
    if (snakeRunning) {
      stopSnake();
      if (snakeState) {
        snakeState.textContent = 'Пауза';
      }
      if (snakePauseBtn) {
        snakePauseBtn.textContent = 'Продолжить';
      }
    } else {
      startSnake();
    }
  }

  function openSnake() {
    if (!snakeDialog) {
      return;
    }
    openGameDialog(snakeDialog);
    resetSnake();
    if (snakeState) {
      snakeState.textContent = 'Стрелки, WASD или кнопки - старт';
    }
    if (snakePauseBtn) {
      snakePauseBtn.textContent = 'Пауза';
    }
    window.setTimeout(() => snakeCanvas?.focus(), 80);
    if (!snakeRaf) {
      snakeRaf = requestAnimationFrame(snakeLoop);
    }
  }

  function closeSnake() {
    stopSnake();
    if (snakeRaf) {
      cancelAnimationFrame(snakeRaf);
      snakeRaf = 0;
    }
    closeGameDialog(snakeDialog);
  }

  $('[data-snake-close]', snakeDialog)?.addEventListener('click', closeSnake);
  snakeDialog?.addEventListener('close', () => {
    stopSnake();
    if (snakeRaf) {
      cancelAnimationFrame(snakeRaf);
      snakeRaf = 0;
    }
    if (!document.querySelector('dialog[open]')) {
      document.body.classList.remove('modal-open');
    }
  });
  snakeRestartBtn?.addEventListener('click', () => {
    resetSnake();
    startSnake();
    snakeCanvas?.focus();
  });
  function ensureSnakeStarted() {
    if (!snakeRunning && !snakeOver) {
      startSnake();
    }
  }

  snakePauseBtn?.addEventListener('click', toggleSnakePause);
  const SNAKE_TOUCH_DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  $$('[data-snake-dir]', snakeDialog).forEach((button) => {
    button.addEventListener('click', () => {
      const dir = SNAKE_TOUCH_DIRS[button.dataset.snakeDir];
      if (!dir) {
        return;
      }
      ensureSnakeStarted();
      turnSnake(dir[0], dir[1]);
    });
  });
  $('[data-snake-pause]', snakeDialog)?.addEventListener('click', toggleSnakePause);
  snakeDialog?.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (event.key === 'ArrowUp' || key === 'w') {
      event.preventDefault();
      ensureSnakeStarted();
      turnSnake(0, -1);
    } else if (event.key === 'ArrowDown' || key === 's') {
      event.preventDefault();
      ensureSnakeStarted();
      turnSnake(0, 1);
    } else if (event.key === 'ArrowLeft' || key === 'a') {
      event.preventDefault();
      ensureSnakeStarted();
      turnSnake(-1, 0);
    } else if (event.key === 'ArrowRight' || key === 'd') {
      event.preventDefault();
      ensureSnakeStarted();
      turnSnake(1, 0);
    } else if (event.key === ' ') {
      event.preventDefault();
      toggleSnakePause();
    } else if (event.key === 'Enter' && snakeOver) {
      event.preventDefault();
      resetSnake();
      startSnake();
    }
  });

  const pacmanDialog = $('#pacmanModal');
  const pacmanCanvas = $('#pacmanCanvas');
  const pacmanCtx = pacmanCanvas ? pacmanCanvas.getContext('2d') : null;
  const pacmanScoreEl = $('#pacmanScore');
  const pacmanLivesEl = $('#pacmanLives');
  const pacmanStateEl = $('#pacmanState');
  const pacmanPauseBtn = $('#pacmanPause');
  const pacmanRestartBtn = $('#pacmanRestart');
  const PACMAN_MAP = [
    '###################',
    '#........#........#',
    '#o##.###.#.###.##o#',
    '#.................#',
    '#.##.#.#####.#.##.#',
    '#....#...#...#....#',
    '####.###.#.###.####',
    '#......#...#......#',
    '#.####.#####.####.#',
    '#.#.............#.#',
    '#.#.##.#####.##.#.#',
    '#....#...#...#....#',
    '####.###.#.###.####',
    '#......#...#......#',
    '#.##.#.#####.#.##.#',
    '#.................#',
    '#o##.###.#.###.##o#',
    '#........#........#',
    '###################',
  ];
  const PACMAN_COLS = 19;
  const PACMAN_ROWS = 19;
  const PACMAN_CELL = 20;
  const PACMAN_TICK = 145;
  const PACMAN_START_LIVES = 3;
  const PACMAN_FRIGHT_TICKS = 48;
  const PACMAN_PLAYER_START = { x: 9, y: 9 };
  const PACMAN_GHOST_STARTS = [
    { x: 1, y: 9, color: '#ff5d73' },
    { x: 17, y: 9, color: '#ffb454' },
    { x: 9, y: 15, color: '#b18cff' },
  ];
  let pacmanTiles = [];
  let pacmanPlayer = null;
  let pacmanGhosts = [];
  let pacmanScore = 0;
  let pacmanLives = PACMAN_START_LIVES;
  let pacmanPellets = 0;
  let pacmanTimer = 0;
  let pacmanRunning = false;
  let pacmanOver = false;
  let pacmanWon = false;
  let pacmanFright = 0;
  let pacmanRelease = 0;
  let pacmanTicks = 0;
  let pacmanPrevPlayer = null;
  let pacmanPrevGhosts = [];
  let pacmanStepAt = 0;
  let pacmanProgress = 1;
  let pacmanRaf = 0;

  function pacmanCell(x, y) {
    return pacmanTiles[y]?.[x] ?? '#';
  }

  function pacmanCanMove(x, y) {
    return x >= 0 && y >= 0 && x < PACMAN_COLS && y < PACMAN_ROWS && pacmanCell(x, y) !== '#';
  }

  function pacmanSetState(text) {
    if (pacmanStateEl) {
      pacmanStateEl.textContent = text;
    }
  }

  function pacmanUpdateHud() {
    if (pacmanScoreEl) {
      pacmanScoreEl.textContent = String(pacmanScore);
    }
    if (pacmanLivesEl) {
      pacmanLivesEl.textContent = String(Math.max(0, pacmanLives));
    }
  }

  function pacmanResetPositions() {
    pacmanPlayer = { x: PACMAN_PLAYER_START.x, y: PACMAN_PLAYER_START.y, dx: 0, dy: 0, nextDx: 0, nextDy: 0 };
    pacmanGhosts = PACMAN_GHOST_STARTS.map((spawn) => ({
      x: spawn.x,
      y: spawn.y,
      color: spawn.color,
      spawnX: spawn.x,
      spawnY: spawn.y,
      dx: 0,
      dy: 0,
      hiddenUntil: 0,
    }));
    pacmanFright = 0;
    pacmanRelease = 6;
    pacmanPrevPlayer = { x: pacmanPlayer.x, y: pacmanPlayer.y };
    pacmanPrevGhosts = pacmanGhosts.map((ghost) => ({ x: ghost.x, y: ghost.y }));
    pacmanProgress = 1;
    pacmanStepAt = performance.now();
  }

  function pacmanLerp(previous, current, axis) {
    if (!previous) {
      return current[axis];
    }
    if (Math.abs(previous.x - current.x) > 2 || Math.abs(previous.y - current.y) > 2) {
      return current[axis];
    }
    return previous[axis] + (current[axis] - previous[axis]) * pacmanProgress;
  }

  function pacmanStop() {
    if (pacmanTimer) {
      window.clearInterval(pacmanTimer);
    }
    pacmanTimer = 0;
    pacmanRunning = false;
  }

  function pacmanStart() {
    if (pacmanRunning || pacmanOver || pacmanWon) {
      return;
    }
    pacmanRunning = true;
    pacmanSetState('Игра');
    if (pacmanPauseBtn) {
      pacmanPauseBtn.textContent = 'Пауза';
    }
    pacmanTimer = window.setInterval(pacmanStep, PACMAN_TICK);
  }

  function pacmanReset() {
    pacmanStop();
    pacmanTiles = PACMAN_MAP.map((row) => row.split(''));
    pacmanPellets = 0;
    pacmanTiles.forEach((row) => row.forEach((tile) => {
      if (tile === '.' || tile === 'o') {
        pacmanPellets += 1;
      }
    }));
    pacmanScore = 0;
    pacmanLives = PACMAN_START_LIVES;
    pacmanOver = false;
    pacmanWon = false;
    pacmanTicks = 0;
    pacmanResetPositions();
    pacmanUpdateHud();
    pacmanSetState('Стрелки, WASD или кнопки - старт');
    if (pacmanPauseBtn) {
      pacmanPauseBtn.textContent = 'Пауза';
    }
    pacmanDraw();
  }

  function pacmanRestart() {
    pacmanReset();
    pacmanStart();
    pacmanCanvas?.focus();
  }

  function pacmanTogglePause() {
    if (!pacmanDialog?.open) {
      return;
    }
    if (pacmanOver || pacmanWon) {
      pacmanRestart();
      return;
    }
    if (pacmanRunning) {
      pacmanStop();
      pacmanSetState('Пауза');
      if (pacmanPauseBtn) {
        pacmanPauseBtn.textContent = 'Продолжить';
      }
    } else if (pacmanPlayer && (pacmanPlayer.dx || pacmanPlayer.dy || pacmanPlayer.nextDx || pacmanPlayer.nextDy)) {
      pacmanStart();
    } else {
      pacmanSetState('Стрелки, WASD или кнопки - старт');
    }
  }

  function pacmanQueue(dx, dy) {
    if (!pacmanPlayer) {
      return;
    }
    pacmanPlayer.nextDx = dx;
    pacmanPlayer.nextDy = dy;
    if (!pacmanRunning && !pacmanOver && !pacmanWon) {
      pacmanPlayer.dx = dx;
      pacmanPlayer.dy = dy;
      pacmanStart();
    }
  }

  function pacmanMovePlayer() {
    const p = pacmanPlayer;
    if (!p) {
      return;
    }
    if (p.nextDx || p.nextDy) {
      if (pacmanCanMove(p.x + p.nextDx, p.y + p.nextDy)) {
        p.dx = p.nextDx;
        p.dy = p.nextDy;
        p.nextDx = 0;
        p.nextDy = 0;
      }
    }
    if (!pacmanCanMove(p.x + p.dx, p.y + p.dy)) {
      return;
    }
    p.x += p.dx;
    p.y += p.dy;
    const tile = pacmanCell(p.x, p.y);
    if (tile !== '.' && tile !== 'o') {
      return;
    }
    pacmanTiles[p.y][p.x] = ' ';
    pacmanPellets -= 1;
    if (tile === 'o') {
      pacmanScore += 50;
      pacmanFright = PACMAN_FRIGHT_TICKS;
      pacmanSetState('Неуязвимость');
    } else {
      pacmanScore += 10;
    }
    pacmanUpdateHud();
    if (pacmanPellets <= 0) {
      pacmanWon = true;
      pacmanStop();
      pacmanSetState('Уровень пройден! Enter - заново');
    }
  }

  function pacmanStepToward(ghost, targetX, targetY) {
    const queue = [{ x: ghost.x, y: ghost.y, first: null }];
    const seen = new Set([ghost.x + ',' + ghost.y]);
    const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    while (queue.length) {
      const cur = queue.shift();
      if (cur.x === targetX && cur.y === targetY) {
        return cur.first;
      }
      for (const [dx, dy] of dirs) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        if (!pacmanCanMove(nx, ny) || seen.has(nx + ',' + ny)) {
          continue;
        }
        seen.add(nx + ',' + ny);
        queue.push({ x: nx, y: ny, first: cur.first || { dx, dy } });
      }
    }
    return null;
  }

  function pacmanRandomStep(ghost) {
    const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]].filter(([dx, dy]) => (
      pacmanCanMove(ghost.x + dx, ghost.y + dy) && !(dx === -ghost.dx && dy === -ghost.dy)
    ));
    if (!dirs.length) {
      return { dx: -ghost.dx, dy: -ghost.dy };
    }
    const pick = dirs[Math.floor(Math.random() * dirs.length)];
    return { dx: pick[0], dy: pick[1] };
  }

  function pacmanLoseLife() {
    pacmanLives -= 1;
    pacmanUpdateHud();
    if (pacmanLives <= 0) {
      pacmanOver = true;
      pacmanStop();
      pacmanSetState('Игра окончена. Enter - заново');
      return;
    }
    pacmanResetPositions();
    pacmanSetState('Пойман! Осталось жизней: ' + pacmanLives);
  }

  function pacmanMoveGhosts() {
    const p = pacmanPlayer;
    for (const ghost of pacmanGhosts) {
      if (ghost.hiddenUntil > pacmanTicks) {
        continue;
      }
      let step;
      if (pacmanFright > 0) {
        step = pacmanRandomStep(ghost);
      } else {
        step = pacmanStepToward(ghost, p.x, p.y) || pacmanRandomStep(ghost);
      }
      if (step) {
        ghost.x += step.dx;
        ghost.y += step.dy;
        ghost.dx = step.dx;
        ghost.dy = step.dy;
      }
    }
  }

  function pacmanCheckCollisions() {
    const p = pacmanPlayer;
    for (const ghost of pacmanGhosts) {
      if (ghost.hiddenUntil > pacmanTicks || ghost.x !== p.x || ghost.y !== p.y) {
        continue;
      }
      if (pacmanFright > 0) {
        pacmanScore += 200;
        pacmanUpdateHud();
        ghost.hiddenUntil = pacmanTicks + 30;
        ghost.x = ghost.spawnX;
        ghost.y = ghost.spawnY;
        ghost.dx = 0;
        ghost.dy = 0;
        pacmanSetState('Призрак съеден +200');
      } else {
        pacmanLoseLife();
        return true;
      }
    }
    return false;
  }

  function pacmanStep() {
    if (!pacmanRunning || pacmanOver || pacmanWon) {
      return;
    }
    pacmanPrevPlayer = { x: pacmanPlayer.x, y: pacmanPlayer.y };
    pacmanPrevGhosts = pacmanGhosts.map((ghost) => ({ x: ghost.x, y: ghost.y }));
    pacmanProgress = 0;
    pacmanStepAt = performance.now();
    pacmanTicks += 1;
    if (pacmanFright > 0) {
      pacmanFright -= 1;
    }
    if (pacmanRelease > 0) {
      pacmanRelease -= 1;
    }
    pacmanMovePlayer();
    if (pacmanWon) {
      pacmanDraw();
      return;
    }
    if (pacmanRelease <= 0 && pacmanTicks % 3 !== 0) {
      pacmanMoveGhosts();
    }
    pacmanCheckCollisions();
    pacmanDraw();
  }

  function pacmanRoundRect(ctx, x, y, w, h, r) {
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function pacmanDraw() {
    if (!pacmanCtx || !pacmanCanvas) {
      return;
    }
    const ctx = pacmanCtx;
    const cell = PACMAN_CELL;
    const size = pacmanCanvas.width;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#04101f';
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < PACMAN_ROWS; y += 1) {
      for (let x = 0; x < PACMAN_COLS; x += 1) {
        const tile = pacmanTiles[y]?.[x];
        const left = x * cell;
        const top = y * cell;
        if (tile === '#') {
          ctx.fillStyle = 'rgba(31, 79, 158, 0.5)';
          ctx.strokeStyle = 'rgba(94, 220, 255, 0.32)';
          ctx.lineWidth = 1.25;
          pacmanRoundRect(ctx, left + 1.5, top + 1.5, cell - 3, cell - 3, 4);
          ctx.fill();
          ctx.stroke();
        } else if (tile === '.') {
          ctx.fillStyle = 'rgba(255, 212, 121, 0.9)';
          ctx.beginPath();
          ctx.arc(left + cell / 2, top + cell / 2, 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (tile === 'o') {
          const pulse = 1 + Math.sin(performance.now() * 0.005) * 0.16;
          ctx.fillStyle = '#ffc857';
          ctx.shadowColor = 'rgba(255, 200, 87, 0.7)';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(left + cell / 2, top + cell / 2, 4.4 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    }

    if (pacmanPlayer) {
      const p = pacmanPlayer;
      const cx = (pacmanLerp(pacmanPrevPlayer, p, 'x') + 0.5) * cell;
      const cy = (pacmanLerp(pacmanPrevPlayer, p, 'y') + 0.5) * cell;
      let angle = 0;
      if (p.dx === -1) {
        angle = Math.PI;
      } else if (p.dy === -1) {
        angle = -Math.PI / 2;
      } else if (p.dy === 1) {
        angle = Math.PI / 2;
      }
      const moving = p.dx !== 0 || p.dy !== 0;
      const mouth = (moving ? 0.3 + Math.abs(Math.sin(performance.now() * 0.012)) * 0.42 : 0.32);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = '#ffd21f';
      ctx.shadowColor = 'rgba(255, 210, 31, 0.45)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, cell * 0.44, mouth, Math.PI * 2 - mouth);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    pacmanGhosts.forEach((ghost, index) => {
      if (ghost.hiddenUntil > pacmanTicks) {
        return;
      }
      const previous = pacmanPrevGhosts[index];
      const cx = (pacmanLerp(previous, ghost, 'x') + 0.5) * cell;
      const cy = (pacmanLerp(previous, ghost, 'y') + 0.5) * cell;
      const r = cell * 0.36;
      const frightened = pacmanFright > 0;
      ctx.fillStyle = frightened ? '#2f7bff' : ghost.color;
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.18, r, Math.PI, 0);
      ctx.lineTo(cx + r, cy + r * 0.7);
      ctx.lineTo(cx + r * 0.5, cy + r * 0.35);
      ctx.lineTo(cx, cy + r * 0.7);
      ctx.lineTo(cx - r * 0.5, cy + r * 0.35);
      ctx.lineTo(cx - r, cy + r * 0.7);
      ctx.closePath();
      ctx.fill();
      const eyeY = cy - r * 0.3;
      const pupilX = cx + (ghost.dx || 0) * r * 0.18;
      const pupilY = eyeY + (ghost.dy || 0) * r * 0.18;
      [cx - r * 0.36, cx + r * 0.36].forEach((eyeX) => {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(eyeX, eyeY, r * 0.26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = frightened ? '#0a2a5c' : '#0b1a33';
        ctx.beginPath();
        ctx.arc(eyeX + (pupilX - cx) * 0.2 + ghost.dx * r * 0.12, pupilY + ghost.dy * r * 0.12, r * 0.12, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  function pacmanLoop(now) {
    if (!pacmanDialog?.open) {
      pacmanRaf = 0;
      return;
    }
    if (pacmanRunning && !pacmanOver && !pacmanWon) {
      pacmanProgress = Math.min(1, (now - pacmanStepAt) / PACMAN_TICK);
    }
    pacmanDraw();
    pacmanRaf = requestAnimationFrame(pacmanLoop);
  }

  function openPacman() {
    if (!pacmanDialog) {
      return;
    }
    openGameDialog(pacmanDialog);
    pacmanReset();
    window.setTimeout(() => pacmanCanvas?.focus(), 80);
    if (!pacmanRaf) {
      pacmanRaf = requestAnimationFrame(pacmanLoop);
    }
  }

  function closePacman() {
    pacmanStop();
    if (pacmanRaf) {
      cancelAnimationFrame(pacmanRaf);
      pacmanRaf = 0;
    }
    closeGameDialog(pacmanDialog);
  }

  $('[data-pacman-close]', pacmanDialog)?.addEventListener('click', closePacman);
  pacmanDialog?.addEventListener('close', () => {
    pacmanStop();
    if (pacmanRaf) {
      cancelAnimationFrame(pacmanRaf);
      pacmanRaf = 0;
    }
    if (!document.querySelector('dialog[open]')) {
      document.body.classList.remove('modal-open');
    }
  });
  pacmanRestartBtn?.addEventListener('click', pacmanRestart);
  pacmanPauseBtn?.addEventListener('click', pacmanTogglePause);
  const PACMAN_TOUCH_DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  $$('[data-pacman-dir]', pacmanDialog).forEach((button) => {
    button.addEventListener('click', () => {
      const dir = PACMAN_TOUCH_DIRS[button.dataset.pacmanDir];
      if (dir) {
        pacmanQueue(dir[0], dir[1]);
      }
    });
  });
  $('[data-pacman-pause]', pacmanDialog)?.addEventListener('click', pacmanTogglePause);
  pacmanDialog?.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'arrowup' || key === 'w') {
      event.preventDefault();
      pacmanQueue(0, -1);
    } else if (key === 'arrowdown' || key === 's') {
      event.preventDefault();
      pacmanQueue(0, 1);
    } else if (key === 'arrowleft' || key === 'a') {
      event.preventDefault();
      pacmanQueue(-1, 0);
    } else if (key === 'arrowright' || key === 'd') {
      event.preventDefault();
      pacmanQueue(1, 0);
    } else if (event.key === ' ' || key === 'p') {
      event.preventDefault();
      pacmanTogglePause();
    } else if (event.key === 'Enter' && (pacmanOver || pacmanWon)) {
      event.preventDefault();
      pacmanRestart();
    }
  });

  const changelogDialog = $('#changelogModal');

  function openChangelog() {
    if (!changelogDialog) {
      return;
    }
    openGameDialog(changelogDialog);
    window.setTimeout(() => $('[data-changelog-close]', changelogDialog)?.focus(), 60);
  }

  function closeChangelog() {
    closeGameDialog(changelogDialog);
  }

  $('[data-changelog-close]', changelogDialog)?.addEventListener('click', closeChangelog);
  changelogDialog?.addEventListener('close', () => {
    if (!document.querySelector('dialog[open]')) {
      document.body.classList.remove('modal-open');
    }
  });

  const eggsDialog = $('#eggsModal');

  function openEggs() {
    if (!eggsDialog) {
      return;
    }
    openGameDialog(eggsDialog);
    window.setTimeout(() => $('[data-eggs-close]', eggsDialog)?.focus(), 60);
  }

  function closeEggs() {
    closeGameDialog(eggsDialog);
  }

  $('[data-eggs-close]', eggsDialog)?.addEventListener('click', closeEggs);
  eggsDialog?.addEventListener('close', () => {
    if (!document.querySelector('dialog[open]')) {
      document.body.classList.remove('modal-open');
    }
  });
  $$('[data-egg]', eggsDialog).forEach((button) => {
    button.addEventListener('click', () => {
      const egg = button.getAttribute('data-egg');
      closeEggs();
      if (egg === 'snake') {
        openSnake();
      } else if (egg === 'pacman') {
        openPacman();
      } else if (egg === 'log') {
        openChangelog();
      } else if (window.MinoxGames?.has(egg)) {
        window.MinoxGames.open(egg);
      }
    });
  });

  let eggBuffer = '';
  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const target = event.target;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) {
      return;
    }
    if (document.querySelector('dialog[open]')) {
      return;
    }
    if (event.key.length !== 1) {
      return;
    }
    eggBuffer = (eggBuffer + event.key.toLowerCase()).slice(-16);
    if (eggBuffer.endsWith('minox')) {
      eggBuffer = '';
      openSnake();
    } else if (eggBuffer.endsWith('pacman')) {
      eggBuffer = '';
      openPacman();
    } else if (eggBuffer.endsWith('tetris')) {
      eggBuffer = '';
      window.MinoxGames?.open('tetris');
    } else if (eggBuffer.endsWith('breakout')) {
      eggBuffer = '';
      window.MinoxGames?.open('breakout');
    } else if (eggBuffer.endsWith('2048')) {
      eggBuffer = '';
      window.MinoxGames?.open('2048');
    } else if (eggBuffer.endsWith('pong')) {
      eggBuffer = '';
      window.MinoxGames?.open('pong');
    } else if (eggBuffer.endsWith('flappy')) {
      eggBuffer = '';
      window.MinoxGames?.open('flappy');
    } else if (eggBuffer.endsWith('code')) {
      eggBuffer = '';
      openEggs();
    } else if (eggBuffer.endsWith('log')) {
      eggBuffer = '';
      openChangelog();
    }
  });

  function applyHash() {
    const hash = location.hash;
    if (!hash) {
      return;
    }
    if (hash === '#policies' || hash === '#privacy' || hash === '#policy-privacy' || hash === '#policy-terms' || hash === '#policy-private') {
      openPolicies(hash === '#privacy' ? 'policy-privacy' : hash === '#policies' ? 'top' : hash.slice(1));
      return;
    }
    if (tabHashMap[hash]) {
      activateTab(tabHashMap[hash], false);
      const target = document.getElementById(hash.slice(1));
      if (target) {
        window.requestAnimationFrame(() => {
          target.scrollIntoView({ behavior: 'auto', block: 'start' });
        });
      }
    }
  }

  applyHash();
  window.addEventListener('hashchange', applyHash);


})();
