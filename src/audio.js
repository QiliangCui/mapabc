export class SoundController {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this._readToken = 0;
    this._readTimer = null;
    this._activeOnComplete = null;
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
      this.stopReading();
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

  stopReading() {
    this._readToken += 1;
    if (this._readTimer) {
      clearTimeout(this._readTimer);
      this._readTimer = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore speech cancellation errors.
      }
    }
    const cb = this._activeOnComplete;
    this._activeOnComplete = null;
    if (typeof cb === 'function') {
      cb({ cancelled: true });
    }
  }

  readSentenceWordByWord(wordsInput, { onWordStart, onComplete } = {}) {
    const words = Array.isArray(wordsInput)
      ? wordsInput.map((w) => String(w)).filter(Boolean)
      : String(wordsInput || '')
          .trim()
          .split(/\s+/)
          .filter(Boolean);

    this.stopReading();
    if (words.length === 0) {
      onComplete?.({ cancelled: false });
      return () => {};
    }

    const token = ++this._readToken;
    this._activeOnComplete = onComplete || null;

    const text = words.join(' ');
    const wordRanges = [];
    let cursor = 0;
    for (let i = 0; i < words.length; i += 1) {
      const start = cursor;
      const end = start + words[i].length;
      wordRanges.push({ start, end });
      cursor = end + 1;
    }

    let currentIdx = -1;
    let sawBoundary = false;

    const finish = () => {
      if (token !== this._readToken) return;
      if (this._readTimer) {
        clearTimeout(this._readTimer);
        this._readTimer = null;
      }
      this._activeOnComplete = null;
      onComplete?.({ cancelled: false });
    };

    const wordDurationMs = (word) => Math.max(280, Math.min(540, 200 + word.length * 36));

    const scheduleNextFallback = (fromIdx) => {
      if (token !== this._readToken) return;
      if (this._readTimer) {
        clearTimeout(this._readTimer);
      }
      const delay = wordDurationMs(words[fromIdx] || '');
      this._readTimer = setTimeout(() => {
        if (token !== this._readToken) return;
        const nextIdx = fromIdx + 1;
        if (nextIdx >= words.length) {
          finish();
        } else {
          activateWord(nextIdx, true);
        }
      }, delay);
    };

    const activateWord = (idx, scheduleTimer) => {
      if (token !== this._readToken) return;
      if (idx <= currentIdx || idx >= words.length) return;
      currentIdx = idx;
      onWordStart?.(idx, words[idx]);
      if (scheduleTimer) {
        scheduleNextFallback(idx);
      }
    };

    activateWord(0, true);

    if (
      this.enabled &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    ) {
      try {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = 0.85;
        utter.pitch = 1.05;

        utter.onboundary = (event) => {
          if (token !== this._readToken) return;
          if (event.name && event.name !== 'word') return;
          const charIdx = Number(event.charIndex);
          if (!Number.isFinite(charIdx)) return;
          sawBoundary = true;
          let matchedIdx = wordRanges.findIndex(
            (range) => charIdx >= range.start && charIdx <= range.end
          );
          if (matchedIdx === -1) {
            matchedIdx = wordRanges.findIndex((range) => charIdx < range.start);
          }
          if (matchedIdx >= 0 && matchedIdx > currentIdx) {
            activateWord(matchedIdx, true);
          }
        };

        utter.onend = () => {
          if (token !== this._readToken) return;
          if (sawBoundary && currentIdx >= words.length - 1) {
            if (this._readTimer) clearTimeout(this._readTimer);
            this._readTimer = setTimeout(finish, 160);
          }
        };

        window.speechSynthesis.speak(utter);
      } catch {
        // Fallback timer already drives sequential highlighting.
      }
    }

    return () => {
      if (token === this._readToken) {
        this.stopReading();
      }
    };
  }
}
