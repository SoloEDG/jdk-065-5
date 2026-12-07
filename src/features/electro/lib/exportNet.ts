import type { ElectroNet } from '../model/net';
import type { Run } from '../model/sim';
import { COATING,THETA } from '../model/params';

function save(name:string,content:string,type:string){
  const url=URL.createObjectURL(new Blob([content],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const cmd=(mode:string)=>mode==='HOLD_B'?'B':mode==='HOLD_A'?'A':mode==='FLIP'?'翻色中':mode==='REC'?'回收中':'断流';

// 线网：节点、边、母线、砖参数与布线路径
export function exportNetlist(net:ElectroNet,run:Run){
  const data={
    说明:'准晶镶嵌 · 通电变色线网（导线只沿实际砖边布设）',
    涂层:{A:COATING.A,B:COATING.B,显色阈值:THETA},
    节点:Object.entries(net.verts).map(([id,p])=>({id,x:+p.x.toFixed(6),y:+p.y.toFixed(6)})),
    边:net.edges.map(e=>({id:e.id,端点:[e.a,e.b],角色:e.role,母线:e.bus<0?null:e.bus,限流A:e.limit,
      已断开:run.banned.has(e.id)||undefined,应急搭接:run.jmp.has(e.id)||undefined})),
    回流母线:net.buses.map(b=>({编号:b.index,方向rad:+b.angle.toFixed(4),边数:b.edges.length,共用砖数:run.cellsFinal.filter(c=>c.bus===b.index).length})),
    砖:run.cellsFinal.map(c=>({id:c.id,环:c.ring,提示:c.hint,母线:c.bus,中细符:c.symbol||undefined,
      涂层A:{翻色电荷C:+c.qFlipA.toFixed(4),保持漏电A:+c.iLeakA.toFixed(4),温度上限C:c.tMaxA},
      涂层B:{翻色电荷C:+c.qFlipB.toFixed(4),保持漏电A:+c.iLeakB.toFixed(4),温度上限C:c.tMaxB},
      驱动路径:c.drivePath,回流路径:c.retPath})),
    断边事件:run.cutBus===null?null:{母线:run.cutBus,改接至:run.targets,受影响砖:run.moved},
    提示链:run.hints.map(h=>({名称:h.name,点亮h:h.litAt,回收开始h:h.recStart,回收完成h:h.recDone})),
  };
  save('通电变色-线网.json',JSON.stringify(data,null,1),'application/json');
}

// 逐时读数：按真实电荷积分核对（颜色指令 vs 电荷反推颜色）
export function exportReadings(net:ElectroNet,run:Run){
  const head='hour,tile,hint,ring,bus,symbol,mode,I_A,V_V,Q_A_C,Q_B_C,color_cmd,color_from_charge,T_C';
  const rows=[head];
  run.hourly.forEach((snap,hour)=>snap.forEach((s,i)=>{
    const c=run.cellsFinal[i];
    rows.push([hour,c.id,net.hintNames[c.hint],c.ring,c.bus,c.symbol?1:0,s.mode,s.cur.toFixed(3),s.volt.toFixed(2),
      s.qA.toFixed(4),s.qB.toFixed(4),cmd(s.mode),s.color,s.temp.toFixed(1)].join(','));
  }));
  save('通电变色-逐时读数.csv','﻿'+rows.join('\n'),'text/csv');
}

export function exportEdgeFlow(net:ElectroNet,run:Run){
  const rows=['hour,edge,role,bus,I_A,limit_A,util_pct'];
  run.edgeHourly.forEach((loads,hour)=>{
    for(const e of net.edges){
      const i=loads[e.id]??0;
      if(i>1e-9)rows.push([hour,e.id,e.role,e.bus<0?'':e.bus,i.toFixed(3),e.limit,(100*i/e.limit).toFixed(1)].join(','));
    }
    for(const vid of ['@ring','@gnd']){
      const i=loads[vid]??0;
      if(i>1e-9)rows.push([hour,vid,'source','',i.toFixed(3),vid==='@ring'?6:8,''].join(','));
    }
  });
  save('通电变色-边流读数.csv','﻿'+rows.join('\n'),'text/csv');
}

export function exportVerify(run:Run){
  const t=run.totals;
  const lines=[
    '通电变色 · 真实电荷核对报告','',
    ...run.checks.map(c=>`${c.pass?'通过':'未过'} · ${c.name}：${c.detail}`),'',
    `电荷台账 C：初始 ${t.init.toFixed(3)} + 源出 ${t.out.toFixed(3)} − 回收 ${t.back.toFixed(3)} = 存留 ${t.final.toFixed(3)} + 漏电 ${t.leaked.toFixed(3)} + 损耗 ${t.lost.toFixed(3)}（残差 ${t.residual.toExponential(2)}）`,
    '','事件：',...run.events,
  ];
  save('通电变色-核对报告.txt',lines.join('\n'),'text/plain');
}
