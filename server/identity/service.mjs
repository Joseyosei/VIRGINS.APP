import { hashPassword,checkPassword,validPassword,newToken,validToken,tokenHash } from './crypto.mjs';
export class IdentityError extends Error{constructor(status,message){super(message);this.status=status;}}
const bad=()=>{throw new IdentityError(400,'Invalid request');};
const deny=()=>{throw new IdentityError(401,'Invalid credentials or session');};
const emailOf=x=>{
 if(typeof x!=='string')bad();
 const email=x.trim().toLowerCase();
 // This implementation deliberately accepts synthetic email addresses only.
 if(email.length>254||! /^[a-z0-9][a-z0-9._+-]{0,100}@example\.invalid$/.test(email))bad();
 return email;
};
function rawToken(x){if(!validToken(x))bad();return tokenHash(x);}
function short(x,max,empty=false){if(typeof x!=='string'||x.length>max||(!empty&&!x.trim()))bad();return x.trim();}
export function createIdentityService({db,deliver}){
 if(typeof db!=='function'||typeof deliver!=='function')throw Error('Database and test delivery adapter required');
 // Valid fixed-format dummy hash makes absent account login perform equivalent scrypt work.
 const dummy='scrypt-v1$'+'00'.repeat(16)+'$'+'00'.repeat(64);
 const generic={message:'If eligible, instructions will be delivered.'};
 async function notify(email,kind,result,token){if(result.created||result.send)await deliver({email,kind,token});return generic;}
 return {
  async execute(action,input={},session){
   if(!input||typeof input!=='object'||Array.isArray(input))bad();
   if(action==='register'){
    const email=emailOf(input.email);
    if(input.adultDeclaration!==true||!validPassword(input.password))bad();
    const token=newToken();
    return notify(email,'verify_email',await db('register',{email,passwordHash:await hashPassword(input.password),tokenHash:tokenHash(token)}),token);
   }
   if(action==='request_reset'||action==='request_verify'){
    const email=emailOf(input.email),token=newToken();
    return notify(email,action==='request_reset'?'reset_password':'verify_email',await db(action,{email,tokenHash:tokenHash(token)}),token);
   }
   if(action==='verify_email'||action==='reset_password'){
    const payload={tokenHash:rawToken(input.token)};
    if(action==='reset_password'){if(!validPassword(input.password))bad();payload.passwordHash=await hashPassword(input.password);}
    const result=await db(action,payload);
    if(!result.ok)bad();return {ok:true};
   }
   if(action==='login'){
    const email=emailOf(input.email);
    if(typeof input.password!=='string'||Buffer.byteLength(input.password)>512)bad();
    const row=await db('credentials',{email});
    const valid=await checkPassword(input.password,row?.passwordHash||dummy);
    if(!valid||!row?.verified)deny();
    const token=newToken();
    const result=await db('issue_session',{id:row.id,passwordHash:row.passwordHash,tokenHash:tokenHash(token)});
    if(!result.ok)deny();
    return {token,expiresIn:28800,tokenType:'Bearer'};
   }
   if(!validToken(session))deny();
   const payload={sessionHash:tokenHash(session)};
   if(action==='delete_account'){
    const row=await db('own_credentials',payload);
    if(!row||!await checkPassword(input.password,row.passwordHash))deny();
    payload.passwordHash=row.passwordHash;
   }else if(action==='attest'){
    if(input.attestation!==true||input.explicitConsent!==true||input.policyVersion!=='preview-v1')bad();
   }else if(action==='onboard'){
    payload.displayName=short(input.displayName,80);
    payload.gender=short(input.gender,80);
    payload.bio=short(input.bio??'',1000,true);
    payload.city=short(input.city??'',100,true);
    if(!Array.isArray(input.preferredPartners)||input.preferredPartners.length<1||input.preferredPartners.length>8)bad();
    payload.preferredPartners=[...new Set(input.preferredPartners.map(x=>short(x,80)))];
   }else if(action==='discovery_consent'){
    if(typeof input.granted!=='boolean'||input.policyVersion!=='preview-v1')bad();
    payload.granted=input.granted;
   }else if(!['status','logout','withdraw'].includes(action))bad();
   const result=await db(action,payload);
   if(result===null)deny();
   if(result.ok===false)throw new IdentityError(403,result.reason||'Operation not permitted');
   return result;
  }
 };
}
