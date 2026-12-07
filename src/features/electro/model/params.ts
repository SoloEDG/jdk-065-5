// 通电变色模式 · 物理与任务参数
export const DT=0.25;            // 仿真步长 h（读数按整时导出）
export const HORIZON=24;         // 任务窗口 h
export const THETA=0.8;          // 显色阈值（占翻色电荷比例）
export const ETA_REC=0.7;        // 反向驱动电荷回收率
export const R_BRANCH=2;         // 每砖支路电阻 Ω
export const C_TH=400;           // 砖热容 J/K
export const R_TH=15;            // 砖-环境热阻 K/W
export const T_AMB=25;           // 环境温度 °C
export const FLIP_LEVELS=[0.8,0.6,0.45,0.3];   // 正向翻色电流档 A
export const REC_LEVELS=[-0.6,-0.4];       // 反向回收电流档 A
export const COATING={
  A:{qFlip:0.30,iLeak:0.015,tMax:40,vEc:0.9,name:'黛蓝'},
  B:{qFlip:0.55,iLeak:0.020,tMax:42,vEc:1.2,name:'品红'},
};
export const LIMIT={ret:2.0,ring:24,branch:2.0,jmp:1.2,junction:3.0,origin:24}; // A
export const RINGS=5;            // 颜色提示的环带数（中符另算）
export const DWELL_NEED=10;      // 中符要求停留时间 h
export const HOLD_AFTER_LIT=2;   // 每环点亮后至少保持 h
export const CUT_T=6;            // 断边时刻 h
