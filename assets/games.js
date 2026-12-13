(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function openGame(dialog) {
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

  function closeGame(dialog) {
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

  function onDialogClose(dialog, callback) {
    dialog?.addEventListener('close', () => {
      callback();
      if (!document.querySelector('dialog[open]')) {
        document.body.classList.remove('modal-open');
      }
    });
  }

  function drawRoundRect(ctx, x, y, width, height, radius) {
    if (typeof ctx.roundRect === 'function') {
      ctx.beginPath();
      ctx.roundRect(x, y, width, height, radius);
      return;
    }
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
  }

  /* ------------------------------------------------------------------ */
  /* Тетрис                                                              */
  /* ------------------------------------------------------------------ */

  const TETRIS_COLS = 10;
  const TETRIS_ROWS = 20;
  const TETRIS_CELL = 20;
  const TETRIS_BASE_DROP = 700;
  const TETRIS_SHAPES = {
    I: [[1, 1, 1, 1]],
    O: [[1, 1], [1, 1]],
    T: [[0, 1, 0], [1, 1, 1]],
    S: [[0, 1, 1], [1, 1, 0]],
    Z: [[1, 1, 0], [0, 1, 1]],
    J: [[1, 0, 0], [1, 1, 1]],
    L: [[0, 0, 1], [1, 1, 1]],
  };
  const TETRIS_COLORS = {
    I: '#5edcff',
    O: '#ffd45e',
    T: '#b18cff',
    S: '#77d9a6',
    Z: '#ff6b81',
    J: '#5b8cff',
    L: '#ffb454',
  };
  const TETRIS_KEYS = Object.keys(TETRIS_SHAPES);

  const tetrisDialog = $('#tetrisModal');
  const tetrisCanvas = $('#tetrisCanvas');
  const tetrisCtx = tetrisCanvas ? tetrisCanvas.getContext('2d') : null;
  const tetrisScoreEl = $('#tetrisScore');
  const tetrisLinesEl = $('#tetrisLines');
  const tetrisLevelEl = $('#tetrisLevel');
  const tetrisStateEl = $('#tetrisState');
  const tetrisPauseBtn = $('#tetrisPause');
  const tetrisRestartBtn = $('#tetrisRestart');

  let tetrisBoard = [];
  let tetrisPiece = null;
  let tetrisScore = 0;
  let tetrisLines = 0;
  let tetrisLevel = 1;
  let tetrisDropInterval = TETRIS_BASE_DROP;
  let tetrisDropAcc = 0;
  let tetrisSoft = false;
  let tetrisRunning = false;
  let tetrisPaused = false;
  let tetrisOver = false;
  let tetrisPendingClear = [];
  let tetrisClearUntil = 0;
  let tetrisRaf = 0;
  let tetrisLast = 0;

  function tetrisSetState(text) {
    if (tetrisStateEl) {
      tetrisStateEl.textContent = text;
    }
  }

  function tetrisUpdateHud() {
    if (tetrisScoreEl) {
      tetrisScoreEl.textContent = String(tetrisScore);
    }
    if (tetrisLinesEl) {
      tetrisLinesEl.textContent = String(tetrisLines);
    }
    if (tetrisLevelEl) {
      tetrisLevelEl.textContent = String(tetrisLevel);
    }
  }

  function tetrisEmptyBoard() {
    return Array.from({ length: TETRIS_ROWS }, () => Array(TETRIS_COLS).fill(null));
  }

  function tetrisCollides(shape, x, y) {
    for (let row = 0; row < shape.length; row += 1) {
      for (let col = 0; col < shape[row].length; col += 1) {
        if (!shape[row][col]) {
          continue;
        }
        const boardX = x + col;
        const boardY = y + row;
        if (boardX < 0 || boardX >= TETRIS_COLS || boardY >= TETRIS_ROWS) {
          return true;
        }
        if (boardY >= 0 && tetrisBoard[boardY][boardX]) {
          return true;
        }
      }
    }
    return false;
  }

  function tetrisSpawn() {
    const type = TETRIS_KEYS[Math.floor(Math.random() * TETRIS_KEYS.length)];
    const shape = TETRIS_SHAPES[type];
    tetrisPiece = {
      type,
      color: TETRIS_COLORS[type],
      shape,
      x: Math.floor((TETRIS_COLS - shape[0].length) / 2),
      y: 0,
    };
    if (tetrisCollides(tetrisPiece.shape, tetrisPiece.x, tetrisPiece.y)) {
      tetrisOver = true;
      tetrisRunning = false;
      tetrisSetState('Игра окончена. Enter - заново');
    }
  }

  function tetrisReset() {
    tetrisBoard = tetrisEmptyBoard();
    tetrisPiece = null;
    tetrisScore = 0;
    tetrisLines = 0;
    tetrisLevel = 1;
    tetrisDropInterval = TETRIS_BASE_DROP;
    tetrisDropAcc = 0;
    tetrisSoft = false;
    tetrisRunning = false;
    tetrisPaused = false;
    tetrisOver = false;
    tetrisPendingClear = [];
    tetrisClearUntil = 0;
    tetrisSpawn();
    tetrisUpdateHud();
    tetrisSetState('Стрелки, WASD или кнопки - старт');
    if (tetrisPauseBtn) {
      tetrisPauseBtn.textContent = 'Пауза';
    }
    tetrisDraw(0);
  }

  function tetrisStart() {
    if (tetrisOver) {
      return;
    }
    tetrisRunning = true;
    tetrisPaused = false;
    tetrisLast = performance.now();
    tetrisDropAcc = 0;
    tetrisSetState('Игра');
    if (tetrisPauseBtn) {
      tetrisPauseBtn.textContent = 'Пауза';
    }
  }

  function tetrisTogglePause() {
    if (tetrisOver) {
      tetrisReset();
      tetrisStart();
      return;
    }
    if (tetrisRunning) {
      tetrisPaused = !tetrisPaused;
      tetrisSetState(tetrisPaused ? 'Пауза' : 'Игра');
      if (tetrisPauseBtn) {
        tetrisPauseBtn.textContent = tetrisPaused ? 'Продолжить' : 'Пауза';
      }
      tetrisLast = performance.now();
    } else {
      tetrisStart();
    }
  }

  function tetrisRestart() {
    tetrisReset();
    tetrisStart();
    tetrisCanvas?.focus();
  }

  function tetrisMove(dx) {
    if (!tetrisPiece || tetrisCollides(tetrisPiece.shape, tetrisPiece.x + dx, tetrisPiece.y)) {
      return false;
    }
    tetrisPiece.x += dx;
    return true;
  }

  function tetrisRotate() {
    if (!tetrisPiece) {
      return;
    }
    const shape = tetrisPiece.shape;
    const rotated = shape[0].map((_, index) => shape.map((row) => row[index]).reverse());
    const kicks = [0, -1, 1, -2, 2];
    for (const kick of kicks) {
      if (!tetrisCollides(rotated, tetrisPiece.x + kick, tetrisPiece.y)) {
        tetrisPiece.shape = rotated;
        tetrisPiece.x += kick;
        return;
      }
    }
  }

  function tetrisMoveDown() {
    if (!tetrisPiece || tetrisCollides(tetrisPiece.shape, tetrisPiece.x, tetrisPiece.y + 1)) {
      return false;
    }
    tetrisPiece.y += 1;
    return true;
  }

  function tetrisLock() {
    if (!tetrisPiece) {
      return;
    }
    tetrisPiece.shape.forEach((row, rowIndex) => {
      row.forEach((filled, colIndex) => {
        if (filled) {
          const boardY = tetrisPiece.y + rowIndex;
          const boardX = tetrisPiece.x + colIndex;
          if (boardY >= 0 && boardY < TETRIS_ROWS && boardX >= 0 && boardX < TETRIS_COLS) {
            tetrisBoard[boardY][boardX] = tetrisPiece.color;
          }
        }
      });
    });

    const fullRows = [];
    tetrisBoard.forEach((row, index) => {
      if (row.every(Boolean)) {
        fullRows.push(index);
      }
    });

    if (fullRows.length) {
      tetrisPendingClear = fullRows;
      tetrisClearUntil = performance.now() + 230;
      tetrisRunning = true;
      tetrisSetState('Линия собрана');
      return;
    }

    tetrisSpawn();
    if (!tetrisOver) {
      tetrisSetState('Игра');
    }
  }

  function tetrisResolveClear() {
    const count = tetrisPendingClear.length;
    tetrisPendingClear = [];
    tetrisPendingClear.length = 0;
    const remaining = tetrisBoard.filter((row) => !row.every(Boolean));
    while (remaining.length < TETRIS_ROWS) {
      remaining.unshift(Array(TETRIS_COLS).fill(null));
    }
    tetrisBoard = remaining;
    const base = count === 1 ? 100 : count === 2 ? 300 : count === 3 ? 500 : 800;
    tetrisScore += base * tetrisLevel;
    tetrisLines += count;
    tetrisLevel = 1 + Math.floor(tetrisLines / 10);
    tetrisDropInterval = Math.max(120, TETRIS_BASE_DROP - (tetrisLevel - 1) * 55);
    tetrisUpdateHud();
    tetrisSpawn();
    if (!tetrisOver) {
      tetrisSetState('Игра');
    }
  }

  function tetrisHardDrop() {
    if (!tetrisPiece) {
      return;
    }
    let dropped = 0;
    while (!tetrisCollides(tetrisPiece.shape, tetrisPiece.x, tetrisPiece.y + 1)) {
      tetrisPiece.y += 1;
      dropped += 1;
    }
    tetrisScore += dropped * 2;
    tetrisUpdateHud();
    tetrisLock();
  }

  function tetrisGhostY() {
    if (!tetrisPiece) {
      return 0;
    }
    let ghostY = tetrisPiece.y;
    while (!tetrisCollides(tetrisPiece.shape, tetrisPiece.x, ghostY + 1)) {
      ghostY += 1;
    }
    return ghostY;
  }

  function tetrisDrawBlock(ctx, x, y, color, alpha = 1) {
    const inset = 1.5;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    drawRoundRect(ctx, x * TETRIS_CELL + inset, y * TETRIS_CELL + inset, TETRIS_CELL - inset * 2, TETRIS_CELL - inset * 2, 3.5);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function tetrisDraw(dropProgress) {
    if (!tetrisCtx || !tetrisCanvas) {
      return;
    }
    const ctx = tetrisCtx;
    const width = tetrisCanvas.width;
    const height = tetrisCanvas.height;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#04101f';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(94, 220, 255, 0.055)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= TETRIS_COLS; x += 1) {
      ctx.beginPath();
      ctx.moveTo(x * TETRIS_CELL, 0);
      ctx.lineTo(x * TETRIS_CELL, height);
      ctx.stroke();
    }
    for (let y = 0; y <= TETRIS_ROWS; y += 1) {
      ctx.beginPath();
      ctx.moveTo(0, y * TETRIS_CELL);
      ctx.lineTo(width, y * TETRIS_CELL);
      ctx.stroke();
    }

    tetrisBoard.forEach((row, y) => {
      row.forEach((color, x) => {
        if (color) {
          tetrisDrawBlock(ctx, x, y, color);
        }
      });
    });

    if (tetrisPiece && !tetrisOver) {
      const ghostY = tetrisGhostY();
      if (ghostY > tetrisPiece.y) {
        tetrisPiece.shape.forEach((row, rowIndex) => {
          row.forEach((filled, colIndex) => {
            if (filled) {
              tetrisDrawBlock(ctx, tetrisPiece.x + colIndex, ghostY + rowIndex, '#5edcff', 0.14);
            }
          });
        });
      }
    }

    if (tetrisPiece && !tetrisOver) {
      if (dropProgress > 0) {
        const progress = tetrisPendingClear.length ? 0 : dropProgress;
        ctx.save();
        ctx.translate(0, progress * TETRIS_CELL);
        tetrisPiece.shape.forEach((row, rowIndex) => {
          row.forEach((filled, colIndex) => {
            if (filled) {
              tetrisDrawBlock(ctx, tetrisPiece.x + colIndex, tetrisPiece.y + rowIndex, tetrisPiece.color);
            }
          });
        });
        ctx.restore();
      } else {
        tetrisPiece.shape.forEach((row, rowIndex) => {
          row.forEach((filled, colIndex) => {
            if (filled) {
              tetrisDrawBlock(ctx, tetrisPiece.x + colIndex, tetrisPiece.y + rowIndex, tetrisPiece.color);
            }
          });
        });
      }
    }

    if (tetrisPendingClear.length) {
      const pulse = 0.25 + Math.abs(Math.sin(performance.now() * 0.03)) * 0.5;
      tetrisPendingClear.forEach((row) => {
        ctx.fillStyle = 'rgba(255, 255, 255, ' + pulse.toFixed(3) + ')';
        ctx.fillRect(0, row * TETRIS_CELL, width, TETRIS_CELL);
      });
    }

    if (tetrisPaused || tetrisOver) {
      ctx.fillStyle = 'rgba(2, 8, 18, 0.72)';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#eaf6ff';
      ctx.font = '600 22px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tetrisOver ? 'Игра окончена' : 'Пауза', width / 2, height / 2);
    }
  }

  function tetrisLoop(now) {
    if (!tetrisDialog?.open) {
      tetrisRaf = 0;
      return;
    }
    const dt = Math.min(now - tetrisLast, 60);
    tetrisLast = now;
    if (tetrisRunning && !tetrisPaused && !tetrisOver) {
      if (tetrisPendingClear.length) {
        if (now >= tetrisClearUntil) {
          tetrisResolveClear();
        }
      } else {
        tetrisDropAcc += dt * (tetrisSoft ? 8 : 1);
        if (tetrisDropAcc >= tetrisDropInterval) {
          tetrisDropAcc = 0;
          if (!tetrisMoveDown()) {
            tetrisLock();
          }
        }
      }
    }
    const progress = tetrisRunning && !tetrisPaused && !tetrisOver && !tetrisPendingClear.length
      && tetrisPiece && !tetrisCollides(tetrisPiece.shape, tetrisPiece.x, tetrisPiece.y + 1)
      ? clamp(tetrisDropAcc / tetrisDropInterval, 0, 1)
      : 0;
    tetrisDraw(progress);
    tetrisRaf = requestAnimationFrame(tetrisLoop);
  }

  function openTetris() {
    if (!tetrisDialog) {
      return;
    }
    openGame(tetrisDialog);
    tetrisReset();
    tetrisLast = performance.now();
    if (!tetrisRaf) {
      tetrisRaf = requestAnimationFrame(tetrisLoop);
    }
    window.setTimeout(() => tetrisCanvas?.focus(), 80);
  }

  function closeTetris() {
    tetrisRunning = false;
    if (tetrisRaf) {
      cancelAnimationFrame(tetrisRaf);
      tetrisRaf = 0;
    }
    closeGame(tetrisDialog);
  }

  tetrisRestartBtn?.addEventListener('click', tetrisRestart);
  tetrisPauseBtn?.addEventListener('click', tetrisTogglePause);
  $('[data-tetris-close]', tetrisDialog)?.addEventListener('click', closeTetris);
  onDialogClose(tetrisDialog, () => {
    tetrisRunning = false;
    if (tetrisRaf) {
      cancelAnimationFrame(tetrisRaf);
      tetrisRaf = 0;
    }
  });

  tetrisDialog?.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'arrowleft' || key === 'a') {
      event.preventDefault();
      if (!tetrisRunning) {
        tetrisStart();
      }
      tetrisMove(-1);
    } else if (key === 'arrowright' || key === 'd') {
      event.preventDefault();
      if (!tetrisRunning) {
        tetrisStart();
      }
      tetrisMove(1);
    } else if (key === 'arrowdown' || key === 's') {
      event.preventDefault();
      if (tetrisOver) {
        return;
      }
      if (!tetrisRunning) {
        tetrisStart();
      }
      tetrisSoft = true;
    } else if (key === 'arrowup' || key === 'w') {
      event.preventDefault();
      if (!tetrisRunning) {
        tetrisStart();
      }
      tetrisRotate();
    } else if (event.key === ' ') {
      event.preventDefault();
      if (tetrisOver) {
        tetrisRestart();
      } else {
        if (!tetrisRunning) {
          tetrisStart();
        }
        if (!tetrisPaused) {
          tetrisHardDrop();
        }
      }
    } else if (key === 'p') {
      event.preventDefault();
      tetrisTogglePause();
    } else if (event.key === 'Enter' && tetrisOver) {
      event.preventDefault();
      tetrisRestart();
    }
  });

  tetrisDialog?.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'arrowdown' || key === 's') {
      tetrisSoft = false;
    }
  });

  function tetrisTouchAction(action) {
    if (action === 'pause') {
      tetrisTogglePause();
      return;
    }
    if (tetrisOver) {
      tetrisRestart();
      return;
    }
    if (!tetrisRunning) {
      tetrisStart();
    }
    if (tetrisPaused) {
      return;
    }
    if (action === 'left') {
      tetrisMove(-1);
    } else if (action === 'right') {
      tetrisMove(1);
    } else if (action === 'rotate') {
      tetrisRotate();
    } else if (action === 'down') {
      if (tetrisMoveDown()) {
        tetrisScore += 1;
        tetrisUpdateHud();
      } else {
        tetrisLock();
      }
    } else if (action === 'drop') {
      tetrisHardDrop();
    }
  }

  $$('[data-tetris-action]', tetrisDialog).forEach((button) => {
    button.addEventListener('click', () => {
      tetrisTouchAction(button.dataset.tetrisAction);
    });
  });

  /* ------------------------------------------------------------------ */
  /* 2048                                                                */
  /* ------------------------------------------------------------------ */

  const g2048Dialog = $('#game2048Modal');
  const g2048Board = $('#g2048Board');
  const g2048Tiles = $('#g2048Tiles');
  const g2048ScoreEl = $('#g2048Score');
  const g2048BestEl = $('#g2048Best');
  const g2048StateEl = $('#g2048State');
  const g2048RestartBtn = $('#g2048Restart');

  let g2048Grid = [];
  let g2048TilesState = [];
  let g2048Score = 0;
  let g2048Best = 0;
  let g2048TileId = 0;
  let g2048Lock = false;
  let g2048Over = false;
  let g2048Won = false;
  let g2048Timer = 0;
  let g2048Pointer = null;

  function g2048SetState(text) {
    if (g2048StateEl) {
      g2048StateEl.textContent = text;
    }
  }

  function g2048UpdateHud() {
    if (g2048ScoreEl) {
      g2048ScoreEl.textContent = String(g2048Score);
    }
    if (g2048BestEl) {
      g2048BestEl.textContent = String(g2048Best);
    }
  }

  function g2048EmptyGrid() {
    return Array.from({ length: 4 }, () => Array(4).fill(null));
  }

  function g2048CreateTile(value, row, col, isNew) {
    const el = document.createElement('div');
    el.className = 'g2048-tile' + (isNew ? ' is-new' : '');
    el.dataset.value = String(value);
    el.textContent = String(value);
    el.style.setProperty('--row', String(row));
    el.style.setProperty('--col', String(col));
    g2048Tiles?.append(el);
    if (isNew) {
      window.setTimeout(() => el.classList.remove('is-new'), 220);
    }
    const tile = { id: (g2048TileId += 1), value, row, col, el };
    g2048TilesState.push(tile);
    return tile;
  }

  function g2048SpawnTile(isNew = true) {
    const empty = [];
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        if (!g2048Grid[row][col]) {
          empty.push({ row, col });
        }
      }
    }
    if (!empty.length) {
      return null;
    }
    const spot = empty[Math.floor(Math.random() * empty.length)];
    const value = Math.random() < 0.9 ? 2 : 4;
    const tile = g2048CreateTile(value, spot.row, spot.col, isNew);
    g2048Grid[spot.row][spot.col] = tile;
    return tile;
  }

  function g2048Reset() {
    window.clearTimeout(g2048Timer);
    g2048Lock = false;
    g2048Over = false;
    g2048Won = false;
    g2048Score = 0;
    g2048Grid = g2048EmptyGrid();
    g2048TilesState = [];
    if (g2048Tiles) {
      g2048Tiles.textContent = '';
    }
    g2048SpawnTile(false);
    g2048SpawnTile(false);
    g2048UpdateHud();
    g2048SetState('Стрелки или WASD');
    g2048Board?.focus();
  }

  function g2048HasMoves() {
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        const tile = g2048Grid[row][col];
        if (!tile) {
          return true;
        }
        if (col < 3 && g2048Grid[row][col + 1]?.value === tile.value) {
          return true;
        }
        if (row < 3 && g2048Grid[row + 1][col]?.value === tile.value) {
          return true;
        }
      }
    }
    return false;
  }

  function g2048Move(direction) {
    if (!g2048Dialog?.open || g2048Lock || g2048Over) {
      return;
    }
    const lines = [];
    for (let index = 0; index < 4; index += 1) {
      if (direction === 'left' || direction === 'right') {
        const order = direction === 'left' ? [0, 1, 2, 3] : [3, 2, 1, 0];
        lines.push({
          tiles: order.map((col) => g2048Grid[index][col]).filter(Boolean),
          positions: order.map((col) => ({ row: index, col })),
        });
      } else {
        const order = direction === 'up' ? [0, 1, 2, 3] : [3, 2, 1, 0];
        lines.push({
          tiles: order.map((row) => g2048Grid[row][index]).filter(Boolean),
          positions: order.map((row) => ({ row, col: index })),
        });
      }
    }

    const moves = [];
    const merges = [];
    let moved = false;
    let gained = 0;

    lines.forEach(({ tiles, positions }) => {
      let target = 0;
      let index = 0;
      while (index < tiles.length) {
        const tile = tiles[index];
        if (index + 1 < tiles.length && tiles[index + 1].value === tile.value) {
          const to = positions[target];
          moves.push({ tile, to, keep: true });
          moves.push({ tile: tiles[index + 1], to, keep: false });
          merges.push({ keep: tile, remove: tiles[index + 1], value: tile.value * 2, to });
          gained += tile.value * 2;
          target += 1;
          index += 2;
        } else {
          const to = positions[target];
          moves.push({ tile, to, keep: true });
          target += 1;
          index += 1;
        }
      }
    });

    moves.forEach(({ tile, to }) => {
      if (tile.row !== to.row || tile.col !== to.col) {
        moved = true;
      }
    });
    if (merges.length) {
      moved = true;
    }
    if (!moved) {
      return;
    }

    g2048Lock = true;
    if (gained) {
      g2048Score += gained;
      g2048Best = Math.max(g2048Best, g2048Score);
      g2048UpdateHud();
    }
    g2048SetState('Сдвиг');

    moves.forEach(({ tile, to }) => {
      tile.row = to.row;
      tile.col = to.col;
      tile.el.style.setProperty('--row', String(to.row));
      tile.el.style.setProperty('--col', String(to.col));
    });

    g2048Timer = window.setTimeout(() => {
      const nextGrid = g2048EmptyGrid();
      moves.forEach(({ tile, to, keep }) => {
        if (keep) {
          nextGrid[to.row][to.col] = tile;
        }
      });
      merges.forEach(({ keep, remove, value }) => {
        remove.el.remove();
        g2048TilesState = g2048TilesState.filter((tile) => tile !== remove);
        keep.value = value;
        keep.el.dataset.value = String(value);
        keep.el.textContent = String(value);
        keep.el.classList.add('is-merged');
        window.setTimeout(() => keep.el.classList.remove('is-merged'), 240);
      });
      g2048Grid = nextGrid;
      g2048SpawnTile(true);
      g2048Lock = false;

      const hasMax = g2048Grid.some((row) => row.some((tile) => tile && tile.value >= 2048));
      if (hasMax && !g2048Won) {
        g2048Won = true;
      }
      if (!g2048HasMoves()) {
        g2048Over = true;
        g2048SetState('Ходов нет. Заново');
      } else if (g2048Won) {
        g2048SetState('2048! Продолжайте');
      } else {
        g2048SetState('Стрелки или WASD');
      }
    }, 160);
  }

  function open2048() {
    if (!g2048Dialog) {
      return;
    }
    openGame(g2048Dialog);
    g2048Reset();
    g2048TilesState.forEach((tile) => {
      tile.el.classList.remove('is-new');
    });
    window.setTimeout(() => g2048Board?.focus(), 80);
  }

  function close2048() {
    window.clearTimeout(g2048Timer);
    g2048Lock = false;
    closeGame(g2048Dialog);
  }

  g2048RestartBtn?.addEventListener('click', g2048Reset);
  $('[data-2048-close]', g2048Dialog)?.addEventListener('click', close2048);
  onDialogClose(g2048Dialog, () => {
    window.clearTimeout(g2048Timer);
    g2048Lock = false;
  });

  g2048Dialog?.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    let direction = null;
    if (key === 'arrowleft' || key === 'a') {
      direction = 'left';
    } else if (key === 'arrowright' || key === 'd') {
      direction = 'right';
    } else if (key === 'arrowup' || key === 'w') {
      direction = 'up';
    } else if (key === 'arrowdown' || key === 's') {
      direction = 'down';
    }
    if (direction) {
      event.preventDefault();
      g2048Move(direction);
    }
  });

  g2048Board?.addEventListener('pointerdown', (event) => {
    g2048Pointer = { x: event.clientX, y: event.clientY };
    g2048Board.setPointerCapture?.(event.pointerId);
  });

  g2048Board?.addEventListener('pointerup', (event) => {
    if (!g2048Pointer) {
      return;
    }
    const dx = event.clientX - g2048Pointer.x;
    const dy = event.clientY - g2048Pointer.y;
    g2048Pointer = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) {
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) {
      g2048Move(dx > 0 ? 'right' : 'left');
    } else {
      g2048Move(dy > 0 ? 'down' : 'up');
    }
  });

  g2048Board?.addEventListener('pointercancel', () => {
    g2048Pointer = null;
  });

  /* ------------------------------------------------------------------ */
  /* Арканоид                                                            */
  /* ------------------------------------------------------------------ */

  const breakoutDialog = $('#breakoutModal');
  const breakoutCanvas = $('#breakoutCanvas');
  const breakoutCtx = breakoutCanvas ? breakoutCanvas.getContext('2d') : null;
  const breakoutScoreEl = $('#breakoutScore');
  const breakoutLivesEl = $('#breakoutLives');
  const breakoutStateEl = $('#breakoutState');
  const breakoutPauseBtn = $('#breakoutPause');
  const breakoutRestartBtn = $('#breakoutRestart');

  const BREAKOUT_COLORS = ['#5edcff', '#5b8cff', '#b18cff', '#ffb454', '#ff6b81'];
  let breakoutPaddle = null;
  let breakoutBall = null;
  let breakoutBricks = [];
  let breakoutScore = 0;
  let breakoutLives = 3;
  let breakoutRunning = false;
  let breakoutPaused = false;
  let breakoutOver = false;
  let breakoutWon = false;
  let breakoutRaf = 0;
  let breakoutLast = 0;
  let breakoutKeys = { left: false, right: false };
  let breakoutParticles = [];
  let breakoutShake = 0;

  function breakoutSetState(text) {
    if (breakoutStateEl) {
      breakoutStateEl.textContent = text;
    }
  }

  function breakoutUpdateHud() {
    if (breakoutScoreEl) {
      breakoutScoreEl.textContent = String(breakoutScore);
    }
    if (breakoutLivesEl) {
      breakoutLivesEl.textContent = String(Math.max(0, breakoutLives));
    }
  }

  function breakoutBuildBricks() {
    const cols = 6;
    const rows = 4;
    const margin = 10;
    const gap = 6;
    const width = (breakoutCanvas.width - margin * 2 - gap * (cols - 1)) / cols;
    const height = 16;
    breakoutBricks = [];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        breakoutBricks.push({
          x: margin + col * (width + gap),
          y: 46 + row * (height + gap),
          w: width,
          h: height,
          color: BREAKOUT_COLORS[row % BREAKOUT_COLORS.length],
          alive: true,
        });
      }
    }
  }

  function breakoutResetBall() {
    breakoutBall.x = breakoutPaddle.x + breakoutPaddle.w / 2;
    breakoutBall.y = breakoutPaddle.y - breakoutBall.r - 1;
    breakoutBall.vx = 0;
    breakoutBall.vy = 0;
    breakoutRunning = false;
  }

  function breakoutReset() {
    breakoutPaddle = { x: 170, y: 288, w: 80, h: 10 };
    breakoutBall = { x: 210, y: 277, r: 7, vx: 0, vy: 0, speed: 4.2 };
    breakoutScore = 0;
    breakoutLives = 3;
    breakoutRunning = false;
    breakoutPaused = false;
    breakoutOver = false;
    breakoutWon = false;
    breakoutKeys = { left: false, right: false };
    breakoutParticles = [];
    breakoutShake = 0;
    breakoutBuildBricks();
    breakoutResetBall();
    breakoutUpdateHud();
    breakoutSetState('Стрелка, мышь или тап - старт');
    if (breakoutPauseBtn) {
      breakoutPauseBtn.textContent = 'Пауза';
    }
    breakoutDraw();
  }

  function breakoutStart() {
    if (breakoutOver || breakoutWon || breakoutRunning) {
      return;
    }
    breakoutRunning = true;
    breakoutPaused = false;
    breakoutBall.vx = breakoutBall.speed * 0.62;
    breakoutBall.vy = -breakoutBall.speed;
    breakoutSetState('Игра');
    if (breakoutPauseBtn) {
      breakoutPauseBtn.textContent = 'Пауза';
    }
  }

  function breakoutTogglePause() {
    if (breakoutOver || breakoutWon) {
      breakoutReset();
      breakoutStart();
      return;
    }
    if (breakoutRunning) {
      breakoutPaused = !breakoutPaused;
      breakoutSetState(breakoutPaused ? 'Пауза' : 'Игра');
      if (breakoutPauseBtn) {
        breakoutPauseBtn.textContent = breakoutPaused ? 'Продолжить' : 'Пауза';
      }
      breakoutLast = performance.now();
    } else {
      breakoutStart();
    }
  }

  function breakoutRestart() {
    breakoutReset();
    breakoutStart();
    breakoutCanvas?.focus();
  }

  function breakoutLoseLife() {
    breakoutLives -= 1;
    breakoutUpdateHud();
    if (breakoutLives <= 0) {
      breakoutOver = true;
      breakoutRunning = false;
      breakoutSetState('Игра окончена. Enter - заново');
      return;
    }
    breakoutResetBall();
    breakoutSetState('Ещё попытка: стрелка, мышь или тап');
  }

  function breakoutBurst(x, y, color) {
    for (let index = 0; index < 10; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.2 + Math.random() * 2.8;
      breakoutParticles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        life: 18 + Math.random() * 16,
        maxLife: 34,
        size: 1.5 + Math.random() * 2.6,
        color,
      });
    }
  }

  function breakoutSetPaddleFromClient(clientX) {    if (!breakoutCanvas || !breakoutPaddle) {
      return;
    }
    const rect = breakoutCanvas.getBoundingClientRect();
    const x = (clientX - rect.left) * (breakoutCanvas.width / rect.width);
    breakoutPaddle.x = clamp(x - breakoutPaddle.w / 2, 0, breakoutCanvas.width - breakoutPaddle.w);
    if (!breakoutRunning) {
      breakoutBall.x = breakoutPaddle.x + breakoutPaddle.w / 2;
      breakoutBall.y = breakoutPaddle.y - breakoutBall.r - 1;
    }
  }

  function breakoutUpdate(dt) {
    const width = breakoutCanvas.width;
    const height = breakoutCanvas.height;
    const paddleSpeed = 7 * dt;
    if (breakoutKeys.left) {
      breakoutPaddle.x = clamp(breakoutPaddle.x - paddleSpeed, 0, width - breakoutPaddle.w);
    }
    if (breakoutKeys.right) {
      breakoutPaddle.x = clamp(breakoutPaddle.x + paddleSpeed, 0, width - breakoutPaddle.w);
    }

    if (!breakoutRunning || breakoutPaused) {
      if (!breakoutRunning) {
        breakoutBall.x = breakoutPaddle.x + breakoutPaddle.w / 2;
        breakoutBall.y = breakoutPaddle.y - breakoutBall.r - 1;
      }
      return;
    }

    const previousX = breakoutBall.x;
    const previousY = breakoutBall.y;
    breakoutBall.x += breakoutBall.vx * dt;
    breakoutBall.y += breakoutBall.vy * dt;

    if (breakoutBall.x - breakoutBall.r < 0) {
      breakoutBall.x = breakoutBall.r;
      breakoutBall.vx = Math.abs(breakoutBall.vx);
    } else if (breakoutBall.x + breakoutBall.r > width) {
      breakoutBall.x = width - breakoutBall.r;
      breakoutBall.vx = -Math.abs(breakoutBall.vx);
    }
    if (breakoutBall.y - breakoutBall.r < 0) {
      breakoutBall.y = breakoutBall.r;
      breakoutBall.vy = Math.abs(breakoutBall.vy);
    }

    const paddleCenter = breakoutPaddle.x + breakoutPaddle.w / 2;
    if (
      breakoutBall.vy > 0
      && breakoutBall.y + breakoutBall.r >= breakoutPaddle.y
      && breakoutBall.y - breakoutBall.r <= breakoutPaddle.y + breakoutPaddle.h
      && breakoutBall.x >= breakoutPaddle.x - breakoutBall.r
      && breakoutBall.x <= breakoutPaddle.x + breakoutPaddle.w + breakoutBall.r
    ) {
      const hit = clamp((breakoutBall.x - paddleCenter) / (breakoutPaddle.w / 2), -1, 1);
      breakoutBall.y = breakoutPaddle.y - breakoutBall.r;
      breakoutBall.vx = hit * breakoutBall.speed * 0.9;
      breakoutBall.vy = -Math.sqrt(Math.max(0.6, 1 - hit * hit)) * breakoutBall.speed;
      breakoutBall.speed = Math.min(6.4, breakoutBall.speed + 0.05);
      breakoutBurst(breakoutBall.x, breakoutPaddle.y, '#5edcff');
      breakoutShake = Math.min(4, breakoutShake + 1.4);
    }

    for (const brick of breakoutBricks) {
      if (!brick.alive) {
        continue;
      }
      if (
        breakoutBall.x + breakoutBall.r > brick.x
        && breakoutBall.x - breakoutBall.r < brick.x + brick.w
        && breakoutBall.y + breakoutBall.r > brick.y
        && breakoutBall.y - breakoutBall.r < brick.y + brick.h
      ) {
        brick.alive = false;
        breakoutScore += 10;
        breakoutUpdateHud();
        breakoutBurst(brick.x + brick.w / 2, brick.y + brick.h / 2, brick.color);
        breakoutShake = Math.min(6, breakoutShake + 2.2);
        const wasOutsideX = previousX + breakoutBall.r <= brick.x || previousX - breakoutBall.r >= brick.x + brick.w;
        if (wasOutsideX) {
          breakoutBall.vx = -breakoutBall.vx;
        } else {
          breakoutBall.vy = -breakoutBall.vy;
        }
        break;
      }
    }

    breakoutParticles = breakoutParticles.filter((particle) => {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 0.16 * dt;
      particle.life -= dt;
      return particle.life > 0;
    });
    breakoutShake = Math.max(0, breakoutShake - 0.28 * dt);

    if (breakoutBricks.every((brick) => !brick.alive)) {
      breakoutWon = true;
      breakoutRunning = false;
      breakoutSetState('Уровень пройден! Enter - заново');
      return;
    }

    if (breakoutBall.y - breakoutBall.r > height) {
      breakoutLoseLife();
    }
  }

  function breakoutDraw() {
    if (!breakoutCtx || !breakoutCanvas) {
      return;
    }
    const ctx = breakoutCtx;
    const width = breakoutCanvas.width;
    const height = breakoutCanvas.height;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#04101f';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(94, 220, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 30; x < width; x += 30) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 30; y < height; y += 30) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    ctx.save();
    if (breakoutShake > 0.1) {
      ctx.translate((Math.random() - 0.5) * breakoutShake, (Math.random() - 0.5) * breakoutShake);
    }

    for (const brick of breakoutBricks) {
      if (!brick.alive) {
        continue;
      }
      ctx.fillStyle = brick.color;
      ctx.shadowColor = brick.color;
      ctx.shadowBlur = 8;
      drawRoundRect(ctx, brick.x, brick.y, brick.w, brick.h, 5);
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    ctx.fillStyle = '#5edcff';
    ctx.shadowColor = 'rgba(94, 220, 255, 0.7)';
    ctx.shadowBlur = 12;
    drawRoundRect(ctx, breakoutPaddle.x, breakoutPaddle.y, breakoutPaddle.w, breakoutPaddle.h, 7);
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ffd45e';
    ctx.shadowColor = 'rgba(255, 212, 94, 0.8)';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(breakoutBall.x, breakoutBall.y, breakoutBall.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    for (const particle of breakoutParticles) {
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    if (breakoutPaused || breakoutOver || breakoutWon) {
      ctx.fillStyle = 'rgba(2, 8, 18, 0.68)';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#eaf6ff';
      ctx.font = '600 22px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = breakoutOver ? 'Игра окончена' : breakoutWon ? 'Уровень пройден' : 'Пауза';
      ctx.fillText(label, width / 2, height / 2);
    }
  }

  function breakoutLoop(now) {
    if (!breakoutDialog?.open) {
      breakoutRaf = 0;
      return;
    }
    const dt = clamp((now - breakoutLast) / 16.6667, 0.2, 2.4);
    breakoutLast = now;
    if (breakoutRunning && !breakoutPaused && !breakoutOver) {
      breakoutUpdate(dt);
    } else if (!breakoutRunning && breakoutBall && breakoutPaddle) {
      breakoutBall.x = breakoutPaddle.x + breakoutPaddle.w / 2;
      breakoutBall.y = breakoutPaddle.y - breakoutBall.r - 1;
    }
    breakoutDraw();
    breakoutRaf = requestAnimationFrame(breakoutLoop);
  }

  function openBreakout() {
    if (!breakoutDialog) {
      return;
    }
    openGame(breakoutDialog);
    breakoutReset();
    breakoutLast = performance.now();
    if (!breakoutRaf) {
      breakoutRaf = requestAnimationFrame(breakoutLoop);
    }
    window.setTimeout(() => breakoutCanvas?.focus(), 80);
  }

  function closeBreakout() {
    breakoutRunning = false;
    breakoutKeys = { left: false, right: false };
    if (breakoutRaf) {
      cancelAnimationFrame(breakoutRaf);
      breakoutRaf = 0;
    }
    closeGame(breakoutDialog);
  }

  breakoutRestartBtn?.addEventListener('click', breakoutRestart);
  breakoutPauseBtn?.addEventListener('click', breakoutTogglePause);
  $('[data-breakout-close]', breakoutDialog)?.addEventListener('click', closeBreakout);
  onDialogClose(breakoutDialog, () => {
    breakoutKeys = { left: false, right: false };
    if (breakoutRaf) {
      cancelAnimationFrame(breakoutRaf);
      breakoutRaf = 0;
    }
  });

  breakoutDialog?.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'arrowleft' || key === 'a') {
      event.preventDefault();
      breakoutKeys.left = true;
      if (!breakoutRunning && !breakoutOver && !breakoutWon) {
        breakoutStart();
      }
    } else if (key === 'arrowright' || key === 'd') {
      event.preventDefault();
      breakoutKeys.right = true;
      if (!breakoutRunning && !breakoutOver && !breakoutWon) {
        breakoutStart();
      }
    } else if (event.key === ' ') {
      event.preventDefault();
      if (breakoutOver || breakoutWon) {
        breakoutRestart();
      } else if (!breakoutRunning) {
        breakoutStart();
      } else {
        breakoutTogglePause();
      }
    } else if (key === 'p') {
      event.preventDefault();
      breakoutTogglePause();
    } else if (event.key === 'Enter' && (breakoutOver || breakoutWon)) {
      event.preventDefault();
      breakoutRestart();
    }
  });

  breakoutDialog?.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'arrowleft' || key === 'a') {
      breakoutKeys.left = false;
    } else if (key === 'arrowright' || key === 'd') {
      breakoutKeys.right = false;
    }
  });

  breakoutCanvas?.addEventListener('pointermove', (event) => {
    breakoutSetPaddleFromClient(event.clientX);
  });

  breakoutCanvas?.addEventListener('pointerdown', (event) => {
    breakoutSetPaddleFromClient(event.clientX);
    if (breakoutOver || breakoutWon) {
      return;
    }
    if (!breakoutRunning) {
      breakoutStart();
    }
  });

  /* ------------------------------------------------------------------ */
  /* Пинг-понг                                                           */
  /* ------------------------------------------------------------------ */

  const pongDialog = $('#pongModal');
  const pongCanvas = $('#pongCanvas');
  const pongCtx = pongCanvas ? pongCanvas.getContext('2d') : null;
  const pongScoreEl = $('#pongScore');
  const pongRivalEl = $('#pongRival');
  const pongStateEl = $('#pongState');
  const pongPauseBtn = $('#pongPause');
  const pongRestartBtn = $('#pongRestart');

  const PONG_PADDLE_W = 10;
  const PONG_PADDLE_H = 70;
  const PONG_MARGIN = 18;
  const PONG_BALL_R = 7;
  const PONG_TARGET = 7;

  let pongPlayerY = 0;
  let pongRivalY = 0;
  let pongBallX = 0;
  let pongBallY = 0;
  let pongBallVX = 0;
  let pongBallVY = 0;
  let pongPlayerScore = 0;
  let pongRivalScore = 0;
  let pongRunning = false;
  let pongPaused = false;
  let pongOver = false;
  let pongRaf = 0;
  let pongLast = 0;
  let pongKeys = { up: false, down: false };
  let pongTouch = { up: false, down: false };

  function pongSetState(text) {
    if (pongStateEl) {
      pongStateEl.textContent = text;
    }
  }

  function pongUpdateHud() {
    if (pongScoreEl) {
      pongScoreEl.textContent = String(pongPlayerScore);
    }
    if (pongRivalEl) {
      pongRivalEl.textContent = String(pongRivalScore);
    }
  }

  function pongCenter() {
    if (!pongCanvas) {
      return;
    }
    pongPlayerY = (pongCanvas.height - PONG_PADDLE_H) / 2;
    pongRivalY = (pongCanvas.height - PONG_PADDLE_H) / 2;
    pongBallX = pongCanvas.width / 2;
    pongBallY = pongCanvas.height / 2;
    pongBallVX = 0;
    pongBallVY = 0;
  }

  function pongReset() {
    pongPlayerScore = 0;
    pongRivalScore = 0;
    pongRunning = false;
    pongPaused = false;
    pongOver = false;
    pongKeys = { up: false, down: false };
    pongTouch = { up: false, down: false };
    pongCenter();
    pongUpdateHud();
    pongSetState('W/S, стрелки или кнопки - старт');
    if (pongPauseBtn) {
      pongPauseBtn.textContent = 'Пауза';
    }
    pongDraw();
  }

  function pongServe(direction) {
    if (!pongCanvas) {
      return;
    }
    pongBallX = pongCanvas.width / 2;
    pongBallY = pongCanvas.height / 2;
    const angle = Math.random() * 0.5 - 0.25;
    const speed = 4.6;
    pongBallVX = (direction || (Math.random() < 0.5 ? -1 : 1)) * speed * Math.cos(angle);
    pongBallVY = speed * Math.sin(angle);
    pongRunning = true;
    pongPaused = false;
    pongSetState('Игра');
    if (pongPauseBtn) {
      pongPauseBtn.textContent = 'Пауза';
    }
  }

  function pongStart() {
    if (pongOver) {
      return;
    }
    if (pongRunning) {
      pongTogglePause();
      return;
    }
    pongServe(Math.random() < 0.5 ? -1 : 1);
  }

  function pongTogglePause() {
    if (pongOver) {
      return;
    }
    if (!pongRunning) {
      pongServe(Math.random() < 0.5 ? -1 : 1);
      return;
    }
    pongPaused = !pongPaused;
    pongSetState(pongPaused ? 'Пауза' : 'Игра');
    if (pongPauseBtn) {
      pongPauseBtn.textContent = pongPaused ? 'Продолжить' : 'Пауза';
    }
    pongLast = performance.now();
  }

  function pongRestart() {
    pongReset();
    pongServe(Math.random() < 0.5 ? -1 : 1);
    pongCanvas?.focus();
  }

  function pongPoint(playerScored) {
    if (playerScored) {
      pongPlayerScore += 1;
    } else {
      pongRivalScore += 1;
    }
    pongUpdateHud();
    if (pongPlayerScore >= PONG_TARGET || pongRivalScore >= PONG_TARGET) {
      pongOver = true;
      pongRunning = false;
      pongPaused = false;
      pongSetState(pongPlayerScore >= PONG_TARGET ? 'Вы победили! Enter - заново' : 'Соперник победил. Enter - заново');
      return;
    }
    pongRunning = false;
    pongPaused = false;
    pongCenter();
    pongSetState(playerScored ? 'Очко! Пробел или тап - подача' : 'Пропустили. Пробел или тап - подача');
    if (pongPauseBtn) {
      pongPauseBtn.textContent = 'Пауза';
    }
  }

  function pongUpdate(dt) {
    if (!pongCanvas) {
      return;
    }
    const width = pongCanvas.width;
    const height = pongCanvas.height;
    const paddleSpeed = 6 * dt;
    if (pongKeys.up || pongTouch.up) {
      pongPlayerY -= paddleSpeed;
    }
    if (pongKeys.down || pongTouch.down) {
      pongPlayerY += paddleSpeed;
    }
    pongPlayerY = clamp(pongPlayerY, 0, height - PONG_PADDLE_H);

    if (!pongRunning || pongPaused) {
      return;
    }

    const rivalCenter = pongRivalY + PONG_PADDLE_H / 2;
    const aiSpeed = 3.4 * dt;
    if (pongBallVX > 0) {
      if (rivalCenter < pongBallY - 6) {
        pongRivalY += aiSpeed;
      } else if (rivalCenter > pongBallY + 6) {
        pongRivalY -= aiSpeed;
      }
    } else {
      const center = (height - PONG_PADDLE_H) / 2;
      if (Math.abs(pongRivalY - center) > 2) {
        pongRivalY += Math.sign(center - pongRivalY) * aiSpeed * 0.35;
      }
    }
    pongRivalY = clamp(pongRivalY, 0, height - PONG_PADDLE_H);

    const prevX = pongBallX;
    pongBallX += pongBallVX * dt;
    pongBallY += pongBallVY * dt;

    if (pongBallY < PONG_BALL_R) {
      pongBallY = PONG_BALL_R;
      pongBallVY = Math.abs(pongBallVY);
    } else if (pongBallY > height - PONG_BALL_R) {
      pongBallY = height - PONG_BALL_R;
      pongBallVY = -Math.abs(pongBallVY);
    }

    const leftFace = PONG_MARGIN + PONG_PADDLE_W;
    const rightFace = width - PONG_MARGIN - PONG_PADDLE_W;

    if (
      pongBallVX < 0 &&
      pongBallX - PONG_BALL_R <= leftFace &&
      pongBallX >= PONG_MARGIN - 10 &&
      prevX - PONG_BALL_R >= leftFace - 8 &&
      pongBallY + PONG_BALL_R >= pongPlayerY &&
      pongBallY - PONG_BALL_R <= pongPlayerY + PONG_PADDLE_H
    ) {
      const speed = Math.min(Math.hypot(pongBallVX, pongBallVY) * 1.035, 9.2);
      const offset = clamp((pongBallY - (pongPlayerY + PONG_PADDLE_H / 2)) / (PONG_PADDLE_H / 2), -1, 1);
      const angle = offset * 0.9;
      pongBallX = leftFace + PONG_BALL_R;
      pongBallVX = Math.cos(angle) * speed;
      pongBallVY = Math.sin(angle) * speed;
    }

    if (
      pongBallVX > 0 &&
      pongBallX + PONG_BALL_R >= rightFace &&
      pongBallX <= width - PONG_MARGIN + 10 &&
      prevX + PONG_BALL_R <= rightFace + 8 &&
      pongBallY + PONG_BALL_R >= pongRivalY &&
      pongBallY - PONG_BALL_R <= pongRivalY + PONG_PADDLE_H
    ) {
      const speed = Math.min(Math.hypot(pongBallVX, pongBallVY) * 1.02, 9);
      const offset = clamp((pongBallY - (pongRivalY + PONG_PADDLE_H / 2)) / (PONG_PADDLE_H / 2), -1, 1);
      const angle = Math.PI - offset * 0.9;
      pongBallX = rightFace - PONG_BALL_R;
      pongBallVX = -Math.cos(angle) * speed;
      pongBallVY = Math.sin(angle) * speed;
    }

    if (pongBallX < -PONG_BALL_R * 2) {
      pongPoint(false);
    } else if (pongBallX > width + PONG_BALL_R * 2) {
      pongPoint(true);
    }
  }

  function pongDraw() {
    if (!pongCtx || !pongCanvas) {
      return;
    }
    const ctx = pongCtx;
    const width = pongCanvas.width;
    const height = pongCanvas.height;
    ctx.clearRect(0, 0, width, height);

    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#07172c');
    bg.addColorStop(1, '#04101f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.setLineDash([6, 10]);
    ctx.strokeStyle = 'rgba(94, 220, 255, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(width / 2, 10);
    ctx.lineTo(width / 2, height - 10);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = 'rgba(148, 190, 255, 0.09)';
    ctx.font = '600 62px "Golos Text", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(pongPlayerScore), width / 2 - 70, height / 2);
    ctx.fillText(String(pongRivalScore), width / 2 + 70, height / 2);

    ctx.fillStyle = '#5edcff';
    ctx.shadowColor = 'rgba(94, 220, 255, 0.7)';
    ctx.shadowBlur = 12;
    drawRoundRect(ctx, PONG_MARGIN, pongPlayerY, PONG_PADDLE_W, PONG_PADDLE_H, 5);
    ctx.fill();

    ctx.fillStyle = '#b18cff';
    ctx.shadowColor = 'rgba(177, 140, 255, 0.65)';
    drawRoundRect(ctx, width - PONG_MARGIN - PONG_PADDLE_W, pongRivalY, PONG_PADDLE_W, PONG_PADDLE_H, 5);
    ctx.fill();

    ctx.fillStyle = '#ffd45e';
    ctx.shadowColor = 'rgba(255, 212, 94, 0.85)';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(pongBallX, pongBallY, PONG_BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    if (pongPaused || pongOver) {
      ctx.fillStyle = 'rgba(2, 8, 18, 0.62)';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#eaf6ff';
      ctx.font = '600 20px "Golos Text", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = pongOver
        ? (pongPlayerScore >= PONG_TARGET ? 'Вы победили' : 'Соперник победил')
        : 'Пауза';
      ctx.fillText(label, width / 2, height / 2);
    }
  }

  function pongLoop(now) {
    if (!pongDialog?.open) {
      pongRaf = 0;
      return;
    }
    const dt = clamp((now - pongLast) / 16.6667, 0.2, 2.4);
    pongLast = now;
    pongUpdate(dt);
    pongDraw();
    pongRaf = requestAnimationFrame(pongLoop);
  }

  function openPong() {
    if (!pongDialog) {
      return;
    }
    openGame(pongDialog);
    pongReset();
    pongLast = performance.now();
    if (!pongRaf) {
      pongRaf = requestAnimationFrame(pongLoop);
    }
    window.setTimeout(() => pongCanvas?.focus(), 80);
  }

  function closePong() {
    pongRunning = false;
    pongKeys = { up: false, down: false };
    pongTouch = { up: false, down: false };
    if (pongRaf) {
      cancelAnimationFrame(pongRaf);
      pongRaf = 0;
    }
    closeGame(pongDialog);
  }

  function pongSetPaddleFromClient(clientY) {
    if (!pongCanvas) {
      return;
    }
    const rect = pongCanvas.getBoundingClientRect();
    const y = (clientY - rect.top) * (pongCanvas.height / rect.height);
    pongPlayerY = clamp(y - PONG_PADDLE_H / 2, 0, pongCanvas.height - PONG_PADDLE_H);
  }

  pongRestartBtn?.addEventListener('click', pongRestart);
  pongPauseBtn?.addEventListener('click', pongTogglePause);
  $('[data-pong-close]', pongDialog)?.addEventListener('click', closePong);
  onDialogClose(pongDialog, () => {
    pongRunning = false;
    pongKeys = { up: false, down: false };
    pongTouch = { up: false, down: false };
    if (pongRaf) {
      cancelAnimationFrame(pongRaf);
      pongRaf = 0;
    }
  });

  pongDialog?.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'arrowup' || key === 'w') {
      event.preventDefault();
      pongKeys.up = true;
      if (!pongRunning && !pongOver) {
        pongServe(Math.random() < 0.5 ? -1 : 1);
      }
    } else if (key === 'arrowdown' || key === 's') {
      event.preventDefault();
      pongKeys.down = true;
      if (!pongRunning && !pongOver) {
        pongServe(Math.random() < 0.5 ? -1 : 1);
      }
    } else if (event.key === ' ') {
      event.preventDefault();
      if (pongOver) {
        pongRestart();
      } else if (!pongRunning) {
        pongServe(Math.random() < 0.5 ? -1 : 1);
      } else {
        pongTogglePause();
      }
    } else if (key === 'p') {
      event.preventDefault();
      pongTogglePause();
    } else if (event.key === 'Enter' && pongOver) {
      event.preventDefault();
      pongRestart();
    }
  });

  pongDialog?.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'arrowup' || key === 'w') {
      pongKeys.up = false;
    } else if (key === 'arrowdown' || key === 's') {
      pongKeys.down = false;
    }
  });

  pongCanvas?.addEventListener('pointermove', (event) => {
    pongSetPaddleFromClient(event.clientY);
  });

  pongCanvas?.addEventListener('pointerdown', (event) => {
    pongSetPaddleFromClient(event.clientY);
    if (pongOver) {
      return;
    }
    if (!pongRunning) {
      pongServe(Math.random() < 0.5 ? -1 : 1);
    }
  });

  const pongTouchButtons = $$('[data-pong-dir]', pongDialog);
  pongTouchButtons.forEach((button) => {
    const dir = button.getAttribute('data-pong-dir');
    const press = (event) => {
      event.preventDefault();
      if (dir === 'up') {
        pongTouch.up = true;
      } else {
        pongTouch.down = true;
      }
      if (!pongRunning && !pongOver) {
        pongServe(Math.random() < 0.5 ? -1 : 1);
      }
    };
    const release = () => {
      if (dir === 'up') {
        pongTouch.up = false;
      } else {
        pongTouch.down = false;
      }
    };
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('pointerleave', release);
  });

  /* ------------------------------------------------------------------ */
  /* Флаппи                                                              */
  /* ------------------------------------------------------------------ */

  const flappyDialog = $('#flappyModal');
  const flappyCanvas = $('#flappyCanvas');
  const flappyCtx = flappyCanvas ? flappyCanvas.getContext('2d') : null;
  const flappyScoreEl = $('#flappyScore');
  const flappyBestEl = $('#flappyBest');
  const flappyStateEl = $('#flappyState');
  const flappyPauseBtn = $('#flappyPause');
  const flappyRestartBtn = $('#flappyRestart');

  const FLAPPY_GAP = 134;
  const FLAPPY_PIPE_W = 54;
  const FLAPPY_GROUND = 30;
  const FLAPPY_GRAVITY = 0.42;
  const FLAPPY_FLAP = -6.6;
  const FLAPPY_SPEED = 2.35;
  const FLAPPY_BIRD_R = 10;
  const FLAPPY_BIRD_X = 92;

  let flappyBirdY = 0;
  let flappyBirdVY = 0;
  let flappyPipes = [];
  let flappyScore = 0;
  let flappyBest = 0;
  let flappyRunning = false;
  let flappyPaused = false;
  let flappyOver = false;
  let flappyRaf = 0;
  let flappyLast = 0;
  let flappyWing = 0;

  try {
    flappyBest = Number(window.localStorage.getItem('minox:flappy')) || 0;
  } catch (error) {
    flappyBest = 0;
  }

  function flappySetState(text) {
    if (flappyStateEl) {
      flappyStateEl.textContent = text;
    }
  }

  function flappyUpdateHud() {
    if (flappyScoreEl) {
      flappyScoreEl.textContent = String(flappyScore);
    }
    if (flappyBestEl) {
      flappyBestEl.textContent = String(flappyBest);
    }
  }

  function flappySpawnPipe(x) {
    if (!flappyCanvas) {
      return;
    }
    const minTop = 60;
    const maxTop = flappyCanvas.height - FLAPPY_GROUND - FLAPPY_GAP - 60;
    const gapY = minTop + Math.random() * Math.max(1, maxTop - minTop);
    flappyPipes.push({ x, gapY, scored: false });
  }

  function flappyReset() {
    if (!flappyCanvas) {
      return;
    }
    flappyBirdY = flappyCanvas.height * 0.42;
    flappyBirdVY = 0;
    flappyPipes = [];
    flappyScore = 0;
    flappyRunning = false;
    flappyPaused = false;
    flappyOver = false;
    flappyWing = 0;
    flappyUpdateHud();
    flappySetState('Пробел, клик или тап - старт');
    if (flappyPauseBtn) {
      flappyPauseBtn.textContent = 'Пауза';
    }
    flappyDraw();
  }

  function flappyFlap() {
    if (!flappyCanvas) {
      return;
    }
    if (flappyOver) {
      flappyRestart();
      return;
    }
    if (!flappyRunning) {
      flappyRunning = true;
      flappyPaused = false;
      flappyBirdVY = FLAPPY_FLAP;
      flappySpawnPipe(flappyCanvas.width + 30);
      flappySpawnPipe(flappyCanvas.width + 230);
      flappySetState('Игра');
      if (flappyPauseBtn) {
        flappyPauseBtn.textContent = 'Пауза';
      }
      return;
    }
    if (flappyPaused) {
      return;
    }
    flappyBirdVY = FLAPPY_FLAP;
    flappyWing = 1;
  }

  function flappyTogglePause() {
    if (!flappyRunning || flappyOver) {
      if (!flappyRunning && !flappyOver) {
        flappyFlap();
      }
      return;
    }
    flappyPaused = !flappyPaused;
    flappySetState(flappyPaused ? 'Пауза' : 'Игра');
    if (flappyPauseBtn) {
      flappyPauseBtn.textContent = flappyPaused ? 'Продолжить' : 'Пауза';
    }
    flappyLast = performance.now();
  }

  function flappyRestart() {
    flappyReset();
    flappyFlap();
    flappyCanvas?.focus();
  }

  function flappyEnd() {
    flappyOver = true;
    flappyRunning = false;
    flappyPaused = false;
    if (flappyScore > flappyBest) {
      flappyBest = flappyScore;
      try {
        window.localStorage.setItem('minox:flappy', String(flappyBest));
      } catch (error) {
        /* storage может быть недоступен */
      }
    }
    flappyUpdateHud();
    flappySetState('Игра окончена. Пробел или Enter - заново');
    if (flappyPauseBtn) {
      flappyPauseBtn.textContent = 'Пауза';
    }
  }

  function flappyUpdate(dt) {
    if (!flappyCanvas) {
      return;
    }
    const width = flappyCanvas.width;
    const height = flappyCanvas.height;
    if (flappyWing > 0) {
      flappyWing = Math.max(0, flappyWing - 0.08 * dt);
    }
    if (!flappyRunning || flappyPaused || flappyOver) {
      return;
    }

    flappyBirdVY += FLAPPY_GRAVITY * dt;
    flappyBirdY += flappyBirdVY * dt;

    if (flappyBirdY - FLAPPY_BIRD_R < 0) {
      flappyBirdY = FLAPPY_BIRD_R;
      flappyBirdVY = 0;
    }

    for (const pipe of flappyPipes) {
      pipe.x -= FLAPPY_SPEED * dt;
    }
    flappyPipes = flappyPipes.filter((pipe) => pipe.x + FLAPPY_PIPE_W > -10);

    const lastPipe = flappyPipes[flappyPipes.length - 1];
    if (!lastPipe || lastPipe.x < width - 200) {
      flappySpawnPipe(width + 30);
    }

    for (const pipe of flappyPipes) {
      if (!pipe.scored && pipe.x + FLAPPY_PIPE_W < FLAPPY_BIRD_X - FLAPPY_BIRD_R) {
        pipe.scored = true;
        flappyScore += 1;
        flappyUpdateHud();
      }
      const withinX = FLAPPY_BIRD_X + FLAPPY_BIRD_R > pipe.x && FLAPPY_BIRD_X - FLAPPY_BIRD_R < pipe.x + FLAPPY_PIPE_W;
      if (withinX && (flappyBirdY - FLAPPY_BIRD_R < pipe.gapY || flappyBirdY + FLAPPY_BIRD_R > pipe.gapY + FLAPPY_GAP)) {
        flappyEnd();
        return;
      }
    }

    if (flappyBirdY + FLAPPY_BIRD_R > height - FLAPPY_GROUND) {
      flappyBirdY = height - FLAPPY_GROUND - FLAPPY_BIRD_R;
      flappyEnd();
    }
  }

  function flappyDraw() {
    if (!flappyCtx || !flappyCanvas) {
      return;
    }
    const ctx = flappyCtx;
    const width = flappyCanvas.width;
    const height = flappyCanvas.height;
    ctx.clearRect(0, 0, width, height);

    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#0b2444');
    sky.addColorStop(0.65, '#07182f');
    sky.addColorStop(1, '#04101f');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(238, 248, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(width - 58, 62, 22, 0, Math.PI * 2);
    ctx.fill();

    for (const pipe of flappyPipes) {
      const topH = pipe.gapY;
      const bottomY = pipe.gapY + FLAPPY_GAP;
      const pipeGradient = ctx.createLinearGradient(pipe.x, 0, pipe.x + FLAPPY_PIPE_W, 0);
      pipeGradient.addColorStop(0, 'rgba(58, 150, 205, 0.55)');
      pipeGradient.addColorStop(0.5, 'rgba(94, 220, 255, 0.75)');
      pipeGradient.addColorStop(1, 'rgba(58, 150, 205, 0.55)');
      ctx.fillStyle = pipeGradient;
      ctx.strokeStyle = 'rgba(150, 235, 255, 0.55)';
      ctx.lineWidth = 1.5;
      drawRoundRect(ctx, pipe.x, 0, FLAPPY_PIPE_W, topH, 7);
      ctx.fill();
      ctx.stroke();
      drawRoundRect(ctx, pipe.x, bottomY, FLAPPY_PIPE_W, height - bottomY - FLAPPY_GROUND, 7);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = '#0a1a30';
    ctx.fillRect(0, height - FLAPPY_GROUND, width, FLAPPY_GROUND);
    ctx.fillStyle = 'rgba(94, 220, 255, 0.28)';
    ctx.fillRect(0, height - FLAPPY_GROUND, width, 2);

    const wingLift = flappyWing > 0 ? -3 : 2;
    ctx.save();
    ctx.translate(FLAPPY_BIRD_X, flappyBirdY);
    ctx.fillStyle = '#ffd45e';
    ctx.shadowColor = 'rgba(255, 212, 94, 0.8)';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.ellipse(0, 0, FLAPPY_BIRD_R + 2, FLAPPY_BIRD_R, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffb454';
    ctx.beginPath();
    ctx.ellipse(-4, wingLift, 6, 4, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0a1a30';
    ctx.beginPath();
    ctx.arc(4, -3, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff8a3d';
    ctx.beginPath();
    ctx.moveTo(FLAPPY_BIRD_R, 0);
    ctx.lineTo(FLAPPY_BIRD_R + 7, 2.5);
    ctx.lineTo(FLAPPY_BIRD_R, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(234, 246, 255, 0.9)';
    ctx.font = '600 28px "Golos Text", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(String(flappyScore), width / 2, 16);

    if (flappyPaused || flappyOver) {
      ctx.fillStyle = 'rgba(2, 8, 18, 0.6)';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#eaf6ff';
      ctx.font = '600 20px "Golos Text", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(flappyOver ? 'Игра окончена' : 'Пауза', width / 2, height / 2);
    }
  }

  function flappyLoop(now) {
    if (!flappyDialog?.open) {
      flappyRaf = 0;
      return;
    }
    const dt = clamp((now - flappyLast) / 16.6667, 0.2, 2.2);
    flappyLast = now;
    flappyUpdate(dt);
    flappyDraw();
    flappyRaf = requestAnimationFrame(flappyLoop);
  }

  function openFlappy() {
    if (!flappyDialog) {
      return;
    }
    openGame(flappyDialog);
    flappyReset();
    flappyLast = performance.now();
    if (!flappyRaf) {
      flappyRaf = requestAnimationFrame(flappyLoop);
    }
    window.setTimeout(() => flappyCanvas?.focus(), 80);
  }

  function closeFlappy() {
    flappyRunning = false;
    if (flappyRaf) {
      cancelAnimationFrame(flappyRaf);
      flappyRaf = 0;
    }
    closeGame(flappyDialog);
  }

  flappyRestartBtn?.addEventListener('click', flappyRestart);
  flappyPauseBtn?.addEventListener('click', flappyTogglePause);
  $('[data-flappy-close]', flappyDialog)?.addEventListener('click', closeFlappy);
  $('[data-flappy-flap]', flappyDialog)?.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    flappyFlap();
  });
  onDialogClose(flappyDialog, () => {
    flappyRunning = false;
    if (flappyRaf) {
      cancelAnimationFrame(flappyRaf);
      flappyRaf = 0;
    }
  });

  flappyCanvas?.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    flappyFlap();
  });

  flappyDialog?.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (event.key === ' ' || key === 'arrowup' || key === 'w') {
      event.preventDefault();
      flappyFlap();
    } else if (key === 'p') {
      event.preventDefault();
      flappyTogglePause();
    } else if (event.key === 'Enter' && flappyOver) {
      event.preventDefault();
      flappyRestart();
    }
  });

  /* ------------------------------------------------------------------ */
  /* Регистрация игр                                                     */
  /* ------------------------------------------------------------------ */

  const games = {
    tetris: openTetris,
    '2048': open2048,
    breakout: openBreakout,
    pong: openPong,
    flappy: openFlappy,
  };

  window.MinoxGames = {
    has: (name) => Object.prototype.hasOwnProperty.call(games, name),
    open: (name) => {
      const open = games[name];
      if (open) {
        open();
      }
    },
  };
})();
