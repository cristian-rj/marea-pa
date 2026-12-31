// Borra la cuenta de quien llama: sus fotos, sus datos (en cascada) y su usuario.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "metodo" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return reply({ error: "sesion" }, 401);
  const id = data.user.id;
  for (let i = 0; i < 20; i++) {
    const { data: files, error: e } = await admin.storage.from("fotos").list(id, { limit: 100 });
    if (e) return reply({ error: "fotos" }, 500);
    if (!files.length) break;
    const { error: r } = await admin.storage.from("fotos").remove(files.map((f) => `${id}/${f.name}`));
    if (r) return reply({ error: "fotos" }, 500);
  }
  const { error: d } = await admin.auth.admin.deleteUser(id);
  return d ? reply({ error: "usuario" }, 500) : reply({ ok: true });
});
