// Workloads. make(devalue) returns a zero-arg op; `n` is the base iteration count
// (the runner measures n and 2n and takes the difference, so warmup and startup cancel).
const words = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu'.split(' ');
const w = (i) => words[i % words.length];

export const data = {
	small: () => ({ id: 1, name: 'alpha', tags: ['a', 'b'], ok: true, nested: { x: 1.5, y: null } }),
	// JSON-like API rows, nothing special in them
	rows: () => Array.from({ length: 200 }, (_, i) => ({ id: i, name: `${w(i)} ${i}`, email: `${w(i)}${i}@example.com`, active: i % 3 === 0, score: i * 1.25 })),
	// typical SvelteKit/Nuxt load data: rows with a Date, an optional undefined, nested object + array
	records: () => Array.from({ length: 200 }, (_, i) => ({ id: i, title: `Post ${w(i)} ${i}`, createdAt: new Date(1.7e12 + i * 864e5), deletedAt: i % 4 ? null : undefined, author: { id: i % 7, name: w(i) }, tags: [w(i), w(i + 3)] })),
	numbers: () => Array.from({ length: 1000 }, (_, i) => i * 3),
	strings: () => Array.from({ length: 500 }, (_, i) => `${w(i)}-${i}`),
	// CMS-like: article HTML bodies
	html: () => Array.from({ length: 20 }, (_, i) => ({ slug: `post-${i}`, body: `<article><h1>${w(i)}</h1>${'<p>Lorem ipsum <a href="/x">dolor</a> sit amet, consectetur.</p>\n'.repeat(30)}</article>` })),
	map: () => new Map(Array.from({ length: 300 }, (_, i) => [`${w(i)}:${i}`, { id: i, name: w(i) }])),
	set: () => new Set(Array.from({ length: 500 }, (_, i) => `${w(i)}:${i}`)),
	shared: () => { const s = Array.from({ length: 10 }, (_, i) => ({ id: i, name: w(i) })); return Array.from({ length: 300 }, (_, i) => ({ id: i, owner: s[i % 10] })); },
	bytes64k: () => { const u = new Uint8Array(65536); for (let i = 0; i < u.length; i++) u[i] = (i * 31) & 255; return u; },
	bytes32: () => Array.from({ length: 50 }, (_, j) => { const u = new Uint8Array(32); for (let i = 0; i < 32; i++) u[i] = (i * 31 + j) & 255; return u; })
};

// approximate instructions per op on the base commit: sizes the warmup (~120M instructions, at least 60 ops)
const COST = {"stringify/small": 12035, "parse/small": 9402, "uneval/small": 29923, "stringify/html": 1488761, "parse/html": 514246, "uneval/html": 1610594, "unflatten/small": 3012, "parse/rows": 936753, "stringify/rows": 1061530, "stringify/records": 2419210, "parse/records": 2206271, "stringify/numbers": 322737, "uneval/rows": 3445768, "parse/numbers": 159786, "uneval/records": 6821230, "stringify/strings": 274459, "parse/strings": 286897, "uneval/numbers": 2199080, "uneval/strings": 859704, "stringify/map": 989611, "parse/map": 1221732, "stringify/set": 301252, "uneval/map": 3141194, "parse/set": 489246, "stringify/shared": 918939, "uneval/set": 787856, "parse/shared": 817329, "stringify/bytes64k": 160818, "parse/bytes64k": 648290, "stringify/bytes32": 461828, "parse/bytes32": 418829, "uneval/shared": 2738702, "uneval/bytes32": 902596, "unflatten/rows": 175517, "unflatten/map": 345598, "unflatten/records": 753054};

export const workloads = {};
for (const k of Object.keys(data)) {
	workloads[`stringify/${k}`] = { make: (d) => { const v = data[k](); return () => d.stringify(v); } };
	workloads[`parse/${k}`] = { make: (d) => { const s = d.stringify(data[k]()); return () => d.parse(s); } };
	if (k !== 'bytes64k') workloads[`uneval/${k}`] = { make: (d) => { const v = data[k](); return () => d.uneval(v); } };
}
for (const k of ['small', 'rows', 'records', 'map']) {
	workloads[`unflatten/${k}`] = { make: (d) => { const p = JSON.parse(d.stringify(data[k]())); return () => d.unflatten(p); } };
}

for (const [k, w] of Object.entries(workloads)) {
	const c = COST[k] ?? 1e6;
	w.warm = c < 5e4 ? 40000 : Math.max(60, Math.ceil(150e6 / c));
	w.ops = Math.max(2, Math.ceil(1.5e6 / c));
}
