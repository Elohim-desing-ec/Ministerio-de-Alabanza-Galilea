// GALILEA · Crea, cambia y borra cuentas. Solo responde a líderes.
// Comprueba la sesión aquí mismo, por eso "Verify JWT" puede estar apagado.
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

const DOMINIO = 'galilea.example.com'; // igual que emailDomain en js/config.js
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const responder = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

class Aviso extends Error {
  constructor(mensaje: string, public status = 400) { super(mensaje); }
}

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const email = (usuario: string) => `${usuario}@${DOMINIO}`;

function validarUsuario(v: unknown): string {
  const u = String(v ?? '');
  if (!/^[a-z0-9._-]{3,30}$/.test(u)) throw new Aviso('El usuario debe tener de 3 a 30 letras o números, sin espacios.');
  return u;
}
function validarClave(v: unknown): string {
  const p = String(v ?? '');
  if (p.length < 6) throw new Aviso('La contraseña debe tener al menos 6 caracteres.');
  return p;
}
async function exigirLibre(usuario: string) {
  const { data, error } = await db.from('galilea_perfiles').select('user_id').eq('usuario', usuario).maybeSingle();
  if (error) throw error;
  if (data) throw new Aviso('Ese usuario ya existe. Elige otro.');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (req.method !== 'POST') throw new Aviso('Método no permitido.', 405);

    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: sesion, error: errSesion } = await db.auth.getUser(token);
    if (errSesion || !sesion.user) throw new Aviso('Tu sesión venció. Vuelve a entrar.', 401);
    const { data: yo, error: errYo } = await db.from('galilea_perfiles')
      .select('user_id, es_lider').eq('user_id', sesion.user.id).maybeSingle();
    if (errYo) throw errYo;
    if (!yo?.es_lider) throw new Aviso('Solo un líder puede administrar cuentas.', 403);

    const b = await req.json().catch(() => ({}));
    const memberId = String(b.member_id ?? '');
    if (!memberId) throw new Aviso('Falta la persona.');
    const { data: perfil, error: errPerfil } = await db.from('galilea_perfiles')
      .select('user_id, usuario, es_lider').eq('member_id', memberId).maybeSingle();
    if (errPerfil) throw errPerfil;

    if (b.action === 'crear') {
      const usuario = validarUsuario(b.usuario);
      const password = validarClave(b.password);
      if (perfil) throw new Aviso('Esa persona ya tiene una cuenta.');
      await exigirLibre(usuario);
      const { data, error } = await db.auth.admin.createUser({ email: email(usuario), password, email_confirm: true });
      if (error) throw new Aviso(`No se pudo crear la cuenta: ${error.message}`);
      const { error: errAlta } = await db.from('galilea_perfiles')
        .insert({ user_id: data.user.id, usuario, member_id: memberId, es_lider: b.es_lider === true });
      if (errAlta) {
        await db.auth.admin.deleteUser(data.user.id); // no dejar una cuenta a medias
        throw errAlta;
      }
      return responder({ ok: true });
    }

    if (!perfil) throw new Aviso('Esa persona no tiene cuenta.', 404);
    const soyYo = perfil.user_id === yo.user_id;

    if (b.action === 'actualizar') {
      const cuenta: Record<string, unknown> = {};
      const cambios: Record<string, unknown> = {};
      if (b.usuario !== undefined && b.usuario !== perfil.usuario) {
        const usuario = validarUsuario(b.usuario);
        await exigirLibre(usuario);
        cuenta.email = email(usuario);
        cuenta.email_confirm = true;
        cambios.usuario = usuario;
      }
      if (b.password) cuenta.password = validarClave(b.password);
      if (typeof b.es_lider === 'boolean') {
        if (soyYo && !b.es_lider) throw new Aviso('No puedes quitarte a ti mismo el rol de líder.');
        cambios.es_lider = b.es_lider;
      }
      if (Object.keys(cuenta).length) {
        const { error } = await db.auth.admin.updateUserById(perfil.user_id, cuenta);
        if (error) throw new Aviso(`No se pudo cambiar la cuenta: ${error.message}`);
      }
      if (Object.keys(cambios).length) {
        const { error } = await db.from('galilea_perfiles').update(cambios).eq('user_id', perfil.user_id);
        if (error) throw error;
      }
      return responder({ ok: true });
    }

    if (b.action === 'borrar') {
      if (soyYo) throw new Aviso('No puedes borrar tu propia cuenta.');
      const { error } = await db.auth.admin.deleteUser(perfil.user_id); // el perfil se borra en cascada
      if (error) throw new Aviso(`No se pudo borrar la cuenta: ${error.message}`);
      return responder({ ok: true });
    }

    throw new Aviso('Acción desconocida.');
  } catch (e) {
    if (e instanceof Aviso) return responder({ error: e.message }, e.status);
    console.error(e);
    return responder({ error: 'Error del servidor. Inténtalo de nuevo.' }, 500);
  }
});
