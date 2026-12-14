import React, { useState, useEffect } from 'react';
import {
  Shield,
  Truck,
  ArrowRight,
  UserCheck,
  Lock,
  User,
  Radio,
  CheckCircle2,
  Cloud,
  Key,
  RotateCcw,
  Users,
  AlertCircle,
  Sparkles,
  ShieldAlert,
} from 'lucide-react';
import { NexxusUser } from '../types';
import { employeeService, ROOT_DIRECTOR_GENERAL } from '../services/employeeService';
import { Search } from 'lucide-react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, signInWithGoogle, logOutFirebase } from '../lib/firebase';

interface LoginScreenProps {
  onLogin: (user: NexxusUser) => void;
  onOpenPublicTracking?: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin, onOpenPublicTracking }) => {
  const [employees, setEmployees] = useState<NexxusUser[]>(() => employeeService.getAll());
  const [employeeNumberInput, setEmployeeNumberInput] = useState<string>(
    () => employeeService.getAll()[0]?.employeeNumber || 'NX-001'
  );
  const [password, setPassword] = useState('123456');
  const [resolvedUser, setResolvedUser] = useState<NexxusUser | null>(
    () => employeeService.getAll()[0] || ROOT_DIRECTOR_GENERAL
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Forced First Login Password Change State
  const [pendingFirstLoginUser, setPendingFirstLoginUser] = useState<NexxusUser | null>(null);
  const [firstLoginNewPin, setFirstLoginNewPin] = useState('');
  const [firstLoginConfirmPin, setFirstLoginConfirmPin] = useState('');
  const [firstLoginError, setFirstLoginError] = useState<string | null>(null);
  const [firstLoginSaving, setFirstLoginSaving] = useState(false);

  // Firebase Google Cloud Sync State
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleMsg, setGoogleMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      if (u) setGoogleMsg(null);
    });
    return () => unsub();
  }, []);

  const handleGoogleConnect = async () => {
    setGoogleBusy(true);
    setGoogleMsg(null);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      setGoogleMsg(err?.message || 'Não foi possível ligar a Conta Google.');
    } finally {
      setGoogleBusy(false);
    }
  };

  // Sync state
  const refreshList = () => {
    const list = employeeService.getAll().filter((u) => u.hasSystemAccess !== false);
    setEmployees(list);
    const matched =
      employeeService.getByEmployeeNumber(employeeNumberInput) ||
      list[0] ||
      ROOT_DIRECTOR_GENERAL;
    setResolvedUser(matched);
  };

  useEffect(() => {
    refreshList();
  }, []);

  const handleSelectPreset = (user: NexxusUser) => {
    setEmployeeNumberInput(user.employeeNumber || '');
    setResolvedUser(user);
    setPassword(user.pin || '123456');
    setErrorMsg(null);
  };

  const handleEmployeeNumberChange = (val: string) => {
    setEmployeeNumberInput(val);
    setErrorMsg(null);
    const found = employeeService.getByEmployeeNumber(val);
    if (found) {
      setResolvedUser(found);
    } else {
      setResolvedUser(null);
    }
  };

  const handleResetToFounder = () => {
    const updated = employeeService.resetToFounderMode();
    setEmployees(updated);
    setEmployeeNumberInput('NX-001');
    setResolvedUser(updated[0]);
    setPassword(updated[0].pin || '123456');
    setErrorMsg(null);
  };

  const handleLoadDemo = () => {
    const updated = employeeService.loadDemoPreset();
    setEmployees(updated);
    setEmployeeNumberInput('NX-001');
    setResolvedUser(updated[0]);
    setPassword(updated[0].pin || '123456');
    setErrorMsg(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    setTimeout(() => {
      try {
        const { user, mustChangePassword } = employeeService.authenticate(employeeNumberInput, password);
        if (mustChangePassword) {
          // Bloqueio mandatário: O colaborador tem de alterar a palavra-passe no 1º login
          setPendingFirstLoginUser(user);
          setFirstLoginNewPin('');
          setFirstLoginConfirmPin('');
          setFirstLoginError(null);
        } else {
          onLogin(user);
        }
      } catch (err: any) {
        setErrorMsg(err.message || 'Falha na autenticação. Verifique o ID e a palavra-passe.');
      } finally {
        setIsSubmitting(false);
      }
    }, 350);
  };

  const handleCompleteFirstLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingFirstLoginUser) return;
    setFirstLoginError(null);

    if (firstLoginNewPin.length < 4) {
      setFirstLoginError('A nova palavra-passe deve conter pelo menos 4 caracteres.');
      return;
    }
    if (firstLoginNewPin === '123456') {
      setFirstLoginError('A nova palavra-passe não pode ser o PIN inicial padrão (123456). Escolha uma senha segura.');
      return;
    }
    if (firstLoginNewPin !== firstLoginConfirmPin) {
      setFirstLoginError('As palavras-passe introduzidas não coincidem.');
      return;
    }

    setFirstLoginSaving(true);
    setTimeout(() => {
      try {
        const updated = employeeService.completeFirstPasswordChange(
          pendingFirstLoginUser.id,
          firstLoginNewPin
        );
        setPendingFirstLoginUser(null);
        onLogin(updated);
      } catch (err: any) {
        setFirstLoginError(err.message || 'Erro ao alterar a palavra-passe.');
      } finally {
        setFirstLoginSaving(false);
      }
    }, 400);
  };

  const isFounderMode = employees.length === 1 && employees[0].role === 'diretor_geral';

  return (
    <div className="min-h-screen bg-[#0B0D10] text-[#E2E8F0] flex flex-col justify-center items-center p-4 relative overflow-hidden font-sans select-none">
      {/* Background Precision Ambient Grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#14171F_1px,transparent_1px),linear-gradient(to_bottom,#14171F_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-40 pointer-events-none" />

      {/* Main Login Container */}
      <div className="w-full max-w-xl relative z-10 space-y-5 animate-in fade-in zoom-in-95 duration-300">
        
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center relative">
            <div className="relative flex h-14 w-14 items-center justify-center rounded-xl bg-[#14171E] border border-[#262D3B] shadow-2xl shadow-black group">
              <span className="absolute -top-1 -right-1 flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 border-2 border-[#0B0D10]"></span>
              </span>
              <div className="relative flex flex-col items-center justify-center">
                <Truck className="h-7 w-7 text-amber-400 transform -scale-x-100" />
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-center gap-2 text-xs font-mono text-slate-400 tracking-wider mb-1">
              <span>NEXXUS</span>
              <span>·</span>
              <span className="text-amber-400 font-bold">LOGÍSTICA &amp; FROTAS ANGOLA</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white font-mono">
              NEXXUS<span className="text-amber-500">·</span>ENTERPRISE
            </h1>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Autenticação corporativa por Número de Funcionário (ID de Acesso) e Palavra-passe Pessoal
            </p>
          </div>
        </div>

        {/* Founder Mode Banner if only Director General is active */}
        {isFounderMode && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-950/20 p-3.5 text-xs flex items-start gap-3 text-amber-200">
            <Sparkles className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="flex items-center justify-between">
                <strong className="text-amber-300 font-bold uppercase tracking-wider text-[11px] font-mono">
                  Modo Fundador Inicial Ativo
                </strong>
                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px] font-bold">
                  1 Colaborador
                </span>
              </div>
              <p className="text-slate-300 mt-1 text-[11.5px] leading-relaxed">
                Apenas o <strong>Director Geral ({ROOT_DIRECTOR_GENERAL.name} · {ROOT_DIRECTOR_GENERAL.employeeNumber})</strong> está ativo. Aceda com o ID para admitir e credenciar a equipa de Recursos Humanos (RH).
              </p>
            </div>
          </div>
        )}

        {/* Login Form Card */}
        <div className="rounded-xl border border-[#222731] bg-[#12151B] p-6 sm:p-7 shadow-2xl space-y-5">
          <div className="flex items-center justify-between border-b border-[#1E232B] pb-3">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2 font-mono">
                <UserCheck className="h-4 w-4 text-amber-400" />
                <span>Credenciais de Acesso</span>
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Não é necessário e-mail corporativo. Utilize o seu ID único.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {isFounderMode ? (
                <button
                  type="button"
                  onClick={handleLoadDemo}
                  title="Carregar equipa completa pré-configurada para demonstração"
                  className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-300 bg-[#1A1E27] hover:bg-[#222834] border border-[#2A313E] px-2 py-1 rounded cursor-pointer transition"
                >
                  <Users className="h-3 w-3" /> Demo Staff
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleResetToFounder}
                  title="Reiniciar para apenas 1 colaborador (Diretor Geral)"
                  className="inline-flex items-center gap-1 text-[10px] font-mono text-amber-300 bg-[#1A1E27] hover:bg-[#222834] border border-[#2A313E] px-2 py-1 rounded cursor-pointer transition"
                >
                  <RotateCcw className="h-3 w-3" /> Modo Fundador (1)
                </button>
              )}
            </div>
          </div>

          {/* Quick Collaborator Selector Chips */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-slate-300">
                Colaboradores Ativos ({employees.length}):
              </label>
              <span className="text-[10px] text-slate-400 font-mono">
                Clique para selecionar ID
              </span>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1.5 pt-0.5">
              {employees.map((u) => {
                const isSelected = resolvedUser?.id === u.id || employeeNumberInput.toUpperCase() === u.employeeNumber?.toUpperCase();
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleSelectPreset(u)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left transition shrink-0 cursor-pointer ${
                      isSelected
                        ? 'border-amber-500 bg-[#1C1A14] text-white shadow-sm ring-1 ring-amber-500/50'
                        : 'border-[#222731] bg-[#151921] text-slate-300 hover:bg-[#1B202A] hover:border-slate-600'
                    }`}
                  >
                    <div
                      className="h-6 w-6 rounded flex items-center justify-center font-mono font-bold text-[9px] bg-[#1E232E] text-amber-400 border border-[#2D3544]"
                    >
                      {u.avatarInitials}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold truncate">{u.name.split(' ')[0]}</p>
                      <span className="text-[9.5px] font-mono text-slate-400">{u.employeeNumber}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4 pt-1">
            {errorMsg && (
              <div className="rounded-lg border border-rose-500/50 bg-rose-950/30 p-3 text-xs text-rose-300 flex items-start gap-2 animate-in fade-in">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                <span className="leading-snug">{errorMsg}</span>
              </div>
            )}

            {/* Ponto 1: Número de Funcionário / ID */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Key className="h-3.5 w-3.5 text-amber-400" />
                  <span>1º Ponto: Número de Funcionário (ID de Acesso):</span>
                </label>
                <span className="text-[10px] text-amber-400 font-mono font-semibold">
                  Ex: NX-001, RH-001, MOT-001
                </span>
              </div>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={employeeNumberInput}
                  onChange={(e) => handleEmployeeNumberChange(e.target.value)}
                  placeholder="Introduza o seu ID (ex: NX-001 ou RH-001)"
                  className="w-full rounded-lg border border-[#262D3B] bg-[#0E1116] pl-4 pr-24 py-2.5 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 font-mono font-bold tracking-wider uppercase"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-400 uppercase bg-[#181C24] px-2 py-0.5 rounded border border-[#222731]">
                  1º Ponto de Acesso
                </span>
              </div>
            </div>

            {/* Ponto 2: Código Único / Palavra-passe Pessoal */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-amber-400" />
                  <span>2º Ponto: Código Único / Palavra-passe Individual:</span>
                </label>
                <span className="text-[10px] text-slate-500 font-mono">Emitido pelo Gabinete de RH</span>
              </div>
              <div className="relative">
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrorMsg(null);
                  }}
                  placeholder="Introduza o Código Único ou Palavra-passe"
                  className="w-full rounded-lg border border-[#262D3B] bg-[#0E1116] px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none font-mono tracking-widest"
                />
              </div>
            </div>

            {/* Resolved User Profile Callout */}
            {resolvedUser ? (
              resolvedUser.hasSystemAccess === false ? (
                <div className="rounded-lg p-3 border border-rose-500/50 bg-rose-950/20 text-xs font-sans space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="h-4 w-4 text-rose-400" />
                      <span className="font-bold text-white text-xs">{resolvedUser.name}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-black/50 border border-rose-700 text-rose-300">
                        {resolvedUser.employeeNumber}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-rose-400 uppercase">Apenas Registo RH</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    🚫 <strong>Sem Permissão de Acesso ao Sistema:</strong> Este colaborador está cadastrado exclusivamente para arquivo de pessoal, medicina no trabalho e folha salarial. Não possui credenciais de login. Contacte os Recursos Humanos caso necessite de autorização.
                  </p>
                </div>
              ) : (
                <div
                  className="rounded-lg p-3 border border-[#262D3B] bg-[#161921] text-xs font-sans space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <User className="h-3.5 w-3.5 text-amber-400" />
                      <span className="font-bold text-white text-xs">{resolvedUser.name}</span>
                      <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-black/50 border border-slate-700 text-amber-300">
                        {resolvedUser.employeeNumber}
                      </span>
                    </div>
                    <span className="text-[10.5px] font-mono font-semibold text-slate-300">{resolvedUser.roleTitle}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-300">
                    {resolvedUser.role === 'rh' && (
                      <span>
                        🔒 <strong>Recursos Humanos:</strong> Acesso estrito e exclusivo ao <strong>Módulo 12 (RH &amp; Pessoal)</strong> para registo de motoristas, assiduidade e folha salarial IRT.
                      </span>
                    )}
                    {resolvedUser.role === 'motorista' && (
                      <span>
                        🔒 <strong>Motorista:</strong> Acesso exclusivo à <strong>App do Motorista de Pesados</strong>. Todos os restantes módulos corporativos estão protegidos.
                      </span>
                    )}
                    {resolvedUser.role === 'comercial' && (
                      <span>
                        🔒 <strong>Comercial:</strong> Acesso a Cotações, Propostas e Faturação Eletrónica AGT.
                      </span>
                    )}
                    {resolvedUser.role === 'operacoes' && (
                      <span>
                        🔒 <strong>Operações:</strong> Acesso a planeamento de rotas, despacho, frota, telemetria GPS e oficinas.
                      </span>
                    )}
                    {resolvedUser.role === 'chefe_oficina' && (
                      <span>
                        🔒 <strong>Oficina CMMS:</strong> Acesso a manutenções preventivas, mecânica de pesados, pneus e checklists.
                      </span>
                    )}
                    {resolvedUser.role === 'diretor_geral' && (
                      <span>
                        👑 <strong>Direção Geral:</strong> Autoridade soberana em todos os módulos, torre de controlo e credenciação de RH.
                      </span>
                    )}
                  </p>
                </div>
              )
            ) : (
              <div className="rounded-lg p-2.5 border border-[#262D3B] bg-[#14171E] text-[11px] text-slate-400 font-mono">
                ID não identificado na base local. Introduza um ID válido (ex: NX-001).
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting || !resolvedUser}
              className="w-full flex items-center justify-center gap-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-mono font-bold py-3 px-4 text-xs transition duration-200 shadow-lg shadow-amber-500/20 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <span className="animate-spin h-4 w-4 border-2 border-slate-950 border-t-transparent rounded-full" />
                  <span>Validando credenciais...</span>
                </>
              ) : (
                <>
                  <span>
                    ENTRAR COMO {resolvedUser?.name.split(' ')[0].toUpperCase() || 'COLABORADOR'} &rarr; {resolvedUser?.scopeLabel}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>

            {/* Public Tracking Link */}
            {onOpenPublicTracking && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onOpenPublicTracking}
                  className="w-full flex items-center justify-center gap-2 rounded-lg border border-[#262D3B] bg-[#14171E] hover:bg-[#1B202A] text-slate-300 hover:text-white font-mono font-bold py-2.5 px-4 text-xs transition duration-200 cursor-pointer shadow-sm"
                >
                  <Search className="h-3.5 w-3.5 text-amber-400" />
                  <span>Rastrear Carga com Código de Envio (Portal Público)</span>
                </button>
              </div>
            )}
          </form>

          {/* Ligação Nuvem Google (Opcional / Recomendada para Cloud Firestore & WMS) */}
          <div className="rounded-lg border border-[#1E2734] bg-[#0F141C] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <Cloud
                className={`h-4 w-4 shrink-0 ${
                  firebaseUser ? 'text-emerald-400' : 'text-cyan-400'
                }`}
              />
              <div className="min-w-0">
                <p className="font-semibold text-slate-200 truncate">
                  {firebaseUser
                    ? `Nuvem Google ligada: ${firebaseUser.email || firebaseUser.displayName || 'Sessão Activa'}`
                    : 'Sincronização Cloud Firestore & Módulo WMS'}
                </p>
                <p className="text-[10.5px] text-slate-400 truncate">
                  {googleMsg
                    ? googleMsg
                    : firebaseUser
                    ? 'Sincronização multi-dispositivo e pedidos de compra activos.'
                    : 'Ligue a Conta Google uma vez para persistência em nuvem em todo o ERP.'}
                </p>
              </div>
            </div>
            {firebaseUser ? (
              <button
                type="button"
                onClick={() => logOutFirebase().catch(() => {})}
                className="shrink-0 rounded-md border border-[#283444] bg-[#161E29] hover:bg-[#1E2938] px-2.5 py-1 text-[11px] font-mono text-slate-300 transition cursor-pointer"
              >
                Trocar Google
              </button>
            ) : (
              <button
                type="button"
                disabled={googleBusy}
                onClick={handleGoogleConnect}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 px-3 py-1.5 text-[11px] font-mono font-bold text-cyan-300 transition cursor-pointer disabled:opacity-50"
              >
                <Cloud className="h-3.5 w-3.5" />
                <span>{googleBusy ? 'A ligar...' : 'Ligar Google Cloud'}</span>
              </button>
            )}
          </div>

          {/* Footer Security Badges */}
          <div className="pt-3 border-t border-[#1E232B] flex flex-wrap items-center justify-between gap-3 text-[10.5px] text-slate-400 font-mono">
            <div className="flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-emerald-400" />
              <span>AGT Decreto 71/25 &amp; DE 683/25</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-amber-400 animate-pulse" />
              <span>Rede Rodoviária Angola (EN-100/EN-230)</span>
            </div>
          </div>
        </div>

      </div>

      {/* MODAL: ALTERAÇÃO OBRIGATÓRIA DE PALAVRA-PASSE NO PRIMEIRO LOGIN */}
      {pendingFirstLoginUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-500/50 bg-[#101720] p-6 shadow-2xl space-y-4 font-sans text-xs text-slate-200 animate-in fade-in zoom-in-95">
            
            <div className="flex items-start gap-3 border-b border-[#26333F] pb-4">
              <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 shrink-0">
                <Lock className="h-6 w-6" />
              </div>
              <div>
                <span className="text-[10px] font-mono font-bold text-amber-400 uppercase tracking-widest block">
                  Conformidade de Segurança · Primeiro Acesso
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">
                  Alteração Obrigatória de Palavra-passe
                </h3>
                <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                  Bem-vindo à NEXXUS, <strong>{pendingFirstLoginUser.name}</strong> ({pendingFirstLoginUser.employeeNumber}). Por motivos de auditoria interna, deve definir a sua nova senha pessoal antes de prosseguir.
                </p>
              </div>
            </div>

            {/* Aviso de Segurança */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3 space-y-1 text-[11px]">
              <div className="flex items-center gap-1.5 text-amber-300 font-bold">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>Requisitos da Nova Palavra-passe:</span>
              </div>
              <ul className="list-disc list-inside text-slate-300 text-[10.5px] space-y-0.5 pl-1">
                <li>Diferente do PIN provisório inicial (<code className="font-mono text-amber-300">123456</code>).</li>
                <li>Conter no mínimo 4 caracteres (recomendado 6+).</li>
                <li>Uso estritamente pessoal e intransmissível.</li>
              </ul>
            </div>

            {firstLoginError && (
              <div className="rounded-lg bg-rose-950/50 border border-rose-500/40 p-2.5 text-rose-300 text-[11px] flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
                <span>{firstLoginError}</span>
              </div>
            )}

            <form onSubmit={handleCompleteFirstLogin} className="space-y-3.5 pt-1">
              <div>
                <label className="text-slate-300 block mb-1 font-bold text-[11px]">
                  Nova Palavra-passe Pessoal:
                </label>
                <input
                  type="password"
                  value={firstLoginNewPin}
                  onChange={(e) => setFirstLoginNewPin(e.target.value)}
                  placeholder="Introduza a sua nova palavra-passe..."
                  className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2.5 text-white text-xs font-mono placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  autoFocus
                  required
                />
              </div>

              <div>
                <label className="text-slate-300 block mb-1 font-bold text-[11px]">
                  Confirmar Nova Palavra-passe:
                </label>
                <input
                  type="password"
                  value={firstLoginConfirmPin}
                  onChange={(e) => setFirstLoginConfirmPin(e.target.value)}
                  placeholder="Repita a nova palavra-passe..."
                  className="w-full rounded-lg bg-[#182430] border border-[#26333F] p-2.5 text-white text-xs font-mono placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  required
                />
              </div>

              <div className="flex gap-2 pt-3 border-t border-[#26333F]">
                <button
                  type="button"
                  onClick={() => {
                    setPendingFirstLoginUser(null);
                    setErrorMsg(null);
                  }}
                  className="flex-1 py-2 rounded-lg bg-[#182430] hover:bg-[#202E3D] text-slate-300 font-medium transition cursor-pointer"
                >
                  Voltar ao Login
                </button>
                <button
                  type="submit"
                  disabled={firstLoginSaving}
                  className="flex-1 py-2 rounded-lg bg-gradient-to-r from-amber-600 to-emerald-600 hover:from-amber-500 hover:to-emerald-500 text-white font-bold transition flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950 cursor-pointer disabled:opacity-50"
                >
                  {firstLoginSaving ? (
                    <span>A guardar...</span>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Ativar Conta &amp; Entrar</span>
                    </>
                  )}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}
    </div>
  );
};
