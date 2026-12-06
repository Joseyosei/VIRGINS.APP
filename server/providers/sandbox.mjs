import {createHmac,timingSafeEqual,createHash,randomUUID} from 'node:crypto';
const fail=()=>{throw Error('Sandbox provider request rejected');};
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const testEmail=/^[a-z0-9][a-z0-9._+-]{0,100}@example\.invalid$/;
const testRecipients=new Set(['delivered@resend.dev','bounced@resend.dev','complained@resend.dev','suppressed@resend.dev']);
export function sandboxConfig(env=process.env){
 if(env.NODE_ENV==='production'||env.VIRGINS_PROVIDER_MODE!=='sandbox')fail();
 const stripe=env.VIRGINS_STRIPE_TEST_KEY;
 const resend=env.VIRGINS_RESEND_TEST_KEY;
 if(stripe&&!/^sk_test_[A-Za-z0-9]{10,}$/.test(stripe))fail();
 if(resend&&!/^re_[A-Za-z0-9_-]{10,}$/.test(resend))fail();
 return Object.freeze({stripe,resend});
}
// Explicit opt-in, fixed provider endpoints, no redirects or automatic retries.
// Credentials remain on the operator side. Never mount these adapters in public routes.
export function createSandboxAdapters({env=process.env,transport=fetch}={}){
 const config=sandboxConfig(env);
 async function send(url,key,body,headers={}){
  if(!key)fail();
  let res;try{res=await transport(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:'Bearer '+key,...headers},body});}catch{fail();}
  if(!res.ok)fail();
  const declared=Number(res.headers.get('content-length')||0);if(declared>65536||!res.body)fail();
  const reader=res.body.getReader();let size=0;const chunks=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>65536){await reader.cancel();fail();}chunks.push(Buffer.from(value));}}
  finally{reader.releaseLock();}
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{fail();}
 }
 return Object.freeze({
  async checkout({checkoutId,accountId,amountMinor,currency,termsAccepted,successUrl,cancelUrl}){
   // A server-loaded synthetic checkout only; no real recurring agreement.
   if(!uuid(checkoutId)||!uuid(accountId)||amountMinor!==999||currency!=='GBP'||termsAccepted!==true)fail();
   for(const u of [successUrl,cancelUrl])if(typeof u!=='string'||!/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.ts\.net\/app$/.test(u))fail();
   const params=new URLSearchParams({mode:'payment',success_url:successUrl,cancel_url:cancelUrl,client_reference_id:checkoutId,'metadata[preview]':'synthetic','metadata[checkout_id]':checkoutId,'line_items[0][price_data][currency]':'gbp','line_items[0][price_data][unit_amount]':'999','line_items[0][price_data][product_data][name]':'VIRGINS PLUS synthetic test term','line_items[0][quantity]':'1'});
   const result=await send('https://api.stripe.com/v1/checkout/sessions',config.stripe,params,{'Idempotency-Key':'virgins-test-'+checkoutId,'Content-Type':'application/x-www-form-urlencoded'});
   if(result.livemode!==false||typeof result.id!=='string'||!result.id.startsWith('cs_test_')||typeof result.url!=='string')fail();
   const u=new URL(result.url);if(u.protocol!=='https:'||u.hostname!=='checkout.stripe.com'||u.username||u.password||u.port)fail();
   return {id:result.id,url:result.url};
  },
  async emailProbe({recipient,requestId}){
   // No actual member email or recovery token leaves the app in this smoke test.
   if(!testRecipients.has(recipient)||!uuid(requestId))fail();
   const result=await send('https://api.resend.com/emails',config.resend,JSON.stringify({from:'VIRGINS Sandbox <onboarding@resend.dev>',to:[recipient],subject:'VIRGINS synthetic delivery probe',text:'Synthetic delivery test only. No member data or account credentials.'}),{'Content-Type':'application/json','Idempotency-Key':'virgins-probe-'+requestId});
   if(typeof result.id!=='string'||!result.id)fail();return {id:result.id};
  }
 });
}
// Stripe-style signature verification on the exact raw payload. Never activates Plus.
// A provider event still requires stored session linkage and server reconciliation.
export function inspectStripeTestEvent(raw,header,secret,now=Date.now()){
 if(!Buffer.isBuffer(raw)||raw.length>65536||typeof header!=='string'||header.length>2048||typeof secret!=='string'||!/^whsec_[A-Za-z0-9]{10,}$/.test(secret))fail();
 const parts=header.split(',').map(x=>x.split('=')),times=parts.filter(x=>x[0]==='t').map(x=>x[1]),sigs=parts.filter(x=>x[0]==='v1').map(x=>x[1]);
 if(times.length!==1||!/^\d{10}$/.test(times[0])||Math.abs(Math.floor(now/1000)-Number(times[0]))>300||!sigs.length)fail();
 const expected=createHmac('sha256',secret).update(times[0]+'.').update(raw).digest();
 if(!sigs.some(s=>/^[0-9a-f]{64}$/.test(s)&&timingSafeEqual(expected,Buffer.from(s,'hex'))))fail();
 let event;try{event=JSON.parse(raw.toString('utf8'));}catch{fail();}
 const s=event?.data?.object;
 if(event?.livemode!==false||event.type!=='checkout.session.completed'||typeof event.id!=='string'||!event.id.startsWith('evt_')||s?.livemode!==false||s.mode!=='payment'||s.payment_status!=='paid'||s.amount_total!==999||s.currency!=='gbp'||!uuid(s.client_reference_id)||s.metadata?.preview!=='synthetic'||s.metadata.checkout_id!==s.client_reference_id||typeof s.id!=='string'||!s.id.startsWith('cs_test_'))fail();
 return {eventId:event.id,sessionId:s.id,checkoutId:s.client_reference_id,digest:createHash('sha256').update(raw).digest('hex'),reconciliationRequired:true};
}
// Local provider contracts for age, notifications and media; not network integrations.
export function createFixtureProviders({env=process.env,clock=()=>Date.now()}={}){
 sandboxConfig(env);
 const ageFixtures=new Map(),notifications=[],media=new Map();
 return Object.freeze({
  startAge({email,accountId}){if(typeof email!=='string'||!testEmail.test(email)||!uuid(accountId)||ageFixtures.size>=100)fail();const id=randomUUID();ageFixtures.set(id,{accountId});return {id,testOnly:true};},
  completeAge({id,accountId,scenario}){const f=ageFixtures.get(id);if(!f||f.accountId!==accountId||!['adult','minor','inconclusive'].includes(scenario))fail();ageFixtures.delete(id);return {accountId,adultConfirmed:scenario==='adult',testOnly:true,expiresAt:clock()+3600000};},
  notify({accountId,consented,kind}){if(!uuid(accountId)||consented!==true||!['account_security','new_activity'].includes(kind)||notifications.length>=100)fail();const item={id:randomUUID(),accountId,title:'VIRGINS',body:'Open the app for an update.',testOnly:true};notifications.push(item);return {...item};},
  putMedia({accountId,bytes}){if(!uuid(accountId)||!Buffer.isBuffer(bytes)||bytes.length<1||bytes.length>4096||media.size>=100)fail();const id=randomUUID();media.set(id,{accountId,bytes:Buffer.from(bytes)});return {id,testOnly:true};},
  getMedia({accountId,id}){const item=media.get(id);if(!item||item.accountId!==accountId)fail();return Buffer.from(item.bytes);},
  deleteMedia({accountId,id}){const item=media.get(id);if(!item||item.accountId!==accountId)fail();media.delete(id);}
 });
}
