// Servidor do Fiscal Moto. Node 18+, sem dependências.
// Guarda a chave da Anthropic, aplica o prompt do agente e serve o PWA.
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 3000;
const KEY = process.env.ANTHROPIC_API_KEY;
const APP_TOKEN = process.env.APP_TOKEN;           // chave de acesso do app
const MODEL = process.env.MODEL || 'claude-sonnet-5-5';
const PROMPT = fs.readFileSync(path.join(__dirname, 'prompt.md'), 'utf8');
const PUB = path.join(__dirname, '..', 'public');
if (!KEY || !APP_TOKEN) { console.error('Defina ANTHROPIC_API_KEY e APP_TOKEN.'); process.exit(1); }

const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.png':'image/png',
  '.webmanifest':'application/manifest+json', '.svg':'image/svg+xml' };
const send = (res, code, obj) => { res.writeHead(code, { 'content-type':'application/json' }); res.end(JSON.stringify(obj)); };

// limite simples: 30 pedidos/hora por IP
const hits = new Map();
const limited = ip => { const n = Date.now(), a = (hits.get(ip) || []).filter(t => n - t < 36e5); a.push(n); hits.set(ip, a); return a.length > 30; };

async function ask(messages) {
  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone:'America/Maceio', dateStyle:'full' });
  let msgs = messages;
  for (let i = 0; i < 4; i++) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method:'POST',
      headers:{ 'content-type':'application/json', 'x-api-key':KEY, 'anthropic-version':'2023-06-01' },
      body: JSON.stringify({ model:MODEL, max_tokens:4096,
        system: PROMPT + `\n\nData de hoje: ${hoje}.`,
        tools:[{ type:'web_search_20250305', name:'web_search', max_uses:6 }],
        messages: msgs })
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message || 'Erro na API');
    if (j.stop_reason === 'pause_turn') { msgs = [...msgs, { role:'assistant', content:j.content }]; continue; }
    return j.content.filter(b => b.type === 'text').map(b => b.text).join('');
  }
  throw new Error('A consulta demorou demais. Tente de novo.');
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
