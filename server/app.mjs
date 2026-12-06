import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const assets = Object.freeze({
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
  '/mark.svg': ['mark.svg', 'image/svg+xml'],
  '/privacy-preview': ['privacy-preview.html','text/html; charset=utf-8'],
  '/privacy.css': ['privacy.css','text/css; charset=utf-8'],
  '/privacy.js': ['privacy.js','text/javascript; charset=utf-8'],
});
const root = new URL('../public/', import.meta.url);
const headers = {
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; img-src 'self'; script-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), display-capture=()',
  'Cache-Control': 'no-store',
};
function send(req, res, status, body, type = 'application/json; charset=utf-8', extra = {}) {
  const bytes = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.writeHead(status, { ...headers, 'Content-Type': type, 'Content-Length': bytes.length, ...extra });
  res.end(req.method === 'HEAD' ? undefined : bytes);
}
export function createApp({ assetRoot = root, identity = null, matching = null, connect = null, secure = null, plus = null, web = false } = {}) {
  if ((identity || matching || connect || secure || plus || web) && process.env.NODE_ENV === 'production') throw Error('Identity preview cannot be enabled in production');
  const server = createServer({ maxHeaderSize: 8192, requestTimeout: 10000, headersTimeout: 5000 }, async (req, res) => {
    try {
      const path = req.url?.split('?')[0];
      if (!path || !path.startsWith('/') || path.startsWith('//')) {
        return send(req, res, 400, { error: 'Invalid request' });
      }
      if (web && req.headers.host !== '127.0.0.1:'+req.socket.localPort) return send(req,res,403,{error:'Preview requires loopback host'});
      if (web && ['/app','/app.css','/app.js'].includes(path)) {
        if (!['GET','HEAD'].includes(req.method)) return send(req,res,405,{error:'Method not allowed'});
        const webAssets={'/app':['app.html','text/html; charset=utf-8'],'/app.css':['app.css','text/css; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8']};
        const [file,type]=webAssets[path];
        const data=await readFile(fileURLToPath(new URL(file,assetRoot)));
        return send(req,res,200,data,type,{'Content-Security-Policy':"default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"});
      }
      if (identity && path.startsWith('/api/v1/id/')) {
        const result = await identity(req,path);
        return send(req,res,result.status,result.body);
      }
      if (matching && path.startsWith('/api/v1/match/')) {
        const result = await matching(req,path);
        return send(req,res,result.status,result.body);
      }
      if (connect && path.startsWith('/api/v1/connect/')) {
        const result = await connect(req,path);
        return send(req,res,result.status,result.body);
      }
      if (secure && path.startsWith('/api/v1/secure/')) {
        const result = await secure(req,path);
        return send(req,res,result.status,result.body);
      }
      if (plus && path.startsWith('/api/v1/plus/')) {
        const result = await plus(req,path);
        return send(req,res,result.status,result.body);
      }
      if (!['GET','HEAD'].includes(req.method)) {
        return send(req, res, 405, { error: 'Method not allowed' }, undefined, { Allow: 'GET, HEAD' });
      }
      if (path === '/health/live') return send(req, res, 200, { status: 'ok' });
      if (path === '/health/ready') return send(req, res, 200, { status: 'ready', scope: 'public-preview', memberServicesReady: false });
      if (path === '/api/v1/status') return send(req, res, 200, {
        product: 'VIRGINS', release: '0.1.0', environment: 'preview',
        membership: 'closed', identityPreview: identity ? 'synthetic-only' : 'disabled', matching: matching ? 'synthetic-only' : 'unavailable', messaging: connect ? 'synthetic-only' : 'unavailable',
        webPreview: web, payments: plus ? 'synthetic-only' : 'unavailable', collectsMemberData: false
      });
      if (Object.hasOwn(assets, path)) {
        const [file, type] = assets[path];
        const data = await readFile(fileURLToPath(new URL(file, assetRoot)));
        return send(req, res, 200, data, type, path === '/privacy-preview' ? {'Content-Security-Policy': "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"} : {});
      }
      return send(req, res, 404, { error: 'Not found' });
    } catch {
      if (!res.headersSent) send(req, res, 500, { error: 'Request failed' });
      else res.destroy();
    }
  });
  server.keepAliveTimeout = 5000;
  server.maxRequestsPerSocket = 100;
  return server;
}
