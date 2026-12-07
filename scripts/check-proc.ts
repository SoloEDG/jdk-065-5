import { makeTiling } from '../src/features/growth';
import { buildElectro } from '../src/features/electro';

const plan=buildElectro(makeTiling(3),'auto');
const {smart}=plan;
const NAME:Record<string,string>={FLIP:'翻',HOLD_B:'保',REC:'回',HOLD_A:'底',IDLE:'断'};
console.log('逐时电压与颜色过程（断边 #'+smart.cutBus+' 后）:');
console.log('h | '+smart.hints.map(h=>h.name).join(' | '));
for(let h=1;h<=24;h++){
  const cells=smart.proc[h].map(entries=>entries.map(e=>`${NAME[e.mode]??e.mode}${e.mode==='HOLD_A'?'':e.vMax<0.05?'':e.vMin===e.vMax?e.vMin.toFixed(1):e.vMin.toFixed(1)+'~'+e.vMax.toFixed(1)}`).join('/')||'·');
  console.log(String(h).padStart(2),'|',cells.join(' | '));
}
// 抽样一块砖的逐时读数
const i=smart.cellsFinal.findIndex(c=>c.symbol);
console.log('\n中细符砖',smart.cellsFinal[i].id,'逐时读数:');
console.log('h mode I V qA qB color T');
smart.hourly.forEach((snap,h)=>{
  if(h%4===0||h===24){const s=snap[i];console.log(h,s.mode,s.cur.toFixed(2),s.volt.toFixed(2),s.qA.toFixed(3),s.qB.toFixed(3),s.color,s.temp.toFixed(1));}
});
