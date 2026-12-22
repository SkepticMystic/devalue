#!/bin/bash
# Full matrix: every ref x Node 22/24/26 x every workload, then the ref's own test suite.
# usage: icount/matrix.sh <ref> [<ref>...]     results: icount/out/<label>.node<ver>.json, icount/out/<label>.tests.txt
set -u
cd "$(dirname "$0")/.."; H=$PWD/icount; W=${WORK:-/tmp/dv}; mkdir -p $W $H/out
J=${JOBS:-$(nproc)}; CPUS=0-$(($(nproc) - 1))
docker image inspect dv-valgrind >/dev/null 2>&1 || docker build -q -t dv-valgrind $H/docker
for ref in "$@"; do
	label=$(echo "$ref" | sed 's#^origin/##; s#/#_#g')
	d=$W/$label; [ -d $d ] || git worktree add -q --detach $d "$ref"
	echo "== $label $(git -C $d rev-parse --short HEAD) $(date -u +%H:%M:%S)"
	for v in 22 24 26; do
		node $H/tools/measure.mjs $label $d --node $v --jobs $J --cpus $CPUS ${ONLY:+--only "$ONLY"} > $W/$label.$v.log 2>&1
		grep -c instr $W/$label.$v.log | sed "s/^/node $v workloads measured: /"; grep FAILED $W/$label.$v.log
	done
	if [ -z "${NOTESTS:-}" ]; then
		(cd $d && pnpm install --frozen-lockfile >/dev/null 2>&1; npx vitest run --project unit 2>&1 | tail -25; npx tsc -p . --noEmit 2>&1 | tail -5; npx oxfmt --check src 2>&1 | tail -3) > $H/out/$label.tests.txt 2>&1
		grep -E "Tests|Test Files" $H/out/$label.tests.txt
	fi
done
