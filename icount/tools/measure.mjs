// Instructions per op (callgrind, steady state, median of 7 windows) + V8 bytes allocated per op, for one devalue checkout.
// Load-independent and repeatable to ~0.5%. GC is mostly excluded from instructions: that is what the alloc column is for.
// usage: node measure.mjs <label> <checkout dir> [--node 24] [--only regex] [--jobs 5] [--cpus 10-15] [--no-docker] [--flat]
//   writes out/<label>.node<ver>.json  { workload: { i: instructions/op, a: bytes/op, spread: % } } (merged into an existing file)
//   --no-docker (cloud): valgrind on PATH, node binaries at $NODEDIR/node22 etc, addon at $CG
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { workloads } from './workloads.mjs';
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf('--' + n); if (i < 0) return d; const v = argv[i + 1]; argv.splice(i, 2); return v; };
const flag = (n) => { const i = argv.indexOf('--' + n); if (i < 0) return false; argv.splice(i, 1); return true; };
const node = opt('node', '24'), only = new RegExp(opt('only', '.')), jobs = opt('jobs', '5'), cpus = opt('cpus', '10-15'), bare = flag('no-docker'), flat = flag('flat');
const [name, dir] = argv;
const label = flat ? `${name}.flat` : name; // --flat results are kept apart: compare them only with each other
const bench = path.resolve(import.meta.dirname, '..');
const names = Object.keys(workloads).filter((k) => only.test(k));
const B = bare ? bench : '/bench', root = bare ? path.resolve(dir) : '/dv';
const one = `echo "$1 $(BENCH=${B} ${B}/tools/icount.sh ${node} ${root} $1) $(\${NODEDIR:-/opt}/node26 --single-threaded --no-warnings ${B}/tools/child.mjs ${root} $1 alloc)"`;
const sh = `xargs -P ${jobs} -L 1 sh -c '${one}' _`;
const input = names.join('\n') + '\n';
const r = bare ? spawnSync('sh', ['-c', sh], { input, encoding: 'utf8', env: { ...process.env, ...(flat ? { FLAT: '1' } : {}) } })
	: spawnSync('docker', ['run', '--rm', '-i', ...(flat ? ['-e', 'FLAT=1'] : []), `--cpuset-cpus=${cpus}`, '-v', `${bench}:/bench:ro`, '-v', `${path.resolve(dir)}:/dv:ro`, 'dv-valgrind', 'sh', '-c', sh], { input, encoding: 'utf8' });
if (r.stderr) console.error(r.stderr.slice(0, 2000));
const got = {};
for (const l of r.stdout.trim().split('\n')) { const [k, med, min, max, a] = l.split(' '); if (+med) got[k] = { i: +med, a: a === 'NA' ? null : +a, spread: +((100 * (max - min)) / med).toFixed(1) }; }
fs.mkdirSync(`${bench}/out`, { recursive: true });
const file = `${bench}/out/${label}.node${node}.json`;
const out = { ...(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {}), ...got };
fs.writeFileSync(file, JSON.stringify(out, null, 1));
for (const k of names) console.log(k.padEnd(22), got[k] ? `${String(got[k].i).padStart(11)} instr ${String(got[k].a).padStart(9)} B  spread ${got[k].spread}%` : 'FAILED');
