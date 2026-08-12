export class AudioEngine {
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
    // Active playing polyphonic note nodes
    this.activeVoices = new Map();
    // Default Patch Parameters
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
    // Master Gain Node
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.params.masterVolume, this.ctx.currentTime);
    // Analyser Node (for visuals & oscilloscope)
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.8;
    // Biquad Filter Node
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = this.params.filterType;
    this.filter.frequency.setValueAtTime(this.params.cutoff, this.ctx.currentTime);
    this.filter.Q.setValueAtTime(this.params.resonance, this.ctx.currentTime);
    this.delayNode = this.ctx.createDelay();
    this.delayNode.delayTime.setValueAtTime(this.params.delayTime, this.ctx.currentTime);
    this.delayFeedback = this.ctx.createGain();
    this.delayFeedback.gain.setValueAtTime(this.params.delayFeedback, this.ctx.currentTime);
    // Delay Feedback Loop
    this.delayNode.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    // Distortion Node
    this.distortionNode = this.ctx.createWaveShaper();
    this.distortionNode.curve = this.makeDistortionCurve(this.params.distortion);
    // Reverb Impulse Response Simulator (Synthetic Reverb buffer)
    this.convolverNode = this.ctx.createConvolver();
    this.convolverNode.buffer = this.createImpulseResponse(2.0, 2.0);
    this.reverbGain = this.ctx.createGain();
    this.reverbGain.gain.setValueAtTime(this.params.reverb, this.ctx.currentTime);
    // Recording Destination Node
    this.destNode = this.ctx.createMediaStreamDestination();
    // Signal Routing Graph:
    // Voices -> Filter -> Distortion -> MasterGain -> Analyser -> Output & Recording
    // Delay & Reverb Dry/Wet Routing
    this.filter.connect(this.distortionNode);
    this.distortionNode.connect(this.masterGain);
// Wet FX Branch
    this.distortionNode.connect(this.delayNode);
    this.delayNode.connect(this.masterGain);
    this.distortionNode.connect(this.convolverNode);
    this.convolverNode.connect(this.reverbGain);
    this.reverbGain.connect(this.masterGain);
    // Master Output & Analyser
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
  // Play Note (Trigger Envelope & Oscillator)
  noteOn(noteName, freq) {
    if (!this.isInitialized) this.init();
    this.ensureContext();
 // Calculate actual frequency with octave & detune offsets
    const octaveMultiplier = Math.pow(2, this.params.octave);
    const detunedFreq = freq * octaveMultiplier * Math.pow(2, this.params.detune / 1200);
    // Stop existing voice if note re-triggered
    if (this.activeVoices.has(noteName)) {
      this.noteOff(noteName);
    }
    const now = this.ctx.currentTime;
    // Primary Oscillator
    const osc = this.ctx.createOscillator();
    osc.type = this.params.waveType;
    osc.frequency.setValueAtTime(detunedFreq, now);
    // Secondary Sub-Oscillator (Adds warmth)
    const subOsc = this.ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(detunedFreq / 2, now);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.3, now);
    subOsc.connect(subGain);
// Voice Gain Node (ADSR Envelope)
    const voiceGain = this.ctx.createGain();
    voiceGain.gain.setValueAtTime(0, now);
    // Attack
    voiceGain.gain.linearRampToValueAtTime(0.8, now + Math.max(0.001, this.params.attack));
    // Decay to Sustain
    voiceGain.gain.exponentialRampToValueAtTime(
      Math.max(0.001, this.params.sustain * 0.8),
      now + this.params.attack + this.params.decay
    );
    // Connect to Filter
    osc.connect(voiceGain);
    subGain.connect(voiceGain);
    voiceGain.connect(this.filter);
    osc.start(now);
    subOsc.start(now);
    this.activeVoices.set(noteName, { osc, subOsc, voiceGain, startTime: now });
  }
// Release Note
  noteOff(noteName) {
    if (!this.activeVoices.has(noteName)) return;
    const voice = this.activeVoices.get(noteName);
    const now = this.ctx.currentTime;
    // Release phase
    voice.voiceGain.gain.cancelScheduledValues(now);
    voice.voiceGain.gain.setValueAtTime(voice.voiceGain.gain.value, now);
    voice.voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + this.params.release);
    voice.osc.stop(now + this.params.release + 0.05);
    voice.subOsc.stop(now + this.params.release + 0.05);
    this.activeVoices.delete(noteName);
  }
  // Drum Sound Generators for Step Sequencer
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
    // Noise buffer
    const bufferSize = this.ctx.sampleRate * 0.2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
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
  // Distortion Curve Helper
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
// Reverb Impulse Response Generator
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
  // Parameter Updates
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
  this.distortionNode.curve = this.makeDistortionCurve(value);
    } else if (name === 'reverb') {
      this.reverbGain.gain.setValueAtTime(value, now);
    } else if (name === 'filterType') {
      this.filter.type = value;
    }
}
  // Audio Recording (WAV/WebM)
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

