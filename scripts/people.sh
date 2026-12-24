#!/bin/sh
# usage: scripts/people.sh <ara3d-data assets folder> <work folder> <meshoptimizer folder> [names…]
W=$2 A=$1 M=$3; shift 3; [ $# -gt 0 ] || set -- rider karim youssef driss hassan nadia salma khadija imane
mkdir -p "$W"; printf '%s\n' "$@" | xargs -P4 -n1 "${PYTHON:-python3}" -I "$(dirname "$0")/build_people.py" "$A" "$W" && node "$(dirname "$0")/pack_people.mjs" "$W" "$(dirname "$0")/../assets/people" "$M"
