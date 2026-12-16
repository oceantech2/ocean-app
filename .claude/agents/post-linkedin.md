---
name: post-linkedin
description: Cria um post completo para o LinkedIn da Ocean: gera o texto final, produz a imagem como HTML convertido para PNG e publica via MCP. Pode ser chamado diretamente ou pela skill noticias-energia. Leia a skill de brand antes de escrever qualquer coisa.
---

# Skill: Post LinkedIn

## Quando usar
Invoque esta skill sempre que precisar publicar um post no LinkedIn da Ocean — seja chamado diretamente com um rascunho ou pela skill `noticias-energia` com o conteúdo já pronto.

## Entradas esperadas
O chamador deve fornecer (via args ou contexto da conversa):
- **texto** — rascunho do post (título, corpo, hashtags)
- **tema_visual** — uma linha descrevendo o tema da imagem (ex.: "plataforma de petróleo ao entardecer")
- **fonte** (opcional) — URL ou nome da notícia de origem

## Fluxo

### 1. Ler a identidade visual
Carregue a skill `brand` antes de qualquer coisa. Respeite: paleta de cores, tipografia, logo, tom de voz e tamanho de post (1080×1080 px ou 1200×627 px para link).

### 2. Refinar o texto
- Máximo 1 300 caracteres (LinkedIn mostra "ver mais" após ~210)
- Abertura impactante na 1ª linha (sem "olá" genérico)
- 3–5 hashtags relevantes ao setor de energia/mineração no final
- Tom: executivo, direto, sem clichês

### 3. Gerar a imagem — caminho A (HTML → PNG)
Crie um arquivo HTML autossuficiente (`post_image.html`) seguindo as diretrizes visuais da skill de brand:

```html
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  /* dimensões do post LinkedIn */
  body { margin: 0; width: 1080px; height: 1080px; overflow: hidden; }
  /* use as cores e fontes da skill de brand */
</style>
</head>
<body>
  <!-- manchete principal, subtítulo, logo Ocean, rodapé com fonte -->
</body>
</html>
```

Depois converta para PNG. Tente nesta ordem:
1. `npx playwright screenshot --full-page post_image.html post_image.png` (se Playwright disponível)
2. `python -m imgkit -i post_image.html post_image.png` (se wkhtmltopdf disponível)
3. Informe que nenhum conversor local foi encontrado e passe para o caminho B.

### 4. Gerar a imagem — caminho B (fallback ChatGPT)
Se o HTML não puder ser convertido localmente:
1. Descreva a imagem detalhadamente (cores da brand, composição, texto sobreposto, estilo editorial)
2. Instrua o usuário a abrir o ChatGPT / DALL·E com esse prompt e salvar o resultado como `post_image.png`
3. Aguarde confirmação antes de continuar

### 5. Publicar via MCP
Use a ferramenta MCP do LinkedIn disponível no workspace:

```
mcp__linkedin__create_image_post
  texto: <texto_final>
  imagem: post_image.png
```

Se a ferramenta MCP não estiver disponível, entregue o texto e a imagem prontos e oriente o usuário a publicar manualmente.

### 6. Relatório final
Informe:
- Texto publicado (ou pronto para publicar)
- Caminho da imagem gerada
- Resultado da chamada MCP (sucesso / erro / manual)
