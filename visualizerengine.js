export class VisualizerEngine {
  constructor(canvas, scopeCanvas, audioEngine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scopeCanvas = scopeCanvas;
    this.scopeCtx = scopeCanvas.getContext('2d');
    this.audioEngine = audioEngine;
    this.mode = 'nebula'; // 'nebula', 'matrix', 'pulsar', 'spectrum'
    this.palette = 'cyber';
    this.particles = [];
    this.numParticles = 120;
    this.fps = 60;
    this.lastFrameTime = performance.now();
    // Resize canvas dynamically
    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());
    this.initParticles();
  }
  resizeCanvas() {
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
        x: Math.random() * this.width,
        y: Math.random() * this.height,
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
      // Calculate FPS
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
    const colors = this.getColors();
    // Dark semi-transparent fade for motion trail blur
    ctx.fillStyle = 'rgba(6, 8, 16, 0.25)';
    ctx.fillRect(0, 0, width, height);
    if (!this.audioEngine.analyser) {
      this.renderIdleGrid();
      return;
    }
    // Get Frequency and Time Domain Data from Audio Engine
    const bufferLength = this.audioEngine.analyser.frequencyBinCount;
    const freqArray = new Uint8Array(bufferLength);
    const timeArray = new Uint8Array(bufferLength);
    this.audioEngine.analyser.getByteFrequencyData(freqArray);
    this.audioEngine.analyser.getByteTimeDomainData(timeArray);
    // Calculate Average Energy & Bass Peak
    let totalEnergy = 0;
    let bassEnergy = 0;
    for (let i = 0; i < bufferLength; i++) {
      totalEnergy += freqArray[i];
      if (i < 20) bassEnergy += freqArray[i];
    }
    const avgEnergy = totalEnergy / bufferLength;
const normBass = (bassEnergy / 20) / 255;
    // Render active mode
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
  // Mode 1: Cyber Nebula Particle Cloud
  renderNebula(freqArray, bass, colors) {
    const { ctx, width, height } = this;
    const centerX = width / 2;
    const centerY = height / 2;
    this.particles.forEach((p, idx) => {
      p.angle += p.speed * (1 + bass * 2);
      const freqVal = (freqArray[idx % freqArray.length] || 0) / 255;
      // Force radial expansion on audio hit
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
    // Central Audio Core Ring
    ctx.beginPath();
    ctx.arc(centerX, centerY, 50 + bass * 40, 0, Math.PI * 2);
    ctx.strokeStyle = colors.c1;
    ctx.lineWidth = 3 + bass * 6;
    ctx.shadowBlur = 20;
    ctx.shadowColor = colors.c2;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  // Mode 2: Spatial Soundwave Matrix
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
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  // Mode 3: Audio Pulsar Concentric Rings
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
  // Mode 4: Equalizer Grid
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
  // Render Master Scope Canvas in Right Panel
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
