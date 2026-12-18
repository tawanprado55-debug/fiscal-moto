# Fiscal Moto (PWA para Android)

## Como rodar
1. Instale Node 18+.
2. `export ANTHROPIC_API_KEY="sua-chave"` e `export APP_TOKEN="uma-senha-longa-que-voce-inventar"`
3. `npm start` (abre em http://localhost:3000)

## Como instalar no Android
O PWA só instala com HTTPS. Coloque o servidor em um host com HTTPS (Render, Railway, Fly.io, VPS com Caddy).
1. Abra o endereço no Chrome do Android.
2. Menu ⋮ > "Instalar app" (ou "Adicionar à tela inicial").
3. No app, toque em ⚙ e informe a chave de acesso (APP_TOKEN). Deixe o endereço do servidor vazio.

## Segurança
- A chave da Anthropic fica só no servidor, nunca no app.
- O APP_TOKEN impede que outras pessoas usem sua chave. Há limite de 30 pedidos/hora por IP.
- O app envia o Cartão CNPJ à API da Anthropic para leitura. Informe isso a quem for usar (LGPD).
- O histórico fica só no celular (localStorage), sem arquivos anexados.

## Ajustes
- Prompt do agente: `server/prompt.md`
- Modelo: variável `MODEL` (padrão `claude-sonnet-5-5`)
