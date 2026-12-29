# Playbook de Carteira

App para gerir uma carteira de ações, FIIs (sem venda) e caixa em renda fixa seguindo regras fixas: fila de aporte por déficit de peso, venda parcial só com gatilho duplo e uso do caixa em degraus de queda.

Site: https://nonsocialhj-hue.github.io/playbook-carteira/

## Arquivos

- `index.html`: página, cores e bibliotecas (React, Tailwind CSS, Recharts, via CDN)
- `app.js`: telas
- `motor.js`: regras e cálculos, sem tela
- `testes/motor.test.mjs`: testes do motor

Não há etapa de build. Para abrir localmente: `python3 -m http.server` e acesse http://localhost:8000. Para testar: `node testes/motor.test.mjs`.

## Dados

A carteira fica no `localStorage` do navegador de quem usa e nunca é enviada a este repositório. Cada navegador tem a sua. Para levar a outro aparelho, use **Dados > Exportar JSON** e importe lá.

## Preços automáticos

Ações e FIIs podem ser atualizados pela [brapi.dev](https://brapi.dev). Em **Carteira > Ligar**, cole um token gratuito. O token fica só no `localStorage`, fora do backup, e **nunca deve ser colocado neste repositório**. O app espaça as buscas para caber em 1.000 consultas por mês (`COTA`, em `motor.js`).

Ferramenta de organização e simulação. Não é recomendação de investimento e não substitui a apuração fiscal oficial nem o contador.
