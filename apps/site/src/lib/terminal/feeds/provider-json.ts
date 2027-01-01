/** Bound headers and body consumption, cancel transport, and ignore late completion. */
export type ProviderJsonResult =
 | {status:"ok";data:unknown;stage:"body"}
 | {status:"error"|"timeout";errorCode:string;stage:"request"|"body"};
export async function fetchProviderJson(url:string,init:RequestInit & {next?:{revalidate:number}},budgetMs:number,parent?:AbortSignal):Promise<ProviderJsonResult>{
 const controller=new AbortController();let stage:"request"|"body"="request",expired=false;
 let timer:ReturnType<typeof setTimeout>|undefined;
 let expire:()=>void=()=>{};
 const timeout:Promise<ProviderJsonResult>=new Promise(resolve=>{expire=()=>{expired=true;controller.abort();resolve({status:"timeout",errorCode:"TIMEOUT",stage});};});
 if(parent?.aborted||!Number.isFinite(budgetMs)||budgetMs<=0)return {status:"timeout",errorCode:"TIMEOUT",stage};
 const deadline=Date.now()+budgetMs;
 parent?.addEventListener("abort",expire,{once:true});
 timer=setTimeout(expire,budgetMs);
 const work=(async():Promise<ProviderJsonResult>=>{
  try{
   const response=await fetch(url,{...init,signal:controller.signal});
   if(expired||Date.now()>=deadline){expire();void response.body?.cancel().catch(()=>undefined);return {status:"timeout",errorCode:"TIMEOUT",stage};}
   if(!response.ok){void response.body?.cancel().catch(()=>undefined);return {status:"error",errorCode:`HTTP_${response.status}`,stage};}
   stage="body";const data:unknown=await response.json();
   if(expired||Date.now()>=deadline){expire();return {status:"timeout",errorCode:"TIMEOUT",stage};}
   return {status:"ok",data,stage};
  }catch{
   if(expired||Date.now()>=deadline){expire();return {status:"timeout",errorCode:"TIMEOUT",stage};}
   return {status:"error",errorCode:stage==="body"?"INVALID_RESPONSE":"NETWORK_ERROR",stage};
  }
 })();
 try{return await Promise.race([work,timeout]);}
 finally{if(timer!==undefined)clearTimeout(timer);parent?.removeEventListener("abort",expire);}
}
