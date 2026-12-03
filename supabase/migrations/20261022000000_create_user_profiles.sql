-- ==============================================================================
-- FASE 1: Estructura de Usuarios y Perfiles para CMS de Noticias
-- Proyecto: EIP & Associates (Attorneys at Law - Panamá)
-- Archivo: supabase/migrations/20261022000000_create_user_profiles.sql
-- ==============================================================================

-- 1. CREACIÓN DE LA TABLA DE PERFILES
-- Relacionada 1 a 1 con auth.users(id) mediante clave foránea con eliminación en cascada.
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'editor',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Restricción de valores permitidos para el rol ('admin' o 'editor')
  CONSTRAINT user_profiles_role_check CHECK (role IN ('admin', 'editor')),
  -- Restricción para evitar nombres vacíos o solo con espacios
  CONSTRAINT user_profiles_full_name_check CHECK (char_length(trim(full_name)) > 0)
);

-- Comentarios descriptivos para el catálogo de base de datos
COMMENT ON TABLE public.user_profiles IS 'Perfiles de usuario y control de roles para el CMS administrativo de EIP & Associates';
COMMENT ON COLUMN public.user_profiles.id IS 'UUID del usuario, vinculado a auth.users(id) con borrado en cascada';
COMMENT ON COLUMN public.user_profiles.full_name IS 'Nombre completo y visible del usuario';
COMMENT ON COLUMN public.user_profiles.role IS 'Rol de acceso al sistema: "admin" o "editor"';
COMMENT ON COLUMN public.user_profiles.is_active IS 'Indica si el usuario tiene permiso activo para operar en el portal';
COMMENT ON COLUMN public.user_profiles.created_at IS 'Fecha y hora de creación del registro';
COMMENT ON COLUMN public.user_profiles.updated_at IS 'Fecha y hora de última actualización del registro';

-- 2. ÍNDICES DE RENDIMIENTO
CREATE INDEX IF NOT EXISTS idx_user_profiles_role ON public.user_profiles(role);
CREATE INDEX IF NOT EXISTS idx_user_profiles_is_active ON public.user_profiles(is_active);

-- 3. FUNCIÓN Y TRIGGER PARA AUTO-ACTUALIZAR updated_at
CREATE OR REPLACE FUNCTION public.handle_user_profiles_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_user_profiles_updated_at ON public.user_profiles;

CREATE TRIGGER trigger_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_user_profiles_updated_at();

-- 4. FUNCIÓN Y TRIGGER DE SEGURIDAD PARA PROTEGER CAMPOS CRÍTICOS (role, is_active, id)
-- Evita que un usuario autenticado pueda auto-asignarse rol de admin o reactivarse si fue desactivado.
CREATE OR REPLACE FUNCTION public.protect_user_profile_critical_fields()
RETURNS TRIGGER AS $$
BEGIN
  -- Si la consulta proviene del rol 'authenticated' (usuario final vía cliente Supabase)
  IF auth.role() = 'authenticated' THEN
    IF (NEW.role IS DISTINCT FROM OLD.role) THEN
      RAISE EXCEPTION 'Operación denegada: no tiene autorización para modificar el rol de usuario.';
    END IF;

    IF (NEW.is_active IS DISTINCT FROM OLD.is_active) THEN
      RAISE EXCEPTION 'Operación denegada: no tiene autorización para alterar el estado de activación.';
    END IF;

    IF (NEW.id IS DISTINCT FROM OLD.id) THEN
      RAISE EXCEPTION 'Operación denegada: el identificador de usuario no puede ser modificado.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trigger_protect_user_profile_critical_fields ON public.user_profiles;

CREATE TRIGGER trigger_protect_user_profile_critical_fields
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_user_profile_critical_fields();

-- 5. FUNCIÓN Y TRIGGER PARA VINCULACIÓN AUTOMÁTICA DESDE auth.users
-- Crea el perfil en public.user_profiles inmediatamente cuando se crea un usuario en Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_profiles (id, full_name, role, is_active)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      split_part(NEW.email, '@', 1)
    ),
    COALESCE(NEW.raw_user_meta_data->>'role', 'editor'),
    TRUE
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- 6. SEGURIDAD: ROW LEVEL SECURITY (RLS)
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles FORCE ROW LEVEL SECURITY;

-- Limpieza preventiva de políticas con el mismo propósito
DROP POLICY IF EXISTS "authenticated_select_own_profile" ON public.user_profiles;
DROP POLICY IF EXISTS "authenticated_update_own_profile" ON public.user_profiles;
DROP POLICY IF EXISTS "Usuarios pueden ver su propio perfil" ON public.user_profiles;
DROP POLICY IF EXISTS "Usuarios pueden editar su propio perfil" ON public.user_profiles;

-- Política 1: Lectura exclusiva del propio perfil para usuarios autenticados
-- Restricción estricta: auth.uid() = id
CREATE POLICY "authenticated_select_own_profile"
  ON public.user_profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

-- Política 2: Actualización de datos personales por el propio usuario (nombre)
-- Nota: La modificación de rol e is_active está bloqueada por el trigger trigger_protect_user_profile_critical_fields
CREATE POLICY "authenticated_update_own_profile"
  ON public.user_profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- 7. GESTIÓN DE PERMISOS
-- Revocar todos los permisos a anónimos y al rol público general
REVOKE ALL ON public.user_profiles FROM anon;
REVOKE ALL ON public.user_profiles FROM public;

-- Conceder únicamente SELECT y UPDATE al rol authenticated
GRANT SELECT, UPDATE ON public.user_profiles TO authenticated;

-- El rol service_role (usado únicamente en servidor privado) mantiene control total
GRANT ALL ON public.user_profiles TO service_role;
