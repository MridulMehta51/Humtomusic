import { useEffect, useRef, useState } from 'react';
import { AudioLines, FileAudio, Mic, Pause, Play, Radio, Square, UploadCloud } from 'lucide-react';
import './voice-conversion.css';
import { playVoiceAsInstrument, stopVoiceInstrument, transcribeVoice, type DetectedNote, type VoiceInstrument } from './voice-conversion';

const choices: { id: VoiceInstrument; label: string }[] = [
  { id: 'piano', label: 'Piano' }, { id: 'guitar', label: 'Guitar' }, { id: 'flute', label: 'Flute' },
  { id: 'violin', label: 'Violin' }, { id: 'bass', label: 'Bass' }, { id: 'synth', label: 'Synth' }
];
const noteName = (m: number) => ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][m % 12] + (Math.floor(m / 12) - 1);

export default function VoiceConversionPanel() {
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
  const audioUrl = useRef<string | null>(null);

  useEffect(() => () => {
    stream.current?.getTracks().forEach(track => track.stop());
    if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    stopVoiceInstrument();
  }, []);

  async function convert(blob: Blob, name: string) {
    setBusy(true); setError(''); setPlaying(false); stopVoiceInstrument();
    try {
      const detected = await transcribeVoice(blob);
      setNotes(detected); setFileName(name);
      if (!detected.length) setError('No clear single-note melody was detected. Try a clean, unaccompanied hum or voice recording.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not analyse this audio file.');
    } finally { setBusy(false); }
  }

  async function startRecording() {
    setError('');
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      stream.current = media; chunks.current = [];
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : '';
      const mr = new MediaRecorder(media, mime ? { mimeType: mime } : undefined);
      recorder.current = mr;
      mr.ondataavailable = event => { if (event.data.size) chunks.current.push(event.data); };
      mr.onstop = () => {
        const blob = new Blob(chunks.current, { type: mr.mimeType || 'audio/webm' });
        void convert(blob, 'Microphone recording');
        stream.current?.getTracks().forEach(track => track.stop()); stream.current = null;
      };
      mr.start(); setRecording(true);
    } catch (e) { setError(e instanceof Error ? e.message : 'Microphone permission was not granted.'); }
  }
  function stopRecording() { recorder.current?.stop(); setRecording(false); }
  async function play() {
    if (!notes.length) return;
    try { await playVoiceAsInstrument(notes, instrument, speed); setPlaying(true); }
    catch (e) { setError(e instanceof Error ? e.message : 'Audio playback failed.'); }
  }
  function stop() { stopVoiceInstrument(); setPlaying(false); }

  return <section className="voice-convert-card">
    <div className="vc-head"><div><div className="eyebrow">VOICE → INSTRUMENT ENGINE</div><h2>Hear your voice as an instrument</h2><p>Upload a recording or hum into your microphone. We detect the melody, then replay its notes with a new instrument sound.</p></div><div className="vc-icon"><AudioLines size={22}/></div></div>
    <div className="vc-actions">
      <label className="vc-upload"><UploadCloud size={17}/> Upload audio<input type="file" accept="audio/*" onChange={e => { const f=e.target.files?.[0]; if(f) void convert(f,f.name); e.currentTarget.value=''; }}/></label>
      <button className={recording?'vc-recording':'vc-record'} onClick={recording?stopRecording:startRecording}>{recording?<Square size={15}/>:<Mic size={16}/>} {recording?'Stop recording':'Record a hum'}</button>
      {busy&&<span className="vc-status"><span className="vc-spinner"/> Analysing audio…</span>}
    </div>
    {fileName&&<div className="vc-source"><FileAudio size={15}/><span>{fileName}</span><b>{notes.length} note events</b></div>}
    <div className="vc-instruments">{choices.map(choice=><button key={choice.id} className={instrument===choice.id?'vc-selected':''} onClick={()=>setInstrument(choice.id)}>{choice.label}</button>)}</div>
    {notes.length>0&&<><div className="vc-summary"><div><b>{notes.length}</b><small>detected notes</small></div><div><b>{(notes.reduce((sum,n)=>sum+n.duration,0)).toFixed(1)}s</b><small>voiced duration</small></div><div><b>{new Set(notes.map(n=>n.midi)).size}</b><small>unique pitches</small></div></div>
      <div className="vc-melody">{notes.slice(0,90).map((n,i)=><span key={i} title={`${noteName(n.midi)} · ${n.start.toFixed(2)}s · confidence ${Math.round(n.confidence*100)}%`} style={{height:`${Math.max(13,Math.min(48,(n.midi-42)*2))}px`,flexGrow:Math.max(.6,n.duration*3)}}><i>{noteName(n.midi)}</i></span>)}</div>
      <div className="vc-play-row"><label>Playback speed <select value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value="0.75">0.75×</option><option value="1">1× original</option><option value="1.25">1.25×</option></select></label><div><button className="vc-play" onClick={play} disabled={busy}><Play size={15} fill="currentColor"/> Play as {instrument}</button><button className="vc-stop" onClick={stop}><Pause size={15}/> Stop</button></div></div>
    </>}
    {error&&<p className="vc-error"><Radio size={15}/>{error}</p>}
    <p className="vc-footnote">Pitch detection uses the same Pitchy algorithm as the original converter: 4096-sample frames, 90% clarity threshold and frequency-to-MIDI mapping. Audio is analysed locally in your browser.</p>
  </section>;
}
