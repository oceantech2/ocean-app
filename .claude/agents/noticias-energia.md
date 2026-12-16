---
name: noticias-energia
description: Busca diariamente as principais notícias do mercado de energia e mineração (petróleo, gás, minerais críticos) com foco em executivos, seleciona a mais relevante, escreve o rascunho do post e chama a skill post-linkedin para gerar a imagem e publicar. Pode ser acionada manualmente ou por um agendador.
---

# Skill: Notícias Energia & Mineração → LinkedIn

## Propósito
Manter a presença digital da Ocean com conteúdo editorial de alto valor para executivos do setor de energia, petróleo, gás e mineração. A skill busca, filtra, escreve e publica — tudo em uma chamada.

## Fluxo

### 1. Buscar notícias do dia
Use WebSearch com as queries abaixo (ajuste a data para hoje):

```
"petróleo" OR "gás natural" OR "energia" executivos Brasil site:valor.com.br OR site:epbr.com.br OR site:oilprice.com
"mineração" OR "minérios críticos" OR "lítio" OR "ferro" executivos Brasil 2024
"transição energética" "energia renovável" CEO Brasil
energy oil gas executives Latin America <ano atual>
```

Colete no mínimo **5 manchetes** com link e data de publicação.

### 2. Selecionar a notícia mais relevante
Critérios em ordem de prioridade:
1. Publicada nas últimas 24 h
2. Impacto direto em decisões executivas (M&A, regulação, preços, geopolítica)
3. Empresas ou líderes conhecidos do público da Ocean (Petrobras, Vale, Equinor, Shell, Gerdau, BRGAAP etc.)
4. Tema inédito (não publicado pela Ocean nos últimos 7 dias — verifique o histórico se disponível)

Registre a notícia escolhida: título, fonte, URL, data.

### 3. Escrever o rascunho
Produza um rascunho com:

```
[MANCHETE IMPACTANTE — 1 linha, sem ponto final]

[Parágrafo 1 — contexto: o que aconteceu, quem, onde]
[Parágrafo 2 — impacto: o que isso significa para executivos do setor]
[Parágrafo 3 — perspectiva Ocean: tendência ou oportunidade de carreira/negócio relacionada]

Fonte: [Nome da publicação] — [URL]

#Energia #Petróleo #Mineração #Executivos #OceanTalent [+ 1-2 hashtags específicas da notícia]
```

Regras:
- Máximo 1 100 caracteres (deixar margem para a skill de post ajustar)
- Primeira linha deve parar sozinha — é o gancho
- Não usar "Olá", "Hoje", "É com satisfação"
- Tom analítico, não publicitário

### 4. Definir o tema visual
Descreva em 1 frase o conceito visual da imagem:
> Ex.: "plataforma offshore ao amanhecer com gráfico de alta sobreposto"
> Ex.: "mineroduto no cerrado com infográfico de produção"

### 5. Chamar a skill post-linkedin
Passe o controle para a skill `post-linkedin` com:
- **texto**: rascunho produzido no passo 3
- **tema_visual**: descrição do passo 4
- **fonte**: URL da notícia selecionada

```
/post-linkedin
texto: <rascunho>
tema_visual: <descrição visual>
fonte: <URL>
```

A skill de post cuidará da imagem, do refinamento do texto e da publicação via MCP.

### 6. Relatório
Ao final, informe:
- Notícia escolhida e por quê
- As 4 descartadas (título + motivo em 1 linha cada)
- Resultado da skill de post (sucesso / fallback / erro)
