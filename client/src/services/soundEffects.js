import { local } from './storage.js';
class SoundEffects {
  constructor() {
    this.ctx = null;
    this.resumePending = null;
    this.userMuted = local.getItem('bingo_muted') === 'true';
    this.adSuspensions = 0;

    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.init(true);
      };
      window.addEventListener('pointerdown', unlock, { once: true });
      window.addEventListener('keydown', unlock, { once: true });
    }
  }

  get isMuted() { return this.userMuted || this.adSuspensions > 0; }

  init(fromGesture = false) {
    try {
      if (!this.ctx && typeof window !== 'undefined') {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx?.state === 'suspended' && (!this.resumePending || fromGesture)) {
        const resume = Promise.resolve(this.ctx.resume()).catch(() => {}).finally(() => { if (this.resumePending === resume) this.resumePending = null; });
        this.resumePending = resume;
      }
      return Boolean(this.ctx && this.ctx.state === 'running');
    } catch {
      // Denied or exhausted audio contexts must never interrupt a game action.
      return false;
    }
  }

  toggleMute() { return this.setMuted(!this.userMuted); }

  setMuted(muted) {
    this.userMuted = Boolean(muted);
    local.setItem('bingo_muted', String(this.userMuted));
    return this.userMuted;
  }

  // An ad is a temporary audio suspension, not a change to the user's saved
  // preference. Reference-counting also handles overlapping SDK callbacks.
  suspendForAd() {
    this.adSuspensions += 1;
    let released = false;
    return () => {
      if (!released) this.adSuspensions = Math.max(0, this.adSuspensions - 1);
      released = true;
    };
  }

  /** Triggers mobile haptic vibration feedback when supported by the browser. */
  haptic(pattern = 15) {
    if (typeof window !== 'undefined' && typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
      } catch (e) {}
    }
  }

  /** Plays a cheerful two-tone chime and triggers subtle haptic feedback on turn start. */
  playTurnAlert() {
    this.haptic([30, 40, 30]);
    if (this.isMuted) return;
    if (!this.init()) return;

    try {
      const notes = [587.33, 880]; // D5, A5
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime + idx * 0.1);

        gain.gain.setValueAtTime(0.2, this.ctx.currentTime + idx * 0.1);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + idx * 0.1 + 0.2);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(this.ctx.currentTime + idx * 0.1);
        osc.stop(this.ctx.currentTime + idx * 0.1 + 0.22);
      });
    } catch (e) {}
  }

  // Quick UI button click pop
  playPop() {
    if (this.isMuted) return;
    if (!this.init()) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, this.ctx.currentTime + 0.08);

      gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.08);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.09);
    } catch (e) {
      // Audio playback safety
    }
  }

  // Number called notification chime
  playNumberCall() {
    if (this.isMuted) return;
    if (!this.init()) return;

    try {
      const notes = [523.25, 659.25]; // C5, E5
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime + idx * 0.08);

        gain.gain.setValueAtTime(0.2, this.ctx.currentTime + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + idx * 0.08 + 0.25);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(this.ctx.currentTime + idx * 0.08);
        osc.stop(this.ctx.currentTime + idx * 0.08 + 0.26);
      });
    } catch (e) {}
  }

  // Cell automatically marked
  playMark() {
    this.haptic(15);
    if (this.isMuted) return;
    if (!this.init()) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, this.ctx.currentTime); // A5
      osc.frequency.exponentialRampToValueAtTime(1174.66, this.ctx.currentTime + 0.12); // D6

      gain.gain.setValueAtTime(0.22, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.12);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.13);
    } catch (e) {}
  }

  // Player joined lobby chime
  playJoin() {
    if (this.isMuted) return;
    if (!this.init()) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(392, this.ctx.currentTime); // G4
      osc.frequency.exponentialRampToValueAtTime(587.33, this.ctx.currentTime + 0.15); // D5

      gain.gain.setValueAtTime(0.18, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.18);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.19);
    } catch (e) {}
  }

  // Winning Bingo fanfare
  playWin() {
    this.haptic([80, 40, 80, 40, 160]);
    if (this.isMuted) return;
    if (!this.init()) return;

    try {
      // Fanfare: C5 -> E5 -> G5 -> C6
      const chord = [523.25, 659.25, 783.99, 1046.5];
      chord.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime + idx * 0.12);

        gain.gain.setValueAtTime(0.25, this.ctx.currentTime + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + idx * 0.12 + 0.6);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(this.ctx.currentTime + idx * 0.12);
        osc.stop(this.ctx.currentTime + idx * 0.12 + 0.65);
      });
    } catch (e) {}
  }

  // Playful Emoji Bubble Reaction Pop
  playReaction() {
    this.haptic(10);
    if (this.isMuted) return;
    if (!this.init()) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(580, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1180, this.ctx.currentTime + 0.1);

      gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.11);
    } catch (e) {}
  }

  // Friendly robot beep when AI bot starts thinking/calling
  playBotTurn() {
    if (this.isMuted) return;
    if (!this.init()) return;

    try {
      const frequencies = [600, 750, 900];
      frequencies.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime + idx * 0.07);

        gain.gain.setValueAtTime(0.08, this.ctx.currentTime + idx * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.005, this.ctx.currentTime + idx * 0.07 + 0.1);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(this.ctx.currentTime + idx * 0.07);
        osc.stop(this.ctx.currentTime + idx * 0.07 + 0.11);
      });
    } catch (e) {}
  }

  // Defeat / Runner-up sound (gentle descending cartoon notes)
  playDefeat() {
    if (this.isMuted) return;
    if (!this.init()) return;

    try {
      const notes = [392.00, 311.13, 261.63]; // G4, Eb4, C4 (descending minor)
      notes.forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime + idx * 0.16);

        gain.gain.setValueAtTime(0.18, this.ctx.currentTime + idx * 0.16);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + idx * 0.16 + 0.35);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(this.ctx.currentTime + idx * 0.16);
        osc.stop(this.ctx.currentTime + idx * 0.16 + 0.38);
      });
    } catch (e) {}
  }
}

export const sounds = new SoundEffects();

