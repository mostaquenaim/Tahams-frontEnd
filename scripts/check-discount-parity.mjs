#!/usr/bin/env node
// Checks that the shop's discount rule (utils/discounts.js) gives exactly the
// same answers as the backend's (src/Pricing/discounts.ts, docs/DISCOUNTS.md
// in the backend), on random products, discounts and times. If they drift, a
// page shows one price and checkout charges another.
//
//   npm run check:discount-parity -- --backend ../../Tahams-backend [--cases 20000]
//
// Exits non-zero on any difference.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const argOf = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const backend = argOf('--backend') || process.env.TAHAMS_BACKEND;
const CASES = Number(argOf('--cases') || 20000);
if (!backend) {
  console.error('Give the backend folder: --backend <path to Tahams-backend> (or TAHAMS_BACKEND).');
  process.exit(2);
}

// shop rule: ES module syntax in a .js file, so load a copy as .mjs
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'discount-parity-'));
const shopCopy = path.join(tmp, 'discounts.mjs');
fs.copyFileSync(path.join(root, 'utils', 'discounts.js'), shopCopy);
const shop = await import(pathToFileURL(shopCopy).href);

// backend rule: TypeScript, compiled with the backend's own compiler
const backendFile = path.resolve(backend, 'src', 'Pricing', 'discounts.ts');
const ts = createRequire(path.resolve(backend, 'package.json'))('typescript');
const js = ts.transpileModule(fs.readFileSync(backendFile, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const beCopy = path.join(tmp, 'discounts.cjs');
fs.writeFileSync(beCopy, js);
const be = createRequire(import.meta.url)(beCopy);
fs.rmSync(tmp, { recursive: true, force: true });

// deterministic random numbers, so a failure can be reproduced
let seed = 20261212;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (list) => list[Math.floor(rand() * list.length)];

const NOW = Date.parse('2026-12-12T10:00:00Z');
const MIN = 60_000;
const time = () =>
  pick([
    null, null, undefined, '',
    new Date(NOW + Math.round((rand() - 0.5) * 20) * MIN).toISOString(),
    new Date(NOW + Math.round((rand() - 0.5) * 20) * MIN), // a Date object
    new Date(NOW).toISOString(), // exactly now: start counts, end does not
    'not a date',
  ]);
const percent = () => pick([0, 0, 5, 10, 10, 20, 30, 100, 150, -5, 12.7, '15', null, undefined, 'x']);
const product = () => ({
  discountPercentage: percent(),
  discountStartsAt: time(),
  discountEndsAt: time(),
  typeDiscounts: pick([
    undefined, null, [],
    Array.from({ length: 1 + Math.floor(rand() * 3) }, () => ({
      typeId: pick([1, 2, 3, '4', null]),
      percent: percent(),
      startsAt: time(),
      endsAt: time(),
    })),
  ]),
});

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const problems = [];
for (let i = 0; i < CASES && problems.length < 10; i++) {
  const p = product();
  const now = NOW + Math.round((rand() - 0.5) * 24) * MIN + pick([0, 0, 1, -1, 30_000]);
  const checks = [
    ['bestDiscount', shop.bestDiscount(p, now), be.bestDiscount(p, now)],
    ['nextDiscountChange', shop.nextDiscountChange(p, now), be.nextDiscountChange(p, now)],
    ...shop.discountWindows(p).map((w, k) => [
      `discountStatus (window ${k})`,
      shop.discountStatus(w, now),
      be.discountStatus(be.discountWindows(p)[k], now),
    ]),
    ['discountWindows', shop.discountWindows(p), be.discountWindows(p)],
  ];
  for (const [what, a, b] of checks) {
    if (!same(a, b)) {
      problems.push(`${what} differs for case ${i} at ${new Date(now).toISOString()}\n` +
        `  product: ${JSON.stringify(p)}\n  shop:    ${JSON.stringify(a)}\n  backend: ${JSON.stringify(b)}`);
    }
  }
}

if (problems.length) {
  console.error(`Discount rule differs between shop and backend:\n${problems.join('\n')}`);
  process.exit(1);
}
console.log(`Discount rule: shop and backend agree on ${CASES} random cases.`);
