import React, { useState, useEffect } from 'react';
import {
  FileText,
  DollarSign,
  Fuel,
  Users,
  Download,
  Printer,
  PlusCircle,
  Database,
  CheckCircle2,
  Calendar,
  TrendingDown,
  TrendingUp,
  AlertTriangle,
  ArrowUpRight,
  Filter,
} from 'lucide-react';
import { SavedManagementReport, ManagementReportType, NexxusUser } from '../../types';
import { managementReportService } from '../../services/managementReportService';
import { printElement, downloadDocumentPdf } from '../../utils/printDocument';

interface RelatoriosStationProps {
  currentUser?: NexxusUser | null;
  showToast: (msg: string) => void;
  initialTab?: 'cpk' | 'combustivel' | 'salarios' | 'historico';
}

export const RelatoriosStation: React.FC<RelatoriosStationProps> = ({
  currentUser,
  showToast,
  initialTab = 'cpk',
}) => {
  const [activeTab, setActiveTab] = useState<'cpk' | 'combustivel' | 'salarios' | 'historico'>(initialTab);
  const [reports, setReports] = useState<SavedManagementReport[]>(() =>
    managementReportService.getSavedReports()
  );
  const [generating, setGenerating] = useState(false);

  const refreshReports = () => {
    setReports(managementReportService.getSavedReports());
  };

  const activeAuthor = {
    id: currentUser?.id || 'emp-dir-01',
    name: currentUser?.name || 'Diretoria Executiva',
    role: currentUser?.role || 'diretor_geral',
  };

  const handleGenerateCpk = async () => {
    setGenerating(true);
    try {
      const rep = await managementReportService.generateCpkReport(activeAuthor);
      refreshReports();
      showToast(`✓ Relatório CPK gerado e registado na base de dados com ID: ${rep.id}`);
    } catch (err: any) {
      showToast(`Erro ao gerar relatório: ${err.message}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateFuel = async () => {
    setGenerating(true);
    try {
      const rep = await managementReportService.generateFuelReport(activeAuthor);
      refreshReports();
      showToast(`✓ Relatório de Combustíveis gerado com ID: ${rep.id}`);
    } catch (err: any) {
      showToast(`Erro ao gerar relatório: ${err.message}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleGeneratePayroll = async () => {
    setGenerating(true);
    try {
      const rep = await managementReportService.generatePayrollReport(activeAuthor);
      refreshReports();
      showToast(`✓ Folha Salarial & Diárias processadas com ID: ${rep.id}`);
    } catch (err: any) {
      showToast(`Erro ao processar: ${err.message}`);
    } finally {
      setGenerating(false);
    }
  };

  const handleExportCsv = (report: SavedManagementReport) => {
    managementReportService.exportToCsv(report);
    showToast(`✓ Ficheiro Excel (${report.id}.csv) descarregado com sucesso!`);
  };

  const handleExportPdf = (report: SavedManagementReport) => {
    managementReportService.exportToPdf(report);
    showToast(`✓ Documento PDF formatado (${report.id}.pdf) descarregado com sucesso!`);
  };

  const handlePrint = () => {
    printElement('official-executive-report', {
      title: 'Relatorio_Executivo_NEXXUS',
      documentType: 'report',
    });
  };

  const latestCpk = reports.find((r) => r.reportType === 'CUSTO_POR_KM');
  const latestFuel = reports.find((r) => r.reportType === 'CONSUMO_COMBUSTIVEL');
  const latestPayroll = reports.find((r) => r.reportType === 'SALARIOS_E_DIARIAS');

  return (
    <div className="space-y-6">
      {/* Top Station Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#223344] bg-[#0E1620] p-6 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-400">
            <FileText className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-purple-500/20 px-2.5 py-0.5 text-[11px] font-mono font-bold uppercase text-purple-400 border border-purple-500/30">
                Relatórios Gerenciais &amp; Inteligência Financeira
              </span>
              <span className="text-xs font-mono text-slate-500">Módulo 17</span>
            </div>
            <h1 className="text-xl font-bold text-white mt-1">
              Centro Executivo de Relatórios, CPK &amp; Auditoria
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Custos por quilómetro, auditoria de abastecimentos, folha salarial com diárias TIR e exportação certificada para a contabilidade.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={async () => {
              showToast('A gerar e descarregar PDF do Relatório Executivo...');
              const ok = await downloadDocumentPdf('official-executive-report', {
                title: 'Relatorio_Executivo_NEXXUS',
                documentType: 'report',
              });
              if (ok) {
                showToast('✓ Relatório Executivo PDF descarregado com sucesso!');
              } else {
                const currentRep =
                  activeTab === 'cpk'
                    ? latestCpk
                    : activeTab === 'combustivel'
                    ? latestFuel
                    : latestPayroll;
                if (currentRep) {
                  handleExportPdf(currentRep);
                }
              }
            }}
            className="flex items-center gap-1.5 rounded-xl border border-[#3B546F] bg-[#162534] hover:bg-[#203448] px-4 py-2.5 text-xs font-bold text-white transition cursor-pointer shadow-sm"
            title="Descarregar relatório atual como documento PDF formatado"
          >
            <Download className="h-4 w-4 text-[#5B8FBF]" />
            <span>Descarregar PDF</span>
          </button>

          <button
            onClick={() => {
              showToast('A preparar impressão do Relatório Executivo...');
              handlePrint();
            }}
            className="flex items-center gap-1.5 rounded-xl border border-[#2B3E52] bg-[#141F2B] hover:bg-[#1E2D3E] px-4 py-2.5 text-xs font-bold text-slate-200 transition cursor-pointer"
          >
            <Printer className="h-4 w-4 text-slate-400" />
            <span>Imprimir A4</span>
          </button>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex border-b border-[#21303E] bg-[#0F1822] px-4 rounded-xl text-xs font-mono">
        <button
          onClick={() => setActiveTab('cpk')}
          className={`flex items-center gap-2 border-b-2 py-3.5 px-4 font-bold transition cursor-pointer ${
            activeTab === 'cpk'
              ? 'border-emerald-500 text-white bg-[#152331]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <DollarSign className="h-4 w-4 text-emerald-400" />
          <span>1. Mapa de Custos por Km (CPK)</span>
        </button>

        <button
          onClick={() => setActiveTab('combustivel')}
          className={`flex items-center gap-2 border-b-2 py-3.5 px-4 font-bold transition cursor-pointer ${
            activeTab === 'combustivel'
              ? 'border-amber-500 text-white bg-[#152331]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Fuel className="h-4 w-4 text-amber-400" />
          <span>2. Consumos &amp; Médias de Combustível</span>
        </button>

        <button
          onClick={() => setActiveTab('salarios')}
          className={`flex items-center gap-2 border-b-2 py-3.5 px-4 font-bold transition cursor-pointer ${
            activeTab === 'salarios'
              ? 'border-blue-500 text-white bg-[#152331]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Users className="h-4 w-4 text-blue-400" />
          <span>3. Salários &amp; Diárias TIR Motoristas</span>
        </button>

        <button
          onClick={() => setActiveTab('historico')}
          className={`flex items-center gap-2 border-b-2 py-3.5 px-4 font-bold transition cursor-pointer ${
            activeTab === 'historico'
              ? 'border-purple-500 text-white bg-[#152331]'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Database className="h-4 w-4 text-purple-400" />
          <span>4. Arquivo na Base de Dados ({reports.length})</span>
        </button>
      </div>

      {/* PRINTABLE REPORT WRAPPER */}
      <div id="official-executive-report" className="printable-document space-y-6">
        {/* TAB 1: CUSTOS POR KM (CPK) */}
        {activeTab === 'cpk' && (
        <div className="space-y-6">
          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#111A24] p-4 rounded-xl border border-[#21303E]">
            <div>
              <h3 className="text-sm font-bold text-white">Demonstrativo Operacional de CPK (Kz/Km)</h3>
              <p className="text-xs text-slate-400">
                Identificador Atual: <strong className="text-emerald-400 font-mono">{latestCpk?.id || 'Pendente'}</strong> · {latestCpk?.periodLabel}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleGenerateCpk}
                disabled={generating}
                className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-4 py-2 text-xs font-bold transition cursor-pointer shadow-lg shadow-emerald-950"
              >
                <PlusCircle className="h-4 w-4" />
                <span>{generating ? 'A calcular...' : 'Gerar Novo Relatório CPK'}</span>
              </button>

              {latestCpk && (
                <button
                  onClick={() => handleExportCsv(latestCpk)}
                  className="flex items-center gap-1.5 rounded-xl border border-[#2A3E52] bg-[#172533] hover:bg-[#223548] text-slate-200 px-4 py-2 text-xs font-bold transition cursor-pointer"
                >
                  <Download className="h-4 w-4 text-emerald-400" />
                  <span>Exportar Excel (.csv)</span>
                </button>
              )}
            </div>
          </div>

          {/* Metric Summary Cards */}
          {latestCpk && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="rounded-xl border border-[#21303E] bg-[#0E1620] p-4 space-y-1">
                <span className="text-[11px] font-mono uppercase text-slate-400">Quilometragem Total</span>
                <div className="text-xl font-bold font-mono text-white">
                  {Number(latestCpk.summaryMetrics.totalKm).toLocaleString('pt-AO')} Km
                </div>
                <span className="text-[10px] text-slate-500">Frota ativa em operação</span>
              </div>

              <div className="rounded-xl border border-[#21303E] bg-[#0E1620] p-4 space-y-1">
                <span className="text-[11px] font-mono uppercase text-slate-400">CPK Médio Global</span>
                <div className="text-xl font-bold font-mono text-emerald-400">
                  {latestCpk.summaryMetrics.cpkMedioAoa} Kz / Km
                </div>
                <span className="text-[10px] text-slate-500">Custo operacional por quilómetro</span>
              </div>

              <div className="rounded-xl border border-[#21303E] bg-[#0E1620] p-4 space-y-1">
                <span className="text-[11px] font-mono uppercase text-slate-400">Custo Total da Frota</span>
                <div className="text-xl font-bold font-mono text-white">
                  {Number(latestCpk.summaryMetrics.custoTotalAoa).toLocaleString('pt-AO')} Kz
                </div>
                <span className="text-[10px] text-slate-500">Gasóleo + Oficina + Pneus + Salários</span>
              </div>

              <div className="rounded-xl border border-[#21303E] bg-[#0E1620] p-4 space-y-1">
                <span className="text-[11px] font-mono uppercase text-slate-400">Margem Operacional Líquida</span>
                <div className="text-xl font-bold font-mono text-teal-400 flex items-center gap-1">
                  <TrendingUp className="h-4 w-4" />
                  <span>{latestCpk.summaryMetrics.margemOperacionalPercent}%</span>
                </div>
                <span className="text-[10px] text-slate-500">Rentabilidade de tráfego</span>
              </div>
            </div>
          )}

          {/* Detailed CPK Table */}
          {latestCpk ? (
            <div className="rounded-xl border border-[#21303E] bg-[#0E1620] overflow-hidden shadow-lg">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#21303E] bg-[#121B25] text-[11px] font-mono text-slate-400">
                      {latestCpk.tableHeaders.map((header, idx) => (
                        <th key={idx} className="p-3 font-semibold">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1B2735] text-slate-300 font-mono text-xs">
                    {latestCpk.tableRows.map((row, rowIdx) => (
                      <tr key={rowIdx} className="hover:bg-[#141E2A] transition">
                        {row.map((cell, cellIdx) => (
                          <td
                            key={cellIdx}
                            className={`p-3 ${
                              cellIdx === 0
                                ? 'font-bold text-white'
                                : cellIdx === 7
                                ? 'font-bold text-emerald-400'
                                : cellIdx === 9
                                ? 'font-bold text-teal-300'
                                : ''
                            }`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center rounded-xl border border-dashed border-[#21303E] text-slate-500">
              Nenhum mapa de CPK encontrado. Clique em "Gerar Novo Relatório CPK" acima.
            </div>
          )}

          {/* MATRIZ DE SENSIBILIDADE OPERACIONAL & STRESS-TEST CAMBIAL (MODELO DANANA TRANSPORTES) */}
          <div className="rounded-xl border border-purple-500/30 bg-[#0E1620] p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#21303E] pb-3">
              <div>
                <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold text-[10px] border border-purple-500/40">
                  Matriz de Stress-Test &amp; Riscos de Angola
                </span>
                <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2 mt-1">
                  <TrendingDown className="h-4 w-4 text-purple-400" />
                  <span>Sensibilidade do CPK &amp; Margem Operacional aos Choques Económicos</span>
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Simulação de choques de custos, desvalorização do Kwanza e dilatação do prazo de recebimento sobre o EBIT mensal (Caso Base: 2.664.938 Kz).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
              {/* Choque 1: Inflação com Frete Fixo */}
              <div className="rounded-lg border border-[#21303E] bg-[#121B25] p-3.5 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-200">1. Inflação de Custos (+8,6%)</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300">Frete Fixo</span>
                </div>
                <div className="text-rose-400 font-bold text-base">-1.250.813 Kz / mês</div>
                <div className="text-[11px] text-slate-400 font-sans leading-tight">
                  EBIT cai de 2,66M para 1,41M Kz (<strong className="text-rose-300">-46,9% do lucro</strong>). Reajuste necessário de frete: +5,6%.
                </div>
              </div>

              {/* Choque 2: Gasóleo +10% */}
              <div className="rounded-lg border border-[#21303E] bg-[#121B25] p-3.5 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-200">2. Gasóleo +10% (IRDP)</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-orange-500/20 text-orange-300">Combustível</span>
                </div>
                <div className="text-rose-400 font-bold text-base">-392.700 Kz / mês</div>
                <div className="text-[11px] text-slate-400 font-sans leading-tight">
                  EBIT reduz em <strong className="text-rose-300">-14,7%</strong>. Como o diesel pesa 17,5% da receita, o CPK sobe para 639 Kz/km.
                </div>
              </div>

              {/* Choque 3: Atraso +90 dias */}
              <div className="rounded-lg border border-[#21303E] bg-[#121B25] p-3.5 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-200">3. Atraso Pagamento (+90d)</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300">Juro BNA 14,75%</span>
                </div>
                <div className="text-rose-400 font-bold text-base">-963.080 Kz / mês</div>
                <div className="text-[11px] text-slate-400 font-sans leading-tight">
                  Custo financeiro do capital de giro corrói <strong className="text-rose-300">-36,1% do EBIT</strong> da frota.
                </div>
              </div>

              {/* Choque 4: Câmbio USD +20% */}
              <div className="rounded-lg border border-purple-500/40 bg-[#121B25] p-3.5 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-200">4. Desvalorização Kz (+20%)</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-300">80% CMMS em USD</span>
                </div>
                <div className="text-purple-300 font-bold text-base">-280.000 Kz / mês</div>
                <div className="text-[11px] text-slate-400 font-sans leading-tight">
                  Défice de reposição da frota (5 cisternas): <strong className="text-purple-300">+100.430.000 Kz</strong> a financiar.
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#141E2A] border border-[#26374A] flex items-center justify-between text-xs font-mono">
              <span className="text-slate-300 font-sans">
                💡 <strong>Diretriz Estratégica:</strong> A depreciação contábil histórica em Kwanzas não repõe camiões novos indexados a USD. O NEXXUS recomenda a constituição de Fundo de Reserva Cambial mensal de 1.046.000 Kz.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CONSUMOS DE COMBUSTÍVEL */}
      {activeTab === 'combustivel' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#111A24] p-4 rounded-xl border border-[#21303E]">
            <div>
              <h3 className="text-sm font-bold text-white">Relatório Executivo de Combustível &amp; Desvios</h3>
              <p className="text-xs text-slate-400">
                ID do Registo: <strong className="text-amber-400 font-mono">{latestFuel?.id || 'Pendente'}</strong> · {latestFuel?.periodLabel}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleGenerateFuel}
                disabled={generating}
                className="flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white px-4 py-2 text-xs font-bold transition cursor-pointer shadow-lg shadow-amber-950"
              >
                <PlusCircle className="h-4 w-4" />
                <span>{generating ? 'A auditar...' : 'Gerar Relatório de Combustível'}</span>
              </button>

              {latestFuel && (
                <button
                  onClick={() => handleExportCsv(latestFuel)}
                  className="flex items-center gap-1.5 rounded-xl border border-[#2A3E52] bg-[#172533] hover:bg-[#223548] text-slate-200 px-4 py-2 text-xs font-bold transition cursor-pointer"
                >
                  <Download className="h-4 w-4 text-amber-400" />
                  <span>Exportar Excel (.csv)</span>
                </button>
              )}
            </div>
          </div>

          {latestFuel && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="rounded-xl border border-[#21303E] bg-[#0E1620] p-4 space-y-1">
                <span className="text-[11px] font-mono uppercase text-slate-400">Litros Abastecidos</span>
                <div className="text-xl font-bold font-mono text-white">
                  {Number(latestFuel.summaryMetrics.totalLitros).toLocaleString('pt-AO')} L
                </div>
                <span className="text-[10px] text-slate-500">Gasóleo rodoviário consumido</span>
              </div>

              <div className="rounded-xl border border-[#21303E] bg-[#0E1620] p-4 space-y-1">
                <span className="text-[11px] font-mono uppercase text-slate-400">Gasto Total Gasóleo</span>
                <div className="text-xl font-bold font-mono text-amber-400">
                  {Number(latestFuel.summaryMetrics.totalGastoAoa).toLocaleString('pt-AO')} Kz
                </div>
                <span className="text-[10px] text-slate-500">Custo financeiro faturado</span>
              </div>

              <div className="rounded-xl border border-[#21303E] bg-[#0E1620] p-4 space-y-1">
                <span className="text-[11px] font-mono uppercase text-slate-400">Média da Frota</span>
                <div className="text-xl font-bold font-mono text-white">
                  {latestFuel.summaryMetrics.mediaFrotaKmL} Km / Litro
                </div>
                <span className="text-[10px] text-slate-500">Meta padrão: 2.80 Km/L</span>
              </div>

              <div className="rounded-xl border border-[#21303E] bg-[#0E1620] p-4 space-y-1">
                <span className="text-[11px] font-mono uppercase text-slate-400">Alertas de Desvio / Suspeita</span>
                <div className="text-xl font-bold font-mono text-rose-400 flex items-center gap-1">
                  <AlertTriangle className="h-4 w-4" />
                  <span>{latestFuel.summaryMetrics.desviosSuspeitosLitros} Litros</span>
                </div>
                <span className="text-[10px] text-slate-500">Consumos anómalos detetados</span>
              </div>
            </div>
          )}

          {latestFuel && (
            <div className="rounded-xl border border-[#21303E] bg-[#0E1620] overflow-hidden shadow-lg">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#21303E] bg-[#121B25] text-[11px] font-mono text-slate-400">
                      {latestFuel.tableHeaders.map((header, idx) => (
                        <th key={idx} className="p-3 font-semibold">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1B2735] text-slate-300 font-mono text-xs">
                    {latestFuel.tableRows.map((row, rowIdx) => (
                      <tr key={rowIdx} className="hover:bg-[#141E2A] transition">
                        {row.map((cell, cellIdx) => (
                          <td
                            key={cellIdx}
                            className={`p-3 ${
                              cellIdx === 0
                                ? 'font-bold text-white'
                                : String(cell).includes('Alerta')
                                ? 'font-bold text-rose-400'
                                : cellIdx === 4
                                ? 'font-bold text-amber-300'
                                : ''
                            }`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SALÁRIOS & DIÁRIAS DOS MOTORISTAS */}
      {activeTab === 'salarios' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#111A24] p-4 rounded-xl border border-[#21303E]">
            <div>
              <h3 className="text-sm font-bold text-white">Processamento Salarial &amp; Diárias TIR (LGT Angola)</h3>
              <p className="text-xs text-slate-400">
                Identificador: <strong className="text-blue-400 font-mono">{latestPayroll?.id || 'Pendente'}</strong> · {latestPayroll?.periodLabel}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleGeneratePayroll}
                disabled={generating}
                className="flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-4 py-2 text-xs font-bold transition cursor-pointer shadow-lg shadow-blue-950"
              >
                <PlusCircle className="h-4 w-4" />
                <span>{generating ? 'A processar...' : 'Processar Folha & Diárias'}</span>
              </button>

              {latestPayroll && (
                <button
                  onClick={() => handleExportCsv(latestPayroll)}
                  className="flex items-center gap-1.5 rounded-xl border border-[#2A3E52] bg-[#172533] hover:bg-[#223548] text-slate-200 px-4 py-2 text-xs font-bold transition cursor-pointer"
                >
                  <Download className="h-4 w-4 text-blue-400" />
                  <span>Exportar Excel (.csv)</span>
                </button>
              )}
            </div>
          </div>

          {latestPayroll && (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="rounded-xl border border-[#21303E] bg-[#0E1620] p-4 space-y-1">
                <span className="text-[11px] font-mono uppercase text-slate-400">Motoristas Processados</span>
                <div className="text-xl font-bold font-mono text-white">
                  {latestPayroll.summaryMetrics.totalMotoristas} Motoristas
                </div>
                <span className="text-[10px] text-slate-500">Tripulação pesados &amp; TIR</span>
              </div>

              <div className="rounded-xl border border-[#21303E] bg-[#0E1620] p-4 space-y-1">
                <span className="text-[11px] font-mono uppercase text-slate-400">Massa Salarial Bruta</span>
                <div className="text-xl font-bold font-mono text-white">
                  {Number(latestPayroll.summaryMetrics.totalBrutoAoa).toLocaleString('pt-AO')} Kz
                </div>
                <span className="text-[10px] text-slate-500">Base + Diárias Viagem + Extras</span>
              </div>

              <div className="rounded-xl border border-[#21303E] bg-[#0E1620] p-4 space-y-1">
                <span className="text-[11px] font-mono uppercase text-slate-400">Descontos Legais (INSS/IRT)</span>
                <div className="text-xl font-bold font-mono text-rose-400">
                  {Number(latestPayroll.summaryMetrics.totalDescontosAoa).toLocaleString('pt-AO')} Kz
                </div>
                <span className="text-[10px] text-slate-500">3% Seg. Social + Retenção IRT</span>
              </div>

              <div className="rounded-xl border border-[#21303E] bg-[#0E1620] p-4 space-y-1">
                <span className="text-[11px] font-mono uppercase text-slate-400">Total Líquido Bancário</span>
                <div className="text-xl font-bold font-mono text-blue-400">
                  {Number(latestPayroll.summaryMetrics.totalLiquidoAoa).toLocaleString('pt-AO')} Kz
                </div>
                <span className="text-[10px] text-slate-500">Ordens de transferência emitidas</span>
              </div>
            </div>
          )}

          {latestPayroll && (
            <div className="rounded-xl border border-[#21303E] bg-[#0E1620] overflow-hidden shadow-lg">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#21303E] bg-[#121B25] text-[11px] font-mono text-slate-400">
                      {latestPayroll.tableHeaders.map((header, idx) => (
                        <th key={idx} className="p-3 font-semibold">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1B2735] text-slate-300 font-mono text-xs">
                    {latestPayroll.tableRows.map((row, rowIdx) => (
                      <tr key={rowIdx} className="hover:bg-[#141E2A] transition">
                        {row.map((cell, cellIdx) => (
                          <td
                            key={cellIdx}
                            className={`p-3 ${
                              cellIdx === 1
                                ? 'font-bold text-white'
                                : cellIdx === 4
                                ? 'font-semibold text-emerald-400'
                                : cellIdx === 10
                                ? 'font-bold text-blue-400'
                                : ''
                            }`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: HISTÓRICO COMPLETO NA BASE DE DADOS */}
      {activeTab === 'historico' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Relatórios Guardados com Identificadores Universais</h3>
            <span className="text-xs font-mono text-slate-400">Total: {reports.length} relatórios gerados</span>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {reports.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-[#21303E] bg-[#0E1620] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-slate-500 transition"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-purple-400 bg-purple-500/15 border border-purple-500/30 px-2 py-0.5 rounded">
                      {r.id}
                    </span>
                    <span className="text-xs font-mono text-slate-400">Tipo: {r.reportType}</span>
                  </div>
                  <h4 className="text-sm font-bold text-white">{r.title}</h4>
                  <p className="text-xs text-slate-400">
                    Gerado em {new Date(r.generatedAt).toLocaleString('pt-AO')} por {r.generatedBy.name} ({r.generatedBy.role}) · Período: {r.periodLabel}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleExportPdf(r)}
                    className="flex items-center gap-1.5 rounded-lg border border-[#3A526A] bg-[#162534] hover:bg-[#1F3347] text-white px-3 py-2 text-xs font-bold transition cursor-pointer shadow-sm"
                    title="Descarregar como Documento PDF"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#5B8FBF]" />
                    <span>PDF</span>
                  </button>
                  <button
                    onClick={() => handleExportCsv(r)}
                    className="flex items-center gap-1.5 rounded-lg border border-[#283C50] bg-[#141F2B] hover:bg-[#1E2D3E] text-slate-200 px-3 py-2 text-xs font-bold transition cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-purple-400" />
                    <span>Excel (.csv)</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      </div>
    </div>
  );
};
