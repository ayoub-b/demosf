#!/bin/sh
# usage: scripts/people.sh <ara3d-data assets folder> <work folder> <meshoptimizer folder> [names…]
# PYTHON needs numpy, Pillow, bpy, pymeshlab, scipy and scikit-image
A=$1 W=$2 M=$3; shift 3; D=$(cd "$(dirname "$0")" && pwd); [ $# -gt 0 ] || set -- rider karim youssef driss hassan nadia salma khadija imane
mkdir -p "$W"; for n in "$@"; do case $n in rider) echo "$D/build_people.py" $n;; *) echo "$D/blender/tailor.py" $n;; esac; done | xargs -P3 -n2 sh -c '"${PYTHON:-python3}" "$1" "'"$A"'" "'"$W"'" "$2"' -
node "$D/pack_people.mjs" "$W" "$D/../assets/people" "$M"
