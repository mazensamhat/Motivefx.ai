/** Preserve the economic meaning of a filing; missing facts are never estimated. */
export type InsiderRecord = {name?:string;change?:number|null;share?:number|null;filingDate?:string;transactionDate?:string;transactionCode?:string;transactionPrice?:number|null};
const categories:Record<string,string>={P:"buy",S:"sell",A:"grant",G:"gift",F:"tax_withholding",M:"exercise",C:"conversion",D:"issuer_transfer"};
const validDate=(value:unknown)=>typeof value==="string"&&Number.isFinite(Date.parse(value))?value:undefined;
export function insiderActivity(rows:InsiderRecord[],symbol:string,startId=0,fetchedAt=new Date().toISOString()) {
  return rows.slice(0,8).map((row,index)=>{
    const code=String(row.transactionCode??"").trim().toUpperCase();
    const shares=typeof row.change==="number"&&Number.isFinite(row.change)?Math.abs(row.change):undefined;
    const price=typeof row.transactionPrice==="number"&&Number.isFinite(row.transactionPrice)&&row.transactionPrice>0?row.transactionPrice:undefined;
    const transactionDate=validDate(row.transactionDate),filingDate=validDate(row.filingDate);
    const side=categories[code]??"other";
    return {id:`ins-${symbol}-${startId+index}`,symbol,actor:row.name?.trim()||"Insider not provided",actorType:"insider",side,
      transactionCode:code||undefined,shares,price,amountUsd:shares!=null&&price!=null?Math.round(shares*price*100)/100:undefined,
      timestamp:transactionDate??filingDate??"",timestampKind:transactionDate?"transaction":filingDate?"filing":"unknown",
      transactionDate,filingDate,sourceProvider:"Finnhub",sourceType:"LIVE",fetchedAt,
      note:`Form 4 · ${code||"unknown code"} · ${side.replaceAll("_"," ")}${!transactionDate&&filingDate?" · filing date; transaction date unavailable":""}${price==null?" · transaction price unavailable":""}`};
  });
}
