# 墨织

水墨风数织（Nonogram / Picross）解谜小游戏。一笔一画，织出山水。

按行列线索在网格中填墨或点沙，完成后会显现一幅水墨画，并配一句五言诗。共 **14 章 98 关**，棋盘从 3×3 逐步过渡到 12×12。

## 玩法

- 行列旁的数字表示连续墨格的长度，多段之间至少隔一个空格；例如 `[3, 1]` 表示一段 3 格、一段 1 格。
- 左键点击格子填墨，右键（或切换到点沙模式）标记确定为空的格子。
- 填错会计入误笔；可以用「悔笔」撤销上一步，用「墨引」获得提示，用「重来」清空整盘。
- 所有关卡均经过校验，保证唯一解。
- 首次进入会引导新手教程。

| 快捷键 | 作用 |
| --- | --- |
| `1` / `2` | 切换填墨 / 点沙 |
| `Z` | 悔笔 |
| `H` | 墨引（提示） |
| `C` | 检查 |
| `R` | 重来 |
| `Esc` | 返回 |

进度保存在浏览器 `localStorage` 的 `mo-zhi-save-v1`，无需后端服务。

## 本地运行

需要 Node.js 18+。

```bash
npm install
npm run dev        # 开发服务器
npm run build      # 类型检查 + 构建到 dist/
npm run preview    # 预览构建结果
npm run check:levels  # 校验所有关卡线索与唯一解
```

## 项目结构

```text
index.html              页面骨架与各界面容器
src/
  main.ts               界面切换、交互与游戏主循环
  style.css             水墨风样式与响应式布局
  game/
    engine.ts           数织规则、落笔/悔笔/提示/判定
    levels.json         关卡数据（14 章 98 关）
    levels.ts           关卡解析、章节名与线索生成
    render.ts           棋盘/印章/背景的 canvas 绘制
    paper.ts            纸张纹理效果
    audio.ts            音效
    save.ts             存档与评分
    tutorial.ts         新手教程步骤
scripts/                图案试验、关卡校验、素材与 TapTap 打包脚本
tests/game/             玩法回归用例（JSON）
dist/                   已构建的静态站点，可直接部署
shots-720/              720p 截图
mozhi-demo.mp4          玩法演示视频
```

## 关卡数据

`src/game/levels.json` 中 `pattern` 用 `#` 表示墨格、`.` 表示白格；行/列线索由代码从图案自动计算，无需手写。新增关卡时请保证每行长度一致，并运行 `npm run check:levels` 验证唯一解。

## 技术栈

TypeScript + Vite + 原生 Canvas，无运行时框架依赖。前端静态资源，可部署到任意静态托管服务。
