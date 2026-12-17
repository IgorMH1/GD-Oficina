# Contexto do Projeto — GD-Oficina (Aplicativo Desktop Offline de Oficina Mecânica)

Crie o design completo de interface (UI/UX) em **Português do Brasil (PT-BR)** para o **GD-Oficina**, um software desktop offline-first usado diariamente no computador de uma oficina mecânica independente. Use o arquivo anexado como referência funcional e estrutural das telas, campos e fluxos.

## 1. Usuário-Alvo e Regras Inegociáveis de Acessibilidade (Pessoa Idosa)
O usuário principal é um **mecânico idoso com pouca familiaridade tecnológica**, que usa o sistema entre um serviço e outro, muitas vezes em ambiente iluminado e com pressa.
- **Resolução-alvo:** Desktop (`1440×900` e adaptável para `1366×768`).
- **Tipografia generosa:** Texto base mínimo de **18px**, rótulos auxiliares mínimo de **16px**, títulos de **24px a 30px**, telefones e totais em **22px–28px negrito** com números tabulares (`tabular-nums`).
- **Alvos de clique grandes:** Todos os botões, abas, chips de filtro e campos de entrada devem ter altura mínima de **52px** e bom espaçamento entre si (evitando cliques acidentais).
- **Zero ícones soltos:** Todo botão deve ter **texto explícito em português** (ícones são bem-vindos para reforçar reconhecimento visual, mas nunca sozinhos sem rótulo).
- **Contraste alto (WCAG AA/AAA):** Texto escuro forte sobre fundos claros limpos; alertas de cor (verde, amarelo, vermelho) sempre acompanhados de texto claro (ex.: "Em dia", "Acabando", "Sem estoque", "Atrasado").
- **Fluxo óbvio:** Poucos cliques, hierarquia visual nítida, cartões bem delimitados e confirmações claras antes de ações importantes.

## 2. Direção Visual e Personalidade ("Oficina Clássica & Moderna")
Quero fugir do visual genérico, frio e "hospitalar" de planilhas corporativas. O design deve transmitir **personalidade de oficina mecânica bem cuidada, confiável e tátil**, sem sacrificar a limpeza visual:
- **Paleta sugerida:**
  - Fundo da página em tom claro aconchegante que reduz cansaço visual (ex.: cinza-pedra quente `#F5F4F0` ou off-white suave).
  - Superfícies e cartões em branco puro `#FFFFFF` com bordas sólidas e nítidas (`2px`) e sombras sutis que deem sensação de "fichas organizadas na bancada".
  - Barra lateral com personalidade forte (ex.: grafite/azul-petróleo escuro `#1C2430` com texto branco de altíssimo contraste e item ativo destacado em azul-cobalto ou laranja-ferramenta, OU fundo claro estruturado com cabeçalho/marca marcante).
  - **Cor de destaque / personalidade:** Azul oficina (`#1D4ED8`) para ações principais + toque artesanal de âmbar/ferrugem mecânica (`#C2410C` ou `#D97706`) em detalhes de identidade, mantendo verde escuro (`#15803D`) para confirmar/em dia e vermelho (`#B91C1C`) para alertas/remoção.
- **Detalhes com identidade automotiva:**
  - **Placas de carro** estilizadas como uma mini placa brasileira/Mercosul real (borda escura, faixa azul discreta no topo, fonte robusta em caixa alta, ex.: `ABC-1234` ou `FGH4J12`).
  - Ícones limpos e robustos de linha média (chave de boca, carro, prateleira/caixa, agenda, pranchetinha de OS) sempre acompanhados de texto.
  - Tipografia moderna, amigável e super legível (ex.: *Plus Jakarta Sans*, *DM Sans* ou *Inter*).

---

## 3. Estrutura Fixa (Shell da Aplicação)
Todas as telas compartilham a mesma estrutura simples e previsível:
1. **Menu Lateral Esquerdo Fixo (~260px):**
   - Marca/título no topo: **GD-Oficina** (com ícone discreto de oficina).
   - 5 botões grandes de navegação: **Início**, **Serviços (OS)**, **Clientes e Carros**, **Estoque**, **Fornecedores**.
   - Rodapé do menu: botão **Dados da Oficina**. *(Importante: NÃO existe menu nem botão de backup manual.)*
2. **Barra de Busca Global no Topo (sempre visível):**
   - Campo grande e convidativo: *"Busca rápida (placa, nome do cliente, apelido, modelo do carro ou número da OS)"*.
   - Ao digitar, abre painel suspenso agrupado por **Carros encontrados**, **Serviços (OS)** e **Clientes**.

---

## 4. Telas para Desenhar (Escopo Completo)

### Tela 1 — Início (Painel da Oficina)
- **Cabeçalho:** Nome da oficina + resumo de quantos serviços estão ativos no pátio e se há atrasados + 3 botões de atalho rápido: **`+ Novo Serviço`** (destaque principal), **`+ Novo Cliente`** e **`Ver Estoque`**.
- **Área principal (2 colunas):**
  - **Esquerda (grade 2×2 de status dos carros):** 4 blocos claros com contador: **Fazendo**, **Aguardando Peça**, **Pronto para Retirar** e **Orçamentos Abertos**. Cada cartão de carro exibe nº da OS, placa estilizada, modelo, nome do cliente, previsão/abertura, valor e selo vermelho **Atrasado** quando vencido.
  - **Direita (painel lateral):** **Peças Acabando**, listando itens com saldo zerado ou baixo, quantidade atual/mínima, nome e telefone do fornecedor habitual e botão **Abrir Estoque de Peças**.
- **Rodapé discreto:** Selo verde `Banco local conectado` + selo azul/cinza somente leitura `Backup automático diário ativo` + botão `Atualizar Painel`. *(Sem alertas de pendrive ou botões manuais de backup.)*

### Tela 2 — Serviços (Ordens de Serviço — OS)
Desenhe os 3 estados principais desta área:
- **2A. Lista de Serviços:** Botão `+ Novo Serviço`, 4 abas grandes com contador (`Em Aberto`, `Orçamentos`, `Entregues`, `Cancelados`), campo de filtro e lista de cartões de OS (nº da OS, placa estilizada, carro, cliente, status, atraso e total).
- **2B. Detalhe da OS (ficha de trabalho):**
  - Cabeçalho com nº da OS, placa, status, indicador sutil de salvamento automático (`Salvo`) e botões **`Ver Recibo / Imprimir A4`** e **`Voltar para Lista`**.
  - Barra de **Etapa do Serviço** com botões grandes de mudança de status (`Iniciar Serviço`, `Aguardando Peça`, `Marcar como Pronto`, `Entregar e Fechar`, `Cancelar Serviço` / `Reabrir para corrigir`).
  - **Bloco 1:** KM de entrada, previsão de entrega, problema relatado e anotações internas (que não saem no recibo).
  - **Bloco 2 — Mão de Obra:** Lista de serviços + botão `+ Adicionar Mão de Obra`.
  - **Bloco 3 — Peças Utilizadas:** Lista de peças (indicando se é *Do estoque* ou *Comprada fora*) + botão `+ Adicionar Peça` (com 2 abas: *Do meu Estoque* — selecionando peça por nome e saldo, digitando o valor unitário na OS — e *Peça comprada fora*).
  - **Bloco 4 — Resumo de Valores:** Campo opcional de desconto e caixa destacada com subtotal de mão de obra, peças e **Total Geral** bem grande.
- **2C. Visualização do Recibo / Orçamento A4:** Folha A4 branca limpa pronta para impressão/PDF com cabeçalho da oficina, dados do cliente/carro, tabelas de serviços e peças, totais e linhas de assinatura.

### Tela 3 — Clientes e Carros
- **Layout mestre-detalhe (2 colunas):**
  - **Esquerda:** Busca rápida, checkbox *"Mostrar clientes arquivados"* e lista de clientes (nome, apelido, telefone, quantidade de carros).
  - **Direita:** Ficha do cliente com **telefone em grande destaque**, botões `Editar Cliente` e `Arquivar`; grade de **Carros deste Cliente** (placa estilizada, marca/modelo/ano, KM, observações e botões `Ver Histórico`, `Editar`, `Trocar Dono`); e abaixo o bloco **Histórico do Carro** com linha do tempo das OS antigas.

### Tela 4 — Estoque de Peças (Agrupado por Categoria + Modal Flutuante)
- **Topo:** Botão `+ Nova Peça`, barra de busca, botão de destaque **`Mostrar só o que precisa comprar`** e checkbox de arquivados.
- **Área Principal:** Peças **agrupadas em seções visuais por Categoria** (ex.: *Freios*, *Óleos e Filtros*, *Motor*, e *Sem categoria* no final), cada bloco com título da categoria + contador de itens e grade de cartões clicáveis mostrando nome da peça, selo (`Em dia` / `Acabando` / `Sem estoque`), quantidade, mínimo e código.
- **Formulário Simplificado (+ Nova Peça / Editar):** Contém **apenas** Nome da Peça, Categoria (com sugestões), Código/Referência, Quantidade Atual (na criação), Estoque Mínimo, Preço de Custo e Fornecedor Habitual. *(NÃO incluir campos de "Local na prateleira", "Carros compatíveis" ou "Preço de venda".)*
- **Modal Flutuante de Detalhes (obrigatório desenhar aberto):** Ao clicar em uma peça, abre um modal centralizado sobreposto com botão claro **`✕ Fechar`** (fecha também por clique fora ou `Esc`).
  - **Ponto focal principal no topo do modal:** Caixa grande de alto contraste exibindo a **Quantidade atual em estoque** em número gigante (`56px+`), cor de borda/fundo de acordo com o alerta (`Em dia`, `Acabando`, `Sem estoque`) e estoque mínimo.
  - Ações rápidas logo abaixo: **`+ Chegou Peça`**, **`- Retirar / Ajustar`**, **`Editar Peça`** e **`Arquivar`**.
  - Bloco destacado **"Onde costuma comprar"** com nome da autopeças, vendedor e **telefone grande**.
  - Lista de **Últimas Movimentações**.

### Tela 5 — Fornecedores e Autopeças
- **Topo:** Botão `+ Novo Fornecedor`.
- **Bloco de Tipos de Peça / Especialidades (na própria tela inicial):**
  - Campo de texto + botão **`+ Adicionar Tipo`** para criar novas especialidades (ex.: *Escapamento*, *Injeção Eletrônica*).
  - Lista de etiquetas/pílulas de todas as especialidades existentes, cada uma com um botão **`×`** claro e acessível para remover (que abre modal de confirmação avisando quantos fornecedores serão desvinculados), além de botão `Renomear Tipos`.
- **Área de Busca e Cards:** Campo de busca, chips clicáveis de filtro (`Todas` + todas as especialidades), checkbox de arquivados e grade de cartões de autopeças com nome da loja, vendedor, **telefone em destaque grande**, endereço, etiquetas de especialidade, observações de entrega e botões `Editar` / `Arquivar`.

### Tela 6 — Dados da Oficina (Somente Backup Automático)
- **Cartão 1 — Cabeçalho do Orçamento e Recibo A4:** Formulário simples com Nome da Oficina, Telefone/WhatsApp, Endereço e botão `Salvar Dados da Oficina`.
- **Cartão 2 — Proteção Automática dos Dados (somente leitura):** Cartão tranquilo com selo verde `Backup automático ativo`, explicando que o sistema faz cópia diária automática mantendo os últimos 7 dias, data da última cópia e contadores gerais do banco (Clientes, Carros, OS, Peças, Fornecedores). *(NÃO incluir botões de exportar, importar, restaurar ou apagar backups.)*

---

## 5. Entregáveis Esperados no Figma
1. **Mini Design System:** Paleta de cores com contraste validado, escala tipográfica acessível, estilos de botões (Primário, Secundário, Sucesso, Perigo), campos de formulário, selos de status, placa de veículo estilizada e modal de confirmação.
2. **Protótipo visual completo** das 6 telas principais acima + o **Modal Flutuante de Detalhe do Estoque** e um exemplo de **Modal de Confirmação** (ex.: removendo uma especialidade de fornecedor).