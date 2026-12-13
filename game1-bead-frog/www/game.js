(function () {
  var STORAGE_KEY = 'bead_frog_album_v1';

  var canvas = document.getElementById('gameCanvas');
  var ctx = canvas.getContext('2d');
  var stageEl = document.getElementById('canvas-stage');

  // HUD & Modal DOM Elements
  var elLevelBadge = document.getElementById('level-badge');
  var elLevelSub = document.getElementById('level-subtitle');
  var elAlbumCount = document.getElementById('album-count');
  var elProgressFill = document.getElementById('progress-fill');
  var elProgressText = document.getElementById('progress-text');
  var elToast = document.getElementById('toast-msg');

  var modalDeadlock = document.getElementById('modal-deadlock');
  var modalVictory = document.getElementById('modal-victory');
  var modalAlbum = document.getElementById('modal-album');
  var modalAd = document.getElementById('modal-ad');

  var btnAlbum = document.getElementById('btn-album');
  var btnSound = document.getElementById('btn-sound');
  var btnRestart = document.getElementById('btn-restart');
  var btnAdSlot6 = document.getElementById('btn-ad-slot6');
  var btnAdEvict = document.getElementById('btn-ad-evict');
  var btnDeadlockRetry = document.getElementById('btn-deadlock-retry');
  var btnNextLevel = document.getElementById('btn-next-level');
  var btnVictoryAlbum = document.getElementById('btn-victory-album');
  var btnCloseAlbum = document.getElementById('btn-close-album');

  // Game State
  var state = {
    levelIndex: 0,
    rows: 0,
    cols: 0,
    grid: [],
    totalBeads: 0,
    remainingBeads: 0,
    slots: [null, null, null, null, null, null],
    slot6Unlocked: false,
    lanes: [[], [], []],
    laneSlide: [0, 0, 0],
    celebratingFrogs: [],
    evictingFrogs: [],
    particles: [],
    ripples: [],
    confetti: [],
    comboCount: 0,
    comboTimer: 0,
    deadlockTimer: 0,
    deadlockOpen: false,
    victoryPending: false,
    victoryTimer: 0,
    victoryOpen: false,
    adPlaying: false,
    hasTappedOnce: false,
    slotShakeTimer: 0,
    time: 0,
    unlockedIds: loadUnlockedAlbum()
  };

  // Layout cache (in CSS pixels)
  var layout = {
    w: 360,
    h: 580,
    dpr: 1,
    board: { x: 0, y: 0, size: 0, cell: 0, pad: 10 },
    slots: [], // { x, y, r }
    lanes: []  // { x, topY, bottomY, width, frontY, spacingY, frogR }
  };

  var toastTimeout = null;

  function loadUnlockedAlbum() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (e) {}
    return {};
  }

  function saveUnlockedAlbum() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.unlockedIds));
    } catch (e) {}
  }

  function updateAlbumBadge() {
    var count = 0;
    for (var i = 0; i < window.GAME_LEVELS.length; i++) {
      if (state.unlockedIds[window.GAME_LEVELS[i].id]) count++;
    }
    elAlbumCount.textContent = count + '/' + window.GAME_LEVELS.length;
  }

  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.remove('hidden');
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(function () {
      elToast.classList.add('hidden');
    }, 1700);
  }

  // Responsive Canvas Sizing & Geometry
  function resizeCanvas() {
    var rect = stageEl.getBoundingClientRect();
    var w = Math.max(280, rect.width);
    var h = Math.max(420, rect.height);
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    layout.w = w;
    layout.h = h;
    layout.dpr = dpr;

    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    computeLayout();
  }

  function computeLayout() {
    var w = layout.w;
    var h = layout.h;

    // 1. Pegboard Zone (top ~48% of stage)
    var maxBoardH = h * 0.485;
    var maxBoardW = w - 24;
    var boardBoxSize = Math.min(maxBoardW, maxBoardH);
    var cols = state.cols || 13;
    var rows = state.rows || 13;
    var maxDim = Math.max(cols, rows);
    var boardPad = Math.max(9, boardBoxSize * 0.042);
    var cell = (boardBoxSize - boardPad * 2) / maxDim;
    var boardW = cols * cell + boardPad * 2;
    var boardH = rows * cell + boardPad * 2;
    var boardX = (w - boardW) * 0.5;
    var boardY = 6 + (maxBoardH - boardH) * 0.5;

    layout.board = {
      x: boardX,
      y: boardY,
      w: boardW,
      h: boardH,
      cell: cell,
      pad: boardPad
    };

    // Update bead pixel centers
    for (var r = 0; r < state.rows; r++) {
      for (var c = 0; c < state.cols; c++) {
        var b = state.grid[r] && state.grid[r][c];
        if (b) {
          b.x = boardX + boardPad + (c + 0.5) * cell;
          b.y = boardY + boardPad + (r + 0.5) * cell;
        }
      }
    }

    // 2. Working Slots Zone (6 lily-pad slots below board)
    var slotsTop = boardY + boardH + Math.max(10, h * 0.018);
    var slotAreaW = w - 20;
    var slotStep = slotAreaW / 6;
    var slotR = Math.min(slotStep * 0.43, h * 0.046, 27);
    var slotCenterY = slotsTop + slotR + 8;

    layout.slots = [];
    for (var i = 0; i < 6; i++) {
      layout.slots.push({
        x: 10 + slotStep * (i + 0.5),
        y: slotCenterY,
        r: slotR
      });
    }

    // 3. Waiting Lanes Zone (3 vertical queues of numbered Naiwa frogs)
    var lanesTop = slotCenterY + slotR + Math.max(14, h * 0.025);
    var lanesBottom = h - 10;
    var lanesH = Math.max(120, lanesBottom - lanesTop);
    var laneAreaW = w - 28;
    var laneColW = laneAreaW / 3;
    var frogR = Math.min(laneColW * 0.34, lanesH * 0.165, 29);
    var frontY = lanesTop + frogR + 14;
    var availStackH = Math.max(60, lanesBottom - frontY - frogR - 10);
    var spacingY = Math.min(frogR * 1.82, availStackH / 2.85);

    layout.lanes = [];
    for (var l = 0; l < 3; l++) {
      layout.lanes.push({
        x: 14 + laneColW * (l + 0.5),
        topY: lanesTop,
        bottomY: lanesBottom,
        width: laneColW - 10,
        frontY: frontY,
        spacingY: spacingY,
        frogR: frogR
      });
    }
  }

  // Level Loading & Solvable Queue Math
  function startLevel(index) {
    var totalLevels = window.GAME_LEVELS.length;
    state.levelIndex = ((index % totalLevels) + totalLevels) % totalLevels;
    var level = window.GAME_LEVELS[state.levelIndex];

    state.rows = level.grid.length;
    state.cols = level.grid[0].length;
    state.grid = [];
    state.totalBeads = 0;
    state.remainingBeads = 0;
    state.slots = [null, null, null, null, null, null];
    state.slot6Unlocked = false;
    state.laneSlide = [0, 0, 0];
    state.celebratingFrogs = [];
    state.evictingFrogs = [];
    state.particles = [];
    state.ripples = [];
    state.confetti = [];
    state.comboCount = 0;
    state.comboTimer = 0;
    state.deadlockTimer = 0;
    state.deadlockOpen = false;
    state.victoryPending = false;
    state.victoryTimer = 0;
    state.victoryOpen = false;

    modalDeadlock.classList.add('hidden');
    modalVictory.classList.add('hidden');

    for (var r = 0; r < state.rows; r++) {
      var rowArr = [];
      var rowStr = level.grid[r];
      for (var c = 0; c < state.cols; c++) {
        var ch = rowStr[c];
        if (ch !== '.' && window.BEAD_PALETTE[ch]) {
          rowArr.push({
            r: r,
            c: c,
            color: ch,
            reserved: false,
            x: 0,
            y: 0
          });
          state.totalBeads++;
        } else {
          rowArr.push(null);
        }
      }
      state.grid.push(rowArr);
    }

    state.remainingBeads = state.totalBeads;
    state.lanes = generateSolvableLanes(state.grid, state.rows, state.cols, state.levelIndex);

    // Update HUD
    elLevelBadge.textContent = '第 ' + level.levelNum + ' 关';
    elLevelSub.textContent = state.unlockedIds[level.id]
      ? '已收集：' + level.name
      : '线索：' + level.hintTitle;
    updateProgressHUD();
    updateAlbumBadge();
    computeLayout();
  }

  // Exposed bead rule on any grid array: at least 1 of 4 orthogonal neighbors is out-of-bounds or null
  function isCellExposedInGrid(gridArr, rows, cols, r, c) {
    if (!gridArr[r] || !gridArr[r][c]) return false;
    if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) return true;
    if (!gridArr[r - 1][c]) return true;
    if (!gridArr[r + 1][c]) return true;
    if (!gridArr[r][c - 1]) return true;
    if (!gridArr[r][c + 1]) return true;
    return false;
  }

  // Split exact color bead count into frog appetites (~8..17) whose sum strictly equals total
  function splitColorIntoChunks(total, levelIndex) {
    if (total <= 0) return [];
    var singleMax = (levelIndex >= 2) ? 13 : 16;
    if (total <= singleMax) return [total];

    var targetChunk = (levelIndex >= 2) ? 10.5 : 12.5;
    var minChunk = (levelIndex >= 2) ? 7 : 8;
    var numChunks = Math.max(2, Math.round(total / targetChunk));
    while (numChunks > 1 && Math.floor(total / numChunks) < minChunk) {
      numChunks--;
    }

    var base = Math.floor(total / numChunks);
    var rem = total % numChunks;
    var chunks = [];
    for (var i = 0; i < numChunks; i++) {
      chunks.push(base + (i < rem ? 1 : 0));
    }

    // Add gentle natural variation while preserving exact sum & [minChunk..18] bounds
    for (var k = 0; k + 1 < chunks.length; k += 2) {
      var delta = (k % 4 === 0) ? 1 : -1;
      if (
        chunks[k] + delta >= minChunk && chunks[k] + delta <= 18 &&
        chunks[k + 1] - delta >= minChunk && chunks[k + 1] - delta <= 18
      ) {
        chunks[k] += delta;
        chunks[k + 1] -= delta;
      }
    }
    return chunks;
  }

  // Dynamically generates 3 lanes of numbered frogs matching exact board bead counts
  function generateSolvableLanes(realGrid, rows, cols, levelIndex) {
    var lvlIdx = levelIndex || 0;
    var exactCounts = {};
    var simGrid = [];

    for (var r = 0; r < rows; r++) {
      var simRow = [];
      for (var c = 0; c < cols; c++) {
        var cell = realGrid[r][c];
        if (cell) {
          exactCounts[cell.color] = (exactCounts[cell.color] || 0) + 1;
          simRow.push(cell.color);
        } else {
          simRow.push(null);
        }
      }
      simGrid.push(simRow);
    }

    // Simulate outside-in peeling waves so outer colors appear earlier in queues
    var peelHistoryByColor = {};
    var wave = 0;
    var safety = rows * cols + 5;
    while (safety-- > 0) {
      var exposedList = [];
      for (var r2 = 0; r2 < rows; r2++) {
        for (var c2 = 0; c2 < cols; c2++) {
          if (simGrid[r2][c2] && isCellExposedInGrid(simGrid, rows, cols, r2, c2)) {
            exposedList.push({ r: r2, c: c2, color: simGrid[r2][c2] });
          }
        }
      }
      if (exposedList.length === 0) break;
      for (var i = 0; i < exposedList.length; i++) {
        var item = exposedList[i];
        simGrid[item.r][item.c] = null;
        if (!peelHistoryByColor[item.color]) peelHistoryByColor[item.color] = [];
        peelHistoryByColor[item.color].push(wave);
      }
      wave++;
    }

    // Build frog objects per color and assign wave priority
    var allFrogs = [];
    var frogIdSeq = 1;
    var colorKeys = Object.keys(exactCounts);
    // Level 1 is super breezy; Levels 2-4 introduce strategic lane choices
    var jitterSpan = [0.6, 1.5, 2.3, 2.9][Math.min(3, lvlIdx)];

    for (var ci = 0; ci < colorKeys.length; ci++) {
      var colCode = colorKeys[ci];
      var total = exactCounts[colCode];
      var chunks = splitColorIntoChunks(total, lvlIdx);
      var waves = peelHistoryByColor[colCode] || [0];
      var cursor = 0;

      for (var chIdx = 0; chIdx < chunks.length; chIdx++) {
        var amt = chunks[chIdx];
        // Sample average peel wave for this slice of beads
        var midIdx = Math.min(waves.length - 1, cursor + Math.floor(amt * 0.45));
        var waveScore = waves[midIdx] + (Math.random() - 0.5) * jitterSpan;
        cursor += amt;

        allFrogs.push({
          id: frogIdSeq++,
          color: colCode,
          count: amt,
          remainingToTarget: amt,
          waveScore: waveScore,
          phaseOffset: Math.random() * Math.PI * 2,
          badgePop: 0,
          hopping: false,
          hopT: 0,
          hopStartX: 0,
          hopStartY: 0,
          cooldown: 0,
          tongue: null
        });
      }
    }

    // Sort frogs from outer peel waves to inner peel waves
    allFrogs.sort(function (a, b) {
      return a.waveScore - b.waveScore;
    });

    // Distribute across 3 lanes while avoiding stacking identical colors on all 3 fronts
    var lanes = [[], [], []];
    for (var fi = 0; fi < allFrogs.length; fi++) {
      var frog = allFrogs[fi];
      // Pick the shortest lane (preferring a lane whose last frog is a different color)
      var bestLane = 0;
      var bestScore = 999999;
      for (var l = 0; l < 3; l++) {
        var len = lanes[l].length;
        var lastFrog = len > 0 ? lanes[l][len - 1] : null;
        var sameColorPenalty = (lastFrog && lastFrog.color === frog.color) ? 0.65 : 0;
        var score = len + sameColorPenalty + Math.random() * 0.15;
        if (score < bestScore) {
          bestScore = score;
          bestLane = l;
        }
      }
      lanes[bestLane].push(frog);
    }

    // Strict verification check: sum of frog counts per color === exact board beads per color
    var checkSums = {};
    for (var l2 = 0; l2 < 3; l2++) {
      for (var k = 0; k < lanes[l2].length; k++) {
        var f = lanes[l2][k];
        checkSums[f.color] = (checkSums[f.color] || 0) + f.count;
      }
    }
    for (var ck = 0; ck < colorKeys.length; ck++) {
      var code = colorKeys[ck];
      if (checkSums[code] !== exactCounts[code]) {
        console.error('Color math mismatch for', code, checkSums[code], exactCounts[code]);
      }
    }

    return lanes;
  }

  function updateProgressHUD() {
    var cleared = state.totalBeads - state.remainingBeads;
    var pct = state.totalBeads > 0 ? Math.round((cleared / state.totalBeads) * 100) : 0;
    elProgressFill.style.width = pct + '%';
    elProgressText.textContent = '剩余 ' + state.remainingBeads + ' 颗';
  }

  // Find first empty unlocked working slot
  function findFreeSlotIndex() {
    var limit = state.slot6Unlocked ? 6 : 5;
    for (var i = 0; i < limit; i++) {
      if (state.slots[i] === null) return i;
    }
    return -1;
  }

  // Deploy front frog of laneIdx into first available working slot
  function deployLaneFrog(laneIdx) {
    if (state.deadlockOpen || state.victoryOpen || state.adPlaying || state.victoryPending) return;
    var lane = state.lanes[laneIdx];
    if (!lane || lane.length === 0) return;

    window.SoundFX.init();
    var slotIdx = findFreeSlotIndex();
    if (slotIdx === -1) {
      state.slotShakeTimer = 0.32;
      window.SoundFX.playFullWarning();
      showToast(state.slot6Unlocked ? '工作槽位已满啦！' : '槽位已满，可点右侧 📺+1槽 解锁！');
      return;
    }

    state.hasTappedOnce = true;
    var frog = lane.shift();
    state.laneSlide[laneIdx] = 1.0;
    var laneGeom = layout.lanes[laneIdx];

    frog.hopping = true;
    frog.hopT = 0;
    frog.hopStartX = laneGeom.x;
    frog.hopStartY = laneGeom.frontY;
    frog.cooldown = 0;
    frog.tongue = null;

    state.slots[slotIdx] = frog;
    state.deadlockTimer = 0;

    // Tap ripple on lane pad
    state.ripples.push({
      x: laneGeom.x,
      y: laneGeom.frontY,
      r: laneGeom.frogR * 0.5,
      maxR: laneGeom.frogR * 1.45,
      alpha: 0.7,
      color: window.BEAD_PALETTE[frog.color].base
    });

    window.SoundFX.playFrogHop();
  }

  // Nearest exposed & unreserved matching bead for a slot frog
  function findNearestTargetBead(colorCode, fromX, fromY) {
    var best = null;
    var bestDistSq = Infinity;

    for (var r = 0; r < state.rows; r++) {
      for (var c = 0; c < state.cols; c++) {
        var b = state.grid[r][c];
        if (!b || b.reserved || b.color !== colorCode) continue;
        if (!isCellExposedInGrid(state.grid, state.rows, state.cols, r, c)) continue;

        var dx = b.x - fromX;
        var dy = b.y - fromY;
        var d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          best = b;
        }
      }
    }
    return best;
  }

  function hasAnyExposedBeadOfColor(colorCode) {
    for (var r = 0; r < state.rows; r++) {
      for (var c = 0; c < state.cols; c++) {
        var b = state.grid[r][c];
        if (!b || b.reserved || b.color !== colorCode) continue;
        if (isCellExposedInGrid(state.grid, state.rows, state.cols, r, c)) return true;
      }
    }
    return false;
  }

  function spawnBeadPopEffects(bead) {
    var pal = window.BEAD_PALETTE[bead.color];
    for (var i = 0; i < 7; i++) {
      var angle = (Math.PI * 2 * i) / 7 + (Math.random() - 0.5) * 0.5;
      var speed = 55 + Math.random() * 95;
      state.particles.push({
        x: bead.x,
        y: bead.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 25,
        r: 2.5 + Math.random() * 2.8,
        color: i % 2 === 0 ? pal.base : pal.light,
        life: 1.0,
        decay: 2.4 + Math.random() * 0.9,
        star: false
      });
    }
    state.ripples.push({
      x: bead.x,
      y: bead.y,
      r: layout.board.cell * 0.25,
      maxR: layout.board.cell * 0.95,
      alpha: 0.75,
      color: pal.base
    });
  }

  function spawnFrogExitStars(x, y, colorCode) {
    var pal = window.BEAD_PALETTE[colorCode];
    for (var i = 0; i < 10; i++) {
      var angle = (Math.PI * 2 * i) / 10;
      var speed = 70 + Math.random() * 80;
      state.particles.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
        r: 4 + Math.random() * 2.5,
        color: i % 2 === 0 ? '#FACC15' : pal.base,
        life: 1.0,
        decay: 1.8,
        star: true
      });
    }
  }

  function spawnVictoryConfetti() {
    var colors = ['#4ADE80', '#FACC15', '#FB7185', '#38BDF8', '#A855F7', '#EF4444'];
    for (var i = 0; i < 45; i++) {
      state.confetti.push({
        x: layout.w * (0.15 + Math.random() * 0.7),
        y: layout.h * 0.25 + (Math.random() - 0.5) * 80,
        vx: (Math.random() - 0.5) * 210,
        vy: -120 - Math.random() * 170,
        w: 6 + Math.random() * 5,
        h: 4 + Math.random() * 4,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        color: colors[i % colors.length],
        life: 1.5
      });
    }
  }

  // Main Simulation Step
  function update(dt) {
    state.time += dt;

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.comboCount = 0;
    }

    if (state.slotShakeTimer > 0) {
      state.slotShakeTimer = Math.max(0, state.slotShakeTimer - dt);
    }

    for (var ls = 0; ls < 3; ls++) {
      if (state.laneSlide[ls] > 0) {
        state.laneSlide[ls] = Math.max(0, state.laneSlide[ls] - dt / 0.14);
      }
    }

    // Update active working slot frogs
    var maxSlots = state.slot6Unlocked ? 6 : 5;
    var occupiedCount = 0;
    var anyBusyAnimation = false;

    for (var s = 0; s < maxSlots; s++) {
      var frog = state.slots[s];
      if (!frog) continue;
      occupiedCount++;

      var slotPos = layout.slots[s];
      if (frog.badgePop > 0) {
        frog.badgePop = Math.max(0, frog.badgePop - dt * 5.5);
      }

      // 1. Hopping into slot
      if (frog.hopping) {
        anyBusyAnimation = true;
        frog.hopT += dt / 0.19;
        if (frog.hopT >= 1) {
          frog.hopT = 1;
          frog.hopping = false;
        }
        continue;
      }

      // 2. Active 85ms tongue lash
      if (frog.tongue) {
        anyBusyAnimation = true;
        frog.tongue.t += dt / 0.085;

        // Pop bead at peak extension (~46% of 85ms)
        if (frog.tongue.t >= 0.46 && !frog.tongue.hit) {
          frog.tongue.hit = true;
          var tb = frog.tongue.targetBead;
          if (state.grid[tb.r] && state.grid[tb.r][tb.c] === tb) {
            state.grid[tb.r][tb.c] = null;
            state.remainingBeads = Math.max(0, state.remainingBeads - 1);
            updateProgressHUD();
            spawnBeadPopEffects(tb);
          }
          frog.count = Math.max(0, frog.count - 1);
          frog.badgePop = 1.0;
          state.comboCount++;
          state.comboTimer = 0.45;
          window.SoundFX.playBeadPop(state.comboCount);
        }

        // Tongue retracted completely
        if (frog.tongue.t >= 1) {
          frog.tongue = null;
          frog.cooldown = 0.012; // ~85ms tongue + 12ms breath = super snappy continuous clearing

          if (frog.count <= 0) {
            state.slots[s] = null;
            state.celebratingFrogs.push({
              color: frog.color,
              x: slotPos.x,
              y: slotPos.y,
              r: slotPos.r,
              t: 0
            });
            spawnFrogExitStars(slotPos.x, slotPos.y, frog.color);
            window.SoundFX.playFrogComplete();
            continue;
          }
        }
        continue;
      }

      // 3. Scan for nearest exposed matching bead
      if (frog.remainingToTarget > 0) {
        frog.cooldown -= dt;
        if (frog.cooldown <= 0) {
          var target = findNearestTargetBead(frog.color, slotPos.x, slotPos.y);
          if (target) {
            anyBusyAnimation = true;
            target.reserved = true;
            frog.remainingToTarget--;
            frog.tongue = {
              targetBead: target,
              tx: target.x,
              ty: target.y,
              t: 0,
              hit: false
            };
          } else {
            frog.cooldown = 0.04;
          }
        }
      }
    }

    // Update celebrating frogs (spin + jump exit)
    for (var cf = state.celebratingFrogs.length - 1; cf >= 0; cf--) {
      var cel = state.celebratingFrogs[cf];
      cel.t += dt / 0.44;
      if (cel.t >= 1) {
        state.celebratingFrogs.splice(cf, 1);
      }
    }

    // Update evicted frogs flying back to lane tail
    for (var ef = state.evictingFrogs.length - 1; ef >= 0; ef--) {
      var ev = state.evictingFrogs[ef];
      ev.t += dt / 0.34;
      if (ev.t >= 1) {
        state.lanes[ev.laneIdx].push(ev.frog);
        state.evictingFrogs.splice(ef, 1);
      }
    }

    // Update particles, ripples, confetti
    for (var p = state.particles.length - 1; p >= 0; p--) {
      var pt = state.particles[p];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 260 * dt;
      pt.life -= pt.decay * dt;
      if (pt.life <= 0) state.particles.splice(p, 1);
    }

    for (var rp = state.ripples.length - 1; rp >= 0; rp--) {
      var rip = state.ripples[rp];
      rip.r += (rip.maxR - rip.r) * Math.min(1, dt * 14);
      rip.alpha -= dt * 2.4;
      if (rip.alpha <= 0) state.ripples.splice(rp, 1);
    }

    for (var cfi = state.confetti.length - 1; cfi >= 0; cfi--) {
      var conf = state.confetti[cfi];
      conf.x += conf.vx * dt;
      conf.y += conf.vy * dt;
      conf.vy += 360 * dt;
      conf.rot += conf.vrot * dt;
      conf.life -= dt;
      if (conf.life <= 0) state.confetti.splice(cfi, 1);
    }

    // Check Victory
    if (state.remainingBeads === 0 && !state.victoryPending && !state.victoryOpen) {
      state.victoryPending = true;
      state.victoryTimer = 0.42;
      spawnVictoryConfetti();
      window.SoundFX.playVictory();
    }

    if (state.victoryPending) {
      state.victoryTimer -= dt;
      if (state.victoryTimer <= 0) {
        state.victoryPending = false;
        openVictoryModal();
      }
      return;
    }

    // Check Deadlock (all unlocked slots full, all animations settled, no frog can hit an exposed bead)
    if (
      !state.deadlockOpen &&
      !state.adPlaying &&
      state.remainingBeads > 0 &&
      state.evictingFrogs.length === 0 &&
      occupiedCount === maxSlots &&
      !anyBusyAnimation
    ) {
      var anyPlayable = false;
      for (var s2 = 0; s2 < maxSlots; s2++) {
        var f2 = state.slots[s2];
        if (f2 && hasAnyExposedBeadOfColor(f2.color)) {
          anyPlayable = true;
          break;
        }
      }
      if (!anyPlayable) {
        state.deadlockTimer += dt;
        if (state.deadlockTimer >= 0.36) {
          openDeadlockModal();
        }
      } else {
        state.deadlockTimer = 0;
      }
    } else {
      state.deadlockTimer = 0;
    }
  }

  // Canvas Rendering
  function render() {
    ctx.clearRect(0, 0, layout.w, layout.h);

    drawPegboard();
    drawSlotsZone();
    drawWaitingLanes();
    drawActiveSlotFrogsAndTongues();
    drawCelebratingAndEvictingFrogs();
    drawEffects();
  }

  function drawRoundedRect(x, y, w, h, r) {
    var rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  // 1. Render Glossy Perler Bead Pegboard
  function drawPegboard() {
    var b = layout.board;

    // Outer plastic pegboard tray shadow & body
    ctx.save();
    ctx.shadowColor = 'rgba(20, 68, 43, 0.16)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    drawRoundedRect(b.x, b.y, b.w, b.h, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.restore();

    // Inner recessed pegboard grid surface
    drawRoundedRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6, 15);
    ctx.fillStyle = '#F1F8F4';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#CBEAD6';
    ctx.stroke();

    var cell = b.cell;
    var beadRadius = cell * 0.445;

    for (var r = 0; r < state.rows; r++) {
      for (var c = 0; c < state.cols; c++) {
        var cx = b.x + b.pad + (c + 0.5) * cell;
        var cy = b.y + b.pad + (r + 0.5) * cell;

        // Pegboard pin dot (visible on empty cells & through bead center holes)
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1.3, cell * 0.085), 0, Math.PI * 2);
        ctx.fillStyle = '#CBD5E1';
        ctx.fill();

        var bead = state.grid[r][c];
        if (!bead) continue;

        var exposed = isCellExposedInGrid(state.grid, state.rows, state.cols, r, c);
        drawSinglePerlerBead(cx, cy, beadRadius, bead.color, exposed);
      }
    }
  }

  function drawSinglePerlerBead(cx, cy, radius, colorCode, exposed) {
    var pal = window.BEAD_PALETTE[colorCode];
    var r = exposed ? radius : radius * 0.91;

    // Exposed beads get vibrant brightness + crisp rim; inner locked beads are recessed & dimmed
    if (exposed) {
      // Subtle outer bright rim so targetable perimeter pops clearly
      ctx.beginPath();
      ctx.arc(cx, cy + 1, r + 0.7, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.fill();
    }

    // Main glossy cylinder bead body
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = pal.base;
    ctx.fill();

    // Colored outer edge bevel
    ctx.lineWidth = exposed ? Math.max(1.2, r * 0.15) : Math.max(1.0, r * 0.12);
    ctx.strokeStyle = pal.dark;
    ctx.stroke();

    // Crisp glossy specular arc on top-left
    ctx.beginPath();
    ctx.arc(cx - r * 0.22, cy - r * 0.24, r * 0.42, Math.PI * 0.95, Math.PI * 1.72);
    ctx.lineWidth = Math.max(1.2, r * 0.18);
    ctx.lineCap = 'round';
    ctx.strokeStyle = exposed ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.32)';
    ctx.stroke();

    // Center Perler bead hole
    var holeR = r * 0.31;
    ctx.beginPath();
    ctx.arc(cx, cy, holeR, 0, Math.PI * 2);
    ctx.fillStyle = pal.dark;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, holeR * 0.62, 0, Math.PI * 2);
    ctx.fillStyle = '#E2ECE7';
    ctx.fill();

    if (exposed) {
      // Subtle vibrant outer white sheen ring to highlight exposed targetability
      ctx.beginPath();
      ctx.arc(cx, cy, r + 0.5, 0, Math.PI * 2);
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.stroke();
    } else {
      // Dim shadow veil over locked inner beads
      ctx.beginPath();
      ctx.arc(cx, cy, r + 0.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 28, 22, 0.34)';
      ctx.fill();
    }
  }

  // 2. Render Working Lily-Pad Slots (5 unlocked + 1 locked IAA slot)
  function drawSlotsZone() {
    if (layout.slots.length === 0) return;

    var shakeX = state.slotShakeTimer > 0
      ? Math.sin(state.time * 55) * 4 * (state.slotShakeTimer / 0.32)
      : 0;

    var first = layout.slots[0];
    var last = layout.slots[5];
    var trayX = first.x - first.r - 8 + shakeX;
    var trayW = (last.x + last.r + 8) - (first.x - first.r - 8);
    var trayY = first.y - first.r - 7;
    var trayH = first.r * 2 + 14;

    drawRoundedRect(trayX, trayY, trayW, trayH, 18);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#BBE5C8';
    ctx.stroke();

    for (var i = 0; i < 6; i++) {
      var s = layout.slots[i];
      var sx = s.x + shakeX;
      var sy = s.y;
      var locked = (i === 5 && !state.slot6Unlocked);

      // Lily-pad cushion base
      ctx.beginPath();
      ctx.arc(sx, sy + 2, s.r, 0, Math.PI * 2);
      ctx.fillStyle = locked ? 'rgba(245, 158, 11, 0.18)' : 'rgba(34, 197, 94, 0.14)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(sx, sy, s.r * 0.94, 0.18, Math.PI * 2 - 0.18);
      ctx.lineTo(sx, sy);
      ctx.closePath();
      ctx.fillStyle = locked ? '#FEF3C7' : '#DCFCE7';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = locked ? '#F59E0B' : '#86EFAC';
      ctx.stroke();

      if (locked) {
        // Locked 6th slot with `📺+1槽` pill
        ctx.fillStyle = '#B45309';
        ctx.font = '900 ' + Math.round(s.r * 0.56) + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🔒', sx, sy - s.r * 0.16);

        var pillW = s.r * 1.95;
        var pillH = Math.max(15, s.r * 0.66);
        drawRoundedRect(sx - pillW * 0.5, sy + s.r * 0.22, pillW, pillH, pillH * 0.5);
        ctx.fillStyle = '#F59E0B';
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 ' + Math.max(9, Math.round(s.r * 0.38)) + 'px sans-serif';
        ctx.fillText('📺+1槽', sx, sy + s.r * 0.22 + pillH * 0.52);
      } else if (!state.slots[i]) {
        // Subtle slot index dot
        ctx.beginPath();
        ctx.arc(sx, sy, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#86EFAC';
        ctx.fill();
      }
    }
  }

  // 3. Render 3 Waiting Lanes of Numbered Naiwa Frogs
  function drawWaitingLanes() {
    for (var l = 0; l < 3; l++) {
      var lg = layout.lanes[l];
      var lane = state.lanes[l];

      // Vertical lane track background
      var trackX = lg.x - lg.width * 0.5;
      var trackH = lg.bottomY - lg.topY;
      drawRoundedRect(trackX, lg.topY, lg.width, trackH, 20);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(134, 239, 172, 0.7)';
      ctx.stroke();

      // Top lane arrow chevron
      ctx.fillStyle = '#86EFAC';
      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('▲ 出战位', lg.x, lg.topY + 10);

      if (lane.length === 0) {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '700 12px sans-serif';
        ctx.fillText('已清空', lg.x, lg.frontY + 10);
        continue;
      }

      // Draw back-to-front so front frog overlaps cleanly on top
      var visibleMax = Math.min(lane.length, 4);
      var slideOffset = state.laneSlide[l] || 0;
      for (var idx = visibleMax - 1; idx >= 0; idx--) {
        var frog = lane[idx];
        var isFront = (idx === 0);
        var scale = isFront ? 1.0 : Math.max(0.72, 0.89 - (idx - 1) * 0.08);
        var fy = lg.frontY + (idx + slideOffset) * lg.spacingY;

        if (isFront) {
          // Active clickable lily spring pad glow
          var pulse = 1 + Math.sin(state.time * 4.5 + l) * 0.04;
          ctx.beginPath();
          ctx.arc(lg.x, fy + 4, lg.frogR * 1.08 * pulse, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(74, 222, 128, 0.25)';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(lg.x, fy + 2, lg.frogR * 0.98, 0, Math.PI * 2);
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#22C55E';
          ctx.stroke();
        }

        drawNaiwaFrog(lg.x, fy, lg.frogR * scale, frog.color, frog.count, {
          active: isFront,
          dimmed: !isFront,
          mouthOpen: false,
          happyEyes: false,
          phase: frog.phaseOffset,
          badgePop: 0
        });
      }

      // Extra remaining count indicator at bottom of lane if > 4 frogs
      if (lane.length > 4) {
        var extra = lane.length - 4;
        var badgeY = lg.bottomY - 13;
        drawRoundedRect(lg.x - 28, badgeY - 9, 56, 18, 9);
        ctx.fillStyle = 'rgba(20, 83, 45, 0.78)';
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('+' + extra + ' 只待命', lg.x, badgeY);
      }
    }

    // First-time onboarding tap hint on Level 1
    if (!state.hasTappedOnce && state.levelIndex === 0 && state.lanes[1] && state.lanes[1].length > 0) {
      var midLane = layout.lanes[1];
      var bob = Math.sin(state.time * 6) * 4;
      var tipY = midLane.frontY + midLane.frogR + 14 + bob;
      drawRoundedRect(midLane.x - 48, tipY - 11, 96, 22, 11);
      ctx.fillStyle = 'rgba(20, 83, 45, 0.9)';
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👆 点奶蛙吃拼豆', midLane.x, tipY);
    }
  }

  // 4. Render Active Frogs in Slots + Snappy Pink Frog Tongues
  function drawActiveSlotFrogsAndTongues() {
    var maxSlots = state.slot6Unlocked ? 6 : 5;

    // Pass 1: Draw tongues stretching from frog mouth to target Perler bead
    for (var s = 0; s < maxSlots; s++) {
      var frog = state.slots[s];
      if (!frog || !frog.tongue) continue;

      var sp = layout.slots[s];
      var tg = frog.tongue;
      // Out & back extension factor (0 -> 1 -> 0)
      var ext = tg.t < 0.46
        ? (tg.t / 0.46)
        : Math.max(0, 1 - (tg.t - 0.46) / 0.54);

      var mouthX = sp.x;
      var mouthY = sp.y - sp.r * 0.12;
      var tipX = mouthX + (tg.tx - mouthX) * ext;
      var tipY = mouthY + (tg.ty - mouthY) * ext;

      ctx.save();
      // Tongue outline
      ctx.beginPath();
      ctx.moveTo(mouthX, mouthY);
      ctx.lineTo(tipX, tipY);
      ctx.lineCap = 'round';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#E11D48';
      ctx.stroke();

      // Bright pink inner tongue highlight
      ctx.beginPath();
      ctx.moveTo(mouthX, mouthY);
      ctx.lineTo(tipX, tipY);
      ctx.lineWidth = 4.2;
      ctx.strokeStyle = '#FDA4AF';
      ctx.stroke();

      // Sticky round tongue tip pad
      ctx.beginPath();
      ctx.arc(tipX, tipY, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = '#FB7185';
      ctx.fill();
      ctx.restore();
    }

    // Pass 2: Draw slot frogs
    for (var s2 = 0; s2 < maxSlots; s2++) {
      var frog2 = state.slots[s2];
      if (!frog2) continue;

      var sp2 = layout.slots[s2];
      var fx = sp2.x;
      var fy = sp2.y;
      var scale = 1.0;

      if (frog2.hopping) {
        var t = frog2.hopT;
        var ease = 1 - Math.pow(1 - t, 2);
        fx = frog2.hopStartX + (sp2.x - frog2.hopStartX) * ease;
        fy = frog2.hopStartY + (sp2.y - frog2.hopStartY) * ease - Math.sin(t * Math.PI) * 46;
        scale = 1 + Math.sin(t * Math.PI) * 0.14;
      }

      drawNaiwaFrog(fx, fy, sp2.r * 0.96 * scale, frog2.color, frog2.count, {
        active: true,
        dimmed: false,
        mouthOpen: Boolean(frog2.tongue),
        happyEyes: false,
        phase: frog2.phaseOffset,
        badgePop: frog2.badgePop
      });
    }
  }

  function drawCelebratingAndEvictingFrogs() {
    for (var i = 0; i < state.celebratingFrogs.length; i++) {
      var c = state.celebratingFrogs[i];
      var jumpY = c.y - Math.sin(c.t * Math.PI) * 42 - c.t * 18;
      var alpha = c.t < 0.7 ? 1 : Math.max(0, 1 - (c.t - 0.7) / 0.3);
      var spin = c.t * Math.PI * 2;
      var sc = 1 + Math.sin(c.t * Math.PI) * 0.2;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, jumpY);
      ctx.rotate(spin);
      drawNaiwaFrog(0, 0, c.r * sc, c.color, 0, {
        active: true,
        dimmed: false,
        mouthOpen: false,
        happyEyes: true,
        hideBadge: true,
        phase: 0,
        badgePop: 0
      });
      ctx.restore();
    }

    for (var j = 0; j < state.evictingFrogs.length; j++) {
      var ev = state.evictingFrogs[j];
      var t = ev.t;
      var x = ev.startX + (ev.endX - ev.startX) * t;
      var y = ev.startY + (ev.endY - ev.startY) * t - Math.sin(t * Math.PI) * 50;
      drawNaiwaFrog(x, y, ev.r, ev.frog.color, ev.frog.count, {
        active: true,
        dimmed: false,
        mouthOpen: false,
        happyEyes: false,
        phase: 0,
        badgePop: 0
      });
    }
  }

  // Procedural Derpy-Cute Chubby Naiwa Frog Renderer
  function drawNaiwaFrog(x, y, r, colorCode, count, opts) {
    var pal = window.BEAD_PALETTE[colorCode];
    var breath = opts.active ? Math.sin(state.time * 5.2 + (opts.phase || 0)) * 0.038 : 0;
    var sx = 1 + breath;
    var sy = 1 - breath;

    ctx.save();
    ctx.translate(x, y);
    if (opts.dimmed) {
      ctx.globalAlpha = 0.86;
    }

    // Soft frog shadow
    ctx.beginPath();
    ctx.ellipse(0, r * 0.78, r * 0.82, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(15, 40, 28, 0.16)';
    ctx.fill();

    ctx.scale(sx, sy);

    // Chubby mochi frog body
    ctx.beginPath();
    ctx.ellipse(0, r * 0.08, r * 0.96, r * 0.84, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.frogBody;
    ctx.fill();
    ctx.lineWidth = Math.max(1.8, r * 0.085);
    ctx.strokeStyle = pal.frogRim;
    ctx.stroke();

    // Soft cream-milk round belly
    ctx.beginPath();
    ctx.ellipse(0, r * 0.25, r * 0.66, r * 0.52, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFDF5';
    ctx.fill();

    // Bulging top frog eye bumps
    var eyeX = r * 0.44;
    var eyeY = -r * 0.58;
    var eyeOuterR = r * 0.36;

    for (var side = -1; side <= 1; side += 2) {
      var ex = side * eyeX;
      ctx.beginPath();
      ctx.arc(ex, eyeY, eyeOuterR, 0, Math.PI * 2);
      ctx.fillStyle = pal.frogBody;
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, r * 0.075);
      ctx.strokeStyle = pal.frogRim;
      ctx.stroke();

      // White sclera
      ctx.beginPath();
      ctx.arc(ex, eyeY, eyeOuterR * 0.74, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      if (opts.happyEyes) {
        // Happy `^` curved eyes
        ctx.beginPath();
        ctx.arc(ex, eyeY + eyeOuterR * 0.12, eyeOuterR * 0.38, Math.PI * 1.15, Math.PI * 1.85);
        ctx.lineWidth = Math.max(1.8, r * 0.08);
        ctx.strokeStyle = '#18181B';
        ctx.stroke();
      } else {
        // Derpy slightly cross-eyed glossy pupil
        var px = ex - side * eyeOuterR * 0.16;
        var py = eyeY + (opts.mouthOpen ? -eyeOuterR * 0.06 : 0);
        ctx.beginPath();
        ctx.arc(px, py, eyeOuterR * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = '#18181B';
        ctx.fill();

        // Eye catchlight
        ctx.beginPath();
        ctx.arc(px - eyeOuterR * 0.13, py - eyeOuterR * 0.14, eyeOuterR * 0.15, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
      }
    }

    // Rosy cheeks
    ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.56, -r * 0.12, r * 0.16, r * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(r * 0.56, -r * 0.12, r * 0.16, r * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // Frog mouth (cute `◡` idle smile or `:O` open mouth while shooting tongue)
    if (opts.mouthOpen) {
      ctx.beginPath();
      ctx.arc(0, -r * 0.14, r * 0.18, 0, Math.PI * 2);
      ctx.fillStyle = '#9F1239';
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, -r * 0.2, r * 0.17, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.lineWidth = Math.max(1.4, r * 0.065);
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#18181B';
      ctx.stroke();
    }

    // Numeric appetite badge on belly
    if (!opts.hideBadge) {
      var popScale = 1 + (opts.badgePop || 0) * 0.28;
      ctx.save();
      ctx.translate(0, r * 0.31);
      ctx.scale(popScale, popScale);

      var bw = r * 1.04;
      var bh = r * 0.68;
      drawRoundedRect(-bw * 0.5, -bh * 0.5, bw, bh, bh * 0.5);
      ctx.fillStyle = pal.badgeBg;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      ctx.fillStyle = pal.badgeText;
      ctx.font = '900 ' + Math.max(11, Math.round(r * 0.52)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(count), 0, 1);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawEffects() {
    // Ripples
    for (var i = 0; i < state.ripples.length; i++) {
      var rp = state.ripples[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, rp.alpha);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = rp.color;
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (var j = 0; j < state.particles.length; j++) {
      var pt = state.particles[j];
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      if (pt.star) {
        drawStar(pt.x, pt.y, 5, pt.r * 1.35, pt.r * 0.6);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Confetti
    for (var k = 0; k < state.confetti.length; k++) {
      var cf = state.confetti[k];
      ctx.save();
      ctx.globalAlpha = Math.min(1, cf.life);
      ctx.translate(cf.x, cf.y);
      ctx.rotate(cf.rot);
      ctx.fillStyle = cf.color;
      ctx.fillRect(-cf.w * 0.5, -cf.h * 0.5, cf.w, cf.h);
      ctx.restore();
    }
  }

  function drawStar(cx, cy, spikes, outerR, innerR) {
    var rot = (Math.PI / 2) * 3;
    var step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (var i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.closePath();
  }

  // Modals & IAA Monetization Flows
  function openDeadlockModal() {
    state.deadlockOpen = true;
    window.SoundFX.playDeadlock();
    if (state.slot6Unlocked) {
      btnAdSlot6.classList.add('hidden');
    } else {
      btnAdSlot6.classList.remove('hidden');
    }
    modalDeadlock.classList.remove('hidden');
  }

  function playSimulatedRewardedAd(onReward) {
    if (state.adPlaying) return;
    state.adPlaying = true;
    modalAd.classList.remove('hidden');
    var timerEl = document.getElementById('ad-timer');
    timerEl.textContent = '2s 后发放奖励';

    setTimeout(function () {
      timerEl.textContent = '1s 后发放奖励';
    }, 700);

    setTimeout(function () {
      modalAd.classList.add('hidden');
      state.adPlaying = false;
      window.SoundFX.playReward();
      if (typeof onReward === 'function') onReward();
    }, 1400);
  }

  function unlockSixthSlotViaAd() {
    if (state.slot6Unlocked) return;
    modalDeadlock.classList.add('hidden');
    state.deadlockOpen = false;
    playSimulatedRewardedAd(function () {
      state.slot6Unlocked = true;
      state.deadlockTimer = 0;
      showToast('✨ 已成功解锁第 6 工作槽位！');
    });
  }

  function evictOneStuckFrogViaAd() {
    modalDeadlock.classList.add('hidden');
    state.deadlockOpen = false;
    playSimulatedRewardedAd(function () {
      var maxSlots = state.slot6Unlocked ? 6 : 5;
      var pickSlot = -1;
      var highestCount = -1;

      // Prefer a stuck frog (no exposed beads of its color) with highest remaining count
      for (var i = 0; i < maxSlots; i++) {
        var f = state.slots[i];
        if (!f || f.tongue || f.hopping) continue;
        var stuckBonus = hasAnyExposedBeadOfColor(f.color) ? 0 : 1000;
        var score = stuckBonus + f.count;
        if (score > highestCount) {
          highestCount = score;
          pickSlot = i;
        }
      }

      if (pickSlot !== -1) {
        var frog = state.slots[pickSlot];
        state.slots[pickSlot] = null;
        frog.remainingToTarget = frog.count;
        frog.hopping = false;
        frog.tongue = null;

        // Shortest waiting lane
        var targetLane = 0;
        for (var l = 1; l < 3; l++) {
          if (state.lanes[l].length < state.lanes[targetLane].length) {
            targetLane = l;
          }
        }

        var sp = layout.slots[pickSlot];
        var lg = layout.lanes[targetLane];
        var endIdx = Math.min(3, state.lanes[targetLane].length);
        state.evictingFrogs.push({
          frog: frog,
          laneIdx: targetLane,
          startX: sp.x,
          startY: sp.y,
          endX: lg.x,
          endY: lg.frontY + endIdx * lg.spacingY,
          r: sp.r * 0.9,
          t: 0
        });
        state.deadlockTimer = 0;
        showToast('🐸 已将 1 只奶蛙移回待命队尾！');
      }
    });
  }

  function openVictoryModal() {
    state.victoryOpen = true;
    var level = window.GAME_LEVELS[state.levelIndex];
    state.unlockedIds[level.id] = true;
    saveUnlockedAlbum();
    updateAlbumBadge();

    document.getElementById('victory-rarity').textContent = level.rarity;
    document.getElementById('victory-title').textContent = level.name;
    document.getElementById('victory-quote').textContent = level.quote;
    document.getElementById('victory-stats').innerHTML =
      '<span>🎯 熨烫 ' + state.totalBeads + ' 颗拼豆</span><span>📖 已收录至图鉴</span>';

    var isLast = state.levelIndex >= window.GAME_LEVELS.length - 1;
    btnNextLevel.textContent = isLast ? '🎉 循环挑战第 1 关 ▶' : '下一关 ▶';

    modalVictory.classList.remove('hidden');
    var previewCanvas = document.getElementById('victoryPreviewCanvas');
    window.renderIronedPerlerArt(previewCanvas, level);
  }

  function openAlbumModal() {
    var gridEl = document.getElementById('album-grid');
    gridEl.innerHTML = '';

    for (var i = 0; i < window.GAME_LEVELS.length; i++) {
      (function (idx) {
        var lvl = window.GAME_LEVELS[idx];
        var unlocked = Boolean(state.unlockedIds[lvl.id]);

        var card = document.createElement('div');
        card.className = 'album-item ' + (unlocked ? 'unlocked' : 'locked');

        var thumb = document.createElement('div');
        thumb.className = 'album-thumb';

        if (unlocked) {
          var cvs = document.createElement('canvas');
          cvs.width = 96;
          cvs.height = 96;
          thumb.appendChild(cvs);
          setTimeout(function () {
            window.renderIronedPerlerArt(cvs, lvl);
          }, 0);
        } else {
          var lockSpan = document.createElement('div');
          lockSpan.className = 'album-locked-icon';
          lockSpan.textContent = '❓';
          thumb.appendChild(lockSpan);
        }

        var title = document.createElement('div');
        title.className = 'album-name';
        title.textContent = unlocked ? lvl.name : '第 ' + lvl.levelNum + ' 关待解锁';

        var desc = document.createElement('div');
        desc.className = 'album-desc';
        desc.textContent = unlocked ? lvl.rarity : lvl.hintTitle;

        card.appendChild(thumb);
        card.appendChild(title);
        card.appendChild(desc);

        var playBtn = document.createElement('button');
        playBtn.className = 'album-play-btn';
        playBtn.textContent = unlocked ? '重温此关' : '立即挑战';
        playBtn.addEventListener('click', function () {
          modalAlbum.classList.add('hidden');
          modalVictory.classList.add('hidden');
          state.victoryOpen = false;
          startLevel(idx);
        });
        card.appendChild(playBtn);

        gridEl.appendChild(card);
      })(i);
    }

    modalAlbum.classList.remove('hidden');
  }

  // Pointer / Touch Hit-Testing on Canvas
  function handleCanvasPointer(clientX, clientY) {
    if (state.deadlockOpen || state.victoryOpen || state.adPlaying) return;
    var rect = canvas.getBoundingClientRect();
    var px = clientX - rect.left;
    var py = clientY - rect.top;

    // 1. Check click on locked 6th working slot (`📺+1槽`)
    if (!state.slot6Unlocked && layout.slots[5]) {
      var s6 = layout.slots[5];
      var dx6 = px - s6.x;
      var dy6 = py - s6.y;
      if (dx6 * dx6 + dy6 * dy6 <= Math.pow(s6.r * 1.35, 2)) {
        window.SoundFX.init();
        unlockSixthSlotViaAd();
        return;
      }
    }

    // 2. Check click on the front frog of any of the 3 waiting lanes
    for (var l = 0; l < 3; l++) {
      var lg = layout.lanes[l];
      if (!lg || state.lanes[l].length === 0) continue;

      // Generous hit area around the front frog of the lane (strictly front area only)
      var hitR = lg.frogR * 1.32;
      var dx = px - lg.x;
      var dy = py - lg.frontY;
      if (dx * dx + dy * dy <= hitR * hitR) {
        deployLaneFrog(l);
        return;
      }

      // If player taps a back frog in the lane, give a friendly micro-hint
      if (
        Math.abs(px - lg.x) <= lg.width * 0.48 &&
        py > lg.frontY + lg.frogR * 0.9 &&
        py <= lg.bottomY
      ) {
        showToast('只能点击每列最前排的奶蛙出战哦～');
        return;
      }
    }
  }

  // Bind Events
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    handleCanvasPointer(e.clientX, e.clientY);
  });

  btnSound.addEventListener('click', function () {
    var on = window.SoundFX.toggle();
    btnSound.textContent = on ? '🔊' : '🔇';
    showToast(on ? '音效已开启' : '音效已静音');
  });

  btnRestart.addEventListener('click', function () {
    window.SoundFX.init();
    startLevel(state.levelIndex);
    showToast('已重置当前关卡');
  });

  btnAlbum.addEventListener('click', function () {
    window.SoundFX.init();
    openAlbumModal();
  });

  btnCloseAlbum.addEventListener('click', function () {
    modalAlbum.classList.add('hidden');
  });

  btnAdSlot6.addEventListener('click', function () {
    unlockSixthSlotViaAd();
  });

  btnAdEvict.addEventListener('click', function () {
    evictOneStuckFrogViaAd();
  });

  btnDeadlockRetry.addEventListener('click', function () {
    modalDeadlock.classList.add('hidden');
    state.deadlockOpen = false;
    startLevel(state.levelIndex);
  });

  btnNextLevel.addEventListener('click', function () {
    modalVictory.classList.add('hidden');
    state.victoryOpen = false;
    startLevel(state.levelIndex + 1);
  });

  btnVictoryAlbum.addEventListener('click', function () {
    openAlbumModal();
  });

  window.addEventListener('resize', function () {
    resizeCanvas();
  });

  // Boot & Main Animation Loop
  var lastTimestamp = 0;
  function loop(ts) {
    if (!lastTimestamp) lastTimestamp = ts;
    var dt = Math.min(0.05, Math.max(0.001, (ts - lastTimestamp) / 1000));
    lastTimestamp = ts;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  resizeCanvas();
  startLevel(0);
  requestAnimationFrame(loop);
})();
