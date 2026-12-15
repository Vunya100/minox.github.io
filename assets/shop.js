(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const CREDIT = 0.7;

  const table = $('#priceTable');
  const grid = $('#shopGrid');
  const shopModal = $('#shopModal');
  if (!table || !grid) {
    return;
  }

  const products = $$('#priceTable tbody tr').map((row) => {
    const data = row.dataset;
    return {
      radius: Number(data.radius),
      price: Number(data.price),
      side: Number(data.side),
      area: Number(data.area),
      alias: data.alias,
      type: data.type,
      typeName: data.typeName || data.type,
      ore: data.ore,
      name: data.name,
      blurb: data.blurb,
      badge: data.badge || '',
      featured: data.featured === 'true'
    };
  }).filter((product) => Number.isFinite(product.radius) && Number.isFinite(product.price));

  if (!products.length) {
    return;
  }

  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let toastTimer = 0;
  let shopTrigger = null;
  let currentProduct = null;

  function format(value) {
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  function perThousand(product) {
    return Math.round((product.price / product.area) * 1000);
  }

  function groupOf(radius) {
    if (radius <= 24) {
      return 'start';
    }
    if (radius <= 64) {
      return 'mid';
    }
    return 'large';
  }

  function hexToRgba(hex, alpha) {
    const value = hex.replace('#', '');
    const number = parseInt(value, 16);
    return 'rgba(' + ((number >> 16) & 255) + ', ' + ((number >> 8) & 255) + ', ' + (number & 255) + ', ' + alpha + ')';
  }

  function oreIcon() {
    return '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true">'
      + '<path d="M16 4 27 10 16 16 5 10Z" fill="currentColor" opacity="0.34"/>'
      + '<path d="M5 10 16 16v12L5 22Z" fill="currentColor" opacity="0.2"/>'
      + '<path d="M27 10 16 16v12l11-6Z" fill="currentColor" opacity="0.26"/>'
      + '<path d="M16 4 27 10 16 16 5 10ZM5 10 16 16v12L5 22ZM27 10 16 16v12l11-6Z" fill="none" stroke="currentColor" stroke-opacity="0.58" stroke-linejoin="round"/>'
      + '<path d="M9 13h2v2H9zM13 18h2v2h-2zM19 13h2v2h-2zM21 20h2v2h-2zM11 22h2v2h-2zM18 24h2v2h-2z" fill="currentColor"/>'
      + '</svg>';
  }

  function showToast(message) {
    const toast = $('#toast');
    if (!toast) {
      return;
    }
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 3000);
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

  function renderCards() {
    grid.innerHTML = products.map((product) => {
      const classes = ['shop-card'];
      if (product.featured) {
        classes.push('is-featured');
      }
      const badge = product.badge
        ? '<span class="shop-badge">' + product.badge + '</span>'
        : '';
      return '<article class="' + classes.join(' ') + '" data-group="' + groupOf(product.radius) + '" style="--ore: ' + product.ore + '; --ore-glow: ' + hexToRgba(product.ore, 0.18) + ';">'
        + badge
        + '<div class="shop-card-head">'
        + '<span class="shop-ore">' + oreIcon() + '</span>'
        + '<div><h3>' + product.name + '</h3><p class="shop-card-sub">Приват ProtectionStones · радиус ' + product.radius + '</p></div>'
        + '</div>'
        + '<div class="shop-metrics">'
        + '<div class="shop-metric"><span>Радиус</span><strong>' + product.radius + ' блоков</strong></div>'
        + '<div class="shop-metric"><span>Зона</span><strong>' + product.side + '×' + product.side + '</strong></div>'
        + '</div>'
        + '<p class="shop-card-blurb">' + product.blurb + '</p>'
        + '<div class="shop-price"><strong>' + format(product.price) + '</strong><span>микоинов</span></div>'
        + '<p class="shop-value">≈ ' + format(perThousand(product)) + ' за 1000 блоков</p>'
        + '<button class="btn btn-primary btn-small" type="button" data-buy="' + product.radius + '" aria-label="Подробнее о привате «' + product.name + '»">Подробнее</button>'
        + '</article>';
    }).join('');
  }

  function setFilter(filter) {
    let shown = 0;
    const animate = !reducedQuery.matches && !document.documentElement.classList.contains('no-motion');
    $$('.shop-filter').forEach((button) => {
      const active = button.dataset.filter === filter;
      button.setAttribute('aria-pressed', String(active));
    });
    $$('.shop-card', grid).forEach((card) => {
      const visible = filter === 'all' || card.dataset.group === filter;
      card.hidden = !visible;
      if (visible) {
        shown += 1;
        if (animate && typeof card.animate === 'function') {
          card.animate(
            [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
            { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
          );
        }
      }
    });
    const count = $('#shopCount');
    if (count) {
      count.textContent = 'Показано: ' + shown + ' из ' + products.length;
    }
  }

  function productByRadius(radius) {
    return products.find((product) => product.radius === radius) || null;
  }

  function fillDialog(product) {
    currentProduct = product;
    const title = $('#shopModalTitle');
    const sub = $('#shopDialogSub');
    const ore = $('#shopDialogOre');
    const price = $('#shopDialogPrice');
    const facts = $('#shopDialogFacts');
    const note = $('#shopDialogNote');
    const index = products.indexOf(product);
    const previous = index > 0 ? products[index - 1] : null;
    const credit = previous ? Math.round(previous.price * CREDIT) : 0;
    const upgrade = previous ? product.price - credit : null;

    if (title) {
      title.textContent = product.name;
    }
    if (sub) {
      sub.textContent = 'Приват ProtectionStones · ' + product.typeName + ' · радиус ' + product.radius + ' блоков';
    }
    if (ore) {
      ore.style.color = product.ore;
      ore.innerHTML = oreIcon();
    }
    if (price) {
      price.textContent = format(product.price);
    }
    if (facts) {
      facts.innerHTML = ''
        + '<li>Радиус защиты: <strong>' + product.radius + ' блоков</strong></li>'
        + '<li>Зона: <strong>' + product.side + ' × ' + product.side + '</strong> (' + format(product.area) + ' блоков)</li>'
        + '<li>Цена за 1000 блоков: <strong>' + format(perThousand(product)) + ' микоинов</strong></li>'
        + '<li>Апгрейд с меньшего радиуса: <strong>' + (upgrade === null ? '—' : format(upgrade) + ' микоинов (зачёт ' + format(credit) + ')') + '</strong></li>';
    }
    if (note) {
      const next = products[index + 1] || null;
      note.textContent = previous
        ? 'При апгрейде с радиуса ' + previous.radius + ' зачитывается ' + format(credit) + ' микоинов (70% от ' + format(previous.price) + '). Доплата — ' + format(upgrade) + ' микоинов.'
        : (next
          ? 'Стартовый приват. Следующий шаг — радиус ' + next.radius + ' за ' + format(next.price) + ' микоинов.'
          : 'Стартовый приват.');
    }
  }

  function openProduct(product, trigger) {
    if (!shopModal) {
      return;
    }
    fillDialog(product);
    shopTrigger = trigger || document.activeElement;
    if (typeof shopModal.showModal === 'function') {
      if (!shopModal.open) {
        shopModal.showModal();
      }
    } else {
      shopModal.setAttribute('open', '');
    }
    document.body.classList.add('modal-open');
    window.setTimeout(() => $('.modal-close', shopModal)?.focus(), 60);
  }

  function closeProduct() {
    if (!shopModal) {
      return;
    }
    if (typeof shopModal.close === 'function' && shopModal.open) {
      shopModal.close();
    } else {
      shopModal.removeAttribute('open');
      document.body.classList.remove('modal-open');
      if (shopTrigger && document.contains(shopTrigger)) {
        shopTrigger.focus();
      }
    }
  }

  function updateUpgrade() {
    const fromSelect = $('#upgradeFrom');
    const toSelect = $('#upgradeTo');
    const result = $('#upgradeResult');
    if (!fromSelect || !toSelect || !result) {
      return;
    }
    const from = Number(fromSelect.value);
    const to = Number(toSelect.value);
    const target = productByRadius(to);
    const source = productByRadius(from);

    if (!target) {
      result.textContent = 'Выберите радиус привата.';
      return;
    }
    if (source && to <= from) {
      result.innerHTML = '<span class="shop-result-label">Апгрейд возможен только на больший радиус.</span>'
        + '<span class="shop-result-meta">Сейчас выбран радиус ' + from + ', цель — ' + to + '. Выберите радиус больше текущего.</span>';
      return;
    }

    const credit = source ? Math.round(source.price * CREDIT) : 0;
    const total = target.price - credit;
    const meta = source
      ? 'Апгрейд ' + from + ' → ' + to + ': ' + format(target.price) + ' − ' + format(credit) + ' (зачёт 70% от ' + format(source.price) + '). Экономия — ' + format(credit) + ' микоинов.'
      : 'Новый приват ' + to + ' радиуса: полная цена ' + format(target.price) + ' микоинов.';
    result.innerHTML = '<span class="shop-result-value">' + format(total) + '</span>'
      + '<span class="shop-result-label">микоинов к доплате</span>'
      + '<span class="shop-result-meta">' + meta + '</span>';
  }

  function updateBudget() {
    const input = $('#budgetInput');
    const result = $('#budgetResult');
    if (!input || !result) {
      return;
    }
    const budget = Math.max(0, Math.min(200000, Number(input.value) || 0));
    const affordable = products.filter((product) => product.price <= budget);
    const best = affordable[affordable.length - 1];
    const next = products.find((product) => product.price > budget);

    if (!best) {
      const first = products[0];
      result.innerHTML = '<span class="shop-result-value">0</span>'
        + '<span class="shop-result-label">пока не хватает</span>'
        + '<span class="shop-result-meta">Самый доступный приват — ' + first.radius + ' радиуса за ' + format(first.price) + ' микоинов. Не хватает ' + format(first.price - budget) + '.</span>';
      return;
    }

    const left = budget - best.price;
    let meta = 'Остаток: ' + format(left) + ' микоинов.';
    if (next) {
      meta += ' Следующий шаг — ' + next.radius + ' радиуса за ' + format(next.price) + ': не хватает ' + format(next.price - budget) + '.';
    } else {
      meta += ' Это максимальный приват в магазине.';
    }
    result.innerHTML = '<span class="shop-result-value">' + format(best.price) + '</span>'
      + '<span class="shop-result-label">«' + best.name + '», радиус ' + best.radius + '</span>'
      + '<span class="shop-result-meta">' + meta + '</span>';
  }

  function fillSelects() {
    const fromSelect = $('#upgradeFrom');
    const toSelect = $('#upgradeTo');
    if (!fromSelect || !toSelect) {
      return;
    }
    const options = products.map((product) => '<option value="' + product.radius + '">' + product.radius + ' · ' + format(product.price) + '</option>').join('');
    fromSelect.innerHTML = '<option value="0">Без привата</option>' + options;
    toSelect.innerHTML = options;
    fromSelect.value = '8';
    toSelect.value = '16';
  }

  function renderChart() {
    const chart = $('#valueChart');
    if (!chart) {
      return;
    }
    const max = Math.max.apply(null, products.map((product) => product.price));
    chart.innerHTML = products.map((product) => {
      const height = Math.max(4, Math.round((product.price / max) * 82));
      return '<div class="value-bar" style="--v: ' + height + ';" title="Радиус ' + product.radius + ': ' + format(product.price) + ' микоинов">'
        + '<strong>' + format(product.price) + '</strong>'
        + '<i></i>'
        + '<em>' + product.radius + '</em>'
        + '</div>';
    }).join('');
  }

  renderCards();
  renderChart();
  fillSelects();
  updateUpgrade();
  updateBudget();

  grid.addEventListener('click', (event) => {
    const button = event.target.closest('[data-buy]');
    if (!button) {
      return;
    }
    const product = productByRadius(Number(button.dataset.buy));
    if (product) {
      openProduct(product, button);
    }
  });

  $$('.shop-filter').forEach((button) => {
    button.addEventListener('click', () => setFilter(button.dataset.filter));
  });

  $('#upgradeFrom')?.addEventListener('change', updateUpgrade);
  $('#upgradeTo')?.addEventListener('change', updateUpgrade);

  $('#budgetForm')?.addEventListener('submit', (event) => {
    event.preventDefault();
    updateBudget();
  });

  $('#budgetInput')?.addEventListener('input', updateBudget);

  $('#shopCopyRequest')?.addEventListener('click', async () => {
    if (!currentProduct) {
      return;
    }
    const request = 'Заявка в магазине Minox\n'
      + 'Товар: ' + currentProduct.name + '\n'
      + 'Радиус: ' + currentProduct.radius + ', зона ' + currentProduct.side + '×' + currentProduct.side + '\n'
      + 'Цена: ' + format(currentProduct.price) + ' микоинов\n'
      + 'Ник в игре: <ваш ник>\n'
      + 'Связь: Discord или Telegram';
    const copied = await copyText(request);
    if (!copied) {
      showToast('Не удалось скопировать. Напишите в Discord название привата и радиус.');
      return;
    }
    const button = $('#shopCopyRequest');
    if (button) {
      const original = button.textContent;
      button.textContent = 'Скопировано';
      window.setTimeout(() => {
        button.textContent = original;
      }, 1800);
    }
    showToast('Заявка скопирована. Добавьте свой ник и отправьте администрации.');
  });

  $$('[data-shop-close]').forEach((button) => {
    button.addEventListener('click', closeProduct);
  });

  shopModal?.addEventListener('click', (event) => {
    if (event.target === shopModal) {
      closeProduct();
    }
  });

  shopModal?.addEventListener('close', () => {
    if (!document.querySelector('dialog[open]')) {
      document.body.classList.remove('modal-open');
    }
    if (shopTrigger && document.contains(shopTrigger)) {
      shopTrigger.focus();
    }
  });
})();
