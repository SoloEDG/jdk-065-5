import { useEffect,useRef } from 'react';
import type { Tile } from '../../../shared/document';
import type { ElectroNet } from '../model/net';
import type { Run } from '../model/sim';
import { project,SIZE } from '../../exhibition/lib/draw';

const COLOR={A:'#2f4a6d',B:'#c2185b',dim:'#8a94a0'};

export function ElectroCanvas({tiles,net,run,hour,dark}:{tiles:Tile[];net:ElectroNet;run:Run;hour:number;dark:boolean}){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=ref.current?.getContext('2d');if(!ctx)return;
    const snap=run.hourly[Math.min(hour,run.hourly.length-1)];
    const loads=run.edgeHourly[Math.min(hour,run.edgeHourly.length-1)]??{};
    ctx.fillStyle=dark?'#172632':'#f4f6f6';ctx.fillRect(0,0,SIZE,SIZE);
    // 砖：按真实电荷反推的显色状态
    tiles.forEach((tile,i)=>{
      const s=snap[i];if(!s)return;
      const points=tile.points.map(project);
      ctx.beginPath();points.forEach((p,k)=>k?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
      ctx.fillStyle=s.color==='B'?COLOR.B:s.color==='A'?COLOR.A:COLOR.dim;
      ctx.globalAlpha=s.color==='B'?0.55+0.45*Math.min(1,s.qB/run.cellsFinal[i].qFlipB):0.92;
      ctx.fill();ctx.globalAlpha=1;
      ctx.lineWidth=.6;ctx.strokeStyle=dark?'#20323c':'#f4f6f6';ctx.stroke();
    });
    // 线网：只画已敷设的边（砖路径用到的边）
    const used=new Set<string>();
    for(const c of run.cellsFinal){c.drivePath.forEach(e=>used.add(e));c.retPath.forEach(e=>used.add(e));}
    const stroke=(id:string,style:string,width:number,dash?:number[])=>{
      const e=net.edgeById[id];if(!e)return;
      const a=project(net.verts[e.a]),b=project(net.verts[e.b]);
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
      ctx.strokeStyle=style;ctx.lineWidth=width;ctx.setLineDash(dash??[]);ctx.stroke();ctx.setLineDash([]);
    };
    for(const e of net.edges){
      if(e.role==='ring')stroke(e.id,dark?'#3d5566':'#9fb3c0',1);
      else if(used.has(e.id)&&e.role==='branch')stroke(e.id,(loads[e.id]??0)>0.01?(dark?'#7d94a5':'#8fa6b5'):(dark?'#2c3f4c':'#cfd9df'),(loads[e.id]??0)>0.01?1:.5);
    }
    for(const e of net.edges)if(e.role==='bus'){
      const util=(loads[e.id]??0)/e.limit;
      stroke(e.id,run.banned.has(e.id)?'#c62828':util>0.95?'#e65100':dark?'#3aa78f':'#0e7c61',run.banned.has(e.id)?3:2.2);
    }
    for(const id of run.jmp)stroke(id,'#e65100',1.6,[5,3]);
    // 断边标记
    for(const id of run.banned){
      const e=net.edgeById[id];const a=project(net.verts[e.a]),b=project(net.verts[e.b]);
      const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
      ctx.strokeStyle='#c62828';ctx.lineWidth=2.4;ctx.beginPath();
      ctx.moveTo(x-6,y-6);ctx.lineTo(x+6,y+6);ctx.moveTo(x+6,y-6);ctx.lineTo(x-6,y+6);ctx.stroke();
    }
    // 中细符描边 + 电源标记
    tiles.forEach((tile,i)=>{
      if(!run.cellsFinal[i].symbol)return;
      const points=tile.points.map(project);
      ctx.beginPath();points.forEach((p,k)=>k?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
      ctx.lineWidth=1.8;ctx.strokeStyle='#ffd54f';ctx.stroke();
    });
    const o=project({x:0,y:0});
    ctx.beginPath();ctx.arc(o.x,o.y,5,0,7);ctx.fillStyle='#ffd54f';ctx.fill();
    ctx.lineWidth=1.5;ctx.strokeStyle=dark?'#172632':'#f4f6f6';ctx.stroke();
  },[tiles,net,run,hour,dark]);
  return <canvas ref={ref} width={SIZE} height={SIZE} aria-label="通电变色画布"/>;
}
