# Radar de concursos e vagas

Painel de concursos públicos e oportunidades profissionais no Brasil.

- `index.html`: concursos de tecnologia, jornalismo, farmácia e outras formações, com filtros por estado, situação e requisitos.
- `vagas.html`: busca de vagas de tecnologia no Brasil e no exterior via `api/jobs.js`, com Himalayas, Remotive e Arbeitnow (Alemanha, França, Holanda, Reino Unido e Suíça). `vagas.html?pais=de` abre direto na Alemanha.
- `veterinaria.html`: oportunidades de medicina veterinária, com filtros por palavra-chave, área, tipo e estado. Os registros em `data/vet-jobs.json` são conferidos nas páginas de cada instituição ou empregador. O painel destaca diagnóstico por imagem e esconde oportunidades após o prazo. Os registros sem prazo informado ficam visíveis até a data de nova conferência definida em `listedUntil`.

## Atualização dos concursos

O workflow **Sync nationwide contests** roda na branch `main` às segundas-feiras, 7h30 em Brasília. Ele também aceita execução manual no GitHub Actions e roda quando o importador muda. A rotina atualiza `data/national-contests.json` a partir do catálogo de concursos com inscrições abertas do [Vagalix](https://www.vagalix.com.br/dados/), sob CC BY 4.0. A base nacional complementa os registros conferidos separadamente. Editais com inscrições futuras e autorizações sem edital dependem do acompanhamento específico.

Quando a fonte não entrega dados válidos, a rotina guarda a última base publicada. As vagas de veterinária são mantidas por curadoria e o agendamento acima atualiza a base de concursos.

A pesquisa semanal no ChatGPT Space é independente. Veja o [Radar de editais e oportunidades](https://chatgpt.com/space/page_815ed53c888081919f57c724a8caf2ee).

## Rodar localmente

Use `python3 -m http.server 8000` na raiz do repositório para carregar os dados locais em `http://localhost:8000`. Use `vercel dev` quando precisar também da API de vagas de tecnologia.

Para atualizar a base nacional de concursos localmente:

```bash
node scripts/sync-national-contests.mjs data/national-contests.json
```
