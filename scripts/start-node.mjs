import { createServer } from 'node:http';

// Use the standalone adapter's handler while applying the same noindex policy
// to static assets that Cloudflare normally reads from public/_headers.
process.env.ASTRO_NODE_AUTOSTART = 'disabled';
const { handler } = await import('../dist/server/entry.mjs');
const port = Number(process.env.PORT || 4321);
const host = process.env.HOST || '0.0.0.0';

const server = createServer((request, response) => {
  response.setHeader('X-Robots-Tag', 'noindex, nofollow');
  handler(request, response);
});
server.listen(port, host, () => console.log(`Server listening on http://${host}:${port}`));

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    const deadline = setTimeout(() => process.exit(1), 10_000);
    deadline.unref();
    server.close(() => {
      clearTimeout(deadline);
      process.exit(0);
    });
  });
}
