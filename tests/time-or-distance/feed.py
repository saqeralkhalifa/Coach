s=open('/home/claude/dist/live-feed.ts').read()
def r(a,b):
    global s; assert s.count(a)==1,(a[:50],s.count(a)); s=s.replace(a,b)
b=open('block.js').read()
def fn(n):
    i=b.index('function '+n+'('); return b[i:b.index('\n}\n',i)+3]
r('      ...steps.map((x) => `${x.repeat && x.repeat > 1 ? x.repeat + " x " : ""}${x.min} ${ar ? "\\u062F" : "min"} ${ar ? "\\u0645\\u0646\\u0637\\u0642\\u0629" : "zone"} ${x.zone}: ${ar ? x.label_ar : x.label_en}`),','      ...stepRows(s, ar),')
rows='''function stepRows(s, ar) {
  const steps = s.steps ?? [], km = amKm(s);
  const one = (i) => `${km ? `${km[i]} ${ar ? "كم" : "km"}` : `${steps[i].min} ${ar ? "د" : "min"}`} ${ar ? "منطقة" : "zone"} ${steps[i].zone}: ${ar ? steps[i].label_ar : steps[i].label_en}`;
  return amBlocks(steps).flatMap((b) => b.idx.length === 1 ? [`${b.rep > 1 ? b.rep + " x " : ""}${one(b.idx[0])}`] : [ar ? `${b.rep === 2 ? "جولتان" : b.rep > 10 ? b.rep + " جولة" : b.rep + " جولات"}، في كل جولة:` : `${b.rep} rounds of:`, ...b.idx.map((i) => `  ${one(i)}`)]);
}
'''
i=s.index('// _shared/rules.ts')
s=s[:i]+'// Steps as rounds and kilometers: amKm and amBlocks are the same as in daily (tests/time-or-distance).\n'+fn('amKm')+fn('amBlocks')+rows+s[i:]
r('const summary = `${title}, ${mins} ${ar','const summary = `${title}, ${s.distance_km ? ar ? "نحو " : "about " : ""}${mins} ${ar')
r('      s.distance_km ? `${s.distance_km} km` : "",\n','      s.distance_km ? `${s.distance_km} ${ar ? "كم" : "km"}` : "",\n')
r('  const steps = s.steps ?? [];\n    const desc','  const desc') if s.count('  const steps = s.steps ?? [];\n    const desc') else None
s='// 1 Jan 2027 (v9): steps with the same repeat are one block of rounds, and a distance session shows its kilometers.\n'+s
open('calendar-feed-v9.ts','w').write(s)
