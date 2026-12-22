// Loads an edge function source into Node with Deno, the Supabase client, the clock and fetch replaced by test doubles.
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
const RealDate = Date;
export const clock = { now: null };
globalThis.Date = class extends RealDate {
  constructor(...a) { if (a.length) super(...a); else super(clock.now ?? RealDate.now()); }
  static now() { return clock.now ?? RealDate.now(); }
};
export const setNow = (iso) => { clock.now = RealDate.parse(iso); };
const ENV = { SUPABASE_URL: "http://local", SUPABASE_SERVICE_ROLE_KEY: "test-key", ANTHROPIC_API_KEY: "x", REVIEW_EVERY_PLAN: "false" };
let n = 0;
export async function load(file, db) {
  const dir = mkdtempSync(tmpdir() + "/fc-");
  const js = `${dir}/f${n++}.mjs`;
  execSync(`npx --yes esbuild@0.24 ${file} --format=esm --loader:.ts=ts --outfile=${js} --log-level=error`);
  let s = readFileSync(js, "utf8");
  s = s.replace(/import\s*\{\s*createClient(?:\s+as\s+(\w+))?\s*\}\s*from\s*"npm:@supabase\/supabase-js@2";/, (_, a) => `const ${a || "createClient"} = () => __db;`);
  s = `const __db = globalThis.__dbs[${n}]; const Deno = { env: { get: (k) => globalThis.__env[k] }, serve: (h) => { globalThis.__handlers[${n}] = h; } };\n` + s;
  writeFileSync(js, s);
  (globalThis.__dbs ??= {})[n] = db; (globalThis.__handlers ??= {}); globalThis.__env = ENV;
  const id = n;
  await import(pathToFileURL(js).href);
  const h = globalThis.__handlers[id];
  return async (query = "") => {
    const r = await h(new Request("http://local/fn" + query, { method: "POST", headers: { Authorization: "Bearer test-key" } }));
    return r.json();
  };
}
