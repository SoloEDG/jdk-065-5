import type { Tile } from '../../../shared/document';
import { buildNet,ElectroNet } from './net';
import { Run,simulate } from './sim';
import { COATING,CUT_T,LIMIT } from './params';

export type CutSel=number|'auto'|null;
export type ElectroPlan={net:ElectroNet;smart:Run;base:Run;naive:Run;uniform:Run;cutBus:number|null;uniformLevel:number};

// 统一放慢的安全电流：最不利母线上 翻色+回收+保持 同时发生也不过载
export function uniformLevel(net:ElectroNet){
  let level=Infinity;
  for(const b of net.buses){
    const cells=net.cells.filter(c=>c.bus===b.index);
    const holds=cells.length*COATING.B.iLeak*1.03;
    const n=net.hintNames.map((_,h)=>cells.filter(c=>c.hint===h).length);
    let worst=0;
    for(let h=0;h<n.length;h++)worst=Math.max(worst,n[h]+(h>0?n[h-1]:0));
    level=Math.min(level,(LIMIT.ret-holds)/Math.max(1,worst));
  }
  return Math.max(0.05,+level.toFixed(3));
}

export function buildElectro(tiles:Tile[],cutSel:CutSel):ElectroPlan{
  const net=buildNet(tiles);
  const level=uniformLevel(net);
  const base=simulate(net,'smart',null);          // 无断边的原计划
  const naive=simulate(net,'naive',null);         // 各块最快：共享回路过载
  const uniform=simulate(net,'uniform',null,level); // 统一放慢：停留时间流失
  let cutBus:number|null=null;
  if(cutSel==='auto'){
    const load=net.buses.map(b=>b.edges.reduce((s,e)=>s+base.edgeHourly.slice(0,CUT_T+1).reduce((ss,h)=>ss+(h[e]??0),0),0));
    cutBus=load.indexOf(Math.max(...load));
  }else cutBus=cutSel;
  const smart=simulate(net,'smart',cutBus);        // 断边后重算
  return {net,smart,base,naive,uniform,cutBus,uniformLevel:level};
}
