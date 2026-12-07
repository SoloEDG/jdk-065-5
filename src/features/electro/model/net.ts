import type { Point,Tile } from '../../../shared/document';
import { center,pointKey } from '../../../shared/geometry';
import { tileEdges } from '../../matching';
import { COATING,LIMIT,RINGS } from './params';

export type WireRole='ring'|'bus'|'branch';
export type WireEdge={id:string;a:string;b:string;role:WireRole;bus:number;limit:number};
export type Bus={index:number;angle:number;verts:string[];edges:string[];root:string};
export type CellDef={
  index:number;id:string;symbol:boolean;ring:number;hint:number;bus:number;
  cx:number;cy:number;qFlipA:number;qFlipB:number;iLeakA:number;iLeakB:number;tMaxA:number;tMaxB:number;
  driveV:string;retV:string;drivePath:string[];retPath:string[];driveVerts:string[];retVerts:string[];
  edgeMult:[string,number][];vertMult:[string,number][];
};
export type ElectroNet={
  verts:Record<string,Point>;edges:WireEdge[];edgeById:Record<string,WireEdge>;
  adj:Record<string,{to:string;edge:string}[]>;
  buses:Bus[];boundary:Set<string>;cells:CellDef[];hintNames:string[];origin:string;
};
export const HINT_NAMES=['最外环','外环','中环','内环','最内环','中细符'];

const angDiff=(a:number,b:number)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
function hash(id:string){let h=2166136261;for(const c of id){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0)/4294967296;}

// 沿路径边序列走出顶点序列（用于接头电流核算）
export function walk(edgeById:Record<string,WireEdge>,start:string,path:string[]){
  const out=[start];let cur=start;
  for(const eid of path){const e=edgeById[eid];cur=e.a===cur?e.b:e.a;out.push(cur);}
  return out;
}
// 边/顶点在驱动+回流路径中的重数（同一接头被两条导线经过要计两次）
function mult(edges:string[],verts:string[]):{edgeMult:[string,number][];vertMult:[string,number][]}{
  const em=new Map<string,number>(),vm=new Map<string,number>();
  edges.forEach(e=>em.set(e,(em.get(e)??0)+1));
  verts.forEach(v=>vm.set(v,(vm.get(v)??0)+1));
  return {edgeMult:[...em],vertMult:[...vm]};
}
const cellMult=(c:Pick<CellDef,'drivePath'|'retPath'|'driveVerts'|'retVerts'>)=>mult([...c.drivePath,...c.retPath],[...c.driveVerts,...c.retVerts]);

// 在边网上做广度优先布线，返回途经边 id（导线只沿实际砖边布设）
export function route(adj:ElectroNet['adj'],start:string,targets:Set<string>,banned?:Set<string>):string[]|null{
  if(targets.has(start))return [];
  const prev:Record<string,{from:string;edge:string}>={};const queue=[start];const seen=new Set([start]);
  while(queue.length){
    const v=queue.shift()!;
    for(const {to,edge} of adj[v]??[]){
      if(seen.has(to)||banned?.has(edge))continue;
      seen.add(to);prev[to]={from:v,edge};
      if(targets.has(to)){
        const path:string[]=[];let cur=to;
        while(cur!==start){const p=prev[cur];path.push(p.edge);cur=p.from;}
        return path;
      }
      queue.push(to);
    }
  }
  return null;
}

export function buildNet(tiles:Tile[]):ElectroNet{
  // 1. 收集实际边网：顶点与去重砖边
  const verts:Record<string,Point>={};
  const use:Record<string,{a:string;b:string;n:number}>= {};
  for(const tile of tiles)for(const e of tileEdges(tile)){
    const ka=pointKey(e.a),kb=pointKey(e.b);
    verts[ka]=e.a;verts[kb]=e.b;
    const id=[ka,kb].sort().join('|');
    use[id]=use[id]?{...use[id],n:use[id].n+1}:{a:ka,b:kb,n:1};
  }
  const boundary=new Set<string>();
  for(const e of Object.values(use))if(e.n===1){boundary.add(e.a);boundary.add(e.b);}
  const adj:ElectroNet['adj']={};
  for(const [id,e] of Object.entries(use)){
    (adj[e.a]??=[]).push({to:e.b,edge:id});(adj[e.b]??=[]).push({to:e.a,edge:id});
  }
  const radius=(k:string)=>Math.hypot(verts[k].x,verts[k].y);
  const angle=(k:string)=>Math.atan2(verts[k].y,verts[k].x);
  const origin=pointKey({x:0,y:0});

  // 2. 十条回流母线：沿 (2j+1)π/10 方向的实际砖边链，几个相邻砖共用一条回流边。
  //    链与链不共用边（各占独立线槽），内端止于内十边形，经端子排（@gnd）回电源。
  const buses:Bus[]=[];
  const claimed=new Set<string>();
  for(let j=0;j<10;j++){
    const angle0=(2*j+1)*Math.PI/10;
    let cur=[...boundary].reduce((best,k)=>angDiff(angle(k),angle0)<angDiff(angle(best),angle0)?k:best);
    const chain:string[]=[cur];const edges:string[]=[];const seen=new Set([cur]);
    while(radius(cur)>0.3){
      const next=(adj[cur]??[])
        .filter(({to,edge})=>!seen.has(to)&&!claimed.has(edge)&&radius(to)<radius(cur)-1e-9)
        .sort((x,y)=>angDiff(angle(x.to),angle0)-angDiff(angle(y.to),angle0))[0];
      if(!next)break;
      edges.push(next.edge);claimed.add(next.edge);cur=next.to;seen.add(cur);chain.push(cur);
    }
    buses.push({index:j,angle:angle0,verts:chain,edges,root:cur});
  }
  const busEdge=new Map<string,number>();
  buses.forEach(b=>b.edges.forEach(e=>busEdge.set(e,b.index)));

  // 3. 边角色：边界环=驱动母线，放射链=共用回流边，其余=分支导线
  const edges:WireEdge[]=Object.entries(use).map(([id,e])=>{
    const bus=busEdge.get(id);
    const role:WireRole=bus!==undefined?'bus':(e.n===1?'ring':'branch');
    return {id,a:e.a,b:e.b,role,bus:bus??-1,limit:role==='bus'?LIMIT.ret:role==='ring'?LIMIT.ring:LIMIT.branch};
  });
  const edgeById=Object.fromEntries(edges.map(e=>[e.id,e]));

  // 4. 砖→母线归属、端子与布线路径
  const isSymbol=(t:Tile)=>t.points.some(p=>Math.hypot(p.x,p.y)<1e-6);
  const placed=tiles.map((tile,index)=>{
    const c=center(tile);const theta=Math.atan2(c.y,c.x);
    const bus=((Math.round((theta-Math.PI/10)/(Math.PI/5))%10)+10)%10;
    const keys=tile.points.map(pointKey);
    const driveV=keys.reduce((a,b)=>radius(a)>=radius(b)?a:b);
    const retV=keys.reduce((a,b)=>{
      const da=Math.abs(radius(a)*Math.sin(angle(a)-buses[bus].angle));
      const db=Math.abs(radius(b)*Math.sin(angle(b)-buses[bus].angle));
      return da<=db?a:b;
    });
    return {tile,index,bus,driveV,retV,cx:c.x,cy:c.y,symbol:isSymbol(tile)};
  });
  const wire=(p:{bus:number;driveV:string;retV:string})=>{
    const drivePath=route(adj,p.driveV,boundary)??[];
    const near=route(adj,p.retV,new Set(buses[p.bus].verts))??[];
    const hit=walk(edgeById,p.retV,near).at(-1)!;
    const i=buses[p.bus].verts.indexOf(hit);
    return {drivePath,retPath:[...near,...buses[p.bus].edges.slice(Math.max(0,i))]};
  };
  const rings=placed.filter(p=>!p.symbol).sort((a,b)=>Math.hypot(b.cx,b.cy)-Math.hypot(a.cx,a.cy));
  const ringOf=new Map<number,number>();
  rings.forEach((p,i)=>ringOf.set(p.index,Math.min(RINGS-1,Math.floor(i*RINGS/rings.length))));

  const cells:CellDef[]=placed.map(p=>{
    const v=0.97+0.06*hash(p.tile.id);
    const {drivePath,retPath}=wire(p);
    const ring=p.symbol?RINGS:(ringOf.get(p.index)??0);
    const base={
      index:p.index,id:p.tile.id,symbol:p.symbol,ring,hint:p.symbol?RINGS:RINGS-1-ring,
      bus:p.bus,cx:p.cx,cy:p.cy,
      qFlipA:COATING.A.qFlip*v,qFlipB:COATING.B.qFlip*v,
      iLeakA:COATING.A.iLeak*(2-v),iLeakB:COATING.B.iLeak*(2-v),
      tMaxA:COATING.A.tMax,tMaxB:COATING.B.tMax,
      driveV:p.driveV,retV:p.retV,drivePath,retPath,
      driveVerts:walk(edgeById,p.driveV,drivePath),retVerts:walk(edgeById,p.retV,retPath),
    };
    return {...base,...cellMult(base)};
  });
  return {verts,edges,edgeById,adj,buses,boundary,cells,hintNames:HINT_NAMES,origin};
}

// 断边后重算：凡路径穿过断边的砖都重新布线（驱动与回流都可能跨过被断的边），
// 被断母线的砖按最近原则改接两侧相邻母线，应急搭接仍沿实际边网
export function reroute(net:ElectroNet,cells:CellDef[],cutBus:number){
  const banned=new Set(net.buses[cutBus].edges);
  const neighbors=[(cutBus+1)%10,(cutBus+9)%10];
  const jmp=new Set<string>();
  const moved:string[]=[];
  const usedBy=new Map<number,number>();
  const next=cells.map(c=>{
    let {drivePath,retPath,bus}=c,changed=false;
    if(drivePath.some(e=>banned.has(e))){
      const p=route(net.adj,c.driveV,net.boundary,banned);
      if(p===null)return c;
      p.forEach(e=>jmp.add(e));drivePath=p;changed=true;
    }
    if(bus===cutBus||retPath.some(e=>banned.has(e))){
      const options=(bus===cutBus?neighbors:[bus])
        .map(j=>({j,path:route(net.adj,c.retV,new Set(net.buses[j].verts),banned)}))
        .filter((o):o is {j:number;path:string[]}=>o.path!==null)
        .sort((a,b)=>a.path.length-b.path.length);
      if(!options.length)return c;
      const {j:toBus,path:near}=options[0];
      near.forEach(e=>jmp.add(e));
      const hit=walk(net.edgeById,c.retV,near).at(-1)!;
      const i=net.buses[toBus].verts.indexOf(hit);
      retPath=[...near,...net.buses[toBus].edges.slice(Math.max(0,i))];
      bus=toBus;usedBy.set(toBus,(usedBy.get(toBus)??0)+1);changed=true;
    }
    if(!changed)return c;
    moved.push(c.id);
    const base={...c,bus,drivePath,retPath,
      driveVerts:walk(net.edgeById,c.driveV,drivePath),retVerts:walk(net.edgeById,c.retV,retPath)};
    return {...base,...cellMult(base)};
  });
  const targets=[...usedBy.entries()].sort((a,b)=>b[1]-a[1]).map(([j])=>j);
  return {cells:next,banned,jmp,targets,moved};
}
