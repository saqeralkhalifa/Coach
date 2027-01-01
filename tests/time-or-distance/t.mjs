import fs from 'fs';
// Checks of the watch text. Run: node t.mjs <folder with the five built .js files> [sessions.json]
const dir=process.argv[2]||'/tmp', names=['daily-v23','resend-week-v4','evening-check-v9','coach-chat-v25','coach-nudge-v20'];
const load=(n)=>{const t=fs.readFileSync(`${dir}/o_${n}.ts.js`,'utf8');const a=t.search(/var mmssT\b/),e=t.indexOf('function amEvents(');const end=t.indexOf('\n}\n',e)+3;return new Function('var TYPE={run:"Run",bike:"Ride",swim:"Swim",strength:"WeightTraining"};'+t.slice(a,end)+'return {workoutText,amEvents,amLabel,amBlocks,amStride,amPace}')()};
const fns=names.map(load), F=fns[0];
let bad=0,n=0;const ok=(name,c,x)=>{n++;if(!c){bad++;console.log('FAIL',name,x??'')}};
const z={run:{hr:[[0,138],[139,146],[148,162],[164,167],[169,null]],pace:[[319,null],[282,319],[250,280],[223,247],[null,223]]}};
const LINE=/^- (?:(.*) )?(\d+(?:\.\d+)?)(m|s|km)(?: (Z\d HR|\d+:\d\d(?:-\d+:\d\d)?\/(?:km|100m) Pace|\d+(?:-\d+)?w))?$/;
const total=(txt)=>{let rep=1,sec=0,km=0;for(const l of txt.split('\n')){if(!l){rep=1;continue}const r=l.match(/^(\d+)x$/);if(r){rep=+r[1];continue}const m=l.match(LINE);if(!m)return{err:l};if(m[1]&&/\d(m|s|h|w)\b|\d\s*(km|mi|meters?|metres?|miles?|yards?|w|watts?|rpm|%)(\b|$)|\d:\d\d/.test(m[1].replace(/\(.*bpm.*\)/,'')))return{err:'unit in label: '+l};if(m[3]==='km')km+=rep*m[2];else sec+=rep*m[2]*(m[3]==='m'?60:1)}return{sec,km}};
if(process.argv[3]){const all=JSON.parse(fs.readFileSync(process.argv[3]));
 for(const s of all){if(s.sport==='rest'||!s.minutes)continue;const q={...s,downgraded_reason:s.dr};
  for(const zz of [z,null]){const ev=F.amEvents(q,zz);let sec=0,km=0;for(const e of ev){const t=total(e.description);ok('line',!t.err,`${s.id} ${t.err}`);sec+=t.sec||0;km+=t.km||0}
   if(s.distance_km)ok('km',Math.abs(km-s.distance_km)<.2&&!sec,`${s.id} ${km} ${s.distance_km}`);else{const plan=(s.steps||[]).reduce((p,x)=>p+x.min*(x.repeat||1),0)||s.minutes;ok('time',Math.abs(sec/60-plan)<.6,`${s.id} ${sec/60} ${plan}`)}
   for(const g of fns)ok('same in all five',JSON.stringify(g.amEvents(q,zz))===JSON.stringify(ev),s.id)}}
 for(const id of [1276,1278,1314,1291,1387,1072,1341,1385,1109,1386,1213]){const s=all.find(x=>x.id===id);console.log(`\n#${id} ${s.title_en}`);for(const e of F.amEvents({...s,downgraded_reason:s.dr},z))console.log(e.type+'\n'+e.description)}}
const easyBrick={id:1,day:'2027-01-02',sport:'brick',minutes:265,title_en:'Easy session',steps:[{min:265,zone:2,label_en:'Easy, conversational effort'}]};
const eb=F.amEvents(easyBrick,null).map(e=>total(e.description).sec/60);ok('easy brick',eb[0]+eb[1]===265&&eb[1]===66,eb);
ok('pace range',F.workoutText({sport:'run',minutes:10,steps:[{min:10,zone:3,label_en:'Marathon pace 5:00 to 5:05 per km, even'}]},z)==='- Marathon pace, even 10m 5:05-5:00/km Pace',F.workoutText({sport:'run',minutes:10,steps:[{min:10,zone:3,label_en:'Marathon pace 5:00 to 5:05 per km, even'}]},z));
ok('slower than is no target',F.amPace('Easy jog, slower than 6:34 per km')===null);
ok('heat uses heart rate',/Z3 HR/.test(F.workoutText({sport:'run',minutes:10,downgraded_reason:'heat',steps:[{min:10,zone:3,label_en:'at 5:00 per km'}]},z)));
for(const [a,b] of [['Swim 400 meters easy','Swim 400 m easy'],['3 miles at 90 rpm','3-mile at 90-rpm'],['100 metres fast','100 m fast'],['20 second relaxed stride','20 second relaxed stride'],['6 x 50m drills, 15s rest','6 x 50 m drills, 15 seconds rest'],['Loop of 5 km','Loop of 5 kilometers'],['Jog at 1% incline','Jog at 1 percent incline'],['5min easy','5 minutes easy'],['Hold 200w','Hold 200-watt']])ok('label',F.amLabel(a)===b,F.amLabel(a));
console.log(`\n${n-bad} of ${n} passed`);process.exit(bad?1:0)
