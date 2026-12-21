import json, time, uuid, hmac, hashlib, base64, subprocess, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
SECRET=b"local-test-secret-local-test-secret-0123456789"
def b64(b): return base64.urlsafe_b64encode(b).rstrip(b"=").decode()
def jwt(sub, email, role="authenticated", meta=None):
    h=b64(json.dumps({"alg":"HS256","typ":"JWT"}).encode())
    now=int(time.time())
    p=b64(json.dumps({"sub":sub,"email":email,"role":role,"aud":"authenticated","exp":now+86400,"iat":now,"user_metadata":meta or {}}).encode())
    s=b64(hmac.new(SECRET,f"{h}.{p}".encode(),hashlib.sha256).digest())
    return f"{h}.{p}.{s}"
def psql(q):
    return subprocess.run(["psql","-h","/tmp","-p","54322","-U","postgres","-d","am","-tAc",q],capture_output=True,text=True).stdout.strip()
import os
STORE="/home/claude/lab/storage"; os.makedirs(STORE, exist_ok=True)
def psql_as(uid, q):
    pre=f"set role authenticated; set request.jwt.claims = '{json.dumps({'sub':uid,'role':'authenticated'})}';"
    r=subprocess.run(["psql","-h","/tmp","-p","54322","-U","postgres","-d","am","-tAq","-v","ON_ERROR_STOP=1","-c",pre+q],capture_output=True,text=True)
    return r.returncode==0 and r.stdout.strip()!="", r.stdout.strip()+r.stderr.strip()
def user_row(where):
    r=psql(f"select row_to_json(u) from (select id, email, raw_user_meta_data, email_confirmed_at, created_at from auth.users where {where}) u")
    return json.loads(r) if r else None
def user_obj(u):
    return {"id":u["id"],"aud":"authenticated","role":"authenticated","email":u["email"],"email_confirmed_at":u["email_confirmed_at"],"confirmed_at":u["email_confirmed_at"],"user_metadata":u["raw_user_meta_data"] or {},"app_metadata":{"provider":"email"},"created_at":u["created_at"]}
def session(u):
    return {"access_token":jwt(u["id"],u["email"],meta=u["raw_user_meta_data"]),"token_type":"bearer","expires_in":86400,"expires_at":int(time.time())+86400,"refresh_token":"r-"+u["id"],"user":user_obj(u)}
class H(BaseHTTPRequestHandler):
    def log_message(self,*a): pass
    def send(self,code,obj):
        b=json.dumps(obj).encode(); self.send_response(code)
        self.send_header("content-type","application/json"); self.send_header("access-control-allow-origin","*"); self.send_header("access-control-allow-headers","*"); self.send_header("access-control-allow-methods","*")
        self.end_headers(); self.wfile.write(b)
    def do_OPTIONS(self): self.send(200,{})
    def body(self):
        n=int(self.headers.get("content-length") or 0); return json.loads(self.rfile.read(n) or b"{}")
    def sub(self):
        a=self.headers.get("authorization","")[7:]
        try: return json.loads(base64.urlsafe_b64decode(a.split(".")[1]+"=="))["sub"]
        except Exception: return None
    def do_GET(self):
        if self.path.startswith("/auth/v1/user"):
            u=user_row(f"id='{self.sub()}'") if self.sub() else None
            return self.send(200,user_obj(u)) if u else self.send(401,{"msg":"no user"})
        if self.path.startswith("/functions/v1/"): return self.send(200,{"ok":True,"stub":True})
        if self.path.startswith("/storage/v1/object/sign/"):
            key=self.path.split("/storage/v1/object/sign/",1)[1].split("?")[0]
            fp=os.path.join(STORE, key.replace("/","__"))
            if not os.path.exists(fp): return self.send(404,{"error":"not found"})
            b=open(fp,"rb").read(); self.send_response(200); self.send_header("content-type","application/pdf"); self.end_headers(); self.wfile.write(b); return
        self.send(404,{})
    def do_PUT(self):
        if self.path.startswith("/auth/v1/user"):
            b=self.body(); sid=self.sub()
            if "data" in b: psql(f"update auth.users set raw_user_meta_data = raw_user_meta_data || '{json.dumps(b['data']).replace(chr(39),chr(39)*2)}'::jsonb where id='{sid}'")
            return self.send(200,user_obj(user_row(f"id='{sid}'")))
        self.send(404,{})
    def do_POST(self):
        p=self.path
        if p.startswith("/storage/v1/object/sign/"):
            key=p.split("/storage/v1/object/sign/",1)[1]; bucket,name=key.split("/",1)
            ok,out=psql_as(self.sub(), f"select 1 from storage.objects where bucket_id='{bucket}' and name='{name}'")
            return self.send(200,{"signedURL":"/object/sign/"+key+"?token=t"}) if ok else self.send(400,{"error":"not_found","message":"Object not found"})
        if p.startswith("/storage/v1/object/"):
            key=p.split("/storage/v1/object/",1)[1].split("?")[0]; bucket,name=key.split("/",1)
            n=int(self.headers.get("content-length") or 0); data=self.rfile.read(n)
            ok,out=psql_as(self.sub(), f"insert into storage.objects(bucket_id,name) values ('{bucket}','{name}') returning 1")
            if not ok: return self.send(400,{"statusCode":"403","error":"Unauthorized","message":"new row violates row-level security policy"})
            open(os.path.join(STORE, key.replace("/","__")),"wb").write(data)
            return self.send(200,{"Key":key,"Id":"x"})
        b=self.body()
        if p.startswith("/auth/v1/token"):
            if "refresh_token" in p:
                uid=b.get("refresh_token","")[2:]; u=user_row(f"id='{uid}'")
            else:
                u=user_row("email='"+b.get("email","").replace("'","''")+"'")
            return self.send(200,session(u)) if u else self.send(400,{"error":"invalid_grant","error_description":"Invalid login credentials"})
        if p.startswith("/auth/v1/signup"):
            meta=json.dumps(b.get("data") or {}).replace("'","''"); em=b["email"].replace("'","''")
            psql(f"insert into auth.users(email, raw_user_meta_data) values ('{em}','{meta}'::jsonb)")
            u=user_row(f"email='{em}'"); return self.send(200,session(u))
        if p.startswith("/auth/v1/logout"): return self.send(204,{})
        if p.startswith("/functions/v1/"):
            open("/home/claude/lab/fn_calls.log","a").write(p+" "+json.dumps(b)+"\n"); return self.send(200,{"ok":True,"stub":True})
        self.send(404,{})
ThreadingHTTPServer(("127.0.0.1",9999),H).serve_forever()
