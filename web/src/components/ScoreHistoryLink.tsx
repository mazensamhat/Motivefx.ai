import "../styles/historical-replay.css";
import {scoreHistoryLink} from '../lib/replayLink';
export function ScoreHistoryLink({market,symbol,recordedAt,label='Score history'}:{market?:string;symbol?:string;recordedAt?:string|null;label?:string}){
 return <a className="score-history-link" aria-label={symbol?`Score history for ${symbol}`:label} href={scoreHistoryLink(market,symbol,recordedAt)} onClick={e=>e.stopPropagation()} title={symbol?'Search available recorded observations for this instrument. The currently displayed score may not be archived.':'Browse recorded instrument scores. Aggregate, illustrative and unrecorded scores may have no stored history.'}>{label}</a>;
}
