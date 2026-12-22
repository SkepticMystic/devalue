#!/bin/sh
# Exact instruction attribution (exclusive) for one workload: V8 builtins and C++ by name; optimized/baseline JIT code is one "JIT" row.
# usage: attr.sh <checkout dir> <workload> [node major] [top N]
D=$(mktemp -d); B=$(cd $(dirname $0)/.. && pwd)
docker run --rm --cpuset-cpus=10-15 -u $(id -u) -v $B:/bench:ro -v $(readlink -f $1):/dv:ro -v $D:/out dv-valgrind sh -c "
KEEP=/out /bench/tools/icount.sh ${3:-24} /dv $2 >/dev/null; callgrind_annotate --threshold=100 --show-percs=no /out/*.cg" > $D/a.txt
awk '/^-+$/{next} /PROGRAM TOTALS/{gsub(",","",$1);t=$1} t&&/^ *[0-9,]+ .*:/{c=$1;gsub(",","",c);$1="";f=$0;sub(/^ *[^:]*:/,"",f);sub(/ \[.*/,"",f); if(f ~ /^0x/) f="JIT (optimized/baseline/regexp code)"; s[f]+=c} END{for(f in s) printf "%5.1f%% %12d %s\n",100*s[f]/t,s[f],substr(f,1,110)}' $D/a.txt | sort -k2 -nr | head -${4:-22}
rm -rf $D
