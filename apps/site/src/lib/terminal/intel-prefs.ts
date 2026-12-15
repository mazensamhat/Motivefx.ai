import { prisma } from "@motivefx/database";
import { DEFAULT_INTEL_PREFS, normalizePrefs } from "./engines/predictive";
import type { IntelPrefs } from "./engines/types";

export async function getIntelPrefs(userId: string | null | undefined, opts: { strict?: boolean } = {}): Promise<IntelPrefs> {
  if (!userId || userId === "demo" || userId.startsWith("u_")) {
    return {
      themeWatchlist: [...DEFAULT_INTEL_PREFS.themeWatchlist],
      alertRules: [...DEFAULT_INTEL_PREFS.alertRules],
      watchAgents: [],
    };
  }
  try {
    const row = await prisma.userIntelPref.findUnique({ where: { userId } });
    if (!row?.prefsJson) {
      return {
        themeWatchlist: [],
        alertRules: [...DEFAULT_INTEL_PREFS.alertRules],
        watchAgents: [],
      };
    }
    return normalizePrefs(JSON.parse(row.prefsJson));
  } catch (error) {
    if (opts.strict) throw error;
    return {
      themeWatchlist: [],
      alertRules: [...DEFAULT_INTEL_PREFS.alertRules],
      watchAgents: [],
    };
  }
}

export async function saveIntelPrefs(userId: string, prefs: IntelPrefs): Promise<IntelPrefs> {
  const row = userId && userId!=="demo" && !userId.startsWith("u_") ? await prisma.userIntelPref.findUnique({where:{userId}}) : null;
  const raw=row?JSON.parse(row.prefsJson):{};
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new Error("Saved intelligence preferences are unavailable.");
  const existing = normalizePrefs(raw);
  const merged: IntelPrefs = {
    ...existing,
    ...prefs,
    watchAgents: prefs.watchAgents ?? existing.watchAgents,
    portfolioBooks: prefs.portfolioBooks ?? existing.portfolioBooks,
  };
  const normalized = normalizePrefs(merged);
  // Mission history is server-owned; ordinary watch/preference saves cannot replace it.
  normalized.researchMissions = existing.researchMissions ?? [];
  if (!userId || userId === "demo" || userId.startsWith("u_")) {
    return normalized;
  }
  // A compare-and-swap protects edits from the hourly researcher and other open windows.
  if(row){
    const saved=await prisma.userIntelPref.updateMany({where:{userId,prefsJson:row.prefsJson},data:{prefsJson:JSON.stringify({...raw,...normalized})}});
    if(saved.count!==1)throw new Error("Preferences changed in another window. Refresh and retry.");
  }else{
    await prisma.userIntelPref.create({data:{userId,prefsJson:JSON.stringify(normalized)}});
  }
  return normalized;
}
