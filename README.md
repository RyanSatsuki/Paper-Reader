# 🌱 孟德尔《植物杂交实验》交互式精读网页

> 一个纯静态、零依赖的英文经典学术论文精读工具，帮助生物/遗传学新手无痛读懂孟德尔 1865 年奠基论文《Experiments on Plant Hybrids》（2016 年 *GENETICS* 期刊 Abbott & Fairbanks 英译版）。

## 🔗 在线阅读

部署到 GitHub Pages 后，可通过以下地址直接访问：

```text
https://ryansatsuki.github.io/Paper-Reader/paper-reader
```

也可以直接下载本项目，**双击 `index.html`** 在浏览器中完全离线阅读。

---

## ✨ 主要功能

- **📑 清晰章节排版 + 左侧目录跳转**：完整还原论文全部 13 个章节、160 个英文段落、14 张实验数据表与 8 处遗传公式，阅读时自动高亮当前章节并显示阅读进度。
- **🟡 生词淡黄色高亮 + 点击弹出卡片**：精选全篇 235 个超出高中/四级难度的学术词汇与遗传/植物学术语（共 1,325 处标注），点击即可在旁边弹出音标、词性、核心释义和结合当前句语境的中文解释（如 `character` 性状、`keel` 龙骨瓣、`germ` 卵细胞等）。
- **💡 新手大白话导读 + 段落中文大意折叠**：每个大章节开头都有通俗易懂的中文导读（附孟德尔原著代际称呼与现代 F₁/F₂/F₃ 的对应说明）；每个英文段落下方配有「📖 看中文大意」折叠按钮，支持一键展开/收起全部大意。
- **📒 自动生词本（本地保存 + 导出笔记）**：点击过的生词会自动收录到右侧生词本，刷新页面不丢失；支持搜索、标记「已掌握」、点击跳回原文位置，以及一键导出 Markdown 复习清单。
- **📦 100% 纯静态**：无需后端服务器、无需外部 API 密钥、无需构建步骤，拖到 GitHub Pages 即可免费托管。

---

## 📁 文件说明

| 文件名 | 作用 |
| --- | --- |
| `index.html` | 网页主入口，直接双击就能在浏览器打开 |
| `styles.css` | 页面视觉样式与三栏响应式排版 |
| `app.js` | 目录滚动定位、生词高亮弹窗、折叠大意、生词本本地存储与导出逻辑 |
| `paper-data.js` | 论文完整英文正文、数据表、遗传公式、章节导读与逐段中文大意 |
| `vocab-data.js` | 全篇 235 个超纲生词与专业术语库（含音标与语境释义） |
| `2016_Mendel_Abbott_Fairbanks_Experiments_on_Plant_Hybrids_Genetics.pdf` | 原始英文论文 PDF 文件 |

---

## 📚 文献来源与版权说明

- **原著**：Gregor Mendel, *Versuche über Pflanzen-Hybriden*（1865 年 2 月 8 日与 3 月 8 日宣读）
- **英译本**：Scott Abbott & Daniel J. Fairbanks (2016), *"Experiments on Plant Hybrids by Gregor Mendel"*, *GENETICS*, Vol. 204, No. 2, pp. 407–422. DOI: `10.1534/genetics.116.195198`
- 原英译论文采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 开放获取协议发布。
