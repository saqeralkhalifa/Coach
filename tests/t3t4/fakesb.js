// A stand-in for supabase-js in the browser, for the T3 and T4 page test (24 December 2026). It records registrations and database calls. Tables come from window.__SEED. Made-up data only.
(function(){
  var tables = window.__SEED.tables, user = window.__SEED.user, seq = 9000;
  function T(n){ return tables[n] || (tables[n] = []); }
  function get(row, col){ return col.indexOf(".") > 0 ? (row[col.split(".")[0]] || {})[col.split(".")[1]] : row[col]; }
  function Q(name){ this.name = name; this.f = []; this.op = "select"; this.joins = []; }
  var P = Q.prototype;
  P.select = function(cols){ var m, re = /(\w+)!inner\(/g; while((m = re.exec(cols || ""))) this.joins.push(m[1]); return this; };
  P.insert = P.upsert = function(v){ this.op = "insert"; this.v = v; return this; };
  P.update = function(v){ this.op = "update"; this.v = v; return this; };
  P.delete = function(){ this.op = "delete"; return this; };
  [["eq", function(a, b){ return a === b; }], ["neq", function(a, b){ return a !== b; }], ["gt", function(a, b){ return a > b; }], ["gte", function(a, b){ return a >= b; }], ["lt", function(a, b){ return a < b; }], ["lte", function(a, b){ return a <= b; }]].forEach(function(o){
    P[o[0]] = function(c, v){ this.f.push(function(r){ var x = get(r, c); return x != null && o[1](x, v); }); return this; }; });
  P.in = function(c, v){ this.f.push(function(r){ return v.indexOf(get(r, c)) >= 0; }); return this; };
  P.is = function(c, v){ this.f.push(function(r){ return (get(r, c) == null ? null : get(r, c)) === v; }); return this; };
  P.not = function(c, op, v){ this.f.push(function(r){ return op === "is" ? get(r, c) != null : true; }); return this; };
  P.or = P.contains = P.filter = P.match = P.range = P.abortSignal = function(){ return this; };
  P.order = function(c, o){ (this.ord = this.ord || []).push([c, o && o.ascending === false ? -1 : 1]); return this; };
  P.limit = function(n){ this.lim = n; return this; };
  P.single = P.maybeSingle = function(){ this.one = true; return this; };
  P.run = function(){
    var self = this;
    if(this.op === "insert"){ var rows = (Array.isArray(this.v) ? this.v : [this.v]).map(function(r){ return Object.assign({ id: ++seq, created_at: new Date().toISOString() }, r); }); rows.forEach(function(r){ T(self.name).push(r); }); return { data: this.one ? rows[0] : rows, error: null }; }
    var rows = T(this.name).map(function(r){ if(!self.joins.length) return r; var o = Object.assign({}, r); self.joins.forEach(function(j){ o[j] = T(j).filter(function(x){ return x.id === r[j === "plans" ? "plan_id" : j + "_id"]; })[0]; }); o.__src = r; return o; })
      .filter(function(r){ return self.joins.every(function(j){ return r[j]; }) && self.f.every(function(fn){ return fn(r); }); });
    if(this.op === "update"){ rows.forEach(function(r){ Object.assign(r.__src || r, self.v); }); return { data: null, error: null }; }
    if(this.op === "delete"){ var gone = rows.map(function(r){ return r.__src || r; }); tables[this.name] = T(this.name).filter(function(r){ return gone.indexOf(r) < 0; }); return { data: null, error: null }; }
    (this.ord || []).slice().reverse().forEach(function(o){ rows = rows.slice().sort(function(a, b){ var x = get(a, o[0]), y = get(b, o[0]); return (x > y ? 1 : x < y ? -1 : 0) * o[1]; }); });
    if(this.lim) rows = rows.slice(0, this.lim);
    rows = rows.map(function(r){ var o = Object.assign({}, r); delete o.__src; return o; });
    return { data: this.one ? rows[0] || null : rows, error: null, count: rows.length };
  };
  P.then = function(res, rej){ try{ res(this.run()); }catch(e){ rej(e); } };
  var session = { access_token: "x.eyJyb2xlIjoiYXV0aGVudGljYXRlZCJ9.x", refresh_token: "r", expires_at: 4102444800, user: user };
  var client = {
    from: function(n){ return new Q(n); },
    rpc: function(n, a){ (window.__RPC = window.__RPC || []).push([n, a || {}]); var r = (window.__SEED.rpc || {})[n]; if(r && r.__error) return Promise.resolve({ data: null, error: { message: r.__error } }); return Promise.resolve({ data: r === undefined ? null : r, error: null }); },
    auth: {
      getSession: function(){ return Promise.resolve({ data: { session: user ? session : null }, error: null }); },
      signUp: function(o){ window.__SIGNUP = o; return Promise.resolve({ data: { user: null }, error: null }); },
      resend: function(){ return Promise.resolve({ error: null }); },
      getUser: function(){ return Promise.resolve({ data: { user: user }, error: null }); },
      refreshSession: function(){ return Promise.resolve({ data: { session: user ? session : null }, error: null }); },
      onAuthStateChange: function(cb){ setTimeout(function(){ cb("INITIAL_SESSION", user ? session : null); }, 0); return { data: { subscription: { unsubscribe: function(){} } } }; },
      signOut: function(){ return Promise.resolve({ error: null }); }, updateUser: function(o){ (window.__UPD = window.__UPD || []).push(o); return Promise.resolve({ data: { user: user }, error: null }); }, setSession: function(){ return Promise.resolve({ data: { session: session }, error: null }); }
    },
    functions: { invoke: function(){ return Promise.resolve({ data: null, error: null }); } },
    storage: { from: function(){ return { upload: function(){ return Promise.resolve({ data: null, error: null }); }, createSignedUrl: function(){ return Promise.resolve({ data: null, error: null }); }, list: function(){ return Promise.resolve({ data: [], error: null }); } }; } },
    channel: function(){ var c = { on: function(){ return c; }, subscribe: function(){ return c; } }; return c; }, removeChannel: function(){}
  };
  window.supabase = { createClient: function(){ return client; } };
})();
