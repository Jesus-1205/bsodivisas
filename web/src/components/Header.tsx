import type { UseRatesResult } from "../hooks/useRates";
import { formatRelativeAge } from "../lib/format";

interface HeaderProps {
  dataState: UseRatesResult["dataState"];
  savedAt: UseRatesResult["savedAt"];
  generatedAt: UseRatesResult["generatedAt"];
  isRefreshing: UseRatesResult["isRefreshing"];
  onRefresh: UseRatesResult["refresh"];
}

function formatTimeShort(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function Header({ dataState, savedAt, generatedAt, isRefreshing, onRefresh }: HeaderProps) {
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
      case "cached": {
        const age = activeIso ? formatRelativeAge(activeIso) : null;
        const suffix =
          activeTime && age && age !== "sin fecha" && age !== "hace unos segundos"
            ? `${activeTime} (${age})`
            : activeTime;
        return {
          label: suffix ? `Actualizado · ${suffix}` : "Actualizado",
          className: "live",
        };
      }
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
          Rate <span className="app-title-accent">comparator</span>
        </h1>
        <div className="status-badge" aria-live="polite">
          <span className={`status-dot ${status.className}`} aria-hidden="true" />
          <span>{status.label}</span>
        </div>
      </div>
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
    </header>
  );
}
