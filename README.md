# Hum to Music

A browser-based music sketchpad for turning hummed ideas into editable melodies.

## Features
- Live microphone pitch detection using Pitchy (audio remains in the browser)
- Piano-roll note editor with pitch, duration and velocity controls
- Four sound palettes: analog synth, piano, plucked string and bass
- Playback with tempo control and master volume
- Export MIDI, WAV audio, and editable JSON project data
- Responsive dark studio interface

## Requirements
- Node.js 20+
- A modern browser with microphone support (HTTPS or localhost)

## Run locally
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
npm run preview
```

## Notes
Microphone access requires permission. Piano samples are streamed from the Tone.js Salamander sample host; the other instruments are synthesized locally. This is an initial full-featured foundation; production-grade polyphonic transcription, quantization, cloud persistence and notation export are planned follow-ups.
