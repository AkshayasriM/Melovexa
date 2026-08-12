export class StepSequencer {
  constructor(audioEngine) {
    this.audioEngine = audioEngine;
    this.bpm = 120;
    this.isPlaying = false;
    this.currentStep = 0;
    this.timerId = null;
    // 16 steps per track
    this.grid = {
      kick: new Array(16).fill(false),
      snare: new Array(16).fill(false),
      hihat: new Array(16).fill(false),
      synth: new Array(16).fill(false)
    };
    // Pre-populate a catchy default rhythm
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
}