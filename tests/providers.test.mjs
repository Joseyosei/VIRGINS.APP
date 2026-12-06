import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHmac} from 'node:crypto';
import {sandboxConfig,createSandboxAdapters,inspectStripeTestEvent,createFixtureProviders} from '../server/providers/sandbox.mjs';
const env={VIRGINS_PROVIDER_MODE:'sandbox',VIRGINS_STRIPE_TEST_KEY:'sk_test_synthetic123456',VIRGINS_RESEND_TEST_KEY:'re_synthetic123456'};
test('providers fail closed outside sandbox and reject live Stripe credentials',()=>{
 assert.throws(()=>sandboxConfig({}));
 assert.throws(()=>sandboxConfig({...env,NODE_ENV:'production'}));
 assert.throws(()=>sandboxConfig({...env,VIRGINS_STRIPE_TEST_KEY:'sk_live_synthetic12345'}));
});
test('checkout uses fixed test endpoint, price, idempotency, no redirects',async()=>{
 const id=randomUUID(),accountId=randomUUID(),url='https://host.tailnet.ts.net/app';let calls=0;
 const adapter=createSandboxAdapters({env,transport:async(endpoint,opt)=>{calls++;assert.equal(endpoint,'https://api.stripe.com/v1/checkout/sessions');assert.equal(opt.redirect,'error');assert.equal(opt.headers['Idempotency-Key'],'virgins-test-'+id);assert.equal(opt.body.get('mode'),'payment');assert.equal(opt.body.get('line_items[0][price_data][unit_amount]'),'999');return Response.json({livemode:false,id:'cs_test_fixture',url:'https://checkout.stripe.com/c/pay/test'});}});
 const args={checkoutId:id,accountId,amountMinor:999,currency:'GBP',termsAccepted:true,successUrl:url,cancelUrl:url};
 await assert.rejects(adapter.checkout({...args,amountMinor:1}));
 await assert.rejects(adapter.checkout({...args,successUrl:'https://evil.invalid/app'}));
 assert.equal(calls,0);assert.equal((await adapter.checkout(args)).id,'cs_test_fixture');assert.equal(calls,1);
 const bad=createSandboxAdapters({env,transport:async()=>Response.json({livemode:true,id:'cs_live_fixture',url:'https://checkout.stripe.com/c/pay/test'})});
 await assert.rejects(bad.checkout(args));
});
test('email probe cannot send to arbitrary people or include member data',async()=>{
 let calls=0;const id=randomUUID();
 const adapter=createSandboxAdapters({env,transport:async(url,opt)=>{calls++;assert.equal(url,'https://api.resend.com/emails');assert.deepEqual(JSON.parse(opt.body).to,['delivered@resend.dev']);assert.equal(opt.headers['Idempotency-Key'],'virgins-probe-'+id);return Response.json({id:'fixture'});}});
 await assert.rejects(adapter.emailProbe({recipient:'person@example.invalid',requestId:id}));assert.equal(calls,0);
 assert.equal((await adapter.emailProbe({recipient:'delivered@resend.dev',requestId:id})).id,'fixture');
});
test('Stripe event inspector requires fresh signature, exact amount and test mode',()=>{
 const now=1800000000000,t=String(now/1000),secret='whsec_synthetic123456',id=randomUUID();
 const e={id:'evt_fixture',livemode:false,type:'checkout.session.completed',data:{object:{id:'cs_test_fixture',livemode:false,mode:'payment',payment_status:'paid',amount_total:999,currency:'gbp',client_reference_id:id,metadata:{preview:'synthetic',checkout_id:id}}}};
 const raw=Buffer.from(JSON.stringify(e)),sig=(b,ts=t)=>'t='+ts+',v1='+createHmac('sha256',secret).update(ts+'.').update(b).digest('hex');
 assert.throws(()=>inspectStripeTestEvent(raw,'t='+t+',v1='+'0'.repeat(64),secret,now));
 assert.throws(()=>inspectStripeTestEvent(raw,sig(raw),secret,now+301000));
 assert.throws(()=>inspectStripeTestEvent(Buffer.concat([raw,Buffer.from(' ')]),sig(raw),secret,now));
 const r=inspectStripeTestEvent(raw,sig(raw),secret,now);assert.equal(r.checkoutId,id);assert.equal(r.reconciliationRequired,true);
 const live=Buffer.from(JSON.stringify({...e,livemode:true}));assert.throws(()=>inspectStripeTestEvent(live,sig(live),secret,now));
});
test('fixture age, private notification and media contracts isolate users and reject real addresses',()=>{
 const f=createFixtureProviders({env,clock:()=>1000}),a=randomUUID(),b=randomUUID();
 assert.throws(()=>f.startAge({email:'real@example.com',accountId:a}));
 const age=f.startAge({email:'qa@example.invalid',accountId:a});
 assert.throws(()=>f.completeAge({id:age.id,accountId:b,scenario:'adult'}));
 assert.equal(f.completeAge({id:age.id,accountId:a,scenario:'minor'}).adultConfirmed,false);
 assert.throws(()=>f.completeAge({id:age.id,accountId:a,scenario:'adult'}));
 assert.throws(()=>f.notify({accountId:a,consented:false,kind:'new_activity'}));
 const n=f.notify({accountId:a,consented:true,kind:'new_activity'});assert.equal(n.body,'Open the app for an update.');
 const m=f.putMedia({accountId:a,bytes:Buffer.from('synthetic')});
 assert.throws(()=>f.getMedia({accountId:b,id:m.id}));assert.equal(f.getMedia({accountId:a,id:m.id}).toString(),'synthetic');
 f.deleteMedia({accountId:a,id:m.id});assert.throws(()=>f.getMedia({accountId:a,id:m.id}));
});
