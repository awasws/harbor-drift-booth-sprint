// Harbor Drift — synthesized sound effects (WebAudio, no audio files).
'use strict';
const HD = window.HD;
HD.audio = {
  ctx: null,
  ensure() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* silent */ } }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.ctx.destination); o.start(t); o.stop(t + dur);
  },
  count(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.07); },
  pickup() { this.tone(660, 0.12, 'triangle', 0.08, 990); },
  boost() { this.tone(220, 0.45, 'sawtooth', 0.05, 880); },
  shield() { this.tone(520, 0.3, 'sine', 0.08, 780); },
  drop() { this.tone(300, 0.2, 'sine', 0.06, 140); },
  spin() { this.tone(700, 0.5, 'square', 0.06, 160); },
  coin(n) { this.tone(880 + (n || 0) * 60, 0.09, 'square', 0.045, 1320 + (n || 0) * 60); },
  star() { [784, 988, 1175, 1568].forEach((f, i) => setTimeout(() => this.tone(f, 0.16, 'square', 0.05), i * 70)); },
  magnet() { this.tone(440, 0.35, 'sine', 0.07, 880); },
  rocket() { this.tone(300, 0.5, 'sawtooth', 0.05, 1200); },
  menuMove() { this.tone(520, 0.07, 'triangle', 0.05); },
  menuPick() { this.tone(660, 0.12, 'triangle', 0.07, 990); },
  // cheerful harbour shanty loop: bass + arpeggio, all synthesized.
  // Called every frame; schedules notes ahead on a 16th-note grid.
  music(on) {
    if (!this.ctx || this.muted) { this.nextNote = 0; return; }
    if (!on) { this.nextNote = 0; return; }
    const stepDur = 60 / (this.intense ? 152 : 132) / 2;                 // 132bpm eighth notes
    if (!this.nextNote || this.nextNote < this.ctx.currentTime) {
      this.nextNote = this.ctx.currentTime + 0.05; this.step = 0;
    }
    const bass = [131, 0, 196, 0, 147, 0, 196, 0, 165, 0, 247, 0, 196, 0, 147, 0];
    const arp  = [523, 659, 784, 659, 587, 740, 880, 740, 659, 784, 988, 784, 880, 784, 659, 587];
    while (this.nextNote < this.ctx.currentTime + 0.18) {
      const i = this.step % 16, when = this.nextNote;
      const play = (freq, type, vol, dur) => {
        if (!freq) return;
        const o = this.ctx.createOscillator(), g = this.ctx.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(vol, when);
        g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
        o.connect(g).connect(this.ctx.destination); o.start(when); o.stop(when + dur);
      };
      play(bass[i], 'triangle', 0.055, stepDur * 1.8);
      play(arp[i], 'square', 0.016, stepDur * 0.95);
      this.nextNote += stepDur; this.step++;
    }
  },
  noise(dur, vol, freq) {
    if (!this.ctx || this.muted) return;
    const len = Math.floor(this.ctx.sampleRate * dur), buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random()*2-1) * (1 - i/len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const filt = this.ctx.createBiquadFilter(); filt.type='lowpass'; filt.frequency.value = freq || 900;
    const g = this.ctx.createGain(); g.gain.value = vol || 0.16;
    src.connect(filt).connect(g).connect(this.ctx.destination); src.start();
  },
  thunder() { this.noise(0.85, 0.24, 520); this.tone(72, 0.8, 'sine', 0.14, 38); },
  explosion() { this.noise(0.65, 0.26, 720); this.tone(58, 0.65, 'sine', 0.18, 30); },
  giant() { [98,147,196,294].forEach((f,i)=>setTimeout(()=>this.tone(f,0.32,'sawtooth',0.08),i*95)); },
  golden() { [1046,1318,1568,2093,2637].forEach((f,i)=>setTimeout(()=>this.tone(f,0.22,'triangle',0.07),i*75)); },
  alarm() { [880,660,880,660].forEach((f,i)=>setTimeout(()=>this.tone(f,0.16,'square',0.07),i*150)); },
  crowd() { this.noise(1.4, 0.05, 1800); },
  finish() { this.crowd(); [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.35, 'triangle', 0.09), i * 140)); },
  engineOff() { if (this.engGain) this.engGain.gain.value = 0; this.intense = false; },
  // little two-stroke engine hum whose pitch follows the player's speed
  engine(speedFrac, boosting) {
    if (!this.ctx || this.muted) { if (this.engGain) this.engGain.gain.value = 0; return; }
    if (!this.eng) {
      this.eng = this.ctx.createOscillator(); this.engGain = this.ctx.createGain();
      this.eng.type = 'sawtooth'; this.engGain.gain.value = 0.0;
      const filt = this.ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 900;
      this.eng.connect(filt).connect(this.engGain).connect(this.ctx.destination);
      this.eng.start();
    }
    const t = this.ctx.currentTime;
    this.eng.frequency.setTargetAtTime(55 + speedFrac * 165 + (boosting ? 40 : 0), t, 0.06);
    this.engGain.gain.setTargetAtTime(0.018 + speedFrac * 0.02, t, 0.1);
  }
};
