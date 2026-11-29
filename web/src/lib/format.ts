export function formatUsd(value: number): string {
  return new Intl.NumberFormat("es-VE", {
    style: "currency",
    currency: "USD",
  }).format(value).replace(/\u00A0/g, " "); // Reemplaza espacio duro por normal para tests
}

export function formatVes(value: number): string {
  // Creamos un formateador simple personalizado para evitar "Bs.S"
  return new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value) + " Bs";
}

export function formatRate(value: number): string {
  return new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value) + " Bs";
}

export function formatPercent(value: number): string {
  return new Intl.NumberFormat("es-VE", {
    maximumFractionDigits: 1,
  }).format(value) + " %";
}

export function formatRelativeAge(isoDate: string | null, nowMs: number = Date.now()): string {
  if (!isoDate) return "sin fecha";
  const dateMs = Date.parse(isoDate);
  if (!Number.isFinite(dateMs)) return "sin fecha";
  
  const diffSecs = Math.floor((nowMs - dateMs) / 1000);
  
  if (diffSecs < 60) return "hace unos segundos";
  const diffMins = Math.floor(diffSecs / 60);
  if (diffMins < 60) return `hace ${diffMins} min`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  return `hace ${diffDays} d`;
}
