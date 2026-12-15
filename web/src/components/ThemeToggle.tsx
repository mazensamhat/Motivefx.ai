import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { APPEARANCE_LABELS, appearanceSnapshot, applyAppearance, subscribeAppearance, type Appearance } from "../lib/appearance";

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribeAppearance, appearanceSnapshot, () => "midnight-rose" as const);
  const light=theme.startsWith("light-");
  const counterpart:Appearance=theme.endsWith("copper")?(light?"dark-copper":"light-copper"):(light?"midnight-rose":"light-rose");
  return <div className="theme-picker">
    <button type="button" className="theme-toggle" aria-label={`Switch to ${light?"dark":"light"} mode`} title={`Switch to ${light?"dark":"light"} mode`} onClick={()=>applyAppearance(counterpart,true)}>{light?<Moon size={14} aria-hidden="true"/>:<Sun size={14} aria-hidden="true"/>}</button>
    <select aria-label="Workspace theme" value={theme} onChange={event=>applyAppearance(event.target.value as Appearance,true)}>
      <optgroup label="Dark themes"><option value="midnight-rose">{APPEARANCE_LABELS["midnight-rose"]}</option><option value="dark-copper">{APPEARANCE_LABELS["dark-copper"]}</option></optgroup>
      <optgroup label="Light themes"><option value="light-rose">{APPEARANCE_LABELS["light-rose"]}</option><option value="light-copper">{APPEARANCE_LABELS["light-copper"]}</option></optgroup>
    </select>
  </div>;
}

/** Reuse the existing brand mark with a transparent matte and palette-aware tint. */
export function ThemeBrandAssets() {
  return <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute", pointerEvents: "none" }}>
    <defs><filter id="motive-brand-transparent" colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
      <feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 5 0 -0.5" result="logo-alpha"/>
      <feFlood floodColor="var(--accent)" result="logo-color"/>
      <feComposite in="logo-color" in2="logo-alpha" operator="in"/>
    </filter></defs>
  </svg>;
}
