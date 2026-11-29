import type { UseRatesResult } from "../hooks/useRates";

interface HeaderProps {
  dataState: UseRatesResult["dataState"];
  savedAt: UseRatesResult["savedAt"];
  generatedAt: UseRatesResult["generatedAt"];
  isRefreshing: UseRatesResult["isRefreshing"];
  onRefresh: UseRatesResult["refresh"];
}

export function Header({ dataState, savedAt, generatedAt: _generatedAt, isRefreshing, onRefresh }: HeaderProps) {
  const getStatusInfo = () => {
    switch (dataState) {
      case "live":
        return { label: `En vivo (${savedAt ? new Date(savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "sin fecha"})`, className: "live" };
      case "cached":
        return { label: "Caché", className: "cached" };
      case "degraded":
        return { label: "Parcial", className: "degraded" };
      case "offline":
        return { label: `Offline · ${savedAt ? new Date(savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Guardado"}`, className: "offline" };
      case "error":
        return { label: "Sin tasas", className: "error" };
      default:
        return { label: "Cargando...", className: "cached" };
    }
  };

  const status = getStatusInfo();

  return (
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
        <h1 style={{ fontSize: "20px", fontWeight: "600", margin: 0, letterSpacing: "-0.4px" }}>
          Rate <span style={{ fontFamily: "var(--serif)", fontStyle: "italic", fontWeight: 400, color: "var(--text-muted)" }}>comparator</span>
        </h1>
        <div className="badge">
          <span className={`dot ${status.className}`} />
          <span>{status.label}</span>
        </div>
      </div>
      <button
        type="button"
        className="btn"
        onClick={onRefresh}
        disabled={isRefreshing}
        aria-label="Actualizar tasas"
        style={{ padding: "8px 12px", fontSize: "14px", height: "38px" }}
      >
        {isRefreshing ? "Actualizando..." : "Refrescar"}
      </button>
    </header>
  );
}
