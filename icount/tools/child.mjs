// usage: node child.mjs <devalue root> <workload> [alloc]
// icount mode: warm up, then count instructions for `ops` operations with callgrind instrumentation on
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { workloads } from './workloads.mjs';
const [root, name, mode] = process.argv.slice(2);
const d = await import(pathToFileURL(`${root}/src/index.js`).href);
const { warm, ops, make } = workloads[name];
const raw = make(d);
// FLAT=1: also pay for flattening a string result, as whoever writes it to a response would.
// Without it, output built with `+=` is a rope whose copy is never counted
const op = process.env.FLAT ? () => { const r = raw(); if (typeof r === 'string' && r.length) r.charCodeAt(r.length >> 1); return r; } : raw;
let sink;
const run = (k) => { for (let i = 0; i < k; i++) sink = op(); };
if (mode === 'alloc') {
	const v8 = (await import('node:v8')).default;
	run(warm);
	const a = v8.getHeapStatistics().total_allocated_bytes;
	run(ops * 20);
	const b = v8.getHeapStatistics().total_allocated_bytes;
	console.log(a === undefined ? 'NA' : Math.round((b - a) / (ops * 20)));
} else {
	const cg = createRequire(import.meta.url)(process.env.CG ?? '/opt/cg.node');
	run(warm); // warmup, uninstrumented
	for (let i = 0; i < 7; i++) { cg.on(); run(ops); cg.off(); } // the median window is reported
	console.log(`ops ${ops}`);
}
globalThis.__sink = sink;
