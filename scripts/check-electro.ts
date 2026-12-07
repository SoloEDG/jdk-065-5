import { makeTiling } from '../src/features/growth';
import { buildElectro } from '../src/features/electro';

const tiles=makeTiling(3);
const plan=buildElectro(tiles,'auto');
const {net,smart,base,naive,uniform}=plan;

console.log('== 线网 ==');
console.log('砖',net.cells.length,'边',net.edges.length,'顶点',Object.keys(net.verts).length);
console.log('母线边数',net.buses.map(b=>b.edges.length).join(','));
console.log('每母线砖数',net.buses.map(b=>net.cells.filter(c=>c.bus===b.index).length).join(','));
console.log('中细符',net.cells.filter(c=>c.symbol).length,'各提示砖数',net.hintNames.map((_,h)=>net.cells.filter(c=>c.hint===h).length).join(','));
console.log('角色边数', ['ring','bus','branch'].map(r=>r+':'+net.edges.filter(e=>e.role===r).length).join(' '));

for(const run of [naive,uniform,base,smart]){
  console.log(`\n== ${run.policy}${run.cutBus!==null?'(断边#'+run.cutBus+')':''} ==`);
  console.log('中符点亮',run.symLit?.toFixed(2),'停留',run.dwell.toFixed(2),'边流峰值%',(run.maxEdge.util*100).toFixed(1),'接头峰值%',(run.maxJnc.util*100).toFixed(1),'最高温',run.maxTemp.t.toFixed(1));
  console.log('过载',run.overloads.length,'温度违规',run.tempViolations,'合法',run.legal);
  console.log('提示点亮',run.hints.map(h=>h.litAt?.toFixed(1)??'—').join(' '));
  console.log('回收完成',run.hints.map(h=>h.recDone?.toFixed(1)??'—').join(' '));
  console.log('台账',JSON.stringify(Object.fromEntries(Object.entries(run.totals).map(([k,v])=>[k,+v.toFixed(4)]))));
  console.log('核对',run.checks.map(c=>(c.pass?'✓':'✗')+c.name).join(' | '));
}
console.log('\n== 断边重算 ==');
console.log('断母线',plan.cutBus,'改接至',smart.targets,'受影响',smart.moved.length,'搭接边',smart.jmp.size);
console.log('事件');for(const e of smart.events)console.log(' ',e);
console.log('不回灌则熄灭',smart.fade.slice(0,6));
console.log('原计划点亮',base.hints.map(h=>h.litAt?.toFixed(1)??'—').join(' '));
console.log('重算后点亮',smart.hints.map(h=>h.litAt?.toFixed(1)??'—').join(' '));
