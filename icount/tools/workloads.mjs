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

// SvelteKit always passes a replacer: a thenable check, then each `transport` hook
workloads['uneval/replacer'] = { make: (d) => { const v = data.records(); const r = (t) => { if (typeof t?.then === 'function') return 'x'; }; return () => d.uneval(v, r); } };
workloads['uneval/small-replacer'] = { make: (d) => { const v = data.small(); const r = (t) => { if (typeof t?.then === 'function') return 'x'; }; return () => d.uneval(v, r); } };
Object.assign(COST, { 'uneval/small-replacer': 30000, 'uneval/replacer': 6830000 });
// two-byte strings, with and without surrogate pairs
workloads['uneval/emoji'] = { make: (d) => { const v = Array.from({ length: 100 }, (_, i) => `${w(i)} ${i} \u{1F600} lorem ipsum dolor sit amet, consectetur`); return () => d.uneval(v); } };
workloads['uneval/cjk'] = { make: (d) => { const v = Array.from({ length: 100 }, (_, i) => `${w(i)} ${i} \u65e5\u672c lorem ipsum dolor sit amet, consectetur`); return () => d.uneval(v); } };
// uneval returns a rope of string pieces; whoever writes it out pays to flatten it, so count that too
for (const k of ['set', 'map', 'records']) {
	COST[`uneval/${k}-flat`] = COST[`uneval/${k}`];
	workloads[`uneval/${k}-flat`] = { make: (d) => { const v = data[k](); return () => { const s = d.uneval(v); s.charCodeAt(s.length >> 1); return s; }; } };
}
workloads['uneval/floats'] = { make: (d) => { const v = Float64Array.from({ length: 1000 }, (_, i) => i * 1.25); return () => d.uneval(v); } };

// Nuxt always passes 8 reducers (is it a ref, is it reactive, ...) and SvelteKit 1 or more: each is called for every object, and nearly all decline
const reducers = {
	NuxtError: (v) => v instanceof Error && '__nuxt_error' in v && { message: v.message },
	EmptyShallowRef: (v) => typeof v === 'object' && v !== null && v.__v_isRef === true && v.__v_isShallow === true && !v.value && '_',
	EmptyRef: (v) => typeof v === 'object' && v !== null && v.__v_isRef === true && !v.value && '_',
	ShallowRef: (v) => typeof v === 'object' && v !== null && v.__v_isRef === true && v.__v_isShallow === true && v.value,
	ShallowReactive: (v) => typeof v === 'object' && v !== null && v.__v_isReactive === true && v.__v_isShallow === true && v.__v_raw,
	Ref: (v) => typeof v === 'object' && v !== null && v.__v_isRef === true && v.value,
	Reactive: (v) => typeof v === 'object' && v !== null && v.__v_isReactive === true && v.__v_raw,
	Island: (v) => v?.__nuxt_island
};
workloads['stringify/reducers'] = { make: (d) => { const v = data.records(); return () => d.stringify(v, reducers); } };
// Astro content store: Map<collection, Map<id, entry>>, where an entry is frontmatter + markdown body + rendered html
const content = () => new Map([['blog', new Map(Array.from({ length: 30 }, (_, i) => [`post-${i}`, {
	id: `post-${i}`, data: { title: `Post ${w(i)}`, description: `All about ${w(i)} and ${w(i + 1)}, in some detail`, pubDate: new Date(1.7e12 + i * 864e5), tags: [w(i), w(i + 3)], draft: false },
	filePath: `src/content/blog/post-${i}.md`, digest: `a1b2c3d4e5f6${i}`, body: `# ${w(i)}\n\n${'Lorem ipsum [dolor](/x) sit amet, "consectetur" adipiscing.\n'.repeat(40)}`,
	rendered: { html: `<h1 id="${w(i)}">${w(i)}</h1>\n${'<p>Lorem ipsum <a href="/x">dolor</a> sit amet, consectetur.</p>\n'.repeat(40)}`, metadata: { headings: [{ depth: 1, slug: w(i), text: w(i) }], localImagePaths: [], remoteImagePaths: [], frontmatter: { title: `Post ${w(i)}`, tags: [w(i), w(i + 3)] }, imagePaths: [] } }
}]))]]);
workloads['stringify/content'] = { make: (d) => { const v = content(); return () => d.stringify(v); } };
workloads['parse/content'] = { make: (d) => { const s = d.stringify(content()); return () => d.parse(s); } };

// parse: 300 instances of a class; many small sets; many object shapes in one payload; text people typed (quotes and line breaks, no `$`)
class Point { constructor(x, y) { this.x = x; this.y = y; } }
workloads['parse/custom'] = { make: (d) => { const s = d.stringify(Array.from({ length: 300 }, (_, i) => new Point(i, i * 2)), { Point: (v) => v instanceof Point && [v.x, v.y] }), r = { Point: ([x, y]) => new Point(x, y) }; return () => d.parse(s, r); } };
workloads['parse/sets'] = { make: (d) => { const s = d.stringify(Array.from({ length: 300 }, (_, i) => new Set([i, i + 1]))); return () => d.parse(s); } };
const mixed = () => Array.from({ length: 200 }, (_, i) => { const o = { id: i }; for (let j = 0; j < 6; j++) o[`k${i % 20}_${j}`] = j % 3 === 0 ? `v${i}` : j % 3 === 1 ? i * j : { [`n${i % 20}`]: i }; return o; });
workloads['unflatten/mixed'] = { make: (d) => { const p = JSON.parse(d.stringify(mixed())); return () => d.unflatten(p); } };
workloads['parse/typed'] = { make: (d) => { const s = d.stringify(Array.from({ length: 200 }, (_, i) => ({ id: i, author: `v${i}`, comment: `She said "no" ${i}\nand left`, likes: i }))); return () => d.parse(s); } };

for (const [k, w] of Object.entries(workloads)) {
	const c = COST[k] ?? 1e6;
	w.warm = c < 5e4 ? 40000 : Math.max(60, Math.ceil(150e6 / c));
	w.ops = Math.max(2, Math.ceil(1.5e6 / c));
}
