import re,hashlib
A='/home/claude/coach/fn-applied/'; block=open('block.js').read()
ver={'daily':('v21','v23'),'resend-week':('v2','v4'),'evening-check':('v7','v9'),'coach-chat':('v23','v25'),'coach-nudge':('v18','v20')}
def one(s,a,b):
    assert s.count(a)==1,(a[:60],s.count(a)); return s.replace(a,b)
for f,(o,n) in ver.items():
    s=open(f'{A}{f}-{o}.ts').read()
    start=s.index('var mmssT') if f in('daily','resend-week') else s.index('// Distance or time on the watch (1 January 2027')
    wt=s.index('function workoutText('); end=s.index('\n}\n',wt)+3
    s=s[:start]+block+s[end:]
    if f=='resend-week':
        a=s.index('    const events = sessions.flatMap('); b=s.index('\n    });\n',a)+9
        s=s[:a]+'    const events = sessions.flatMap((s: any) => amEvents(s, z));\n'+s[b:]
    else:
        p=s.index('async function pushSessions('); a=s.index('  const events = sessions.flatMap(',p); b=s.index('\n  });\n',a)+7
        s=s[:a]+'  const events = sessions.flatMap((s) => amEvents(s, z));\n'+s[b:]
        if f!='daily':
            p=s.index('async function pushSessions('); q=s.index('  const events = ',p)
            s=s[:q]+'  const z = (await db.from("profiles").select("zones").eq("user_id", userId).maybeSingle()).data?.zones ?? null;\n'+s[q:]
    head=f'// 1 Jan 2027 ({n}): audit of what reaches the watch. Intervals alternate with their recoveries, a pace named in a step is its target, strides are 20 seconds, units in labels are written so that Intervals.icu leaves them alone, and a bike and run session made easy is shared between its two parts.\n'
    s=head+s
    if f=='daily':
        # emails
        a=s.index('function sessionLines('); b=s.index('\n}\n',a)+3
        s=s[:a]+open('lines.js').read()+s[b:]
    open(f'{f}-{n}.ts','w').write(s); print(f,n,len(s),hashlib.sha256(s.encode()).hexdigest()[:12])
