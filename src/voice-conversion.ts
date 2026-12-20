import { PitchDetector } from 'pitchy';
import * as Tone from 'tone';

export type DetectedNote = { midi: number; frequency: number; start: number; duration: number; confidence: number };
export type VoiceInstrument = 'piano' | 'guitar' | 'flute' | 'violin' | 'bass' | 'synth';

const MIN_HZ = 65;
const MAX_HZ = 1200;
const CLARITY = 0.90;
const FRAME_SIZE = 4096;
const HOP_SIZE = 512;

export async function transcribeVoice(blob: Blob): Promise<DetectedNote[]> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    const mono = new Float32Array(decoded.length);
    const channels = decoded.numberOfChannels;
    for (let c = 0; c < channels; c++) {
      const samples = decoded.getChannelData(c);
      for (let i = 0; i < samples.length; i++) mono[i] += samples[i] / channels;
    }

    const detector = PitchDetector.forFloat32Array(FRAME_SIZE);
    detector.minVolumeDecibels = -48;
    const frame = new Float32Array(FRAME_SIZE);
    const raw: Array<{ midi: number; frequency: number; time: number; confidence: number }> = [];

    for (let offset = 0; offset + FRAME_SIZE <= mono.length; offset += HOP_SIZE) {
      frame.set(mono.subarray(offset, offset + FRAME_SIZE));
      const [frequency, clarity] = detector.findPitch(frame, decoded.sampleRate);
      if (Number.isFinite(frequency) && frequency >= MIN_HZ && frequency <= MAX_HZ && clarity >= CLARITY) {
        const midi = Math.round(69 + 12 * Math.log2(frequency / 440));
        raw.push({ midi, frequency, time: offset / decoded.sampleRate, confidence: clarity });
      }
    }

    // Collapse adjacent frames into note events, suppressing tiny pitch glitches.
    const events: DetectedNote[] = [];
    for (const item of raw) {
      const previous = events[events.length - 1];
      const frameSeconds = HOP_SIZE / decoded.sampleRate;
      if (previous && previous.midi === item.midi && item.time - (previous.start + previous.duration) < frameSeconds * 2.1) {
        const count = Math.max(1, Math.round(previous.duration / frameSeconds));
        previous.frequency = (previous.frequency * count + item.frequency) / (count + 1);
        previous.confidence = (previous.confidence * count + item.confidence) / (count + 1);
        previous.duration = item.time + frameSeconds - previous.start;
      } else {
        events.push({ midi: item.midi, frequency: item.frequency, start: item.time, duration: frameSeconds, confidence: item.confidence });
      }
    }
    return events.filter(note => note.duration >= 0.055);
  } finally {
    await context.close();
  }
}

export async function playVoiceAsInstrument(notes: DetectedNote[], instrument: VoiceInstrument, speed = 1) {
  await Tone.start();
  Tone.Transport.stop();
  Tone.Transport.cancel();
  const synth = makeInstrument(instrument).toDestination();
  const events = notes.map(note => ({ ...note, start: note.start / speed, duration: Math.max(0.07, note.duration / speed) }));
  for (const note of events) {
    Tone.Transport.schedule(time => {
      synth.triggerAttackRelease(Tone.Frequency(note.midi, 'midi'), note.duration, time, Math.min(1, Math.max(0.12, note.confidence)));
    }, note.start);
  }
  const end = Math.max(0.5, ...events.map(note => note.start + note.duration)) + 0.15;
  Tone.Transport.schedule(() => { synth.dispose(); }, end);
  Tone.Transport.position = 0;
  Tone.Transport.start();
}

function makeInstrument(instrument: VoiceInstrument): Tone.PolySynth {
  const presets: Record<VoiceInstrument, { wave: Tone.ToneOscillatorType; attack: number; decay: number; sustain: number; release: number; filter: number }> = {
    piano: { wave: 'triangle', attack: 0.005, decay: 0.32, sustain: 0.05, release: 0.55, filter: 5200 },
    guitar: { wave: 'triangle', attack: 0.004, decay: 0.24, sustain: 0.02, release: 0.4, filter: 4200 },
    flute: { wave: 'sine', attack: 0.08, decay: 0.12, sustain: 0.82, release: 0.25, filter: 7000 },
    violin: { wave: 'sawtooth', attack: 0.12, decay: 0.18, sustain: 0.78, release: 0.35, filter: 3200 },
    bass: { wave: 'fatsawtooth', attack: 0.012, decay: 0.2, sustain: 0.5, release: 0.28, filter: 900 },
    synth: { wave: 'fatsawtooth', attack: 0.018, decay: 0.16, sustain: 0.55, release: 0.6, filter: 5200 }
  };
  const p = presets[instrument];
  const voice = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: p.wave },
    envelope: { attack: p.attack, decay: p.decay, sustain: p.sustain, release: p.release }
  });
  voice.set({ volume: -4 });
  const filter = new Tone.Filter(p.filter, 'lowpass');
  voice.connect(filter);
  filter.toDestination();
  return voice;
}

export function stopVoiceInstrument() {
  Tone.Transport.stop();
  Tone.Transport.cancel();
}
