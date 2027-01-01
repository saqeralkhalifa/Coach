import fs from 'fs';
const cut=(f,names)=>{const t=fs.readFileSync(f,'utf8');let o='';for(const n of names){let m=t.search(new RegExp('(^|\\n)(var|const|function) '+n+'\\b'));if(m<0)throw n+f;if(t[m]=='\n')m++;let e;if(t.startsWith('function',m)){e=t.indexOf('\n}',m)+2}else{e=t.indexOf(';\n',m)+1}o+=t.slice(m,e)+'\n'}return o};
const mk=(f,names,ret)=>new Function(cut(f,names)+'return '+ret)();
const A=['amKm','amLabel','amLen','workoutText'];
const daily=mk('/tmp/daily-v21.js',['mmssT','stepTarget',...A],'workoutText'), res=mk('/tmp/resend-week-v2.js',['mmssT','stepTarget',...A],'workoutText');
const oldD=mk('live-daily.ts',['mmssT','stepTarget','workoutText'],'workoutText'), oldC=mk('live-chat.ts',['workoutText'],'workoutText');
const S=['chat','nudge','evening'].map((n,i)=>mk(['/tmp/coach-chat-v23.js','/tmp/coach-nudge-v18.js','/tmp/evening-check-v7.js'][i],A,'workoutText'));
const src=fs.readFileSync('coach-chat-v23.ts','utf8');const ex=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b));
const {byTime,byDistance}=new Function('var EASY_TITLE={run:["Easy run","جري سهل"],bike:["Easy ride","ركوب"],swim:["Easy swim","سباحة"]};'+ex('function byTime','async function updateProfile')+'return {byTime,byDistance}')();
const z={run:{hr:[[0,138],[139,146],[148,162],[164,167],[169,null]],pace:[[319,null],[282,319],[250,280],[223,247],[null,223]]}};
const w1={sport:'run',intensity:'easy',distance_km:9,minutes:52,title_en:'Workout 1: 9 km very easy, around home',title_ar:'التمرين 1: 9 كم خفيف',steps:[{min:52,zone:1,label_en:'Very easy jog for 9 km, heart rate under 138'}]};
const w2={sport:'run',distance_km:21.1,minutes:99,steps:[{min:25,zone:2,label_en:'First 5 km at about 4:55 per km, settle in'},{min:51,zone:3,label_en:'Next 11 km at about 4:40 per km'},{min:23,zone:3,label_en:'Last 5.1 km at about 4:30 per km'}]};
const l={sport:'run',distance_km:35,minutes:190,title_en:'Long run, 35 km easy',title_ar:'جري طويل، 35 كم بجهد خفيف',intensity:'easy',steps:[{min:190,zone:2,label_en:'Long run at effort 3 to 4 out of 10, full sentences, until you reach 35 km'}]};
const tm={sport:'run',distance_km:null,minutes:50,steps:[{min:15,zone:2,label_en:'Easy warm up'},{min:1,zone:4,repeat:6,label_en:'Stride: about 20 seconds quick'},{min:10,zone:3,label_en:'Marathon pace 5:00 per km'}]};
const int={sport:'run',intensity:'hard',distance_km:null,minutes:45,title_en:'Intervals',title_ar:'فترات',steps:[{min:10,zone:1,label_en:'Warm up'},{min:3,zone:4,repeat:5,label_en:'Fast'},{min:10,zone:1,label_en:'Cool down'}]};
let f=0;const ok=(n,c)=>{console.log(c?'ok  ':'FAIL',n);if(!c)f++};
for(const s of [w1,w2,l]) console.log(daily(s,z)+'\n');
for(const g of [daily,res]){ok('9km',/ 9km Z1 HR$/.test(g(w1,z))&&!/\d+m /.test(g(w1,z)));ok('35km',/ 35km Z2 HR$/.test(g(l,z)));ok('half',['5km','11km','5.1km'].every(k=>g(w2,z).includes(' '+k+' ')))}
for(const g of S){ok('s9',/ 9km Z1/.test(g(w1)));ok('time same',g(tm)===oldC(tm));ok('int same',g(int)===oldC(int))}
ok('time same d',daily(tm,z)===oldD(tm,z)&&res(tm,z)===oldD(tm,z));
ok('label km in time session stays time',/ 30m Z2/.test(daily({sport:'run',minutes:30,steps:[{min:30,zone:2,label_en:'Loop of 5 km easy'}]},z))&&!/5 km/.test(daily({sport:'run',minutes:30,steps:[{min:30,zone:2,label_en:'Loop of 5 km easy'}]},z)));
ok('mismatch goes by time',/ 25m /.test(daily({...w2,distance_km:15},z)));
ok('strength',/ 30m/.test(daily({sport:'strength',distance_km:5,minutes:30,steps:[{min:30,zone:2,label_en:'x'}]},z)));
ok('no steps km',S[0]({sport:'run',distance_km:8,minutes:40,steps:[]})==='- 8km Z2 HR');
const d12=byDistance({...l},12,z);console.log(d12.title_en,'|',d12.title_ar,d12.minutes);ok('set 12',/ 12km /.test(daily(d12,z))&&d12.title_en==='Long run easy, 12 km');
const di=byDistance(int,10,z);console.log(daily(di,z),di.minutes);ok('intervals sum',Math.abs(di.steps.reduce((p,x)=>p+x.km*(x.repeat||1),0)-10)<.1);ok('int km text',/5x/.test(daily(di,z))&&!/ \d+m /.test(daily(di,z)));
const bt=byTime({...l,minutes:60,steps:[{...l.steps[0],min:60}]});console.log(bt.title_en,bt.steps[0].label_en);ok('back to time',/ 60m /.test(daily(bt,z))&&bt.distance_km===null&&bt.title_en==='Easy run');
ok('time leaves others',JSON.stringify(byTime(tm))===JSON.stringify(tm));
console.log('fails',f)
