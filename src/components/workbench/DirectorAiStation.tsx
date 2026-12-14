/**
 * NEXXUS Director AI Station
 * Console Executivo de IA e Orquestrador Soberano para Diretores Gerais
 * Permite intervenção em tempo real, gestão de diretrizes vivas, comandos estruturados e rollback de ações
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ShieldAlert,
  Bot,
  Terminal,
  Send,
  Sparkles,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Play,
  Pause,
  Plus,
  Trash2,
  Lock,
  Unlock,
  Wrench,
  Users,
  Radio,
  Clock,
  ChevronRight,
  RefreshCw,
  Sliders,
  History,
  Info,
  Layers,
  Fuel,
  FileCheck,
  Check,
  Cpu,
  Server,
  HardDrive,
  Database,
  Search,
  MessageSquare,
  Copy,
  CheckCheck,
  CornerDownLeft,
  Zap,
  ArrowUpRight,
  ShieldCheck,
  Activity,
  DollarSign,
  Percent,
  TrendingUp,
  Building2,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  Headphones,
  Square,
} from 'lucide-react';
import {
  AiActionLog,
  DirectorRule,
  DirectorRuleCategory,
  NexxusUser,
  Vehicle,
} from '../../types';
import { directorAiService, AiEngineConfig } from '../../services/directorAiService';
import { billingService, PricingConfig, OperationalModalitiesConfig } from '../../services/billingService';
import { db } from '../../services/storage';
import { voiceService, VoiceState } from '../../services/voiceService';
import {
  correlatedDataService,
  CorrelatedRecord,
  TableCatalogMeta,
} from '../../services/correlatedDataService';

interface DirectorAiStationProps {
  currentUser?: NexxusUser | null;
}

interface ChatMessage {
  id: string;
  sender: 'director' | 'ai';
  text: string;
  timestamp: string;
  actionExecuted?: boolean;
  data?: any;
}

export const DirectorAiStation: React.FC<DirectorAiStationProps> = ({ currentUser }) => {
  const [activeTab, setActiveTab] = useState<'terminal' | 'rules' | 'snapshot' | 'audit' | 'engine'>('terminal');

  // Estado da IA
  const [rules, setRules] = useState<DirectorRule[]>(() => directorAiService.getRules());
  const [actionLogs, setActionLogs] = useState<AiActionLog[]>(() => directorAiService.getActionLogs());
  const [isAutonomous, setIsAutonomous] = useState<boolean>(() => directorAiService.isAutonomous());
  const [engineConfig, setEngineConfig] = useState<AiEngineConfig>(() => directorAiService.getEngineConfig());
  const [snapshot, setSnapshot] = useState<any>(null);
  const [isScanning, setIsScanning] = useState<boolean>(false);

  // Estado da chave Gemini em nuvem e diagnóstico real de quota/conexão
  const [cloudHealth, setCloudHealth] = useState<{
    configured: boolean;
    keySource?: string;
    liveApiStatus?: 'connected' | 'quota_exceeded' | 'invalid_key' | 'not_configured';
    apiErrorMessage?: string | null;
  } | null>(null);
  const [isCheckingCloud, setIsCheckingCloud] = useState<boolean>(false);

  const checkCloudHealth = async () => {
    setIsCheckingCloud(true);
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        const data = await res.json();
        setCloudHealth({
          configured: !!data.geminiConfigured,
          keySource: data.keySource,
          liveApiStatus: data.liveApiStatus,
          apiErrorMessage: data.apiErrorMessage,
        });
      }
    } catch {
      setCloudHealth({ configured: false, liveApiStatus: 'not_configured' });
    } finally {
      setIsCheckingCloud(false);
    }
  };

  // Chat / Terminal de Comandos
  const [commandInput, setCommandInput] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Estado de Voz e Áudio do Copiloto (TTS e Reconhecimento de Fala STT)
  const [voiceState, setVoiceState] = useState<VoiceState>(() => voiceService.getState());
  const [isListeningMic, setIsListeningMic] = useState<boolean>(false);

  useEffect(() => {
    const unsubVoice = voiceService.subscribe((vState) => {
      setVoiceState(vState);
    });
    return () => {
      unsubVoice();
      voiceService.stop();
      voiceService.stopListening();
    };
  }, []);

  const handleToggleSpeak = (msgId: string, text: string) => {
    if (voiceState.isSpeaking && voiceState.currentSpeakingId === msgId) {
      voiceService.stop();
    } else {
      voiceService.speak(text, msgId);
    }
  };

  const handleToggleAutoSpeak = () => {
    voiceService.setAutoSpeak(!voiceState.autoSpeakEnabled);
  };

  // Estados e Funções de Personalização da Voz (Masculina, Tranquila, Amigável)
  const [showVoiceSettings, setShowVoiceSettings] = useState<boolean>(false);

  const handleTestVoice = () => {
    voiceService.testVoice();
  };

  const handleSetVoiceRate = (rate: number) => {
    voiceService.setSpeechRate(rate);
  };

  const handleSetVoicePitch = (pitch: number) => {
    voiceService.setSpeechPitch(pitch);
  };

  const handleSelectVoiceURI = (uri: string) => {
    voiceService.setSelectedVoice(uri);
  };

  const handleToggleVoiceInput = () => {
    if (isListeningMic) {
      voiceService.stopListening();
      setIsListeningMic(false);
    } else {
      if (voiceState.isSpeaking) {
        voiceService.stop();
      }
      const started = voiceService.startListening({
        onResult: (transcript, isFinal) => {
          setCommandInput(transcript);
          if (isFinal) {
            setIsListeningMic(false);
          }
        },
        onError: () => {
          setIsListeningMic(false);
        },
        onEnd: () => {
          setIsListeningMic(false);
        },
      });
      if (started) {
        setIsListeningMic(true);
      }
    }
  };

  // Estado dinâmico de Tarifas & Modalidades controladas pelo Copiloto
  const [pricingConfig, setPricingConfig] = useState<PricingConfig>(() => billingService.getPricingConfig());
  const [modalitiesConfig, setModalitiesConfig] = useState<OperationalModalitiesConfig>(() => billingService.getModalitiesConfig());

  useEffect(() => {
    const unsub = billingService.subscribe(() => {
      setPricingConfig(billingService.getPricingConfig());
      setModalitiesConfig(billingService.getModalitiesConfig());
    });
    return unsub;
  }, []);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'init-msg',
      sender: 'ai',
      text: `👑 **NEXXUS Central AI (Orquestrador Soberano & Copiloto do Sistema) Ativo.**\n\nBem-vindo, Sr. Diretor. Como a IA Central do Sistema, estou conectado em tempo real aos 15 módulos operacionais do ERP e com capacidade total de diálogo interativo e intervenção direta:\n\n• **Diálogo Executivo:** Pode conversar comigo sobre o estado geral da empresa, rentabilidade, faturamento AGT, clientes estratégicos (Sonangol, Catoca) ou riscos operacionais.\n• **Alteração de Funções & Tarifas:** Posso alterar funções do sistema sob sua instrução (ex: *"Altera o preço base por km para 2.100 Kz"*, *"Ajusta o multiplicador de carga refrigerada para 1.45"* ou *"Reduz a jornada de condução para 8h"*).\n• **Supervisão Operacional:** Bloqueio e liberação de viaturas, abertura de OTs na oficina Baía de Viana, controlo de fadiga e segurança de contas do RH.\n\nToda intervenção é transacional e suporta reversão (Rollback) com 1 clique. Como posso apoiar a sua gestão hoje?`,
      timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const lastAiMessage = useMemo(() => {
    return [...messages].reverse().find((m) => m.sender === 'ai');
  }, [messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isProcessing]);

  const handleCopyMessage = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleClearChat = () => {
    if (confirm('Deseja reiniciar a conversa nesta sessão de trabalho?')) {
      setMessages([
        {
          id: `init-${Date.now()}`,
          sender: 'ai',
          text: `👑 **Gabinete de Decisão Pronto.**\n\nSr. Diretor, como posso apoiar a operação da NEXXUS neste momento? Pode pedir um resumo da frota, relatórios de fadiga, auditar acessos ou emitir ordens de intervenção direta.`,
          timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    }
  };

  // Estados para Tabelas Correlacionadas da BD e Cruzamento de Dados
  const [catalogTables, setCatalogTables] = useState<TableCatalogMeta[]>(() => correlatedDataService.getTablesCatalog());
  const [selectedCatalogTable, setSelectedCatalogTable] = useState<string>('portal_do_cliente__Facturas_Emitidas_&_Histórico');
  const [tableRecords, setTableRecords] = useState<CorrelatedRecord[]>([]);
  const [crossSearchTerm, setCrossSearchTerm] = useState<string>('');
  const [crossSearchResults, setCrossSearchResults] = useState<CorrelatedRecord[]>([]);
  const [isCrossSearching, setIsCrossSearching] = useState<boolean>(false);
  const [selectedDetailRecord, setSelectedDetailRecord] = useState<CorrelatedRecord | null>(null);

  // Modal / Formulário de Nova Diretriz
  const [showNewRuleModal, setShowNewRuleModal] = useState<boolean>(false);
  const [newRuleTitle, setNewRuleTitle] = useState<string>('');
  const [newRuleCategory, setNewRuleCategory] = useState<DirectorRuleCategory>('seguranca');
  const [newRulePrompt, setNewRulePrompt] = useState<string>('');
  const [newRuleAutoExecute, setNewRuleAutoExecute] = useState<boolean>(true);

  const loadCorrelatedRecords = async (tableName: string) => {
    const recs = await correlatedDataService.getRecords(tableName);
    setTableRecords(recs);
    setCatalogTables(correlatedDataService.getTablesCatalog());
  };

  const handleCrossSearch = async () => {
    if (!crossSearchTerm.trim()) {
      setCrossSearchResults([]);
      return;
    }
    setIsCrossSearching(true);
    try {
      const results = await correlatedDataService.crossReferenceSearch(crossSearchTerm);
      setCrossSearchResults(results);
    } finally {
      setIsCrossSearching(false);
    }
  };

  // Carregar dados e subscrição
  useEffect(() => {
    const unsub = directorAiService.subscribe(() => {
      setRules(directorAiService.getRules());
      setActionLogs(directorAiService.getActionLogs());
      setIsAutonomous(directorAiService.isAutonomous());
    });

    const unsubCorrelated = correlatedDataService.subscribe(() => {
      setCatalogTables(correlatedDataService.getTablesCatalog());
      if (selectedCatalogTable) {
        loadCorrelatedRecords(selectedCatalogTable);
      }
    });

    loadSnapshot();
    loadCorrelatedRecords(selectedCatalogTable);
    checkCloudHealth();

    return () => {
      unsub();
      unsubCorrelated();
    };
  }, []);

  useEffect(() => {
    if (selectedCatalogTable) {
      loadCorrelatedRecords(selectedCatalogTable);
    }
  }, [selectedCatalogTable]);

  const loadSnapshot = async () => {
    try {
      const snap = await directorAiService.getComprehensiveSnapshot();
      setSnapshot(snap);
    } catch (e) {
      console.warn('Error loading snapshot:', e);
    }
  };

  const handleUpdateEngine = (newCfg: Partial<AiEngineConfig>) => {
    const updated = { ...engineConfig, ...newCfg };
    setEngineConfig(updated);
    directorAiService.setEngineConfig(updated);
  };

  const handleSendCommand = async (cmdText?: string) => {
    const textToSend = (cmdText || commandInput).trim();
    if (!textToSend || isProcessing) return;

    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: 'director',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setCommandInput('');
    setIsProcessing(true);

    try {
      const historyForAi = messages.slice(-8).map((m) => ({
        role: (m.sender === 'director' ? 'user' : 'model') as 'user' | 'model',
        text: m.text,
        sender: m.sender,
      }));

      const response = await directorAiService.executeCommand(
        textToSend,
        currentUser?.name || 'Diretor Geral',
        historyForAi
      );

      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        sender: 'ai',
        text: response.text,
        timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
        actionExecuted: response.actionExecuted,
        data: response.data,
      };

      setMessages((prev) => [...prev, aiMsg]);
      await loadSnapshot();
      setPricingConfig(billingService.getPricingConfig());
      setModalitiesConfig(billingService.getModalitiesConfig());

      // Ativar fala por voz se o modo automático estiver ativo ou se o diretor solicitou áudio/fala
      const promptLower = textToSend.toLowerCase();
      const userAskedForAudio =
        promptLower.includes('fale') ||
        promptLower.includes('fala') ||
        promptLower.includes('áudio') ||
        promptLower.includes('audio') ||
        promptLower.includes('voz') ||
        promptLower.includes('leia') ||
        promptLower.includes('diga') ||
        promptLower.includes('ouvir') ||
        promptLower.includes('resumo falado');

      if (voiceState.autoSpeakEnabled || userAskedForAudio) {
        voiceService.speak(response.text, aiMsg.id);
      }
    } catch (err: any) {
      const errMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        sender: 'ai',
        text: `❌ Falha na execução do comando: ${err.message}`,
        timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleManualScan = async () => {
    setIsScanning(true);
    try {
      const res = await directorAiService.evaluateActiveRules();
      await loadSnapshot();
      const msg: ChatMessage = {
        id: `scan-${Date.now()}`,
        sender: 'ai',
        text: `🔍 **VARREDURA MANUAL DE DIRETRIZES CONCLUÍDA**\n• ${res.rulesChecked} diretrizes ativas verificadas em tempo real.\n• ${res.interventionsTriggered} intervenções automáticas disparadas no banco de dados.`,
        timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
        actionExecuted: res.interventionsTriggered > 0,
      };
      setMessages((prev) => [...prev, msg]);
    } finally {
      setIsScanning(false);
    }
  };

  const handleToggleAutonomous = () => {
    const next = !isAutonomous;
    directorAiService.setAutonomousMode(next);
  };

  const handleToggleRule = async (ruleId: string) => {
    await directorAiService.toggleRule(ruleId);
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (confirm('Tem a certeza que deseja remover esta diretriz operacional permanente?')) {
      await directorAiService.deleteRule(ruleId);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleTitle.trim() || !newRulePrompt.trim()) return;

    const newRule: DirectorRule = {
      id: `rule-${Date.now()}`,
      title: newRuleTitle.trim(),
      category: newRuleCategory,
      promptRule: newRulePrompt.trim(),
      triggerType: 'evento_continuo',
      isActive: true,
      autoExecute: newRuleAutoExecute,
      createdAt: new Date().toISOString(),
      actionsCount: 0,
    };

    await directorAiService.saveRule(newRule);
    setShowNewRuleModal(false);
    setNewRuleTitle('');
    setNewRulePrompt('');

    // Adicionar mensagem informativa ao chat
    setMessages((prev) => [
      ...prev,
      {
        id: `rule-added-${Date.now()}`,
        sender: 'ai',
        text: `📋 **NOVA DIRETRIZ OPERACIONAL ATIVADA PELO DIRETOR**\n• **Título:** ${newRule.title}\n• **Categoria:** ${newRule.category.toUpperCase()}\n• **Regra:** "${newRule.promptRule}"\n• **Modo:** ${newRule.autoExecute ? 'Execução Autônoma Direta' : 'Requer Aprovação Prévia'}\n\nA regra já está integrada ao motor de vigilância contínua.`,
        timestamp: new Date().toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' }),
        actionExecuted: true,
      },
    ]);
  };

  const handleRollback = async (actionId: string) => {
    if (confirm('Tem a certeza que deseja reverter e anular os efeitos desta ação no banco de dados?')) {
      const res = await directorAiService.rollbackAction(actionId, currentUser?.name || 'Diretor Geral');
      alert(res.message);
      await loadSnapshot();
    }
  };

  const renderMessageContent = (text: string) => {
    const paragraphs = text.split(/\n\n+/);
    return (
      <div className="space-y-3">
        {paragraphs.map((p, pIdx) => {
          const trimmed = p.trim();
          if (!trimmed) return null;

          const isEmergency = trimmed.startsWith('🚨') || trimmed.includes('IMOBILIZAÇÃO IMEDIATA');
          const isSuccess = trimmed.startsWith('✅') || trimmed.includes('LIBERAÇÃO DE VIATURA');
          const isWarning = trimmed.startsWith('⚠️') || trimmed.includes('RELATÓRIO DE FADIGA');
          const isCmms = trimmed.startsWith('🔧') || trimmed.includes('ORDEM DE TRABALHO CMMS');
          const isSecurity = trimmed.startsWith('🛡️') || trimmed.includes('RELATÓRIO DE SEGURANÇA');
          const isIntervention = trimmed.includes('INTERVENÇÃO EXECUTADA NO BANCO DE DADOS');

          let boxStyle = '';
          if (isEmergency) boxStyle = 'border-rose-500/40 bg-rose-950/30 text-rose-200';
          else if (isSuccess) boxStyle = 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200';
          else if (isWarning) boxStyle = 'border-amber-500/40 bg-amber-950/30 text-amber-200';
          else if (isCmms) boxStyle = 'border-sky-500/40 bg-sky-950/30 text-sky-200';
          else if (isSecurity) boxStyle = 'border-purple-500/40 bg-purple-950/30 text-purple-200';
          else if (isIntervention) boxStyle = 'border-emerald-500/60 bg-emerald-950/40 text-emerald-100 shadow-md';

          const lines = trimmed.split('\n');
          const renderedLines = lines.map((line, lIdx) => {
            const isBullet = line.startsWith('• ') || line.startsWith('- ');
            const cleanLine = isBullet ? line.replace(/^[•\-]\s*/, '') : line;

            const parts = cleanLine.split(/(\*\*.*?\*\*)/g);
            const formattedParts = parts.map((part, partIdx) => {
              if (part.startsWith('**') && part.endsWith('**')) {
                return (
                  <strong key={partIdx} className="font-semibold text-white">
                    {part.slice(2, -2)}
                  </strong>
                );
              }
              return part;
            });

            if (isBullet) {
              return (
                <li key={lIdx} className="flex items-start gap-2 text-slate-300 ml-1">
                  <span className="text-amber-400 mt-1.5 h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
                  <span className="leading-relaxed">{formattedParts}</span>
                </li>
              );
            }

            return (
              <p key={lIdx} className="leading-relaxed">
                {formattedParts}
              </p>
            );
          });

          if (boxStyle) {
            return (
              <div key={pIdx} className={`rounded-xl border p-3.5 space-y-2 text-xs ${boxStyle}`}>
                {renderedLines}
              </div>
            );
          }

          const hasBullets = lines.some((l) => l.startsWith('• ') || l.startsWith('- '));
          if (hasBullets) {
            return (
              <ul key={pIdx} className="space-y-1.5 text-xs">
                {renderedLines}
              </ul>
            );
          }

          return (
            <div key={pIdx} className="space-y-1 text-xs text-slate-200">
              {renderedLines}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top Banner: Gabinete Executivo & Cockpit da Direção Geral */}
      <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-r from-[#0F1723] via-[#141E2B] to-[#0D1520] p-4 sm:p-5 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 h-48 w-48 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-400 shadow-inner">
              <Bot className="h-6 w-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black text-white tracking-tight">
                  Gabinete de Decisão &amp; IA Central
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-mono font-bold uppercase tracking-wider">
                  Soberano • Direção Geral
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono font-bold flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />
                  Google Gemini 3.8 Flash Online
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
                Supervisão inteligente e contínua de frotas, motoristas, manutenção CMMS Baía de Viana, faturas AGT e credenciais de RH com poder de intervenção soberana.
              </p>
            </div>
          </div>

          {/* Controles de Governança do Diretor */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Chave de Modo de Execução */}
            <button
              type="button"
              onClick={handleToggleAutonomous}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition border cursor-pointer ${
                isAutonomous
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25'
              }`}
              title="Alternar entre Execução Autônoma Direta ou Supervisão com Aprovação Prévia"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>{isAutonomous ? 'Modo Autónomo Ativo' : 'Supervisão (Aprovação)'}</span>
            </button>

            {/* Varredura Imediata */}
            <button
              type="button"
              disabled={isScanning}
              onClick={handleManualScan}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1E2B3A] hover:bg-[#28384B] border border-[#2F4155] text-xs font-bold text-slate-200 hover:text-white transition cursor-pointer disabled:opacity-50 shadow-sm"
              title="Forçar varredura imediata de todas as diretrizes ativas"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-amber-400 ${isScanning ? 'animate-spin' : ''}`} />
              <span>{isScanning ? 'A Varrer...' : 'Varrer Diretrizes'}</span>
            </button>
          </div>
        </div>

        {/* Faixa de Indicadores de Pulso Operacional */}
        {snapshot && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-3.5 mt-3.5 border-t border-[#202E3E]">
            <div className="bg-[#0D151F] p-2.5 rounded-xl border border-[#1C2937]">
              <span className="text-[10px] text-slate-400 block font-sans">Frota em Rastreio</span>
              <span className="text-sm font-bold font-mono text-emerald-400">
                {snapshot.vehiclesActive} / {snapshot.vehiclesTotal}
              </span>
            </div>
            <div className="bg-[#0D151F] p-2.5 rounded-xl border border-[#1C2937]">
              <span className="text-[10px] text-slate-400 block font-sans">Oficina CMMS</span>
              <span className="text-sm font-bold font-mono text-amber-400">
                {snapshot.vehiclesInMaintenance} imob. • {snapshot.openMaintenanceOrders} OTs
              </span>
            </div>
            <div className="bg-[#0D151F] p-2.5 rounded-xl border border-[#1C2937]">
              <span className="text-[10px] text-slate-400 block font-sans">Cargas em Trânsito</span>
              <span className="text-sm font-bold font-mono text-sky-400">
                {snapshot.openTransportOrders} ordens
              </span>
            </div>
            <div className="bg-[#0D151F] p-2.5 rounded-xl border border-[#1C2937]">
              <span className="text-[10px] text-slate-400 block font-sans">Risco Fadiga (&gt;8h)</span>
              <span className={`text-sm font-bold font-mono ${snapshot.fatigueRiskDrivers.length > 0 ? 'text-rose-400 animate-pulse' : 'text-slate-200'}`}>
                {snapshot.fatigueRiskDrivers.length} condutores
              </span>
            </div>
            <div className="bg-[#0D151F] p-2.5 rounded-xl border border-[#1C2937]">
              <span className="text-[10px] text-slate-400 block font-sans">Diretrizes Vivas</span>
              <span className="text-sm font-bold font-mono text-amber-400">
                {rules.filter((r) => r.isActive).length} / {rules.length} ativas
              </span>
            </div>
            <div className="bg-[#0D151F] p-2.5 rounded-xl border border-[#1C2937]">
              <span className="text-[10px] text-slate-400 block font-sans">Acessos RH</span>
              <span className="text-sm font-bold font-mono text-indigo-300">
                {snapshot.staffWithSystemAccess ?? 0} com Login
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Navegação de Abas do Gabinete */}
      <div className="flex items-center justify-between border-b border-[#202E3E] pb-2 flex-wrap gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('terminal')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'terminal'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'bg-[#121B25] text-slate-300 hover:text-white hover:bg-[#1A2634] border border-[#202E3E]'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span>Copiloto &amp; Sala de Decisão</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('rules')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer relative ${
              activeTab === 'rules'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'bg-[#121B25] text-slate-300 hover:text-white hover:bg-[#1A2634] border border-[#202E3E]'
            }`}
          >
            <FileCheck className="h-4 w-4" />
            <span>Diretrizes Vivas</span>
            <span className="px-1.5 py-0.2 rounded-full bg-slate-800 text-amber-300 text-[10px] font-mono border border-amber-500/30">
              {rules.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'bg-[#121B25] text-slate-300 hover:text-white hover:bg-[#1A2634] border border-[#202E3E]'
            }`}
          >
            <History className="h-4 w-4" />
            <span>Auditoria &amp; Reversões</span>
            <span className="px-1.5 py-0.2 rounded-full bg-slate-800 text-emerald-300 text-[10px] font-mono border border-emerald-500/30">
              {actionLogs.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('snapshot')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'snapshot'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'bg-[#121B25] text-slate-300 hover:text-white hover:bg-[#1A2634] border border-[#202E3E]'
            }`}
          >
            <Layers className="h-4 w-4" />
            <span>Base de Dados em Tempo Real</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('engine')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'engine'
                ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'bg-[#121B25] text-slate-300 hover:text-white hover:bg-[#1A2634] border border-[#202E3E]'
            }`}
          >
            <Cpu className="h-4 w-4 text-cyan-400" />
            <span>Motor Gemini Flash</span>
          </button>
        </div>

        {activeTab === 'rules' && (
          <button
            type="button"
            onClick={() => setShowNewRuleModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition cursor-pointer shadow"
          >
            <Plus className="h-4 w-4" />
            <span>Nova Diretriz Operacional</span>
          </button>
        )}
      </div>

      {/* ========================================================================= */}
      {/* ABA 1: COPILOTO EXECUTIVO, DIÁLOGO NATURAL & AÇÕES DE INTERVENÇÃO        */}
      {/* ========================================================================= */}
      {activeTab === 'terminal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Coluna Central de Conversação & Decisão (8 Colunas em telas grandes) */}
          <div className="lg:col-span-8 flex flex-col rounded-2xl border border-[#202E3E] bg-[#0C131D] shadow-2xl overflow-hidden min-h-[580px] lg:h-[640px]">
            {/* Header da Sessão */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#1E2B3A] bg-[#101824]">
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                </span>
                <div>
                  <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span>Sessão Soberana do Diretor</span>
                    <span className="text-[10px] text-amber-400 font-mono bg-amber-500/10 px-1.5 py-0.2 rounded border border-amber-500/30">
                      Gemini 3.8 Flash
                    </span>
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Acesso de leitura e escrita transacional aos 15 módulos do ERP
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Botão de Toggle de Fala Automática */}
                <button
                  type="button"
                  onClick={handleToggleAutoSpeak}
                  className={`px-2.5 py-1 rounded-lg border text-[10.5px] transition cursor-pointer flex items-center gap-1.5 font-sans ${
                    voiceState.autoSpeakEnabled
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm shadow-amber-500/10'
                      : 'bg-[#182330] hover:bg-[#203042] border-[#263749] text-slate-300 hover:text-white'
                  }`}
                  title={
                    voiceState.autoSpeakEnabled
                      ? 'Modo de Voz Ativo: O Copiloto fala automaticamente todos os resumos e respostas'
                      : 'Ativar Fala Automática: O Copiloto lerá as respostas em voz alta'
                  }
                >
                  {voiceState.autoSpeakEnabled ? (
                    <Volume2 className="h-3 w-3 text-amber-400 animate-pulse" />
                  ) : (
                    <VolumeX className="h-3 w-3 text-slate-400" />
                  )}
                  <span>{voiceState.autoSpeakEnabled ? 'Voz Automática: LIGADA' : 'Voz Automática: DESLIGADA'}</span>
                </button>

                {/* Indicador de Fala Ativa com Paragem Imediata */}
                {voiceState.isSpeaking && (
                  <button
                    type="button"
                    onClick={() => voiceService.stop()}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/35 border border-rose-500/50 text-[10.5px] text-rose-300 transition cursor-pointer flex items-center gap-1.5 animate-pulse"
                    title="Interromper fala imediatamente"
                  >
                    <Square className="h-2.5 w-2.5 fill-rose-300" />
                    <span>A Falar... (Silenciar)</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleClearChat}
                  className="px-2.5 py-1 rounded-lg bg-[#182330] hover:bg-[#203042] border border-[#263749] text-[10.5px] text-slate-300 hover:text-white transition cursor-pointer"
                  title="Reiniciar a conversa visual desta sessão"
                >
                  Limpar Conversa
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('engine')}
                  className="px-2.5 py-1 rounded-lg bg-cyan-950/40 hover:bg-cyan-900/50 border border-cyan-500/30 text-[10.5px] text-cyan-300 transition cursor-pointer flex items-center gap-1 font-mono"
                  title="Ver status da conexão Gemini"
                >
                  <Cpu className="h-3 w-3" />
                  <span>Latência Mínima</span>
                </button>
              </div>
            </div>

            {/* BARRA FIXA DE CONTROLO DE ÁUDIO & VOZ DO COPILOTO (DESTAQUE MÁXIMO) */}
            <div className="bg-gradient-to-r from-[#131E2C] via-[#0E1622] to-[#131E2C] px-4 py-2.5 border-b-2 border-amber-500/40 flex flex-col gap-2 shadow-inner">
              <div className="flex items-center justify-between flex-wrap gap-2.5">
                <div className="flex items-center gap-2.5">
                  <div className={`p-2 rounded-xl border flex items-center justify-center transition-all ${voiceState.isSpeaking ? 'bg-amber-500 text-slate-950 border-amber-400 animate-pulse shadow-lg shadow-amber-500/30' : 'bg-[#192637] text-amber-400 border-amber-500/30'}`}>
                    <Volume2 className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-white uppercase tracking-wider">
                        🔊 ÁUDIO &amp; VOZ DO COPILOTO
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10.5px] font-mono border border-amber-500/40 font-bold flex items-center gap-1">
                        👨 Voz Masculina Amigável &amp; Profissional
                      </span>
                      {voiceState.isSpeaking ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-mono border border-emerald-500/40 animate-pulse font-bold flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                          A Falar Agora...
                        </span>
                      ) : (
                        <span className="px-2 py-0.2 rounded bg-slate-800 text-slate-300 text-[10px] font-mono border border-slate-700">
                          {voiceState.autoSpeakEnabled ? 'Voz Automática: ATIVA' : 'Pronto'}
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-300 mt-0.5">
                      Tom sereno, cadência tranquila ({voiceState.speechRate}x) e pausas executivas para máxima clareza.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Botão de Testar a Nova Voz */}
                  <button
                    type="button"
                    onClick={handleTestVoice}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold bg-[#1A2838] hover:bg-[#22354A] border border-amber-500/40 text-amber-300 hover:text-white transition cursor-pointer flex items-center gap-1.5 shadow-sm"
                    title="Ouvir uma saudação de teste com a voz masculina tranquila"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                    <span>Testar Voz</span>
                  </button>

                  {/* Botão Principal de Ouvir Último Resumo */}
                  {lastAiMessage && (
                    <button
                      type="button"
                      onClick={() => handleToggleSpeak(lastAiMessage.id, lastAiMessage.text)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 shadow-md ${
                        voiceState.isSpeaking && voiceState.currentSpeakingId === lastAiMessage.id
                          ? 'bg-rose-500 hover:bg-rose-600 text-white animate-pulse shadow-rose-500/30'
                          : 'bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 shadow-amber-500/20'
                      }`}
                      title="Ouvir a resposta ou resumo mais recente da IA em voz alta"
                    >
                      {voiceState.isSpeaking && voiceState.currentSpeakingId === lastAiMessage.id ? (
                        <>
                          <Square className="h-3.5 w-3.5 fill-white" />
                          <span>PARAR ÁUDIO ⏹</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>OUVIR ÚLTIMA RESPOSTA ▶</span>
                        </>
                      )}
                    </button>
                  )}

                  {/* Botão de Falar por Microfone */}
                  <button
                    type="button"
                    onClick={handleToggleVoiceInput}
                    disabled={isProcessing}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border flex items-center gap-1.5 shadow-sm ${
                      isListeningMic
                        ? 'bg-rose-500 text-white border-rose-400 animate-pulse shadow-rose-500/30'
                        : 'bg-[#1C2C3E] hover:bg-[#253A52] border-amber-500/30 text-amber-300 hover:text-white'
                    }`}
                    title="Falar com a IA usando o microfone"
                  >
                    <Mic className="h-3.5 w-3.5 text-amber-400" />
                    <span>{isListeningMic ? 'A Escutar...' : 'Falar (Mic)'}</span>
                  </button>

                  {/* Botão de Configurar Ritmo / Voz */}
                  <button
                    type="button"
                    onClick={() => setShowVoiceSettings(!showVoiceSettings)}
                    className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border flex items-center gap-1 ${
                      showVoiceSettings
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-[#162332] hover:bg-[#1E2E42] border-[#2A3F56] text-slate-300'
                    }`}
                    title="Personalizar voz e velocidade da fala"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    <span>Ajustar Ritmo</span>
                  </button>

                  {/* Toggle de Leitura Automática */}
                  <button
                    type="button"
                    onClick={handleToggleAutoSpeak}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer border flex items-center gap-1.5 ${
                      voiceState.autoSpeakEnabled
                        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 shadow-sm shadow-emerald-500/10'
                        : 'bg-[#162332] hover:bg-[#1E2E42] border-[#2A3F56] text-slate-300'
                    }`}
                    title="Quando ativado, o Copiloto lê todas as respostas automaticamente"
                  >
                    <Headphones className="h-3.5 w-3.5 text-amber-400" />
                    <span>{voiceState.autoSpeakEnabled ? 'Sempre Falar: LIGADO' : 'Sempre Falar: DESLIGADO'}</span>
                  </button>
                </div>
              </div>

              {/* Painel Expansível de Ajuste de Voz e Cadência Tranquila */}
              {showVoiceSettings && (
                <div className="mt-1 pt-2.5 border-t border-[#203042] bg-[#0A111A] p-3 rounded-xl border border-amber-500/20 flex flex-wrap items-center justify-between gap-3 text-xs">
                  {/* Seletor de Vozes Masculinas Neurais */}
                  {voiceState.availableVoices.length > 0 && (
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 font-sans text-[11px] font-bold">Voz Neural:</span>
                      <select
                        value={voiceState.selectedVoiceId || ''}
                        onChange={(e) => handleSelectVoiceURI(e.target.value)}
                        className="bg-[#121D2A] border border-amber-500/40 text-amber-300 rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:border-amber-500 font-sans cursor-pointer font-medium"
                      >
                        {voiceState.availableVoices.map((v) => (
                          <option key={v.id} value={v.id}>
                            👨 {v.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Ajuste de Cadência Tranquila */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400 font-sans text-[11px]">Cadência:</span>
                    <button
                      type="button"
                      onClick={() => handleSetVoiceRate(0.85)}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer border ${
                        voiceState.speechRate <= 0.88
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-[#14202D] text-slate-300 border-[#25374C]'
                      }`}
                    >
                      Muito Calmo (0.85x)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetVoiceRate(0.92)}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer border ${
                        voiceState.speechRate > 0.88 && voiceState.speechRate < 0.98
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-[#14202D] text-slate-300 border-[#25374C]'
                      }`}
                    >
                      Tranquilo (0.92x) ★
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetVoiceRate(1.0)}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer border ${
                        voiceState.speechRate >= 0.98
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-[#14202D] text-slate-300 border-[#25374C]'
                      }`}
                    >
                      Padrão (1.0x)
                    </button>
                  </div>

                  {/* Tom Masculino Encorpado */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400 font-sans text-[11px]">Tom:</span>
                    <button
                      type="button"
                      onClick={() => handleSetVoicePitch(0.88)}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer border ${
                        voiceState.speechPitch <= 0.90
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-[#14202D] text-slate-300 border-[#25374C]'
                      }`}
                    >
                      Grave Profundo
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSetVoicePitch(0.92)}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold transition cursor-pointer border ${
                        voiceState.speechPitch > 0.90 && voiceState.speechPitch < 0.98
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-[#14202D] text-slate-300 border-[#25374C]'
                      }`}
                    >
                      Masculino Amigável ★
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Stream de Mensagens Fluido */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 font-sans text-xs">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.sender === 'director' ? 'items-end' : 'items-start'}`}
                >
                  <div className="flex items-center gap-1.5 mb-1 px-1">
                    <span className="text-[10px] font-mono text-slate-400 font-bold">
                      {msg.sender === 'director' ? `👤 ${currentUser?.name || 'Diretor Geral'}` : '👑 NEXXUS Central AI'}
                    </span>
                    <span className="text-[9px] text-slate-500 font-mono">· {msg.timestamp}</span>
                  </div>

                  <div
                    className={`rounded-2xl p-4 text-xs leading-relaxed max-w-full sm:max-w-[88%] shadow-lg ${
                      msg.sender === 'director'
                        ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-medium rounded-tr-sm shadow-amber-500/10'
                        : 'bg-[#131D28] border border-[#223344] text-slate-200 rounded-tl-sm'
                    }`}
                  >
                    {msg.sender === 'director' ? (
                      <div className="whitespace-pre-wrap">{msg.text}</div>
                    ) : (
                      <div className="space-y-3">
                        {/* BOTÃO DE ÁUDIO EM DESTAQUE NO TOPO DA MENSAGEM */}
                        <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-[#243548] bg-[#0A1017]/80 -mx-2 -mt-2 px-3 py-2 rounded-xl flex-wrap gap-2">
                          <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5 font-mono">
                            <Volume2 className="h-4 w-4 text-amber-400" />
                            RESUMO EM ÁUDIO
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleSpeak(msg.id, msg.text)}
                            className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-md ${
                              voiceState.isSpeaking && voiceState.currentSpeakingId === msg.id
                                ? 'bg-rose-500 hover:bg-rose-600 text-white animate-pulse shadow-rose-500/30'
                                : 'bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 shadow-amber-500/25'
                            }`}
                            title="Ouvir este resumo ou resposta em voz sintetizada"
                          >
                            {voiceState.isSpeaking && voiceState.currentSpeakingId === msg.id ? (
                              <>
                                <Square className="h-3.5 w-3.5 fill-white" />
                                <span>PARAR ÁUDIO ⏹</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="h-3.5 w-3.5 text-slate-950" />
                                <span>OUVIR EM ÁUDIO ▶</span>
                              </>
                            )}
                          </button>
                        </div>

                        {renderMessageContent(msg.text)}

                        {/* Card de Ação Executada com Rollback Direto se aplicável */}
                        {msg.actionExecuted && msg.data && (
                          <div className="mt-3 pt-3 border-t border-[#263749] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#0C131C] p-3 rounded-xl border border-emerald-500/30">
                            <div className="flex items-center gap-2 text-emerald-300 text-xs">
                              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                              <span>Intervenção transacional confirmada no banco de dados.</span>
                            </div>
                            {actionLogs.length > 0 && (
                              <button
                                type="button"
                                onClick={() => handleRollback(actionLogs[0].id)}
                                className="px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-[11px] font-bold transition cursor-pointer flex items-center gap-1 shrink-0"
                              >
                                <RotateCcw className="h-3 w-3" />
                                <span>Desfazer Ação (Rollback)</span>
                              </button>
                            )}
                          </div>
                        )}

                        {/* Barra de utilitários da mensagem */}
                        <div className="pt-2 border-t border-[#1C2A3A] flex items-center justify-between text-[10px] text-slate-500 flex-wrap gap-2">
                          <span className="font-mono">Google Gemini 3.8 Flash • Raciocínio Soberano</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleSpeak(msg.id, msg.text)}
                              className={`px-2.5 py-1 rounded-lg transition cursor-pointer flex items-center gap-1.5 text-[10.5px] font-sans border ${
                                voiceState.isSpeaking && voiceState.currentSpeakingId === msg.id
                                  ? 'bg-amber-500/25 border-amber-500 text-amber-300 shadow-sm shadow-amber-500/20 animate-pulse'
                                  : 'bg-[#182330] hover:bg-[#203042] border-[#263749] text-slate-300 hover:text-amber-300'
                              }`}
                              title={
                                voiceState.isSpeaking && voiceState.currentSpeakingId === msg.id
                                  ? 'Pausar ou parar leitura em áudio'
                                  : 'Ouvir este resumo ou resposta em voz alta'
                              }
                            >
                              {voiceState.isSpeaking && voiceState.currentSpeakingId === msg.id ? (
                                <>
                                  <VolumeX className="h-3.5 w-3.5 text-amber-400" />
                                  <span className="font-semibold text-amber-300">A Falar... (Silenciar)</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                                  <span>Ouvir Áudio / Fala</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleCopyMessage(msg.id, msg.text)}
                              className="px-2 py-1 rounded-lg hover:bg-[#182330] hover:text-slate-200 transition cursor-pointer flex items-center gap-1 text-[10.5px]"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-400" />
                                  <span className="text-emerald-400">Copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>Copiar</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {isProcessing && (
                <div className="flex items-center gap-2.5 text-slate-300 text-xs font-mono animate-pulse p-3.5 rounded-xl bg-[#131D28] border border-[#223344] max-w-md">
                  <Bot className="h-4 w-4 text-amber-400 animate-spin" />
                  <span>A processar raciocínio executivo e a correlacionar os 15 módulos...</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Caixa de Entrada em Linguagem Natural */}
            <div className="border-t border-[#1E2B3A] bg-[#0E1520] p-3 sm:p-4">
              {/* Sugestões Rápidas de Voz & Áudio */}
              <div className="flex items-center gap-2 mb-2.5 overflow-x-auto pb-1 text-xs">
                <span className="text-[10.5px] font-bold text-amber-400 uppercase tracking-wider shrink-0 flex items-center gap-1 font-mono">
                  <Sparkles className="h-3.5 w-3.5" />
                  Ações Rápidas:
                </span>
                <button
                  type="button"
                  onClick={() => handleSendCommand('Dá-me um resumo executivo do estado geral da empresa e da frota e fale por áudio')}
                  className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-300 font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5 shadow-sm"
                  title="Solicitar resumo completo e ouvir em voz alta"
                >
                  <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                  <span>🔊 Pedir Resumo Falado</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSendCommand('Qual é a tarifa base vigente e como estão os multiplicadores de carga? Fale por áudio')}
                  className="px-3 py-1.5 rounded-xl bg-[#14202E] hover:bg-[#1E2E42] border border-[#2B3F56] text-slate-200 hover:text-white transition cursor-pointer shrink-0 flex items-center gap-1.5"
                  title="Consultar preços e ouvir por áudio"
                >
                  <Volume2 className="h-3.5 w-3.5 text-amber-400" />
                  <span>🔊 Tarifas &amp; Preços por Voz</span>
                </button>
                {lastAiMessage && (
                  <button
                    type="button"
                    onClick={() => handleToggleSpeak(lastAiMessage.id, lastAiMessage.text)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-bold transition cursor-pointer shrink-0 flex items-center gap-1.5"
                    title="Ouvir a resposta atual em áudio"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>🔊 Ouvir Resposta Atual</span>
                  </button>
                )}
              </div>

              {/* Banner de Reconhecimento de Voz Ativo */}
              {isListeningMic && (
                <div className="mb-2 px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-500/50 text-rose-200 text-xs flex items-center justify-between animate-pulse shadow-md">
                  <div className="flex items-center gap-2">
                    <Mic className="h-4 w-4 text-rose-400 animate-bounce" />
                    <span><strong>Microfone Ativo:</strong> Pode falar naturalmente o seu comando ou pergunta...</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleVoiceInput()}
                    className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-500 transition cursor-pointer"
                  >
                    Parar Microfone
                  </button>
                </div>
              )}

              {/* Formulário de Envio Natural */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendCommand();
                }}
                className="flex items-end gap-2"
              >
                <div className="relative flex-1">
                  <textarea
                    ref={textareaRef}
                    rows={2}
                    value={commandInput}
                    onChange={(e) => setCommandInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSendCommand();
                      }
                    }}
                    placeholder="Instrua o copiloto executivo por texto ou voz (ex: 'Resume o estado geral da empresa', 'Altera o preço para 2.100 Kz' ou 'Bloqueia o camião 42-TX-89')..."
                    className="w-full rounded-xl bg-[#080E16] border border-[#263749] px-3.5 py-2.5 text-xs text-white placeholder-slate-400 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 font-sans resize-none leading-relaxed"
                  />
                  <div className="flex justify-between items-center px-1 pt-1 text-[10px] text-slate-400 font-sans">
                    <span>Prima <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">Enter ↵</kbd> para enviar • <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">Shift+Enter</kbd> para quebra</span>
                  </div>
                </div>

                {/* Botão de Ditado / Reconhecimento de Fala */}
                <button
                  type="button"
                  onClick={handleToggleVoiceInput}
                  disabled={isProcessing}
                  className={`px-3.5 py-3 rounded-xl border font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shrink-0 shadow-md ${
                    isListeningMic
                      ? 'bg-rose-500 text-white border-rose-400 shadow-rose-500/30 animate-pulse'
                      : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300 hover:text-white'
                  }`}
                  title={isListeningMic ? 'A escutar voz... Clique para parar gravação' : 'Falar por voz com o Copiloto (Microfone)'}
                >
                  {isListeningMic ? (
                    <MicOff className="h-4 w-4 text-white animate-bounce" />
                  ) : (
                    <Mic className="h-4 w-4 text-amber-400" />
                  )}
                  <span className="font-sans text-xs">
                    {isListeningMic ? 'A Escutar...' : 'Falar'}
                  </span>
                </button>

                <button
                  type="submit"
                  disabled={isProcessing || !commandInput.trim()}
                  className="px-4 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-lg shadow-amber-500/20 shrink-0"
                >
                  <Send className="h-4 w-4" />
                  <span>Executar</span>
                </button>
              </form>
            </div>
          </div>

          {/* Coluna Lateral: Cockpit Soberano de Ações & Diretrizes (4 Colunas) */}
          <div className="lg:col-span-4 space-y-4">
            {/* Card 0: Matriz Tarifária & Modalidades em Vigor (Controladas pelo Copiloto IA) */}
            <div className="rounded-2xl border border-[#202E3E] bg-[#0E1520] p-4 space-y-3 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <DollarSign className="h-4 w-4 text-amber-400" />
                  <span>Matriz Tarifária &amp; Modalidades Ativas</span>
                </span>
                <span className="text-[9.5px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                  Ao Vivo
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                <div className="p-2 rounded-xl bg-[#141E2A] border border-[#223344]">
                  <span className="text-[9.5px] text-slate-400 block font-sans">Preço Base por Km</span>
                  <strong className="text-amber-400 text-xs">
                    {pricingConfig.baseRatePerKm.toLocaleString('pt-AO')} Kz
                  </strong>
                </div>
                <div className="p-2 rounded-xl bg-[#141E2A] border border-[#223344]">
                  <span className="text-[9.5px] text-slate-400 block font-sans">Gasóleo Ref.</span>
                  <strong className="text-sky-400 text-xs">
                    {pricingConfig.fuelPricePerLiter} Kz/L
                  </strong>
                </div>
              </div>

              <div className="space-y-1.5 text-[10.5px] font-sans">
                <div className="flex items-center justify-between text-slate-300">
                  <span className="text-slate-400">Multiplicadores por Carga:</span>
                  <span className="font-mono text-[10px] text-slate-300">
                    Frigo: <strong className="text-white">{pricingConfig.cargoMultipliers.refrigerada}x</strong> · ADR: <strong className="text-white">{pricingConfig.cargoMultipliers.perigosa}x</strong> · Exp: <strong className="text-white">{pricingConfig.cargoMultipliers.expresso}x</strong>
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-300">
                  <span className="text-slate-400">Jornada Diária &amp; Repouso:</span>
                  <span className="font-mono text-[10px] text-slate-300">
                    Máx: <strong className="text-white">{modalitiesConfig.maxDailyDrivingHours}h</strong> · Repouso: <strong className="text-white">{modalitiesConfig.mandatoryRestHours}h</strong>
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-300">
                  <span className="text-slate-400">Limite Velocidade Frota:</span>
                  <span className="font-mono text-[10px] text-slate-300">
                    <strong className="text-white">{modalitiesConfig.fleetSpeedLimitKmh} km/h</strong>
                  </span>
                </div>
              </div>

              {/* Sugestões Rápidas de Diálogo & Alteração de Funções */}
              <div className="pt-2 border-t border-[#1C2A3A] space-y-1.5">
                <span className="text-[10px] font-bold text-slate-400 block uppercase tracking-wider">
                  Exemplos de Ordens &amp; Diálogos com o Copiloto:
                </span>
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSendCommand('Qual é o estado geral da empresa e o faturamento hoje?')}
                    className="text-left px-2.5 py-1.5 rounded-lg bg-[#141F2D] hover:bg-[#1E2E42] border border-[#22354A] text-[11px] text-slate-300 hover:text-white transition cursor-pointer flex items-center justify-between group"
                  >
                    <span>💬 "Qual é o estado da empresa hoje?"</span>
                    <ArrowUpRight className="h-3 w-3 text-slate-500 group-hover:text-amber-400 transition" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSendCommand('Altera o preço base por km para 2100 Kz')}
                    className="text-left px-2.5 py-1.5 rounded-lg bg-[#141F2D] hover:bg-[#1E2E42] border border-[#22354A] text-[11px] text-amber-300/90 hover:text-amber-200 transition cursor-pointer flex items-center justify-between group"
                  >
                    <span>⚡ "Altera o preço base por km para 2.100 Kz"</span>
                    <ArrowUpRight className="h-3 w-3 text-slate-500 group-hover:text-amber-400 transition" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSendCommand('Aumenta o multiplicador de carga refrigerada para 1.45')}
                    className="text-left px-2.5 py-1.5 rounded-lg bg-[#141F2D] hover:bg-[#1E2E42] border border-[#22354A] text-[11px] text-sky-300/90 hover:text-sky-200 transition cursor-pointer flex items-center justify-between group"
                  >
                    <span>⚡ "Aumenta o multiplicador de carga refrigerada para 1.45"</span>
                    <ArrowUpRight className="h-3 w-3 text-slate-500 group-hover:text-sky-400 transition" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSendCommand('Como está a situação da frota e oficina Baía de Viana?')}
                    className="text-left px-2.5 py-1.5 rounded-lg bg-[#141F2D] hover:bg-[#1E2E42] border border-[#22354A] text-[11px] text-slate-300 hover:text-white transition cursor-pointer flex items-center justify-between group"
                  >
                    <span>💬 "Como está a frota e oficina Baía de Viana?"</span>
                    <ArrowUpRight className="h-3 w-3 text-slate-500 group-hover:text-amber-400 transition" />
                  </button>
                </div>
              </div>
            </div>

            {/* Card 1: Diretrizes em Vigilância Contínua (24/7) */}
            <div className="rounded-2xl border border-[#202E3E] bg-[#0E1520] p-4 space-y-3 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>Diretrizes em Vigilância Contínua</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewRuleModal(true)}
                  className="text-[10px] text-amber-400 hover:text-amber-300 font-bold transition flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>Criar</span>
                </button>
              </div>

              <p className="text-[11px] text-slate-400 leading-snug">
                Regras permanentes executadas autonomamente pelo motor Gemini sem intervenção humana:
              </p>

              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {rules.slice(0, 4).map((r) => (
                  <div
                    key={r.id}
                    className="p-2.5 rounded-xl bg-[#141E2A] border border-[#223344] flex items-center justify-between gap-2"
                  >
                    <div className="overflow-hidden flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full shrink-0 ${r.isActive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
                        <h4 className="text-xs font-bold text-slate-200 truncate">{r.title}</h4>
                      </div>
                      <p className="text-[10px] text-slate-400 truncate mt-0.5">{r.promptRule}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleRule(r.id)}
                      className={`px-2 py-1 rounded text-[10px] font-bold font-mono transition cursor-pointer shrink-0 ${
                        r.isActive ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {r.isActive ? 'Ativa' : 'Pausa'}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Card 2: Garantia de Governança Soberana */}
            <div className="rounded-2xl border border-[#202E3E] bg-[#0E1520] p-4 space-y-2.5 shadow-lg">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <span>Supervisão em Linguagem Natural</span>
              </span>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                O Diretor Geral pode comunicar livremente com o copiloto. A IA possui discernimento executivo para interpretar ordens operacionais, relatórios de fadiga, manutenção CMMS Baía de Viana e segurança de contas do RH.
              </p>
            </div>

            {/* Card 3: Histórico de Intervenções & Rollback Soberano */}
            <div className="rounded-2xl border border-[#202E3E] bg-[#0E1520] p-4 space-y-3 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <RotateCcw className="h-4 w-4 text-emerald-400" />
                  <span>Últimas Intervenções &amp; Rollback</span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('audit')}
                  className="text-[10px] text-slate-400 hover:text-white transition cursor-pointer"
                >
                  Ver Todas ({actionLogs.length})
                </button>
              </div>

              {actionLogs.length === 0 ? (
                <p className="text-[11px] text-slate-500 italic">
                  Nenhuma intervenção gravada nesta sessão.
                </p>
              ) : (
                <div className="space-y-2">
                  {actionLogs.slice(0, 2).map((act) => (
                    <div
                      key={act.id}
                      className="p-2.5 rounded-xl bg-[#141E2A] border border-[#223344] space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <strong className="text-slate-200 truncate">{act.targetEntity}</strong>
                        <span className="text-[9px] text-slate-500 font-mono">
                          {new Date(act.timestamp).toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 truncate">{act.summary}</p>
                      {act.revertable && act.status === 'EXECUTADO' && (
                        <button
                          type="button"
                          onClick={() => handleRollback(act.id)}
                          className="w-full py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[10px] font-bold transition cursor-pointer flex items-center justify-center gap-1 mt-1"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Reverter no Banco de Dados (Rollback)</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 2: LIVRO DE DIRETRIZES VIVAS DO DIRETOR (DIRETRIZ 4)                  */}
      {/* ========================================================================= */}
      {activeTab === 'rules' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-[#131C24] p-4 rounded-2xl border border-[#26333F]">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <FileCheck className="h-4 w-4 text-amber-400" />
                <span>Livro de Diretrizes Operacionais &amp; Regras de Negócio Vivas</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Defina as regras permanentes que a IA deve vigiar e fazer cumprir 24/7 sem intervenção manual.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowNewRuleModal(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition cursor-pointer shadow"
            >
              <Plus className="h-4 w-4" />
              <span>Adicionar Nova Diretriz</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className={`rounded-2xl border p-4.5 space-y-3 transition shadow-lg ${
                  rule.isActive
                    ? 'border-emerald-500/30 bg-[#131E2A]'
                    : 'border-[#26333F] bg-[#111822] opacity-75'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          rule.isActive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                        }`}
                      />
                      <h3 className="font-bold text-white text-sm">{rule.title}</h3>
                    </div>
                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#1C2836] text-amber-300 border border-[#2B3B4E] inline-block mt-1">
                      {rule.category} • {rule.triggerType}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleRule(rule.id)}
                      className={`p-1.5 rounded-lg border transition cursor-pointer ${
                        rule.isActive
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
                          : 'bg-slate-700/50 text-slate-400 border-slate-600 hover:bg-slate-700'
                      }`}
                      title={rule.isActive ? 'Pausar Diretriz' : 'Ativar Diretriz'}
                    >
                      {rule.isActive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteRule(rule.id)}
                      className="p-1.5 rounded-lg bg-rose-500/10 text-rose-300 border border-rose-500/30 hover:bg-rose-500/20 transition cursor-pointer"
                      title="Eliminar Diretriz"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-[#0D151D] p-3 border border-[#1E2B38] text-xs text-slate-300 leading-relaxed font-sans">
                  <span className="text-[10px] text-amber-400 block font-bold mb-1 font-mono">
                    REGRA DE INTERVENÇÃO:
                  </span>
                  {rule.promptRule}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-[#1F2C3A]">
                  <span className="flex items-center gap-1 font-mono">
                    <History className="h-3 w-3 text-slate-400" />
                    <span>{rule.actionsCount || 0} intervenções executadas</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {rule.autoExecute ? '⚡ Intervenção Autônoma' : '🛡️ Confirmação Prévia'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 3: LOG DE AUDITORIA & REVERSÃO SOBERANA (ROLLBACK - DIRETRIZ 2)       */}
      {/* ========================================================================= */}
      {activeTab === 'audit' && (
        <div className="rounded-2xl border border-[#26333F] bg-[#111922] p-4 space-y-4 shadow-xl">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <History className="h-4 w-4 text-emerald-400" />
                <span>Log de Auditoria de Ações da IA &amp; Reversão Soberana (Rollback)</span>
              </h2>
              <p className="text-xs text-slate-400">
                Registo inalterável de todas as leituras, imobilizações, OTs abertas e mensagens emitidas pela IA.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-400">
              Total de Ações Registadas: {actionLogs.length}
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#212E3B]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#16212D] text-slate-300 font-mono text-[11px] uppercase border-b border-[#263749]">
                <tr>
                  <th className="p-3">Data / Hora</th>
                  <th className="p-3">Tipo de Intervenção</th>
                  <th className="p-3">Ativo / Destinatário</th>
                  <th className="p-3">Resumo da Ação Executada</th>
                  <th className="p-3">Origem</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Autoridade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1D2A37] text-slate-300 font-sans">
                {actionLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-slate-400">
                      Nenhuma intervenção recente registada.
                    </td>
                  </tr>
                ) : (
                  actionLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#16212E] transition">
                      <td className="p-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString('pt-AO', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded bg-[#1C2938] text-amber-300 font-mono text-[10px] border border-[#2B3C4F] uppercase">
                          {log.actionType}
                        </span>
                      </td>
                      <td className="p-3 font-bold text-white whitespace-nowrap">
                        {log.targetEntity}
                      </td>
                      <td className="p-3 max-w-md text-slate-300">
                        {log.summary}
                      </td>
                      <td className="p-3 text-[11px] text-slate-400 font-mono">
                        {log.executedBy}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                            log.status === 'EXECUTADO'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : log.status === 'REVERTIDO'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        {log.revertable && log.status !== 'REVERTIDO' ? (
                          <button
                            type="button"
                            onClick={() => handleRollback(log.id)}
                            className="px-2.5 py-1 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/40 text-rose-300 text-[11px] font-bold transition flex items-center gap-1 ml-auto cursor-pointer"
                            title="Desfazer e reverter ação no banco de dados"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Reverter (Rollback)</span>
                          </button>
                        ) : (
                          <span className="text-slate-400 text-[11px] italic">Inalterável</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 4: VISÃO GERAL DA BASE DE DADOS EM TEMPO REAL (DIRETRIZ 3 & 5)        */}
      {/* ========================================================================= */}
      {activeTab === 'snapshot' && (
        <div className="rounded-2xl border border-[#26333F] bg-[#111922] p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-400" />
                <span>Base de Dados Consolidada &amp; Estado em Tempo Real</span>
              </h2>
              <p className="text-xs text-slate-400">
                Acesso unificado a todas as tabelas (Frotas, CMMS, Ordens, Finanças e Ocorrências).
              </p>
            </div>
            <button
              type="button"
              onClick={loadSnapshot}
              className="px-3 py-1.5 rounded-xl bg-[#1C2735] hover:bg-[#253447] text-xs font-bold text-slate-200 border border-[#293A4D] transition flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 text-sky-400" />
              <span>Atualizar Snapshot</span>
            </button>
          </div>

          {snapshot && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-[#15202C] border border-[#243547] space-y-2">
                <span className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                  <Wrench className="h-4 w-4" />
                  <span>Oficina CMMS &amp; Ativos</span>
                </span>
                <div className="space-y-1 text-xs text-slate-300">
                  <div className="flex justify-between py-1 border-b border-[#212F3F]">
                    <span className="text-slate-400">Total de Viaturas:</span>
                    <span className="font-mono font-bold">{snapshot.vehiclesTotal}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#212F3F]">
                    <span className="text-slate-400">Operacionais / Ativas:</span>
                    <span className="font-mono font-bold text-emerald-400">{snapshot.vehiclesActive}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Imobilizadas / Em Oficina:</span>
                    <span className="font-mono font-bold text-amber-400">{snapshot.vehiclesInMaintenance}</span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#15202C] border border-[#243547] space-y-2">
                <span className="text-xs font-bold text-purple-400 flex items-center gap-1.5">
                  <Users className="h-4 w-4" />
                  <span>Recursos Humanos &amp; Motoristas</span>
                </span>
                <div className="space-y-1 text-xs text-slate-300">
                  <div className="flex justify-between py-1 border-b border-[#212F3F]">
                    <span className="text-slate-400">Em Risco de Fadiga (&gt;8h):</span>
                    <span className="font-mono font-bold text-rose-400">{snapshot.fatigueRiskDrivers.length}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-[#212F3F]">
                    <span className="text-slate-400">Incidentes em Aberto:</span>
                    <span className="font-mono font-bold text-amber-400">{snapshot.activeIncidents}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Ordens de Frete Ativas:</span>
                    <span className="font-mono font-bold text-sky-400">{snapshot.openTransportOrders}</span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#15202C] border border-[#243547] space-y-2">
                <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5">
                  <Fuel className="h-4 w-4" />
                  <span>Vigilância Anti-Furto &amp; Sensores</span>
                </span>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Sensores IoT de nível ultrassónico de gasóleo e telemetria CAN-bus em monitorização contínua. Alertas de desvio de rota configurados para resposta em 60 segundos.
                </p>
                <div className="pt-2">
                  <span className="text-[10px] text-emerald-400 font-mono font-bold bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20 block text-center">
                    ✓ Todos os nós sincronizados com Firestore Cloud
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* MATRIZ DE TABELAS CORRELACIONADAS DA BD & CRUZAMENTO UNIVERSAL DE DADOS   */}
          {/* ========================================================================= */}
          <div className="mt-6 pt-6 border-t border-[#212E3B] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Database className="h-4 w-4 text-emerald-400" />
                  <span>Matriz de Tabelas Correlacionadas (Origem: [Módulo]__[Aba])</span>
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Toda a informação gerada pela IA ou introduzida pelos utilizadores é armazenada na coleção exata correspondente ao módulo e aba de origem com identificadores universais de rastreabilidade.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[11px] font-mono font-bold">
                  {catalogTables.length} Tabelas Ativas na BD
                </span>
              </div>
            </div>

            {/* BARRA DE CRUZAMENTO UNIVERSAL DE DADOS */}
            <div className="rounded-xl border border-[#2B3B4E] bg-[#141F2B] p-4 space-y-3">
              <span className="text-xs font-bold text-amber-400 flex items-center gap-1.5 uppercase tracking-wider font-mono">
                <Search className="h-3.5 w-3.5" />
                <span>Motor de Cruzamento Universal de Dados (Cross-Reference Engine)</span>
              </span>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={crossSearchTerm}
                    onChange={(e) => setCrossSearchTerm(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCrossSearch()}
                    placeholder="Cruzar por Matrícula, NIF do Cliente, ID de Fatura, Ordem de Frete (ex: 42-TX-89, 5417088921, FT NX2026, Sonangol)..."
                    className="w-full rounded-lg border border-[#26333F] bg-[#0A1017] pl-9 pr-3 py-2 text-xs text-white font-mono placeholder-slate-500 focus:border-[#5B8FBF] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCrossSearch}
                  disabled={isCrossSearching}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs font-mono transition flex items-center justify-center gap-1.5 cursor-pointer shadow"
                >
                  <Database className="h-3.5 w-3.5" />
                  <span>{isCrossSearching ? 'A Cruzar...' : 'Cruzar em Todas as Tabelas'}</span>
                </button>
                {crossSearchResults.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCrossSearchTerm('');
                      setCrossSearchResults([]);
                    }}
                    className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition"
                  >
                    Limpar
                  </button>
                )}
              </div>

              {/* Resultados do Cruzamento de Dados */}
              {crossSearchResults.length > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-[#0C141D] p-3 space-y-2 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between text-xs font-mono text-amber-300">
                    <span>
                      ✓ {crossSearchResults.length} registo(s) correlacionado(s) encontrado(s) para o termo "{crossSearchTerm}":
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {crossSearchResults.map((rec) => (
                      <div
                        key={rec.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between p-2 rounded border border-[#212E3B] bg-[#121B24] text-xs font-mono gap-2 hover:border-[#5B8FBF]/40 transition"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sky-400">{rec.id}</span>
                            <span className="px-1.5 py-0.2 rounded text-[10px] bg-emerald-950/60 text-emerald-300 border border-emerald-500/30">
                              Tabela: {rec.table_name}
                            </span>
                            <span className="px-1.5 py-0.2 rounded text-[10px] bg-slate-800 text-slate-300">
                              {rec.record_type}
                            </span>
                          </div>
                          <div className="text-white font-sans text-xs">{rec.title || '-'}</div>
                          <div className="text-slate-400 text-[10.5px]">
                            Autor: {rec.author?.name} ({rec.author?.role}) · Data: {new Date(rec.created_at).toLocaleString('pt-AO')}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedDetailRecord(rec)}
                            className="text-[11px] text-[#5B8FBF] hover:underline whitespace-nowrap"
                          >
                            Ver Dados
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* SELETOR DE TABELA DA BASE DE DADOS */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-300 block">
                Selecione a Tabela para Visualização Relacional &amp; Auditoria:
              </span>
              <div className="flex flex-wrap gap-2">
                {catalogTables.map((t) => (
                  <button
                    key={t.table_name}
                    type="button"
                    onClick={() => setSelectedCatalogTable(t.table_name)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono transition flex items-center gap-1.5 cursor-pointer ${
                      selectedCatalogTable === t.table_name
                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300 font-bold shadow'
                        : 'bg-[#141E28] border-[#253547] text-slate-400 hover:text-white'
                    }`}
                  >
                    <Database className="h-3 w-3" />
                    <span>{t.table_name}</span>
                    <span className="px-1.5 py-0.2 rounded-full bg-black/40 text-[10px]">
                      {t.records_count || 0}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* REGISTOS DA TABELA SELECIONADA */}
            <div className="rounded-xl border border-[#212E3B] bg-[#111922] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#212E3B] pb-3">
                <div className="flex items-center gap-2">
                  <Database className="h-4 w-4 text-sky-400" />
                  <span className="text-xs font-mono font-bold text-white">
                    Tabela Ativa: <span className="text-sky-300 font-bold">{selectedCatalogTable}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => loadCorrelatedRecords(selectedCatalogTable)}
                  className="text-xs text-slate-400 hover:text-white flex items-center gap-1 font-mono"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Recarregar Tabela</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-lg border border-[#212E3B]">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-[#16212D] text-slate-300 border-b border-[#263749]">
                    <tr>
                      <th className="p-2.5">Identificador (ID)</th>
                      <th className="p-2.5">Título / Descrição</th>
                      <th className="p-2.5">Tipo Registo</th>
                      <th className="p-2.5">Origem / Autor</th>
                      <th className="p-2.5">Data / Hora</th>
                      <th className="p-2.5">Cruzamento (Refs)</th>
                      <th className="p-2.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1D2A37]">
                    {tableRecords.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-slate-500">
                          Nenhum registo gravado nesta tabela até ao momento.
                        </td>
                      </tr>
                    ) : (
                      tableRecords.map((rec) => (
                        <tr key={rec.id} className="hover:bg-[#16212E] transition">
                          <td className="p-2.5 font-bold text-sky-400">{rec.id}</td>
                          <td className="p-2.5 text-white font-sans">{rec.title || '-'}</td>
                          <td className="p-2.5">
                            <span className="px-2 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300">
                              {rec.record_type}
                            </span>
                          </td>
                          <td className="p-2.5 text-slate-300 font-sans">
                            {rec.author?.name} ({rec.author?.role})
                          </td>
                          <td className="p-2.5 text-slate-400 text-[11px]">
                            {new Date(rec.created_at).toLocaleString('pt-AO')}
                          </td>
                          <td className="p-2.5">
                            <div className="flex flex-wrap gap-1 text-[10px]">
                              {rec.cross_reference?.client_tax_id && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-900/40 text-blue-300">
                                  NIF: {rec.cross_reference.client_tax_id}
                                </span>
                              )}
                              {rec.cross_reference?.vehicle_id && (
                                <span className="px-1.5 py-0.5 rounded bg-purple-900/40 text-purple-300">
                                  Viat: {rec.cross_reference.vehicle_id}
                                </span>
                              )}
                              {rec.cross_reference?.order_id && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-900/40 text-amber-300">
                                  Ord: {rec.cross_reference.order_id}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedDetailRecord(rec)}
                              className="text-[11px] text-[#5B8FBF] hover:underline"
                            >
                              Ver JSON
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {selectedDetailRecord && (
                <div className="p-3 bg-[#080D12] rounded-lg border border-[#26333F] text-xs font-mono space-y-2 animate-in fade-in">
                  <div className="flex justify-between items-center text-slate-400 border-b border-[#212E3B] pb-2">
                    <span className="text-white font-bold">
                      Payload Completo do Registo: {selectedDetailRecord.id}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedDetailRecord(null)}
                      className="text-red-400 hover:underline"
                    >
                      Fechar
                    </button>
                  </div>
                  <pre className="text-emerald-400 max-h-48 overflow-y-auto text-[11px] p-2 bg-black/40 rounded">
                    {JSON.stringify(selectedDetailRecord, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ABA 5: MOTOR DE RACIOCÍNIO (GOOGLE GEMINI 3.8 FLASH)                      */}
      {/* ========================================================================= */}
      {activeTab === 'engine' && (
        <div className="space-y-6">
          {/* Header da Seção */}
          <div className="p-5 rounded-2xl bg-[#121B25] border border-[#233344] shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Cpu className="h-6 w-6 text-amber-400" />
                  <h2 className="text-base font-bold text-white">Motor Principal de Raciocínio Soberano</h2>
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-mono font-bold">
                    Gemini 3.8 Flash • Nuvem Dedicada
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-1 max-w-3xl leading-relaxed">
                  A inteligência executiva do Gabinete do Diretor opera com o modelo de fundação <strong>Google Gemini 3.8 Flash</strong> com Thinking de baixa latência, raciocínio analítico contínuo e acionamento soberano de intervenções no banco de dados.
                </p>
              </div>
            </div>

            {/* Card Principal do Gemini 3.8 Flash */}
            <div className="mt-5 p-5 rounded-xl border bg-amber-500/10 border-amber-500/60 shadow-lg shadow-amber-500/5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-amber-400" />
                  <h3 className="text-sm font-bold text-white">Google Gemini 3.8 Flash (Motor Ativo Soberano)</h3>
                  <span className="px-2 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                    MOTOR PRINCIPAL
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Responsável pelo processamento de linguagem natural do Diretor Geral, interpretação de diretrizes em tempo real, varredura de frotas e chamadas diretas de intervenção (imobilização de viaturas, bloqueio de condutores e abertura de Ordens de Trabalho no CMMS).
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono text-slate-300">
                  <span className="px-2 py-0.5 rounded bg-[#172330] border border-[#27384A] text-amber-300">
                    Modo: Thinking Level Low
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#172330] border border-[#27384A] text-emerald-300">
                    Latência: Ultra-Baixa (~250-400ms)
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#172330] border border-[#27384A] text-cyan-300">
                    Tool Calling: Automático
                  </span>
                </div>
              </div>

              <div className="shrink-0 flex flex-col items-end gap-1.5">
                <span className="px-3 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-mono font-bold flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                  OPERACIONAL
                </span>
                <span className="text-[10px] font-mono text-slate-400">100% Gerenciado em Nuvem</span>
              </div>
            </div>
          </div>

          {/* Painel de Estado da Chave Gemini em Nuvem */}
          <div className="p-5 rounded-2xl bg-[#121B25] border border-[#233344] shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#212E3B] pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-amber-400" />
                <h3 className="text-sm font-bold text-white">Estado da Ligação Cloud &amp; Credenciais</h3>
              </div>
              <button
                type="button"
                disabled={isCheckingCloud}
                onClick={checkCloudHealth}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1D2B3A] hover:bg-[#273B50] border border-[#304760] text-xs font-bold text-amber-300 transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isCheckingCloud ? 'animate-spin' : ''}`} />
                <span>{isCheckingCloud ? 'A Verificar...' : 'Verificar Conexão Cloud'}</span>
              </button>
            </div>

            <div
              className={`p-4 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                cloudHealth?.liveApiStatus === 'connected'
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                  : cloudHealth?.liveApiStatus === 'quota_exceeded'
                  ? 'bg-amber-500/10 border-amber-500/40 text-amber-300'
                  : cloudHealth?.configured
                  ? 'bg-sky-500/10 border-sky-500/40 text-sky-300'
                  : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
              }`}
            >
              <div className="flex items-start sm:items-center gap-3">
                {cloudHealth?.liveApiStatus === 'connected' ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
                ) : (
                  <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
                )}
                <div>
                  <div className="font-bold text-white text-xs flex items-center gap-2">
                    <span>
                      {cloudHealth?.liveApiStatus === 'connected'
                        ? 'Google Gemini 4 Hydrogen 100% Operacional!'
                        : cloudHealth?.liveApiStatus === 'quota_exceeded'
                        ? 'Chave Detectada • Saldo/Créditos Esgotados na Conta Google'
                        : cloudHealth?.liveApiStatus === 'invalid_key'
                        ? 'Chave API Inválida • Verifique Settings > Secrets'
                        : cloudHealth?.configured
                        ? 'Chave Cloud Detetada'
                        : 'Aguardando Chave Cloud'}
                    </span>
                    {cloudHealth?.configured && cloudHealth.keySource && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono">
                        {cloudHealth.keySource}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                    {cloudHealth?.liveApiStatus === 'connected'
                      ? 'O motor de inferência respondeu com sucesso aos testes de raciocínio. Comandos de linguagem natural e supervisão de frotas estão a utilizar diretamente o Gemini 4 Hydrogen.'
                      : cloudHealth?.liveApiStatus === 'quota_exceeded'
                      ? 'A chave está vinculada e o servidor a reconhece, mas a API do Google retornou limite de cota/créditos. Enquanto a cota não é recarregada no Google AI Studio, o NEXXUS ativa o motor analítico executivo de contingência com leitura em tempo real de todas as tabelas.'
                      : cloudHealth?.liveApiStatus === 'invalid_key'
                      ? 'A chave configurada foi rejeitada pela API do Google. Atualize GEMINI_API_KEY em Settings > Secrets no Google AI Studio.'
                      : 'O backend suporta GEMINI_API_KEY e GEMINI_API_KEY1 em Settings > Secrets.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`px-3 py-1 rounded-lg text-xs font-mono font-bold ${
                    cloudHealth?.liveApiStatus === 'connected'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : cloudHealth?.liveApiStatus === 'quota_exceeded'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  {cloudHealth?.liveApiStatus === 'connected'
                    ? 'GEMINI LIVE: ATIVO'
                    : cloudHealth?.liveApiStatus === 'quota_exceeded'
                    ? 'COTA: REQUER RECARGA'
                    : cloudHealth?.liveApiStatus === 'invalid_key'
                    ? 'CHAVE INVÁLIDA'
                    : 'STATUS: PENDENTE'}
                </span>
              </div>
            </div>
          </div>

          {/* Capacidades Ativas do Orquestrador com Gemini Flash */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-[#121B25] border border-[#233344] space-y-2">
              <div className="flex items-center gap-2 text-amber-400 font-bold text-xs">
                <ShieldAlert className="h-4 w-4" />
                <span>Supervisão Proativa de Segurança</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Varredura contínua de check-lists VOR em componentes vitais de travagem, direção e pneus, acionando imobilização instantânea caso haja inconformidades.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#121B25] border border-[#233344] space-y-2">
              <div className="flex items-center gap-2 text-cyan-400 font-bold text-xs">
                <Users className="h-4 w-4" />
                <span>Gestão Regulamentar de Motoristas</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Monitorização da jornada de condução contínua (alerta aos 8h e bloqueio aos 9h com imposição de 11h de repouso obrigatório).
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#121B25] border border-[#233344] space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs">
                <Wrench className="h-4 w-4" />
                <span>CMMS &amp; Oficina Baía de Viana</span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Abertura imediata de Ordens de Trabalho (OT) no sistema de manutenção integrada, avisando a equipa no canal interno de rádio.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: NOVA DIRETRIZ OPERACIONAL PERMANENTE (DIRETRIZ 4)                  */}
      {/* ========================================================================= */}
      {showNewRuleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl rounded-2xl border border-amber-500/40 bg-[#121B25] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#243343] pb-3">
              <div className="flex items-center gap-2">
                <FileCheck className="h-5 w-5 text-amber-400" />
                <h3 className="text-base font-bold text-white">Nova Diretriz Operacional do Diretor</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowNewRuleModal(false)}
                className="text-slate-400 hover:text-white transition cursor-pointer text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateRule} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-300 font-bold mb-1">Título da Diretriz</label>
                <input
                  type="text"
                  required
                  value={newRuleTitle}
                  onChange={(e) => setNewRuleTitle(e.target.value)}
                  placeholder="Ex: Tolerância Zero para Excesso de Velocidade na EN100"
                  className="w-full rounded-xl bg-[#0C131A] border border-[#263749] p-2.5 text-white placeholder-slate-400 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-bold mb-1">Categoria Operacional</label>
                  <select
                    value={newRuleCategory}
                    onChange={(e) => setNewRuleCategory(e.target.value as DirectorRuleCategory)}
                    className="w-full rounded-xl bg-[#0C131A] border border-[#263749] p-2.5 text-white focus:border-amber-500 focus:outline-none"
                  >
                    <option value="seguranca">Segurança Rodoviária</option>
                    <option value="frota">Gestão de Frota</option>
                    <option value="cmms">Oficina &amp; Manutenção</option>
                    <option value="rh">Recursos Humanos / Motoristas</option>
                    <option value="financeiro">Financeiro / Margem de Frete</option>
                    <option value="geral">Geral</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-300 font-bold mb-1">Modo de Ação</label>
                  <select
                    value={newRuleAutoExecute ? 'auto' : 'manual'}
                    onChange={(e) => setNewRuleAutoExecute(e.target.value === 'auto')}
                    className="w-full rounded-xl bg-[#0C131A] border border-[#263749] p-2.5 text-white focus:border-amber-500 focus:outline-none"
                  >
                    <option value="auto">⚡ Intervenção Autônoma Direta</option>
                    <option value="manual">🛡️ Requer Confirmação Prévia</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-bold mb-1">
                  Instrução Operacional / Regra que a IA deve executar:
                </label>
                <textarea
                  required
                  rows={4}
                  value={newRulePrompt}
                  onChange={(e) => setNewRulePrompt(e.target.value)}
                  placeholder="Ex: Se um camião exceder 85 km/h por mais de 5 minutos, emitir aviso sonoro na cabine, reduzir o bónus eco do motorista e notificar o despacho de tráfego."
                  className="w-full rounded-xl bg-[#0C131A] border border-[#263749] p-2.5 text-white placeholder-slate-400 focus:border-amber-500 focus:outline-none leading-relaxed"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#243343]">
                <button
                  type="button"
                  onClick={() => setShowNewRuleModal(false)}
                  className="px-4 py-2 rounded-xl bg-[#1A2533] hover:bg-[#253447] text-slate-300 text-xs font-bold transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition cursor-pointer shadow"
                >
                  Salvar e Ativar Diretriz
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
