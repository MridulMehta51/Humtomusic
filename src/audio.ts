import * as Tone from 'tone';
import type { Instrument, Note } from './types';
let synth: Tone.PolySynth | Tone.Sampler | Tone.MonoSynth | null = null;
let activeInstrument: Instrument = 'synth';
export async function setupAudio(instrument: Instrument) {
 await Tone.start(); if (synth) { synth.dispose(); synth = null; } activeInstrument = instrument;
 if (instrument === 'piano') synth = new Tone.Sampler({urls:{C4:'C4.mp3','D#4':'Ds4.mp3','F#4':'Fs4.mp3',A4:'A4.mp3'},baseUrl:'https://tonejs.github.io/audio/salamander/'}).toDestination();
 else if (instrument === 'pluck') synth = new Tone.PluckSynth({attackNoise:1,dampening:4000,resonance:.88}).toDestination() as unknown as Tone.PolySynth;
 else if (instrument === 'bass') synth = new Tone.MonoSynth({oscillator:{type:'sawtooth'},filter:{Q:2,type:'lowpass',rolloff:-24},envelope:{attack:.02,decay:.2,sustain:.35,release:.5}}).toDestination() as unknown as Tone.PolySynth;
 else if (instrument === 'violin') synth = new Tone.PolySynth(Tone.Synth,{oscillator:{type:'sawtooth'},filter:{Q:1,type:'lowpass',rolloff:-12},envelope:{attack:.14,decay:.16,sustain:.82,release:.42}}).toDestination();
 else synth = new Tone.PolySynth(Tone.Synth,{oscillator:{type:'fatsawtooth',count:3,spread:18},envelope:{attack:.015,decay:.18,sustain:.35,release:.8}}).toDestination(); return synth;
}
export function playNote(midi:number,duration=.25,velocity=.8){if(!synth)return;const f=Tone.Frequency(midi,'midi').toFrequency();if(activeInstrument==='pluck')(synth as unknown as Tone.PluckSynth).triggerAttack(f,Tone.now());else if(activeInstrument==='bass')(synth as Tone.MonoSynth).triggerAttackRelease(f,duration);else (synth as Tone.PolySynth).triggerAttackRelease(f,duration,Tone.now(),velocity);}
export function scheduleNotes(notes:Note[],bpm:number){if(!synth)return;Tone.Transport.cancel();Tone.Transport.bpm.value=bpm;notes.forEach(n=>Tone.Transport.schedule(time=>{if(!synth)return;const f=Tone.Frequency(n.midi,'midi').toFrequency();if(activeInstrument==='pluck')(synth as unknown as Tone.PluckSynth).triggerAttack(f,time);else if(activeInstrument==='bass')(synth as Tone.MonoSynth).triggerAttackRelease(f,n.duration*60/bpm);else (synth as Tone.PolySynth).triggerAttackRelease(f,n.duration*60/bpm,time,n.velocity);},n.start*60/bpm));Tone.Transport.stop();Tone.Transport.position=0;Tone.Transport.start();}
export function stopAudio(){Tone.Transport.stop();Tone.Transport.cancel();}