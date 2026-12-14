/**
 * Utilitários de formatação de data para o padrão nacional de Angola (dia-mês-ano).
 * Converte formatos ISO (YYYY-MM-DD) para DD/MM/AAAA conforme exigido pelo Regime Jurídico das Faturas (Decreto 71/25).
 */

export const formatDateDMY = (dateStr?: string | Date | null, separator = '/'): string => {
  if (!dateStr) return '';
  
  if (dateStr instanceof Date) {
    if (isNaN(dateStr.getTime())) return '';
    const day = String(dateStr.getDate()).padStart(2, '0');
    const month = String(dateStr.getMonth() + 1).padStart(2, '0');
    const year = dateStr.getFullYear();
    return `${day}${separator}${month}${separator}${year}`;
  }

  const str = String(dateStr).trim();
  if (!str) return '';

  // Se já tiver formato ISO YYYY-MM-DD...
  const dateOnly = str.includes('T') ? str.split('T')[0] : str.split(' ')[0];
  const parts = dateOnly.split(/[-/]/);

  if (parts.length === 3) {
    // Caso 1: YYYY-MM-DD
    if (parts[0].length === 4) {
      const [year, month, day] = parts;
      return `${day.padStart(2, '0')}${separator}${month.padStart(2, '0')}${separator}${year}`;
    }
    // Caso 2: DD-MM-YYYY ou DD/MM/YYYY
    if (parts[2].length === 4) {
      const [day, month, year] = parts;
      return `${day.padStart(2, '0')}${separator}${month.padStart(2, '0')}${separator}${year}`;
    }
  }

  // Fallback com objeto Date
  try {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}${separator}${month}${separator}${year}`;
    }
  } catch {
    // fallback
  }

  return str;
};

export const formatDateTimeDMY = (dateStr?: string | Date | null, separator = '/'): string => {
  if (!dateStr) return '';
  
  try {
    const d = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
    if (!isNaN(d.getTime())) {
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      return `${day}${separator}${month}${separator}${year} ${hours}:${minutes}`;
    }
  } catch {
    // fallback
  }

  if (typeof dateStr === 'string' && dateStr.includes('T')) {
    const [dPart, tPart] = dateStr.split('T');
    return `${formatDateDMY(dPart, separator)} ${tPart.slice(0, 5)}`;
  }

  return formatDateDMY(dateStr, separator);
};
