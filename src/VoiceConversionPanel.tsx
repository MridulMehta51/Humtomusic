import { useEffect, useRef, useState } from 'react';
import { AudioLines, FileAudio, Mic, Pause, Play, Radio, Square, UploadCloud } from 'lucide-react';
import './voice-conversion.css';
import { playVoiceAsInstrument, stopVoiceInstrument, transcribeVoice, type DetectedNote, type VoiceInstrument } from './voice-conversion';

const choices: { id: VoiceInstrument; label: string }[] = [
  { id: 'piano', label: 'Piano' },
  { id: 'guitar', label: 'Guitar' },
  { id: 'flute', label: 'Flute' },
  { id: 'violin', label: 'Violin' },
  { id: 'bass', label: 'Bass' },
  { id: 'synth', label: 'Synth' },
];

const noteName = (m: number) =>
  ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][((m % 12) + 12) % 12] +
  (Math.floor(m / 12) - 1);

type VoiceConversionPanelProps = { onImportNotes: (notes: DetectedNote[], instrument: VoiceInstrument) => void };

export default function VoiceConversionPanel({ onImportNotes }: VoiceConversionPanelProps) {
  const [instrument, setInstrument] = useState<VoiceInstrument>('piano');
  const [notes, setNotes] = useState<DetectedNote[]>([]);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState('');
  const [speed, setSpeed] = useState(1);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const playbackTimer = useRef<number | null>(null);

  function stopPlayback() {
    if (playbackTimer.current !== null) {
      window.clearTimeout(playbackTimer.current);
      playbackTimer.current = null;
    }
    stopVoiceInstrument();
    setPlaying(false);
  }

  useEffect(() => () => {
    stream.current?.getTracks().forEach(track => track.stop());
    if (recorder.current?.state === 'recording') { recorder.current.onstop = null; recorder.current.stop(); }
    if (playbackTimer.current !== null) window.clearTimeout(playbackTimer.current);
    stopVoiceInstrument();
  }, []);

  async function convert(blob: Blob, name: string) {
    if (!blob.size) {
      setError('The recording was empty. Please try again.');
      return;
    }
    setBusy(true);
    setError('');
    stopPlayback();
    try {
      const detected = await transcribeVoice(blob);
      setNotes(detected);
      setFileName(name);
      if (!detected.length) {
        setError('No clear single-note melody was detected. Try a clean, unaccompanied hum or voice recording.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not analyse this audio file.');
    } finally {
      setBusy(false);
    }
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }
    setError('');
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      stream.current = media;
      chunks.current = [];
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
        .find(type => MediaRecorder.isTypeSupported(type));
      const mr = new MediaRecorder(media, mime ? { mimeType: mime } : undefined);
      recorder.current = mr;
      mr.ondataavailable = event => {
        if (event.data.size) chunks.current.push(event.data);
      };
      mr.onerror = () => {
        setError('The browser could not finish the microphone recording.');
        media.getTracks().forEach(track => track.stop());
        stream.current = null;
        setRecording(false);
      };
      mr.onstop = () => {
        const blob = new Blob(chunks.current, { type: mr.mimeType || 'audio/webm' });
        media.getTracks().forEach(track => track.stop());
        if (stream.current === media) stream.current = null;
        setRecording(false);
        void convert(blob, 'Microphone recording');
      };
      mr.start();
      setRecording(true);
    } catch (e) {
      stream.current?.getTracks().forEach(track => track.stop());
      stream.current = null;
      setError(e instanceof Error ? e.message : 'Microphone permission was not granted.');
    }
  }

  function stopRecording() {
    if (recorder.current?.state === 'recording') recorder.current.stop();
    else setRecording(false);
  }

  async function play() {
    if (!notes.length || busy) return;
    try {
      stopPlayback();
      await playVoiceAsInstrument(notes, instrument, speed);
      setPlaying(true);
      const end = Math.max(...notes.map(note => note.start + note.duration)) / speed;
      playbackTimer.current = window.setTimeout(() => {
        setPlaying(false);
        playbackTimer.current = null;
      }, (end + 0.5) * 1000);
    } catch (e) {
      setPlaying(false);
      setError(e instanceof Error ? e.message : 'Audio playback failed.');
    }
  }

  const voicedDuration = notes.reduce((sum, note) => sum + note.duration, 0);
  const uniquePitches = new Set(notes.map(note => note.midi)).size;

  return (
    <section className="voice-convert-card">
      <div className="vc-head">
        <div>
          <div className="eyebrow">VOICE → INSTRUMENT ENGINE</div>
          <h2>Hear your voice as an instrument</h2>
          <p>Upload a recording or hum into your microphone. We detect the melody, then replay its notes with a new instrument sound.</p>
        </div>
        <div className="vc-icon"><AudioLines size={22} /></div>
      </div>

      <div className="vc-actions">
        <label className="vc-upload">
          <UploadCloud size={17} /> Upload audio
          <input
            type="file"
            accept="audio/*"
            disabled={busy || recording}
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              if (file) void convert(file, file.name);
              event.currentTarget.value = '';
            }}
          />
        </label>
        <button
          className={recording ? 'vc-recording' : 'vc-record'}
          disabled={busy}
          onClick={recording ? stopRecording : startRecording}
        >
          {recording ? <Square size={15} /> : <Mic size={16} />}
          {recording ? 'Stop recording' : 'Record a hum'}
        </button>
        {busy && <span className="vc-status"><span className="vc-spinner" /> Analysing audio…</span>}
      </div>

      {fileName && (
        <div className="vc-source">
          <FileAudio size={15} />
          <span title={fileName}>{fileName}</span>
          <b>{notes.length} note events</b>
        </div>
      )}

      <div className="vc-instruments">
        {choices.map(choice => (
          <button
            key={choice.id}
            className={instrument === choice.id ? 'vc-selected' : ''}
            aria-pressed={instrument === choice.id}
            onClick={() => setInstrument(choice.id)}
          >
            {choice.label}
          </button>
        ))}
      </div>

      {notes.length > 0 && (
        <>
          <div className="vc-summary">
            <div><b>{notes.length}</b><small>detected notes</small></div>
            <div><b>{voicedDuration.toFixed(1)}s</b><small>voiced duration</small></div>
            <div><b>{uniquePitches}</b><small>unique pitches</small></div>
          </div>
          <div className="vc-melody" aria-label="Detected melody preview">
            {notes.slice(0, 90).map((note, index) => (
              <span
                key={`${note.midi}-${note.start}-${index}`}
                title={`${noteName(note.midi)} · ${note.start.toFixed(2)}s · confidence ${Math.round(note.confidence * 100)}%`}
                style={{
                  height: `${Math.max(13, Math.min(48, (note.midi - 42) * 2))}px`,
                  flexGrow: Math.max(0.6, note.duration * 3),
                }}
              >
                <i>{noteName(note.midi)}</i>
              </span>
            ))}
          </div>
          <div className="vc-play-row">
            <label>
              Playback speed
              <select value={speed} onChange={event => setSpeed(Number(event.target.value))}>
                <option value="0.75">0.75×</option>
                <option value="1">1× original</option>
                <option value="1.25">1.25×</option>
              </select>
            </label>
            <div>
              <button className="vc-play" onClick={playing ? stopPlayback : play} disabled={busy}>
                {playing ? <Pause size={15} /> : <Play size={15} fill="currentColor" />}
                {playing ? 'Pause playback' : `Play as ${instrument}`}
              </button>
              <button className="vc-stop" onClick={() => onImportNotes(notes, instrument)} disabled={busy || !notes.length}>Add {instrument} melody to studio</button>
              <button className="vc-stop" onClick={stopPlayback} disabled={!playing}>
                <Square size={14} /> Stop
              </button>
            </div>
          </div>
        </>
      )}

      {error && <p className="vc-error" role="alert"><Radio size={15} />{error}</p>}
      <p className="vc-footnote">
        Pitch detection uses 4096-sample frames, a 90% clarity threshold and frequency-to-MIDI mapping.
        Audio is analysed locally in your browser.
      </p>
    </section>
  );
}
