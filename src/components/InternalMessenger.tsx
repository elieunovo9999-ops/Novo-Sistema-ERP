import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Send,
  Users,
  Hash,
  X,
  Clock,
  AlertCircle,
  CheckCheck,
  Search,
  Truck,
  Wrench,
  ShieldCheck,
  ChevronRight,
  ChevronLeft,
  Briefcase,
  Paperclip,
  Tag,
  Radio,
  Minimize2,
  Maximize2,
  Bell,
  Sparkles,
  Info,
} from 'lucide-react';
import { InternalMessage, NexxusUser, UserRole } from '../types';
import { messageService } from '../services/messageService';
import { employeeService } from '../services/employeeService';
import { fleetService } from '../services/fleetService';

interface InternalMessengerProps {
  currentUser: NexxusUser;
  isOpen: boolean;
  onClose: () => void;
  initialRecipientId?: string | null;
  initialChannel?: string | null;
  initialContextRef?: {
    type: 'veiculo' | 'ordem_trabalho' | 'viagem' | 'rh';
    id: string;
    label: string;
  } | null;
}

const CHANNELS = [
  { id: 'geral', label: 'Canal Geral (Todos)', desc: 'Comunicações abertas da transportadora', icon: Hash, badge: 'Empresa' },
  { id: 'oficina', label: 'Oficina & CMMS', desc: 'Avarias mecânicas, peças e reparações', icon: Wrench, badge: 'CMMS' },
  { id: 'motoristas', label: 'Motoristas & Tráfego', desc: 'Avisos de rotas, abastecimento e estrada', icon: Truck, badge: 'Frota' },
  { id: 'operacoes', label: 'Operações & Despacho', desc: 'Coordenação de cargas e clientes', icon: Radio, badge: 'Despacho' },
  { id: 'rh', label: 'Recursos Humanos & Pessoal', desc: 'Contratos, seguros, assiduidade e documentos', icon: Briefcase, badge: 'RH' },
  { id: 'comercial', label: 'Comercial & Faturação AGT', desc: 'Cotações e emissão de guias/faturas', icon: ShieldCheck, badge: 'Comercial' },
];

export const InternalMessenger: React.FC<InternalMessengerProps> = ({
  currentUser,
  isOpen,
  onClose,
  initialRecipientId,
  initialChannel,
  initialContextRef,
}) => {
  const [messages, setMessages] = useState<InternalMessage[]>(() => messageService.getAllMessages());
  const [employees, setEmployees] = useState<NexxusUser[]>(() => employeeService.getAll());
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'direct' | 'channels'>('direct');
  const [selectedRecipientId, setSelectedRecipientId] = useState<string | null>(() => {
    if (initialRecipientId) return initialRecipientId;
    const all = employeeService.getAll();
    const other = all.find((e) => e.id !== currentUser.id) || all[0];
    return other ? other.id : null;
  });
  const [selectedChannel, setSelectedChannel] = useState<string | null>(initialChannel || 'geral');
  const [searchTerm, setSearchTerm] = useState('');
  const [messageText, setMessageText] = useState('');
  const [priority, setPriority] = useState<'normal' | 'urgente' | 'informativo'>('normal');
  const [showAttachContext, setShowAttachContext] = useState(false);
  const [selectedContext, setSelectedContext] = useState<{
    type: 'veiculo' | 'ordem_trabalho' | 'viagem' | 'rh';
    id: string;
    label: string;
  } | null>(initialContextRef || null);
  const [mobileView, setMobileView] = useState<'list' | 'chat'>(initialRecipientId || initialChannel ? 'chat' : 'list');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Carregar lista de colaboradores
  useEffect(() => {
    const list = employeeService.getAll();
    setEmployees(list);
    fleetService.getVehicles().then(setVehicles).catch(() => {});
  }, [isOpen]);

  // Subscrever às mensagens em tempo real
  useEffect(() => {
    const unsubscribe = messageService.subscribe((updated) => {
      setMessages(updated);
    });
    return unsubscribe;
  }, []);

  // Se houver recipient ou channel inicial ao abrir
  useEffect(() => {
    if (initialRecipientId) {
      setSelectedRecipientId(initialRecipientId);
      setActiveTab('direct');
      setMobileView('chat');
    } else if (initialChannel) {
      setSelectedChannel(initialChannel);
      setActiveTab('channels');
      setMobileView('chat');
    } else {
      if (!selectedRecipientId && employees.length > 0) {
        const other = employees.find((e) => e.id !== currentUser.id) || employees[0];
        if (other) setSelectedRecipientId(other.id);
      }
    }
    if (initialContextRef) {
      setSelectedContext(initialContextRef);
    }
  }, [initialRecipientId, initialChannel, initialContextRef, isOpen]);

  // Se nenhum destinatário estiver selecionado na aba direta, selecionar o primeiro colega disponível
  useEffect(() => {
    if (activeTab === 'direct' && !selectedRecipientId && employees.length > 0) {
      const other = employees.find((e) => e.id !== currentUser.id) || employees[0];
      if (other) setSelectedRecipientId(other.id);
    }
  }, [activeTab, selectedRecipientId, employees, currentUser.id]);

  // Rolar para a última mensagem ao mudar conversa
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      // Marcar mensagens desta conversa como lidas
      markCurrentConversationRead();
    }
  }, [selectedRecipientId, selectedChannel, messages, isOpen]);

  const markCurrentConversationRead = () => {
    const relevantIds: string[] = [];
    if (activeTab === 'direct' && selectedRecipientId) {
      messages.forEach((m) => {
        if (
          m.recipientId === currentUser.id &&
          m.senderId === selectedRecipientId &&
          (!m.readBy || !m.readBy.includes(currentUser.id))
        ) {
          relevantIds.push(m.id);
        }
      });
    } else if (activeTab === 'channels' && selectedChannel) {
      messages.forEach((m) => {
        if (
          m.channel === selectedChannel &&
          m.senderId !== currentUser.id &&
          (!m.readBy || !m.readBy.includes(currentUser.id))
        ) {
          relevantIds.push(m.id);
        }
      });
    }

    if (relevantIds.length > 0) {
      messageService.markAsRead(relevantIds, currentUser.id);
    }
  };

  if (!isOpen) return null;

  // Filtrar conversas diretas
  const filteredEmployees = employees.filter((emp) => {
    if (emp.id === currentUser.id) return false;
    const term = searchTerm.toLowerCase();
    return (
      emp.name.toLowerCase().includes(term) ||
      emp.roleTitle.toLowerCase().includes(term) ||
      emp.department.toLowerCase().includes(term) ||
      (emp.employeeNumber && emp.employeeNumber.toLowerCase().includes(term))
    );
  });

  const selectedRecipient = employees.find((e) => e.id === selectedRecipientId);
  const activeChannelObj = CHANNELS.find((c) => c.id === selectedChannel);

  // Mensagens da conversa atual
  const currentMessages = messages.filter((m) => {
    if (activeTab === 'direct' && selectedRecipientId) {
      const recipient = selectedRecipient || employees.find((e) => e.id === selectedRecipientId);

      const isSenderMe =
        m.senderId === currentUser.id ||
        (Boolean(currentUser.employeeNumber) && m.senderEmployeeNumber === currentUser.employeeNumber);
      const isRecipientMe =
        m.recipientId === currentUser.id ||
        (Boolean(currentUser.employeeNumber) && m.recipientEmployeeNumber === currentUser.employeeNumber);

      const isSenderTarget =
        m.senderId === selectedRecipientId ||
        (Boolean(recipient?.employeeNumber) && m.senderEmployeeNumber === recipient?.employeeNumber) ||
        (Boolean(recipient?.name) && m.senderName === recipient?.name);

      const isRecipientTarget =
        m.recipientId === selectedRecipientId ||
        (Boolean(recipient?.employeeNumber) && m.recipientEmployeeNumber === recipient?.employeeNumber) ||
        (Boolean(recipient?.name) && m.recipientName === recipient?.name);

      return (isSenderMe && isRecipientTarget) || (isSenderTarget && isRecipientMe);
    }
    if (activeTab === 'channels' && selectedChannel) {
      return m.channel === selectedChannel;
    }
    return false;
  });

  // Envio de mensagem
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim()) return;

    try {
      if (activeTab === 'direct') {
        const targetRecipient =
          selectedRecipient ||
          (selectedRecipientId ? employees.find((e) => e.id === selectedRecipientId) : null) ||
          employees.find((e) => e.id !== currentUser.id) ||
          employees[0];

        if (!targetRecipient) {
          alert('Por favor selecione um colega na lista para iniciar a conversa.');
          return;
        }

        if (selectedRecipientId !== targetRecipient.id) {
          setSelectedRecipientId(targetRecipient.id);
        }

        await messageService.sendMessage({
          senderId: currentUser.id,
          senderName: currentUser.name,
          senderRole: currentUser.role,
          senderRoleTitle: currentUser.roleTitle,
          senderDepartment: currentUser.department,
          senderEmployeeNumber: currentUser.employeeNumber,
          senderAvatarInitials: currentUser.avatarInitials,
          recipientId: targetRecipient.id,
          recipientName: targetRecipient.name,
          recipientEmployeeNumber: targetRecipient.employeeNumber,
          content: messageText,
          priority,
          contextRef: selectedContext || undefined,
        });
      } else {
        const targetChannel = selectedChannel || 'geral';
        if (!selectedChannel) {
          setSelectedChannel('geral');
        }

        await messageService.sendMessage({
          senderId: currentUser.id,
          senderName: currentUser.name,
          senderRole: currentUser.role,
          senderRoleTitle: currentUser.roleTitle,
          senderDepartment: currentUser.department,
          senderEmployeeNumber: currentUser.employeeNumber,
          senderAvatarInitials: currentUser.avatarInitials,
          channel: targetChannel,
          content: messageText,
          priority,
          contextRef: selectedContext || undefined,
        });
      }

      setMessageText('');
      setPriority('normal');
      setSelectedContext(null);
      setShowAttachContext(false);
      setTimeout(() => {
        scrollToBottom();
        textareaRef.current?.focus();
      }, 50);
    } catch (err: any) {
      alert(`Erro ao enviar mensagem: ${err.message}`);
    }
  };

  const getUnreadForUser = (userId: string) => {
    const target = employees.find((e) => e.id === userId);
    return messages.filter((m) => {
      const isSenderTarget =
        m.senderId === userId ||
        (Boolean(target?.employeeNumber) && m.senderEmployeeNumber === target?.employeeNumber) ||
        (Boolean(target?.name) && m.senderName === target?.name);
      const isRecipientMe =
        m.recipientId === currentUser.id ||
        (Boolean(currentUser.employeeNumber) && m.recipientEmployeeNumber === currentUser.employeeNumber);
      const isUnread = !m.readBy || !m.readBy.includes(currentUser.id);
      return isSenderTarget && isRecipientMe && isUnread;
    }).length;
  };

  const getUnreadForChannel = (channelId: string) => {
    return messages.filter(
      (m) =>
        m.channel === channelId &&
        m.senderId !== currentUser.id &&
        (!m.readBy || !m.readBy.includes(currentUser.id))
    ).length;
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-end bg-black/70 backdrop-blur-sm transition-opacity font-sans">
      <div
        className="w-full max-w-2xl h-full sm:h-[94vh] sm:my-auto sm:mr-4 bg-[#12151B] border-l sm:border sm:rounded-2xl border-[#222731] shadow-2xl flex flex-col overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Principal do Comunicador */}
        <div className="bg-[#151820] border-b border-[#222731] px-4 py-3 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center justify-center">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm text-white font-mono">NEXXUS Mensagens &amp; Comunicador Interno</h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-mono font-bold border border-emerald-500/30">
                  Ao Vivo
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Comunicação transversal em tempo real entre todos os módulos e utilizadores
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1E232B] transition cursor-pointer"
            title="Fechar Comunicador"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Barra de Seleção de Abas: Diretas vs Canais */}
        <div className="flex border-b border-[#222731] bg-[#0E1116] text-xs font-semibold shrink-0 font-mono">
          <button
            type="button"
            onClick={() => {
              setActiveTab('direct');
              setMobileView('list');
            }}
            className={`flex-1 py-2.5 px-4 flex items-center justify-center gap-2 transition border-b-2 cursor-pointer ${
              activeTab === 'direct'
                ? 'border-amber-500 text-amber-400 bg-[#151820]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Colaboradores &amp; Destinatários ({filteredEmployees.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('channels');
              setMobileView('list');
            }}
            className={`flex-1 py-2.5 px-4 flex items-center justify-center gap-2 transition border-b-2 cursor-pointer ${
              activeTab === 'channels'
                ? 'border-amber-500 text-amber-400 bg-[#151820]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Hash className="h-4 w-4" />
            <span>Canais Operacionais ({CHANNELS.length})</span>
          </button>
        </div>

        {/* Layout do Chat: Coluna Lateral de Contatos + Janela de Mensagens */}
        <div className="flex-1 flex min-h-0 divide-x divide-[#222731]">
          {/* Lado Esquerdo: Lista de Contatos / Canais */}
          <div className={`${mobileView === 'chat' ? 'hidden sm:flex' : 'flex'} w-full sm:w-64 flex-col bg-[#0E1116] shrink-0`}>
            {activeTab === 'direct' ? (
              <>
                <div className="p-2 border-b border-[#22303E]">
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      placeholder="Pesquisar colega, cargo..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-8 pr-2 py-1.5 rounded-lg bg-[#16212D] border border-[#27384A] text-xs text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-[#1A2633]">
                  {filteredEmployees.map((emp) => {
                    const unread = getUnreadForUser(emp.id);
                    const isSelected = selectedRecipientId === emp.id;

                    return (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => {
                          setSelectedRecipientId(emp.id);
                          setMobileView('chat');
                        }}
                        className={`w-full p-2.5 text-left flex items-start gap-2.5 transition cursor-pointer ${
                          isSelected
                            ? 'bg-[#182635] text-white'
                            : 'hover:bg-[#131E2A] text-slate-300'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <div className="h-8 w-8 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center font-mono font-bold text-xs text-emerald-400">
                            {emp.avatarInitials || emp.name.substring(0, 2).toUpperCase()}
                          </div>
                          <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 border-2 border-[#0E151E]" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-xs truncate text-white">{emp.name}</span>
                            {unread > 0 && (
                              <span className="h-4 px-1.5 rounded-full bg-amber-500 text-black text-[10px] font-bold flex items-center justify-center shrink-0">
                                {unread}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 mt-0.5">
                            <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 px-1 rounded">
                              {emp.employeeNumber || 'COL'}
                            </span>
                            <span className="text-[10px] text-slate-400 truncate">{emp.department}</span>
                          </div>
                          <p className="text-[10px] text-slate-400 truncate mt-0.5">{emp.roleTitle}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              /* Canais */
              <div className="flex-1 overflow-y-auto divide-y divide-[#1A2633] p-1.5 space-y-1">
                {CHANNELS.map((ch) => {
                  const unread = getUnreadForChannel(ch.id);
                  const isSelected = selectedChannel === ch.id;
                  const Icon = ch.icon;

                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        setSelectedChannel(ch.id);
                        setMobileView('chat');
                      }}
                      className={`w-full p-2.5 rounded-xl text-left flex items-start gap-2.5 transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#182635] text-white border border-[#E2711D]/40'
                          : 'hover:bg-[#131E2A] text-slate-300'
                      }`}
                    >
                      <div className="h-8 w-8 rounded-lg bg-[#182635] border border-slate-700 flex items-center justify-center shrink-0 text-[#E2711D]">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-xs truncate text-white">#{ch.label}</span>
                          {unread > 0 && (
                            <span className="h-4 px-1.5 rounded-full bg-[#E2711D] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                              {unread}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">{ch.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Lado Direito: Conversa Ativa */}
          <div className={`${mobileView === 'list' ? 'hidden sm:flex' : 'flex'} flex-1 flex flex-col bg-[#101720] min-w-0`}>
            {/* Cabeçalho da Conversa Ativa */}
            <div className="p-3 bg-[#131C27] border-b border-[#22303E] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileView('list')}
                  className="sm:hidden p-1.5 -ml-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition shrink-0"
                  title="Voltar aos contactos"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                {activeTab === 'direct' && selectedRecipient ? (
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-emerald-500/20 text-emerald-300 font-mono font-bold text-xs flex items-center justify-center shrink-0 border border-emerald-500/30">
                      {selectedRecipient.avatarInitials}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-sm text-white truncate">{selectedRecipient.name}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400 border border-slate-700">
                          {selectedRecipient.employeeNumber || 'USER'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 truncate">
                        <span>{selectedRecipient.roleTitle}</span>
                        <span>•</span>
                        <span className="text-emerald-400">{selectedRecipient.department}</span>
                      </div>
                    </div>
                  </div>
                ) : activeTab === 'channels' && activeChannelObj ? (
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-[#E2711D]/20 text-[#E2711D] flex items-center justify-center shrink-0 border border-[#E2711D]/30">
                      <Hash className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-white">#{activeChannelObj.label}</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#E2711D]/20 text-[#E2711D]">
                          {activeChannelObj.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">{activeChannelObj.desc}</p>
                    </div>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">Selecione um destinatário ou canal</span>
                )}
              </div>

              {/* Botão de Sugestão Rápida */}
              <div className="hidden sm:flex items-center gap-1.5 text-[11px]">
                <span className="text-slate-400 font-mono text-[10px]">Utilizador atual:</span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30 text-[10px]">
                  {currentUser.name} ({currentUser.employeeNumber || currentUser.role})
                </span>
              </div>
            </div>

            {/* Lista de Mensagens */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {currentMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 space-y-2">
                  <MessageSquare className="h-10 w-10 text-slate-600 animate-pulse" />
                  <p className="text-xs font-semibold text-slate-300">Ainda não existem mensagens nesta conversa.</p>
                  <p className="text-[11px] text-slate-400 max-w-xs">
                    Inicie o diálogo operacional. As mensagens são sincronizadas instantaneamente com o Firebase em toda a frota e bases.
                  </p>
                </div>
              ) : (
                currentMessages.map((msg) => {
                  const isMine = msg.senderId === currentUser.id;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      {/* Metadados do Remetente */}
                      <div className="flex items-center gap-1.5 mb-1 px-1 text-[10px] text-slate-400">
                        <span className="font-bold text-slate-200">{msg.senderName}</span>
                        {msg.senderEmployeeNumber && (
                          <span className="font-mono text-emerald-400">[{msg.senderEmployeeNumber}]</span>
                        )}
                        <span>•</span>
                        <span>{msg.senderDepartment}</span>
                        <span>•</span>
                        <span className="font-mono">
                          {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>

                      {/* Balão da Mensagem */}
                      <div
                        className={`max-w-[85%] sm:max-w-md rounded-2xl px-3.5 py-2.5 text-xs shadow-md space-y-1.5 ${
                          isMine
                            ? 'bg-emerald-600 text-white rounded-br-xs'
                            : 'bg-[#182635] text-slate-100 border border-[#27384A] rounded-bl-xs'
                        }`}
                      >
                        {/* Tag de Prioridade se urgente */}
                        {msg.priority === 'urgente' && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-500/40 font-bold text-[10px]">
                            <AlertCircle className="h-3 w-3" />
                            <span>URGENTE</span>
                          </div>
                        )}

                        {/* Tag de Contexto Operacional Vinculado (Camião, OT, Viagem) */}
                        {msg.contextRef && (
                          <div
                            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10px] font-mono font-bold ${
                              isMine
                                ? 'bg-emerald-700/60 text-emerald-100'
                                : 'bg-[#0E1722] text-[#E2711D] border border-[#2A3B4D]'
                            }`}
                          >
                            {msg.contextRef.type === 'veiculo' && <Truck className="h-3.5 w-3.5" />}
                            {msg.contextRef.type === 'ordem_trabalho' && <Wrench className="h-3.5 w-3.5" />}
                            {msg.contextRef.type === 'rh' && <Briefcase className="h-3.5 w-3.5" />}
                            <span>Ref: {msg.contextRef.label}</span>
                          </div>
                        )}

                        {/* Texto da Mensagem */}
                        <p className="whitespace-pre-wrap leading-relaxed text-xs">{msg.content}</p>

                        {/* Indicador de Leitura */}
                        <div className="flex items-center justify-end gap-1 text-[9px] opacity-80 pt-0.5">
                          {isMine && (
                            <span className="flex items-center gap-0.5 text-[10px]">
                              {msg.readBy && msg.readBy.length > 1 ? (
                                <>
                                  <CheckCheck className="h-3 w-3 text-cyan-300" />
                                  <span>Lida</span>
                                </>
                              ) : (
                                <span>Entregue</span>
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Contexto Rápido Anexado */}
            {selectedContext && (
              <div className="px-3 py-1.5 bg-[#172330] border-t border-[#22303E] flex items-center justify-between text-xs text-[#E2711D]">
                <div className="flex items-center gap-2">
                  <Tag className="h-3.5 w-3.5" />
                  <span className="font-bold text-[11px]">Vinculado a: {selectedContext.label}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedContext(null)}
                  className="text-slate-400 hover:text-white text-xs"
                >
                  Remover
                </button>
              </div>
            )}

            {/* Formulário de Envio */}
            <form onSubmit={handleSendMessage} className="p-3 bg-[#131C27] border-t border-[#22303E] space-y-2 shrink-0">
              {/* Opções Rápidas: Prioridade & Anexo Operacional */}
              <div className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="text-slate-400 text-[10px]">Prioridade:</span>
                  <button
                    type="button"
                    onClick={() => setPriority('normal')}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition ${
                      priority === 'normal'
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Normal
                  </button>
                  <button
                    type="button"
                    onClick={() => setPriority('urgente')}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition ${
                      priority === 'urgente'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : 'text-slate-400 hover:text-rose-400'
                    }`}
                  >
                    Urgente
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAttachContext(!showAttachContext)}
                    className="text-slate-400 hover:text-amber-400 flex items-center gap-1 text-[10px] cursor-pointer"
                  >
                    <Paperclip className="h-3 w-3" />
                    <span>Vincular Camião / Ref</span>
                  </button>
                </div>
              </div>

              {/* Seletor rápido de Camião para Contexto */}
              {showAttachContext && (
                <div className="p-2 rounded-lg bg-[#0C141D] border border-[#263749] space-y-1">
                  <span className="text-[10px] text-slate-400 font-bold block">Selecionar Viatura para Referência:</span>
                  <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                    {vehicles.slice(0, 8).map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => {
                          setSelectedContext({
                            type: 'veiculo',
                            id: v.plate,
                            label: `${v.model} (${v.plate})`,
                          });
                          setShowAttachContext(false);
                        }}
                        className="px-2 py-1 rounded bg-[#182635] hover:bg-emerald-600 text-slate-200 text-[10px] font-mono cursor-pointer"
                      >
                        {v.plate} — {v.model}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Caixa de Texto e Botão de Envio */}
              <div className="flex gap-2">
                <textarea
                  ref={textareaRef}
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage(e);
                    }
                  }}
                  placeholder={
                    activeTab === 'direct'
                      ? `Escreva para ${selectedRecipient?.name || 'colega'} (Enter para enviar)...`
                      : `Comunique no #${activeChannelObj?.label || 'canal'} para toda a equipa...`
                  }
                  rows={2}
                  className="flex-1 rounded-xl bg-[#0B121A] border border-[#263749] p-2.5 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500 resize-none font-sans"
                />

                <button
                  type="submit"
                  disabled={!messageText.trim()}
                  className="px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer shadow-lg shadow-emerald-950 shrink-0"
                >
                  <Send className="h-4 w-4" />
                  <span className="hidden sm:inline text-xs">Enviar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
