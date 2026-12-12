/**
 * 把 dist 打包成一个自包含的 HTML 文件：
 *   - CSS 内联进 <style>
 *   - JS 内联进 <script type="module">
 * 产物 release/人物卡工坊.html 双击即可用，不需要服务器、不需要 Node。
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const outDir = join(root, 'release');

function findAsset(dir, ext) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      const nested = findAsset(p, ext);
      if (nested) return nested;
    } else if (name.endsWith(ext)) {
      return p;
    }
  }
  return null;
}

let html = readFileSync(join(dist, 'index.html'), 'utf8');

const cssPath = findAsset(join(dist, 'assets'), '.css');
const jsPath = findAsset(join(dist, 'assets'), '.js');

if (cssPath) {
  const css = readFileSync(cssPath, 'utf8');
  // 用函数做替换：字符串替换会把 CSS/JS 里的 $& $` 之类当成替换模式，把代码写坏
  html = html.replace(/<link[^>]+rel="stylesheet"[^>]*>/i, () => `<style>\n${css}\n</style>`);
}

if (jsPath) {
  // 防止脚本内容里的 </script> 提前闭合
  const js = readFileSync(jsPath, 'utf8').replace(/<\/script>/gi, '<\\/script>');
  html = html.replace(
    /<script[^>]*src="[^"]*"[^>]*><\/script>/i,
    () => `<script type="module">\n${js}\n</script>`
  );
}

// 顺手去掉 modulepreload（资源已内联，留着会去请求不存在的文件）
html = html.replace(/<link[^>]+rel="modulepreload"[^>]*>/gi, '');

html = html.replace(
  '<title>',
  '<meta name="color-scheme" content="dark">\n    <title>'
);

// favicon：把 64px 图标塞成 data URI，单文件里也带图标
const favicon = join(root, 'build', 'icon-64.png');
try {
  const b64 = readFileSync(favicon).toString('base64');
  html = html.replace(
    '</head>',
    () => `  <link rel="icon" type="image/png" href="data:image/png;base64,${b64}" />\n  </head>`
  );
} catch {
  console.warn('! 没找到 build/icon-64.png，跳过 favicon（先跑 npm run icon）');
}

mkdirSync(outDir, { recursive: true });
const outFile = join(outDir, '人物卡工坊.html');
writeFileSync(outFile, html, 'utf8');

// 同时输出到 docs/，GitHub Pages 从这里发布
const docsDir = join(root, 'docs');
mkdirSync(docsDir, { recursive: true });
writeFileSync(join(docsDir, 'index.html'), html, 'utf8');

const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(0);
console.log(`✓ ${outFile}  (${kb} KB)`);
console.log(`✓ ${join(docsDir, 'index.html')}  (Pages)`);
