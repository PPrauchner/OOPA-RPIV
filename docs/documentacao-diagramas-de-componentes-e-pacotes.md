# Diagramas do Sistema OOPA

## 1. Diagrama de Componentes

![Diagrama de Componentes do Sistema OOPA](../assets/diagrama-de-componentes.png)

[Versão em PDF](../assets/diagrama-de-componentes.pdf)

### 1.1 O que este tipo de diagrama mostra

Um diagrama de componentes UML mostra as peças de software que existem fisicamente em execução (interfaces web, serviços de backend, sistemas de terceiros) e as dependências de chamada entre elas. Ele não mostra classes nem lógica interna, mostra "caixas que conversam com caixas".

### 1.2 Atores

- **Denunciante**: não tem login; é qualquer pessoa da rua que quer relatar um caso de maus-tratos, abandono ou acúmulo de animais.
- **Voluntário de campo**: normalmente acessa pelo celular, tirando fotos de animais e microchips.
- **Coordenador da ONG**: acesso via desktop, com permissões mais amplas de gestão.
- **Veterinário**: um usuário do sistema marcado com esse papel, responsável por atendimentos clínicos.

### 1.3 Componentes do sistema

**Portal Público de Denúncia**: a única porta de entrada que não exige login. Na versão multi-tenant, defini que a rota passa a incluir o identificador da ONG (`/o/{org}/denuncia`): como não há login, é essa parte da URL que diz ao sistema **para qual organização** aquela denúncia é destinada. 

**Cliente Web SPA**: a aplicação React usada por voluntário, coordenador e veterinário. Na versão multi-tenant ela precisa de um seletor de organização (para o caso de alguém ter acesso a mais de uma ONG).

**Convex API**: o componente central. Concentra as *queries* (leitura), *mutations* (escrita) e *actions* (chamadas a serviços externos) do backend. É nele que o Portal e a SPA "batem" através da interface fornecida `ConvexAPI` (o círculo, notação de interface fornecida em UML).

A partir da Convex API, quatro sub-componentes são acionados:

- **Convex Auth**: valida sessão e permissão do usuário. Estendi para também validar **a qual organização (tenant)** aquela sessão pertence; sem isso, um usuário de uma ONG poderia enxergar dados de outra.
- **Convex Organizations** *(novo)*: cadastro das organizações que usam o sistema e o mecanismo que garante que os dados de uma ONG não vazem para outra. É a peça que criei especificamente para viabilizar o multi-tenant.
- **Convex Storage**: gera URLs assinadas para upload e leitura de arquivos (fotos, PDF do termo de adoção, XML de nota fiscal).
- **Convex Cron Jobs**: tarefa agendada que dispara diariamente o acompanhamento pós-adoção. Marquei como planejado porque a funcionalidade de follow-up ainda não foi implementada.

### 1.4 Sistemas externos

Fora da fronteira do sistema, em cinza, estão os serviços de terceiros:

- **OpenAI API**: faz a leitura por OCR do número do microchip a partir de uma foto.
- **Resend**: envia e-mails transacionais (convite de novo usuário, redefinição de senha).
- **Cloudflare R2**: planejado para armazenar mídia pública no futuro; hoje ainda não está integrado.

As setas tracejadas rotuladas `«call»` indicam que a Convex API invoca esses serviços via *actions*.

### 1.5 Legenda de cores e bordas

| Elemento | Significado |
|---|---|
| Caixa azul | Componente que é código do próprio Sistema OOPA |
| Caixa Amarela | Sistema externo (serviço de terceiro) |


## 2. Diagrama de Pacotes

![Diagrama de Pacotes do Sistema OOPA](../assets/diagrama-de-pacotes.png)

[Versão em PDF](../assets/diagrama-de-pacotes.pdf)

### 2.1 Estereótipos de pacote 

- **`«subsystem»`** no **Frontend** e no **Backend**, os dois grandes subsistemas que compõem o sistema.
- **`«framework»`** no `convex._generated` e no `convex.lib`: segundo a própria definição do livro, esse estereótipo marca um pacote que representa uma biblioteca ou framework externo, e é exatamente isso: código que o Convex gera ou fornece, não código que eu escrevo.

### 2.2 Frontend: SPA (Vite + React + TypeScript)

- **`src.app`**: rotas, layouts e páginas. Inclui também as rotas públicas do portal de denúncia (com o slug da ONG na URL), o que conecta este pacote ao componente "Portal Público de Denúncia" do outro diagrama.
- **`src.components`**: componentes de domínio e os componentes de interface do shadcn/ui.
- **`src.hooks`**: hooks compartilhados. É aqui que ficam as chamadas de dados ao Convex (`useQuery`/`useMutation`), por isso é este pacote (e não `src.app`) quem importa diretamente o código gerado pelo Convex.
- **`src.lib`**: utilitários puros: formatadores, validações e regras de permissão do lado do cliente.

### 2.3 A ponte gerada: `convex._generated`

Esse pacote `«framework»` é gerado automaticamente pelo Convex a partir do schema e das funções do backend, por isso foi deixada uma nota UML anexada a ele explicando a origem, em vez de forçar um rótulo de dependência que não existe. O backend e o frontend **importam** (`«import»`) esse código gerado para terem chamadas tipadas, sem escrever manualmente a assinatura de cada função.

### 2.4 Backend: Convex

- **Autenticação, Permissões e Organizações**: contém `auth`, `users`, `permissions`, `permissionTemplates` e, agora, **`organizations`** (novo, planejado): a entidade que representa cada ONG-cliente do sistema e o mecanismo de isolamento de dados entre elas. É o pacote fundação de todo o multi-tenant.
- **Cadastros Base**: `dogs`, `people`, `bairros`, `occurrenceTypes`, `dogPhotos`, os cadastros que já existem hoje.
- **Operação**: `occurrences`, `adoptions`, `personDogHistory`, os fluxos de ocorrência e adoção.
- **Novos Módulos (Fase 12+)**: `rescues`, `castration`, `appointments`, `publicReports`, `services`, os módulos pedidos pela ONG na segunda rodada de ajustes, ainda em construção.
- **Transversais**: `notifications`, `audit` e outros itens ainda planejados (marcados com `*`), funcionalidades que atravessam todos os domínios acima.
- **`convex.lib`** *(`«framework»`)*: biblioteca de apoio do próprio Convex (armazenamento de arquivos, exportação CSV, paginação, leitura de XML de nota fiscal).

### 2.7 Legenda

| Elemento | Significado |
|---|---|
| `«subsystem»` | Subsistema / código próprio do time (Frontend, Backend) |
| `«framework»` | Biblioteca ou código gerado pelo Convex |
| Destaque laranja | Conteúdo novo, introduzido pela mudança para multi-tenant |
