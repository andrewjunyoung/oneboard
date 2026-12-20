// Rebuild data/cuv.js from scrollmapper's ChiUn.json (和合本, traditional, public domain).
//   curl -LO https://raw.githubusercontent.com/scrollmapper/bible_databases/master/formats/json/ChiUn.json
//   npm i opencc-js && node build.mjs ChiUn.json data/cuv.js
import fs from 'fs';
import * as OpenCC from 'opencc-js';
const [src, out] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(src, 'utf8'));
const names = '創世記 出埃及記 利未記 民數記 申命記 約書亞記 士師記 路得記 撒母耳記上 撒母耳記下 列王紀上 列王紀下 歷代志上 歷代志下 以斯拉記 尼希米記 以斯帖記 約伯記 詩篇 箴言 傳道書 雅歌 以賽亞書 耶利米書 耶利米哀歌 以西結書 但以理書 何西阿書 約珥書 阿摩司書 俄巴底亞書 約拿書 彌迦書 那鴻書 哈巴谷書 西番雅書 哈該書 撒迦利亞書 瑪拉基書 馬太福音 馬可福音 路加福音 約翰福音 使徒行傳 羅馬書 哥林多前書 哥林多後書 加拉太書 以弗所書 腓立比書 歌羅西書 帖撒羅尼迦前書 帖撒羅尼迦後書 提摩太前書 提摩太後書 提多書 腓利門書 希伯來書 雅各書 彼得前書 彼得後書 約翰一書 約翰二書 約翰三書 猶大書 啟示錄'.split(' ');
if (d.books.length !== 66) throw new Error('expected 66 books');
const t2s = OpenCC.Converter({ from: 'tw', to: 'cn' });
// source has word-segmentation spaces and "a" placeholders for merged verses
const clean = t => t.replace(/\s+/g, '').replace(/[a-zA-Z0-9\-﹞]/g, '').replace(/[‧•．]/g, '·');
// [[bookName, [[[verseNo, text], ...] per chapter]], ...]
const data = d.books.map((b, i) => [t2s(names[i]), b.chapters.map(c =>
  c.verses.map(v => [v.verse, t2s(clean(v.text))]).filter(([, t]) => /[一-鿿]/.test(t)))]);
fs.writeFileSync(out, `window.BIBLE=${JSON.stringify(data)};\n`);
console.log('wrote', out, data[0][1][0][0]);
