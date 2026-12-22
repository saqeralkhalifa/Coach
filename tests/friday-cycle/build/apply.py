import sys,json
def apply(src,dst,edits):
    s=open(src).read()
    for i,(a,b,n) in enumerate(edits):
        c=s.count(a)
        if c!=n: print("EDIT",i,"expected",n,"found",c,"::",a[:80]); sys.exit(1)
        s=s.replace(a,b)
    open(dst,'w').write(s); print("ok",dst,len(s))
