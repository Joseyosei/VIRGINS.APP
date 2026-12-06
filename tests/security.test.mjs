import test from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, isObjectId, validText, canAccessConversation } from '../server/config/security.mjs';
const env = { JWT_SECRET: 'abcdefghijklmnopqrstuvwxyz0123456789ABC', JWT_REFRESH_SECRET: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ9876543210abc', MONGO_URI: 'mongodb://127.0.0.1/test', CLIENT_URL: 'http://localhost:3000' };
test('valid local configuration', () => assert.equal(readConfig(env).clientOrigin, 'http://localhost:3000'));
test('missing, weak, or shared secrets fail', () => {
  for (const patch of [{ JWT_SECRET: '' }, { JWT_SECRET: 'virgins_jwt_secret' }, { JWT_REFRESH_SECRET: env.JWT_SECRET }, { JWT_SECRET: 'a'.repeat(48) }]) assert.throws(() => readConfig({ ...env, ...patch }));
});
test('production requires HTTPS and managed TLS database', () => {
  assert.throws(() => readConfig({ ...env, NODE_ENV: 'production' }));
  assert.throws(() => readConfig({ ...env, NODE_ENV: 'production', CLIENT_URL: 'https://example.com' }));
  assert.equal(readConfig({ ...env, NODE_ENV: 'production', CLIENT_URL: 'https://example.com', MONGO_URI: 'mongodb+srv://example.test/db' }).production, true);
});
test('invalid URL or port fails', () => {
  for (const patch of [{ CLIENT_URL: 'https://example.com/path' }, { PORT: '0' }, { MONGO_URI: 'https://example.com' }]) assert.throws(() => readConfig({ ...env, ...patch }));
});
test('conversation access requires active membership', () => {
  const user = 'a'.repeat(24), other = 'b'.repeat(24);
  assert.equal(canAccessConversation({ isActive: true, participants: [user] }, user), true);
  assert.equal(canAccessConversation({ isActive: true, participants: [other] }, user), false);
  assert.equal(canAccessConversation({ isActive: false, participants: [user] }, user), false);
  assert.equal(canAccessConversation(null, user), false);
  assert.equal(canAccessConversation({ isActive: true, participants: ['bad'] }, 'bad'), false);
});
test('message input and identifiers bounded', () => {
  for (const invalid of [null, {}, '', '  ', 'a'.repeat(4001)]) assert.equal(validText(invalid), false);
  assert.equal(validText('hello'), true);
  assert.equal(isObjectId('f'.repeat(24)), true);
  assert.equal(isObjectId({ $ne: null }), false);
});
