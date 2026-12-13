(function () {
  // Glossy Perler Bead Color Palette
  var BEAD_PALETTE = {
    G: {
      code: 'G',
      name: '奶蛙绿',
      base: '#4ADE80',
      dark: '#16A34A',
      light: '#BBF7D0',
      frogBody: '#4ADE80',
      frogRim: '#15803D',
      badgeBg: '#14532D',
      badgeText: '#FFFFFF'
    },
    W: {
      code: 'W',
      name: '牛奶白',
      base: '#F8FAFC',
      dark: '#94A3B8',
      light: '#FFFFFF',
      frogBody: '#F1F5F9',
      frogRim: '#64748B',
      badgeBg: '#334155',
      badgeText: '#FFFFFF'
    },
    P: {
      code: 'P',
      name: '蜜桃粉',
      base: '#FB7185',
      dark: '#E11D48',
      light: '#FECDD3',
      frogBody: '#FB7185',
      frogRim: '#BE123C',
      badgeBg: '#881337',
      badgeText: '#FFFFFF'
    },
    K: {
      code: 'K',
      name: '芝麻黑',
      base: '#3F3F46',
      dark: '#18181B',
      light: '#A1A1AA',
      frogBody: '#3F3F46',
      frogRim: '#18181B',
      badgeBg: '#18181B',
      badgeText: '#FDE047'
    },
    Y: {
      code: 'Y',
      name: '灿烂金',
      base: '#FACC15',
      dark: '#CA8A04',
      light: '#FEF08A',
      frogBody: '#FACC15',
      frogRim: '#A16207',
      badgeBg: '#713F12',
      badgeText: '#FFFFFF'
    },
    B: {
      code: 'B',
      name: '晴空蓝',
      base: '#38BDF8',
      dark: '#0284C7',
      light: '#BAE6FD',
      frogBody: '#38BDF8',
      frogRim: '#0369A1',
      badgeBg: '#0C4A6E',
      badgeText: '#FFFFFF'
    },
    R: {
      code: 'R',
      name: '恶魔红',
      base: '#EF4444',
      dark: '#B91C1C',
      light: '#FECACA',
      frogBody: '#EF4444',
      frogRim: '#991B1B',
      badgeBg: '#7F1D1D',
      badgeText: '#FFFFFF'
    },
    U: {
      code: 'U',
      name: '魔幻紫',
      base: '#A855F7',
      dark: '#7E22CE',
      light: '#E9D5FF',
      frogBody: '#A855F7',
      frogRim: '#6B21A8',
      badgeBg: '#4C1D95',
      badgeText: '#FFFFFF'
    },
    D: {
      code: 'D',
      name: '总裁蓝',
      base: '#2563EB',
      dark: '#1E3A8A',
      light: '#93C5FD',
      frogBody: '#2563EB',
      frogRim: '#1E3A8A',
      badgeBg: '#172554',
      badgeText: '#FFFFFF'
    }
  };

  var LEVELS = [
    {
      id: 'classic_frog',
      levelNum: 1,
      name: '经典大肚蛙',
      hintTitle: '圆滚滚的初心奶蛙',
      rarity: 'SR 经典款',
      quote: '“肚皮圆圆装满豆，一口一个超解压！”',
      grid: [
        '..GGG...GGG..',
        '.GWWWGGGWWWG.',
        '.GWKKG.GKKWG.',
        '.GWKKG.GKKWG.',
        'GGGGGGGGGGGGG',
        'GPPGGKPKGGPPG',
        'GGGGWWWWWGGGG',
        'GGGWWPWPWWGGG',
        'GGGWWPPPWWGGG',
        'GGGWWWPWWWGGG',
        '.GGGWWWWWGGG.',
        '.GGGGGGGGGGG.',
        '..GGG...GGG..'
      ]
    },
    {
      id: 'angel_frog',
      levelNum: 2,
      name: '天使插翅蛙',
      hintTitle: '头顶光环的小天使',
      rarity: 'SSR 圣光款',
      quote: '“本蛙下凡只办一件事——吃光你的拼豆！”',
      grid: [
        '....YYYYYYY....',
        '...YY.....YY...',
        '....YYYYYYY....',
        '....GGG.GGG....',
        'WW.GWKKGKKWG.WW',
        'WWWGWKKGKKWGWWW',
        'WWWWGGGGGGGWWWW',
        'WWWWWGGKGGWWWWW',
        '.WWWWGBBBGWWWW.',
        '..WWGGWWWGGWW..',
        '....GGWWWGG....',
        '....GGGGGGG....',
        '...BBBBBBBBB...',
        '..BBBBBBBBBBB..'
      ]
    },
    {
      id: 'devil_frog',
      levelNum: 3,
      name: '恶魔叉子蛙',
      hintTitle: '手拿三叉戟的捣蛋鬼',
      rarity: 'SSR 暗夜款',
      quote: '“交出所有拼豆，不然用小叉子戳你肚肚！”',
      grid: [
        '.RR....RR......',
        '..RR..RR..U.U.U',
        '.GGGGGGGG.U.U.U',
        '.GYYGGYYG.UUUUU',
        '.GYKGGKYG...U..',
        'GGGGGGGGGG..U..',
        'GGKKKKKKGG..U..',
        'RGGGYYGGGRGGU..',
        'RRGYYYYGRR..U..',
        'RRGYYYYGRR..U..',
        'RRRGGGGGRR..U..',
        'RRRRGGGRRR..U..',
        '.GG....GG...U..',
        '.GGG..GGG......'
      ]
    },
    {
      id: 'boss_frog',
      levelNum: 4,
      name: '墨镜西装蛙',
      hintTitle: '霸道总裁蛙总驾到',
      rarity: 'UR 典藏款',
      quote: '“这片拼豆画板，已经被本蛙总承包了。”',
      grid: [
        '...GGG...GGG...',
        '..GGGGGGGGGGG..',
        '.KKKKKKKKKKKKK.',
        'KKWWKKGGGKKWWKK',
        '.KKKKKGGGKKKKK.',
        '..GGGGGGGGGGG..',
        '..GGGGKKKGGGG..',
        '..DDDDWRWDDDD..',
        '.DDDDWRRRWDDDD.',
        '.DDRDDWRWDDYDD.',
        '.DDDDDWRWDDYDD.',
        '.DDDDDDRDDDDDD.',
        '..GDDDDYDDDDG..',
        '...DDDD.DDDD...',
        '..YYYY...YYYY..'
      ]
    }
  ];

  // Renders fused/ironed Perler bead artwork onto a preview canvas (for Victory Card & Collection Album)
  function renderIronedPerlerArt(canvas, level) {
    if (!canvas || !level) return;
    var dpr = window.devicePixelRatio || 1;
    var cssW = canvas.clientWidth || canvas.width || 180;
    var cssH = canvas.clientHeight || canvas.height || 180;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);

    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    var rows = level.grid.length;
    var cols = level.grid[0].length;
    var pad = Math.max(8, cssW * 0.06);
    var cell = Math.min((cssW - pad * 2) / cols, (cssH - pad * 2) / rows);
    var startX = (cssW - cols * cell) * 0.5;
    var startY = (cssH - rows * cell) * 0.5;

    // Soft drop shadow behind entire fused Perler piece
    ctx.save();
    ctx.shadowColor = 'rgba(15, 45, 30, 0.22)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    for (var r = 0; r < rows; r++) {
      var rowStr = level.grid[r];
      for (var c = 0; c < cols; c++) {
        var ch = rowStr[c];
        if (ch === '.' || !BEAD_PALETTE[ch]) continue;
        var pal = BEAD_PALETTE[ch];
        var x = startX + c * cell;
        var y = startY + r * cell;
        drawRoundedRect(ctx, x + 0.35, y + 0.35, cell - 0.7, cell - 0.7, cell * 0.28);
        ctx.fillStyle = pal.base;
        ctx.fill();
      }
    }
    ctx.restore();

    // Fused Perler bead details: warm melted bevel + tiny ironed pinhole
    for (var r2 = 0; r2 < rows; r2++) {
      var rowStr2 = level.grid[r2];
      for (var c2 = 0; c2 < cols; c2++) {
        var ch2 = rowStr2[c2];
        if (ch2 === '.' || !BEAD_PALETTE[ch2]) continue;
        var pal2 = BEAD_PALETTE[ch2];
        var bx = startX + c2 * cell;
        var by = startY + r2 * cell;
        var bw = cell - 0.5;
        var rad = cell * 0.27;

        // Melted square-round body
        drawRoundedRect(ctx, bx + 0.25, by + 0.25, bw, bw, rad);
        ctx.fillStyle = pal2.base;
        ctx.fill();
        ctx.lineWidth = Math.max(0.7, cell * 0.06);
        ctx.strokeStyle = pal2.dark;
        ctx.stroke();

        // Glossy ironed top highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
        drawRoundedRect(ctx, bx + cell * 0.14, by + cell * 0.12, bw * 0.7, bw * 0.24, rad * 0.4);
        ctx.fill();

        // Tiny fused Perler center pinhole
        ctx.beginPath();
        ctx.arc(bx + cell * 0.5, by + cell * 0.52, Math.max(1.1, cell * 0.12), 0, Math.PI * 2);
        ctx.fillStyle = pal2.dark;
        ctx.fill();
      }
    }
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  window.BEAD_PALETTE = BEAD_PALETTE;
  window.GAME_LEVELS = LEVELS;
  window.renderIronedPerlerArt = renderIronedPerlerArt;
})();
