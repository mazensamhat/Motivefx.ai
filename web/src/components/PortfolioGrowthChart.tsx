import { TrendingDown, TrendingUp } from "lucide-react";
import type { BrandModuleId } from "../brand/moduleBrand";
import { MODULE_BRAND } from "../brand/moduleBrand";
import { generateGrowthSeries, growthPercent } from "../utils/sparkline";
import { NeonAreaChart } from "./NeonAreaChart";

interface Props {
  portfolioValue: number;
  module: BrandModuleId;
  seed?: number;
  illustrative?: boolean;
}

export function PortfolioGrowthChart({ portfolioValue, module, seed = 0, illustrative = false }: Props) {
  if (!illustrative) return (
    <div className="hero-growth-chart">
      <div className="hero-growth-chart-header">
        <span className="hero-growth-chart-label">Recorded portfolio history</span>
      </div>
      <p className="hero-metric-sub">Portfolio history is unavailable in this summary.</p>
      <div className="hero-growth-chart-footer"><span>No recorded return is inferred from the current value.</span></div>
    </div>
  );
  const brand = MODULE_BRAND[module];
  const points = generateGrowthSeries(portfolioValue, 30, seed);
  const pct = growthPercent(points);
  const positive = pct >= 0;
  const color = positive ? brand.accent : "#ff5252";

  return (
    <div className="hero-growth-chart">
      <div className="hero-growth-chart-header">
        <span className="hero-growth-chart-label">Illustrative simulation</span>
        <span className="hero-growth-chart-trend" style={{ color }}>
          {positive ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
          {positive ? "+" : ""}
          {pct.toFixed(1)}%
        </span>
      </div>
      <NeonAreaChart points={points} color={color} height={88} />
      <div className="hero-growth-chart-footer">
        <span>Generated illustration</span>
        <span>Not recorded returns</span>
      </div>
    </div>
  );
}
