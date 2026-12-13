/**
 * Web Audio API sound synthesizer for HIIT Trainer.
 * Zero external audio assets — works offline and unlocks cleanly on mobile browsers.
 */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.8;
  }

  _ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Must be called inside a user gesture (click/touch) to unlock iOS/mobile audio.
   */
  unlock() {
    const ctx = this._ensureContext();
    if (!ctx) return;
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  setVolume(vol01) {
    this.volume = Math.max(0, Math.min(1, Number(vol01) || 0));
  }

  _playTone({ freq = 660, duration = 0.12, delay = 0, type = 'sine', gain = 1.0 }) {
    if (!this.enabled || this.volume <= 0) return;
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const peak = Math.max(0.0001, this.volume * gain * 0.45);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(peak, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(env);
    env.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _vibrate(pattern) {
    if (navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
      } catch (_) {
        // Ignore unsupported/blocked vibration
      }
    }
  }

  /**
   * Single countdown beat played at 3, 2, 1 seconds remaining in any phase.
   */
  playCountdownBeat(secondsLeft) {
    // Crisp percussive woodblock-like ping; slightly brighter on "1"
    const freq = secondsLeft === 1 ? 740 : 620;
    this._playTone({ freq, duration: 0.11, type: 'triangle', gain: 0.9 });
    this._vibrate(35);
  }

  /**
   * Played when a Work interval starts.
   */
  playWorkStart() {
    this._playTone({ freq: 880, duration: 0.12, delay: 0, type: 'triangle', gain: 1.0 });
    this._playTone({ freq: 1174.66, duration: 0.24, delay: 0.11, type: 'triangle', gain: 1.05 });
    this._vibrate([80, 40, 120]);
  }

  /**
   * Played when an Exercise Rest interval starts (Work ends).
   */
  playRestStart() {
    this._playTone({ freq: 587.33, duration: 0.14, delay: 0, type: 'sine', gain: 0.95 });
    this._playTone({ freq: 440, duration: 0.24, delay: 0.13, type: 'sine', gain: 0.9 });
    this._vibrate([70, 40, 70]);
  }

  /**
   * Played when a Superset Rest starts (longer break).
   */
  playSupersetRestStart() {
    this._playTone({ freq: 659.25, duration: 0.14, delay: 0, type: 'sine', gain: 0.95 });
    this._playTone({ freq: 523.25, duration: 0.14, delay: 0.14, type: 'sine', gain: 0.95 });
    this._playTone({ freq: 392.0, duration: 0.32, delay: 0.28, type: 'sine', gain: 0.9 });
    this._vibrate([80, 50, 80, 50, 120]);
  }

  /**
   * Played when the entire workout completes.
   */
  playComplete() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this._playTone({
        freq,
        duration: i === notes.length - 1 ? 0.45 : 0.15,
        delay: i * 0.13,
        type: 'triangle',
        gain: 1.0,
      });
    });
    this._vibrate([100, 50, 100, 50, 220]);
  }

  /**
   * Plays a quick 3-beat countdown followed by a Work Start chime so the user can test volume.
   */
  playTestSequence() {
    this.unlock();
    const prevEnabled = this.enabled;
    this.enabled = true;
    this._playTone({ freq: 620, duration: 0.11, delay: 0.0, type: 'triangle', gain: 0.9 });
    this._playTone({ freq: 620, duration: 0.11, delay: 0.32, type: 'triangle', gain: 0.9 });
    this._playTone({ freq: 740, duration: 0.11, delay: 0.64, type: 'triangle', gain: 0.9 });
    this._playTone({ freq: 880, duration: 0.12, delay: 0.98, type: 'triangle', gain: 1.0 });
    this._playTone({ freq: 1174.66, duration: 0.24, delay: 1.09, type: 'triangle', gain: 1.05 });
    this.enabled = prevEnabled;
  }
}

window.SoundEngine = SoundEngine;
