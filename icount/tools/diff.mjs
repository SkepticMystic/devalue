// usage: node diff.mjs <base label> <label...> [--node 24]   instructions/op and bytes/op, % change vs base
import fs from 'node:fs';
const a = process.argv.slice(2); let node = '24'; const i = a.indexOf('--node'); if (i >= 0) node = a.splice(i, 2)[1];
const load = (l) => JSON.parse(fs.readFileSync(`${import.meta.dirname}/../out/${l}.node${node}.json`));
const pc = (x, y) => (y ? (100 * (x / y - 1)).toFixed(1).replace(/^(?!-)/, '+') + '%' : 'n/a');
const [b, ...rest] = a; const B = load(b), R = rest.map(load);
console.log(`node ${node}`.padEnd(20), `${b} instr`.padStart(14), ...rest.map((l) => l.slice(-26).padStart(28)));
for (const k of Object.keys(B)) if (R.some((r) => r[k])) console.log(k.padEnd(20), String(B[k].i).padStart(14), ...R.map((r) => (r[k] ? `${pc(r[k].i, B[k].i)}  alloc ${pc(r[k].a, B[k].a)}` : '-').padStart(28)));
