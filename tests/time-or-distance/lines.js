function sessionLines(list, ar) {
  // Steps with the same repeat are one block of rounds, and a distance session shows its kilometers (1 January 2027).
  return list.map((s) => {
    if (s.sport === "rest") return ar ? "راحة" : "Rest day";
    const steps = s.steps ?? [], km = amKm(s), pur = ar ? s.purpose_ar : s.purpose_en;
    const one = (i) => `${km ? `${km[i]} ${ar ? "كم" : "km"}` : `${steps[i].min} ${ar ? "د" : "min"}`} ${ar ? "منطقة" : "zone"} ${steps[i].zone}: ${ar ? steps[i].label_ar : steps[i].label_en}`;
    const rows = amBlocks(steps).flatMap((b) => b.idx.length === 1 ? [`  ${b.rep > 1 ? b.rep + " x " : ""}${one(b.idx[0])}`] : [ar ? `  ${b.rep === 2 ? "جولتان" : b.rep > 10 ? b.rep + " جولة" : b.rep + " جولات"}، في كل جولة:` : `  ${b.rep} rounds of:`, ...b.idx.map((i) => `    ${one(i)}`)]);
    return `${ar ? s.title_ar : s.title_en}${ar ? "،" : ","} ${s.distance_km ? (ar ? "نحو " : "about ") : ""}${s.minutes} ${ar ? "دقيقة" : "minutes"}` + (pur ? "\n" + pur : "") + (rows.length ? "\n" + rows.join("\n") : "");
  });
}
