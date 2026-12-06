import { createApp } from './app.mjs';
import { pathToFileURL } from 'node:url';
export function parseConfig(env = process.env) {
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
  const host = env.HOST || '127.0.0.1';
  if (!['127.0.0.1', '::1'].includes(host)) throw new Error('Preview must bind to loopback; public hosting requires reviewed deployment configuration');
  return { host, port };
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { host, port } = parseConfig();
  const server = createApp();
  server.listen(port, host, () => console.log('VIRGINS public preview listening on port ' + port));
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => server.close(() => process.exit(0)));
}
