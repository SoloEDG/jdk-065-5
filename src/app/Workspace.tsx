import { Aperture, Download, Pause, Play, Zap } from 'lucide-react';
import { TilePalette } from '../features/tiles';
import { SeamPanel } from '../features/matching';
import { GrowthPanel } from '../features/growth';
import { ReplacementPanel } from '../features/replacement';
import { DisplayPanel,PatternCanvas } from '../features/exhibition';
import { ElectroCanvas,ElectroPanel } from '../features/electro';
import { useWorkshop } from './useWorkshop';

export function Workspace() {
  const m=useWorkshop();
  const electro=m.mode==='electro';
  return <main className="workspace">
    <header className="masthead"><div className="identity"><Aperture size={32}/><div><p>APERIODIC / PATTERN ATELIER</p><h1>无周期 <span>准晶镶嵌图案工坊</span></h1></div></div><div className="formula"><strong>φ</strong><span>1.618033…<small>黄金比例</small></span></div></header>
    <div className="workbench">
      <aside className="left"><TilePalette kind={m.kind} choose={m.setKind} counts={m.available}/><GrowthPanel generation={m.state.generation} count={m.state.placed.length} total={m.state.stock.length} add={m.add} fill={m.fill} reset={m.reset} setGeneration={m.generation}/><SeamPanel tiles={m.state.placed} marks={m.appearance.marks} setMarks={marks=>m.setAppearance({...m.appearance,marks})}/></aside>
      <section className="drawing"><div className="drawing-title"><strong>{electro?'通电变色 · 实体拼装':'十重对称 · 黄金三角形'}</strong><div className="mode-toggle"><button aria-pressed={!electro} onClick={()=>m.setMode('build')}>拼装</button><button aria-pressed={electro} onClick={()=>m.setMode('electro')}><Zap size={12}/>通电变色</button></div><span>{electro&&m.electro?`${m.electro.smart.checks.filter(c=>c.pass).length} / ${m.electro.smart.checks.length} 项核对`:`${m.state.placed.length} 块 / 深度 ${m.state.generation}`}</span></div>
        {electro&&m.electro?<>
          <ElectroCanvas tiles={m.state.placed} net={m.electro.net} run={m.electro.smart} hour={m.eplay.step} dark={m.appearance.palette==='night'}/>
          <div className="playback"><button onClick={m.eplay.toggle} aria-label={m.eplay.playing?'暂停通电过程':'播放通电过程'}>{m.eplay.playing?<Pause size={16}/>:<Play size={16}/>}</button><input aria-label="通电小时" type="range" min={0} max={24} value={m.eplay.step} onChange={e=>m.eplay.seek(+e.target.value)}/><span>第 {m.eplay.step} 时 / 24</span></div>
        </>:<>
          <PatternCanvas tiles={m.state.placed.slice(0,m.playback.step)} appearance={m.appearance} selected={m.state.selected} choose={m.choose} cut={m.showCut?m.cut:null}/>
          <div className="playback"><button onClick={m.playback.toggle} aria-label={m.playback.playing?'暂停拼接过程':'播放拼接过程'}>{m.playback.playing?<Pause size={16}/>:<Play size={16}/>}</button><input aria-label="拼接步骤" type="range" min={0} max={m.state.placed.length} value={m.playback.step} onChange={e=>m.playback.seek(+e.target.value)}/><span>{m.playback.step} / {m.state.placed.length}</span></div>
        </>}
        <p className="status" role="status">{electro?(m.electro?`第 ${m.eplay.step} 时 · 中细符停留 ${m.electro.smart.dwell.toFixed(1)} h · 回流边峰值 ${(m.electro.smart.maxEdge.util*100).toFixed(0)}% · 回收 ${m.electro.smart.totals.back.toFixed(1)} C`:'请先补全图案（至少 30 块），再进入通电变色模式。'):m.state.message}</p>
      </section>
      <aside className="right">{electro?(m.electro&&<ElectroPanel plan={m.electro} cutSel={m.cutSel} setCutSel={m.setCutSel}/>):<><ReplacementPanel tile={m.selected} refine={m.refine} coarsen={m.coarsen}/><DisplayPanel appearance={m.appearance} change={m.setAppearance} cut={m.cut} setCut={m.setCut} scale={m.scale} setScale={m.setScale} download={m.download} pending={m.pending}/><label className="crop-toggle"><input type="checkbox" checked={m.showCut} onChange={e=>m.setShowCut(e.target.checked)}/>在画布显示导出裁框</label><div className="geometry-note"><span>从中心向外，秩序持续生长。</span><p>选择砖片检查局部结构，黄金细分只改变内部，外围接缝继续吻合。</p></div></>}</aside>
    </div>
    <footer>两种砖形 · 五个方向族 · 无平移周期<span><Download size={13}/> 选区导出最高 3200 × 3200 px</span></footer>
  </main>;
}
