/**
 * MiliVoiceEngine — Zero-dependency Web Audio + MediaRecorder + Web Speech TTS engine
 * driving real-time mouth lip-sync, vowel shaping, head-nod emphasis, and saved custom voice clips.
 */

const STORAGE_KEY = 'mili_saved_voice_clips_v1';

export class MiliVoiceEngine {
  constructor({ onLevel, onStateChange, onTextStart, onTextEnd } = {}) {
    this.onLevel = onLevel || (() => {});
    this.onStateChange = onStateChange || (() => {});
    this.onTextStart = onTextStart || (() => {});
    this.onTextEnd = onTextEnd || (() => {});

    this.audioCtx = null;
    this.analyser = null;
    this.freqData = null;
    this.timeData = null;

    this.activeSource = null;
    this.isPlaying = false;
    this.isRecording = false;
    this.isSpeakingTTS = false;

    this.mediaRecorder = null;
    this.mediaStream = null;
    this.recordChunks = [];
    this.recordStartTime = 0;

    // Live audio-reactive values read each animation frame
    this.level = 0;       // 0..1 overall loudness
    this.vowelOpen = 0;   // 0..1 open vowel vs closed consonant
    this.energyPeak = 0;  // 0..1 syllable impulse for head nod & brows

    // Internal TTS synthetic envelope when SpeechSynthesis is active
    this._ttsPhase = 0;
    this._ttsSyllableImpulse = 0;
    this._ttsRate = 1.0;

    this.playbackPitchRate = 1.08;
    this.clips = this._loadSavedClips();
  }

  _ensureContext() {
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new Ctx();
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.62;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeData = new Uint8Array(this.analyser.fftSize);
      this.analyser.connect(this.audioCtx.destination);
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  _loadSavedClips() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  _persistClips() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.clips));
    } catch {
      // Storage full fallback: trim oldest custom clip and retry once
      if (this.clips.length > 1) {
        this.clips.pop();
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(this.clips));
        } catch {
          // ignore quota overflow
        }
      }
    }
  }

  getClips() {
    return this.clips;
  }

  removeClip(id) {
    this.clips = this.clips.filter((c) => c.id !== id);
    this._persistClips();
    this.onStateChange({ type: 'clips', clips: this.clips });
  }

  renameClip(id, newName) {
    const clean = (newName || '').trim().slice(0, 36);
    if (!clean) return;
    this.clips = this.clips.map((c) => (c.id === id ? { ...c, name: clean } : c));
    this._persistClips();
    this.onStateChange({ type: 'clips', clips: this.clips });
  }

  /**
   * Starts recording from the user's microphone.
   */
  async startRecording() {
    if (this.isRecording) return false;
    this.stopAll();

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      throw new Error('Microphone recording is not supported in this browser.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    this.mediaStream = stream;

    // Connect live mic preview meter (NOT routed to speakers to prevent feedback!)
    const ctx = this._ensureContext();
    this._micSource = ctx.createMediaStreamSource(stream);
    this._micAnalyser = ctx.createAnalyser();
    this._micAnalyser.fftSize = 256;
    this._micTimeData = new Uint8Array(this._micAnalyser.fftSize);
    this._micSource.connect(this._micAnalyser);

    const mimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
    const supportedMime = mimeTypes.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
    this.mediaRecorder = supportedMime
      ? new MediaRecorder(stream, { mimeType: supportedMime })
      : new MediaRecorder(stream);

    this.recordChunks = [];
    this.recordStartTime = performance.now();

    this.mediaRecorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) this.recordChunks.push(ev.data);
    };

    this._recordDonePromise = new Promise((resolve) => {
      this.mediaRecorder.onstop = async () => {
        const elapsedSec = Math.max(0.2, (performance.now() - this.recordStartTime) / 1000);
        const blob = new Blob(this.recordChunks, {
          type: this.mediaRecorder?.mimeType || 'audio/webm',
        });
        this._cleanupMicStream();

        const dataUrl = await this._blobToDataUrl(blob);
        const clip = {
          id: `rec_${Date.now()}`,
          name: `My Voice #${this.clips.length + 1}`,
          duration: Number(elapsedSec.toFixed(1)),
          dataUrl,
          createdAt: Date.now(),
        };
        this.clips.unshift(clip);
        if (this.clips.length > 10) this.clips.length = 10;
        this._persistClips();
        this.isRecording = false;
        this.onStateChange({ type: 'record-stop', clip, clips: this.clips });
        resolve(clip);
      };
    });

    this.mediaRecorder.start(100);
    this.isRecording = true;
    this.onStateChange({ type: 'record-start' });
    return true;
  }

  async stopRecording() {
    if (!this.isRecording || !this.mediaRecorder) return null;
    if (this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
    return this._recordDonePromise;
  }

  _cleanupMicStream() {
    if (this._micSource) {
      try {
        this._micSource.disconnect();
      } catch {
        // ignore
      }
      this._micSource = null;
    }
    this._micAnalyser = null;
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((t) => t.stop());
      this.mediaStream = null;
    }
  }

  _blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  /**
   * Imports an uploaded audio file (.mp3, .wav, .m4a, .ogg, .webm) into saved voice clips.
   */
  async importAudioFile(file) {
    if (!file) return null;
    const dataUrl = await this._blobToDataUrl(file);
    const ctx = this._ensureContext();
    const arrBuf = await file.arrayBuffer();
    let duration = 0;
    try {
      const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
      duration = Number(decoded.duration.toFixed(1));
    } catch {
      duration = 0;
    }
    const baseName = (file.name || 'Uploaded Voice').replace(/\.[^.]+$/, '').slice(0, 32);
    const clip = {
      id: `up_${Date.now()}`,
      name: baseName,
      duration,
      dataUrl,
      createdAt: Date.now(),
    };
    this.clips.unshift(clip);
    if (this.clips.length > 10) this.clips.length = 10;
    this._persistClips();
    this.onStateChange({ type: 'clips', clips: this.clips });
    return clip;
  }

  /**
   * Plays a recorded/uploaded clip (or Audio URL/Blob) through Mili's Web Audio analyser for live lip-sync.
   */
  async playClip(clipOrUrl, { playbackRate = this.playbackPitchRate, label = '' } = {}) {
    this.stopPlayback();
    const ctx = this._ensureContext();

    let arrayBuffer;
    if (clipOrUrl instanceof Blob) {
      arrayBuffer = await clipOrUrl.arrayBuffer();
    } else {
      const src = typeof clipOrUrl === 'string' ? clipOrUrl : clipOrUrl?.dataUrl;
      if (!src) return;
      const resp = await fetch(src);
      arrayBuffer = await resp.arrayBuffer();
    }

    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.playbackRate.value = Math.max(0.65, Math.min(1.6, playbackRate));

    // Subtle studio presence warmth boost for voice clarity
    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 2400;
    presence.Q.value = 1.1;
    presence.gain.value = 2.5;

    source.connect(presence);
    presence.connect(this.analyser);

    this.activeSource = source;
    this.isPlaying = true;
    const clipName = label || (typeof clipOrUrl === 'object' ? clipOrUrl.name : 'Playing voice');
    this.onStateChange({ type: 'play-start', label: clipName, clipId: clipOrUrl?.id || null });
    this.onTextStart(clipName);

    return new Promise((resolve) => {
      source.onended = () => {
        if (this.activeSource === source) {
          this.activeSource = null;
          this.isPlaying = false;
          this.level = 0;
          this.vowelOpen = 0;
          this.energyPeak = 0;
          this.onStateChange({ type: 'play-stop' });
          this.onTextEnd();
        }
        resolve();
      };
      source.start(0);
    });
  }

  /**
   * Speaks text using the browser's SpeechSynthesis voices with synchronized lip-sync impulses.
   */
  speakText(text, { voiceURI = '', pitch = 1.12, rate = 1.04 } = {}) {
    const clean = (text || '').trim();
    if (!clean) return false;
    this.stopPlayback();

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return false;
    }

    const utter = new SpeechSynthesisUtterance(clean);
    const voices = window.speechSynthesis.getVoices();
    if (voiceURI) {
      const match = voices.find((v) => v.voiceURI === voiceURI);
      if (match) utter.voice = match;
    } else if (/[\u0590-\u05FF]/.test(clean)) {
      const heVoice = voices.find((v) => v.lang?.startsWith('he') || v.lang?.startsWith('iw'));
      if (heVoice) utter.voice = heVoice;
    }
    utter.pitch = Math.max(0.5, Math.min(2.0, pitch));
    utter.rate = Math.max(0.65, Math.min(1.6, rate));
    this._ttsRate = utter.rate;
    this._ttsPhase = 0;
    this._ttsSyllableImpulse = 1.0;

    utter.onstart = () => {
      this.isSpeakingTTS = true;
      this.onStateChange({ type: 'tts-start', text: clean });
      this.onTextStart(clean);
    };

    utter.onboundary = () => {
      this._ttsSyllableImpulse = 1.0;
    };

    const finish = () => {
      this.isSpeakingTTS = false;
      this.level = 0;
      this.vowelOpen = 0;
      this.energyPeak = 0;
      this.onStateChange({ type: 'tts-stop' });
      this.onTextEnd();
    };
    utter.onend = finish;
    utter.onerror = finish;

    window.speechSynthesis.speak(utter);
    return true;
  }

  stopPlayback() {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // ignore
      }
      this.activeSource = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    const wasActive = this.isPlaying || this.isSpeakingTTS;
    this.isPlaying = false;
    this.isSpeakingTTS = false;
    this.level = 0;
    this.vowelOpen = 0;
    this.energyPeak = 0;
    if (wasActive) {
      this.onStateChange({ type: 'play-stop' });
      this.onTextEnd();
    }
  }

  stopAll() {
    this.stopPlayback();
    if (this.isRecording) {
      this.stopRecording();
    }
  }

  /**
   * Called every animation frame with `dt` to update live lip-sync levels & mic meter.
   */
  update(dt) {
    // 1. Live mic meter while recording (for UI VU bar feedback)
    if (this.isRecording && this._micAnalyser && this._micTimeData) {
      this._micAnalyser.getByteTimeDomainData(this._micTimeData);
      let sumSq = 0;
      for (let i = 0; i < this._micTimeData.length; i++) {
        const s = (this._micTimeData[i] - 128) / 128;
        sumSq += s * s;
      }
      const rms = Math.min(1, Math.sqrt(sumSq / this._micTimeData.length) * 4.5);
      this.onLevel(rms, true);
    }

    // 2. Playing recorded/uploaded audio clip -> real FFT + RMS lip-sync
    if (this.isPlaying && this.analyser && this.timeData && this.freqData) {
      this.analyser.getByteTimeDomainData(this.timeData);
      this.analyser.getByteFrequencyData(this.freqData);

      let sumSq = 0;
      for (let i = 0; i < this.timeData.length; i++) {
        const s = (this.timeData[i] - 128) / 128;
        sumSq += s * s;
      }
      const rawRms = Math.sqrt(sumSq / this.timeData.length);
      const targetLevel = Math.min(1, Math.max(0, (rawRms - 0.014) * 5.8));

      // Low/mid vowel energy vs crisp high-frequency consonant energy
      let lowMid = 0;
      let high = 0;
      for (let i = 1; i < 18; i++) lowMid += this.freqData[i];
      for (let i = 18; i < 56; i++) high += this.freqData[i];
      const ratio = lowMid / Math.max(1, lowMid + high * 1.15);

      this.level += (targetLevel - this.level) * Math.min(1, dt * 24);
      this.vowelOpen += (ratio - this.vowelOpen) * Math.min(1, dt * 18);
      this.energyPeak = Math.max(this.energyPeak * Math.exp(-dt * 9), targetLevel);
      this.onLevel(this.level, false);
      return {
        active: true,
        level: this.level,
        vowelOpen: this.vowelOpen,
        energyPeak: this.energyPeak,
      };
    }

    // 3. Speaking via SpeechSynthesis -> natural syllable cadence envelope
    if (this.isSpeakingTTS) {
      this._ttsPhase += dt * (11.5 * this._ttsRate);
      this._ttsSyllableImpulse = Math.max(0.25, this._ttsSyllableImpulse * Math.exp(-dt * 5.2));
      const cadence = 0.5 + 0.5 * Math.sin(this._ttsPhase);
      const secondary = 0.5 + 0.5 * Math.sin(this._ttsPhase * 1.63 + 0.7);
      const targetLevel = Math.min(1, (0.28 + cadence * 0.52) * (0.45 + 0.55 * this._ttsSyllableImpulse));
      const targetVowel = 0.35 + secondary * 0.55;

      this.level += (targetLevel - this.level) * Math.min(1, dt * 22);
      this.vowelOpen += (targetVowel - this.vowelOpen) * Math.min(1, dt * 16);
      this.energyPeak = Math.max(this.energyPeak * Math.exp(-dt * 7), this._ttsSyllableImpulse * 0.85);
      this.onLevel(this.level, false);
      return {
        active: true,
        level: this.level,
        vowelOpen: this.vowelOpen,
        energyPeak: this.energyPeak,
      };
    }

    this.level *= Math.exp(-dt * 14);
    this.vowelOpen *= Math.exp(-dt * 14);
    this.energyPeak *= Math.exp(-dt * 10);
    return {
      active: false,
      level: this.level,
      vowelOpen: this.vowelOpen,
      energyPeak: this.energyPeak,
    };
  }
}
