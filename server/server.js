// Servidor do Fiscal Moto (Gemini, camada gratuita). Node 18+, sem dependências.
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 3000;
const KEY = process.env.GEMINI_API_KEY;
const APP_TOKEN = process.env.APP_TOKEN;
const MODEL = process.env.MODEL || 'gemini-2.5-flash';
const PROMPT = fs.readFileSync(path.join(__dirname, 'prompt.md'), 'utf8');
const PUB = path.join(__dirname, '..', 'public');
if (!KEY || !APP_TOKEN) { console.error('Defina GEMINI_API_KEY e APP_TOKEN.'); process.exit(1); }

const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.png':'image/png',
  '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml' };
const send = (res, code, obj) => { res.writeHead(code, { 'content-type':'application/json' }); res.end(JSON.stringify(obj)); };

const hits = new Map();
const limited = ip => { const n = Date.now(), a = (hits.get(ip) || []).filter(t => n - t < 36e5); a.push(n); hits.set(ip, a); return a.length > 30; };

// Converte o formato de mensagens do front-end para o formato do Gemini
function toGemini(messages) {
  return messages.map(m => {
    const parts = typeof m.content === 'string'
      ? [{ text: m.content }]
      : m.content.map(b => {
          if (b.type === 'text') return { text: b.text };
          if (b.type === 'image' || b.type === 'document')
            return { inline_data: { mime_type: b.source.media_type, data: b.source.data } };
          return { text: '' };
        });
    return { role: m.role === 'assistant' ? 'model' : 'user', parts };
  });
}

async function ask(messages) {
  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone:'America/Maceio', dateStyle:'full' });
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'content-type':'application/json', 'x-goog-api-key': KEY },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: PROMPT + `\n\nData de hoje: ${hoje}.` }] },
      contents: toGemini(messages),
      tools: [{ google_search: {} }],
      generationConfig: { maxOutputTokens: 4096, temperature: 0.2 }
    })
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || 'Erro na API do Gemini');
  const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
  if (!text) throw new Error('O modelo não retornou texto. Tente de novo ou envie um arquivo mais legível.');
  return text;
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (req.method === 'POST' && u.pathname === '/api/chat') {
    if (req.headers['x-app-token'] !== APP_TOKEN) return send(res, 401, { error:'Chave de acesso inválida.' });
    if (limited(req.socket.remoteAddress)) return send(res, 429, { error:'Limite de pedidos por hora atingido.' });
    let body = ''; let size = 0;
    req.on('data', c => { size += c.length; if (size > 25e6) req.destroy(); else body += c; });
    req.on('end', async () => {
      try {
        const { messages } = JSON.parse(body);
        if (!Array.isArray(messages) || !messages.length) throw new Error('Mensagem vazia.');
        send(res, 200, { text: await ask(messages.slice(-30)) });
      } catch (e) { send(res, 500, { error: e.message }); }
    });
    return;
  }
  let f = path.normalize(path.join(PUB, u.pathname === '/' ? 'index.html' : u.pathname));
  if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('Não encontrado'); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log('Fiscal Moto em http://localhost:' + PORT));
