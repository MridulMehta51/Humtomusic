import { PitchDetector } from 'pitchy';
import * as Tone from 'tone';

export type DetectedNote = {
  midi: number;
  frequency: number;
  start: number;
  duration: number;
  confidence: number;
};

export type VoiceInstrument = 'piano' | 'guitar' | 'flute' | 'violin' | 'bass' | 'synth';

const MIN_HZ = 65;
const MAX_HZ = 1200;
const MIN_CLARITY = 0.9;
const FRAME_SIZE = 4096;
const HOP_SIZE = 512;

type PitchFrame = {
  midi: number;
  frequency: number;
  time: number;
  confidence: number;
};

let activeVoiceSynth: Tone.PolySynth | null = null;
let activeVoiceFilter: Tone.Filter | null = null;

export async function transcribeVoice(blob: Blob): Promise<DetectedNote[]> {
  if (!blob.size) return [];

  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    if (!decoded.length || decoded.numberOfChannels < 1) return [];

    const mono = new Float32Array(decoded.length);
    for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
      const samples = decoded.getChannelData(channel);
      for (let index = 0; index < samples.length; index += 1) {
        mono[index] += samples[index] / decoded.numberOfChannels;
      }
    }

    const detector = PitchDetector.forFloat32Array(FRAME_SIZE);
    detector.minVolumeDecibels = -48;
    const frame = new Float32Array(FRAME_SIZE);
    const pitchFrames: PitchFrame[] = [];

    for (let offset = 0; offset + FRAME_SIZE <= mono.length; offset += HOP_SIZE) {
      frame.set(mono.subarray(offset, offset + FRAME_SIZE));
      const [frequency, clarity] = detector.findPitch(frame, decoded.sampleRate);
      if (
        Number.isFinite(frequency) &&
        frequency >= MIN_HZ &&
        frequency <= MAX_HZ &&
        clarity >= MIN_CLARITY
      ) {
        pitchFrames.push({
          midi: Math.round(69 + 12 * Math.log2(frequency / 440)),
          frequency,
          time: offset / decoded.sampleRate,
          confidence: clarity,
        });
      }
    }

    return groupPitchFrames(pitchFrames, decoded.sampleRate);
  } finally {
    await context.close();
  }
}

function groupPitchFrames(frames: PitchFrame[], sampleRate: number): DetectedNote[] {
  const events: DetectedNote[] = [];
  const hopSeconds = HOP_SIZE / sampleRate;
  const maxGap = hopSeconds * 2.1;

  for (const frame of frames) {
    const previous = events[events.length - 1];
    const previousEnd = previous ? previous.start + previous.duration : 0;
    const gap = previous ? frame.time - previousEnd : Number.POSITIVE_INFINITY;

    if (previous && previous.midi === frame.midi && gap <= maxGap) {
      const frameCount = Math.max(1, Math.round(previous.duration / hopSeconds));
      previous.frequency =
        (previous.frequency * frameCount + frame.frequency) / (frameCount + 1);
      previous.confidence =
        (previous.confidence * frameCount + frame.confidence) / (frameCount + 1);
      previous.duration = Math.max(previous.duration, frame.time + hopSeconds - previous.start);
    } else {
      events.push({
        midi: frame.midi,
        frequency: frame.frequency,
        start: frame.time,
        duration: hopSeconds,
        confidence: frame.confidence,
      });
    }
  }

  return events.filter(note => note.duration >= 0.055);
}

export async function playVoiceAsInstrument(
  notes: DetectedNote[],
  instrument: VoiceInstrument,
  speed = 1,
): Promise<void> {
  if (!notes.length) return;
  if (!Number.isFinite(speed) || speed <= 0) {
    throw new Error('Playback speed must be greater than zero.');
  }

  stopVoiceInstrument();
  await Tone.start();

  const synth = makeInstrument(instrument).toDestination();
  activeVoiceSynth = synth;
  const events = notes.map(note => ({
    ...note,
    start: Math.max(0, note.start / speed),
    duration: Math.max(0.07, note.duration / speed),
  }));

  for (const note of events) {
    Tone.Transport.schedule(time => {
      synth.triggerAttackRelease(
        Tone.Frequency(note.midi, 'midi').toFrequency(),
        note.duration,
        time,
        Math.min(1, Math.max(0.12, note.confidence)),
      );
    }, note.start);
  }

  const end = Math.max(0.5, ...events.map(note => note.start + note.duration)) + 0.2;
  Tone.Transport.schedule(() => {
    if (activeVoiceSynth === synth) {
      activeVoiceSynth = null;
      activeVoiceFilter?.dispose();
      activeVoiceFilter = null;
      synth.dispose();
    }
  }, end);
  Tone.Transport.position = 0;
  Tone.Transport.start();
}

function makeInstrument(instrument: VoiceInstrument): Tone.PolySynth {
  const presets: Record<
    VoiceInstrument,
    {
      wave: 'sine' | 'triangle' | 'sawtooth';
      attack: number;
      decay: number;
      sustain: number;
      release: number;
      filter: number;
    }
  > = {
    piano: { wave: 'triangle', attack: 0.005, decay: 0.32, sustain: 0.05, release: 0.55, filter: 5200 },
    guitar: { wave: 'triangle', attack: 0.004, decay: 0.24, sustain: 0.02, release: 0.4, filter: 4200 },
    flute: { wave: 'sine', attack: 0.08, decay: 0.12, sustain: 0.82, release: 0.25, filter: 7000 },
    violin: { wave: 'sawtooth', attack: 0.12, decay: 0.18, sustain: 0.78, release: 0.35, filter: 3200 },
    bass: { wave: 'sawtooth', attack: 0.012, decay: 0.2, sustain: 0.5, release: 0.28, filter: 900 },
    synth: { wave: 'fatsawtooth', attack: 0.018, decay: 0.16, sustain: 0.55, release: 0.6, filter: 5200 },
  };

  const preset = presets[instrument];
  const voice = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: preset.wave },
    envelope: {
      attack: preset.attack,
      decay: preset.decay,
      sustain: preset.sustain,
      release: preset.release,
    },
  });
  voice.set({ volume: -4 });
  const filter = new Tone.Filter(preset.filter, 'lowpass');
  voice.connect(filter);
  filter.toDestination();
  activeVoiceFilter = filter;
  return voice;
}

export function stopVoiceInstrument(): void {
  Tone.Transport.stop();
  Tone.Transport.cancel();
  if (activeVoiceSynth) {
    activeVoiceSynth.dispose();
    activeVoiceSynth = null;
  }
  activeVoiceFilter?.dispose();
  activeVoiceFilter = null;
}
