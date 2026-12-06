import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive=promisify(scrypt);
const params={N:32768,r:8,p:3,maxmem:96*1024*1024};
export function validPassword(p){return typeof p==='string' && [...p].length>=15 && Buffer.byteLength(p)<=512;}
export function newToken(){return randomBytes(32).toString('base64url');}
export function validToken(t){return typeof t==='string' && /^[A-Za-z0-9_-]{43}$/.test(t);}
export function tokenHash(t){return createHash('sha256').update(t).digest('hex');}
export async function hashPassword(p){
 if(!validPassword(p)) throw Error('Invalid password');
 const salt=randomBytes(16);
 const hash=await derive(p,salt,64,params);
 return 'scrypt-v1$'+salt.toString('hex')+'$'+hash.toString('hex');
}
export async function checkPassword(p,encoded){
 if(typeof p!=='string'||Buffer.byteLength(p)>512||typeof encoded!=='string') return false;
 const m=/^scrypt-v1\$([0-9a-f]{32})\$([0-9a-f]{128})$/.exec(encoded);
 if(!m)return false;
 const candidate=await derive(p,Buffer.from(m[1],'hex'),64,params);
 return timingSafeEqual(candidate,Buffer.from(m[2],'hex'));
}
