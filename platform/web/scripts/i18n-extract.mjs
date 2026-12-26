// Interfeys matnlarini (o'zbekcha) yig'adi → src/i18n/source.json
// Ishlatish: node scripts/i18n-extract.mjs          — yangilash
//            node scripts/i18n-extract.mjs --check  — har tilda tarjimasiz qolgan matnlar (bo'lsa, xato kodi 1)
// Manba: src/main.tsx dan import orqali yetib boriladigan hamma fayl va foydalanuvchiga boradigan server xabarlari (app/*.py).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import ts from 'typescript';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = join(ROOT, 'src');

const resolve = (from, spec) => {
  if (!spec.startsWith('.')) return null;
  const base = join(dirname(from), spec);
  return [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')].find((p) => /\.tsx?$/.test(p) && existsSync(p) && statSync(p).isFile()) ?? null;
};
const parse = (f) => ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

// Ishlatiladigan fayllar (eski, ulanmagan komponentlar tarjima qilinmaydi).
const files = new Map();
const visitFile = (f) => {
  if (files.has(f) || f.startsWith(join(SRC, 'i18n'))) return;
  const sf = parse(f);
  files.set(f, sf);
  const go = (n) => {
    const spec = (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier ? n.moduleSpecifier
      : ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword ? n.arguments[0] : null;
    if (spec && ts.isStringLiteral(spec) && !(ts.isImportDeclaration(n) && n.importClause?.isTypeOnly)) { const p = resolve(f, spec.text); if (p) visitFile(p); }
    ts.forEachChild(n, go);
  };
  go(sf);
};
visitFile(join(SRC, 'main.tsx'));

const TEXT_ATTRS = new Set(['title', 'aria-label', 'placeholder', 'alt', 'label', 'summary', 'sub', 'subtitle', 'text', 'message', 'note', 'cancelText', 'holdingLabel', 'busyLabel', 'doneLabel', 's']);
// Bu chaqiruvlarga berilgan satrlar ekranga chiqmaydi.
const CODE_CALLS = new Set(['querySelector', 'querySelectorAll', 'closest', 'matches', 'matchMedia', 'getItem', 'setItem', 'removeItem', 'addEventListener', 'removeEventListener', 'getElementById', 'setProperty', 'getPropertyValue', 'toLocaleString', 'toLocaleTimeString', 'toLocaleDateString', 'createElement', 'createElementNS', 'setAttribute', 'getAttribute', 'removeAttribute', 'split', 'startsWith', 'endsWith', 'includes', 'indexOf', 'RegExp', 'Event', 'CustomEvent', 'fetch', 'accountApi', 'call', 'warn', 'info', 'debug', 'log', 'getContext', 'animate', 'test', 'replace']);
const KEEP = new Set(['Apexory', 'Apex AI', 'Binance', 'Telegram', 'Google', 'USDT', 'Bitcoin', 'Ethereum', 'Apex Trade', 'noopener noreferrer']); // atoqli nomlar
const CODE = new Set(['old', 'new', 'reduce', 'system', 'auto', 'dark', 'light', 'all', 'error', 'skip', 'trade', 'copy', 'liq', 'acc', 'sig', 'closed', 'open', 'close', 'order', 'tp', 'tun', 'kun', 'soft', 'modal-back ask']); // holat kalitlari va fayl/klass nomlari
// Satrlarga birikib keladigan yolg'iz so'zlar (yig'uvchi ularni kalitdan ajrata olmaydi).
const EXTRA = ['bugun', 'stop', 'equity', 'umumiy hajm {0}x', '{0}% yopildi', 'hozirgina', '{0} daqiqa', '{0} soat', '{0} kun', '{0} soniya', '{0} oy', '{0}/oy', '{0} ta', 'Premium signallar — birinchi bo‘lib.', '{0} / {1} foyda',
  'Hozircha savollarga to‘liq javob bera olmayman, lekin kerakli bo‘limni ochib beraman.'];
const norm = (s) => s.replace(/\s+/g, ' ').trim();
const looksCode = (s) => /\bsans-serif$/.test(s) || /\b(translate|scale|rotate|skew|hsl|circle|inset|polygon)\w*\(|cubic-bezier\(|^(px\s*)+$/.test(s) || /^(https?:|::|data:|\.{0,2}\/|#[a-f0-9]|--|\.[a-z]|url\(|cubic-|translate3d|input, |nav\.)/.test(s) || /[{}<>=\\]|;(?!\s\p{L})|=>|\bvar\(|\d(px|vh|vw|em|ms)\b|rgba?\(|\b[a-z]+\([\d-]/u.test(s) || /^[A-Z_0-9]+$/.test(s) || /^[MmLlCcZz][\d\s.,-]/.test(s) || /^\S*[_./:]\S*[a-z]\S*$/i.test(s) && !/\s/.test(s) && !/[.…:]$/.test(s) || /^[a-z][\w-]*(\/([\w-]+| ))+$/.test(s);
const out = new Map();
const add = (raw, where, visible) => {
  const v = norm(raw), st = v.replace(/\{\d+\}/g, ' ').trim();
  if (!v || v.length > 480 || KEEP.has(v) || CODE.has(v) || !/\p{L}{2,}/u.test(st) || looksCode(st)) return;
  if (!visible && !/\s/.test(st) && !/^\p{Lu}/u.test(st) && !/['‘’ʻ]/.test(st)) return;   // yolg'iz kichik so'z: ko'pincha kalit
  if (!out.has(v)) out.set(v, where);
};

const MUTE = new Set([join(SRC, 'voice/spoken.ts')]); // raqamlarning o'qilishi: AI'ga ketadi, ekranga chiqmaydi
for (const [f, sf] of files) {
  if (MUTE.has(f)) continue;
  const where = (n) => `${relative(ROOT, f)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const visit = (n, vis) => {
    if (ts.isImportDeclaration(n) || ts.isExportDeclaration(n) || ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n) || ts.isCaseClause(n) && ts.isStringLiteral(n.expression) && n.statements.forEach((s) => visit(s, false)) !== undefined) return;
    if (ts.isCaseClause(n)) return n.statements.forEach((s) => visit(s, false));
    if (ts.isPropertyAssignment(n) && n.name.getText() === 'say') return;   // ovozli AI'ga qaytadigan ma'lumot (voice/tools.ts): ekranga chiqmaydi
    if (ts.isJsxText(n)) return add(n.text, where(n), true);
    if (ts.isJsxAttribute(n)) {
      const name = n.name.getText();
      if (TEXT_ATTRS.has(name) && n.initializer) return visit(n.initializer, true);
      if (/^(className|style|key|id|type|role|href|src|name|d|kind|viewBox|transform|inputMode|autoComplete|accept|data-.*|aria-.*)$/.test(name)) return;
      if (n.initializer && ts.isStringLiteral(n.initializer) && !/\s/.test(n.initializer.text)) return;
    }
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      const nm = ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : n.expression.getText();
      if (CODE_CALLS.has(nm)) { ts.forEachChild(n.expression, (c) => visit(c, false)); n.arguments?.forEach((a) => { if (!ts.isStringLiteralLike(a) && !ts.isTemplateExpression(a)) visit(a, false); }); return; }
    }
    if (ts.isJsxExpression(n) && !ts.isJsxAttribute(n.parent)) vis = true;
    else if (ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) vis = false;
    if (ts.isConditionalExpression(n)) { visit(n.condition, false); visit(n.whenTrue, vis); visit(n.whenFalse, vis); return; }
    if (ts.isBinaryExpression(n) && /^[=!<>]/.test(n.operatorToken.getText()) && n.operatorToken.kind !== ts.SyntaxKind.EqualsToken) { if (!ts.isStringLiteralLike(n.left)) visit(n.left, false); if (!ts.isStringLiteralLike(n.right)) visit(n.right, false); return; }
    if (ts.isElementAccessExpression(n)) return visit(n.expression, false);
    if (ts.isStringLiteralLike(n)) { if (!(ts.isPropertyAssignment(n.parent) && n.parent.name === n)) add(n.text, where(n), vis); return; }
    if (ts.isTemplateExpression(n)) {
      const whole = n.head.text + n.templateSpans.map((sp, i) => `{${i}}${sp.literal.text}`).join('');
      add(whole, where(n), vis);
      if (process.argv.includes('--doubt') && !out.has(norm(whole)) && /\p{Ll}{2,}/u.test(whole.replace(/\{\d+\}/g, ''))) console.log('?', where(n), whole);
      n.templateSpans.forEach((sp) => visit(sp.expression, true));
      return;
    }
    ts.forEachChild(n, (c) => visit(c, vis));
  };
  visit(sf, false);
}
for (const s of EXTRA) add(s, 'extra', true);
for (const s of ['24S', '7K', '30K', '1Y', 'JUFTLIK', 'NATIJA', 'YELKA', 'KARTA EGASI', 'ISM FAMILIYA', 'TAYYOR', 'YUBORILDI']) out.set(s, 'extra'); // bosh harfli yozuvlar
const ui = out.size;

// Server xabarlari: xato javoblari va jurnal yozuvlari ekranda o'zgarishsiz ko'rsatiladi.
const py = JSON.parse(execFileSync('python3', [join(ROOT, 'scripts/i18n_server.py')], { encoding: 'utf8' }));
for (const s of py) add(s, 'server', true);

const list = [...out.keys()].sort((a, b) => a.localeCompare(b));
if (process.argv.includes('--check')) {
  let bad = 0;
  for (const f of readdirSync(join(SRC, 'i18n/locales'))) {
    const d = JSON.parse(readFileSync(join(SRC, 'i18n/locales', f), 'utf8'));
    const miss = list.filter((k) => !d[k]);
    const holes = Object.entries(d).filter(([k, v]) => (k.match(/\{\d+\}/g) ?? []).sort().join() !== (v.match(/\{\d+\}/g) ?? []).sort().join()).map(([k]) => k);
    console.log(`${f}: ${miss.length} ta tarjimasiz, ${holes.length} ta o'zgaruvchisi mos emas`, [...miss, ...holes].slice(0, 5));
    bad += miss.length + holes.length;
  }
  process.exit(bad ? 1 : 0);
}
if (process.argv.includes('--where')) for (const k of list) console.log(`${out.get(k)}\t${k}`);
else {
  writeFileSync(join(SRC, 'i18n/source.json'), JSON.stringify(list, null, 1) + '\n');
  console.log(`${list.length} ta matn (ilova ${ui}, server ${list.length - ui}), ${files.size} fayl`);
}
