# Radar de concursos: design

Ferramenta de consulta (modo Operate). A pessoa quer achar um edital que sirva para ela e saber quanto tempo ainda tem para se inscrever. Clareza e leitura rápida vêm antes de expressão.

## Direção

Painel calmo e preciso, sem cara de portal de governo e sem os clichês de página gerada por IA.

- Uma família tipográfica: **Schibsted Grotesk** (400 a 800), com `font-variant-numeric: tabular-nums` em datas, valores e contagens.
- Sem monoespaçada, sem rótulos em caixa alta, sem eyebrow acima de títulos.
- Sem travessão e sem ponto médio (·) como separador na interface. Metadados viram itens separados por espaço ou quebra de linha; intervalos usam "a".
- Sem gradientes decorativos, sem borda colorida grossa à esquerda, sem glifos Unicode como ícone. Ícones são SVG de traço 1.5.
- Sem cartões. Seções não ganham caixa com borda, raio e sombra. A estrutura vem de colunas, espaço e linhas divisórias: filtros numa coluna lateral com fundo `--paper`, tabela e listas soltas na página com divisórias. Borda e raio ficam só em controles (campos, botões, abas, chips).
- Elemento marcante: a **barra da janela de inscrição** em cada concurso, com "Faltam N dias". Fica em âmbar quando faltam 3 dias ou menos.

## Paleta

Mantém o conceito original (petróleo, verde-teal, âmbar sobre papel frio) com escala completa.

| Token | Hex | Uso |
|---|---|---|
| `--petrol-900` | `#0f262e` | barra superior |
| `--petrol-800` | `#173540` | aba selecionada |
| `--ink` | `#14252c` | texto principal |
| `--ink-2` | `#33454c` | texto secundário forte |
| `--muted` | `#5d6d72` | texto de apoio |
| `--paper` | `#f3f6f4` | fundo da página |
| `--surface` | `#ffffff` | painéis e tabela |
| `--line` / `--line-2` | `#e1e8e5` / `#cdd8d4` | divisórias e bordas de campo |
| `--teal-700` | `#0f6b57` | ação principal, links, status aberto |
| `--teal-100` / `--teal-50` | `#e2f2ec` / `#f0f8f5` | fundos de status e hover |
| `--amber-600` | `#b5672b` | prazo urgente, status previsto |
| `--amber-100` | `#fbeee0` | faixa de prazo mais próximo |
| `--slate-100` | `#edf1f0` | status encerrado |

## Forma

- Raios: 6px (chips), 10px (campos, botões), 14px (painéis e tabela).
- Sombra única e baixa em painéis: `0 1px 2px` + `0 2px 8px -2px`, tom petróleo.
- Escala de texto: 12.5 / 13.5 / 14 / 15 (base) / 17 / 20 / 28 a 44 (h1).
- Foco visível: contorno 2px teal com afastamento de 2px.
- Mobile (até 760px): filtros recolhidos em "Filtros", tabela vira lista de blocos.
