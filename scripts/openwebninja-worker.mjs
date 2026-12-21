const ORIGIN="https://comparenest.pickbetter.workers.dev";
const API="https://api.openwebninja.com/realtime-ecommerce-data/amazon/search";
const PRODUCTS=[
{id:"sony-wh1000xm6",query:"Sony WH-1000XM6",brand:"sony",models:["wh 1000xm6"]},
{id:"bose-qc-ultra-2",query:"Bose QuietComfort Ultra Headphones 2nd Gen",brand:"bose",models:["quietcomfort ultra headphones 2nd gen","quietcomfort ultra 2nd gen"]},
{id:"sennheiser-momentum-4",query:"Sennheiser MOMENTUM 4 Wireless",brand:"sennheiser",models:["momentum 4 wireless"]},
{id:"beats-studio-pro",query:"Beats Studio Pro",brand:"beats",models:["beats studio pro"]}];
const response=(body,status=200,origin=ORIGIN)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","access-control-allow-origin":origin,"access-control-allow-methods":"GET, OPTIONS","access-control-allow-headers":"content-type","vary":"Origin"}});
const norm=s=>String(s||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
export function parsePrice(v){if(v&&typeof v==="object")v=v.value??v.amount??v.displayString??v.display_string;if(typeof v==="number")return Number.isFinite(v)&&v>=0?v:null;if(typeof v!=="string")return null;const s=v.trim().replace(/,/g,"").replace(/[^0-9.\-]/g,"");if(!s||s==="."||s==="-"||s==="-.")return null;const n=Number(s);return Number.isFinite(n)&&n>=0?n:null}
export function exactProductMatch(p,r){const t=norm(r?.product_title||r?.title);return !!t&&t.includes(norm(p.brand))&&p.models.some(m=>t.includes(norm(m)))&&!/\b(renewed|refurbished|used|replacement|case|ear ?pads|cable|cover|stand|parts)\b/i.test(t)}
export function validAmazonUrl(v,asin){try{const u=new URL(v);return u.protocol==="https:"&&(u.hostname==="amazon.com"||u.hostname.endsWith(".amazon.com"))&&(/^\/dp\/[A-Z0-9]{10}/i.test(u.pathname)||/^\/gp\/product\/[A-Z0-9]{10}/i.test(u.pathname))&&u.pathname.toUpperCase().includes(asin)}catch{return false}}
export async function refreshPrices(env){
 if(!env.OPENWEBNINJA_API_KEY_NEW||!env.PRICE_DB)throw Error("Required API secret or D1 binding is missing");
 const started=new Date().toISOString(),ins=await env.PRICE_DB.prepare("INSERT INTO refresh_runs(started_at,products_checked,offers_updated,errors) VALUES(?,0,0,0)").bind(started).run(),runId=ins.meta?.last_row_id;let checked=0,updated=0,errors=0;
 for(const p of PRODUCTS){checked++;try{const u=new URL(API);for(const [k,v] of Object.entries({query:p.query,page:"1",country:"US",sort_by:"RELEVANCE",product_condition:"NEW"}))u.searchParams.set(k,v);
 const res=await fetch(u,{headers:{"x-api-key":env.OPENWEBNINJA_API_KEY_NEW,accept:"application/json"},signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error("Provider HTTP "+res.status);const payload=await res.json(),data=payload?.data??payload,items=Array.isArray(data?.products)?data.products:[],m=items.find(x=>exactProductMatch(p,x));if(!m)continue;
 const amount=parsePrice(m.product_price??m.product_price_value),currency=String(m.currency||m.product_currency||"USD").toUpperCase(),asin=String(m.asin||"").toUpperCase(),link=String(m.product_url||m.product_link||""),title=String(m.product_title||m.title||"");
 if(amount===null||currency!=="USD"||! /^[A-Z0-9]{10}$/.test(asin)||!validAmazonUrl(link,asin))continue;
 const at=new Date().toISOString();
 await env.PRICE_DB.prepare("INSERT INTO current_offers(product_id,retailer,product_title,asin,price_amount,currency,product_url,checked_at,match_method) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(product_id,retailer) DO UPDATE SET product_title=excluded.product_title,asin=excluded.asin,price_amount=excluded.price_amount,currency=excluded.currency,product_url=excluded.product_url,checked_at=excluded.checked_at,match_method=excluded.match_method").bind(p.id,"Amazon US",title,asin,amount,currency,link,at,"exact-brand-model-title").run();
 await env.PRICE_DB.prepare("INSERT INTO price_history(product_id,retailer,asin,price_amount,currency,product_url,checked_at,product_title,match_method) VALUES(?,?,?,?,?,?,?,?,?)").bind(p.id,"Amazon US",asin,amount,currency,link,at,title,"exact-brand-model-title").run();updated++;
 }catch{errors++}}
 const finished=new Date().toISOString();if(runId!==undefined)await env.PRICE_DB.prepare("UPDATE refresh_runs SET finished_at=?,products_checked=?,offers_updated=?,errors=? WHERE id=?").bind(finished,checked,updated,errors,runId).run();return{started,finished,checked,updated,errors}
}
export function isAmazonRefreshEnabled(env){return env?.ENABLE_AMAZON_PRICE_REFRESH==="true"}
export function publicOffers(_rows){return [] // Candidate observations stay private until a separate rights and editorial approval record exists.
}
async function offers(_env){return publicOffers([])}
export default{
 async fetch(req,env){const origin=req.headers.get("Origin")||"";if(origin&&origin!==ORIGIN)return response({error:"Origin not allowed"},403);const o=origin||ORIGIN;if(req.method==="OPTIONS")return new Response(null,{status:204,headers:{"access-control-allow-origin":o,"access-control-allow-methods":"GET, OPTIONS","access-control-allow-headers":"content-type","access-control-max-age":"86400","vary":"Origin"}});if(req.method!=="GET")return response({error:"Method not allowed"},405,o);const p=new URL(req.url).pathname;if(p==="/health")return response({ok:true,provider:"OpenWeb Ninja",enabled:!!env.OPENWEBNINJA_API_KEY_NEW,priceRefreshEnabled:isAmazonRefreshEnabled(env),mode:"disabled-pending-source-rights-review"},200,o);if(p==="/api/search")return response({error:"Visitor-facing product search is disabled. Prices are refreshed by the scheduled job."},410,o);if(p==="/api/offers"){try{return response({market:"US",currency:"USD",offers:await offers(env)},200,o)}catch{return response({error:"Price data unavailable",offers:[]},503,o)}}return response({error:"Not found"},404,o)},
 async scheduled(_event,env,ctx){if(isAmazonRefreshEnabled(env))ctx.waitUntil(refreshPrices(env))}
};