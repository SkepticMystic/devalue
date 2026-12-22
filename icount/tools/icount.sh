#!/bin/sh
# usage: icount.sh <node major> <root> <workload>   prints "<median> <min> <max>" instructions per op over 7 windows
# KEEP=<dir> keeps the callgrind dump (for callgrind_annotate: exact attribution to V8 builtins / C++)
D=$(mktemp -d); B=${BENCH:-/bench}
ops=$(/usr/bin/valgrind --tool=callgrind --instr-atstart=no --callgrind-out-file=$D/cg --smc-check=all-non-file \
  ${NODEDIR:-/opt}/node$1 --predictable --single-threaded --hash-seed=1 --random-seed=1 --min-semi-space-size=64 --max-semi-space-size=64 --no-warnings \
  $B/tools/child.mjs "$2" "$3" 2>$D/err | sed -n 's/^ops //p')
[ -z "$ops" ] && { tail -5 $D/err >&2; echo FAIL; exit 1; }
all=$(for i in 1 2 3 4 5 6 7; do awk -v o=$ops '/^(summary|totals):/{t=$2} END{printf "%d\n", t/o}' $D/cg.$i; done | sort -n)
echo $(echo "$all" | sed -n 4p) $(echo "$all" | sed -n 1p) $(echo "$all" | sed -n 7p)
[ -n "$KEEP" ] && cp $D/cg.2 "$KEEP/$(echo $3 | tr / _).node$1.cg"; rm -rf $D
