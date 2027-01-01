import type { BrandModuleId } from "../brand/moduleBrand";
import { PortfolioGrowthChart } from "./PortfolioGrowthChart";

interface Props {
  label: string;
  value: number | null | undefined;
  subtitle?: string;
  activeStakes?: number;
  module: BrandModuleId;
  simulation?: boolean;
}

export function PortfolioOverview({ label, value, subtitle, activeStakes, module, simulation = false }: Props) {
  if (value == null || !Number.isFinite(value)) return null;
  const stakes = activeStakes != null && Number.isFinite(activeStakes) && activeStakes >= 0 ? activeStakes : null;
  return (
    <div className="hero-metric-panel">
      <div className="hero-metric-glow" aria-hidden />
      <div className="hero-metric-left">
        <div>
          <div className="hero-metric-label">{label}</div>
          <div className="hero-metric-value">
            ${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          {subtitle && <div className="hero-metric-sub">{subtitle}</div>}
        </div>
        <div className="hero-metric-stats">
          <div className="hero-stat-block">
            <span className="hero-stat-label">Recorded allocation</span>
            <span className="hero-stat-value" title={stakes == null ? "Allocation is not supplied by this summary." : undefined}>
              {stakes == null ? "—" : `$${stakes.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
            </span>
          </div>
          <div className="hero-stat-block">
            <span className="hero-stat-label">Historical outcome rate</span>
            <span className="hero-stat-value" title="Requires verified settled outcomes. Recommendation confidence is not a win rate.">—</span>
          </div>
        </div>
      </div>
      <PortfolioGrowthChart portfolioValue={value} module={module} illustrative={simulation} />
    </div>
  );
}
