cd /tmp/claude-0/shisha/dm
J=$(python3 -c "print(','.join(f'{a}:1' for a in range(0,91,3)))")
for d in tun kun; do ../bl/v/bin/python tosh.py $d out 198 96 0:0,0:1,78:2,90:2 > out/$d-198.log 2>&1; cp out/olcham.json out/olcham-198.json; done
for d in tun kun; do ../bl/v/bin/python tosh.py $d out 132 64 $J > out/$d-132.log 2>&1; cp out/olcham.json out/olcham-132.json; done
echo tayyor
