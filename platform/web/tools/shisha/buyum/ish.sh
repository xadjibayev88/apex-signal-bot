# ish.sh <px> <tur:parametrlar>…  — har turni kun va tun uchun chizadi
px=$1; shift
printf '%s\n' "$@" | xargs -P 4 -I{} bash -c 'n=$(echo "{}" | cut -d: -f1); p=$(echo "{}" | cut -d: -f2-); node r3d.cjs buyum.html "kind=$n&day=1&$p" out/$n-kun.png '$px' buyum.html "kind=$n&day=0&fon=orb3&$p" out/$n-tun.png '$px
