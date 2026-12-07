# 无周期 · 准晶镶嵌图案工坊

安装并启动

```sh
npm ci
npm run dev
```

Docker 启动后访问 http://127.0.0.1:8065 。

```sh
docker compose up --build
```

## 通电变色 · 实体拼装模式

画布标题栏切换到「通电变色」后，同一幅准晶图案变成可通电变色的实体拼装：

- 每块砖两种涂层（黛蓝 / 品红），各有翻色电荷、保持漏电与温度上限；反向驱动可回收约 70% 电荷。
- 导线只沿实际砖边布设：边界环驱动、十条放射共用回流边（相邻砖共用一条），接头限流。
- 颜色提示按环带互相接续，波向中心推进，中细符（中心十块）点亮后须保持到任务结束。
- 排程对照：各块最快会让共享回路过载，统一放慢又保不住中细符停留时间，错峰调度两者兼顾。
- 可断开任一已铺回流边：受影响的砖沿边网应急搭接到相邻母线，余下提示自动重算。
- 导出：线网 JSON、逐时读数 CSV（按真实电荷积分核对）、边流读数 CSV、核对报告 TXT。

无头校验（仿真与渲染冒烟）：

```sh
npx esbuild scripts/check-electro.ts --bundle --format=esm --platform=node --outfile=/tmp/check-electro.mjs && node /tmp/check-electro.mjs
npx esbuild scripts/check-cuts.ts --bundle --format=esm --platform=node --outfile=/tmp/check-cuts.mjs && node /tmp/check-cuts.mjs
npx esbuild scripts/smoke.tsx --bundle --format=esm --platform=node --jsx=automatic --packages=external --outfile=scripts/.smoke.mjs && node scripts/.smoke.mjs && rm scripts/.smoke.mjs
```
