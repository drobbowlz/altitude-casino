// Turn the CC0 card designs (Adrian Kennard, packaged as React components in @letele/playing-cards)
// into plain SVG files. The package is only *parsed* (as text) with acorn; none of its code is run.
// Usage: node extract_cards.js <index.esm.js> <out dir>
const fs = require('fs'), path = require('path'), acorn = require('acorn');
const text = fs.readFileSync(process.argv[2], 'utf8');
const ast = acorn.parse(text, { ecmaVersion: 'latest', sourceType: 'module' });

const kebab = k => ({ className: 'class', xlinkHref: 'xlink:href', xmlSpace: 'xml:space', xmlnsXlink: 'xmlns:xlink' })[k] || k.replace(/[A-Z]/g, m => '-' + m.toLowerCase());
const keepCamel = new Set(['viewBox', 'preserveAspectRatio', 'patternUnits', 'gradientUnits', 'gradientTransform', 'patternTransform', 'clipPathUnits', 'textLength', 'lengthAdjust', 'startOffset', 'stdDeviation', 'baseFrequency', 'numOctaves', 'maskUnits', 'filterUnits']);
const esc = v => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// literal values only: strings, numbers, negative numbers, plain objects
function lit(n) {
  if (n.type === 'Literal') return n.value;
  if (n.type === 'UnaryExpression' && n.operator === '-' && n.argument.type === 'Literal') return -n.argument.value;
  if (n.type === 'ObjectExpression') { const o = {}; for (const p of n.properties) { if (p.type !== 'Property') continue; const k = p.key.type === 'Identifier' ? p.key.name : p.key.value; const v = lit(p.value); if (v !== undefined) o[k] = v; } return o; }
  return undefined; // identifiers (title, titleId, props) are dropped
}
function propsOf(n) {
  if (!n || (n.type === 'Literal' && n.value === null)) return {};
  if (n.type === 'ObjectExpression') return lit(n);
  if (n.type === 'CallExpression' && n.callee.name === '_extends') return Object.assign({}, ...n.arguments.map(propsOf));
  return {};
}
function isCE(n) { return n && n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.property.name === 'createElement'; }
function render(n) {
  if (!n) return '';
  if (n.type === 'Literal') return typeof n.value === 'string' ? esc(n.value) : '';
  if (n.type === 'ConditionalExpression') return ''; // the optional <title>
  if (!isCE(n)) return '';
  const tag = n.arguments[0].value, props = propsOf(n.arguments[1]);
  let a = '';
  for (const k in props) {
    const v = props[k]; if (v == null || k.startsWith('aria-')) continue;
    if (k === 'style' && typeof v === 'object') { a += ` style="${esc(Object.entries(v).map(([p, x]) => kebab(p) + ':' + x).join(';'))}"`; continue; }
    a += ` ${keepCamel.has(k) ? k : kebab(k)}="${esc(v)}"`;
  }
  return `<${tag}${a}>${n.arguments.slice(2).map(render).join('')}</${tag}>`;
}
// const SvgXX = _ref => { ...; return React.createElement("svg", ...) }
const comps = {};
for (const st of ast.body) {
  if (st.type !== 'VariableDeclaration') continue;
  for (const d of st.declarations) {
    if (!d.init || d.init.type !== 'ArrowFunctionExpression') continue;
    const ret = d.init.body.body && d.init.body.body.find(s => s.type === 'ReturnStatement');
    if (ret && isCE(ret.argument)) comps[d.id.name] = render(ret.argument);
  }
}
const names = {};
for (const st of ast.body) if (st.type === 'ExportNamedDeclaration' && !st.declaration) for (const s of st.specifiers) names[s.local.name] = s.exported.name;
const out = path.resolve(process.argv[3]); fs.mkdirSync(out, { recursive: true });
let n = 0; for (const local in names) if (comps[local]) { fs.writeFileSync(path.join(out, names[local] + '.svg'), comps[local]); n++; }
console.log('wrote', n, 'cards to', out);
