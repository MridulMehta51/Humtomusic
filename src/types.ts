export type Note = { id: string; midi: number; start: number; duration: number; velocity: number };
export type Instrument = 'synth' | 'piano' | 'pluck' | 'bass';
export type Project = { name: string; bpm: number; key: string; notes: Note[] };