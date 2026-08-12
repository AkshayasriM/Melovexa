import { AudioEngine } from './audioEngine.js';
import { VisualizerEngine } from './visualizerEngine.js';
import { StepSequencer } from './sequencer.js';
import { UIController } from './uiController.js';
document.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('visual-canvas');
  const scopeCanvas = document.getElementById('scope-canvas');
  const fpsMeter = document.getElementById('fps-meter');
  // Initialize Core Engines
  const audio = new AudioEngine();
  const visualizer = new VisualizerEngine(canvas, scopeCanvas, audio);
  const sequencer = new StepSequencer(audio);
  const ui = new UIController(audio, visualizer, sequencer);
  // Initialize UI & Bindings
  ui.init();
  // Start 60 FPS Visualizer Render Loop
  visualizer.startLoop((fps) => {
    if (fpsMeter) {
      fpsMeter.textContent = `${fps} FPS`;
    }
  });
  console.log('⚡ Melovexa Initialized Successfully!');
});