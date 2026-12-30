/** Manual account diagnostic only. No odds/scores/historical endpoint or paid quota. */
type AccessResult = {
  checkedAt: string; status: "authorized" | "unauthorized" | "quota_exhausted" | "not_configured" | "unknown";
  httpStatus: number | null; providerCode: string | null; nflListed: boolean | null;
  creditsRemaining: number | null; creditsUsed: number | null; lastRequestCredits: number | null;
  endpoint: "/v4/sports"; quotaCostExpected: 0; limitation: string;
};
let cached: {key:string; until:number; promise:Promise<AccessResult>} | null = null;
const numeric = (value:string|null) => value!=null && /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
const limitation = "Sports-list authentication only; this does not prove paid historical access, bookmaker coverage, usage rights or successful NFL odds/scores retrieval.";
export async function checkOddsAccess(): Promise<AccessResult> {
  const key=process.env.THE_ODDS_API_KEY?.trim()??"";
  if(cached?.key===key&&cached.until>Date.now())return cached.promise;
  const promise=(async():Promise<AccessResult>=>{
    const base:AccessResult={checkedAt:new Date().toISOString(),status:"unknown",httpStatus:null,providerCode:null,nflListed:null,creditsRemaining:null,creditsUsed:null,lastRequestCredits:null,endpoint:"/v4/sports",quotaCostExpected:0,limitation};
    if(!key)return {...base,status:"not_configured"};
    const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),5000);
    try{
      const response=await fetch("https://api.the-odds-api.com/v4/sports/?all=true",{
        method:"GET",headers:{"x-api-key":key,Accept:"application/json"},cache:"no-store",redirect:"error",signal:controller.signal,
      });
      const common={...base,httpStatus:response.status,creditsRemaining:numeric(response.headers.get("x-requests-remaining")),creditsUsed:numeric(response.headers.get("x-requests-used")),lastRequestCredits:numeric(response.headers.get("x-requests-last"))};
      if(Number(response.headers.get("content-length")??0)>262144)return common;
      if(!response.body)return common;
      const reader=response.body.getReader();let bytes=0;const chunks:Uint8Array[]=[];
      try{while(true){const next=await reader.read();if(next.done)break;bytes+=next.value.byteLength;if(bytes>262144){await reader.cancel();return common;}chunks.push(next.value);}}finally{reader.releaseLock();}
      const joined=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){joined.set(chunk,offset);offset+=chunk.byteLength;}
      const text=new TextDecoder().decode(joined);
      let body:unknown;try{body=JSON.parse(text);}catch{return common;}
      if(response.ok&&Array.isArray(body)&&body.every(row=>row&&typeof row==="object"&&typeof row.key==="string"))return {...common,status:"authorized",nflListed:body.some(row=>row.key==="americanfootball_nfl")};
      const raw=body&&typeof body==="object"&&!Array.isArray(body)?(body as Record<string,unknown>).error_code:null;
      const providerCode=typeof raw==="string"&&["INVALID_KEY","DEACTIVATED_KEY","MISSING_KEY","OUT_OF_USAGE_CREDITS"].includes(raw)?raw:null;
      return {...common,providerCode,status:providerCode==="OUT_OF_USAGE_CREDITS"?"quota_exhausted":response.status===401||response.status===403?"unauthorized":"unknown"};
    }catch{return base;}finally{clearTimeout(timer);}
  })();
  cached={key,until:Date.now()+60000,promise};return promise;
}
