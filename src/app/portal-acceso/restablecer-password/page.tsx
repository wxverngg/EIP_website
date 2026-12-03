'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { createClient } from '../../../lib/supabase/client';
import { ShieldCheck, Lock, Eye, EyeOff, CheckCircle2, AlertCircle, ArrowLeft, Loader2 } from 'lucide-react';

const triggerHaptic = (pattern: number | number[] = 12) => {
  if (typeof window !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignorar si el dispositivo no lo permite
    }
  }
};

export default function RestablecerPasswordPage() {
  const router = useRouter();
  const supabase = createClient();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [verifyingSession, setVerifyingSession] = useState(true);
  const [sessionValid, setSessionValid] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isShaking, setIsShaking] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function checkRecoverySession() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (mounted) {
          if (session) {
            setSessionValid(true);
          } else {
            if (typeof window !== 'undefined' && window.location.hash.includes('access_token')) {
              setSessionValid(true);
            }
          }
          setVerifyingSession(false);
        }
      } catch {
        if (mounted) {
          setVerifyingSession(false);
        }
      }
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN') {
        if (mounted) {
          setSessionValid(true);
          setVerifyingSession(false);
        }
      }
    });

    checkRecoverySession();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic(15);
    setErrorMsg(null);

    if (password.length < 8) {
      triggerHaptic([30, 60, 30]);
      setIsShaking(true);
      setTimeout(() => setIsShaking(false), 500);
      setErrorMsg('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (password !== confirmPassword) {
      triggerHaptic([30, 60, 30]);
      setIsShaking(true);
      setTimeout(() => setIsShaking(false), 500);
      setErrorMsg('Las contraseñas ingresadas no coinciden.');
      return;
    }

    setLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: password,
      });

      if (error) {
        triggerHaptic([30, 60, 30]);
        setIsShaking(true);
        setTimeout(() => setIsShaking(false), 500);
        setErrorMsg(error.message || 'Error al actualizar la contraseña. El enlace puede haber expirado.');
      } else {
        triggerHaptic([20, 40]);
        setSuccess(true);
      }
    } catch {
      triggerHaptic([30, 60, 30]);
      setIsShaking(true);
      setTimeout(() => setIsShaking(false), 500);
      setErrorMsg('Ocurrió un error inesperado al restablecer la contraseña.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#08080A] flex flex-col items-center justify-center p-4 sm:p-6 relative selection:bg-[#C8A04A] selection:text-black">
      {/* Luz ambiental sutil */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[400px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(200,160,74,0.12),transparent_75%)]" />
      </div>

      <div className="w-full max-w-[440px] relative z-10 py-6">
        {/* Encabezado Corporativo */}
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="text-center mb-8"
        >
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#141418] border border-white/10 mb-4 text-[#C8A04A] shadow-[0_12px_28px_rgba(0,0,0,0.6)]">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl text-white tracking-[0.14em] uppercase font-light">
            EIP & ASSOCIATES
          </h1>
          <div className="inline-flex items-center gap-2 mt-3 px-3.5 py-1 rounded-full bg-[#C8A04A]/10 border border-[#C8A04A]/25">
            <span className="text-[10px] uppercase tracking-[0.25em] text-[#C8A04A] font-semibold">
              Restablecimiento de Contraseña
            </span>
          </div>
        </motion.div>

        {/* Tarjeta Liquid Glass */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className={`luxury-glass-card p-8 sm:p-9 ${
            isShaking ? 'animate-haptic-shake' : ''
          }`}
        >
          {verifyingSession ? (
            <div className="py-12 text-center space-y-4">
              <Loader2 className="w-8 h-8 text-[#C8A04A] animate-spin mx-auto" />
              <p className="text-xs uppercase tracking-widest text-white/60 font-medium">
                Verificando enlace de seguridad...
              </p>
            </div>
          ) : success ? (
            <div className="py-4 text-center space-y-5">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h3 className="font-serif text-2xl text-white">Contraseña Actualizada</h3>
                <p className="text-xs text-white/70 leading-relaxed">
                  Tu nueva clave ha sido establecida exitosamente. Ya puedes iniciar sesión con tus credenciales actualizadas.
                </p>
              </div>
              <button
                onClick={() => {
                  triggerHaptic(15);
                  router.push('/portal-acceso');
                }}
                className="w-full h-12 luxury-btn-gold text-xs uppercase tracking-widest cursor-pointer"
              >
                Volver al Acceso Privado
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="space-y-1.5">
                <h2 className="text-base font-medium text-white tracking-wide">
                  Establecer Nueva Contraseña
                </h2>
                <p className="text-xs text-white/50 leading-relaxed">
                  Ingresa tu nueva clave de acceso privado (mínimo 8 caracteres).
                </p>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-5">
                <div>
                  <label className="block text-xs font-medium text-white/70 mb-2">
                    Nueva Contraseña
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-white/30">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full luxury-input h-12 pl-11 pr-11 text-sm placeholder-white/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-4 flex items-center text-white/40 hover:text-white/80 transition-colors"
                      tabIndex={-1}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-white/70 mb-2">
                    Confirmar Contraseña
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-white/30">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full luxury-input h-12 pl-11 pr-4 text-sm placeholder-white/20"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 luxury-btn-gold text-xs uppercase tracking-widest disabled:opacity-50 cursor-pointer"
                >
                  {loading ? (
                    <span className="flex items-center justify-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Guardando...</span>
                    </span>
                  ) : (
                    <span>Guardar Nueva Contraseña</span>
                  )}
                </button>
              </div>

              <div className="text-center pt-2">
                <Link
                  href="/portal-acceso"
                  className="inline-flex items-center gap-1.5 text-xs text-white/40 hover:text-[#C8A04A] transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Volver al acceso privado</span>
                </Link>
              </div>
            </form>
          )}
        </motion.div>

        {/* Pie de página discreto */}
        <p className="text-center text-[11px] text-white/30 mt-8 tracking-wider">
          EIP & Associates &bull; Canal de Administración Privado
        </p>
      </div>
    </div>
  );
}
