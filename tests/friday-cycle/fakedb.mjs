// A small in-memory stand-in for the Supabase client, enough for weekly-plans and collect-plans. Made-up data only.
export function makeDb(tables) {
  let seq = 1000;
  const T = (n) => (tables[n] ??= []);
  const get = (row, col) => col.includes(".") ? row[col.split(".")[0]]?.[col.split(".")[1]] : row[col];
  class Q {
    constructor(name) { this.name = name; this.f = []; this.op = "select"; this.joins = []; }
    select(cols = "*") { if (this.op === "select") this.cols = cols; this.ret = true; const m = /(\w+)!inner\(/.exec(cols); if (m) this.joins.push(m[1]); return this; }
    insert(v) { this.op = "insert"; this.v = v; return this; }
    upsert(v) { this.op = "insert"; this.v = v; return this; }
    update(v) { this.op = "update"; this.v = v; return this; }
    delete() { this.op = "delete"; return this; }
    eq(c, v) { this.f.push((r) => get(r, c) === v); return this; }
    neq(c, v) { this.f.push((r) => get(r, c) !== v); return this; }
    gt(c, v) { this.f.push((r) => get(r, c) > v); return this; }
    gte(c, v) { this.f.push((r) => get(r, c) >= v); return this; }
    lt(c, v) { this.f.push((r) => get(r, c) < v); return this; }
    lte(c, v) { this.f.push((r) => get(r, c) <= v); return this; }
    in(c, v) { this.f.push((r) => v.includes(get(r, c))); return this; }
    is(c, v) { this.f.push((r) => (get(r, c) ?? null) === v); return this; }
    not(c, op, v) { this.f.push((r) => op === "is" ? (get(r, c) ?? null) !== v : get(r, c) !== v); return this; }
    order(c, o) { this.ord = [c, o?.ascending === false ? -1 : 1]; return this; }
    limit(n) { this.lim = n; return this; }
    single() { this.one = true; return this; }
    maybeSingle() { this.one = true; return this; }
    run() {
      if (this.op === "insert") {
        const rows = (Array.isArray(this.v) ? this.v : [this.v]).map((r) => ({ id: r.id ?? ++seq, created_at: new Date().toISOString(), ...r }));
        T(this.name).push(...rows);
        return { data: this.one ? rows[0] : rows, error: null };
      }
      let rows = T(this.name).map((r) => {
        if (!this.joins.length) return r;
        const o = { ...r, __src: r };
        for (const j of this.joins) o[j] = T(j).find((x) => x.id === r[j === "plans" ? "plan_id" : j + "_id"]);
        return o;
      }).filter((r) => this.joins.every((j) => r[j]) && this.f.every((fn) => fn(r)));
      if (this.op === "update") { for (const r of rows) Object.assign(r.__src ?? r, this.v); return { data: null, error: null }; }
      if (this.op === "delete") { const gone = new Set(rows.map((r) => r.__src ?? r)); tables[this.name] = T(this.name).filter((r) => !gone.has(r)); return { data: null, error: null }; }
      if (this.ord) rows = [...rows].sort((a, b) => (get(a, this.ord[0]) > get(b, this.ord[0]) ? 1 : get(a, this.ord[0]) < get(b, this.ord[0]) ? -1 : 0) * this.ord[1]);
      if (this.lim) rows = rows.slice(0, this.lim);
      return { data: this.one ? rows[0] ?? null : rows, error: null };
    }
    then(res, rej) { try { res(this.run()); } catch (e) { rej(e); } }
  }
  return { from: (n) => new Q(n), rpc: async () => ({ data: null, error: null }), auth: { admin: { getUserById: async () => ({ data: { user: { email: "member@example.invalid" } }, error: null }) } }, tables };
}
