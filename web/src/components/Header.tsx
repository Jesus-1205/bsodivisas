import type { DataState } from "../types";
import { formatRelativeAge } from "../lib/format";

interface HeaderProps {
  dataState: DataState;
  savedAt: string | null;
  generatedAt: string | null;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export function Header({ dataState, savedAt, generatedAt, isRefreshing, onRefresh }: HeaderProps) {
  const getBadgeInfo = () => {
    switch (dataState) {
      case "live":
        return { label: `En vivo (${formatRelativeAge(generatedAt)})`, dot: "emerald" };
      case "cached":
        return { label: `Caché (${formatRelativeAge(generatedAt)})`, dot: "emerald" };
      case "degraded":
        return { label: "Parcial", dot: "amber" };
      case "offline":
        return { label: `Offline · Guardado (${formatRelativeAge(savedAt)})`, dot: "amber" };
      case "error":
        return { label: "Sin conexión", dot: "dim" };
      case "loading":
      default:
        return { label: "Cargando...", dot: "dim" };
    }
  };

  const badge = getBadgeInfo();

  return (
    <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
        <h1 style={{ fontSize: "20px", fontWeight: 600, margin: 0, letterSpacing: "-0.4px" }}>
          Rate <span style={{ fontFamily: "var(--serif)", fontStyle: "italic", fontWeight: 400, color: "var(--text-muted)" }}>comparator</span>
        </h1>
        <div className="badge">
          <span className={`dot ${badge.dot}`} />
          <span>{badge.label}</span>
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
