/* =========================================================
   1ファイル版をつくるスクリプト
   使い方: このフォルダで  node build.js
   → 「カロリーコンパス.html」が1つできる（ダブルクリックで開ける）
   ※ replace の第2引数に文字列を渡すと $ が特殊記号として解釈され、
      コード中の $ / $$ が壊れる。必ず関数で返すこと。
   ========================================================= */
const fs = require('fs');
const path = require('path');
const dir = __dirname;
const read = (p) => fs.readFileSync(path.join(dir, p), 'utf8');

let html = read('index.html');
const css = read('assets/style.css');
const js = ['assets/foods.js', 'assets/ingredients.js', 'assets/recipes.js', 'assets/app.js'].map(read).join('\n');
const iconData = 'data:image/svg+xml;base64,' + Buffer.from(read('icon.svg')).toString('base64');

html = html
  .replace('<link rel="stylesheet" href="./assets/style.css">', () => '<style>\n' + css + '\n</style>')
  .replace('<link rel="manifest" href="./manifest.json">', '')
  .split('./icon.svg').join(iconData)
  .replace(/<script src="\.\/assets\/(foods|ingredients|recipes)\.js"><\/script>\s*/g, '')
  .replace('<script src="./assets/app.js"></script>', () => '<script>\n' + js + '\n</script>');

const out = path.join(dir, 'カロリーコンパス.html');
fs.writeFileSync(out, html);
console.log('できました → ' + out + '（' + Math.round(fs.statSync(out).size / 1024) + 'KB）');
