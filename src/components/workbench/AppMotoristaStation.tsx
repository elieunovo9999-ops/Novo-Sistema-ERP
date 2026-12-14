import React, { useState, useEffect } from 'react';
import {
  Smartphone,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  Clock,
  FileCheck,
  Send,
  Truck,
  ShieldAlert,
  ArrowRight,
  PenTool,
  MessageSquare,
  Users,
  Wrench,
  Radio,
  Check,
  Wallet,
  FileText,
} from 'lucide-react';
import { TransportOrder, NexxusUser, InternalMessage } from '../../types';
import { orderService } from '../../services/orderService';
import { incidentService } from '../../services/incidentService';
import { messageService } from '../../services/messageService';
import { TransportDocumentsModal } from '../modals/TransportDocumentsModal';
import { CashAdvanceModal } from '../modals/CashAdvanceModal';

interface AppMotoristaStationProps {
  orders: TransportOrder[];
  vehicles?: any[];
  drivers?: any[];
  currentUser?: NexxusUser | null;
  onRefresh: () => void;
  onNavigateModule: (id: string) => void;
  showToast: (msg: string) => void;
}

export const AppMotoristaStation: React.FC<AppMotoristaStationProps> = ({
  orders,
  vehicles = [],
  drivers = [],
  currentUser,
  onRefresh,
  onNavigateModule,
  showToast,
}) => {
  // Find orders currently in transit or dispatched
  const activeTrips = orders.filter((o) => o.status === 'em_transito' || o.status === 'pago');
  const [selectedOrderId, setSelectedOrderId] = useState<string>(activeTrips[0]?.id || '');
  const activeOrder = orders.find((o) => o.id === selectedOrderId) || activeTrips[0];

  // Stage progress state for the driver trip simulation
  const [currentStage, setCurrentStage] = useState<number>(2); // 0: A caminho da recolha, 1: A carregar, 2: Em Trânsito, 3: Chegada ao destino, 4: Entregue

  // Modals for Part 2 & Part 3 (Fundo de Maneio & Documentos Oficiais)
  const [showCashModal, setShowCashModal] = useState(false);
  const [showDocsModal, setShowDocsModal] = useState(false);

  // Mensagens em tempo real para comunicação com a Direção Geral
  const [messages, setMessages] = useState<InternalMessage[]>(() => messageService.getAllMessages());
  const [quickDirectorReply, setQuickDirectorReply] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  useEffect(() => {
    const unsub = messageService.subscribe(setMessages);
    return unsub;
  }, []);

  const driverId = currentUser?.id || 'user-mot-tiago';
  const driverEmpNo = currentUser?.employeeNumber || 'MOT-001';

  // Mensagens trocadas com o Diretor Geral Eliseu Makai
  const directorMessages = messages.filter((m) => {
    const isFromDirector =
      m.senderRole === 'diretor_geral' ||
      m.senderId === 'emp-dir-01' ||
      m.senderId === 'user-dir-eliseu' ||
      (Boolean(m.senderName) && m.senderName.toLowerCase().includes('eliseu'));

    const isToDriver =
      m.recipientId === driverId ||
      m.recipientEmployeeNumber === driverEmpNo ||
      (Boolean(currentUser?.name) && m.recipientName === currentUser?.name);

    const isFromDriver =
      m.senderId === driverId ||
      m.senderEmployeeNumber === driverEmpNo ||
      (Boolean(currentUser?.name) && m.senderName === currentUser?.name);

    const isToDirector =
      m.recipientId === 'emp-dir-01' ||
      m.recipientId === 'user-dir-eliseu' ||
      m.recipientRole === 'diretor_geral' ||
      (Boolean(m.recipientName) && m.recipientName.toLowerCase().includes('eliseu'));

    return (isFromDirector && isToDriver) || (isFromDriver && isToDirector);
  });

  const unreadFromDirector = directorMessages.filter(
    (m) =>
      (!m.readBy || !m.readBy.includes(driverId)) &&
      (m.recipientId === driverId || m.recipientEmployeeNumber === driverEmpNo)
  ).length;

  const handleSendDirectorQuickReply = async (textToSend?: string) => {
    const text = (textToSend || quickDirectorReply).trim();
    if (!text) return;
    setSendingReply(true);
    try {
      await messageService.sendMessage({
        senderId: currentUser?.id || 'user-mot-tiago',
        senderName: currentUser?.name || 'Tiago Manuel Ferreira',
        senderRole: currentUser?.role || 'motorista',
        senderRoleTitle: currentUser?.roleTitle || 'Motorista de Pesados TIR',
        senderDepartment: currentUser?.department || 'Motoristas & Transporte',
        senderEmployeeNumber: currentUser?.employeeNumber || 'MOT-001',
        senderAvatarInitials: currentUser?.avatarInitials || 'TF',
        recipientId: 'emp-dir-01',
        recipientName: 'Eliseu Makai',
        recipientEmployeeNumber: 'DIR-001',
        content: text,
        priority: 'normal',
        contextRef: {
          type: 'viagem',
          id: activeOrder?.id || 'ORD-001',
          label: `Viagem: ${activeOrder?.originCity || 'Luanda'} → ${activeOrder?.destinationCity || 'Lobito'}`,
        },
      });
      setQuickDirectorReply('');
      showToast('✓ Mensagem enviada diretamente à Direção Geral!');
    } catch (err: any) {
      showToast(`Erro ao enviar: ${err?.message}`);
    } finally {
      setSendingReply(false);
    }
  };

  // Electronic POD Modal state
  const [showPodModal, setShowPodModal] = useState(false);
  const [receiverName, setReceiverName] = useState('João Pedro Ramos');
  const [receiverDocId, setReceiverDocId] = useState('14285921-8-ZZ7');
  const [podNotes, setPodNotes] = useState('33 Paletes conferidas sem danos na fita de selagem. Temperatura +2.8ºC.');
  const [signingPod, setSigningPod] = useState(false);

  // SOS Incident state
  const [showSosModal, setShowSosModal] = useState(false);
  const [sosType, setSosType] = useState<'AVARIA_MECANICA' | 'EXCESSO_VELOCIDADE' | 'FADIGA_SENSOR' | 'DESVIO_ROTA'>('AVARIA_MECANICA');
  const [sosDesc, setSosDesc] = useState('Fuga de ar comprimido no circuito pneumático do reboque e perda de pressão.');
  const [sosLocation, setSosLocation] = useState('A1 km 142 (Área de Serviço de Pombal)');
  const [reportingSos, setReportingSos] = useState(false);

  const stages = [
    'A Caminho da Recolha',
    'Carga em Andamento',
    'Em Trânsito na Autoestrada',
    'Chegada ao Ponto de Descarga',
    'Descarga Concluída & Assinatura POD',
  ];

  const handleAdvanceStage = () => {
    if (currentStage < 3) {
      setCurrentStage((prev) => prev + 1);
      showToast(`Etapa atualizada: ${stages[currentStage + 1]}! Notificação enviada para o Portal do Cliente.`);
    } else if (currentStage === 3) {
      // Prompt for POD signature
      setShowPodModal(true);
    }
  };

  const handleConfirmPod = async () => {
    if (!activeOrder) return;
    setSigningPod(true);
    try {
      await orderService.updateOrderStatus(activeOrder.id, 'entregue');
      onRefresh();
      setCurrentStage(4);
      setShowPodModal(false);
      showToast(
        `Prova Eletrónica de Entrega (POD) confirmada e assinada por ${receiverName}! Envio ${activeOrder.trackingCode} marcado como ENTREGUE.`
      );
    } catch (err: any) {
      showToast(`Erro ao confirmar entrega: ${err.message}`);
    } finally {
      setSigningPod(false);
    }
  };

  const handleReportSos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    setReportingSos(true);
    try {
      await incidentService.reportIncident(
        activeOrder.assignedVehicleId || 'veh-01',
        sosType,
        'CRITICA',
        sosDesc,
        sosLocation,
        activeOrder.assignedDriverId || 'drv-01'
      );
      onRefresh();
      setShowSosModal(false);
      showToast(
        `🚨 Incidente crítico reportado com sucesso! A IA Mestre e o Core foram acionados para contingência.`
      );
    } catch (err: any) {
      showToast(`Erro ao reportar SOS: ${err.message}`);
    } finally {
      setReportingSos(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Station Header */}
      <div className="rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#26333F] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#6FA37A]" />
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#6FA37A]">
                Módulo 05 · Cluster Operação
              </span>
            </div>
            <h2 className="text-lg font-bold text-white mt-1">App do Motorista — Terminal Móvel de Bordo</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Interface móvel do condutor: receção de manifesto, atualização de status de entrega, POD e reporte de emergência.
            </p>
          </div>
        </div>

        {/* Mobile Device Cockpit Frame */}
        <div className="mt-5 max-w-xl mx-auto rounded-2xl border-4 border-[#26333F] bg-[#0E151E] p-4 shadow-2xl space-y-4">
          {/* Simulated Mobile Status Bar */}
          <div className="flex justify-between items-center text-[10px] font-mono text-slate-400 border-b border-[#1D2933] pb-2">
            <span className="font-bold text-white flex items-center gap-1">
              <Smartphone className="h-3 w-3 text-emerald-400" />
              NEXXUS Driver v3.4 · Modo Operacional
            </span>
            <div className="flex items-center gap-2">
              <span className="text-emerald-400">4G LTE • 98%</span>
              <span>14:32</span>
            </div>
          </div>

          {activeOrder ? (
            <div className="space-y-4 font-sans text-xs">
              {/* Active Manifest Banner */}
              <div className="rounded-xl bg-[#182430] border border-[#26333F] p-4 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-mono font-bold text-[#6FA37A]">
                    MANIFESTO DIGITAL: {activeOrder.trackingCode}
                  </span>
                  <span className="rounded bg-sky-500/20 text-sky-300 px-2 py-0.5 font-mono text-[10px] font-bold">
                    {activeOrder.status}
                  </span>
                </div>

                <div className="text-sm font-bold text-white">{activeOrder.clientName}</div>

                <div className="space-y-2 border-t border-[#26333F] pt-2 font-mono text-[11px]">
                  <div className="flex items-center gap-2 text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-emerald-400 flex-shrink-0" />
                    <span>Recolha: <strong>{activeOrder.originCity}</strong></span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-300">
                    <MapPin className="h-3.5 w-3.5 text-rose-400 flex-shrink-0" />
                    <span>Entrega: <strong>{activeOrder.destinationCity}</strong></span>
                  </div>
                  <div className="flex justify-between text-slate-400 pt-1">
                    <span>Mercadoria: {activeOrder.cargoDescription}</span>
                    <span>{activeOrder.cargoWeightTon} Ton</span>
                  </div>
                </div>

                {/* Direct Action Buttons for Driver: Cash Advance & Transport Docs */}
                <div className="grid grid-cols-2 gap-2 border-t border-[#26333F] pt-3">
                  <button
                    onClick={() => setShowCashModal(true)}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-[#2A2315] hover:bg-[#3D321D] border border-amber-500/40 text-amber-300 py-2 px-2 text-xs font-bold transition cursor-pointer"
                  >
                    <Wallet className="h-3.5 w-3.5 text-amber-400" />
                    <span>Fundo de Maneio</span>
                  </button>

                  <button
                    onClick={() => setShowDocsModal(true)}
                    className="flex items-center justify-center gap-1.5 rounded-lg bg-[#14291F] hover:bg-[#1C3B2D] border border-emerald-500/40 text-emerald-300 py-2 px-2 text-xs font-bold transition cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Documentos &amp; POD</span>
                  </button>
                </div>
              </div>

              {/* Progress Milestones Stepper */}
              <div className="rounded-xl bg-[#182430] border border-[#26333F] p-4 space-y-3">
                <span className="text-slate-300 font-bold uppercase text-[11px] tracking-wider block">
                  Etapa Atual da Viagem
                </span>

                <div className="space-y-2">
                  {stages.map((stg, idx) => {
                    const isPassed = currentStage > idx;
                    const isCurrent = currentStage === idx;
                    return (
                      <div
                        key={stg}
                        className={`flex items-center gap-3 p-2 rounded-lg text-xs font-mono transition ${
                          isCurrent
                            ? 'bg-[#6FA37A]/20 border border-[#6FA37A]/50 text-white font-bold'
                            : isPassed
                            ? 'bg-emerald-950/20 text-emerald-400'
                            : 'text-slate-500'
                        }`}
                      >
                        <div
                          className={`h-5 w-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                            isCurrent
                              ? 'bg-[#6FA37A] text-white'
                              : isPassed
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#26333F] text-slate-400'
                          }`}
                        >
                          {isPassed ? '✓' : idx + 1}
                        </div>
                        <span>{stg}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Driver Action Button */}
                {currentStage < 4 ? (
                  <button
                    onClick={handleAdvanceStage}
                    className="w-full rounded-lg bg-[#6FA37A] hover:bg-[#5E8E68] py-2.5 text-white font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-emerald-950"
                  >
                    <span>Avançar para: {stages[currentStage + 1] || 'Concluir'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <div className="rounded-lg bg-emerald-900/30 border border-emerald-500/40 p-3 text-center text-emerald-300 text-xs font-bold">
                    ✓ Viagem concluída e Prova Eletrónica de Entrega (POD) assinada!
                  </div>
                )}
              </div>

              {/* Comunicação Inter-Departamental Direta de Bordo */}
              <div className="rounded-xl bg-[#141E2A] border border-[#263749] p-3 space-y-3 font-sans text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-200 flex items-center gap-1.5 text-xs">
                    <MessageSquare className="h-4 w-4 text-emerald-400" />
                    <span>Rádio &amp; Mensagens de Bordo (Tempo Real Cross-Device)</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {unreadFromDirector > 0 && (
                      <span className="text-[10px] text-amber-300 font-mono font-bold bg-amber-500/20 px-1.5 py-0.5 rounded border border-amber-500/40 animate-pulse">
                        {unreadFromDirector} nova(s) da Direção
                      </span>
                    )}
                    <span className="text-[10px] text-emerald-400 font-mono font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                      Sincronizado
                    </span>
                  </div>
                </div>

                {/* PAINEL EM TEMPO REAL: MENSAGENS COM O DIRETOR GERAL */}
                <div className="rounded-lg bg-[#0E1620] border border-[#233345] p-2.5 space-y-2">
                  <div className="flex items-center justify-between border-b border-[#1E2C3B] pb-1.5">
                    <div className="flex items-center gap-2">
                      <div className="h-6 w-6 rounded bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center font-bold text-[10px] text-emerald-400">
                        EM
                      </div>
                      <div>
                        <span className="font-bold text-[11px] text-white">Diretor Geral · Eliseu Makai</span>
                        <span className="text-[9.5px] text-slate-400 block -mt-0.5">Canal Executivo de Tráfego</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        window.dispatchEvent(
                          new CustomEvent('nexxus-open-messenger', {
                            detail: {
                              recipientId: 'emp-dir-01',
                              contextRef: {
                                type: 'viagem',
                                id: activeOrder?.id || 'VIAGEM',
                                label: `Viagem: ${activeOrder?.originCity} → ${activeOrder?.destinationCity}`,
                              },
                            },
                          })
                        );
                      }}
                      className="text-[10px] text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 px-2 py-0.5 rounded border border-emerald-500/30 transition cursor-pointer"
                    >
                      Abrir Chat Completo →
                    </button>
                  </div>

                  {/* Feed de mensagens recentes com o Diretor */}
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                    {directorMessages.length === 0 ? (
                      <p className="text-[10.5px] text-slate-400 italic py-1">
                        Nenhuma mensagem direta recente entre o Diretor Geral e este terminal. Pode escrever abaixo para responder ou iniciar contacto.
                      </p>
                    ) : (
                      directorMessages.slice(-3).map((msg) => {
                        const isFromDir =
                          msg.senderRole === 'diretor_geral' ||
                          msg.senderId === 'emp-dir-01' ||
                          (Boolean(msg.senderName) && msg.senderName.toLowerCase().includes('eliseu'));

                        return (
                          <div
                            key={msg.id}
                            className={`p-2 rounded-lg text-[11px] ${
                              isFromDir
                                ? 'bg-[#182838] border border-emerald-500/30 text-emerald-100 ml-0 mr-4'
                                : 'bg-[#151F2A] border border-[#2B3E52] text-slate-200 ml-4 mr-0'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[9.5px] text-slate-400 mb-0.5">
                              <span className="font-bold text-white">
                                {isFromDir ? '👔 Eliseu Makai (Diretor Geral)' : '🚛 Você (Motorista)'}
                              </span>
                              <span>
                                {msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                              </span>
                            </div>
                            <p className="leading-relaxed">{msg.content}</p>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Resposta Rápida Direta do Motorista no Telemóvel */}
                  <div className="pt-1 space-y-1.5">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        placeholder="Responder à Direção Geral..."
                        value={quickDirectorReply}
                        onChange={(e) => setQuickDirectorReply(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSendDirectorQuickReply();
                        }}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#141E2A] border border-[#263749] text-white text-[11px] placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleSendDirectorQuickReply()}
                        disabled={sendingReply || !quickDirectorReply.trim()}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-[11px] flex items-center gap-1 transition cursor-pointer shrink-0"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Enviar</span>
                      </button>
                    </div>

                    {/* Botões de Ação Rápida com 1 Toque */}
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleSendDirectorQuickReply('Ciente da instrução. A prosseguir com a viagem em segurança.')}
                        disabled={sendingReply}
                        className="px-2 py-1 rounded bg-[#1B2937] hover:bg-[#223548] border border-[#2D4359] text-[10px] text-slate-300 hover:text-white transition cursor-pointer flex items-center gap-1"
                      >
                        <Check className="h-3 w-3 text-emerald-400" />
                        <span>Ciente da instrução</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSendDirectorQuickReply('A chegar ao destino para início da descarga.')}
                        disabled={sendingReply}
                        className="px-2 py-1 rounded bg-[#1B2937] hover:bg-[#223548] border border-[#2D4359] text-[10px] text-slate-300 hover:text-white transition cursor-pointer"
                      >
                        <span>A chegar ao destino</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSendDirectorQuickReply('Trânsito intenso na via. Previsão de atraso de 30 minutos.')}
                        disabled={sendingReply}
                        className="px-2 py-1 rounded bg-[#1B2937] hover:bg-[#223548] border border-[#2D4359] text-[10px] text-slate-300 hover:text-white transition cursor-pointer"
                      >
                        <span>Aviso de Atraso</span>
                      </button>
                    </div>
                  </div>
                </div>

                <p className="text-[10.5px] text-slate-400">
                  Ou contacte os outros departamentos operacionais em direto:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      window.dispatchEvent(
                        new CustomEvent('nexxus-open-messenger', {
                          detail: {
                            recipientId: 'emp-dir-01',
                            contextRef: {
                              type: 'viagem',
                              id: activeOrder?.id || 'VIAGEM',
                              label: `Viagem: ${activeOrder?.originCity} → ${activeOrder?.destinationCity}`,
                            },
                          },
                        })
                      );
                    }}
                    className="p-2 rounded-lg bg-[#14231E] hover:bg-[#1C332B] border border-emerald-500/40 text-left text-slate-200 hover:text-white transition cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-400">
                      <MessageSquare className="h-3.5 w-3.5" />
                      <span>Direção Geral</span>
                    </div>
                    <span className="text-[10px] text-slate-400 block mt-0.5">Eliseu Makai</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      window.dispatchEvent(
                        new CustomEvent('nexxus-open-messenger', {
                          detail: {
                            recipientId: 'emp-mec-01',
                            contextRef: {
                              type: 'veiculo',
                              id: 'LD-45-88-HX',
                              label: 'Viatura Scania R500 (LD-45-88-HX)',
                            },
                          },
                        })
                      );
                    }}
                    className="p-2 rounded-lg bg-[#182534] hover:bg-[#213346] border border-[#2B3D50] text-left text-slate-200 hover:text-white transition cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#E2711D]">
                      <Wrench className="h-3.5 w-3.5" />
                      <span>Oficina CMMS</span>
                    </div>
                    <span className="text-[10px] text-slate-400 block mt-0.5">Avarias &amp; Peças</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      window.dispatchEvent(
                        new CustomEvent('nexxus-open-messenger', {
                          detail: {
                            recipientId: 'emp-rh-01',
                            contextRef: {
                              type: 'rh',
                              id: 'MOT-001',
                              label: 'Motorista & Recursos Humanos',
                            },
                          },
                        })
                      );
                    }}
                    className="p-2 rounded-lg bg-[#182534] hover:bg-[#213346] border border-[#2B3D50] text-left text-slate-200 hover:text-white transition cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-purple-400">
                      <Users className="h-3.5 w-3.5" />
                      <span>Recursos Humanos</span>
                    </div>
                    <span className="text-[10px] text-slate-400 block mt-0.5">Diárias TIR &amp; Seguro</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      window.dispatchEvent(
                        new CustomEvent('nexxus-open-messenger', {
                          detail: {
                            channel: 'operacoes',
                            contextRef: {
                              type: 'viagem',
                              id: activeOrder?.id || 'VIAGEM',
                              label: `Viagem: ${activeOrder?.originCity} → ${activeOrder?.destinationCity}`,
                            },
                          },
                        })
                      );
                    }}
                    className="p-2 rounded-lg bg-[#182534] hover:bg-[#213346] border border-[#2B3D50] text-left text-slate-200 hover:text-white transition cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-400">
                      <Radio className="h-3.5 w-3.5" />
                      <span>Despacho Tráfego</span>
                    </div>
                    <span className="text-[10px] text-slate-400 block mt-0.5">Postos &amp; Rota</span>
                  </button>
                </div>
              </div>

              {/* Road Emergency / SOS Button (Sends to Ocorrências) */}
              <button
                onClick={() => setShowSosModal(true)}
                className="w-full rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/50 p-3 text-rose-300 font-bold text-xs transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShieldAlert className="h-4 w-4 text-rose-400 animate-pulse" />
                <span>🚨 Reportar Incidente em Rota / SOS na Autoestrada</span>
              </button>
            </div>
          ) : (
            <div className="p-8 text-center text-slate-500 text-xs font-mono">
              Nenhuma viagem em curso atribuída a este terminal de motorista.
            </div>
          )}
        </div>
      </div>

      {/* MODAL: Electronic POD Signature */}
      {showPodModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-[#26333F] bg-[#131C24] p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-[#26333F] pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <FileCheck className="h-4 w-4 text-emerald-400" />
                Assinatura de Prova de Entrega (POD Digital)
              </h3>
              <button
                onClick={() => setShowPodModal(false)}
                className="text-slate-400 hover:text-white font-mono text-xs"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 font-sans text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Nome do Recebedor no Destino:</label>
                <input
                  type="text"
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-[#6FA37A] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Documento de Identificação (CC / Passaporte):</label>
                <input
                  type="text"
                  value={receiverDocId}
                  onChange={(e) => setReceiverDocId(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-[#6FA37A] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Notas / Reserva de Descarga:</label>
                <textarea
                  value={podNotes}
                  onChange={(e) => setPodNotes(e.target.value)}
                  rows={2}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-[#6FA37A] focus:outline-none"
                />
              </div>

              {/* Simulated Signature Pad */}
              <div>
                <label className="text-slate-400 block mb-1 flex items-center gap-1">
                  <PenTool className="h-3 w-3 text-emerald-400" />
                  Assinatura Digital no Ecrã:
                </label>
                <div className="h-24 rounded border border-dashed border-[#26333F] bg-[#0B1119] flex items-center justify-center text-slate-500 font-mono text-[11px] select-none italic">
                  [ Assinatura Biométrica Certificada por Carimbo Temporal ]
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPodModal(false)}
                  className="flex-1 rounded border border-[#26333F] bg-[#182430] py-2 text-slate-300 hover:bg-[#26333F] transition font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPod}
                  disabled={signingPod}
                  className="flex-1 rounded bg-emerald-600 hover:bg-emerald-500 py-2 text-white font-bold transition shadow"
                >
                  {signingPod ? 'A autenticar...' : 'Confirmar & Finalizar POD'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SOS / Emergency Incident Reporting (Sends to Ocorrências) */}
      {showSosModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-rose-500/40 bg-[#131C24] p-5 shadow-2xl space-y-4">
            <div className="flex justify-between items-center border-b border-[#26333F] pb-3">
              <h3 className="text-sm font-bold text-rose-400 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" />
                Reporte de Incidente em Rota (Para Ocorrências)
              </h3>
              <button
                onClick={() => setShowSosModal(false)}
                className="text-slate-400 hover:text-white font-mono text-xs"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleReportSos} className="space-y-3 font-sans text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Tipo de Incidente:</label>
                <select
                  value={sosType}
                  onChange={(e) => setSosType(e.target.value as any)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white font-mono focus:border-rose-500 focus:outline-none"
                >
                  <option value="AVARIA_MECANICA">Avaria Mecânica / Travões / Motor</option>
                  <option value="DESVIO_ROTA">Corte de Estrada / Trânsito / Desvio</option>
                  <option value="FADIGA_SENSOR">Fadiga Excessiva / Paragem Necessária</option>
                  <option value="EXCESSO_VELOCIDADE">Alerta de Telemetria / Sensor</option>
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Localização Exata na Estrada:</label>
                <input
                  type="text"
                  value={sosLocation}
                  onChange={(e) => setSosLocation(e.target.value)}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-rose-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-slate-400 block mb-1">Descrição do Problema:</label>
                <textarea
                  value={sosDesc}
                  onChange={(e) => setSosDesc(e.target.value)}
                  rows={3}
                  className="w-full rounded border border-[#26333F] bg-[#0B1119] px-3 py-2 text-white focus:border-rose-500 focus:outline-none"
                  required
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSosModal(false)}
                  className="flex-1 rounded border border-[#26333F] bg-[#182430] py-2 text-slate-300 hover:bg-[#26333F] transition font-bold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={reportingSos}
                  className="flex-1 rounded bg-rose-600 hover:bg-rose-500 py-2 text-white font-bold transition shadow-lg shadow-rose-950"
                >
                  {reportingSos ? 'A enviar...' : 'Enviar Alerta SOS'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fundo de Maneio de Viagem do Motorista */}
      {showCashModal && activeOrder && (
        <CashAdvanceModal
          order={activeOrder}
          driverName={currentUser?.name || 'Motorista de Bordo'}
          onClose={() => setShowCashModal(false)}
          showToast={showToast}
          userRole="motorista"
        />
      )}

      {/* Documentos Oficiais & POD */}
      {showDocsModal && activeOrder && (
        <TransportDocumentsModal
          order={activeOrder}
          initialTab={currentStage >= 4 ? 'pod' : 'guia'}
          onClose={() => setShowDocsModal(false)}
          showToast={showToast}
        />
      )}
    </div>
  );
};
