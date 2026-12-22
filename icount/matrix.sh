#!/bin/bash
# Full matrix: every ref x Node 22/24/26 x every workload, then the ref's own test suite.
# usage: icount/matrix.sh <ref>[=<workload regex>] ...     results: icount/out/<label>.flat.node<ver>.json, icount/out/<label>.tests.txt
# String results are flattened (--flat), so output built with `+=` pays for its copy. Tests run on Node 22, 24 and 26.
set -u
cd "$(dirname "$0")/.."; H=$PWD/icount; W=${WORK:-/tmp/dv}; mkdir -p $W $H/out
J=${JOBS:-$(nproc)}; CPUS=0-$(($(nproc) - 1))
docker image inspect dv-valgrind >/dev/null 2>&1 || docker build -q -t dv-valgrind $H/docker
for arg in "$@"; do
	ref=${arg%%=*}; only=.; [ "$arg" != "$ref" ] && only=${arg#*=}
	label=$(echo "$ref" | sed 's#^origin/##; s#/#_#g')
	d=$W/$label; [ -d $d ] || git worktree add -q --detach $d "$ref"
	echo "== $label $(git -C $d rev-parse --short HEAD) $(date -u +%H:%M:%S)"
	for v in 22 24 26; do
		node $H/tools/measure.mjs $label $d --node $v --jobs $J --cpus $CPUS --flat --only "$only" > $W/$label.$v.log 2>&1
		grep -c instr $W/$label.$v.log | sed "s/^/node $v workloads measured: /"; grep FAILED $W/$label.$v.log
	done
	if [ -z "${NOTESTS:-}" ]; then
		(cd $d && pnpm install --frozen-lockfile >/dev/null 2>&1
		for v in 22 24 26; do
			echo "## tests, node $v"
			docker run --rm -e NO_COLOR=1 -v $d:/dv -w /dv dv-valgrind /opt/node$v node_modules/vitest/vitest.mjs run --project unit 2>&1 | grep -vE '^ *$|npm notice' | tail -25
		done
		echo "## tsc, oxfmt"; npx tsc -p . --noEmit 2>&1 | grep -vE 'npm notice|^ *$|time:' | tail -8; npx oxfmt --check src test 2>&1 | tail -3) > $H/out/$label.tests.txt 2>&1
		grep -E "Tests|Test Files" $H/out/$label.tests.txt
	fi
done
