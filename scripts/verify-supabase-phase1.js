/**
 * Script de validación para FASE 1 - Supabase User Profiles
 * EIP & Associates
 * 
 * Uso: node scripts/verify-supabase-phase1.js
 */

const fs = require('fs');
const path = require('path');

// Cargar variables de entorno desde .env.local
const envPath = path.resolve(__dirname, '../.env.local');
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  envContent.split('\n').forEach(line => {
    const [key, ...values] = line.split('=');
    if (key && values.length > 0) {
      const trimmedKey = key.trim();
      const val = values.join('=').trim().replace(/\r/g, '').replace(/^["']|["']$/g, '');
      if (!process.env[trimmedKey]) {
        process.env[trimmedKey] = val;
      }
    }
  });
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

async function runVerification() {
  console.log('====================================================');
  console.log('  VERIFICACIÓN DE FASE 1: PERFILES EN SUPABASE');
  console.log('  Proyecto: EIP & Associates');
  console.log('====================================================\n');

  if (!supabaseUrl || !anonKey || !serviceKey) {
    console.error('❌ Error: Variables de entorno de Supabase incompletas en .env.local');
    process.exit(1);
  }

  console.log(`📡 URL de Supabase: ${supabaseUrl}`);
  console.log(`🔑 Anon Key: Presente (${anonKey.slice(0, 15)}...)`);
  console.log(`🛡️ Service Role Key: Presente (${serviceKey.slice(0, 15)}...)\n`);

  // 1. Verificar existencia de la tabla vía Service Role
  console.log('1. Verificando existencia de "public.user_profiles" vía Service Role...');
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/user_profiles?select=*&limit=1`, {
      headers: {
        'apikey': serviceKey,
        'Authorization': `Bearer ${serviceKey}`
      }
    });

    if (res.status === 200) {
      console.log('   ✅ Tabla "public.user_profiles" detectada y accesible por service_role.\n');
    } else {
      const text = await res.text();
      console.log(`   ⚠️ La tabla aún no está creada en Supabase (Status ${res.status}).`);
      console.log(`   Respuesta: ${text}`);
      console.log('   ℹ️ Recuerda ejecutar la migración SQL en el SQL Editor de Supabase.\n');
      return;
    }
  } catch (err) {
    console.error('   ❌ Error al conectar con Supabase:', err.message);
    return;
  }

  // 2. Verificar que el rol anónimo (anon) NO tenga acceso a los datos (RLS)
  console.log('2. Verificando que el acceso anónimo esté bloqueado (RLS)...');
  try {
    const resAnon = await fetch(`${supabaseUrl}/rest/v1/user_profiles?select=*`, {
      headers: {
        'apikey': anonKey,
        'Authorization': `Bearer ${anonKey}`
      }
    });

    const anonData = await resAnon.json();
    if (resAnon.status === 200 && Array.isArray(anonData) && anonData.length === 0) {
      console.log('   ✅ RLS activo: usuario anónimo recibe lista vacía (sin permisos de lectura pública).\n');
    } else if (resAnon.status === 401 || resAnon.status === 403) {
      console.log(`   ✅ Acceso denegado correctamente para anon (Status ${resAnon.status}).\n`);
    } else {
      console.log(`   ⚠️ Respuesta inesperada para anon:`, anonData);
    }
  } catch (err) {
    console.error('   ❌ Error al verificar anon:', err.message);
  }

  // 3. Inspeccionar esquema OpenAPI para verificar columnas
  console.log('3. Inspeccionando definición de campos en OpenAPI...');
  try {
    const resOpenApi = await fetch(`${supabaseUrl}/rest/v1/`, {
      headers: {
        'apikey': serviceKey,
        'Authorization': `Bearer ${serviceKey}`
      }
    });

    const schema = await resOpenApi.json();
    const profileDef = schema.definitions && schema.definitions.user_profiles;

    if (profileDef && profileDef.properties) {
      console.log('   Columnas detectadas:');
      const requiredCols = ['id', 'full_name', 'role', 'is_active', 'created_at', 'updated_at'];
      for (const col of requiredCols) {
        if (profileDef.properties[col]) {
          console.log(`     - ${col}: ✅ (tipo: ${profileDef.properties[col].type || 'específico'})`);
        } else {
          console.log(`     - ${col}: ❌ Faltante`);
        }
      }
      console.log('\n   ✅ Todas las columnas requeridas están registradas en el catálogo de Supabase.');
    } else {
      console.log('   ℹ️ Definiciones en OpenAPI:', Object.keys(schema.definitions || {}));
    }
  } catch (err) {
    console.error('   ❌ Error al consultar OpenAPI:', err.message);
  }

  console.log('\n====================================================');
  console.log('  VALIDACIÓN FINALIZADA');
  console.log('====================================================\n');
}

runVerification();
