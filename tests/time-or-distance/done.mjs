// The rule that marks a session as done from the watch. Run: node done.mjs <built progress-marks .js>
import fs from 'fs';const t=fs.readFileSync(process.argv[2],'utf8');const c=(n)=>{const a=t.indexOf('function '+n+'(');return t.slice(a,t.indexOf('\n}\n',a)+3)};
const f=new Function(c('sportMatch')+c('sessionDone')+'return sessionDone')();
const S=(id,sport,minutes)=>({id,user_id:1,day:'d',sport,minutes}),W=(sport,secs)=>({user_id:1,day:'d',sport,secs});let b=0;const ok=(n,x)=>{console.log(x?'ok  ':'FAIL',n);if(!x)b++};
ok('one run',f(S(1,'run',45),[S(1,'run',45)],[W('run',2700)]));ok('false start',!f(S(1,'run',45),[S(1,'run',45)],[W('run',5)]));
const two=[S(1,'run',52),S(2,'run',99)];ok('first of two',f(two[0],two,[W('run',3100)]));ok('second waits',!f(two[1],two,[W('run',3100)]));ok('second done',f(two[1],two,[W('run',3100),W('run',5900)]));
ok('short session',f(S(1,'swim',10),[S(1,'swim',10)],[W('swim',200)]));ok('brick by the ride',f(S(1,'brick',150),[S(1,'brick',150)],[W('bike',7000)]));process.exit(b)
