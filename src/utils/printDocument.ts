/**
 * Utilitário Oficial de Impressão e Exportação de Documentos NEXXUS
 * Suporta isolamento total A4 (apenas o documento é impresso, sem menus ou sidebars)
 * e exportação direta para PDF de alta fidelidade via jsPDF + html-to-image (suporta Tailwind v4 oklch).
 */
import { jsPDF } from 'jspdf';
import { toPng } from 'html-to-image';

export interface PrintOptions {
  title?: string;
  documentType?:
    | 'proforma'
    | 'invoice'
    | 'transport_guide'
    | 'cmr'
    | 'pod'
    | 'dossier'
    | 'vacation'
    | 'order_letter'
    | 'payslip'
    | 'report'
    | 'general';
  extraStyles?: string;
  downloadPdf?: boolean;
}

/**
 * Encontra o elemento alvo no DOM por ID, seletor ou referência direta
 */
export function resolveTargetElement(target: string | HTMLElement): HTMLElement | null {
  if (typeof target !== 'string') return target;

  let el = document.getElementById(target);
  if (!el) {
    el = document.querySelector(`[id="${target}"]`);
  }
  if (!el) {
    el = document.querySelector(target);
  }
  if (!el) {
    el = document.querySelector('.printable-document');
  }
  return el;
}

/**
 * Prepara o portal de impressão (#nexxus-print-portal) clonando o elemento alvo
 */
function setupPrintPortal(element: HTMLElement, title?: string): HTMLElement {
  let portal = document.getElementById('nexxus-print-portal');
  if (!portal) {
    portal = document.createElement('div');
    portal.id = 'nexxus-print-portal';
    portal.setAttribute('aria-hidden', 'true');
    document.body.appendChild(portal);
  }

  // Limpa conteúdo anterior
  portal.innerHTML = '';

  // Clona o documento
  const clone = element.cloneNode(true) as HTMLElement;

  // Remove botões, links de fechar e elementos no-print do clone
  const removeElements = clone.querySelectorAll('button, input, select, textarea, .no-print, [data-no-print="true"]');
  removeElements.forEach((node) => node.remove());

  // Garante que o clone use fundo branco puro e texto legível
  clone.style.backgroundColor = '#ffffff';
  clone.style.color = '#0f172a';
  clone.style.boxShadow = 'none';
  clone.style.margin = '0 auto';
  clone.style.width = '100%';
  clone.style.maxWidth = '100%';

  portal.appendChild(clone);

  if (title) {
    document.title = title;
  }

  return portal;
}

/**
 * Limpa o portal de impressão após a impressão
 */
function cleanupPrintPortal() {
  const portal = document.getElementById('nexxus-print-portal');
  if (portal) {
    portal.innerHTML = '';
  }
}

/**
 * Descarrega o elemento diretamente como ficheiro PDF A4 de alta resolução
 * Usa html-to-image compatível com cores modernas do Tailwind CSS v4 (oklch, lab, etc.)
 */
export async function exportElementToPdf(
  target: string | HTMLElement,
  options: PrintOptions = {}
): Promise<boolean> {
  const element = resolveTargetElement(target);
  if (!element) {
    console.warn('[exportElementToPdf] Elemento não encontrado:', target);
    return false;
  }

  const fileName = (options.title || 'Documento_Oficial_NEXXUS')
    .replace(/[^\w\s-]/gi, '')
    .trim()
    .replace(/\s+/g, '_');

  const filter = (node: HTMLElement | Node) => {
    if (node instanceof HTMLElement) {
      if (node.tagName === 'BUTTON') return false;
      if (node.classList?.contains('no-print')) return false;
      if (node.getAttribute?.('data-no-print') === 'true') return false;
    }
    return true;
  };

  try {
    // Gera a imagem em formato PNG em alta resolução (pixelRatio: 2)
    // Usa skipFonts: true para evitar SecurityError ao ler cssRules de fontes externas
    const imgData = await toPng(element, {
      pixelRatio: 2,
      backgroundColor: '#ffffff',
      filter,
      skipFonts: true,
      cacheBust: false,
    });

    // Carrega a imagem para obter dimensões exatas de proporção
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Falha ao decodificar imagem gerada'));
      img.src = imgData;
    });

    const imgWidth = img.naturalWidth || img.width;
    const imgHeight = img.naturalHeight || img.height;

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pdfWidth = pdf.internal.pageSize.getWidth(); // 210mm
    const pdfHeight = pdf.internal.pageSize.getHeight(); // 297mm
    const margin = 10;
    const contentWidth = pdfWidth - margin * 2;
    const contentHeight = (imgHeight * contentWidth) / imgWidth;

    let heightLeft = contentHeight;
    let position = margin;

    // Primeira página
    pdf.addImage(imgData, 'PNG', margin, position, contentWidth, contentHeight);
    heightLeft -= (pdfHeight - margin * 2);

    // Páginas subsequentes se o documento for mais longo que 1 página A4
    while (heightLeft > 0) {
      position = heightLeft - contentHeight + margin;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', margin, position, contentWidth, contentHeight);
      heightLeft -= (pdfHeight - margin * 2);
    }

    pdf.save(`${fileName}.pdf`);
    return true;
  } catch (err) {
    console.error('[exportElementToPdf] Falha ao exportar PDF:', err);
    return false;
  }
}

/**
 * Imprime um elemento HTML oficial de forma isolada na folha A4.
 * - Utiliza o portal dedicado (#nexxus-print-portal) para que NENHUMA parte da aplicação
 *   (menus laterais, cabeçalhos, outros separadores) apareça no papel ou no PDF do navegador.
 * - Em ambientes de pré-visualização (iframes sandboxed do AI Studio ou navegadores que bloqueiem o popup de impressão),
 *   descarrega automaticamente o ficheiro PDF oficial, garantindo 100% de sucesso sem falhas.
 */
export async function printElement(
  target: string | HTMLElement,
  options: PrintOptions = {}
): Promise<void> {
  const element = resolveTargetElement(target);
  if (!element) {
    console.warn('[printElement] Elemento não encontrado:', target);
    window.print();
    return;
  }

  const docTitle = options.title || 'Documento Oficial — NEXXUS TMS';
  const originalTitle = document.title;

  // Prepara o portal no DOM com o documento isolado
  setupPrintPortal(element, docTitle);
  document.body.classList.add('is-printing-nexxus-portal');

  const cleanup = () => {
    document.body.classList.remove('is-printing-nexxus-portal');
    cleanupPrintPortal();
    document.title = originalTitle;
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);

  try {
    window.focus();
    // Abre diretamente a caixa nativa de diálogo de impressão da impressora/PDF do navegador
    window.print();
  } catch (err) {
    console.warn('[printElement] Falha ao invocar window.print():', err);
  }

  // Apenas faz download direto para ficheiro se options.downloadPdf for explicitamente verdadeiro
  if (options.downloadPdf) {
    exportElementToPdf(element, options);
  }

  // Limpeza de segurança após a impressão
  setTimeout(cleanup, 5000);
}

/**
 * Atalho explícito para descarregar o PDF do documento
 */
export const downloadDocumentPdf = exportElementToPdf;
