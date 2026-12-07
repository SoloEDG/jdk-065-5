import { makeTiling } from '../src/features/growth';
import { buildNet } from '../src/features/electro/model/net';
import { simulate } from '../src/features/electro/model/sim';

const net=buildNet(makeTiling(3));
console.log('母线 | 中符点亮 | 停留 | 全部通过 | 受影响 | 事件末条');
for(let b=0;b<10;b++){
  const run=simulate(net,'smart',b);
  const ok=run.checks.every(c=>c.pass);
  console.log(`#${b} | ${run.symLit?.toFixed(2)??'—'} | ${run.dwell.toFixed(2)} | ${ok?'✓':'✗ '+run.checks.filter(c=>!c.pass).map(c=>c.name).join(',')} | ${run.moved.length} | ${run.events.at(-1)}`);
}
const none=simulate(net,'smart',null);
console.log('无断边 |',none.symLit?.toFixed(2),'|',none.dwell.toFixed(2),'|',none.checks.every(c=>c.pass)?'✓':'✗');
