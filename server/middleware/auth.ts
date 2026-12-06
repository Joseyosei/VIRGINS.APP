import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { readConfig, isObjectId } from '../config/security.mjs';
export interface AuthRequest extends Request { userId?: string; }
export function verifyAccessToken(token: string) {
  const decoded = jwt.verify(token, readConfig().jwtSecret, { algorithms: ['HS256'], issuer: 'virgins-api', audience: 'virgins-access' });
  if (typeof decoded === 'string' || decoded.kind !== 'access' || !isObjectId(decoded.id) || typeof decoded.exp !== 'number') throw new Error('Invalid access token');
  return { id: decoded.id as string, exp: decoded.exp };
}
export function verifyRefreshToken(token: string) {
  const decoded = jwt.verify(token, readConfig().refreshSecret, { algorithms: ['HS256'], issuer: 'virgins-api', audience: 'virgins-refresh' });
  if (typeof decoded === 'string' || decoded.kind !== 'refresh' || !isObjectId(decoded.id)) throw new Error('Invalid refresh token');
  return decoded.id as string;
}
export const protect = (req: AuthRequest, res: Response, next: NextFunction) => {
  const match = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || '');
  if (!match) return res.status(401).json({ message: 'Authentication required' });
  try { req.userId = verifyAccessToken(match[1]).id; next(); }
  catch { return res.status(401).json({ message: 'Invalid or expired token' }); }
};
export function generateTokens(userId: string) {
  const config = readConfig();
  const accessToken = jwt.sign({ id: userId, kind: 'access' }, config.jwtSecret, { algorithm: 'HS256', issuer: 'virgins-api', audience: 'virgins-access', expiresIn: '15m', jwtid: randomUUID() });
  const refreshToken = jwt.sign({ id: userId, kind: 'refresh' }, config.refreshSecret, { algorithm: 'HS256', issuer: 'virgins-api', audience: 'virgins-refresh', expiresIn: '30d', jwtid: randomUUID() });
  return { accessToken, refreshToken };
}
