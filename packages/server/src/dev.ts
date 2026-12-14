import { createServer } from 'node:http';
import { loadEnvFile } from 'node:process';
import { handleChatRequest } from './chat';

for (const file of ['.env', '.env.local']) {
  try {
    loadEnvFile(file);
  } catch {
    // El archivo es opcional.
  }
}

const port = Number(process.env.PORT) || 8787;
const path = '/api/companion-chat';

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
  if (url.pathname !== path) {
    res.writeHead(404, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Not found' }));
    return;
  }

  try {
    let body = '';
    for await (const chunk of req) {
      body += chunk.toString();
    }
    const result = await handleChatRequest({
      method: req.method ?? 'GET',
      body,
      env: process.env,
    });
    res.writeHead(result.statusCode, result.headers);
    res.end(result.body);
  } catch (error) {
    console.error('Dev server error', error);
    res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Error interno' }));
  }
});

server.listen(port, () => {
  console.log(`Companion chat API en http://localhost:${port}${path}`);
  if (!process.env.GROQ_API_KEY) {
    console.warn('Falta GROQ_API_KEY en .env');
  }
});
