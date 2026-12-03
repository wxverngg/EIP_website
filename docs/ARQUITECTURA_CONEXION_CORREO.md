# 📐 Arquitectura de Conexión de Cuentas de Correo Personales

**Proyecto:** EIP & Associates (Attorneys at Law — Panamá)  
**Módulo:** Portal Administrativo Privado / CMS  
**Fase 2:** Preparación de Interfaz y Especificación Arquitectónica  

---

## 1. Resumen Ejecutivo y Principios de Diseño

El sistema permite a los miembros del equipo de **EIP & Associates** vincular cuentas de correo de **Google (Gmail)**, **Microsoft (Outlook / 365)** y **Apple (iCloud)** de forma totalmente independiente del correo utilizado para la autenticación principal en Supabase Auth.

### Principios Fundamentales:
1. **Desacoplamiento de Autenticación:** La cuenta usada para iniciar sesión en Supabase Auth (`auth.users`) no está forzada a ser la misma que la cuenta de correo conectada.
2. **Cero Contraseñas en Texto Plano:** Queda estrictamente prohibido solicitar o persistir contraseñas personales en texto claro en base de datos.
3. **Mínimo Privilegio (Least Privilege):** En esta fase no se solicitan permisos de lectura ni administración de buzones completos; los scopes definitivos se configurarán únicamente cuando se definan las necesidades específicas de envío o sincronización del CMS.
4. **Almacenamiento Cifrado en Servidor:** Todos los tokens de acceso y de refresco deberán residir cifrados mediante **AES-256-GCM** en el backend.

---

## 2. Análisis Técnico por Proveedor

Los tres proveedores admiten métodos de integración con niveles de soporte y restricciones radicalmente distintos.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       MATRIZ COMPARATIVA DE PROVEEDORES                     │
├───────────────┬─────────────────────────────┬───────────────────────────────┤
│ Proveedor     │ Método de Autorización      │ Tipo de Acceso                │
├───────────────┼─────────────────────────────┼───────────────────────────────┤
│ Google Gmail  │ OAuth 2.0 Web Server Flow   │ Tokens (Access + Refresh)     │
│ MS Outlook    │ Microsoft Entra ID / Graph  │ Tokens (Access + Refresh)     │
│ Apple iCloud  │ Contraseña de Aplicación    │ Credencial Cifrada IMAP/SMTP  │
│               │ (Restricción nativa Apple)  │                               │
└───────────────┴─────────────────────────────┴───────────────────────────────┘
```

---

### 2.1 Google Workspace / Gmail

Google ofrece una infraestructura madura de OAuth 2.0 para aplicaciones web a través de **Google Cloud Console**:

- **Mecanismo:** Flujo de Código de Autorización con intercambio seguro en servidor (*Server-Side Authorization Code Grant*).
- **Parámetros requeridos en servidor:**
  - `GOOGLE_CLIENT_ID`
  - `GOOGLE_CLIENT_SECRET`
  - `GOOGLE_REDIRECT_URI` (ej. `https://eippanamalawyers.com/api/portal/integrations/google/callback`)
- **Scopes Mínimos Iniciales:**
  - `openid`
  - `https://www.googleapis.com/auth/userinfo.email`
  - `https://www.googleapis.com/auth/userinfo.profile`
- **Ciclo de Vida de Tokens:**
  - `access_token`: Expira en 1 hora (3600s).
  - `refresh_token`: Duración prolongada hasta revocación o inactividad de 6 meses; debe solicitarse con `access_type=offline` y `prompt=consent`.
- **Revocación:** Endpoint oficial `POST https://oauth2.googleapis.com/revoke?token={token}`.

---

### 2.2 Microsoft 365 / Outlook

Microsoft gestiona la autorización mediante **Microsoft Entra ID** (anteriormente Azure Active Directory) y la API unificada **Microsoft Graph**:

- **Mecanismo:** OAuth 2.0 Authorization Code Flow.
- **Parámetros requeridos en servidor:**
  - `AZURE_CLIENT_ID`
  - `AZURE_CLIENT_SECRET`
  - `AZURE_TENANT_ID` (`common` para soportar tanto cuentas corporativas como @outlook.com / @hotmail.com).
  - `AZURE_REDIRECT_URI` (ej. `https://eippanamalawyers.com/api/portal/integrations/microsoft/callback`).
- **Endpoint de Autorización:** `https://login.microsoftonline.com/common/oauth2/v2.0/authorize`
- **Endpoint de Token:** `https://login.microsoftonline.com/common/oauth2/v2.0/token`
- **Scopes Mínimos Iniciales:**
  - `openid`
  - `email`
  - `profile`
  - `offline_access` (para emisión de `refresh_token`).
- **Compatibilidad Institucional:** Soporta directamente el dominio corporativo de la firma (`eippanamalawyers.net`) bajo inquilino Microsoft 365.

---

### 2.3 Apple iCloud Mail — Restricciones y Especificación Técnica

> [!WARNING]
> **Restricción Fundamental de Apple:**  
> Apple **no dispone de una API REST pública OAuth 2.0** que permita a aplicaciones de terceros leer o enviar correos en nombre de un usuario de iCloud Mail. El servicio *Sign in with Apple* únicamente otorga verificación de identidad y alias privados (*Private Relay*), pero **no proporciona acceso al buzón de correo**.

Para que una aplicación web pueda conectarse a un buzón de iCloud Mail, el protocolo admitido por Apple exige:

1. **Contraseña de Aplicación (*App-Specific Password*):**
   - El usuario debe iniciar sesión en [appleid.apple.com](https://appleid.apple.com).
   - Generar una contraseña específica para la aplicación (cadena de 16 caracteres tipo `xxxx-xxxx-xxxx-xxxx`).
   - El usuario jamás ingresa su contraseña maestra de Apple ID.
2. **Protocolos de Conexión:**
   - **Recepción (IMAP):** `imap.mail.me.com` (Puerto 993, SSL/TLS requerido).
   - **Envío (SMTP):** `smtp.mail.me.com` (Puerto 587, STARTTLS requerido).
3. **Mecanismo de Protección en Base de Datos:**
   - La contraseña de aplicación debe ser encriptada con clave simétrica **AES-256-GCM** antes de guardarse en la base de datos, acompañada de un vector de inicialización (`iv`) único y una etiqueta de autenticación (*auth tag*).

---

## 3. Modelo de Base de Datos Propuesto (Fase Posterior)

Cuando se autorice la implementación activa de las conexiones, se creará la siguiente tabla en Supabase:

```sql
CREATE TABLE IF NOT EXISTS public.user_connected_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('gmail', 'outlook', 'icloud')),
  connected_email TEXT NOT NULL,
  encrypted_access_token TEXT,
  encrypted_refresh_token TEXT,
  token_iv TEXT,
  expires_at TIMESTAMPTZ,
  scopes TEXT[],
  status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'disconnected', 'error')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT unique_user_provider UNIQUE (user_id, provider)
);

-- Políticas RLS:
ALTER TABLE public.user_connected_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "user_manage_own_accounts"
  ON public.user_connected_accounts
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
```

---

## 4. Estado de Implementación en Fase 2

| Componente | Estado en Fase 2 | Detalle |
| :--- | :--- | :--- |
| **Interfaz en Perfil** | ✅ Implementada | Componente visual en el portal (`/portal-acceso`) con tarjetas para Gmail, Outlook e iCloud. |
| **Acciones de Usuario** | ✅ Implementada | Opciones de conectar, desconectar y modal explicativo de arquitectura por proveedor. |
| **Independencia Auth** | ✅ Garantizada | Estado desacoplado de la cuenta de login de Supabase Auth. |
| **Cero Contraseñas Planas** | ✅ Garantizado | Regla arquitectónica aplicada: sin campos de contraseñas de correo en frontend. |
| **Integraciones Externas** | ⏳ Reservada | Pendiente de autorización y definición de funciones de correo (Fase posterior). |
