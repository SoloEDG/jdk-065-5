import type { CellDef,ElectroNet } from './net';
import { reroute } from './net';
import { COATING,C_TH,CUT_T,DT,DWELL_NEED,ETA_REC,FLIP_LEVELS,HOLD_AFTER_LIT,HORIZON,LIMIT,REC_LEVELS,R_BRANCH,R_TH,T_AMB,THETA } from './params';

export type Policy='naive'|'uniform'|'smart';
export type Phase='A'|'FLIP'|'B'|'REC'|'DONE';
export type Snap={qA:number;qB:number;temp:number;mode:string;cur:number;volt:number;color:string};
export type HintRun={name:string;litAt:number|null;recStart:number|null;recDone:number|null};
export type ProcEntry={mode:string;count:number;vMin:number;vMax:number};
export type Check={name:string;pass:boolean;detail:string};
export type Run={
  policy:Policy;hints:HintRun[];hourly:Snap[][];edgeHourly:Record<string,number>[];
  proc:ProcEntry[][][];events:string[];
  cutBus:number|null;targets:number[];moved:string[];fade:{id:string;t:number}[];
  symLit:number|null;dwell:number;symMinQ:number;symTheta:number;
  maxEdge:{id:string;util:number};maxJnc:{id:string;util:number};maxTemp:{id:string;t:number;limit:number};
  overloads:{id:string;util:number}[];tempViolations:number;mismPhases:Record<string,number>;
  rejects:Record<string,number>;
  totals:{init:number;out:number;back:number;leaked:number;lost:number;final:number;residual:number};
  checks:Check[];legal:boolean;
  cellsFinal:CellDef[];jmp:Set<string>;banned:Set<string>;
};

const colorOf=(c:CellDef,qA:number,qB:number)=>qB>=THETA*c.qFlipB?'B':qA>=THETA*c.qFlipA?'A':'dim';

export function simulate(net:ElectroNet,policy:Policy,cutBus:number|null,uniformLevel=0.24):Run{
  const levels=policy==='naive'?{flip:[0.8],rec:[-0.6]}:policy==='uniform'?{flip:[uniformLevel],rec:[-uniformLevel]}:{flip:FLIP_LEVELS,rec:REC_LEVELS};
  const clampOn=policy!=='naive';
  let cells=net.cells;
  const st=cells.map(c=>({qA:c.qFlipA,qB:0,temp:T_AMB,phase:'A' as Phase,litAt:null as number|null,symMin:Infinity,mode:'HOLD_A',cur:0,volt:0}));
  const hints:HintRun[]=net.hintNames.map(name=>({name,litAt:null,recStart:null,recDone:null}));
  const events:string[]=[];
  let banned=new Set<string>(),jmp=new Set<string>(),moved:string[]=[],fade:{id:string;t:number}[]=[],targets:number[]=[];
  let cutMarked=false,rerouted=false;

  const edgeLim=(eid:string)=>eid==='@ring'?LIMIT.ring:eid==='@gnd'?LIMIT.origin:net.edgeById[eid].limit;
  const jncLim=(v:string)=>v===net.origin?LIMIT.origin:LIMIT.junction;
  const tot={init:cells.reduce((s,c)=>s+c.qFlipA,0),out:0,back:0,leaked:0,lost:0,final:0,residual:0};
  let maxEdge={id:'',util:0},maxJnc={id:'',util:0},maxTemp={id:'',t:T_AMB,limit:0};
  const overMap=new Map<string,number>();
  let tempViolations=0,mismatches=0;
  const mismPhases:Record<string,number>={};
  const rejects:Record<string,number>={};

  const hourly:Snap[][]=[[...st.map((s,i)=>({qA:s.qA,qB:s.qB,temp:s.temp,mode:s.mode,cur:0,volt:0,color:colorOf(cells[i],s.qA,s.qB)}))]];
  const edgeHourly:Record<string,number>[]=[{}];
  const proc:ProcEntry[][][]=Array.from({length:HORIZON+1},()=>hints.map(()=>[]));

  const chainOpen=(h:number)=>h===0||hints[h-1].litAt!==null;
  const recDue=(h:number,t:number)=>hints[h].litAt!==null&&t>=hints[h].litAt!+HOLD_AFTER_LIT-1e-9&&(h===hints.length-1||hints[h+1].litAt!==null);
  const activeCoat=(c:CellDef,s:typeof st[number],mode:string)=>mode==='FLIP'||mode==='HOLD_B'?'B':mode==='REC'?(s.qB>1e-12?'B':'A'):'A';

  const steps=Math.round(HORIZON/DT);
  for(let step=0;step<steps;step++){
    const t=step*DT;
    // —— 断边事件：本步回流中断，下一步起应急搭接生效 ——
    if(cutBus!==null&&!cutMarked&&t>=CUT_T-1e-9){
      cutMarked=true;banned=new Set(net.buses[cutBus].edges);
      fade=cells.filter(c=>c.bus===cutBus&&st[c.index].qB>THETA*c.qFlipB)
        .map(c=>({id:c.id,t:CUT_T+(st[c.index].qB-THETA*c.qFlipB)/c.iLeakB}));
      events.push(`${CUT_T.toFixed(1)}h · 断开回流边 #${cutBus}（${banned.size} 段），${cells.filter(c=>c.bus===cutBus).length} 块砖回流中断`);
    }else if(cutMarked&&!rerouted){
      rerouted=true;
      const rr=reroute(net,cells,cutBus!);
      cells=rr.cells;banned=rr.banned;jmp=rr.jmp;targets=rr.targets;moved=rr.moved;
      events.push(`${t.toFixed(2)}h · 重算：${moved.length} 块砖经 ${jmp.size} 段搭接边改接回流边 ${targets.map(j=>'#'+j).join('/')}，余下提示重新排程`);
    }

    // —— 决策 ——
    const want=st.map((s,i)=>{
      const c=cells[i];
      if(s.phase==='A'&&chainOpen(c.hint))s.phase='FLIP';
      if(s.phase==='B'&&!c.symbol&&recDue(c.hint,t)){s.phase='REC';if(hints[c.hint].recStart===null)hints[c.hint].recStart=t;}
      if(s.phase==='FLIP')return {mode:'FLIP',levels:levels.flip};
      if(s.phase==='REC')return {mode:'REC',levels:levels.rec};
      if(s.phase==='B')return {mode:'HOLD_B',levels:[c.iLeakB]};
      return {mode:'HOLD_A',levels:[-c.iLeakA]};
    });

    // —— 容量钳制（naive 不钳，用于展示共享回路过载）——
    const edgeLoad:Record<string,number>={};const jncLoad:Record<string,number>={};
    const order=st.map((_,i)=>i).sort((a,b)=>{
      const pa=cells[a].symbol&&st[a].phase==='B'?0:st[a].phase==='B'?1:st[a].phase==='A'||st[a].phase==='DONE'?2:st[a].phase==='FLIP'?3:4;
      const pb=cells[b].symbol&&st[b].phase==='B'?0:st[b].phase==='B'?1:st[b].phase==='A'||st[b].phase==='DONE'?2:st[b].phase==='FLIP'?3:4;
      return pa-pb||cells[a].hint-cells[b].hint||a-b;
    });
    const fits=(c:CellDef,s:typeof st[number],mode:string,I:number)=>{
      if(I===0)return true;
      const a=Math.abs(I);
      for(const [eid,m] of c.edgeMult){
        if(banned.has(eid))return false;
        if((edgeLoad[eid]??0)+a*m>edgeLim(eid)+1e-9)return false;
      }
      if((edgeLoad['@ring']??0)+a>LIMIT.ring+1e-9)return false;
      if((edgeLoad['@gnd']??0)+a>LIMIT.origin+1e-9)return false;
      for(const [v,m] of c.vertMult)if((jncLoad[v]??0)+a*m>jncLim(v)+1e-9)return false;
      const coat=activeCoat(c,s,mode);
      const p=Math.abs(I)*(COATING[coat].vEc+Math.abs(I)*R_BRANCH);
      return s.temp+(p-(s.temp-T_AMB)/R_TH)*DT*3600/C_TH<=(coat==='B'?c.tMaxB:c.tMaxA)+1e-9;
    };
    const grant=(c:CellDef,I:number)=>{
      const a=Math.abs(I);
      for(const [eid,m] of c.edgeMult)edgeLoad[eid]=(edgeLoad[eid]??0)+a*m;
      edgeLoad['@ring']=(edgeLoad['@ring']??0)+a;edgeLoad['@gnd']=(edgeLoad['@gnd']??0)+a;
      for(const [v,m] of c.vertMult)jncLoad[v]=(jncLoad[v]??0)+a*m;
    };
    const diagnose=(c:CellDef,I:number)=>{
      const a=Math.abs(I);
      for(const [eid,m] of c.edgeMult){
        if(banned.has(eid))return '断边|'+eid;
        if((edgeLoad[eid]??0)+a*m>edgeLim(eid)+1e-9)return '边|'+eid;
      }
      if((edgeLoad['@ring']??0)+a>LIMIT.ring+1e-9)return '源驱动环';
      if((edgeLoad['@gnd']??0)+a>LIMIT.origin+1e-9)return '源回流';
      for(const [v,m] of c.vertMult)if((jncLoad[v]??0)+a*m>jncLim(v)+1e-9)return '接头|'+v;
      return '热';
    };
    const cmd=new Array<{mode:string;I:number}>(cells.length);
    for(const i of order){
      const c=cells[i],w=want[i];
      if(!clampOn){cmd[i]={mode:w.mode,I:w.levels[0]};grant(c,w.levels[0]);continue;}
      let picked:{mode:string;I:number}|null=null;
      for(const I of w.levels)if(fits(c,st[i],w.mode,I)){picked={mode:w.mode,I};break;}
      cmd[i]=picked??{mode:'IDLE',I:0};
      if(!picked){const key=w.mode+'|'+diagnose(c,w.levels[w.levels.length-1]);rejects[key]=(rejects[key]??0)+1;}
      grant(c,cmd[i].I);
    }

    // —— 施加：电荷、温度、台账 ——
    for(let i=0;i<cells.length;i++){
      const c=cells[i],s=st[i],{mode,I}=cmd[i];
      const coat=activeCoat(c,s,mode);
      s.mode=mode;s.cur=I;
      s.volt=I===0?0:Math.sign(I)*(COATING[coat].vEc+Math.abs(I)*R_BRANCH);
      const la=Math.min(s.qA,c.iLeakA*DT),lb=Math.min(s.qB,c.iLeakB*DT);
      s.qA-=la;s.qB-=lb;tot.leaked+=la+lb;
      if(mode==='REC'){
        let budget=-I*DT;
        if(s.qB>0){const dq=Math.min(budget,s.qB);s.qB-=dq;tot.back+=ETA_REC*dq;tot.lost+=(1-ETA_REC)*dq;budget-=dq;}
        if(budget>0){s.qA+=budget;tot.out+=budget;}
      }else if(I!==0){
        tot.out+=Math.abs(I)*DT;
        if(I>0)s.qB+=I*DT;else s.qA+=-I*DT;
      }
      if(s.qA>c.qFlipA){tot.lost+=s.qA-c.qFlipA;s.qA=c.qFlipA;}
      if(s.qB>c.qFlipB){tot.lost+=s.qB-c.qFlipB;s.qB=c.qFlipB;}
      const p=Math.abs(s.volt*I);
      s.temp+=(p-(s.temp-T_AMB)/R_TH)*DT*3600/C_TH;
      const tLim=coat==='B'?c.tMaxB:c.tMaxA;
      if(s.temp>tLim+1e-6)tempViolations++;
      if(s.temp>maxTemp.t)maxTemp={id:c.id,t:s.temp,limit:tLim};
      if(s.phase==='B'&&s.qB<THETA*c.qFlipB-1e-9){mismatches++;mismPhases['B:'+s.mode]=(mismPhases['B:'+s.mode]??0)+1;}
      if((s.phase==='A'||s.phase==='DONE')&&s.qA<THETA*c.qFlipA-1e-9){mismatches++;mismPhases[s.phase+':'+s.mode]=(mismPhases[s.phase+':'+s.mode]??0)+1;}
    }

    // —— 状态迁移与提示事件 ——
    for(let i=0;i<cells.length;i++){
      const c=cells[i],s=st[i];
      if(s.phase==='FLIP'&&s.qB>=c.qFlipB-1e-12){s.phase='B';s.litAt=t+DT;}
      if(s.phase==='REC'&&s.qB<=1e-12&&s.qA>=c.qFlipA-1e-12)s.phase='DONE';
      if(c.symbol&&s.litAt!==null)s.symMin=Math.min(s.symMin,s.qB);
    }
    hints.forEach((h,hi)=>{
      if(h.litAt===null&&cells.every((c,i)=>c.hint!==hi||st[i].litAt!==null)){
        h.litAt=Math.max(...cells.map((c,i)=>c.hint===hi?st[i].litAt!:0));
        events.push(`${h.litAt.toFixed(2)}h · ${h.name} 全部点亮`);
      }
      if(!h.recDone&&hi<hints.length-1&&cells.every((c,i)=>c.hint!==hi||c.symbol||st[i].phase==='DONE')){
        h.recDone=t+DT;events.push(`${(t+DT).toFixed(2)}h · ${h.name} 已反向回收，回到黛蓝`);
      }
    });

    // —— 记录 ——
    for(const [eid,load] of Object.entries(edgeLoad)){
      const util=load/edgeLim(eid);
      if(util>maxEdge.util)maxEdge={id:eid,util};
      if(util>1+1e-6)overMap.set(eid,Math.max(overMap.get(eid)??0,util));
    }
    for(const [v,load] of Object.entries(jncLoad)){
      const util=load/jncLim(v);
      if(util>maxJnc.util)maxJnc={id:v,util};
      if(util>1+1e-6)overMap.set('@'+v,Math.max(overMap.get('@'+v)??0,util));
    }
    const hour=Math.floor(t+1e-9)+1;
    cells.forEach((c,i)=>{
      const bucket=proc[hour]?.[c.hint];if(!bucket)return;
      const m=bucket.find(e=>e.mode===st[i].mode);
      const v=Math.abs(st[i].volt);
      if(m){m.count++;m.vMin=Math.min(m.vMin,v);m.vMax=Math.max(m.vMax,v);}
      else bucket.push({mode:st[i].mode,count:1,vMin:v,vMax:v});
    });
    if(Math.abs(t+DT-Math.round(t+DT))<1e-9){
      hourly.push(st.map((s,i)=>({qA:s.qA,qB:s.qB,temp:s.temp,mode:s.mode,cur:s.cur,volt:s.volt,color:colorOf(cells[i],s.qA,s.qB)})));
      edgeHourly.push({...edgeLoad});
    }
  }

  tot.final=st.reduce((s,x)=>s+x.qA+x.qB,0);
  tot.residual=tot.init+tot.out-tot.back-tot.final-tot.leaked-tot.lost;
  const symIdx=cells.map((c,i)=>c.symbol?i:-1).filter(i=>i>=0);
  const symLit=symIdx.every(i=>st[i].litAt!==null)?Math.max(...symIdx.map(i=>st[i].litAt!)):null;
  const dwell=symLit===null?0:HORIZON-symLit;
  const symMinQ=Math.min(...symIdx.map(i=>st[i].symMin));
  const symTheta=Math.min(...symIdx.map(i=>THETA*cells[i].qFlipB));
  const overloads=[...overMap.entries()].map(([id,util])=>({id,util})).sort((a,b)=>b.util-a.util);
  const allLit=hints.every(h=>h.litAt!==null);
  const checks:Check[]=[
    {name:'电荷守恒',pass:Math.abs(tot.residual)<1e-6*Math.max(1,tot.init),detail:`残差 ${tot.residual.toExponential(2)} C（放出 ${tot.out.toFixed(2)} / 回收 ${tot.back.toFixed(2)} / 漏电 ${tot.leaked.toFixed(2)} / 损耗 ${tot.lost.toFixed(2)}）`},
    {name:'颜色与电荷一致',pass:mismatches===0,detail:`逐时核对 ${mismatches} 处不符`},
    {name:'回流边电流',pass:maxEdge.util<=1+1e-9,detail:`峰值 ${(maxEdge.util*100).toFixed(1)}% · ${maxEdge.id.slice(0,26)}`},
    {name:'接头电流',pass:maxJnc.util<=1+1e-9,detail:`峰值 ${(maxJnc.util*100).toFixed(1)}%`},
    {name:'涂层温度',pass:tempViolations===0,detail:`最高 ${maxTemp.t.toFixed(1)}°C / 限 ${maxTemp.limit.toFixed(0)}°C`},
    {name:'中细符保持',pass:symMinQ>=symTheta-1e-9&&dwell>=DWELL_NEED,detail:`最低电荷 ${symMinQ===Infinity?'—':symMinQ.toFixed(3)}C ≥ ${symTheta.toFixed(3)}C · 停留 ${dwell.toFixed(1)}h ≥ ${DWELL_NEED}h`},
    {name:'提示链完成',pass:allLit,detail:allLit?`6 组提示全部点亮，${hints.filter(h=>h.recDone!==null).length}/5 组已反向回收`:'有提示未能点亮'},
  ];
  const legal=policy==='naive'?overloads.length===0&&tempViolations===0:checks.every(c=>c.pass);
  return {policy,hints,hourly,edgeHourly,proc,events,cutBus,targets,moved,fade,symLit,dwell,symMinQ,symTheta,
    maxEdge,maxJnc,maxTemp,overloads,tempViolations,mismPhases,rejects,totals:tot,checks,legal,
    cellsFinal:cells,jmp,banned};
}
