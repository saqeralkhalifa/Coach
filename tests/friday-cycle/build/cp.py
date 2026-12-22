import sys; sys.path.insert(0,'/home/claude/work/build')
from apply import apply
TAILFN = r'''
// Friday plan cycle, 22 Dec 2026 (AI Coach project): the days in ctx.tail_days come after the seven days of the week and are
// outside its limits, so each of their sessions is easy, on a training day, never strength, and no longer than the longest
// session of the same sport in the seven days. The next plan rewrites the last of them.
function __tailFix(tail,core,ath,ctx,vio){
  const rest=(x,code,msg)=>{vio.push({code,message:msg,fixed:!0,day:x.day});Object.assign(x,{sport:"rest",kind:"rest",intensity:"rest",minutes:0,steps:[],title_en:"Rest",title_ar:"\u0631\u0627\u062D\u0629",purpose_en:null,purpose_ar:null});};
  for(const x of tail){
    x.steps=x.steps||[];
    if(x.sport==="rest"||!(x.minutes>0))continue;
    if(!ath.train_days.includes(q(x.day))){rest(x,"unavailable_day",x.day+" is not a training day for this athlete.");continue;}
    if(x.sport==="strength"){rest(x,"extra_day_strength","Strength on "+x.day+" removed; it is after the seven days of the week.");continue;}
    if(N(x)||x.intensity!=="easy"||["threshold","tempo","interval","repetition","test"].includes(x.kind)){
      vio.push({code:"extra_day_easy",message:"Session on "+x.day+" made easy; it is after the seven days of the week.",fixed:!0,day:x.day});
      Object.assign(x,C(x,"extra_day"));
    }
    let cap=Math.max(0,...core.filter(y=>y.sport===x.sport&&y.minutes>0).map(y=>y.minutes));
    if(x.sport==="run")cap=Math.min(cap,x.kind==="long"?ctx.long_run_max_min:ctx.single_run_max_min);
    if(cap<=0){rest(x,"extra_day_sport","Session on "+x.day+" removed; the seven days hold no "+x.sport+" session to measure it against.");continue;}
    if(x.minutes>cap){
      vio.push({code:"extra_day_cap",message:x.sport+" on "+x.day+" cut from "+x.minutes+" to "+cap+" minutes, the longest "+x.sport+" session of the seven days.",fixed:!0,day:x.day});
      Object.assign(x,j(x,cap/x.minutes));
    }
  }
}
'''
E_=[
('g=A(t.week_start,6),b=o.filter(e=>e.day<t.week_start||e.day>g||(t.blocked_days||[]).includes(e.day));',
 'g=A(t.week_start,6),__td=(t.tail_days||[]).filter(e=>!(t.blocked_days||[]).includes(e)),__tail=o.filter(e=>__td.includes(e.day)),b=(o=o.filter(e=>!__td.includes(e.day))).filter(e=>e.day<t.week_start||e.day>g||(t.blocked_days||[]).includes(e.day));',1),
('let m=_.some(e=>!e.fixed);return{plan:{...s,sessions:o},violations:_,needsReview:m}',
 '__tailFix(__tail,o,r,t,_);o=o.concat(__tail).sort((e,l)=>e.day.localeCompare(l.day));let m=_.some(e=>!e.fixed);return{plan:{...s,sessions:o},violations:_,needsReview:m}',1),
]
src='/home/claude/work/live/collect-plans.ts'
s=open(src).read()
# add the helper at the end of the file
open('/tmp/cp_src.ts','w').write(s)
apply('/tmp/cp_src.ts','/home/claude/work/build/collect-plans-v11.ts',E_)
p='/home/claude/work/build/collect-plans-v11.ts'
t=open(p).read()
open(p,'w').write(t.rstrip('\n')+'\n'+TAILFN)
