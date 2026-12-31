# SQL Escape Room

Jogo de navegador que ensina SQL: um mistério em seis andares, em que cada consulta certa muda a sala 3D e abre o caminho até a saída.

## Stack

- Vite e TypeScript
- Three.js (cena 3D)
- PGlite (Postgres que roda dentro do navegador, em memória)

## Como rodar

```bash
npm install
npm run dev
```

Abra o endereço que aparecer no terminal. Para gerar a versão final: `npm run build`.

Os andares ficam em `src/levels/`. Esses arquivos contêm as respostas e o fim da história: não abra antes de jogar.

## Variáveis de ambiente

Nenhuma.
