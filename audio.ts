/* Звук целиком синтезируется в браузере: никаких внешних файлов. */
import { BOSS, LOSE, THEME, WIN, bossStep, midi, themeStep, type Out } from './songs';
import { SUSTAIN, renderDrum, renderInst, renderRoom, type Drum, type Inst } from './synth';

export type Sfx =
  | 'click' | 'tap' | 'coin' | 'buy' | 'level' | 'unlock' | 'can' | 'heart' | 'poor'
  | 'pop' | 'tick' | 'win' | 'mail' | 'whoosh' | 'vip' | 'build' | 'bite' | 'splat' | 'talk' | 'roar' | 'star' | 'broom'
  | 'hit' | 'crit' | 'parry' | 'slam' | 'charge' | 'ultra' | 'ice' | 'count' | 'go' | 'hurt';

const NOTE: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const freq = (n: string) => {
  const m = /^([A-G]#?)(\d)$/.exec(n)!;
  return 440 * 2 ** ((NOTE[m[1]] + (Number(m[2]) - 4) * 12 - 9) / 12);
};

/** Микшер: громкость, панорама и посыл в зал для каждого канала. */
export const MIX: Record<string, [number, number, number]> = {
  lead: [0.5, 0.08, 0.22], second: [0.34, -0.25, 0.2], spark: [0.3, 0.35, 0.3], chords: [0.3, -0.3, 0.1], bass: [0.5, 0, 0.02], horns: [0.2, 0.2, 0.25], drums: [0.44, 0, 0.06],
  hero: [0.46, 0.05, 0.35], ostinato: [0.4, -0.22, 0.18], high: [0.26, 0.32, 0.3], low: [0.4, 0, 0.1], choir: [0.3, 0, 0.5],
};
/** Каждый город играет ту же мелодию своим голосом и в своей тональности. */
const CITY: [Inst, number][] = [['whistle', 0], ['koto', 2], ['steel', -2], ['accord', -4], ['bells', 3], ['vibes', -5]];

class Sound {
  private ctx: AudioContext | null = null;
  private fxGain!: GainNode;
  private musGain!: GainNode;
  private room!: ConvolverNode;
  private channels = new Map<string, GainNode>();
  private noiseBuf!: AudioBuffer;
  private cache = new Map<string, AudioBuffer>();
  private step = 0;
  private nextAt = 0;
  private last: Partial<Record<Sfx, number>> = {};
  private mode: 'theme' | 'boss' | 'rest' = 'theme';
  private heat = 0;
  private lead: Inst = 'whistle';
  private key = 0;
  sfxOn = true;
  musicOn = true;
  /** В усадьбе и режиме декора барабаны отдыхают. */
  calm = false;
  /** Идут последние секунды дуэли. */
  hurry = false;

  /** Вызывается из первого жеста игрока: иначе браузер не даст включить звук. */
  init() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    const c = this.ctx;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.16;
    comp.connect(c.destination);
    this.fxGain = c.createGain();
    this.fxGain.gain.value = 0.55;
    this.fxGain.connect(comp);
    this.musGain = c.createGain();
    this.musGain.gain.value = this.musicOn ? 1 : 0;
    this.musGain.connect(comp);
    this.room = c.createConvolver();
    const [l, r] = renderRoom(1.5, c.sampleRate, 3600);
    const ir = c.createBuffer(2, l.length, c.sampleRate);
    ir.getChannelData(0).set(l);
    ir.getChannelData(1).set(r);
    this.room.buffer = ir;
    this.room.connect(this.musGain);
    for (const [name, [vol, pan, send]] of Object.entries(MIX)) {
      const g = c.createGain();
      g.gain.value = vol;
      const p = c.createStereoPanner();
      p.pan.value = pan;
      g.connect(p).connect(this.musGain);
      const s = c.createGain();
      s.gain.value = send;
      g.connect(s).connect(this.room);
      this.channels.set(name, g);
    }
    this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.nextAt = c.currentTime + 0.12;
    window.setInterval(() => this.schedule(), 60);
    this.warm('theme');
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void c.suspend();
      else void c.resume();
    });
  }

  setMusic(on: boolean) {
    this.musicOn = on;
    if (this.ctx) this.musGain.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.12);
  }
  setCity(n: number) {
    [this.lead, this.key] = CITY[n % CITY.length];
    this.warm('theme');
  }
  /** Заранее считает нужные звуки маленькими порциями, чтобы музыка не дёргала кадры. */
  warm(what: 'theme' | 'boss') {
    const c = this.ctx;
    if (!c) return;
    const boss = what === 'boss';
    const total = boss ? 256 * 3 : THEME.steps;
    let k = 0;
    const work = () => {
      const end = performance.now() + 5;
      while (k < total && performance.now() < end) {
        const heat = 1 + Math.floor(k / 256);
        const len = 60 / (boss ? BOSS.bpm[heat] : THEME.bpm) / 4;
        const out: Out = {
          note: (_ch, inst, m, l) => {
            const q = SUSTAIN.has(inst) ? Math.max(0.06, Math.round(l * len * 0.94 * 25) / 25) : 0;
            this.buffer(`${inst}:${m}:${q}`, () => renderInst(inst, m, q, c.sampleRate));
          },
          drum: (d) => this.buffer(`d:${d}`, () => renderDrum(d, c.sampleRate)),
        };
        if (boss) bossStep(k % 256, out, heat, false);
        else themeStep(k, out, { lead: this.lead, key: this.key, calm: false });
        k++;
      }
      if (k < total) setTimeout(work, 24);
    };
    work();
  }

  /* ---------- проигрывание готовых звуков ---------- */
  private buffer(key: string, make: () => Float32Array) {
    const hit = this.cache.get(key);
    if (hit) return hit;
    const data = make();
    const b = this.ctx!.createBuffer(1, data.length, this.ctx!.sampleRate);
    b.getChannelData(0).set(data);
    this.cache.set(key, b);
    return b;
  }
  private playBuf(b: AudioBuffer, at: number, vol: number, out: AudioNode, rate = 1) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = b;
    s.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = vol;
    s.connect(g).connect(out);
    s.start(Math.max(at, c.currentTime));
  }
  private drum(d: Drum, at: number, vol: number, out?: AudioNode, rate = 1) {
    this.playBuf(this.buffer(`d:${d}`, () => renderDrum(d, this.ctx!.sampleRate)), at, vol, out ?? this.channels.get('drums')!, rate);
  }
  private note(ch: string, inst: Inst, m: number, sec: number, at: number, vol: number) {
    const q = SUSTAIN.has(inst) ? Math.max(0.06, Math.round(sec * 25) / 25) : 0;
    this.playBuf(this.buffer(`${inst}:${m}:${q}`, () => renderInst(inst, m, q, this.ctx!.sampleRate)), at, vol, this.channels.get(ch)!);
  }

  /* ---------- сцены ---------- */
  /** Мирная тема города. */
  theme() {
    this.mode = 'theme';
    this.step = 128;
    this.hurry = false;
    this.nextAt = Math.max(this.nextAt, (this.ctx?.currentTime ?? 0) + 0.05);
  }
  /** Музыка дуэли; накал 0–3 меняется прямо на ходу, с ударом и новой волной. */
  boss(heat: number) {
    const fresh = this.mode !== 'boss' || (this.heat === 0 && heat > 0);
    if (this.mode === 'boss' && this.heat === heat) return;
    this.mode = 'boss';
    this.heat = heat;
    if (fresh || heat > 1) this.step = heat >= 3 ? 128 : 0;
    if (!this.ctx || !this.musicOn) return;
    if (fresh) this.nextAt = this.ctx.currentTime + 0.05;
    this.drum('boom', this.nextAt, heat ? 0.9 : 0.5);
    if (heat) this.drum('crash', this.nextAt, 0.6);
  }
  /** Фанфары победы или тихий финал, затем возвращается мирная тема. */
  finish(win: boolean) {
    this.mode = 'rest';
    this.hurry = false;
    const c = this.ctx;
    if (!c) return;
    const len = 60 / (win ? 138 : 92) / 4;
    const t = c.currentTime + 0.1;
    if (this.musicOn) {
      for (const [s, ch, inst, n, l, v] of win ? WIN : LOSE) this.note(ch, inst, midi(n), l * len * 0.95, t + s * len, v);
      if (win) {
        this.drum('crash', t + 12 * len, 0.7);
        for (const s of [0, 2, 4, 6, 10, 11, 12]) this.drum('taiko', t + s * len, 0.8);
      }
    }
    setTimeout(() => this.mode === 'rest' && this.theme(), win ? 4600 : 4200);
  }

  private schedule() {
    const c = this.ctx!;
    if (c.state !== 'running' || this.mode === 'rest') {
      this.nextAt = c.currentTime + 0.05;
      return;
    }
    if (this.nextAt < c.currentTime - 0.4) this.nextAt = c.currentTime + 0.05;
    while (this.nextAt < c.currentTime + 0.24) {
      const boss = this.mode === 'boss';
      const bpm = boss ? BOSS.bpm[this.heat] * (this.hurry ? 1.06 : 1) : THEME.bpm;
      const len = 60 / bpm / 4;
      const at = this.nextAt + (!boss && this.step % 2 ? len * THEME.swing * 4 : 0);
      if (this.musicOn) {
        const out: Out = {
          note: (ch, inst, m, l, v, late = 0) => this.note(ch, inst, m, l * len * 0.94, at + late, v),
          drum: (d, v, late = 0) => this.drum(d, at + late, v),
        };
        if (boss) bossStep(this.step % BOSS.steps, out, this.heat, this.hurry);
        else themeStep(this.step % THEME.steps, out, { lead: this.lead, key: this.key, calm: this.calm });
      }
      this.step++;
      this.nextAt += len;
    }
  }

  /* ---------- эффекты ---------- */
  private tone(f: number, at: number, dur: number, vol: number, type: OscillatorType = 'triangle', to?: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(this.fxGain);
    o.start(at);
    o.stop(at + dur + 0.03);
  }
  private hiss(at: number, dur: number, vol: number, f: number, type: BiquadFilterType = 'bandpass', to?: number) {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const b = c.createBiquadFilter();
    b.type = type;
    b.frequency.setValueAtTime(f, at);
    if (to) b.frequency.exponentialRampToValueAtTime(to, at + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(b).connect(g).connect(this.fxGain);
    s.start(at, Math.random() * 0.5, dur + 0.02);
  }

  play(name: Sfx, power = 0) {
    const c = this.ctx;
    if (!c || !this.sfxOn || c.state !== 'running') return;
    const t = c.currentTime;
    if (t - (this.last[name] ?? -1) < (name === 'coin' ? 0.38 : 0.03)) return;
    this.last[name] = t;
    const fx = this.fxGain;
    const run = (notes: string[], gap: number, dur: number, vol: number, type: OscillatorType = 'triangle') =>
      notes.forEach((n, i) => this.tone(freq(n), t + i * gap, dur, vol, type));
    switch (name) {
      case 'click': this.tone(620, t, 0.07, 0.35, 'sine', 900); break;
      case 'tap': this.tone(300 + Math.random() * 60, t, 0.08, 0.4, 'sine', 520); this.hiss(t, 0.04, 0.12, 3000); break;
      case 'pop': this.tone(420, t, 0.09, 0.4, 'sine', 1100); break;
      case 'coin': run(Math.random() < 0.5 ? ['B5', 'E6'] : ['A5', 'D6'], 0.055, 0.16, 0.08, 'square'); break;
      case 'buy': run(['G5', 'B5', 'D6'], 0.045, 0.14, 0.32); break;
      case 'level': run(['G4', 'B4', 'D5', 'G5', 'B5'], 0.06, 0.24, 0.34); break;
      case 'can': this.tone(1500, t, 0.09, 0.2, 'square', 900); this.hiss(t + 0.02, 0.22, 0.2, 5200, 'highpass'); break;
      case 'heart': run(['E5', 'B5'], 0.08, 0.26, 0.24, 'sine'); break;
      case 'poor': run(['E3', 'D#3'], 0.1, 0.16, 0.3, 'square'); break;
      case 'tick': this.tone(1200, t, 0.03, 0.2, 'square'); break;
      case 'mail': run(['D5', 'G5', 'D6'], 0.09, 0.25, 0.26, 'sine'); break;
      case 'whoosh': this.hiss(t, 0.35, 0.3, 600, 'bandpass', 2400); break;
      case 'vip': run(['D5', 'F#5', 'A5', 'D6', 'A5', 'D6'], 0.07, 0.24, 0.26); break;
      case 'bite': this.hiss(t, 0.05, 0.5, 1900); this.hiss(t + 0.07, 0.05, 0.35, 1500); this.tone(240 + Math.random() * 80, t, 0.09, 0.35, 'sine', 420); break;
      case 'splat': this.hiss(t, 0.16, 0.4, 700); this.tone(210, t, 0.16, 0.4, 'sine', 70); break;
      case 'talk': this.tone(330 + Math.random() * 120, t, 0.045, 0.12, 'triangle'); break;
      case 'roar': this.tone(150, t, 0.6, 0.4, 'sawtooth', 58); this.tone(97, t, 0.7, 0.35, 'square', 44); this.hiss(t, 0.55, 0.35, 500, 'bandpass', 180); this.drum('boom', t, 0.6, fx); break;
      case 'star': run(['C5', 'E5', 'G5', 'C6', 'E6'], 0.075, 0.4, 0.3); break;
      case 'broom': this.hiss(t, 0.12, 0.35, 3400); this.hiss(t + 0.1, 0.1, 0.25, 2600); break;
      /* дуэль: чем длиннее серия, тем выше и звонче удар */
      case 'hit': this.drum('war', t, 0.55, fx, 1 + power * 0.018); this.tone(330 * 2 ** (Math.min(24, power) / 24), t, 0.1, 0.24, 'triangle', 700); this.hiss(t, 0.05, 0.3, 2100); break;
      case 'crit': this.drum('taiko', t, 0.8, fx, 1.2); this.drum('clang', t, 0.18, fx, 1.6); run(['A5', 'D6'], 0.045, 0.18, 0.2); break;
      case 'parry': this.drum('clang', t, 0.7, fx, 1.25); this.drum('clang', t + 0.03, 0.35, fx, 2); this.hiss(t, 0.3, 0.3, 5000, 'highpass'); this.tone(880, t, 0.4, 0.25, 'triangle', 1760); break;
      case 'slam': this.drum('boom', t, 1.1, fx, 1.15); this.drum('taiko', t, 0.9, fx, 0.7); this.hiss(t, 0.5, 0.5, 900, 'lowpass', 120); break;
      case 'charge': run(['D4', 'F4', 'A4', 'D5', 'F5', 'A5', 'D6'], 0.05, 0.22, 0.22, 'sawtooth'); this.hiss(t, 0.5, 0.25, 400, 'bandpass', 5000); break;
      case 'ultra': this.drum('boom', t, 1.3, fx, 0.85); this.drum('crash', t, 0.8, fx); this.drum('taiko', t, 1, fx, 0.8); run(['D4', 'A4', 'D5', 'F#5', 'A5', 'D6'], 0.03, 0.7, 0.24, 'sawtooth'); break;
      case 'ice': [2093, 2637, 3136, 3951].forEach((f, i) => this.tone(f, t + i * 0.028, 0.22, 0.13, 'sine')); this.hiss(t, 0.22, 0.25, 6200, 'highpass'); break;
      case 'count': this.drum('taiko', t, 0.9, fx, 1.1); this.tone(440, t, 0.16, 0.35, 'square'); break;
      case 'go': this.drum('crash', t, 0.7, fx); this.drum('boom', t, 0.8, fx, 1.2); run(['A4', 'D5', 'A5'], 0.02, 0.5, 0.28, 'sawtooth'); break;
      case 'hurt': this.drum('taiko', t, 0.9, fx, 0.85); this.tone(220, t, 0.28, 0.4, 'sawtooth', 90); this.hiss(t, 0.2, 0.35, 900); break;
      case 'build':
        for (let i = 0; i < 4; i++) {
          this.hiss(t + i * 0.13, 0.06, 0.45, 1300);
          this.tone(190, t + i * 0.13, 0.07, 0.4, 'square', 110);
        }
        break;
      case 'unlock':
      case 'win':
        run(['G4', 'C5', 'E5', 'G5'], 0.09, 0.3, 0.34);
        ['C5', 'E5', 'G5', 'C6'].forEach((n) => this.tone(freq(n), t + 0.4, 0.75, 0.2));
        break;
    }
  }
}

export const sound = new Sound();
export const sfx = (n: Sfx, power = 0) => sound.play(n, power);
