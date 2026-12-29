# Zeta Space 文档站 · Docs site

本目录是 <https://zetaovo.github.io/Zeta-Space/> 的源文件，由 GitHub Pages 直接发布 `main` 分支的 `/docs` 目录。页面打开时按浏览器语言自动显示中文或英文，右上角可以手动切换，选择会记在浏览器里；也可以用 `?lang=zh`、`?lang=en`、`?doc=install` 这类参数直接打开指定语言和篇章。

- `index.html`、`assets/site.css`、`assets/site.js`：页面、样式与语言/渲染逻辑。
- `assets/marked.umd.js`、`assets/mermaid.min.js`：Markdown 与流程图渲染库（MIT，许可证见同目录 `*.LICENSE.txt`）。Mermaid 只在含流程图的页面按需加载。
- `content/`：根目录 `*.md` 与 `gallery/` 截图的同步副本，由脚本生成，请不要直接编辑。

修改根目录文档或截图后运行（需要 Node.js）：

```powershell
node docs/sync-content.mjs          # 同步到 docs/content/
node docs/sync-content.mjs --check  # 只检查是否过期，过期时退出码为 1
```

推送到 `main` 后 Pages 会自动重新发布；如果只改了 `docs/` 以外的文件，记得先同步，否则网站仍会显示旧内容。
