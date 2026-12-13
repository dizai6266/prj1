(function () {
  var SoundFX = {
    ctx: null,
    enabled: true,
    lastPopTime: 0,

    init: function () {
      if (!this.ctx) {
        var AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
    },

    toggle: function () {
      this.enabled = !this.enabled;
      if (this.enabled) {
        this.init();
        this.playBeadPop(4);
      }
      return this.enabled;
    },

    // Crisp ASMR plastic Perler bead pop + harmonic pitch climb
    playBeadPop: function (comboIndex) {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;

      var now = this.ctx.currentTime;
      // Avoid audio clipping when 3-5 frogs pop beads simultaneously
      if (now - this.lastPopTime < 0.018) return;
      this.lastPopTime = now;

      // Pentatonic / major pleasant climbing frequencies
      var scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];
      var idx = (comboIndex || 0) % scale.length;
      var octaveBoost = Math.min(1.25, 1 + Math.floor((comboIndex || 0) / 8) * 0.08);
      var baseFreq = scale[idx] * octaveBoost;

      // Bubble pop body
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * 0.72, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.42, now + 0.048);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.072);

      // Crisp plastic bead click transient
      var clickOsc = this.ctx.createOscillator();
      var clickGain = this.ctx.createGain();
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(1950 + (idx * 90), now);
      clickOsc.frequency.exponentialRampToValueAtTime(850, now + 0.022);

      clickGain.gain.setValueAtTime(0.09, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);

      clickOsc.connect(clickGain);
      clickGain.connect(this.ctx.destination);
      clickOsc.start(now);
      clickOsc.stop(now + 0.026);
    },

    // Cute bouncy Naiwa frog hop into slot
    playFrogHop: function () {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;

      var now = this.ctx.currentTime;
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(590, now + 0.11);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    },

    // Frog ate all beads -> happy sparkle exit!
    playFrogComplete: function () {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;

      var now = this.ctx.currentTime;
      var notes = [659.25, 880.0, 1318.51];
      for (var i = 0; i < notes.length; i++) {
        var t = now + i * 0.055;
        var osc = this.ctx.createOscillator();
        var gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(notes[i], t);
        gain.gain.setValueAtTime(0.13, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.16);
      }
    },

    // Slots full gentle thud
    playFullWarning: function () {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;

      var now = this.ctx.currentTime;
      var osc = this.ctx.createOscillator();
      var gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(170, now);
      osc.frequency.linearRampToValueAtTime(125, now + 0.11);

      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    },

    // Deadlock soft sad trombone / ribbit
    playDeadlock: function () {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;

      var now = this.ctx.currentTime;
      var notes = [392.0, 349.23, 311.13, 261.63];
      for (var i = 0; i < notes.length; i++) {
        var t = now + i * 0.13;
        var osc = this.ctx.createOscillator();
        var gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(notes[i], t);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.15);
      }
    },

    // Ad unlock chime
    playReward: function () {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;

      var now = this.ctx.currentTime;
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) {
        var t = now + i * 0.065;
        var osc = this.ctx.createOscillator();
        var gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(notes[i], t);
        gain.gain.setValueAtTime(0.16, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.24);
      }
    },

    // Victory fanfare
    playVictory: function () {
      if (!this.enabled) return;
      this.init();
      if (!this.ctx) return;

      var now = this.ctx.currentTime;
      var melody = [
        { f: 523.25, t: 0.0, d: 0.11 },
        { f: 659.25, t: 0.11, d: 0.11 },
        { f: 783.99, t: 0.22, d: 0.11 },
        { f: 1046.5, t: 0.34, d: 0.22 },
        { f: 880.0,  t: 0.58, d: 0.12 },
        { f: 1046.5, t: 0.72, d: 0.36 }
      ];
      for (var i = 0; i < melody.length; i++) {
        var n = melody[i];
        var osc = this.ctx.createOscillator();
        var gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n.f, now + n.t);
        gain.gain.setValueAtTime(0.18, now + n.t);
        gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.02);
      }
    }
  };

  window.SoundFX = SoundFX;
})();
