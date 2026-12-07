import { renderToString } from 'react-dom/server';
import { Workspace } from '../src/app/Workspace';
import { ElectroPanel,ElectroCanvas,buildElectro } from '../src/features/electro';
import { makeTiling } from '../src/features/growth';
import { createElement } from 'react';

const html=renderToString(createElement(Workspace));
console.log('Workspace 渲染 ok，长度',html.length);

const tiles=makeTiling(3);
const plan=buildElectro(tiles,'auto');
const p1=renderToString(createElement(ElectroPanel,{plan,cutSel:'auto',setCutSel:()=>{}}));
console.log('ElectroPanel 渲染 ok，长度',p1.length,'含核对项',(p1.match(/✓/g)??[]).length,'个 ✓');
const c1=renderToString(createElement(ElectroCanvas,{tiles,net:plan.net,run:plan.smart,hour:12,dark:false}));
console.log('ElectroCanvas 渲染 ok，长度',c1.length);
