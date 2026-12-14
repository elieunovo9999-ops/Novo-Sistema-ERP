# Relatório de Diagnóstico Técnico e Funcional — `analise_1`
**Projeto:** NEXXUS — Transportes & Logística (Angola)  
**Data de Referência (Baseline):** 2026-12-13  
**Objetivo:** Servir de métrica oficial de referência (*baseline*) para auditar e comparar tudo o que for resolvido versus o que permanecer pendente até à finalização do sistema.

---

## 1. Estado Geral do Projeto (Opinião Sincera)
O projeto atingiu um nível avançado de **protótipo funcional completo / pré-produção operacional** para gestão logística angolana (AGT, Kz, IRT/INSS, ALD, CMMS, WMS FIFO, Subcontratados Back-to-Back, Fundo de Maneio e App do Motorista). A cobertura funcional e a interface estão maduras, mas existem **quebras de integração interna**, **duplicação de fontes de verdade**, **indicadores financeiros parciais/estáticos** e **pontos de segurança/arquitetura** que precisam de consolidação antes de operar em produção real com dados críticos.

---

## A) Fluxo de Informação (Arquitetura & Dados)

### O que funciona bem
- Ciclo base de Pedido → Despacho/Rastreio → Entrega/POD → Facturação AGT e Contabilidade por Partidas Dobradas.
- Integração operacional entre CMMS (Oficina) ↔ WMS (Armazém FIFO) ↔ Contas a Pagar / Contabilidade.
- Regra Back-to-Back de Subcontratados associada à liquidação do cliente.

### Onde o fluxo de informação quebra ou duplica (Métricas A.1 – A.4)
- [ ] **A.1 — Facturação Paralela (`invoices` vs `agtInvoices`):** Existem dois sistemas de facturação a correr em paralelo (`billingService.ts` / coleção `invoices` usado pelo `orderService` e pelo Dashboard vs. `agtBillingService.ts` / coleção `agtInvoices` usado na Central Financeira AGT). Converter uma Proforma para Factura Final no `billingService` não gera/sincroniza automaticamente a factura certificada AGT, e o Dashboard principal lê `invoices` em vez de reflectir as facturas AGT reais.
- [ ] **A.2 — Duplicação de Pessoal e Motoristas (`drivers` vs `employees`):** Os motoristas vivem em duas coleções descoordenadas (`driverService.ts` / `drivers` vs. `employeeService.ts` / `employees`). Os ficheiros bancários do `hrService.ts` (BAI, BFA, BIC) geram IBANs sintéticos em vez de lerem o IBAN e o banco reais cadastrados no `employeeService`, e novos motoristas registados não sincronizam com a ficha de RH (além de ainda existir prefixo de carta `PT-` por defeito).
- [ ] **A.3 — Chat do Servidor Volátil em Memória RAM (`server.ts`):** O endpoint `/api/messages/*` guarda mensagens num `Map` apenas em memória RAM (`serverMessagesMap`), perdendo o histórico do servidor em qualquer reinício, enquanto o `messageService.ts` faz polling agressivo a cada 3 segundos mesmo quando o Firestore está disponível.
- [ ] **A.4 — Desconexão entre Fundo de Maneio e Despesas de Circulação:** As despesas de estrada registadas pelo motorista na App (`cashAdvanceService.ts` — portagens, báscula, alimentação, combustível de emergência, avaria) não entram automaticamente no livro unificado de Despesas de Circulação (`circulationExpenseService.ts`), obrigando a duplo lançamento ou deixando lacunas no apuramento de custos de viagem; e a liquidação/auditoria do fundo de maneio não concilia automaticamente esses lançamentos.

---

## B) Fluxo do Dinheiro (Tesouraria, Rentabilidade & Fecho)

### O que funciona bem
- Facturação AGT com séries, notas de crédito, retenção na fonte (6,5%), IVA cativado e livro diário automático.
- Controlo Back-to-Back de subcontratados (bloqueio de pagamento até recebimento do cliente).
- Contas a Pagar a Fornecedores com projeção de obrigações e baixas parciais/totais.
- Folha Salarial com IRT marginal AGT e INSS (3% trabalhador + 8% entidade patronal).

### Onde o fluxo do dinheiro precisa de fecho real (Métricas B.1 – B.3)
- [ ] **B.1 — Radar de Liquidez e KPIs Estáticos no Dashboard:** O painel "Radar de Capital de Giro & Liquidez" no `DashboardStation.tsx` apresenta valores fixos/hardcoded (`-31.278.267 Kz`, `~384.425 Kz / mês`, `+7.895.667 Kz / mês` e grelha estática de Mês 1 a Mês 6) sem ligação aos dados reais dos serviços financeiros.
- [ ] **B.2 — Resíduos de Moeda Europeia (EUR vs Kz):** O método `reconcileInvoiceWithGps` no `billingService.ts` ainda usa constantes da fase em Euros (`fuelPricePerLiter = 1.55` e custo operacional `0.55 / km`), distorcendo gravemente as margens e reconciliações em Kwanzas (AOA).
- [ ] **B.3 — Ausência de Consolidação Financeira Global (DRE Real & Liquidação Real):** Falta um motor consolidado que junte todas as fontes de receita e despesa (Receitas AGT facturadas vs. efectivamente recebidas em caixa, Combustível + Circulação, Oficina CMMS + Peças WMS, Fornecedores pagos vs. em aberto, Subcontratados pagos/liberados/bloqueados, Folha Salarial + INSS Patronal 8%, ALD/Seguros da Frota) e entregue:
  - Resultado Operacional por Competência (**DRE Global**);
  - **Visualização da Liquidação Real** (Caixa Efectivamente Recebido vs. Efectivamente Pago vs. Pendente);
  - Rentabilidade real por viatura (DRE da Frota) com impressão A4 / exportação PDF.

---

## C) Fluxo de Trabalho (Operação & Experiência de Utilizador)
- Fluxo ponta-a-ponta bem estruturado entre Polo Comercial, Operações/Tráfego, Frota/Oficina/Armazém, RH, Finanças AGT e App do Motorista.
- Suporte a impressão A4 e PDF para documentos fiscais e relatórios operacionais.

---

## D) Pontos Fortes
1. **Aderência Fiscal e Operacional a Angola:** Kwanzas (AOA), regras AGT, retenção 6,5%, IRT marginal, INSS 3%/8%, bancos locais (BAI/BFA/BIC), ALD e operação interprovincial.
2. **Amplitude de ERP Logístico Completo:** Integra Comercial, CRM, Operações, Telemetria, CMMS, WMS FIFO, RH, Prestadores TRP, Subcontratados Back-to-Back e Contabilidade.
3. **Interligação de Domínios Críticos:** Baixa de peças do WMS directamente para Ordens de Serviço da Oficina e geração automática de lançamentos contabilísticos.
4. **Usabilidade de Mesa Operacional:** Navegação por polos de trabalho com acções rápidas e exportação documental limpa.

---

## E) Pontos Fracos (A Tratar em Fase Posterior)
- [ ] **W.1 — Segurança de Base de Dados e Autenticação:** `firestore.rules` excessivamente permissivas e autenticação simulada/sem reforço completo por papel (RBAC real com Firebase Auth).
- [ ] **W.2 — Ficheiros Monolíticos:** Componentes muito extensos (ex: `AgtFinanceStation.tsx`, `OperationalWorkbench.tsx`, `DriverApp.tsx`) que dificultam manutenção a longo prazo.
- [ ] **W.3 — Telemetria GPS Simulada:** Corredores rodoviários e leituras GPS ainda baseados em simulação estática no `gpsService.ts` em vez de ingestão real de rastreadores/API.
- [ ] **W.4 — Dados de Demonstração Misturados com Operação:** Seeds iniciais carregados em memória/Firestore sem separação clara entre modo Demo e modo Produção limpo.
- [ ] **W.5 — Testes Automatizados:** Ausência de suite automatizada de testes unitários/integração para cálculos fiscais (IRT, AGT, FIFO, DRE).

---

## F) Roteiro Recomendado para Finalização
- **Fase 1 (Em Curso):** Fechar quebras do Fluxo de Informação (**A.1 – A.4**) e unificar o Fluxo do Dinheiro (**B.1 – B.3** + **Visualização da Liquidação Real**).
- **Fase 2:** Endurecer segurança (Firebase Auth real + RBAC + `firestore.rules` restritivas).
- **Fase 3:** Modularizar componentes monolíticos e separar dados de demonstração de ambiente de produção limpo.
- **Fase 4:** Integrar telemetria GPS real, assinatura/validação SAFT-AO avançada e testes automatizados.
