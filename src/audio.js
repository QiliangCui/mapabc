export class SoundController {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
    if (!this.enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech cancellation errors in restricted browsers.
      }
    }
  }

  isEnabled() {
    return this.enabled;
  }

  _getContext() {
    if (!this.enabled || typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _playTone(freq, startOffset, duration, type = 'sine', peakGain = 0.14) {
    const ctx = this._getContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playMatchChime() {
    if (!this.enabled) return;
    this._playTone(523.25, 0, 0.14, 'triangle', 0.15); // C5
    this._playTone(659.25, 0.08, 0.16, 'triangle', 0.15); // E5
    this._playTone(783.99, 0.16, 0.24, 'triangle', 0.16); // G5
  }

  playCelebrationFanfare() {
    if (!this.enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      this._playTone(freq, idx * 0.09, 0.28, 'triangle', 0.16);
    });
  }

  speakWord(word) {
    if (!this.enabled || !word) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(String(word));
      utter.lang = 'en-US';
      utter.rate = 0.9;
      utter.pitch = 1.08;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore environments where speech synthesis is blocked.
    }
  }
}
