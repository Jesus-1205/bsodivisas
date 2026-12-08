import type { UseRatesResult } from "../hooks/useRates";

interface HeaderProps {
  dataState: UseRatesResult["dataState"];
  savedAt: UseRatesResult["savedAt"];
  generatedAt: UseRatesResult["generatedAt"];
  isRefreshing: UseRatesResult["isRefreshing"];
  onRefresh: UseRatesResult["refresh"];
  onOpenCalculator: () => void;
}

function formatTimeShort(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function Header({ dataState, savedAt, generatedAt, isRefreshing, onRefresh, onOpenCalculator }: HeaderProps) {
  const getStatusInfo = () => {
    const activeIso = generatedAt ?? savedAt;
    const activeTime = formatTimeShort(activeIso);
    const offlineIso = savedAt ?? generatedAt;
    const offlineTime = formatTimeShort(offlineIso);

    switch (dataState) {
      case "live":
        return {
          label: activeTime ? `En vivo · ${activeTime}` : "En vivo",
          className: "live",
        };
      case "cached":
        return {
          label: activeTime ? `Actualizado · ${activeTime}` : "Actualizado",
          className: "live",
        };
      case "degraded":
        return {
          label: activeTime ? `Parcial · ${activeTime}` : "Parcial",
          className: "degraded",
        };
      case "offline":
        return {
          label: offlineTime ? `Offline / Guardado · ${offlineTime}` : "Offline / Guardado",
          className: "offline",
        };
      case "error":
        return { label: "Sin tasas", className: "error" };
      default:
        return { label: "Cargando...", className: "loading" };
    }
  };

  const status = getStatusInfo();

  return (
    <header className="app-header">
      <div className="app-title-group">
        <h1 className="app-title">
          Bs o <span className="app-title-accent">divisas</span>
        </h1>
        <div className="status-badge" aria-live="polite">
          <span className={`status-dot ${status.className}`} aria-hidden="true" />
          <span>{status.label}</span>
        </div>
      </div>
      <div className="header-actions">
        <button
          type="button"
          className="icon-pill"
          onClick={onOpenCalculator}
          aria-label="Abrir calculadora rápida"
          title="Calculadora rápida"
        >
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="4" y="2.5" width="16" height="19" rx="2.5" />
            <path d="M7.5 6.5h9M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h.01M16 19h.01" />
          </svg>
        </button>
        <button
          type="button"
          className="refresh-pill"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-busy={isRefreshing}
          aria-label="Actualizar tasas"
        >
          {isRefreshing && <span className="refresh-spinner" aria-hidden="true" />}
          <span>{isRefreshing ? "Actualizando..." : "Refrescar"}</span>
        </button>
      </div>
    </header>
  );
}
