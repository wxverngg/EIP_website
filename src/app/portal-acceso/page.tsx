'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { createClient } from '../../lib/supabase/client';
import type { UserProfile } from '../../types/database';
import {
  ShieldCheck,
  Lock,
  Mail,
  User,
  Key,
  CheckCircle2,
  AlertCircle,
  LogOut,
  RefreshCw,
  Users,
  Settings,
  Shield,
  Eye,
  EyeOff,
  UserPlus,
  Server,
  Database as DbIcon,
  Check,
  X,
  Info,
  ChevronRight,
  Sparkles,
  Laptop,
  ArrowRight,
  ArrowLeft
} from 'lucide-react';

type Tab = 'overview' | 'profile' | 'email-accounts' | 'users';

interface ConnectedAccount {
  id: string;
  provider: 'gmail' | 'outlook' | 'icloud';
  name: string;
  email: string | null;
  status: 'connected' | 'disconnected' | 'pending';
  lastSync?: string;
  authMethod: string;
}

const triggerHaptic = (pattern: number | number[] = 12) => {
  if (typeof window !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignorar si el dispositivo no lo permite
    }
  }
};

export default function PortalAccesoPage() {
  const supabase = createClient();

  // Estados de autenticación
  const [sessionLoading, setSessionLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);

  // Estados de formularios
  const [viewMode, setViewMode] = useState<'login' | 'forgot-password'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [isShaking, setIsShaking] = useState(false);

  // Estado de recuperación
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoverySubmitted, setRecoverySubmitted] = useState(false);
  const [recoveryLoading, setRecoveryLoading] = useState(false);

  // Pestañas
  const [activeTab, setActiveTab] = useState<Tab>('overview');

  // Perfil
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Cambio de contraseña
  const [changePassword, setChangePassword] = useState('');
  const [confirmChangePassword, setConfirmChangePassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Gestión de usuarios
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<'admin' | 'editor'>('editor');
  const [newUserTempPass, setNewUserTempPass] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);
  const [adminUserMessage, setAdminUserMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Cuentas de Correo
  const [connectedAccounts, setConnectedAccounts] = useState<ConnectedAccount[]>([
    {
      id: 'acc_gmail',
      provider: 'gmail',
      name: 'Google Workspace / Gmail',
      email: null,
      status: 'disconnected',
      authMethod: 'OAuth 2.0 (Google Identity Services)',
    },
    {
      id: 'acc_outlook',
      provider: 'outlook',
      name: 'Microsoft 365 / Outlook',
      email: null,
      status: 'disconnected',
      authMethod: 'Microsoft OAuth 2.0 (Microsoft Graph API)',
    },
    {
      id: 'acc_icloud',
      provider: 'icloud',
      name: 'Apple iCloud Mail',
      email: null,
      status: 'disconnected',
      authMethod: 'Contraseña de Aplicación IMAP/SMTP (Restricción Apple)',
    },
  ]);

  const [selectedProviderModal, setSelectedProviderModal] = useState<ConnectedAccount | null>(null);

  // Carga de sesión
  const loadUserData = useCallback(async () => {
    try {
      setSessionLoading(true);
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        setCurrentUser(null);
        setUserProfile(null);
        setSessionLoading(false);
        return;
      }

      setCurrentUser(session.user);

      const { data: profile, error } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('id', session.user.id)
        .single();

      if (!error && profile) {
        setUserProfile(profile as UserProfile);
        setNewName(profile.full_name);
      } else {
        setUserProfile({
          id: session.user.id,
          full_name: session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || 'Usuario',
          role: (session.user.user_metadata?.role as any) || 'editor',
          is_active: true,
          created_at: session.user.created_at,
          updated_at: new Date().toISOString(),
        });
        setNewName(session.user.user_metadata?.full_name || '');
      }
    } catch (err) {
      console.error('Error al cargar sesión:', err);
    } finally {
      setSessionLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    loadUserData();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        loadUserData();
      } else {
        setCurrentUser(null);
        setUserProfile(null);
        setSessionLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, loadUserData]);

  // Cargar lista de usuarios para Administradores
  const fetchAllUsers = useCallback(async () => {
    if (userProfile?.role !== 'admin') return;
    setLoadingUsers(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const res = await fetch('/api/portal/users', {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
        },
      });

      const data = await res.json();
      if (res.ok && data.profiles) {
        setAllUsers(data.profiles);
      }
    } catch (err) {
      console.error('Error al listar usuarios:', err);
    } finally {
      setLoadingUsers(false);
    }
  }, [supabase, userProfile?.role]);

  useEffect(() => {
    if (userProfile?.role === 'admin' && activeTab === 'users') {
      fetchAllUsers();
    }
  }, [userProfile?.role, activeTab, fetchAllUsers]);

  // Manejar Login
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic(15);
    setAuthError(null);
    setAuthLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim().toLowerCase(),
        password: loginPassword,
      });

      if (error) {
        triggerHaptic([30, 60, 30]);
        setIsShaking(true);
        setTimeout(() => setIsShaking(false), 500);
        setAuthError('Credenciales incorrectas o cuenta no autorizada.');
      } else if (data.user) {
        triggerHaptic([20, 30]);
        await loadUserData();
      }
    } catch {
      triggerHaptic([30, 60, 30]);
      setIsShaking(true);
      setTimeout(() => setIsShaking(false), 500);
      setAuthError('Error de conexión al autenticar. Intente nuevamente.');
    } finally {
      setAuthLoading(false);
    }
  };

  // Manejar Recuperación de Contraseña
  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic(15);
    setRecoveryLoading(true);

    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://eippanamalawyers.com';
      await supabase.auth.resetPasswordForEmail(recoveryEmail.trim().toLowerCase(), {
        redirectTo: `${origin}/portal-acceso/restablecer-password`,
      });
      triggerHaptic([20, 20]);
      setRecoverySubmitted(true);
    } catch {
      triggerHaptic([20, 20]);
      setRecoverySubmitted(true);
    } finally {
      setRecoveryLoading(false);
    }
  };

  // Cerrar Sesión
  const handleLogout = async () => {
    triggerHaptic(20);
    await supabase.auth.signOut();
    setCurrentUser(null);
    setUserProfile(null);
    setActiveTab('overview');
  };

  // Guardar Nombre en Perfil
  const handleSaveProfileName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !userProfile) return;

    triggerHaptic(15);
    setProfileSaving(true);
    setProfileMessage(null);

    try {
      const { error } = await supabase
        .from('user_profiles')
        .update({ full_name: newName.trim(), updated_at: new Date().toISOString() })
        .eq('id', userProfile.id);

      if (error) {
        setProfileMessage({ text: 'Error al actualizar nombre: ' + error.message, type: 'error' });
      } else {
        setUserProfile({ ...userProfile, full_name: newName.trim() });
        setEditingName(false);
        setProfileMessage({ text: 'Nombre actualizado exitosamente.', type: 'success' });
      }
    } catch {
      setProfileMessage({ text: 'Error inesperado al guardar.', type: 'error' });
    } finally {
      setProfileSaving(false);
    }
  };

  // Cambiar Contraseña desde el Perfil
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic(15);
    setPasswordMessage(null);

    if (changePassword.length < 8) {
      setPasswordMessage({ text: 'La nueva contraseña debe tener al menos 8 caracteres.', type: 'error' });
      return;
    }

    if (changePassword !== confirmChangePassword) {
      setPasswordMessage({ text: 'Las contraseñas no coinciden.', type: 'error' });
      return;
    }

    setPasswordSaving(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: changePassword,
      });

      if (error) {
        setPasswordMessage({ text: error.message, type: 'error' });
      } else {
        setPasswordMessage({ text: 'Contraseña actualizada correctamente.', type: 'success' });
        setChangePassword('');
        setConfirmChangePassword('');
      }
    } catch {
      setPasswordMessage({ text: 'Error al cambiar la contraseña.', type: 'error' });
    } finally {
      setPasswordSaving(false);
    }
  };

  // Crear Usuario como Administrador
  const handleAdminCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic(15);
    setCreatingUser(true);
    setAdminUserMessage(null);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const res = await fetch('/api/portal/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          full_name: newUserName,
          email: newUserEmail,
          role: newUserRole,
          temp_password: newUserTempPass || undefined,
        }),
      });

      const result = await res.json();
      if (res.ok) {
        triggerHaptic([20, 20]);
        setAdminUserMessage({ text: result.message || 'Usuario creado exitosamente.', type: 'success' });
        setShowCreateUserModal(false);
        setNewUserName('');
        setNewUserEmail('');
        setNewUserRole('editor');
        setNewUserTempPass('');
        fetchAllUsers();
      } else {
        setAdminUserMessage({ text: result.error || 'Error al crear usuario.', type: 'error' });
      }
    } catch {
      setAdminUserMessage({ text: 'Error de conexión con el servidor.', type: 'error' });
    } finally {
      setCreatingUser(false);
    }
  };

  // Alternar Estado de Activo/Inactivo de Usuario (Admin)
  const handleToggleUserActive = async (targetId: string, currentStatus: boolean) => {
    if (targetId === userProfile?.id) {
      alert('Por motivos de seguridad, no puedes desactivar tu propia cuenta.');
      return;
    }

    triggerHaptic(20);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const res = await fetch('/api/portal/users', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          target_user_id: targetId,
          is_active: !currentStatus,
        }),
      });

      if (res.ok) {
        fetchAllUsers();
      } else {
        const d = await res.json();
        alert(d.error || 'No fue posible actualizar el estado del usuario.');
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Simular Conexión/Desconexión de Cuentas de Correo
  const handleSimulateConnection = (id: string, newStatus: 'connected' | 'disconnected') => {
    triggerHaptic(20);
    setConnectedAccounts((prev) =>
      prev.map((acc) => {
        if (acc.id === id) {
          return {
            ...acc,
            status: newStatus,
            email: newStatus === 'connected' ? (currentUser?.email || 'contacto@eippanamalawyers.com') : null,
            lastSync: newStatus === 'connected' ? 'Reciente' : undefined,
          };
        }
        return acc;
      })
    );
    setSelectedProviderModal(null);
  };

  // ============================================================================
  // ESTADO DE CARGA GLOBAL
  // ============================================================================
  if (sessionLoading) {
    return (
      <div className="min-h-screen bg-[#0A0A0C] flex flex-col items-center justify-center space-y-4">
        <RefreshCw className="w-8 h-8 text-[#C8A04A] animate-spin" />
        <p className="text-xs uppercase tracking-[0.25em] text-white/50 font-medium">
          Iniciando entorno seguro...
        </p>
      </div>
    );
  }

  // ============================================================================
  // VISTA 1: PANTALLA DE ACCESO DISCRETO DE ALTA GAMA (NO AUTENTICADO)
  // ============================================================================
  if (!currentUser) {
    return (
      <div 
        className="min-h-screen flex flex-col items-center justify-center px-4 py-16 sm:px-6 relative selection:bg-[#C8A04A]/30 selection:text-[#C8A04A]"
        style={{
          background: 'radial-gradient(ellipse 120% 90% at 50% -10%, #0d1629 0%, #080c16 50%, #04060a 100%)',
        }}
      >
        {/* ═══ Atmospheric Ambient Backlighting (Pristine, Zero Noise, Zero Artifacts) ═══ */}
        <div className="fixed inset-0 pointer-events-none z-0">
          {/* Top golden horizon glow */}
          <div
            className="absolute -top-[200px] left-1/2 -translate-x-1/2 w-[900px] h-[500px]"
            style={{ 
              background: 'radial-gradient(ellipse 60% 50% at 50% 35%, rgba(200, 160, 74, 0.16), transparent 70%)',
              filter: 'blur(50px)' 
            }}
          />
          {/* Ambient card back-illumination */}
          <div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full"
            style={{ 
              background: 'radial-gradient(circle, rgba(200, 160, 74, 0.1) 0%, rgba(30, 58, 138, 0.12) 45%, transparent 70%)',
              filter: 'blur(60px)' 
            }}
          />
        </div>

        <div className="w-full max-w-[490px] relative z-10 flex flex-col items-center">

          {/* ═══ Corporate Header ═══ */}
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="text-center mb-10 flex flex-col items-center"
          >
            {/* Executive Shield Icon Jewel */}
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-5 text-[#C8A04A]"
              style={{
                background: 'linear-gradient(135deg, rgba(255,255,255,0.12) 0%, rgba(200,160,74,0.1) 50%, rgba(10,14,24,0.9) 100%)',
                border: '1px solid rgba(200,160,74,0.35)',
                boxShadow: '0 20px 45px -10px rgba(0,0,0,0.8), inset 0 1.5px 2px rgba(255,255,255,0.35), 0 0 30px rgba(200,160,74,0.18)',
              }}
            >
              <ShieldCheck className="w-8 h-8" />
            </motion.div>

            <h1
              className="font-serif text-[32px] sm:text-[36px] text-white tracking-[0.22em] uppercase font-normal leading-tight"
              style={{ textShadow: '0 2px 25px rgba(200,160,74,0.22)' }}
            >
              EIP & Associates
            </h1>

            <p className="text-[11px] text-[#C8A04A]/90 tracking-[0.4em] uppercase font-medium mt-2">
              Attorneys at Law
            </p>

            <div className="luxury-pill-badge px-4 py-1.5 mt-5 gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#C8A04A] animate-pulse shadow-[0_0_8px_#C8A04A]" />
              <span className="text-[10px] uppercase tracking-[0.24em] text-[#E5C578] font-semibold">
                Portal Administrativo Privado
              </span>
            </div>
          </motion.div>

          {/* ═══ Login Card — Pure Liquid Glass ═══ */}
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.55, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className={`w-full ${isShaking ? 'animate-haptic-shake' : ''}`}
            style={{
              background: 'linear-gradient(165deg, rgba(20, 26, 42, 0.8) 0%, rgba(10, 14, 24, 0.9) 100%)',
              backdropFilter: 'blur(32px) saturate(180%)',
              WebkitBackdropFilter: 'blur(32px) saturate(180%)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderTop: '1px solid rgba(255, 255, 255, 0.28)',
              borderRadius: '28px',
              boxShadow: '0 30px 80px -15px rgba(0, 0, 0, 0.9), inset 0 1px 0 rgba(255, 255, 255, 0.2), 0 0 40px rgba(200, 160, 74, 0.08)',
              padding: '44px 38px',
            }}
          >
            <AnimatePresence mode="wait">
              {viewMode === 'login' ? (
                /* ═══════════════ LOGIN FORM ═══════════════ */
                <motion.form
                  key="login-form"
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 8 }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                  onSubmit={handleLogin}
                  className="flex flex-col"
                >
                  {/* Section Title */}
                  <div className="mb-7">
                    <h2 className="text-[20px] font-semibold text-white tracking-wide">
                      Credenciales de Acceso
                    </h2>
                    <p className="text-[13px] text-white/55 leading-relaxed mt-2">
                      Introduce tus credenciales autorizadas para ingresar al portal de gestión.
                    </p>
                  </div>

                  {/* Error message */}
                  {authError && (
                    <motion.div
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      className="mb-6 p-4 rounded-2xl flex items-start gap-3"
                      style={{
                        background: 'rgba(239, 68, 68, 0.08)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                      }}
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                      <span className="text-[13px] text-red-200 leading-relaxed">{authError}</span>
                    </motion.div>
                  )}

                  {/* Input fields */}
                  <div className="flex flex-col space-y-6">
                    {/* Email field */}
                    <div>
                      <label className="block text-[11px] font-semibold text-white/70 mb-2.5 tracking-[0.16em] uppercase">
                        Correo Electrónico
                      </label>
                      <div className="relative group">
                        <div className="absolute inset-y-0 left-0 w-[52px] flex items-center justify-center pointer-events-none text-white/35 group-focus-within:text-[#C8A04A] transition-colors duration-200">
                          <Mail className="w-[19px] h-[19px]" />
                        </div>
                        <input
                          type="email"
                          required
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="usuario@eippanamalawyers.com"
                          className="w-full luxury-input text-[14px] tracking-wide"
                          style={{
                            height: '56px',
                            paddingLeft: '52px',
                            paddingRight: '16px',
                          }}
                        />
                      </div>
                    </div>

                    {/* Password field */}
                    <div>
                      <div className="flex items-center justify-between mb-2.5">
                        <label className="block text-[11px] font-semibold text-white/70 tracking-[0.16em] uppercase">
                          Contraseña
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            setViewMode('forgot-password');
                            setRecoverySubmitted(false);
                            setRecoveryEmail(loginEmail);
                          }}
                          className="text-[11px] text-[#C8A04A]/90 hover:text-[#E5C578] transition-colors duration-200 tracking-wide font-medium cursor-pointer"
                        >
                          ¿Olvidaste tu contraseña?
                        </button>
                      </div>
                      <div className="relative group">
                        <div className="absolute inset-y-0 left-0 w-[52px] flex items-center justify-center pointer-events-none text-white/35 group-focus-within:text-[#C8A04A] transition-colors duration-200">
                          <Lock className="w-[19px] h-[19px]" />
                        </div>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="••••••••••••"
                          className="w-full luxury-input text-[14px] tracking-wider"
                          style={{
                            height: '56px',
                            paddingLeft: '52px',
                            paddingRight: '48px',
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute inset-y-0 right-0 w-[48px] flex items-center justify-center text-white/35 hover:text-white/80 transition-colors duration-200 cursor-pointer"
                          tabIndex={-1}
                        >
                          {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Submit button */}
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full luxury-btn-gold sheen-effect text-[12px] uppercase tracking-[0.22em] font-bold disabled:opacity-50 mt-8 cursor-pointer"
                    style={{ height: '56px' }}
                  >
                    {authLoading ? (
                      <span className="flex items-center justify-center gap-2.5 text-[#080B12]">
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Verificando credenciales...</span>
                      </span>
                    ) : (
                      <span className="flex items-center justify-center gap-2.5">
                        <span>Ingresar al Portal</span>
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    )}
                  </button>

                  {/* Trust footer inside card */}
                  <div className="mt-8 pt-6 border-t border-white/[0.08] flex items-center justify-between text-[11px] text-white/40">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#C8A04A]" />
                      <span>Cifrado TLS 256-bit</span>
                    </span>
                    <span>Acceso Monitorizado</span>
                  </div>
                </motion.form>
              ) : (
                /* ═══════════════ PASSWORD RECOVERY ═══════════════ */
                <motion.div
                  key="forgot-form"
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-col"
                >
                  {/* Header */}
                  <div className="mb-7">
                    <h2 className="text-[20px] font-semibold text-white tracking-wide">
                      Recuperar Acceso
                    </h2>
                    <p className="text-[13px] text-white/55 leading-relaxed mt-2">
                      Ingresa el correo electrónico vinculado a tu cuenta para recibir las instrucciones de restablecimiento.
                    </p>
                  </div>

                  {recoverySubmitted ? (
                    <div className="py-6 text-center flex flex-col items-center gap-5">
                      <motion.div
                        initial={{ scale: 0.8 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 200, damping: 15 }}
                        className="w-16 h-16 rounded-2xl text-[#C8A04A] flex items-center justify-center"
                        style={{
                          background: 'linear-gradient(135deg, rgba(200,160,74,0.18) 0%, rgba(200,160,74,0.05) 100%)',
                          border: '1px solid rgba(200,160,74,0.35)',
                          boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
                        }}
                      >
                        <Mail className="w-8 h-8" />
                      </motion.div>
                      <div className="space-y-2">
                        <h3 className="text-[17px] font-semibold text-white">Solicitud Procesada</h3>
                        <p className="text-[13px] text-white/60 leading-relaxed max-w-[340px]">
                          Si la dirección de correo electrónico está registrada en el sistema, recibirás un enlace de recuperación seguro en unos minutos.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          setViewMode('login');
                        }}
                        className="w-full luxury-btn-glass text-[11px] font-semibold uppercase tracking-[0.18em] mt-3"
                        style={{ height: '54px' }}
                      >
                        Regresar al Inicio de Sesión
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleForgotPassword} className="flex flex-col">
                      <div className="mb-7">
                        <label className="block text-[11px] font-semibold text-white/70 mb-2.5 tracking-[0.16em] uppercase">
                          Correo Electrónico
                        </label>
                        <div className="relative group">
                          <div className="absolute inset-y-0 left-0 w-[52px] flex items-center justify-center pointer-events-none text-white/35 group-focus-within:text-[#C8A04A] transition-colors duration-200">
                            <Mail className="w-[19px] h-[19px]" />
                          </div>
                          <input
                            type="email"
                            required
                            value={recoveryEmail}
                            onChange={(e) => setRecoveryEmail(e.target.value)}
                            placeholder="usuario@eippanamalawyers.com"
                            className="w-full luxury-input text-[14px] tracking-wide"
                            style={{
                              height: '56px',
                              paddingLeft: '52px',
                              paddingRight: '16px',
                            }}
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={recoveryLoading}
                        className="w-full luxury-btn-gold sheen-effect text-[12px] uppercase tracking-[0.2em] font-bold disabled:opacity-50 cursor-pointer mt-2"
                        style={{ height: '56px' }}
                      >
                        {recoveryLoading ? (
                          <span className="flex items-center justify-center gap-2.5 text-[#080B12]">
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            <span>Enviando enlace...</span>
                          </span>
                        ) : (
                          <span>Enviar Enlace de Recuperación</span>
                        )}
                      </button>

                      <div className="text-center mt-6">
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            setViewMode('login');
                          }}
                          className="inline-flex items-center gap-2 text-[12px] text-white/45 hover:text-[#C8A04A] transition-colors duration-200 cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Cancelar y volver</span>
                        </button>
                      </div>
                    </form>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>

          {/* ═══ Footer — Discrete & Pristine ═══ */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5, duration: 0.5 }}
            className="mt-10 text-center space-y-1.5"
          >
            <p className="text-[11px] text-white/45 tracking-[0.2em] uppercase font-medium">
              EIP & Associates &bull; Canal de Administración Privado
            </p>
            <p className="text-[11px] text-white/25 tracking-wide">
              Acceso restringido exclusivamente a miembros autorizados de la firma.
            </p>
          </motion.div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VISTA 2: CUENTA DESACTIVADA
  // ============================================================================
  if (userProfile && !userProfile.is_active) {
    return (
      <div className="min-h-screen bg-[#08080A] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 flex items-center justify-center mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h1 className="font-serif text-3xl text-white">Cuenta Temporalmente Suspendida</h1>
        <p className="text-xs text-white/60 max-w-md mt-2 mb-6 leading-relaxed">
          Tu cuenta de usuario ha sido desactivada por la administración de EIP & Associates. Por favor contacta al administrador del sistema para solicitar reactivación.
        </p>
        <button
          onClick={handleLogout}
          className="h-11 px-6 luxury-btn-glass text-xs font-semibold uppercase tracking-wider"
        >
          Cerrar Sesión
        </button>
      </div>
    );
  }

  // ============================================================================
  // VISTA 3: PORTAL ADMINISTRATIVO COMPLETO (AUTENTICADO)
  // ============================================================================
  return (
    <div className="min-h-screen bg-[#08080A] text-[#F5F5F5] flex flex-col selection:bg-[#C8A04A] selection:text-black">
      {/* 1. BARRA SUPERIOR DE ALTA GAMA */}
      <header className="sticky top-0 z-40 bg-[#0E0E12]/80 backdrop-blur-2xl border-b border-white/8 px-4 sm:px-8 py-3.5 flex items-center justify-between shadow-[0_4px_24px_rgba(0,0,0,0.5)]">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="w-10 h-10 rounded-xl bg-[#141418] border border-white/10 flex items-center justify-center text-[#C8A04A]">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-serif text-lg sm:text-xl font-medium text-white tracking-wider">
                EIP & ASSOCIATES
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#C8A04A]/10 border border-[#C8A04A]/25 text-[10px] font-bold uppercase tracking-wider text-[#C8A04A]">
                Portal Privado
              </span>
            </div>
            <p className="text-[10px] text-white/40 hidden sm:block">
              Área de Gestión Administrativa
            </p>
          </div>
        </div>

        {/* Perfil & Acciones Rápidas */}
        <div className="flex items-center gap-3 sm:gap-5">
          <div className="flex items-center gap-3 bg-[#141418] border border-white/8 rounded-full py-1.5 px-4 shadow-sm">
            <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#C8A04A] to-[#E5C578] text-black font-bold text-xs flex items-center justify-center">
              {userProfile?.full_name?.charAt(0).toUpperCase() || 'U'}
            </div>
            <div className="hidden md:block text-left">
              <p className="text-xs font-semibold text-white leading-tight">
                {userProfile?.full_name}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[10px] text-white/50 uppercase tracking-wider font-semibold">
                  {userProfile?.role === 'admin' ? 'Administrador' : 'Editor'}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={handleLogout}
            title="Cerrar Sesión Segura"
            className="h-9 px-3.5 luxury-btn-glass text-xs text-white/70 hover:text-red-300 hover:border-red-500/30 flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5 text-red-400" />
            <span className="hidden sm:inline">Cerrar Sesión</span>
          </button>
        </div>
      </header>

      {/* 2. BARRA DE NAVEGACIÓN ENTRE SECCIONES */}
      <div className="bg-[#0D0D10]/70 backdrop-blur-xl border-b border-white/5 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex items-center gap-2 sm:gap-4 overflow-x-auto py-2.5">
          {[
            { id: 'overview' as Tab, label: 'Resumen del Portal', icon: Laptop },
            { id: 'profile' as Tab, label: 'Mi Perfil', icon: User },
            { id: 'email-accounts' as Tab, label: 'Cuentas de Correo', icon: Mail, badge: 'Fase 2' },
            ...(userProfile?.role === 'admin'
              ? [{ id: 'users' as Tab, label: 'Gestión de Usuarios', icon: Users, badge: 'Admin' }]
              : []),
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                onClick={() => {
                  triggerHaptic(10);
                  setActiveTab(tab.id);
                }}
                className={`relative flex items-center gap-2 py-2 px-4 rounded-full text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                  isActive ? 'text-black' : 'text-white/60 hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.div
                    layoutId="activeTabPill"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 bg-gradient-to-r from-[#D4AF57] via-[#C8A04A] to-[#B28B36] rounded-full shadow-[0_4px_16px_rgba(200,160,74,0.35)]"
                  />
                )}

                <Icon className={`w-3.5 h-3.5 relative z-10 ${isActive ? 'text-black' : ''}`} />
                <span className="relative z-10">{tab.label}</span>

                {tab.badge && (
                  <span
                    className={`relative z-10 text-[9px] px-1.5 py-0.2 rounded-full font-bold uppercase ${
                      isActive
                        ? 'bg-black/20 text-black'
                        : 'bg-white/10 text-[#C8A04A] border border-[#C8A04A]/30'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3. CONTENIDO PRINCIPAL */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-8 space-y-8">
        <AnimatePresence mode="wait">
          {/* ================= TAB 1: RESUMEN ================= */}
          {activeTab === 'overview' && (
            <motion.div
              key="tab-overview"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              {/* Banner de Bienvenida */}
              <div className="luxury-glass-card p-7 sm:p-9 space-y-3">
                <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#C8A04A]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Portal Administrativo</span>
                </div>
                <h2 className="font-serif text-3xl sm:text-4xl text-white">
                  Bienvenido, {userProfile?.full_name}
                </h2>
                <p className="text-xs text-white/65 max-w-2xl leading-relaxed">
                  Entorno privado seguro para la administración interna de EIP & Associates. Diseñado bajo estándares de cristal líquido, seguridad estricta en servidor y gestión de roles.
                </p>
              </div>

              {/* Grid de Estado */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="luxury-glass-card p-5 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs text-white/50">Supabase Auth</p>
                    <p className="text-base font-semibold text-white">Sesión Activa</p>
                    <p className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
                      <Check className="w-3 h-3" /> Token JWT Verificado
                    </p>
                  </div>
                </div>

                <div className="luxury-glass-card p-5 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-[#C8A04A]/10 border border-[#C8A04A]/20 text-[#C8A04A] flex items-center justify-center">
                    <DbIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs text-white/50">Base de Datos</p>
                    <p className="text-base font-semibold text-white">PostgreSQL RLS</p>
                    <p className="text-[11px] text-[#C8A04A] mt-1 flex items-center gap-1">
                      <Shield className="w-3 h-3" /> auth.uid() Aislado
                    </p>
                  </div>
                </div>

                <div className="luxury-glass-card p-5 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center">
                    <User className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs text-white/50">Rol de Usuario</p>
                    <p className="text-base font-semibold text-white capitalize">
                      {userProfile?.role === 'admin' ? 'Administrador' : 'Editor'}
                    </p>
                    <p className="text-[11px] text-white/40 mt-1">
                      {userProfile?.role === 'admin' ? 'Control de usuarios y permisos' : 'Gestión de publicaciones'}
                    </p>
                  </div>
                </div>

                <div className="luxury-glass-card p-5 space-y-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 flex items-center justify-center">
                    <Server className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs text-white/50">Próxima Fase</p>
                    <p className="text-base font-semibold text-white">Fase 3: CMS Noticias</p>
                    <p className="text-[11px] text-purple-400 mt-1">
                      Editor y Publicación
                    </p>
                  </div>
                </div>
              </div>

              {/* Accesos Directos */}
              <div className="luxury-glass-card p-7 sm:p-8 space-y-4">
                <h3 className="text-sm font-semibold text-white">
                  Acciones Disponibles en esta Fase
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  <button
                    onClick={() => {
                      triggerHaptic(10);
                      setActiveTab('profile');
                    }}
                    className="p-5 rounded-2xl bg-[#141418] hover:bg-[#1A1A20] border border-white/5 hover:border-[#C8A04A]/30 transition-all text-left group"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-white group-hover:text-[#C8A04A] transition-colors">
                        Configuración de Mi Perfil
                      </p>
                      <ChevronRight className="w-4 h-4 text-white/30 group-hover:translate-x-1 transition-transform" />
                    </div>
                    <p className="text-[11px] text-white/50 mt-1.5 leading-relaxed">
                      Actualiza tu nombre visible o modifica tu contraseña personal.
                    </p>
                  </button>

                  <button
                    onClick={() => {
                      triggerHaptic(10);
                      setActiveTab('email-accounts');
                    }}
                    className="p-5 rounded-2xl bg-[#141418] hover:bg-[#1A1A20] border border-white/5 hover:border-[#C8A04A]/30 transition-all text-left group"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-white group-hover:text-[#C8A04A] transition-colors">
                        Conexión de Correos
                      </p>
                      <ChevronRight className="w-4 h-4 text-white/30 group-hover:translate-x-1 transition-transform" />
                    </div>
                    <p className="text-[11px] text-white/50 mt-1.5 leading-relaxed">
                      Revisa la arquitectura e integración preparada para Gmail, Outlook e iCloud.
                    </p>
                  </button>

                  {userProfile?.role === 'admin' && (
                    <button
                      onClick={() => {
                        triggerHaptic(10);
                        setActiveTab('users');
                      }}
                      className="p-5 rounded-2xl bg-[#141418] hover:bg-[#1A1A20] border border-white/5 hover:border-[#C8A04A]/30 transition-all text-left group"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-white group-hover:text-[#C8A04A] transition-colors">
                          Gestión de Redactores
                        </p>
                        <ChevronRight className="w-4 h-4 text-white/30 group-hover:translate-x-1 transition-transform" />
                      </div>
                      <p className="text-[11px] text-white/50 mt-1.5 leading-relaxed">
                        Crea cuentas autorizadas o envía invitaciones oficiales a nuevos usuarios.
                      </p>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {/* ================= TAB 2: MI PERFIL ================= */}
          {activeTab === 'profile' && (
            <motion.div
              key="tab-profile"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.3 }}
              className="max-w-4xl space-y-6"
            >
              {profileMessage && (
                <div
                  className={`p-4 rounded-xl text-xs flex items-center gap-2.5 ${
                    profileMessage.type === 'success'
                      ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-300'
                      : 'bg-red-500/10 border border-red-500/20 text-red-300'
                  }`}
                >
                  {profileMessage.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-400" />
                  )}
                  <span>{profileMessage.text}</span>
                </div>
              )}

              {/* Ficha Principal de Perfil */}
              <div className="luxury-glass-card p-7 sm:p-9 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-6 border-b border-white/8">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#C8A04A] to-[#E5C578] text-black font-serif font-bold text-2xl flex items-center justify-center shadow-lg">
                      {userProfile?.full_name?.charAt(0).toUpperCase() || 'U'}
                    </div>
                    <div>
                      <h3 className="font-serif text-2xl text-white">
                        {userProfile?.full_name}
                      </h3>
                      <p className="text-xs text-white/50 mt-0.5">
                        {currentUser?.email}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#C8A04A]/10 border border-[#C8A04A]/25 text-[10px] font-bold uppercase text-[#C8A04A]">
                          Rol: {userProfile?.role}
                        </span>
                        <span className="text-[10px] font-semibold uppercase px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                          <Check className="w-2.5 h-2.5" /> Cuenta Activa
                        </span>
                      </div>
                    </div>
                  </div>

                  {!editingName ? (
                    <button
                      onClick={() => {
                        triggerHaptic(10);
                        setEditingName(true);
                      }}
                      className="h-10 px-4 luxury-btn-glass text-xs font-medium self-start sm:self-auto"
                    >
                      Editar Nombre
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        triggerHaptic(10);
                        setEditingName(false);
                      }}
                      className="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-white/60 transition-all self-start sm:self-auto"
                    >
                      Cancelar
                    </button>
                  )}
                </div>

                {editingName && (
                  <form onSubmit={handleSaveProfileName} className="p-5 rounded-2xl bg-[#141418] border border-white/8 space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-white/70 mb-2">
                        Nombre Completo Visible
                      </label>
                      <input
                        type="text"
                        required
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                        className="w-full luxury-input h-11 px-4 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="h-10 px-5 luxury-btn-gold text-xs font-semibold disabled:opacity-50"
                    >
                      {profileSaving ? 'Guardando...' : 'Guardar Cambios'}
                    </button>
                  </form>
                )}

                {/* Detalles Técnicos */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded-xl bg-[#141418]/70 border border-white/5 space-y-1">
                    <span className="text-[11px] text-white/40 uppercase tracking-wider font-medium">
                      ID de Usuario (UUID)
                    </span>
                    <p className="text-xs font-mono text-white/80 select-all">
                      {userProfile?.id}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#141418]/70 border border-white/5 space-y-1">
                    <span className="text-[11px] text-white/40 uppercase tracking-wider font-medium">
                      Fecha de Creación
                    </span>
                    <p className="text-xs text-white/80">
                      {userProfile?.created_at ? new Date(userProfile.created_at).toLocaleString() : 'N/D'}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#141418]/70 border border-white/5 space-y-1">
                    <span className="text-[11px] text-white/40 uppercase tracking-wider font-medium">
                      Nivel de Permisos
                    </span>
                    <p className="text-xs text-white/80">
                      {userProfile?.role === 'admin'
                        ? 'Administrador Completo (Gestión de usuarios y noticias)'
                        : 'Editor Estándar (Redacción y borrador de noticias)'}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#141418]/70 border border-white/5 space-y-1">
                    <span className="text-[11px] text-white/40 uppercase tracking-wider font-medium">
                      Seguridad de Rol
                    </span>
                    <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5" /> Protegido en BD contra escalada
                    </p>
                  </div>
                </div>
              </div>

              {/* Cambio de Contraseña */}
              <div className="luxury-glass-card p-7 sm:p-9 space-y-5">
                <div>
                  <h3 className="text-base font-semibold text-white flex items-center gap-2">
                    <Key className="w-4 h-4 text-[#C8A04A]" />
                    <span>Seguridad y Contraseña</span>
                  </h3>
                  <p className="text-xs text-white/50 mt-1">
                    Modifica tu contraseña de acceso para Supabase Auth directamente desde tu sesión.
                  </p>
                </div>

                {passwordMessage && (
                  <div
                    className={`p-3.5 rounded-xl text-xs flex items-center gap-2.5 ${
                      passwordMessage.type === 'success'
                        ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-300'
                        : 'bg-red-500/10 border border-red-500/20 text-red-300'
                    }`}
                  >
                    {passwordMessage.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-400" />
                    )}
                    <span>{passwordMessage.text}</span>
                  </div>
                )}

                <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
                  <div>
                    <label className="block text-xs font-medium text-white/70 mb-2">
                      Nueva Contraseña
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={changePassword}
                      onChange={(e) => setChangePassword(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      className="w-full luxury-input h-11 px-4 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white/70 mb-2">
                      Confirmar Nueva Contraseña
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={confirmChangePassword}
                      onChange={(e) => setConfirmChangePassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full luxury-input h-11 px-4 text-sm"
                    />
                  </div>

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={passwordSaving}
                      className="h-11 px-5 luxury-btn-gold text-xs font-semibold disabled:opacity-50"
                    >
                      {passwordSaving ? 'Actualizando...' : 'Actualizar Contraseña'}
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          )}

          {/* ================= TAB 3: CUENTAS DE CORREO ================= */}
          {activeTab === 'email-accounts' && (
            <motion.div
              key="tab-email"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <div className="max-w-3xl space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#C8A04A]">
                  Integraciones Institucionales
                </span>
                <h2 className="font-serif text-3xl text-white">
                  Cuentas de Correo Conectadas
                </h2>
                <p className="text-xs text-white/60 leading-relaxed">
                  Vincula tus cuentas de correo electrónico personales o de trabajo (Gmail, Outlook, iCloud) para futuras funciones de comunicación. Estas conexiones son independientes del correo utilizado para iniciar sesión en Supabase Auth.
                </p>
              </div>

              {/* Aviso de Alcance */}
              <div className="luxury-glass-card p-5 flex items-start gap-3.5">
                <ShieldCheck className="w-5 h-5 text-[#C8A04A] shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-white">
                    Alcance de Seguridad de la Fase 2
                  </p>
                  <p className="text-white/60 leading-relaxed">
                    En esta fase se prepara la interfaz y se documenta la arquitectura técnica de cada proveedor. No se almacenan contraseñas en texto plano ni se solicitan permisos excesivos de lectura o envío hasta definir las funciones concretas del CMS.
                  </p>
                </div>
              </div>

              {/* Tarjetas de Proveedores */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {connectedAccounts.map((account) => {
                  const isConnected = account.status === 'connected';

                  return (
                    <div
                      key={account.id}
                      className="luxury-glass-card p-6 flex flex-col justify-between space-y-6"
                    >
                      <div className="space-y-4">
                        <div className="flex items-start justify-between">
                          <div className="w-12 h-12 rounded-xl bg-[#141418] border border-white/10 flex items-center justify-center font-bold text-lg">
                            {account.provider === 'gmail' && <span className="text-red-400">G</span>}
                            {account.provider === 'outlook' && <span className="text-blue-400">O</span>}
                            {account.provider === 'icloud' && <span className="text-white">&#63743;</span>}
                          </div>

                          {isConnected ? (
                            <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              Conectada
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/5 text-white/40 border border-white/10">
                              Desconectada
                            </span>
                          )}
                        </div>

                        <div>
                          <h4 className="text-sm font-semibold text-white">
                            {account.name}
                          </h4>
                          <p className="text-[11px] text-white/50 mt-1 line-clamp-2">
                            Método: {account.authMethod}
                          </p>
                        </div>

                        <div className="p-3.5 rounded-xl bg-[#141418] border border-white/5 space-y-1">
                          <span className="text-[10px] uppercase tracking-wider text-white/40">
                            Buzón Vinculado
                          </span>
                          <p className="text-xs text-white font-medium truncate">
                            {account.email || 'Ninguna cuenta conectada'}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-white/5">
                        {isConnected ? (
                          <button
                            onClick={() => handleSimulateConnection(account.id, 'disconnected')}
                            className="w-full h-10 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-300 text-xs font-semibold rounded-xl transition-all"
                          >
                            Desconectar Cuenta
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              triggerHaptic(10);
                              setSelectedProviderModal(account);
                            }}
                            className="w-full h-10 luxury-btn-glass text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                          >
                            <span>Conectar {account.name.split(' ')[0]}</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          onClick={() => {
                            triggerHaptic(8);
                            setSelectedProviderModal(account);
                          }}
                          className="w-full text-center text-[11px] text-white/40 hover:text-white/70 py-1 transition-colors"
                        >
                          Ver detalles de arquitectura
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Resumen Arquitectónico */}
              <div className="luxury-glass-card p-7 sm:p-8 space-y-4">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Info className="w-4 h-4 text-[#C8A04A]" />
                  <span>Análisis Técnico de los Proveedores de Correo</span>
                </h3>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs text-white/70">
                  <div className="p-5 rounded-2xl bg-[#141418] border border-white/5 space-y-2">
                    <p className="font-semibold text-white text-xs">1. Google / Gmail (OAuth 2.0)</p>
                    <p className="text-[11px] text-white/60 leading-relaxed">
                      Soporta autorización estándar mediante Google Cloud Console con cliente web. Permite otorgar scopes granulares sin exponer la contraseña del usuario.
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-[#141418] border border-white/5 space-y-2">
                    <p className="font-semibold text-white text-xs">2. Microsoft / Outlook (OAuth 2.0)</p>
                    <p className="text-[11px] text-white/60 leading-relaxed">
                      Integración mediante Azure App Registration y Microsoft Graph API. Flujo estándar de tokens delegados para cuentas corporativas y personales.
                    </p>
                  </div>

                  <div className="p-5 rounded-2xl bg-[#141418] border border-white/5 space-y-2">
                    <p className="font-semibold text-white text-xs">3. Apple / iCloud (Restricción)</p>
                    <p className="text-[11px] text-white/60 leading-relaxed">
                      Apple <strong>no ofrece una API REST pública OAuth 2.0</strong> para buzones de iCloud. Requiere contraseñas de aplicación generadas por el usuario e IMAP/SMTP cifrado en servidor.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* ================= TAB 4: GESTIÓN DE USUARIOS (ADMIN) ================= */}
          {activeTab === 'users' && userProfile?.role === 'admin' && (
            <motion.div
              key="tab-users"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.3 }}
              className="space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#C8A04A]">
                    Control de Acceso
                  </span>
                  <h2 className="font-serif text-3xl text-white">
                    Usuarios y Roles Autorizados
                  </h2>
                  <p className="text-xs text-white/60 mt-1">
                    Administra los perfiles de redactores y administradores con acceso al portal de EIP & Associates.
                  </p>
                </div>

                <button
                  onClick={() => {
                    triggerHaptic(15);
                    setShowCreateUserModal(true);
                  }}
                  className="h-11 px-5 luxury-btn-gold text-xs uppercase tracking-wider flex items-center gap-2 self-start sm:self-auto cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Invitar / Crear Usuario</span>
                </button>
              </div>

              {adminUserMessage && (
                <div
                  className={`p-4 rounded-xl text-xs flex items-center gap-2.5 ${
                    adminUserMessage.type === 'success'
                      ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-300'
                      : 'bg-red-500/10 border border-red-500/20 text-red-300'
                  }`}
                >
                  {adminUserMessage.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-400" />
                  )}
                  <span>{adminUserMessage.text}</span>
                </div>
              )}

              {/* Tabla de Usuarios */}
              <div className="luxury-glass-card overflow-hidden">
                {loadingUsers ? (
                  <div className="p-12 text-center space-y-3">
                    <RefreshCw className="w-6 h-6 text-[#C8A04A] animate-spin mx-auto" />
                    <p className="text-xs text-white/50">Consultando lista de perfiles...</p>
                  </div>
                ) : allUsers.length === 0 ? (
                  <div className="p-8 text-center text-xs text-white/50">
                    No se encontraron otros usuarios registrados.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#141418] border-b border-white/8 text-[11px] text-white/50 uppercase tracking-wider">
                        <tr>
                          <th className="py-4 px-6 font-semibold">Usuario</th>
                          <th className="py-4 px-6 font-semibold">Rol</th>
                          <th className="py-4 px-6 font-semibold">Estado</th>
                          <th className="py-4 px-6 font-semibold">Registro</th>
                          <th className="py-4 px-6 font-semibold text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {allUsers.map((u) => {
                          const isSelf = u.id === userProfile.id;

                          return (
                            <tr key={u.id} className="hover:bg-white/[0.02] transition-colors">
                              <td className="py-4 px-6">
                                <div className="flex items-center gap-3">
                                  <div className="w-9 h-9 rounded-xl bg-[#141418] border border-white/10 flex items-center justify-center font-bold text-white/80">
                                    {u.full_name?.charAt(0).toUpperCase() || 'U'}
                                  </div>
                                  <div>
                                    <p className="font-semibold text-white">{u.full_name}</p>
                                    <p className="text-[11px] text-white/40 font-mono truncate max-w-[200px]">
                                      {u.id}
                                    </p>
                                  </div>
                                </div>
                              </td>

                              <td className="py-4 px-6">
                                <span
                                  className={`inline-block px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                                    u.role === 'admin'
                                      ? 'bg-[#C8A04A]/10 text-[#C8A04A] border-[#C8A04A]/30'
                                      : 'bg-blue-500/10 text-blue-300 border-blue-500/20'
                                  }`}
                                >
                                  {u.role === 'admin' ? 'Administrador' : 'Editor'}
                                </span>
                              </td>

                              <td className="py-4 px-6">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                                    u.is_active
                                      ? 'bg-emerald-500/10 text-emerald-400'
                                      : 'bg-red-500/10 text-red-400'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      u.is_active ? 'bg-emerald-400' : 'bg-red-400'
                                    }`}
                                  />
                                  {u.is_active ? 'Activo' : 'Inactivo'}
                                </span>
                              </td>

                              <td className="py-4 px-6 text-white/50 text-[11px]">
                                {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                              </td>

                              <td className="py-4 px-6 text-right">
                                {isSelf ? (
                                  <span className="text-[11px] text-white/30 italic">
                                    (Tu cuenta)
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => handleToggleUserActive(u.id, u.is_active)}
                                    className={`text-[11px] font-medium px-3.5 py-1 rounded-lg border transition-all ${
                                      u.is_active
                                        ? 'text-red-400 border-red-500/20 hover:bg-red-500/10'
                                        : 'text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/10'
                                    }`}
                                  >
                                    {u.is_active ? 'Desactivar' : 'Reactivar'}
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* ================= MODAL: DETALLES DE CORREO ================= */}
      <AnimatePresence>
        {selectedProviderModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="luxury-glass-card max-w-lg w-full p-6 sm:p-7 space-y-5"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/8">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#141418] border border-white/10 flex items-center justify-center font-bold text-[#C8A04A]">
                    {selectedProviderModal.name.charAt(0)}
                  </div>
                  <h3 className="font-serif text-xl text-white">
                    {selectedProviderModal.name}
                  </h3>
                </div>
                <button
                  onClick={() => {
                    triggerHaptic(8);
                    setSelectedProviderModal(null);
                  }}
                  className="text-white/40 hover:text-white p-1 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs text-white/70 leading-relaxed">
                <p className="font-semibold text-white">Arquitectura de Integración Segura:</p>
                
                {selectedProviderModal.provider === 'gmail' && (
                  <div className="space-y-2 bg-[#141418] p-4 rounded-xl border border-white/5">
                    <p>
                      <strong>Mecanismo:</strong> OAuth 2.0 mediante Google Identity Services.
                    </p>
                    <p>
                      <strong>Seguridad:</strong> El usuario autoriza en la pantalla oficial de Google. La aplicación web recibe un código de autorización que se intercambia en el servidor por un <code className="text-[#C8A04A]">refresh_token</code> cifrado.
                    </p>
                    <p className="text-[11px] text-white/50">
                      No se almacena la contraseña del buzón en ningún punto.
                    </p>
                  </div>
                )}

                {selectedProviderModal.provider === 'outlook' && (
                  <div className="space-y-2 bg-[#141418] p-4 rounded-xl border border-white/5">
                    <p>
                      <strong>Mecanismo:</strong> Microsoft Entra ID (Azure AD) + Microsoft Graph API.
                    </p>
                    <p>
                      <strong>Seguridad:</strong> Compatible tanto con cuentas corporativas Microsoft 365 (eippanamalawyers.net) como cuentas personales @outlook.com / @hotmail.com con tokens delegados.
                    </p>
                    <p className="text-[11px] text-white/50">
                      Gestión de tokens confidenciales en servidor sin exposición frontend.
                    </p>
                  </div>
                )}

                {selectedProviderModal.provider === 'icloud' && (
                  <div className="space-y-2 bg-[#141418] p-4 rounded-xl border border-white/5">
                    <p>
                      <strong>Mecanismo:</strong> Credencial de Aplicación Cifrada (IMAP/SMTP).
                    </p>
                    <p className="text-amber-300">
                      <strong>Restricción Apple:</strong> Apple no cuenta con una API pública OAuth para lectura de correos de iCloud. La conexión requiere que el usuario genere una <em>«Contraseña de aplicación»</em> en appleid.apple.com.
                    </p>
                    <p className="text-[11px] text-white/50">
                      Dicha credencial se almacenará encriptada con algoritmo AES-256 en el backend.
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-white/8 flex items-center justify-between gap-3">
                <button
                  onClick={() => setSelectedProviderModal(null)}
                  className="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-white/70 transition-colors"
                >
                  Cerrar
                </button>

                <button
                  onClick={() =>
                    handleSimulateConnection(
                      selectedProviderModal.id,
                      selectedProviderModal.status === 'connected' ? 'disconnected' : 'connected'
                    )
                  }
                  className="h-10 px-5 luxury-btn-gold text-xs font-semibold"
                >
                  {selectedProviderModal.status === 'connected'
                    ? 'Simular Desconexión'
                    : 'Simular Conexión Exitosa (UI)'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ================= MODAL: INVITAR O CREAR USUARIO ================= */}
      <AnimatePresence>
        {showCreateUserModal && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="luxury-glass-card max-w-md w-full p-6 sm:p-7 space-y-5"
            >
              <div className="flex items-center justify-between pb-3 border-b border-white/8">
                <div className="flex items-center gap-2.5">
                  <UserPlus className="w-5 h-5 text-[#C8A04A]" />
                  <h3 className="font-serif text-xl text-white">
                    Crear Nuevo Usuario Autorizado
                  </h3>
                </div>
                <button
                  onClick={() => setShowCreateUserModal(false)}
                  className="text-white/40 hover:text-white p-1 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAdminCreateUser} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-2">
                    Nombre Completo
                  </label>
                  <input
                    type="text"
                    required
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Ej. Lic. Fernando Gómez"
                    className="w-full luxury-input h-11 px-4 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/70 mb-2">
                    Correo Electrónico
                  </label>
                  <input
                    type="email"
                    required
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="redactor@eippanamalawyers.com"
                    className="w-full luxury-input h-11 px-4 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/70 mb-2">
                    Rol Asignado
                  </label>
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as any)}
                    className="w-full luxury-input h-11 px-4 text-sm bg-[#141418] text-white"
                  >
                    <option value="editor" className="bg-[#141418] text-white">
                      Editor (Redacción y borrador de noticias)
                    </option>
                    <option value="admin" className="bg-[#141418] text-white">
                      Administrador (Control total del portal)
                    </option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-xs font-medium text-white/70">
                      Contraseña Inicial (Opcional)
                    </label>
                    <span className="text-[10px] text-white/40">
                      O dejar vacío para invitar por correo
                    </span>
                  </div>
                  <input
                    type="password"
                    minLength={8}
                    value={newUserTempPass}
                    onChange={(e) => setNewUserTempPass(e.target.value)}
                    placeholder="Mínimo 8 caracteres"
                    className="w-full luxury-input h-11 px-4 text-sm"
                  />
                </div>

                <div className="pt-3 border-t border-white/8 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCreateUserModal(false)}
                    className="h-10 px-4 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-white/70 transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={creatingUser}
                    className="h-10 px-5 luxury-btn-gold text-xs font-semibold disabled:opacity-50"
                  >
                    {creatingUser ? 'Procesando...' : 'Crear Usuario'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
