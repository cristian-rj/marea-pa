// Crear cuenta con usuario, correo y contraseña, y entrar con el usuario.
// Es pública (se llama antes de tener sesión): por eso limita intentos y no revela el correo de nadie.
// El correo NO se verifica: no hay servicio de envío configurado.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const fail = (error: string, status = 400) => reply({ error }, status);
const URL_ = Deno.env.get("SUPABASE_URL")!, SECRET = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const RESERVED = new Set(["admin", "administrador", "soporte", "marea", "mareapa", "marea.pa", "marea_pa", "arap", "root"]);
const hash = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(SECRET + "|" + s)))].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail("metodo", 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return fail("datos"); }
  const usuario = String(b.usuario ?? "").trim().toLowerCase(), clave = String(b.clave ?? "");
  if (!/^[a-z][a-z0-9_.]{2,19}$/.test(usuario)) return fail(b.accion === "entrar" ? "credenciales" : "usuario");
  if (clave.length < 8 || new TextEncoder().encode(clave).length > 72) return fail(b.accion === "entrar" ? "credenciales" : "clave");

  const admin = createClient(URL_, SECRET, opts);
  // La pone Cloudflare y quien llama no puede falsearla, a diferencia de x-forwarded-for.
  const ip = req.headers.get("cf-connecting-ip") ?? "sin-ip";
  const cupo = async (k: string, max: number, min: number) => { const { data, error } = await admin.rpc("acceso_cupo", { p_clave: await hash(k), p_max: max, p_minutos: min }); return !error && data === true; };

  if (b.accion === "entrar") {
    if (!(await cupo("e|" + ip, 100, 15)) || !(await cupo("u|" + usuario + "|" + ip, 10, 15)) || !(await cupo("t|" + usuario, 60, 15))) return fail("espera", 429);
    const { data: p } = await admin.from("perfiles").select("user_id").eq("usuario", usuario).maybeSingle();
    if (!p) return fail("credenciales", 401);
    const { data: u } = await admin.auth.admin.getUserById(p.user_id);
    if (!u.user?.email) return fail("credenciales", 401);
    const { data, error } = await createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, opts).auth.signInWithPassword({ email: u.user.email, password: clave });
    if (error) return error.status === 429 ? fail("espera", 429) : error.code === "invalid_credentials" ? fail("credenciales", 401) : fail("servidor", 500);
    return reply({ access_token: data.session!.access_token, refresh_token: data.session!.refresh_token });
  }

  if (b.accion === "crear") {
    const correo = String(b.correo ?? "").trim().toLowerCase();
    if (correo.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(correo)) return fail("correo");
    if (RESERVED.has(usuario)) return fail("usuario_ocupado", 409);
    if (!(await cupo("c|" + ip, 20, 60)) || !(await cupo("c|todos", 300, 60))) return fail("espera", 429);
    const { data: p } = await admin.from("perfiles").select("user_id").eq("usuario", usuario).maybeSingle();
    if (p) return fail("usuario_ocupado", 409);
    const { data, error } = await admin.auth.admin.createUser({ email: correo, password: clave, email_confirm: true, user_metadata: { usuario }, app_metadata: { correo_sin_verificar: true } });
    if (error) return error.code === "email_exists" ? fail("correo_ocupado", 409) : error.code === "weak_password" ? fail("clave") : /email/.test(error.code ?? "") ? fail("correo") : fail("servidor", 500);
    const { error: e } = await admin.from("perfiles").insert({ user_id: data.user.id, usuario });
    if (e) { await admin.auth.admin.deleteUser(data.user.id); return e.code === "23505" ? fail("usuario_ocupado", 409) : fail("servidor", 500); }
    return reply({ ok: true });
  }
  return fail("accion");
});
