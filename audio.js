/**
 * Synthesized audio engine for HIIT Trainer.
 *
 * Uses in-memory PCM WAVs played via HTMLAudioElement + Audio Session API
 * ("playback" mode) so cues punch through the iOS Silent/Ring switch on
 * mobile Safari and Chrome (just like media apps), with zero external files.
 */
class SoundEngine {
  constructor() {
    this.enabled = true;
    this.volume = 0.8;
    this.ctx = null;
    this.unlocked = false;

    // Pre-synthesize WAV Blob URLs for each cue once
    this.cues = this._buildAllCues();

    // Small pool of reusable <audio> elements unlocked on first user tap
    this.pool = [this._createAudioEl(), this._createAudioEl()];
    this.poolIndex = 0;
  }

  _createAudioEl() {
    const el = document.createElement('audio');
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    return el;
  }

  /**
   * Renders a list of tone descriptors into a mono 16-bit PCM WAV Blob URL.
   */
  _renderWavUrl(tones, sampleRate = 22050) {
    let totalDuration = 0.05;
    for (const t of tones) {
      const end = (t.delay || 0) + (t.duration || 0.12) + 0.03;
      if (end > totalDuration) totalDuration = end;
    }

    const numSamples = Math.ceil(totalDuration * sampleRate);
    const pcm = new Float32Array(numSamples);

    for (const t of tones) {
      const freq = t.freq || 660;
      const duration = t.duration || 0.12;
      const delay = t.delay || 0;
      const type = t.type || 'sine';
      const gain = (t.gain !== undefined ? t.gain : 1.0) * 0.55;

      const startIdx = Math.floor(delay * sampleRate);
      const len = Math.floor(duration * sampleRate);
      const attackSamples = Math.max(1, Math.floor(0.01 * sampleRate));

      for (let i = 0; i < len && startIdx + i < numSamples; i++) {
        const sec = i / sampleRate;
        const phase = 2 * Math.PI * freq * sec;

        let sample;
        if (type === 'triangle') {
          // Smooth triangle wave
          sample = (2 / Math.PI) * Math.asin(Math.sin(phase));
        } else {
          sample = Math.sin(phase);
        }

        // Smooth attack + exponential decay envelope
        let env;
        if (i < attackSamples) {
          env = i / attackSamples;
        } else {
          const progress = (i - attackSamples) / Math.max(1, len - attackSamples);
          env = Math.pow(0.001, progress);
        }

        pcm[startIdx + i] += sample * env * gain;
      }
    }

    // Encode 16-bit mono PCM WAV
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);

    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true); // byte rate
    view.setUint16(32, 2, true); // block align
    view.setUint16(34, 16, true); // bits per sample
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      const clamped = Math.max(-1, Math.min(1, pcm[i]));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }

    const blob = new Blob([buffer], { type: 'audio/wav' });
    return URL.createObjectURL(blob);
  }

  _buildAllCues() {
    return {
      silence: this._renderWavUrl([{ freq: 440, duration: 0.04, gain: 0 }]),
      countdown: this._renderWavUrl([
        { freq: 620, duration: 0.11, type: 'triangle', gain: 0.95 },
      ]),
      countdownFinal: this._renderWavUrl([
        { freq: 740, duration: 0.12, type: 'triangle', gain: 1.0 },
      ]),
      workStart: this._renderWavUrl([
        { freq: 880, duration: 0.12, delay: 0, type: 'triangle', gain: 1.0 },
        { freq: 1174.66, duration: 0.25, delay: 0.11, type: 'triangle', gain: 1.05 },
      ]),
      restStart: this._renderWavUrl([
        { freq: 587.33, duration: 0.14, delay: 0, type: 'sine', gain: 0.95 },
        { freq: 440, duration: 0.25, delay: 0.13, type: 'sine', gain: 0.9 },
      ]),
      supersetRestStart: this._renderWavUrl([
        { freq: 659.25, duration: 0.14, delay: 0, type: 'sine', gain: 0.95 },
        { freq: 523.25, duration: 0.14, delay: 0.14, type: 'sine', gain: 0.95 },
        { freq: 392.0, duration: 0.34, delay: 0.28, type: 'sine', gain: 0.9 },
      ]),
      complete: this._renderWavUrl([
        { freq: 523.25, duration: 0.15, delay: 0.0, type: 'triangle', gain: 1.0 },
        { freq: 659.25, duration: 0.15, delay: 0.13, type: 'triangle', gain: 1.0 },
        { freq: 783.99, duration: 0.15, delay: 0.26, type: 'triangle', gain: 1.0 },
        { freq: 1046.5, duration: 0.45, delay: 0.39, type: 'triangle', gain: 1.0 },
      ]),
      test: this._renderWavUrl([
        { freq: 620, duration: 0.11, delay: 0.0, type: 'triangle', gain: 0.95 },
        { freq: 620, duration: 0.11, delay: 0.32, type: 'triangle', gain: 0.95 },
        { freq: 740, duration: 0.12, delay: 0.64, type: 'triangle', gain: 1.0 },
        { freq: 880, duration: 0.12, delay: 0.98, type: 'triangle', gain: 1.0 },
        { freq: 1174.66, duration: 0.25, delay: 1.09, type: 'triangle', gain: 1.05 },
      ]),
    };
  }

  _configureAudioSession() {
    // iOS 17+ WebKit Audio Session API: 'playback' bypasses the Silent/Ring switch
    if (navigator.audioSession) {
      try {
        navigator.audioSession.type = 'playback';
      } catch (_) {
        // Ignore if unsupported
      }
    }
  }

  /**
   * Must be called inside a user gesture (click/touch) to unlock mobile audio.
   */
  unlock() {
    this._configureAudioSession();
    if (this.unlocked) return;
    this.unlocked = true;

    // Prime each pooled <audio> element with a tiny silent WAV inside the user gesture
    for (const el of this.pool) {
      try {
        el.src = this.cues.silence;
        el.volume = 0.01;
        const p = el.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            this.unlocked = false;
          });
        }
      } catch (_) {
        this.unlocked = false;
      }
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  setVolume(vol01) {
    this.volume = Math.max(0, Math.min(1, Number(vol01) || 0));
  }

  _playCue(cueName, force = false) {
    if ((!this.enabled && !force) || this.volume <= 0) return;
    this._configureAudioSession();

    const url = this.cues[cueName];
    if (!url) return;

    const el = this.pool[this.poolIndex];
    this.poolIndex = (this.poolIndex + 1) % this.pool.length;

    try {
      el.src = url;
      el.volume = this.volume;
      el.currentTime = 0;
      const p = el.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {});
      }
    } catch (_) {
      // Ignore playback errors
    }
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

  playCountdownBeat(secondsLeft) {
    this._playCue(secondsLeft === 1 ? 'countdownFinal' : 'countdown');
    this._vibrate(35);
  }

  playWorkStart() {
    this._playCue('workStart');
    this._vibrate([80, 40, 120]);
  }

  playRestStart() {
    this._playCue('restStart');
    this._vibrate([70, 40, 70]);
  }

  playSupersetRestStart() {
    this._playCue('supersetRestStart');
    this._vibrate([80, 50, 80, 50, 120]);
  }

  playComplete() {
    this._playCue('complete');
    this._vibrate([100, 50, 100, 50, 220]);
  }

  playTestSequence() {
    this._configureAudioSession();
    // Play directly inside the click gesture (which also unlocks the first pool element)
    this._playCue('test', true);
    // Prime the second pool element silently for subsequent timer cues
    if (!this.unlocked) {
      this.unlocked = true;
      const other = this.pool[this.poolIndex];
      try {
        other.src = this.cues.silence;
        other.volume = 0.01;
        const p = other.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {
        // Ignore
      }
    }
  }
}

window.SoundEngine = SoundEngine;
