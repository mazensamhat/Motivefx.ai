import {normalizeResearchMissions, type ResearchEvidence} from "./research-missions";

export type EvidenceDeskEntry = {
  key: string;
  evidence: ResearchEvidence;
  origin: "brief" | "mission";
  recordedAt: string | null;
  recordedIn: Array<{id: string; question: string}>;
};

/** Matching copies are one desk entry, not independent corroboration. Freshness
 * is a recording-time label, so it cannot identify a different observation. */
export function evidenceDeskKey(e: ResearchEvidence): string {
  return JSON.stringify([e.market,e.id,e.symbol,e.provider,e.observedAt,e.summary,
    e.kind,e.score,e.risk,e.limitations,e.invalidatedBy,e.sourceUrl ?? null]);
}

export function collectEvidenceDesk(current: readonly ResearchEvidence[], missionInput: unknown): EvidenceDeskEntry[] {
  const entries = new Map<string,EvidenceDeskEntry>();
  for (const evidence of current) {
    const key = evidenceDeskKey(evidence);
    if (!entries.has(key)) entries.set(key,{key,evidence,origin:"brief",recordedAt:null,recordedIn:[]});
  }
  const history = normalizeResearchMissions(missionInput).flatMap(mission =>
    mission.events.filter(event => event.kind === "evidence").flatMap(event =>
      event.evidence.map(evidence => ({evidence,at:event.at,mission:{id:mission.id,question:mission.question}}))
    )
  ).sort((a,b) => Date.parse(b.at)-Date.parse(a.at));
  for (const record of history) {
    const key = evidenceDeskKey(record.evidence);
    let entry = entries.get(key);
    if (!entry) {
      entry = {key,evidence:record.evidence,origin:"mission",recordedAt:record.at,recordedIn:[]};
      entries.set(key,entry);
    }
    if (!entry.recordedAt) entry.recordedAt = record.at;
    if (!entry.recordedIn.some(mission => mission.id === record.mission.id)) entry.recordedIn.push(record.mission);
  }
  return [...entries.values()];
}

export function filterDeskEvidence(entries: readonly EvidenceDeskEntry[], query: string, market: string): EvidenceDeskEntry[] {
  const search = query.trim().toLowerCase();
  return entries.filter(({evidence,recordedIn}) => (market === "all" || evidence.market === market) &&
    `${evidence.symbol} ${evidence.summary} ${evidence.provider} ${recordedIn.map(mission => mission.question).join(" ")}`.toLowerCase().includes(search));
}
