/**
 *Melovexa - Standalone Bundled Script
 * Allows direct double-click execution of index.html via file:// protocol
 */

(function () {
  // --------------------------------------------------------------------------
  // 1. AUDIO ENGINE (Web Audio API DSP)
  // --------------------------------------------------------------------------
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.analyser = null;
      this.filter = null;
      this.delayNode = null;
      this.delayFeedback = null;
      this.distortionNode = null;
      this.convolverNode = null;
      this.mediaRecorder = null;
      this.recordedChunks = [];
      this.destNode = null;

      this.activeVoices = new Map();

      this.params = {
        waveType: 'sawtooth',
        octave: 0,
        detune: 0,
        attack: 0.05,
        decay: 0.3,
        sustain: 0.6,
        release: 0.8,
        filterType: 'lowpass',
        cutoff: 3500,
        resonance: 2.5,
        delayTime: 0.25,
        delayFeedback: 0.35,
        distortion: 5,
        reverb: 0.3,
        masterVolume: 0.75
      };

      this.isInitialized = false;
      this.isRecording = false;
    }

    init() {
      if (this.isInitialized) return;

      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioContextClass();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(this.params.masterVolume, this.ctx.currentTime);

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.8;

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = this.params.filterType;
      this.filter.frequency.setValueAtTime(this.params.cutoff, this.ctx.currentTime);
      this.filter.Q.setValueAtTime(this.params.resonance, this.ctx.currentTime);

      this.delayNode = this.ctx.createDelay();
      this.delayNode.delayTime.setValueAtTime(this.params.delayTime, this.ctx.currentTime);
      this.delayFeedback = this.ctx.createGain();
      this.delayFeedback.gain.setValueAtTime(this.params.delayFeedback, this.ctx.currentTime);

      this.delayNode.connect(this.delayFeedback);
      this.delayFeedback.connect(this.delayNode);

      this.distortionNode = this.ctx.createWaveShaper();
      this.distortionNode.curve = this.makeDistortionCurve(this.params.distortion);

      this.convolverNode = this.ctx.createConvolver();
      this.convolverNode.buffer = this.createImpulseResponse(2.0, 2.0);
      this.reverbGain = this.ctx.createGain();
      this.reverbGain.gain.setValueAtTime(this.params.reverb, this.ctx.currentTime);

      this.destNode = this.ctx.createMediaStreamDestination();

      this.filter.connect(this.distortionNode);
      this.distortionNode.connect(this.masterGain);

      this.distortionNode.connect(this.delayNode);
      this.delayNode.connect(this.masterGain);

      this.distortionNode.connect(this.convolverNode);
      this.convolverNode.connect(this.reverbGain);
      this.reverbGain.connect(this.masterGain);

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.analyser.connect(this.destNode);

      this.isInitialized = true;
    }

    ensureContext() {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    noteOn(noteName, freq) {
      if (!this.isInitialized) this.init();
      this.ensureContext();

      const octaveMultiplier = Math.pow(2, this.params.octave);
      const detunedFreq = freq * octaveMultiplier * Math.pow(2, this.params.detune / 1200);

      if (this.activeVoices.has(noteName)) {
        this.noteOff(noteName);
      }

      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      osc.type = this.params.waveType;
      osc.frequency.setValueAtTime(detunedFreq, now);

      const subOsc = this.ctx.createOscillator();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(detunedFreq / 2, now);
      const subGain = this.ctx.createGain();
      subGain.gain.setValueAtTime(0.3, now);
      subOsc.connect(subGain);

      const voiceGain = this.ctx.createGain();
      voiceGain.gain.setValueAtTime(0, now);

      voiceGain.gain.linearRampToValueAtTime(0.8, now + Math.max(0.001, this.params.attack));
      voiceGain.gain.exponentialRampToValueAtTime(
        Math.max(0.001, this.params.sustain * 0.8),
        now + this.params.attack + this.params.decay
      );

      osc.connect(voiceGain);
      subGain.connect(voiceGain);
      voiceGain.connect(this.filter);

      osc.start(now);
      subOsc.start(now);

      this.activeVoices.set(noteName, { osc, subOsc, voiceGain, startTime: now });
    }

    noteOff(noteName) {
      if (!this.activeVoices.has(noteName)) return;

      const voice = this.activeVoices.get(noteName);
      const now = this.ctx.currentTime;

      voice.voiceGain.gain.cancelScheduledValues(now);
      voice.voiceGain.gain.setValueAtTime(voice.voiceGain.gain.value, now);
      voice.voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + this.params.release);

      voice.osc.stop(now + this.params.release + 0.05);
      voice.subOsc.stop(now + this.params.release + 0.05);

      this.activeVoices.delete(noteName);
    }

    triggerKick() {
      if (!this.isInitialized) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(0.01, now + 0.3);

      gain.gain.setValueAtTime(1.0, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.3);
    }

    triggerSnare() {
      if (!this.isInitialized) return;
      const now = this.ctx.currentTime;

      const bufferSize = this.ctx.sampleRate * 0.2;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const noiseFilter = this.ctx.createBiquadFilter();
      noiseFilter.type = 'highpass';
      noiseFilter.frequency.value = 1000;

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.8, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);

      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.masterGain);

      noise.start(now);
    }

    triggerHiHat() {
      if (!this.isInitialized) return;
      const now = this.ctx.currentTime;
      const bufferSize = this.ctx.sampleRate * 0.05;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 7000;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.5, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.05);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      noise.start(now);
    }

    makeDistortionCurve(amount) {
      const k = typeof amount === 'number' ? amount : 50;
      const n_samples = 44100;
      const curve = new Float32Array(n_samples);
      const deg = Math.PI / 180;
      for (let i = 0; i < n_samples; ++i) {
        const x = (i * 2) / n_samples - 1;
        curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
      }
      return curve;
    }

    createImpulseResponse(duration, decay) {
      const sampleRate = this.ctx ? this.ctx.sampleRate : 44100;
      const length = sampleRate * duration;
      const impulse = this.ctx.createBuffer(2, length, sampleRate);
      const left = impulse.getChannelData(0);
      const right = impulse.getChannelData(1);

      for (let i = 0; i < length; i++) {
        const n = i;
        left[i] = (Math.random() * 2 - 1) * Math.pow(1 - n / length, decay);
        right[i] = (Math.random() * 2 - 1) * Math.pow(1 - n / length, decay);
      }
      return impulse;
    }

    setParam(name, value) {
      this.params[name] = value;
      if (!this.isInitialized) return;

      const now = this.ctx.currentTime;
      if (name === 'masterVolume') {
        this.masterGain.gain.setValueAtTime(value, now);
      } else if (name === 'cutoff') {
        this.filter.frequency.setValueAtTime(value, now);
      } else if (name === 'resonance') {
        this.filter.Q.setValueAtTime(value, now);
      } else if (name === 'delayTime') {
        this.delayNode.delayTime.setValueAtTime(value, now);
      } else if (name === 'delayFeedback') {
        this.delayFeedback.gain.setValueAtTime(value, now);
      } else if (name === 'distortion') {
        this.distortionNode.curve = this.makeDistortionCurve(value);
      } else if (name === 'reverb') {
        this.reverbGain.gain.setValueAtTime(value, now);
      } else if (name === 'filterType') {
        this.filter.type = value;
      }
    }

    startRecording() {
      if (!this.isInitialized) this.init();
      this.recordedChunks = [];
      this.mediaRecorder = new MediaRecorder(this.destNode.stream);

      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) this.recordedChunks.push(e.data);
      };

      this.mediaRecorder.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: 'audio/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Melovexa_Session_${Date.now()}.webm`;
        a.click();
      };

      this.mediaRecorder.start();
      this.isRecording = true;
    }

    stopRecording() {
      if (this.mediaRecorder && this.isRecording) {
        this.mediaRecorder.stop();
        this.isRecording = false;
      }
    }
  }

  // --------------------------------------------------------------------------
  // 2. VISUALIZER ENGINE (Canvas 2D Audio-Reactive Renderer)
  // --------------------------------------------------------------------------
  class VisualizerEngine {
    constructor(canvas, scopeCanvas, audioEngine) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.scopeCanvas = scopeCanvas;
      this.scopeCtx = scopeCanvas.getContext('2d');
      this.audioEngine = audioEngine;

      this.mode = 'nebula';
      this.palette = 'cyber';

      this.particles = [];
      this.numParticles = 120;
      this.fps = 60;
      this.lastFrameTime = performance.now();

      this.resizeCanvas();
      window.addEventListener('resize', () => this.resizeCanvas());

      this.initParticles();
    }

    resizeCanvas() {
      if (!this.canvas.parentElement) return;
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.canvas.width = rect.width * window.devicePixelRatio;
      this.canvas.height = rect.height * window.devicePixelRatio;
      this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
      this.width = rect.width;
      this.height = rect.height;
    }

    initParticles() {
      this.particles = [];
      for (let i = 0; i < this.numParticles; i++) {
        this.particles.push({
          x: Math.random() * (this.width || 800),
          y: Math.random() * (this.height || 500),
          vx: (Math.random() - 0.5) * 1.5,
          vy: (Math.random() - 0.5) * 1.5,
          size: Math.random() * 3 + 1,
          baseSize: Math.random() * 3 + 1,
          angle: Math.random() * Math.PI * 2,
          speed: Math.random() * 0.02 + 0.005,
          hueOffset: Math.random() * 60 - 30
        });
      }
    }

    getColors() {
      switch (this.palette) {
        case 'aurora':
          return { c1: '#00f5d4', c2: '#7b2cbf', c3: '#f72585' };
        case 'solar':
          return { c1: '#ffb703', c2: '#ff0055', c3: '#d00000' };
        case 'monochrome':
          return { c1: '#ffffff', c2: '#4ea8de', c3: '#0077b6' };
        case 'cyber':
        default:
          return { c1: '#00f0ff', c2: '#ff007f', c3: '#9d4edd' };
      }
    }

    startLoop(fpsCallback) {
      const loop = (timestamp) => {
        const delta = timestamp - this.lastFrameTime;
        this.lastFrameTime = timestamp;
        if (fpsCallback && delta > 0) {
          fpsCallback(Math.round(1000 / delta));
        }

        this.render();
        this.renderScope();
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }

    render() {
      const { ctx, width, height } = this;
      if (!width || !height) return;
      const colors = this.getColors();

      ctx.fillStyle = 'rgba(6, 8, 16, 0.25)';
      ctx.fillRect(0, 0, width, height);

      if (!this.audioEngine.analyser) {
        this.renderIdleGrid();
        return;
      }

      const bufferLength = this.audioEngine.analyser.frequencyBinCount;
      const freqArray = new Uint8Array(bufferLength);
      const timeArray = new Uint8Array(bufferLength);
      this.audioEngine.analyser.getByteFrequencyData(freqArray);
      this.audioEngine.analyser.getByteTimeDomainData(timeArray);

      let totalEnergy = 0;
      let bassEnergy = 0;
      for (let i = 0; i < bufferLength; i++) {
        totalEnergy += freqArray[i];
        if (i < 20) bassEnergy += freqArray[i];
      }
      const normBass = (bassEnergy / 20) / 255;

      if (this.mode === 'nebula') {
        this.renderNebula(freqArray, normBass, colors);
      } else if (this.mode === 'matrix') {
        this.renderMatrix(timeArray, colors);
      } else if (this.mode === 'pulsar') {
        this.renderPulsar(freqArray, normBass, colors);
      } else if (this.mode === 'spectrum') {
        this.renderSpectrum(freqArray, colors);
      }
    }

    renderNebula(freqArray, bass, colors) {
      const { ctx, width, height } = this;
      const centerX = width / 2;
      const centerY = height / 2;

      this.particles.forEach((p, idx) => {
        p.angle += p.speed * (1 + bass * 2);
        const freqVal = (freqArray[idx % freqArray.length] || 0) / 255;

        const radius = 120 + freqVal * 180 + Math.sin(p.angle) * 40;
        const x = centerX + Math.cos(p.angle) * radius;
        const y = centerY + Math.sin(p.angle) * radius;

        const size = p.baseSize + freqVal * 8 + bass * 4;

        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fillStyle = idx % 2 === 0 ? colors.c1 : colors.c2;
        ctx.shadowBlur = 12;
        ctx.shadowColor = colors.c1;
        ctx.fill();
      });

      ctx.beginPath();
      ctx.arc(centerX, centerY, 50 + bass * 40, 0, Math.PI * 2);
      ctx.strokeStyle = colors.c1;
      ctx.lineWidth = 3 + bass * 6;
      ctx.shadowBlur = 20;
      ctx.shadowColor = colors.c2;
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    renderMatrix(timeArray, colors) {
      const { ctx, width, height } = this;
      const sliceWidth = width / timeArray.length;

      ctx.beginPath();
      ctx.lineWidth = 3;
      ctx.strokeStyle = colors.c1;
      ctx.shadowBlur = 15;
      ctx.shadowColor = colors.c1;

      let x = 0;
      for (let i = 0; i < timeArray.length; i++) {
        const v = timeArray[i] / 128.0;
        const y = (v * height) / 2;

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);

        x += sliceWidth;
      }
      ctx.stroke();

      ctx.beginPath();
      ctx.strokeStyle = colors.c2;
      ctx.shadowColor = colors.c2;
      x = 0;
      for (let i = 0; i < timeArray.length; i++) {
        const v = timeArray[i] / 128.0;
        const y = height - (v * height) / 2;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    }

    renderPulsar(freqArray, bass, colors) {
      const { ctx, width, height } = this;
      const centerX = width / 2;
      const centerY = height / 2;

      const numRings = 6;
      for (let r = 1; r <= numRings; r++) {
        const freqIdx = r * 15;
        const val = (freqArray[freqIdx] || 0) / 255;
        const radius = r * 30 + val * 60 + bass * 30;

        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.strokeStyle = r % 2 === 0 ? colors.c1 : colors.c2;
        ctx.lineWidth = 2 + val * 5;
        ctx.shadowBlur = 15;
        ctx.shadowColor = colors.c1;
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
    }

    renderSpectrum(freqArray, colors) {
      const { ctx, width, height } = this;
      const numBars = 32;
      const barWidth = (width / numBars) - 4;

      for (let i = 0; i < numBars; i++) {
        const val = (freqArray[i * 4] || 0) / 255;
        const barHeight = val * (height - 40);

        const x = i * (barWidth + 4) + 2;
        const y = height - barHeight;

        const grad = ctx.createLinearGradient(0, height, 0, 0);
        grad.addColorStop(0, colors.c2);
        grad.addColorStop(1, colors.c1);

        ctx.fillStyle = grad;
        ctx.shadowBlur = 10;
        ctx.shadowColor = colors.c1;
        ctx.fillRect(x, y, barWidth, barHeight);
      }
      ctx.shadowBlur = 0;
    }

    renderIdleGrid() {
      const { ctx, width, height } = this;
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
      ctx.lineWidth = 1;
      const step = 30;
      for (let x = 0; x < width; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
    }

    renderScope() {
      if (!this.scopeCtx || !this.audioEngine.analyser) return;

      const { scopeCtx: ctx, scopeCanvas: canvas } = this;
      const width = canvas.width;
      const height = canvas.height;

      ctx.fillStyle = '#05070d';
      ctx.fillRect(0, 0, width, height);

      const timeArray = new Uint8Array(this.audioEngine.analyser.frequencyBinCount);
      this.audioEngine.analyser.getByteTimeDomainData(timeArray);

      ctx.lineWidth = 2;
      ctx.strokeStyle = '#00f0ff';
      ctx.beginPath();

      const sliceWidth = width / timeArray.length;
      let x = 0;
      for (let i = 0; i < timeArray.length; i++) {
        const v = timeArray[i] / 128.0;
        const y = (v * height) / 2;

        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        x += sliceWidth;
      }
      ctx.stroke();
    }
  }

  // --------------------------------------------------------------------------
  // 3. STEP SEQUENCER
  // --------------------------------------------------------------------------
  class StepSequencer {
    constructor(audioEngine) {
      this.audioEngine = audioEngine;
      this.bpm = 120;
      this.isPlaying = false;
      this.currentStep = 0;
      this.timerId = null;

      this.grid = {
        kick: new Array(16).fill(false),
        snare: new Array(16).fill(false),
        hihat: new Array(16).fill(false),
        synth: new Array(16).fill(false)
      };

      this.grid.kick[0] = true;
      this.grid.kick[4] = true;
      this.grid.kick[8] = true;
      this.grid.kick[12] = true;

      this.grid.snare[4] = true;
      this.grid.snare[12] = true;

      this.grid.hihat[2] = true;
      this.grid.hihat[6] = true;
      this.grid.hihat[10] = true;
      this.grid.hihat[14] = true;

      this.grid.synth[0] = true;
      this.grid.synth[3] = true;
      this.grid.synth[7] = true;
      this.grid.synth[10] = true;

      this.synthSequenceNotes = ['C4', 'E4', 'G4', 'B4', 'C5', 'G4', 'E4', 'C4', 'D4', 'F4', 'A4', 'C5', 'B4', 'G4', 'E4', 'C4'];
    }

    toggleStep(track, stepIndex) {
      if (this.grid[track]) {
        this.grid[track][stepIndex] = !this.grid[track][stepIndex];
      }
    }

    setBpm(bpm) {
      this.bpm = Math.max(40, Math.min(220, bpm));
      if (this.isPlaying) {
        this.stop();
        this.start();
      }
    }

    start(stepCallback) {
      if (this.isPlaying) return;
      this.isPlaying = true;
      this.currentStep = 0;

      const stepTimeMs = (60 / this.bpm / 4) * 1000;

      this.timerId = setInterval(() => {
        this.tick(stepCallback);
      }, stepTimeMs);
    }

    stop() {
      if (this.timerId) {
        clearInterval(this.timerId);
        this.timerId = null;
      }
      this.isPlaying = false;
      this.currentStep = 0;
    }

    clear() {
      Object.keys(this.grid).forEach(track => {
        this.grid[track].fill(false);
      });
    }

    tick(stepCallback) {
      const step = this.currentStep;

      if (this.grid.kick[step]) this.audioEngine.triggerKick();
      if (this.grid.snare[step]) this.audioEngine.triggerSnare();
      if (this.grid.hihat[step]) this.audioEngine.triggerHiHat();
      if (this.grid.synth[step]) {
        const note = this.synthSequenceNotes[step % this.synthSequenceNotes.length];
        const freqMap = { 'C4': 261.63, 'D4': 293.66, 'E4': 329.63, 'F4': 349.23, 'G4': 392.00, 'A4': 440.00, 'B4': 493.88, 'C5': 523.25 };
        this.audioEngine.noteOn(note, freqMap[note] || 261.63);
        setTimeout(() => this.audioEngine.noteOff(note), 150);
      }

      if (stepCallback) stepCallback(step);

      this.currentStep = (this.currentStep + 1) % 16;
    }
  }

  // --------------------------------------------------------------------------
  // 4. UI CONTROLLER
  // --------------------------------------------------------------------------
  class UIController {
    constructor(audioEngine, visualizer, sequencer) {
      this.audio = audioEngine;
      this.visualizer = visualizer;
      this.sequencer = sequencer;

      this.currentOctave = 4;
      this.keyFrequencyMap = {};
      this.keyboardShortcuts = {
        'a': 'C', 'w': 'C#', 's': 'D', 'e': 'D#', 'd': 'E', 'f': 'F',
        't': 'F#', 'g': 'G', 'y': 'G#', 'h': 'A', 'u': 'A#', 'j': 'B', 'k': 'C_next'
      };

      this.presets = {
        cyberpunk: {
          waveType: 'sawtooth', octave: 0, detune: 0, attack: 0.02, decay: 0.25, sustain: 0.5, release: 0.6,
          filterType: 'lowpass', cutoff: 4500, resonance: 4.0, delayTime: 0.25, delayFeedback: 0.4, distortion: 15, reverb: 0.25
        },
        ambient: {
          waveType: 'sine', octave: 1, detune: 5, attack: 0.8, decay: 1.2, sustain: 0.8, release: 2.5,
          filterType: 'lowpass', cutoff: 1800, resonance: 1.2, delayTime: 0.5, delayFeedback: 0.6, distortion: 0, reverb: 0.7
        },
        retrowave: {
          waveType: 'square', octave: -1, detune: -10, attack: 0.01, decay: 0.4, sustain: 0.4, release: 0.4,
          filterType: 'lowpass', cutoff: 2200, resonance: 3.0, delayTime: 0.2, delayFeedback: 0.3, distortion: 8, reverb: 0.2
        },
        cosmic: {
          waveType: 'triangle', octave: 1, detune: 12, attack: 0.05, decay: 0.3, sustain: 0.7, release: 1.2,
          filterType: 'bandpass', cutoff: 3200, resonance: 5.0, delayTime: 0.33, delayFeedback: 0.5, distortion: 2, reverb: 0.5
        }
      };
    }

    init() {
      this.setupStartOverlay();
      this.renderPianoKeys();
      this.renderSequencerUI();
      this.bindControls();
      this.bindKeyboardShortcuts();
    }

    setupStartOverlay() {
      const overlay = document.getElementById('start-overlay');
      const startBtn = document.getElementById('btn-start-audio');
      const statusDot = document.querySelector('.status-dot');
      const statusText = document.querySelector('.status-text');

      if (startBtn) {
        startBtn.addEventListener('click', () => {
          this.audio.init();
          if (overlay) overlay.style.display = 'none';
          if (statusDot) statusDot.style.backgroundColor = '#00f5d4';
          if (statusText) statusText.textContent = 'Engine Active';
        });
      }
    }

    renderPianoKeys() {
      const container = document.getElementById('piano-keys');
      if (!container) return;
      container.innerHTML = '';

      const notes = [
        { note: 'C', isBlack: false },
        { note: 'C#', isBlack: true, offsetLeft: '6.5%' },
        { note: 'D', isBlack: false },
        { note: 'D#', isBlack: true, offsetLeft: '20.5%' },
        { note: 'E', isBlack: false },
        { note: 'F', isBlack: false },
        { note: 'F#', isBlack: true, offsetLeft: '48.5%' },
        { note: 'G', isBlack: false },
        { note: 'G#', isBlack: true, offsetLeft: '62.5%' },
        { note: 'A', isBlack: false },
        { note: 'A#', isBlack: true, offsetLeft: '76.5%' },
        { note: 'B', isBlack: false },
        { note: 'C_next', isBlack: false, label: 'C+' }
      ];

      const baseFreqs = {
        'C': 261.63, 'C#': 277.18, 'D': 293.66, 'D#': 311.13, 'E': 329.63,
        'F': 349.23, 'F#': 369.99, 'G': 392.00, 'G#': 415.30, 'A': 440.00,
        'A#': 466.16, 'B': 493.88, 'C_next': 523.25
      };

      this.keyFrequencyMap = baseFreqs;

      notes.forEach(item => {
        const keyEl = document.createElement('div');
        keyEl.className = item.isBlack ? 'key-black' : 'key-white';
        keyEl.dataset.note = item.note;
        keyEl.textContent = item.label || item.note;

        if (item.isBlack && item.offsetLeft) {
          keyEl.style.left = item.offsetLeft;
        }

        const triggerOn = (e) => {
          e.preventDefault();
          this.playNote(item.note, keyEl);
        };

        const triggerOff = (e) => {
          e.preventDefault();
          this.stopNote(item.note, keyEl);
        };

        keyEl.addEventListener('mousedown', triggerOn);
        keyEl.addEventListener('mouseup', triggerOff);
        keyEl.addEventListener('mouseleave', triggerOff);

        keyEl.addEventListener('touchstart', triggerOn);
        keyEl.addEventListener('touchend', triggerOff);

        container.appendChild(keyEl);
      });
    }

    playNote(noteName, keyEl) {
      const freq = this.keyFrequencyMap[noteName];
      if (!freq) return;

      if (keyEl) keyEl.classList.add('active');
      this.audio.noteOn(noteName, freq);
    }

    stopNote(noteName, keyEl) {
      if (keyEl) keyEl.classList.remove('active');
      this.audio.noteOff(noteName);
    }

    bindKeyboardShortcuts() {
      window.addEventListener('keydown', (e) => {
        if (e.repeat || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
        const key = e.key.toLowerCase();
        if (this.keyboardShortcuts[key]) {
          const noteName = this.keyboardShortcuts[key];
          const keyEl = document.querySelector(`[data-note="${noteName}"]`);
          this.playNote(noteName, keyEl);
        }
      });

      window.addEventListener('keyup', (e) => {
        const key = e.key.toLowerCase();
        if (this.keyboardShortcuts[key]) {
          const noteName = this.keyboardShortcuts[key];
          const keyEl = document.querySelector(`[data-note="${noteName}"]`);
          this.stopNote(noteName, keyEl);
        }
      });
    }

    renderSequencerUI() {
      const tracks = ['kick', 'snare', 'hihat', 'synth'];
      tracks.forEach(track => {
        const rowContainer = document.getElementById(`seq-${track}-steps`);
        if (!rowContainer) return;
        rowContainer.innerHTML = '';

        for (let step = 0; step < 16; step++) {
          const btn = document.createElement('button');
          btn.className = 'step-btn';
          if (this.sequencer.grid[track][step]) {
            btn.classList.add('active');
          }

          btn.addEventListener('click', () => {
            this.sequencer.toggleStep(track, step);
            btn.classList.toggle('active');
          });

          rowContainer.appendChild(btn);
        }
      });

      const playBtn = document.getElementById('btn-seq-play');
      const clearBtn = document.getElementById('btn-seq-clear');
      const bpmInput = document.getElementById('seq-bpm');

      if (playBtn) {
        playBtn.addEventListener('click', () => {
          if (this.sequencer.isPlaying) {
            this.sequencer.stop();
            playBtn.textContent = '▶ PLAY';
            playBtn.classList.remove('btn-danger');
            playBtn.classList.add('btn-primary');
            document.querySelectorAll('.step-btn').forEach(b => b.classList.remove('playing'));
          } else {
            playBtn.textContent = '⏹ STOP';
            playBtn.classList.remove('btn-primary');
            playBtn.classList.add('btn-danger');
            this.sequencer.start((currentStep) => {
              this.highlightSequencerStep(currentStep);
            });
          }
        });
      }

      if (clearBtn) {
        clearBtn.addEventListener('click', () => {
          this.sequencer.clear();
          document.querySelectorAll('.step-btn').forEach(b => b.classList.remove('active'));
        });
      }

      if (bpmInput) {
        bpmInput.addEventListener('change', (e) => {
          this.sequencer.setBpm(parseInt(e.target.value, 10));
        });
      }
    }

    highlightSequencerStep(step) {
      const tracks = ['kick', 'snare', 'hihat', 'synth'];
      tracks.forEach(track => {
        const row = document.getElementById(`seq-${track}-steps`);
        if (!row) return;
        const children = row.children;
        for (let i = 0; i < children.length; i++) {
          if (i === step) children[i].classList.add('playing');
          else children[i].classList.remove('playing');
        }
      });
    }

    bindControls() {
      document.querySelectorAll('.wave-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.wave-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.audio.setParam('waveType', btn.dataset.wave);
        });
      });

      document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.audio.setParam('filterType', btn.dataset.filter);
        });
      });

      const sliderBindings = [
        { id: 'param-octave', valId: 'val-octave', param: 'octave', format: v => v },
        { id: 'param-detune', valId: 'val-detune', param: 'detune', format: v => `${v} cents` },
        { id: 'param-attack', valId: 'val-attack', param: 'attack', format: v => `${v}s` },
        { id: 'param-decay', valId: 'val-decay', param: 'decay', format: v => `${v}s` },
        { id: 'param-sustain', valId: 'val-sustain', param: 'sustain', format: v => `${parseFloat(v).toFixed(2)}` },
        { id: 'param-release', valId: 'val-release', param: 'release', format: v => `${v}s` },
        { id: 'param-cutoff', valId: 'val-cutoff', param: 'cutoff', format: v => `${v} Hz` },
        { id: 'param-reso', valId: 'val-reso', param: 'resonance', format: v => `${v}` },
        { id: 'param-delay-time', valId: 'val-delay-time', param: 'delayTime', format: v => `${v}s` },
        { id: 'param-delay-fb', valId: 'val-delay-fb', param: 'delayFeedback', format: v => `${Math.round(v * 100)}%` },
        { id: 'param-drive', valId: 'val-drive', param: 'distortion', format: v => `${v}%` },
        { id: 'param-reverb', valId: 'val-reverb', param: 'reverb', format: v => `${Math.round(v * 100)}%` },
        { id: 'param-master-vol', valId: 'val-master-vol', param: 'masterVolume', format: v => `${Math.round(v * 100)}%` }
      ];

      sliderBindings.forEach(item => {
        const input = document.getElementById(item.id);
        const valDisp = document.getElementById(item.valId);
        if (input) {
          input.addEventListener('input', (e) => {
            const val = parseFloat(e.target.value);
            this.audio.setParam(item.param, val);
            if (valDisp) valDisp.textContent = item.format(val);
          });
        }
      });

      const presetSelect = document.getElementById('preset-select');
      if (presetSelect) {
        presetSelect.addEventListener('change', (e) => {
          const patch = this.presets[e.target.value];
          if (patch) this.applyPatch(patch);
        });
      }

      document.querySelectorAll('.hud-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.hud-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.visualizer.mode = btn.dataset.mode;
        });
      });

      document.querySelectorAll('.palette-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.palette-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this.visualizer.palette = btn.dataset.palette;
          document.body.className = `theme-${btn.dataset.palette}`;
        });
      });

      const recordBtn = document.getElementById('btn-record');
      const recordText = document.getElementById('record-text');
      if (recordBtn) {
        recordBtn.addEventListener('click', () => {
          if (!this.audio.isRecording) {
            this.audio.startRecording();
            recordBtn.classList.add('recording');
            if (recordText) recordText.textContent = 'Stop & Save';
          } else {
            this.audio.stopRecording();
            recordBtn.classList.remove('recording');
            if (recordText) recordText.textContent = 'Record WAV';
          }
        });
      }

      const exportBtn = document.getElementById('btn-export-json');
      if (exportBtn) {
        exportBtn.addEventListener('click', () => {
          const patchJson = JSON.stringify(this.audio.params, null, 2);
          const blob = new Blob([patchJson], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `Melovexa_Patch_${Date.now()}.json`;
          a.click();
        });
      }

      const fullBtn = document.getElementById('btn-fullscreen');
      if (fullBtn) {
        fullBtn.addEventListener('click', () => {
          if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen();
          } else if (document.exitFullscreen) {
            document.exitFullscreen();
          }
        });
      }
    }

    applyPatch(patch) {
      Object.keys(patch).forEach(key => {
        this.audio.setParam(key, patch[key]);
      });

      const paramInputMap = {
        octave: 'param-octave', detune: 'param-detune', attack: 'param-attack', decay: 'param-decay',
        sustain: 'param-sustain', release: 'param-release', cutoff: 'param-cutoff', resonance: 'param-reso',
        delayTime: 'param-delay-time', delayFeedback: 'param-delay-fb', distortion: 'param-drive', reverb: 'param-reverb'
      };

      Object.keys(paramInputMap).forEach(key => {
        const el = document.getElementById(paramInputMap[key]);
        if (el && patch[key] !== undefined) {
          el.value = patch[key];
          el.dispatchEvent(new Event('input'));
        }
      });

      if (patch.waveType) {
        const waveBtn = document.querySelector(`[data-wave="${patch.waveType}"]`);
        if (waveBtn) waveBtn.click();
      }
    }
  }

  // --------------------------------------------------------------------------
  // 5. MAIN INITIALIZER
  // --------------------------------------------------------------------------
  document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('visual-canvas');
    const scopeCanvas = document.getElementById('scope-canvas');
    const fpsMeter = document.getElementById('fps-meter');

    const audio = new AudioEngine();
    const visualizer = new VisualizerEngine(canvas, scopeCanvas, audio);
    const sequencer = new StepSequencer(audio);
    const ui = new UIController(audio, visualizer, sequencer);

    ui.init();

    visualizer.startLoop((fps) => {
      if (fpsMeter) {
        fpsMeter.textContent = `${fps} FPS`;
      }
    });

    console.log('⚡Melovexa Initialized Successfully!');
  });
})();
