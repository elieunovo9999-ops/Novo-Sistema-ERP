import React, { useState, useEffect } from 'react';
import {
  X,
  Wallet,
  DollarSign,
  PlusCircle,
  CheckCircle2,
  AlertCircle,
  Receipt,
  FileText,
  Truck,
  User,
  Camera,
  ArrowRight,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { TripCashAdvance, TripExpense, ExpenseCategory, TransportOrder } from '../../types';
import { cashAdvanceService } from '../../services/cashAdvanceService';

interface CashAdvanceModalProps {
  order: TransportOrder;
  driverName?: string;
  onClose: () => void;
  showToast: (msg: string) => void;
  userRole?: string;
}

export const CashAdvanceModal: React.FC<CashAdvanceModalProps> = ({
  order,
  driverName,
  onClose,
  showToast,
  userRole = 'motorista',
}) => {
  const [advance, setAdvance] = useState<TripCashAdvance | undefined>(() =>
    cashAdvanceService.getAdvanceByOrderId(order.id)
  );

  // New advance allocation form
  const [allocateAmount, setAllocateAmount] = useState<number>(200000);
  const [disburseMethod, setDisburseMethod] = useState<'DINHEIRO_VIVO' | 'CARTAO_MULTICAIXA' | 'TRANSFERENCIA'>('DINHEIRO_VIVO');

  // New expense form
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategory>('portagem');
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmount, setExpenseAmount] = useState<number>(5000);
  const [expenseLocation, setExpenseLocation] = useState('Estrada Nacional EN-230');
  const [receiptNumber, setReceiptNumber] = useState('');
  const [receiptPhoto, setReceiptPhoto] = useState<string | null>(null);

  const refreshAdvance = () => {
    const fresh = cashAdvanceService.getAdvanceByOrderId(order.id);
    setAdvance(fresh);
  };

  const handleAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (allocateAmount <= 0) return;

    await cashAdvanceService.allocateAdvance({
      orderId: order.id,
      trackingCode: order.trackingCode || `NX-${order.id}`,
      driverId: order.assignedDriverId || 'drv-01',
      driverName: driverName || order.assignedDriverId || 'Motorista de Bordo',
      allocatedAmountAoa: allocateAmount,
      disbursedBy: 'Tesouraria de Tráfego NEXXUS',
      disbursementMethod: disburseMethod,
    });
    refreshAdvance();
    showToast(`✓ Fundo de Maneio de ${allocateAmount.toLocaleString('pt-AO')} Kz atribuído com sucesso!`);
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseDesc.trim() || expenseAmount <= 0) {
      showToast('Preencha a descrição e o valor da despesa.');
      return;
    }

    await cashAdvanceService.addExpense(order.id, {
      category: expenseCategory,
      description: expenseDesc.trim(),
      amountAoa: expenseAmount,
      location: expenseLocation.trim() || 'Em trânsito',
      receiptNumber: receiptNumber.trim() || undefined,
      receiptPhotoUrl: receiptPhoto || undefined,
      registeredBy: driverName || 'Motorista de Bordo',
    });

    refreshAdvance();
    setExpenseDesc('');
    setExpenseAmount(5000);
    setReceiptNumber('');
    setReceiptPhoto(null);
    showToast(`✓ Despesa de ${expenseAmount.toLocaleString('pt-AO')} Kz registada no fundo de maneio!`);
  };

  const handleSubmitAccountability = async () => {
    await cashAdvanceService.submitAccountability(order.id);
    refreshAdvance();
    showToast('✓ Prestação de Contas submetida à Tesouraria para conferência final!');
  };

  const handleAuditAndLiquidate = async () => {
    await cashAdvanceService.auditAndLiquidate(
      order.id,
      'Auditor Chefe de Tráfego',
      'Despesas conferidas contra recibos físicos. Saldo liquidado.'
    );
    refreshAdvance();
    showToast('✓ Fundo de Maneio auditado e liquidado com sucesso!');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl rounded-2xl border border-[#2A3B4D] bg-[#0E161F] text-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#21303E] bg-[#141E29] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-mono font-bold uppercase text-amber-400 border border-amber-500/30">
                  Gestão Financeira de Bordo
                </span>
                <span className="font-mono text-xs text-slate-400">Viagem: {order.trackingCode}</span>
              </div>
              <h2 className="text-base font-bold text-white mt-0.5">
                Fundo de Maneio &amp; Dinheiro do Dia do Motorista
              </h2>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-[#202E3C] hover:text-white transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Balance Status Banner */}
          {advance ? (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl border border-[#263749] bg-[#121C26] space-y-1">
                <span className="text-[10px] font-mono uppercase text-slate-400">Adiantamento Inicial</span>
                <div className="text-xl font-bold font-mono text-white">
                  {advance.allocatedAmountAoa.toLocaleString('pt-AO')} Kz
                </div>
                <span className="text-[10px] text-slate-500 font-mono">Via {advance.disbursementMethod}</span>
              </div>

              <div className="p-4 rounded-xl border border-[#263749] bg-[#121C26] space-y-1">
                <span className="text-[10px] font-mono uppercase text-slate-400">Total Despendido</span>
                <div className="text-xl font-bold font-mono text-rose-400">
                  {advance.totalSpentAoa.toLocaleString('pt-AO')} Kz
                </div>
                <span className="text-[10px] text-slate-500 font-mono">{advance.expenses.length} despesas lançadas</span>
              </div>

              <div className="p-4 rounded-xl border border-[#263749] bg-[#121C26] space-y-1">
                <span className="text-[10px] font-mono uppercase text-slate-400">Saldo Atual em Mão</span>
                <div className={`text-xl font-bold font-mono ${advance.balanceAoa >= 0 ? 'text-emerald-400' : 'text-rose-500'}`}>
                  {advance.balanceAoa.toLocaleString('pt-AO')} Kz
                </div>
                <span className="text-[10px] text-slate-500 font-mono">
                  {advance.balanceAoa >= 0 ? 'Disponível no bolso' : 'A reembolsar motorista'}
                </span>
              </div>

              <div className="p-4 rounded-xl border border-[#263749] bg-[#121C26] space-y-1">
                <span className="text-[10px] font-mono uppercase text-slate-400">Estado da Conta</span>
                <div className="text-sm font-bold font-mono">
                  <span className={`px-2.5 py-1 rounded-md text-[11px] uppercase ${
                    advance.status === 'AUDITADO_LIQUIDADO'
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : advance.status === 'PRESTACAO_SUBMETIDA'
                      ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                      : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                  }`}>
                    {advance.status}
                  </span>
                </div>
                <span className="text-[10px] text-slate-500 block pt-1">Motorista: {advance.driverName}</span>
              </div>
            </div>
          ) : (
            /* Allocate Initial Fund Box */
            <div className="p-6 rounded-xl border border-dashed border-[#2F445B] bg-[#111A24] space-y-4">
              <div className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-amber-400" />
                <h3 className="text-sm font-bold text-white">Atribuir Fundo de Maneio para Esta Viagem</h3>
              </div>
              <p className="text-xs text-slate-400">
                O fundo de maneio permite ao motorista pagar portagens, básculas de pesagem, refeições, reparações urgentes de pneus e taxas alfandegárias durante o percurso rodoviário.
              </p>

              <form onSubmit={handleAllocate} className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div className="space-y-1">
                  <label className="text-xs font-mono text-slate-300">Valor a Adiantar (Kz):</label>
                  <input
                    type="number"
                    step="5000"
                    value={allocateAmount}
                    onChange={(e) => setAllocateAmount(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#2B3E52] bg-[#0C131B] px-3 py-2 text-xs text-white font-mono focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-mono text-slate-300">Modalidade de Pagamento:</label>
                  <select
                    value={disburseMethod}
                    onChange={(e) => setDisburseMethod(e.target.value as any)}
                    className="w-full rounded-lg border border-[#2B3E52] bg-[#0C131B] px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none cursor-pointer"
                  >
                    <option value="DINHEIRO_VIVO">Dinheiro Vivo (Tesouraria)</option>
                    <option value="CARTAO_MULTICAIXA">Cartão Frota Multicaixa</option>
                    <option value="TRANSFERENCIA">Transferência Bancária Imediata</option>
                  </select>
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold py-2 px-4 text-xs transition cursor-pointer shadow-lg shadow-amber-950"
                  >
                    Libertar Fundo de Viagem
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Register New Expense Form */}
          {advance && advance.status !== 'AUDITADO_LIQUIDADO' && (
            <div className="p-5 rounded-xl border border-[#21303E] bg-[#131D27] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-amber-400" />
                  <h3 className="text-sm font-bold text-white">Lançar Nova Despesa de Estrada</h3>
                </div>
                <span className="text-[11px] font-mono text-slate-400">Registo imediato por comprovativo</span>
              </div>

              <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="text-[11px] font-mono text-slate-400">Categoria:</label>
                  <select
                    value={expenseCategory}
                    onChange={(e) => setExpenseCategory(e.target.value as any)}
                    className="w-full rounded-lg border border-[#2B3E52] bg-[#0C131B] px-3 py-2 text-white focus:border-amber-500 focus:outline-none cursor-pointer"
                  >
                    <option value="portagem">Portagem de Estrada</option>
                    <option value="pesagem_bascula">Báscula de Pesagem</option>
                    <option value="alimentacao_estadia">Alimentação &amp; Estadia</option>
                    <option value="borracheiro_mecanica">Borracheiro &amp; Mecânica</option>
                    <option value="combustivel_emergencia">Combustível Emergência</option>
                    <option value="taxa_aduaneira">Taxa Aduaneira / Parque</option>
                    <option value="outros">Outros Encargos</option>
                  </select>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label className="text-[11px] font-mono text-slate-400">Descrição Detalhada:</label>
                  <input
                    type="text"
                    placeholder="Ex: Portagem Posto Fiscal de Viana (Talão 00892)"
                    value={expenseDesc}
                    onChange={(e) => setExpenseDesc(e.target.value)}
                    className="w-full rounded-lg border border-[#2B3E52] bg-[#0C131B] px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-mono text-slate-400">Valor Pago (Kz):</label>
                  <input
                    type="number"
                    step="500"
                    value={expenseAmount}
                    onChange={(e) => setExpenseAmount(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#2B3E52] bg-[#0C131B] px-3 py-2 text-white font-mono focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-mono text-slate-400">Local da Despesa:</label>
                  <input
                    type="text"
                    placeholder="Ex: Dondo, Cuanza Norte"
                    value={expenseLocation}
                    onChange={(e) => setExpenseLocation(e.target.value)}
                    className="w-full rounded-lg border border-[#2B3E52] bg-[#0C131B] px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-mono text-slate-400">Nº do Recibo / Talão:</label>
                  <input
                    type="text"
                    placeholder="Ex: REC-4912"
                    value={receiptNumber}
                    onChange={(e) => setReceiptNumber(e.target.value)}
                    className="w-full rounded-lg border border-[#2B3E52] bg-[#0C131B] px-3 py-2 text-white font-mono focus:border-amber-500 focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 flex items-end">
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2 px-4 transition cursor-pointer shadow-lg shadow-emerald-950 flex items-center justify-center gap-1.5"
                  >
                    <PlusCircle className="h-4 w-4" />
                    <span>Registar Despesa no Fundo</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Expenses History Table */}
          {advance && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-mono font-bold uppercase text-slate-400 tracking-wider">
                  Histórico de Despesas Lançadas nesta Viagem
                </h4>
                <span className="text-xs font-mono text-slate-500">
                  Total: {advance.expenses.length} lançamentos
                </span>
              </div>

              {advance.expenses.length === 0 ? (
                <div className="p-4 rounded-lg bg-[#111A24] border border-[#21303E] text-xs text-slate-500 italic text-center">
                  Ainda não foram registadas despesas para este fundo de maneio.
                </div>
              ) : (
                <div className="rounded-xl border border-[#21303E] bg-[#0E1620] overflow-hidden shadow">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#21303E] bg-[#121B25] text-[11px] font-mono text-slate-400">
                        <th className="p-3">Data / Hora</th>
                        <th className="p-3">Categoria</th>
                        <th className="p-3">Descrição &amp; Local</th>
                        <th className="p-3">Nº Recibo</th>
                        <th className="p-3 text-right">Valor (Kz)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1B2735] text-slate-300 font-mono text-xs">
                      {advance.expenses.map((exp) => (
                        <tr key={exp.id} className="hover:bg-[#141E2A] transition">
                          <td className="p-3 text-slate-500 text-[11px]">
                            {new Date(exp.registeredAt).toLocaleDateString('pt-AO')} {new Date(exp.registeredAt).toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit' })}
                          </td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] uppercase font-bold">
                              {exp.category}
                            </span>
                          </td>
                          <td className="p-3 font-sans">
                            <span className="font-bold text-white block">{exp.description}</span>
                            <span className="text-[11px] text-slate-400">{exp.location}</span>
                          </td>
                          <td className="p-3 text-slate-400">{exp.receiptNumber || '—'}</td>
                          <td className="p-3 text-right font-bold text-rose-400">
                            - {exp.amountAoa.toLocaleString('pt-AO')} Kz
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer with Accountability Submission & Audit Liquidation */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[#21303E] bg-[#141E29] px-6 py-4">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            <span>Prestação de contas obrigatória no regresso da viatura à base</span>
          </div>

          <div className="flex items-center gap-3">
            {advance && advance.status === 'EM_TRANSITO' && (
              <button
                onClick={handleSubmitAccountability}
                className="flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold px-4 py-2 text-xs transition cursor-pointer shadow-lg shadow-blue-950"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Submeter Prestação de Contas</span>
              </button>
            )}

            {advance && advance.status === 'PRESTACAO_SUBMETIDA' && (
              <button
                onClick={handleAuditAndLiquidate}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 text-xs transition cursor-pointer shadow-lg shadow-emerald-950"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>Auditar &amp; Liquidar Saldo Final</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="rounded-xl bg-[#223344] hover:bg-[#2C4156] text-white px-4 py-2 text-xs font-bold transition cursor-pointer"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
