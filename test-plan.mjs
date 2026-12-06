import assert from 'node:assert/strict';
import {planEpisode,totals,EXAMPLE,wordCount,visualPrompt} from './episode-plan.mjs';
for(const target of [80,100,120,180,300]){
 const s=planEpisode('Uma família está na cozinha. A câmera aproxima o pai.',target);
 assert(totals(s)>=target);assert(s.every(x=>x.seconds>=2&&x.seconds<=5));assert.equal(new Set(s.map(x=>x.id)).size,s.length);
}
let shots=planEpisode(EXAMPLE,80);
assert(totals(shots)>=80);assert(shots.every(s=>wordCount(s.speech)<=11));assert(shots.some(s=>s.speech.includes('não fode')));
const input='Cena 1 — conversa\n**Pai:** — '+Array.from({length:41},(_,i)=>'palavra'+i).join(' ')+'\n**Filho:** — Oi!';
shots=planEpisode(input,80);
assert.equal(shots.filter(s=>s.character==='Pai').map(s=>s.speech).join(' '),Array.from({length:41},(_,i)=>'palavra'+i).join(' '));assert.equal(shots.find(s=>s.character==='Filho').speech,'Oi!');
assert(visualPrompt(shots[0]).includes('Pai'));assert.throws(()=>planEpisode(''));
console.log('PASS: 5 durations, all dialogue preserved, 5s max, voice identities, empty input');
