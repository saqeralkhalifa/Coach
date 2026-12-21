import json, base64, urllib.request
SUPA="https://rptntnofsuozxnmtzulk.supabase.co"
UMD=open("/home/claude/lab/node_modules/@supabase/supabase-js/dist/umd/supabase.js","rb").read()
def session_for(email):
    req=urllib.request.Request("http://127.0.0.1:9999/auth/v1/token?grant_type=password",data=json.dumps({"email":email}).encode(),headers={"content-type":"application/json"})
    return json.loads(urllib.request.urlopen(req).read())
async def setup(ctx, errors):
    async def route_all(route):
        req=route.request; url=req.url
        if "cdn.jsdelivr.net/npm/@supabase" in url: return await route.fulfill(status=200, body=UMD, content_type="application/javascript")
        if "posthog" in url or "jsdelivr" in url or "tile.openstreetmap" in url or "open-meteo" in url: return await route.fulfill(status=200, body="", content_type="application/javascript")
        if url.startswith(SUPA+"/rest/v1/"):
            h=dict(req.headers)
            a=h.get("authorization","")
            try:
                pl=json.loads(base64.urlsafe_b64decode(a.split(".")[1]+"=="))
                if pl.get("role")=="anon": h.pop("authorization",None)
            except Exception: h.pop("authorization",None)
            h.pop("host",None)
            r=await route.fetch(url=url.replace(SUPA+"/rest/v1","http://127.0.0.1:3000"), headers=h)
            return await route.fulfill(response=r)
        if url.startswith(SUPA+"/auth/v1/") or url.startswith(SUPA+"/functions/v1/") or url.startswith(SUPA+"/storage/v1/"):
            r=await route.fetch(url=url.replace(SUPA,"http://127.0.0.1:9999"))
            return await route.fulfill(response=r)
        if url.startswith("http://127.0.0.1:8080") : return await route.continue_()
        return await route.fulfill(status=204, body="")
    await ctx.route("**/*", route_all)
async def login(ctx, email):
    s=session_for(email)
    await ctx.add_init_script("try{localStorage.setItem('sb-rptntnofsuozxnmtzulk-auth-token', %s);}catch(e){}" % json.dumps(json.dumps(s)))
    return s
