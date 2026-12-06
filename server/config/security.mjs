export function readConfig(env = process.env) {
  const secret = (key) => {
    const value = env[key];
    if (typeof value !== 'string' || value.length < 32 || /^(virgins_|change|example|replace)/i.test(value) || new Set(value).size < 12) throw new Error('Invalid ' + key);
    return value;
  };
  const jwtSecret = secret('JWT_SECRET');
  const refreshSecret = secret('JWT_REFRESH_SECRET');
  if (jwtSecret === refreshSecret) throw new Error('JWT secrets must differ');
  const mongoUri = env.MONGO_URI;
  if (!mongoUri || !/^mongodb(\+srv)?:\/\//.test(mongoUri)) throw new Error('Invalid MONGO_URI');
  const clientOrigin = new URL(env.CLIENT_URL || 'http://localhost:3000');
  if (!['http:', 'https:'].includes(clientOrigin.protocol) || clientOrigin.username || clientOrigin.password || clientOrigin.pathname !== '/' || clientOrigin.search || clientOrigin.hash) throw new Error('Invalid CLIENT_URL');
  const production = env.NODE_ENV === 'production';
  if (production && (clientOrigin.protocol !== 'https:' || !env.CLIENT_URL || /(?:localhost|127\.0\.0\.1)/.test(clientOrigin.hostname))) throw new Error('Production requires HTTPS client origin');
  if (production && !mongoUri.startsWith('mongodb+srv://')) throw new Error('Production requires managed MongoDB SRV with TLS');
  const port = Number(env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  return { jwtSecret, refreshSecret, mongoUri, clientOrigin: clientOrigin.origin, port, production };
}
export const isObjectId = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
export function validText(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 4000;
}
export function canAccessConversation(conversation, userId) {
  return Boolean(isObjectId(userId) && conversation?.isActive === true && Array.isArray(conversation.participants) && conversation.participants.some(p => String(p) === userId));
}
