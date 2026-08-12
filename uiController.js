export class UIController {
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
    this.activeKeyMap = new Map();
    // Preset configurations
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
    startBtn.addEventListener('click', () => {
      this.audio.init();
      overlay.style.display = 'none';
      if (statusDot) statusDot.style.backgroundColor = '#00f5d4';
      if (statusText) statusText.textContent = 'Engine Active';
    });
  }
    // Piano Key Setup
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
    // Standard A440 tuning base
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
      // Mouse & Touch events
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
  // Keyboard Shortcuts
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
  // Render 16-Step Sequencer Grid UI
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
    // Sequencer Actions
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
  // Bind All Range Inputs, Preset Switchers & Buttons
  bindControls() {
    // Waveform Buttons
    document.querySelectorAll('.wave-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.wave-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.audio.setParam('waveType', btn.dataset.wave);
      });
    });
        // Filter Type Buttons
    document.querySelectorAll('.filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.audio.setParam('filterType', btn.dataset.filter);
      });
    });
    // Range Sliders with Live Display update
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
    // Presets Dropdown
    const presetSelect = document.getElementById('preset-select');
    if (presetSelect) {
      presetSelect.addEventListener('change', (e) => {
        const patch = this.presets[e.target.value];
        if (patch) this.applyPatch(patch);
      });
    }
    // Visualizer HUD Buttons
    document.querySelectorAll('.hud-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.hud-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.visualizer.mode = btn.dataset.mode;
      });
    });
    // Color Palette Buttons
    document.querySelectorAll('.palette-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.palette-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.visualizer.palette = btn.dataset.palette;
        document.body.className = `theme-${btn.dataset.palette}`;
      });
    });
    // Record Audio Button
    const recordBtn = document.getElementById('btn-record');
    const recordText = document.getElementById('record-text');
    if (recordBtn) {
      recordBtn.addEventListener('click', () => {
        if (!this.audio.isRecording) {
          this.audio.startRecording();
          recordBtn.classList.add('recording');
          recordText.textContent = 'Stop & Save';
        } else {
          this.audio.stopRecording();
          recordBtn.classList.remove('recording');
          recordText.textContent = 'Record WAV';
        }
      });
    }
    // Save Patch JSON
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
    // Fullscreen Toggle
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
    // Update Slider inputs & displays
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
    // Waveform button state
    if (patch.waveType) {
      const waveBtn = document.querySelector(`[data-wave="${patch.waveType}"]`);
      if (waveBtn) waveBtn.click();
    }
  }
}
