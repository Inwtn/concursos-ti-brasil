# Concursos de tecnologia

Painel para acompanhar concursos e seleções públicas de tecnologia em todo o Brasil.

## Recursos

- Busca por órgão, cargo, cidade e formação
- Filtros por estado, situação do edital, formação em ADS e exigência de formação concluída
- Página independente de concursos para jornalistas, com filtros compartilháveis
- Busca de vagas remotas em tecnologia por cargo ou tecnologia, com duas fontes
- Links para editais e fontes oficiais
- Layout responsivo para celular e computador

## Como abrir

Abra `index.html` no navegador. A API de vagas usa as funções serverless de `api/jobs.js` na Vercel; sem a Vercel, as páginas de concursos continuam estáticas, mas a busca ao vivo de vagas exige esse endpoint.

## Dados

Os registros incluídos são uma fotografia inicial dos editais acompanhados e devem ser conferidos nas fontes oficiais antes da inscrição. O painel de acompanhamento e a busca semanal existentes no ChatGPT Space ficam no [Radar de editais e oportunidades](https://chatgpt.com/space/page_815ed53c888081919f57c724a8caf2ee). Essa atualização automática ainda não sincroniza os registros deste repositório.

## Formação concluída

A coluna indica quando o edital exige graduação ou formação técnica concluída, quando isso varia por cargo e quando o requisito ainda não foi confirmado. Leia o edital para verificar cursos aceitos e a data em que o diploma deve ser apresentado.

## Executar com a API local

Para testar a busca de vagas junto com a função serverless, use a Vercel CLI na raiz do repositório:

```bash
vercel dev
```

Acesse o endereço local mostrado pela CLI. Sem a CLI, `index.html`, `vagas.html` e `jornalismo.html` podem ser abertas diretamente no navegador; a busca ao vivo de vagas depende de `/api/jobs`.

## Estrutura principal

- `index.html`: concursos de tecnologia
- `vagas.html`: vagas de tecnologia e desenvolvimento
- `jornalismo.html`: filtros para concursos que aceitam Jornalismo ou qualquer curso superior
- `api/jobs.js`: agrega Himalayas e Remotive para a busca de vagas
