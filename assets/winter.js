(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas');
  canvas.className = 'snow-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }

  let width = 0;
  let height = 0;
  let flakes = [];
  let frame = 0;
  let lastTime = 0;
  let blizzard = false;
  let enabled = true;
  let motionEnabled = true;
  let coveredHeight = 0;
  let resizeFrame = 0;
  let scrollFrame = 0;
  let toastTimer = 0;
  let typed = '';

  function readFlag(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : value === 'on';
    } catch (error) {
      return fallback;
    }
  }

  blizzard = readFlag('minox:blizzard', false);
  enabled = readFlag('minox:snow', true);
  motionEnabled = !document.documentElement.classList.contains('no-motion');

  function writeFlag(key, value) {
    try {
      localStorage.setItem(key, value ? 'on' : 'off');
    } catch (error) {}
  }

  function random(min, max) {
    return min + Math.random() * (max - min);
  }

  function scrollTop() {
    return window.scrollY || window.pageYOffset || 0;
  }

  function pageHeight() {
    return Math.max(
      document.documentElement.scrollHeight,
      document.body ? document.body.scrollHeight : 0,
      height
    );
  }

  function density() {
    return Math.min(90, Math.max(26, (width * height) / 26000));
  }

  function flakesFor(areaHeight) {
    const amount = density() * (areaHeight / height) * (blizzard ? 1.6 : 1);
    return Math.min(1400, Math.round(amount));
  }

  function createFlake(y) {
    const radius = random(0.6, 1.9);
    return {
      x: random(0, width),
      y,
      radius,
      speed: random(16, 40) + radius * 8,
      drift: random(-12, 12),
      sway: random(5, 18),
      phase: random(0, Math.PI * 2),
      alpha: random(0.16, 0.55),
    };
  }

  function build() {
    const total = pageHeight();
    const amount = flakesFor(total);
    flakes = Array.from({ length: amount }, () => createFlake(random(0, total)));
    coveredHeight = total;
  }

  function extend() {
    const total = pageHeight();
    if (total - coveredHeight < height * 0.1) {
      return;
    }
    const amount = flakesFor(total - coveredHeight);
    for (let i = 0; i < amount; i++) {
      flakes.push(createFlake(random(coveredHeight, total)));
    }
    coveredHeight = total;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
    draw();
  }

  function draw() {
    const top = scrollTop();
    ctx.clearRect(0, 0, width, height);
    for (const flake of flakes) {
      const y = flake.y - top;
      if (y < -flake.radius || y > height + flake.radius) {
        continue;
      }
      ctx.globalAlpha = flake.alpha;
      ctx.fillStyle = '#eaf6ff';
      ctx.beginPath();
      ctx.arc(flake.x, y, flake.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function tick(time) {
    const delta = Math.min(48, time - (lastTime || time));
    lastTime = time;
    const seconds = delta / 1000;
    const wind = blizzard ? 42 : 0;

    for (const flake of flakes) {
      flake.phase += seconds * 0.9;
      flake.y += flake.speed * seconds * (blizzard ? 1.9 : 1);
      flake.x += (flake.drift + Math.sin(flake.phase) * flake.sway + wind) * seconds;

      // Snow cycles through the whole page, not the visible screen.
      if (flake.y - flake.radius > coveredHeight) {
        flake.y = random(-40, -4);
        flake.x = random(0, width);
      }
      if (flake.x - flake.radius > width) {
        flake.x = -flake.radius;
      } else if (flake.x + flake.radius < 0) {
        flake.x = width + flake.radius;
      }
    }

    draw();
    frame = requestAnimationFrame(tick);
  }

  function start() {
    cancelAnimationFrame(frame);
    lastTime = 0;
    if (reduceMotion.matches || !motionEnabled) {
      draw();
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function toast(message) {
    const el = document.getElementById('toast');
    if (!el) {
      return;
    }
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => el.classList.remove('is-visible'), 1800);
  }

  function setBlizzard(next, announce) {
    blizzard = Boolean(next);
    writeFlag('minox:blizzard', blizzard);
    build();
    if (reduceMotion.matches || !motionEnabled) {
      draw();
    }
    if (announce) {
      toast(blizzard ? 'Метель усилилась. Снег идёт стеной!' : 'Снова спокойный снегопад.');
    }
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    writeFlag('minox:snow', enabled);
    canvas.style.display = enabled ? '' : 'none';
    if (enabled) {
      resize();
      start();
    } else {
      stop();
      ctx.clearRect(0, 0, width, height);
    }
  }

  function setMotion(next) {
    motionEnabled = Boolean(next);
    if (!motionEnabled) {
      stop();
      draw();
    } else if (enabled) {
      start();
    }
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      typed = '';
      return;
    }
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) {
      return;
    }
    if (event.key.length !== 1) {
      return;
    }
    typed = (typed + event.key.toLowerCase()).slice(-12);
    if (typed.endsWith('snow') || typed.endsWith('снег')) {
      typed = '';
      setBlizzard(!blizzard, true);
    }
  });

  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(resize);
  });

  window.addEventListener('scroll', () => {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = requestAnimationFrame(() => {
      extend();
      if (reduceMotion.matches) {
        draw();
      }
    });
  }, { passive: true });

  window.addEventListener('load', () => {
    window.setTimeout(extend, 800);
  });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(extend);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
    } else if (enabled) {
      start();
    }
  });

  reduceMotion.addEventListener('change', () => {
    stop();
    build();
    if (enabled) {
      start();
    }
  });

  window.MinoxSnow = {
    toggle: () => setBlizzard(!blizzard, true),
    set: (value) => setBlizzard(value, false),
    setEnabled,
    setMotion,
    get blizzard() {
      return blizzard;
    },
    get enabled() {
      return enabled;
    },
    get motion() {
      return motionEnabled;
    },
  };

  resize();
  if (enabled) {
    start();
  } else {
    canvas.style.display = 'none';
    ctx.clearRect(0, 0, width, height);
  }
})();
