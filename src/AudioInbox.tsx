import { useRef, useState } from 'react';
import { AudioLines, Check, Copy, ExternalLink, FileAudio, Mic, Square, UploadCloud } from 'lucide-react';
import './audio-inbox.css';

const OWNER = 'MridulMehta51';
const REPO = 'Humtomusic';
const BRANCH = 'main';
const API = `https://api.github.com/repos/${OWNER}/${REPO}/contents`;

type UploadItem = { name: string; url: string; path: string };

function safeName(name: string) {
  return name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(-90) || 'audio';
}
function toBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read this audio file.'));
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.readAsDataURL(file);
  });
}

export default function AudioInbox() {
  const [token, setToken] = useState('');
  const [file, setFile] = useState<File | Blob | null>(null);
  const [instrument, setInstrument] = useState('piano');
  const [fileName, setFileName] = useState('');
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [source, setSource] = useState<UploadItem | null>(null);
  const [output, setOutput] = useState<UploadItem | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [recording, setRecording] = useState(false);
  const media = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  async function startRecording() {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      media.current = stream;
      chunks.current = [];
      const mr = new MediaRecorder(stream);
      recorder.current = mr;
      mr.ondataavailable = e => { if (e.data.size) chunks.current.push(e.data); };
      mr.onstop = () => {
        const blob = new Blob(chunks.current, { type: mr.mimeType || 'audio/webm' });
        setFile(blob);
        setFileName('hum-recording.webm');
        stream.getTracks().forEach(t => t.stop());
        media.current = null;
        setRecording(false);
      };
      mr.start();
      setRecording(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Microphone permission was denied.');
    }
  }
  function stopRecording() {
    if (recorder.current?.state === 'recording') recorder.current.stop();
  }

  async function upload(blob: Blob, name: string): Promise<UploadItem> {
    if (!token.trim()) throw new Error('Enter a GitHub fine-grained token first.');
    if (blob.size > 20 * 1024 * 1024) throw new Error('For this browser upload, keep audio files under 20 MB.');
    const path = `public/audio-inbox/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName(name)}`;
    const content = await toBase64(blob);
    const response = await fetch(`${API}/${path}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token.trim()}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' },
      body: JSON.stringify({ message: `Add public audio: ${name}`, content, branch: BRANCH }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || `GitHub upload failed (${response.status}). Check token permissions.`);
    return { name, path, url: data.content?.download_url || `https://raw.githubusercontent.com/${OWNER}/${REPO}/${BRANCH}/${path}` };
  }

  async function uploadSource() {
    if (!file) return;
    setBusy('Uploading source audio…'); setError('');
    try { setSource(await upload(file, fileName || 'hum-recording.webm')); }
    catch (e) { setError(e instanceof Error ? e.message : 'Upload failed.'); }
    finally { setBusy(''); }
  }
  async function uploadOutput() {
    if (!resultFile) return;
    setBusy('Uploading converted instrument audio…'); setError('');
    try { setOutput(await upload(resultFile, resultFile.name)); }
    catch (e) { setError(e instanceof Error ? e.message : 'Upload failed.'); }
    finally { setBusy(''); }
  }

  const prompt = source
    ? `Please use this audio recording as the source: ${source.url}\n\nConvert the hummed/sung melody into a clean, musical ${instrument} instrument performance. Preserve the original melody, timing and note lengths; avoid adding notes. Return an actual downloadable audio file (WAV preferred), not just a description or MIDI. If direct audio generation is unavailable, provide the best practical alternative and explain the limitation.`
    : '';
  async function copyPrompt() {
    try { await navigator.clipboard.writeText(prompt); }
    catch { setError('Clipboard access failed. Select and copy the prompt text below.'); }
  }

  return <section className="audio-inbox">
    <div className="audio-inbox-head"><div><div className="eyebrow">GITHUB PUBLIC AUDIO PIPELINE</div><h2>Audio Inbox &amp; Output</h2><p>Upload your recording to this public repository, share its link in ChatGPT, then upload the returned instrument audio here.</p></div><AudioLines size={28}/></div>
    <div className="audio-warning"><b>Public means public.</b> Anyone can view or download files committed to this repository. Do not upload private or sensitive recordings. Each upload creates a Git commit.</div>
    <label className="audio-token">GitHub fine-grained personal access token
      <input type="password" value={token} onChange={e=>setToken(e.target.value)} placeholder="github_pat_…" autoComplete="off"/>
      <small>Needs access to this repository only, with Contents: Read and write. Kept in this page's memory only; it is not saved to the repository or browser storage.</small>
    </label>
    <div className="audio-pipeline-grid">
      <div className="audio-pipeline-card"><span className="audio-step">01 / SOURCE</span><h3>Record or upload your hum</h3>
        <div className="audio-pipeline-actions"><label className="audio-action"><UploadCloud size={16}/> Choose audio<input type="file" accept="audio/*" onChange={e=>{const f=e.target.files?.[0];if(f){setFile(f);setFileName(f.name);setSource(null)}e.currentTarget.value=''}}/></label><button className="audio-action" onClick={recording?stopRecording:startRecording}>{recording?<Square size={15}/>:<Mic size={15}/>} {recording?'Stop recording':'Record hum'}</button></div>
        {file && <p className="audio-file"><FileAudio size={15}/>{fileName} · {(file.size/1024/1024).toFixed(2)} MB</p>}
        <button className="audio-primary" disabled={!file||!!busy||!token.trim()} onClick={uploadSource}>{busy==='Uploading source audio…'?'Uploading…':'Upload source to public GitHub'}</button>
        {source && <p className="audio-success"><Check size={15}/> Uploaded: <a href={source.url} target="_blank" rel="noreferrer">{source.path}</a></p>}
      </div>
      <div className="audio-pipeline-card"><span className="audio-step">02 / CHATGPT HANDOFF</span><h3>Ask ChatGPT to convert it</h3><p>After uploading, copy the prompt and open ChatGPT. Attachments are not sent automatically.</p>
        <label className="audio-instrument">Target instrument<select value={instrument} onChange={e=>setInstrument(e.target.value)}>{['piano','guitar','violin','flute','cello','saxophone','trumpet','marimba','bass','orchestral strings'].map(v=><option key={v} value={v}>{v}</option>)}</select></label><button className="audio-primary" disabled={!source} onClick={copyPrompt}><Copy size={15}/> Copy conversion prompt</button>
        <a className="audio-secondary" href="https://chatgpt.com/" target="_blank" rel="noreferrer">Open ChatGPT <ExternalLink size={14}/></a>
        {source && <textarea readOnly value={prompt} rows={5}/>}
      </div>
      <div className="audio-pipeline-card"><span className="audio-step">03 / RETURN AUDIO</span><h3>Upload ChatGPT's result</h3><p>Save the generated instrument audio from ChatGPT, then select it here to publish it in the repository.</p>
        <label className="audio-action"><UploadCloud size={16}/> Choose converted audio<input type="file" accept="audio/*" onChange={e=>setResultFile(e.target.files?.[0]||null)}/></label>
        {resultFile && <p className="audio-file"><FileAudio size={15}/>{resultFile.name} · {(resultFile.size/1024/1024).toFixed(2)} MB</p>}
        <button className="audio-primary" disabled={!resultFile||!!busy||!token.trim()} onClick={uploadOutput}>{busy==='Uploading converted instrument audio…'?'Uploading…':'Upload result to GitHub'}</button>
        {output && <p className="audio-success"><Check size={15}/> Published: <a href={output.url} target="_blank" rel="noreferrer">{output.path}</a></p>}
      </div>
    </div>
    {busy && <p className="audio-busy">{busy}</p>}
    {error && <p className="vc-error" role="alert">{error}</p>}
    <p className="vc-footnote">This pipeline uses GitHub as public file storage only. It does not automatically invoke ChatGPT or retrieve ChatGPT replies. Maximum upload size: 20 MB per file.</p>
  </section>;
}
