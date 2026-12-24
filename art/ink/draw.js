'use strict';
// Prints one picture's frames as JSON for render.py. `node draw.js dragon-O`, `node draw.js --list dragon`, `node draw.js dragon-O --look` (one frame)
const fs = require('fs'), path = require('path');
const BOOKS = fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && !['kit.js', 'draw.js'].includes(f)).map(f => f.slice(0, -3));
const book = b => require(path.join(__dirname, b + '.js')), args = process.argv.slice(2);
if (args[0] === '--list') {
  const want = args.slice(1), all = BOOKS.flatMap(b => Object.keys(book(b)).map(k => b + '-' + k));
  console.log((want.length ? want.flatMap(w => all.includes(w) ? [w] : all.filter(a => a.startsWith(w + '-'))) : all).join('\n')); process.exit();
}
const i = args[0].indexOf('-'), P = book(args[0].slice(0, i))[args[0].slice(i + 1)], look = args.includes('--look');
const at = args.find(a => a.startsWith('--at=')), n = look ? 1 : P.n || 1, run = (fn, n) => Array.from({ length: n }, (_, k) => fn(at ? +at.slice(5) : k / n));
console.log(JSON.stringify({ ...P, frames: run(P.draw, n), win: P.win && !look ? run(P.win, P.wn || n) : null, draw: undefined }));
