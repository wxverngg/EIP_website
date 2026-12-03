import { NextResponse } from 'next/server';
import { createAdminClient } from '../../../../lib/supabase/admin';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Validador de sesión y rol administrativo.
 * Verifica el token del usuario en la petición y confirma que su perfil tenga role = 'admin' e is_active = true.
 */
async function verifyAdminCaller(request: Request) {
  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { error: 'No autorizado: falta cabecera de autenticación.', status: 401 };
  }

  const token = authHeader.replace('Bearer ', '').trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  const client = createSupabaseClient(supabaseUrl, anonKey);
  const { data: { user }, error: authError } = await client.auth.getUser(token);

  if (authError || !user) {
    return { error: 'Sesión no válida o expirada.', status: 401 };
  }

  // Verificar perfil en base de datos mediante cliente administrativo
  const adminClient = createAdminClient();
  const { data, error: profileError } = await adminClient
    .from('user_profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  const profile = data as unknown as { id: string; full_name: string; role: string; is_active: boolean } | null;

  if (profileError || !profile) {
    return { error: 'Perfil de usuario no encontrado.', status: 403 };
  }

  if (profile.role !== 'admin' || !profile.is_active) {
    return { error: 'Acceso denegado: se requieren permisos de administrador activo.', status: 403 };
  }

  return { user, profile, adminClient };
}

/**
 * GET: Lista los perfiles existentes en el sistema (exclusivo para administradores).
 */
export async function GET(request: Request) {
  try {
    const auth = await verifyAdminCaller(request);
    if ('error' in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { data: profiles, error } = await auth.adminClient
      .from('user_profiles')
      .select('id, full_name, role, is_active, created_at, updated_at')
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ profiles });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error interno al obtener usuarios.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST: Crea o invita a un nuevo usuario con rol explícito ('admin' o 'editor').
 * Flujo controlado exclusivamente por administradores autorizados.
 */
export async function POST(request: Request) {
  try {
    const auth = await verifyAdminCaller(request);
    if ('error' in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const { email, full_name, role, temp_password } = body;

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return NextResponse.json({ error: 'Dirección de correo electrónico inválida.' }, { status: 400 });
    }

    if (!full_name || typeof full_name !== 'string' || full_name.trim().length === 0) {
      return NextResponse.json({ error: 'El nombre completo es obligatorio.' }, { status: 400 });
    }

    if (role !== 'admin' && role !== 'editor') {
      return NextResponse.json({ error: 'El rol debe ser "admin" o "editor".' }, { status: 400 });
    }

    const trimmedName = full_name.trim();
    const cleanEmail = email.trim().toLowerCase();

    // 1. Crear el usuario en Supabase Auth mediante Admin API
    let createdUser;
    if (temp_password && typeof temp_password === 'string' && temp_password.length >= 8) {
      // Creación directa con contraseña temporal inicial
      const { data, error } = await auth.adminClient.auth.admin.createUser({
        email: cleanEmail,
        password: temp_password,
        email_confirm: true,
        user_metadata: {
          full_name: trimmedName,
          role: role,
        },
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      createdUser = data.user;
    } else {
      // Envío de invitación oficial por correo
      const origin = request.headers.get('origin') || 'https://eippanamalawyers.com';
      const { data, error } = await auth.adminClient.auth.admin.inviteUserByEmail(cleanEmail, {
        data: {
          full_name: trimmedName,
          role: role,
        },
        redirectTo: `${origin}/portal-acceso/restablecer-password`,
      });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      createdUser = data.user;
    }

    if (!createdUser) {
      return NextResponse.json({ error: 'No fue posible registrar al usuario en Supabase Auth.' }, { status: 500 });
    }

    // 2. Asegurar que public.user_profiles contenga los datos correctos
    // (Por si el trigger handle_new_auth_user no estuviera instalado aún en la base de datos)
    const { error: upsertError } = await auth.adminClient
      .from('user_profiles')
      .upsert({
        id: createdUser.id,
        full_name: trimmedName,
        role: role,
        is_active: true,
        updated_at: new Date().toISOString(),
      });

    if (upsertError) {
      console.warn('Aviso al insertar en user_profiles:', upsertError.message);
    }

    return NextResponse.json({
      success: true,
      message: temp_password ? 'Usuario creado exitosamente.' : 'Invitación enviada exitosamente por correo.',
      user: {
        id: createdUser.id,
        email: createdUser.email,
        full_name: trimmedName,
        role,
        is_active: true,
      },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error interno al crear usuario.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * PATCH: Permite a un administrador activar/desactivar a otro usuario o actualizar su rol.
 * Evita la auto-desactivación del propio administrador para prevenir bloqueos accidentales.
 */
export async function PATCH(request: Request) {
  try {
    const auth = await verifyAdminCaller(request);
    if ('error' in auth) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await request.json();
    const { target_user_id, is_active, role } = body;

    if (!target_user_id || typeof target_user_id !== 'string') {
      return NextResponse.json({ error: 'ID de usuario objetivo faltante.' }, { status: 400 });
    }

    // Impedir que un administrador se desactive a sí mismo
    if (target_user_id === auth.user.id && is_active === false) {
      return NextResponse.json(
        { error: 'Por seguridad, no puedes desactivar tu propia cuenta de administrador.' },
        { status: 400 }
      );
    }

    const updates: { is_active?: boolean; role?: 'admin' | 'editor'; updated_at: string } = {
      updated_at: new Date().toISOString(),
    };

    if (typeof is_active === 'boolean') {
      updates.is_active = is_active;
    }

    if (role === 'admin' || role === 'editor') {
      updates.role = role;
    }

    const { data: updatedProfile, error } = await auth.adminClient
      .from('user_profiles')
      .update(updates)
      .eq('id', target_user_id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      profile: updatedProfile,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error interno al actualizar usuario.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
