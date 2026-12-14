import React, { useState, useEffect } from 'react';
import {
  Download,
  Cloud,
  CheckCircle2,
  RefreshCw,
  Monitor,
  ExternalLink,
  Info,
  X,
  AlertCircle,
} from 'lucide-react';
import { db, CloudSyncStatus } from '../services/storage';

export const PwaInstallButton: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isInIframe, setIsInIframe] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>('syncing');
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [showInstallModal, setShowInstallModal] = useState(false);

  useEffect(() => {
    // Detect if inside an iframe (e.g. AI Studio preview)
    const inIframe = window.self !== window.top;
    setIsInIframe(inIframe);

    // Check if running in standalone mode (already installed PWA)
    const checkStandalone = () => {
      const isRunningStandalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as any).standalone === true ||
        document.referrer.includes('android-app://');
      setIsStandalone(isRunningStandalone);
    };

    checkStandalone();

    // Capture PWA install prompt (only fires outside iframe)
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
    });

    // Cloud sync status listener
    const current = db.getCloudSyncStatus();
    setCloudStatus(current.status);
    setLastSync(current.lastSync);

    const unsub = db.subscribe('cloud_status', (data: any) => {
      if (data?.status) setCloudStatus(data.status);
      if (data?.lastSync) setLastSync(data.lastSync);
    });

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      unsub();
    };
  }, []);

  const handleInstallClick = async () => {
    if (isInIframe) {
      setShowInstallModal(true);
      return;
    }

    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } else {
      setShowInstallModal(true);
    }
  };

  const handleOpenInNewTab = () => {
    window.open(window.location.href, '_blank');
  };

  return (
    <>
      <div className="flex items-center gap-2">
        {/* Cloud Persistence Badge */}
        <div
          title={
            cloudStatus === 'synced'
              ? `Base de Dados na Nuvem Conectada (${lastSync ? lastSync.toLocaleTimeString('pt-AO') : 'Recente'})`
              : cloudStatus === 'syncing'
              ? 'Sincronizando com Firestore...'
              : 'Modo Offline: Dados guardados no navegador'
          }
          className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#26333F] bg-[#111A22] text-xs font-mono"
        >
          {cloudStatus === 'synced' ? (
            <>
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <Cloud className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-300 font-sans font-semibold text-[11px]">Nuvem Ativa</span>
            </>
          ) : cloudStatus === 'syncing' ? (
            <>
              <RefreshCw className="h-3 w-3 text-amber-400 animate-spin" />
              <span className="text-amber-300 font-sans font-semibold text-[11px]">A Gravar...</span>
            </>
          ) : (
            <>
              <Cloud className="h-3 w-3 text-slate-400" />
              <span className="text-slate-300 font-sans text-[11px]">Offline / Cache</span>
            </>
          )}
        </div>

        {/* PWA Install / Standalone Button */}
        {isStandalone ? (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-emerald-900/60 bg-emerald-950/40 text-emerald-300 text-xs font-medium">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span className="hidden xl:inline text-[11px]">App Instalada</span>
          </div>
        ) : (
          <button
            onClick={handleInstallClick}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 px-3 py-1.5 text-xs font-semibold transition hover:border-emerald-400/60 shadow-sm"
            title="Instalar o NEXXUS no computador com ícone no ambiente de trabalho"
          >
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            <span>Instalar no PC</span>
          </button>
        )}
      </div>

      {/* Modal / Popover */}
      {showInstallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="relative w-full max-w-lg rounded-2xl border border-[#2B3A4A] bg-[#121B24] p-6 shadow-2xl space-y-4">
            <button
              onClick={() => setShowInstallModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white transition"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shrink-0">
                <Monitor className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">Instalar o NEXXUS no Computador</h3>
                <p className="text-xs text-slate-400">Aplicação Desktop Standalone com Ícone no Ambiente de Trabalho</p>
              </div>
            </div>

            {isInIframe ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200 space-y-2">
                  <div className="flex items-center gap-2 font-semibold text-amber-300">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>Passo Obrigatório do Navegador: Abrir em Nova Aba</span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    Você está a visualizar o NEXXUS dentro da moldura de desenvolvimento (iframe) do Google AI Studio. 
                    Por motivos de segurança do Windows e do Chrome/Edge, <strong>os navegadores proíbem a instalação de aplicações a partir de um iframe</strong>.
                  </p>
                </div>

                <div className="rounded-xl border border-[#22303E] bg-[#0B131B] p-4 text-xs space-y-3">
                  <p className="font-semibold text-white">Siga estes 2 passos simples:</p>
                  <div className="flex items-start gap-2 text-slate-300">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-[11px]">1</span>
                    <span>Clique no botão abaixo para <strong>abrir o NEXXUS na sua própria aba</strong>.</span>
                  </div>
                  <div className="flex items-start gap-2 text-slate-300">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-[11px]">2</span>
                    <span>Na nova aba, clique no botão <strong>"Instalar no PC"</strong> (ou no ícone do computador com seta na barra de endereços do Chrome/Edge) e confirme a instalação!</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
                  <button
                    onClick={handleOpenInNewTab}
                    className="w-full sm:flex-1 flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 px-4 text-xs transition shadow-lg shadow-emerald-950"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>Abrir em Nova Aba para Instalar Agora</span>
                  </button>
                  <button
                    onClick={() => setShowInstallModal(false)}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-[#22303E] bg-[#15202B] text-slate-300 hover:text-white text-xs transition"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#22303E] bg-[#0B131B] p-4 text-xs text-slate-300 space-y-2.5">
                  <p className="font-semibold text-white flex items-center gap-1.5">
                    <Info className="h-4 w-4 text-[#E2711D]" /> Como instalar no seu navegador:
                  </p>
                  <ol className="list-decimal list-inside space-y-2 text-slate-300">
                    <li>
                      <strong className="text-white">Chrome / Edge</strong>: No topo direito da barra de endereços (junto à estrela de favoritos), clique no ícone de <strong className="text-emerald-400">Instalar Aplicação</strong> (um computador com uma seta para baixo).
                    </li>
                    <li>
                      Em alternativa, clique no menu dos <strong>3 pontinhos</strong> do navegador &rarr; <em>"Guardar e partilhar"</em> ou <em>"Aplicações"</em> &rarr; <strong>"Instalar NEXXUS"</strong>.
                    </li>
                    <li>
                      O Windows/Mac criará um atalho no seu <strong>Ambiente de Trabalho</strong> que abre o sistema numa janela própria de software independente.
                    </li>
                  </ol>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#22303E]">
                  <div className="flex items-center gap-2 text-[11px] text-slate-400 font-mono">
                    <Cloud className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Base de Dados na Nuvem Conectada</span>
                  </div>
                  <button
                    onClick={() => setShowInstallModal(false)}
                    className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition"
                  >
                    Entendido
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
