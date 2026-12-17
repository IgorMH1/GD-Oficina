# Prompt para Agente de Programação — Refatoração de UI/UX (GD-Oficina)

## 1. Contexto e Objetivo
Você está refatorando a interface do sistema **GD-Oficina**. O usuário principal é um senhor de **60+ anos** que usará o sistema no dia a dia de uma oficina (muitas vezes sob luz forte ou com pressa).

Seu objetivo é aplicar melhorias de **acessibilidade, legibilidade, alto contraste e previsibilidade**, sem alterar a lógica de negócio existente. Cada informação crítica (nomes, placas, telefones, valores e estoque) e cada botão de ação devem ser imediatamente óbvios e fáceis de clicar.

---

## 2. Paleta de Cores e Tokens (Alto Contraste — WCAG AAA)
Substitua as cores atuais por estes tokens (CSS Variables ou configuração do Tailwind). **Nunca** use texto cinza-claro ou bordas quase invisíveis.

```css
:root {
  /* Fundos */
  --bg-page: #EEF2F6;          /* Fundo geral da página (reduz cansaço visual do branco puro) */
  --bg-surface: #FFFFFF;       /* Fundo de cards, tabelas e formulários */
  --bg-zebra: #F8FAFC;         /* Linhas alternadas em tabelas/listas */
  --bg-hover: #E2E8F0;         /* Destaque ao passar o mouse em linhas clicáveis */

  /* Bordas */
  --border-subtle: #CBD5E1;    /* Bordas de cards e divisórias (mínimo 1.5px) */
  --border-input: #64748B;     /* Bordas de inputs e selects (mínimo 2px) */
  --border-focus: #0E5A64;     /* Borda de foco ativo (mínimo 3px) */

  /* Tipografia */
  --text-primary: #0F172A;     /* Nomes, títulos, números e valores principais */
  --text-secondary: #334155;   /* Rótulos (labels) e informações complementares */
  --text-inverse: #FFFFFF;     /* Texto sobre botões escuros */

  /* Ações e Estados */
  --color-primary: #0E5A64;       /* Botão principal (Salvar, + Novo, Confirmar) */
  --color-primary-hover: #094149; /* Hover do botão principal */

  --color-highlight-bg: #FEF3C7;     /* Fundo de item selecionado / aba ativa / alerta */
  --color-highlight-border: #D97706; /* Borda de destaque */
  --color-highlight-text: #92400E;   /* Texto sobre destaque */

  --color-success-bg: #DCFCE7;
  --color-success-text: #166534;
  --color-success-solid: #15803D;    /* Botões/badges de confirmação ou "Pago" */

  --color-danger-bg: #FEE2E2;
  --color-danger-text: #991B1B;
  --color-danger-solid: #B91C1C;     /* Botões destrutivos (Excluir/Cancelar) */
}
```

---

## 3. Regras de Tipografia e Hierarquia Visual
- **Fonte base:** Use uma fonte sans-serif limpa e bem legível (ex: `Inter`, `Roboto` ou `system-ui`), com tamanho mínimo global de **`16px`** e `line-height: 1.5`. **Nunca** use fontes menores que `14px`.
- **Nomes principais (clientes, veículos, peças):** `18px` a `20px`, `font-weight: 700`, cor `var(--text-primary)`.
- **Números críticos (valores em R$, telefones, placas, quantidades em estoque):**
  - Tamanho: `18px` a `22px`, `font-weight: 700`, cor `var(--text-primary)`.
  - Aplique obrigatoriamente `font-variant-numeric: tabular-nums;` para alinhamento vertical perfeito e fácil distinção entre dígitos.
- **Rótulos (labels) de campos:** `15px` a `16px`, `font-weight: 600`, cor `var(--text-secondary)`.

---

## 4. Botões e Áreas de Clique (Lei de Fitts)
- **Altura mínima obrigatória:** `48px` (preferencialmente `48px` a `52px`) com padding horizontal generoso (`16px` a `24px`).
- **Texto explícito sempre:** Todo botão de ação deve ter **ícone + rótulo claro** (ex: `Editar`, `Excluir`, `Salvar`, `+ Novo Cliente`). Nunca deixe ícones soltos sem texto.
- **Hierarquia clara de botões:**
  - **Primário** (ex: `Salvar`, `+ Novo`): preenchido com `var(--color-primary)` e texto branco (`16px–18px`, negrito).
  - **Secundário** (ex: `Voltar`, `Cancelar`, `Filtrar`): fundo branco, borda de `2px solid var(--border-input)` e texto `var(--text-primary)`.
  - **Destrutivo** (ex: `Excluir`): cor `var(--color-danger-solid)`, **sempre posicionado distante** do botão primário e exigindo confirmação clara antes de executar.
- **Posição previsível:** Mantenha o botão de ação principal sempre no mesmo padrão em todas as telas (ex: `+ Novo` no topo direito das listagens; `Salvar` fixo e alinhado de forma consistente no rodapé dos formulários).
- **Espaçamento entre botões:** Mínimo de `12px` (`gap: 12px`) para evitar cliques acidentais.

---

## 5. Formulários e Campos de Entrada
- **Altura mínima dos inputs e selects:** `48px`, com fonte interna de `16px` a `18px`.
- **Bordas visíveis:** `2px solid var(--border-input)` em estado normal e `3px solid var(--border-focus)` com leve sombra externa no `:focus`.
- **Rótulo sempre visível acima do campo:** Nunca dependa apenas de `placeholder` para identificar o que deve ser digitado.
- **Botões de seleção / Abas / Filtros:** Quando um item ou filtro estiver selecionado, aplique destaque visual óbvio (ex: fundo `var(--color-highlight-bg)`, borda `2px solid var(--color-highlight-border)` e texto `var(--color-highlight-text)` em negrito).

---

## 6. Tabelas, Listas e Status
- **Efeito Zebra:** Alterne o fundo das linhas entre `var(--bg-surface)` e `var(--bg-zebra)` com `hover` em `var(--bg-hover)` para impedir que o olho perca a linha ao ler da esquerda para a direita.
- **Respiro vertical:** Padding vertical mínimo de `14px` a `16px` nas células.
- **Badges de Status:** Substitua textos simples de status por etiquetas (pills/badges) com fundo colorido claro, borda suave e texto escuro em negrito (mínimo `14px`–`15px`).

---

## 7. Modais e Janelas Sobrepostas
- **Largura generosa:** Evite modais estreitos e apertados. Use largura mínima de `600px` a `680px` em telas desktop (ou `92vw` em telas menores) com padding interno de `24px` a `32px`.
- **Botão de fechar óbvio:** Inclua um botão explícito `✕ Fechar` no canto superior direito do modal (altura mínima `44px`), além de permitir fechar pela tecla `Esc`.
- **Fundo de sobreposição (backdrop):** Use um escurecimento moderado (`rgba(15, 23, 42, 0.55)`) em vez de um cinza-chumbo quase opaco, mantendo a noção de contexto.

---

## 8. Checklist de Validação (Antes de Finalizar)
Antes de concluir as alterações, verifique se todas as telas atendem a estes critérios:
- [ ] Nenhum texto está menor que `14px` (e o corpo principal está em `16px+`).
- [ ] Nomes, placas, telefones e valores estão em negrito (`18px+`) com `tabular-nums`.
- [ ] Todos os botões e campos de formulário têm altura mínima de `48px`.
- [ ] Nenhum botão depende apenas de um ícone sem texto explicativo.
- [ ] Campos de texto têm borda bem visível (`2px`) e foco destacado (`3px`).
- [ ] Listas e tabelas possuem linhas alternadas (zebra) e espaçamento confortável.
- [ ] Ações destrutivas (`Excluir`) estão visualmente separadas das ações principais (`Salvar`).
- [ ] Modais estão largos, legíveis e com botão `✕ Fechar` claro.