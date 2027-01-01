// Rend chaque MIDI avec GeneralUser GS et garde une boucle sans couture (deuxième reprise ± marge).
import fs from 'node:fs';
import { audioToWav, BasicMIDI, SoundBankLoader, SpessaSynthProcessor, SpessaSynthSequencer, SpessaLog } from 'spessasynth_core';
SpessaLog.setLogLevel(false, false, false);
const SR = 44100, MARGE = .4;
const infos = JSON.parse(fs.readFileSync('midi/infos.json'));
const sf = fs.readFileSync('gugs/GeneralUser-GS.sf2');
const bank = SoundBankLoader.fromArrayBuffer(sf.buffer.slice(sf.byteOffset, sf.byteOffset + sf.byteLength));
const voulu = process.argv.slice(2);
fs.mkdirSync('wav', { recursive: true });
for (const { nom, boucle } of infos) {
  if (voulu.length && !voulu.includes(nom)) continue;
  const mb = fs.readFileSync(`midi/${nom}.mid`);
  const midi = BasicMIDI.fromArrayBuffer(mb.buffer.slice(mb.byteOffset, mb.byteOffset + mb.byteLength));
  const synth = new SpessaSynthProcessor(SR, { eventsEnabled: false });
  synth.soundBankManager.addSoundBank(bank, 'main'); await synth.ready;
  synth.setSystemParameter('autoAllocateVoices', true);
  const seq = new SpessaSynthSequencer(synth); seq.loopCount = 0; seq.loadNewSongList([midi]); seq.play();
  const fin = Math.ceil(SR * (2 * boucle + MARGE + .1)), L = new Float32Array(fin), R = new Float32Array(fin);
  let f = 0; const t0 = Date.now();
  while (f < fin) { seq.processTick(); const n = Math.min(128, fin - f); synth.process(L, R, f, n); f += n; }
  const a = Math.round(SR * (boucle - MARGE)), b = Math.round(SR * (2 * boucle + MARGE));
  fs.writeFileSync(`wav/${nom}.wav`, new Uint8Array(audioToWav([L.slice(a, b), R.slice(a, b)], SR)));
  console.log(nom, 'rendu en', ((Date.now() - t0) / 1000).toFixed(1), 's');
}
