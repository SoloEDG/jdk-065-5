import type { CutSel,ElectroPlan } from '../model/plan';
import { DWELL_NEED,HORIZON } from '../model/params';
import { exportEdgeFlow,exportNetlist,exportReadings,exportVerify } from '../lib/exportNet';

const MODE_NAME:Record<string,string>= {FLIP:'翻',HOLD_B:'保',REC:'回',HOLD_A:'底',IDLE:'断'};
const fmt=(n:number|null)=>n===null?'—':n.toFixed(1);

export function ElectroPanel({plan,cutSel,setCutSel}:{plan:ElectroPlan;cutSel:CutSel;setCutSel:(v:CutSel)=>void}){
  const {net,smart,base,naive,uniform,cutBus}=plan;
  const cut=cutBus!==null;
  return <section className="panel"><header><h2>通电变色 · 实体拼装</h2><span>双涂层电致变色 · 共用回流边</span></header><div className="panel-body">
    <dl className="readings"><div><dt>中细符点亮</dt><dd>{fmt(smart.symLit)}h</dd></div><div><dt>停留</dt><dd>{smart.dwell.toFixed(1)}h</dd></div><div><dt>回收电荷</dt><dd>{smart.totals.back.toFixed(1)}C</dd></div></dl>

    <details open><summary>三种排程对照</summary><div className="ectl-compare">
      <p className="bad">✗ 各块最快：回流边峰值 {(naive.maxEdge.util*100).toFixed(0)}%，{naive.overloads.length} 处过载，非法。</p>
      <p className="bad">✗ 统一放慢：中细符 {fmt(uniform.symLit)}h 才点亮，停留 {uniform.dwell.toFixed(1)}h &lt; {DWELL_NEED}h。</p>
      <p className="good">✓ 错峰调度：{fmt(smart.symLit)}h 点亮，停留 {smart.dwell.toFixed(1)}h，边流峰值 {(smart.maxEdge.util*100).toFixed(0)}%。</p>
    </div></details>

    <details open><summary>提示链（互相接续）</summary><table className="ectl"><thead><tr><th>提示</th><th>点亮h</th><th>回收h</th>{cut&&<th>重算</th>}</tr></thead><tbody>
      {smart.hints.map((h,i)=><tr key={h.name}><td>{h.name}</td><td>{fmt(h.litAt)}</td><td>{fmt(h.recDone)}</td>{cut&&<td className={diff(base.hints[i],h)?'warn':''}>{fmt(base.hints[i].litAt)}→{fmt(h.litAt)}</td>}</tr>)}
    </tbody></table></details>

    <details open={cut}><summary>断边重算</summary>
      <label className="field">已铺边<select value={cutSel===null?'none':cutSel==='auto'?'auto':String(cutSel)} onChange={e=>{
        const v=e.target.value;setCutSel(v==='none'?null:v==='auto'?'auto':+v);}}>
        <option value="auto">自动 · 最重载回流边</option><option value="none">不断开</option>
        {net.buses.map(b=><option key={b.index} value={b.index}>回流边 #{b.index}</option>)}
      </select></label>
      {cut&&<div className="ectl-cut">
        <p>{smart.moved.length} 块砖回流中断，经 {smart.jmp.size} 段搭接边改接 {smart.targets.map(j=>'#'+j).join('/')} 号回流边；余下提示已重算。</p>
        {smart.fade.length>0&&<p className="warn">若不回灌：{smart.fade.slice(0,3).map(f=>`${f.id.slice(0,8)}… 于 ${f.t.toFixed(1)}h 熄灭`).join('，')}{smart.fade.length>3?` 等 ${smart.fade.length} 块`:''}。</p>}
      </div>}
    </details>

    <details><summary>真实电荷核对</summary><ul className="ectl-checks">
      {smart.checks.map(c=><li key={c.name} className={c.pass?'good':'bad'}>{c.pass?'✓':'✗'} {c.name}<span>{c.detail}</span></li>)}
    </ul></details>

    <details><summary>逐时电压与颜色过程</summary><div className="ectl-scroll"><table className="ectl mono"><thead><tr><th>h</th>{smart.hints.map(h=><th key={h.name}>{h.name}</th>)}</tr></thead><tbody>
      {Array.from({length:HORIZON},(_,k)=>k+1).map(hour=><tr key={hour}><td>{hour}</td>
        {smart.proc[hour].map((entries,hi)=><td key={hi}>{entries.map(e=>`${MODE_NAME[e.mode]??e.mode}${e.mode==='HOLD_A'?'':e.vMax<0.05?'':e.vMin===e.vMax?e.vMin.toFixed(1):e.vMin.toFixed(1)+'~'+e.vMax.toFixed(1)}`).join('/')||'·'}</td>)}
      </tr>)}
    </tbody></table></div>
    <p className="ectl-legend">翻=正向翻色 V · 保=保持 · 回=反向回收 V · 底=底色保持 · 断=断流</p></details>

    <div className="button-row">
      <button onClick={()=>exportNetlist(net,smart)}>线网 JSON</button>
      <button onClick={()=>exportReadings(net,smart)}>逐时读数</button>
      <button onClick={()=>exportEdgeFlow(net,smart)}>边流读数</button>
      <button onClick={()=>exportVerify(smart)}>核对报告</button>
    </div>
    <p>两种涂层各有翻色电荷、保持漏电与温度上限；反向驱动回收 {Math.round(70)}% 电荷。导线只沿砖边，接头限流。</p>
  </div></section>;
}
function diff(a:{litAt:number|null},b:{litAt:number|null}){return a.litAt!==null&&b.litAt!==null&&Math.abs(a.litAt-b.litAt)>0.01;}
