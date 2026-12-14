# Diagramas do Sistema OOPA

## 1. Diagrama de Componentes

![Diagrama de Componentes do Sistema OOPA](../assets/diagrama-de-componentes.png)

[Versão em PDF](../assets/diagrama-de-componentes.pdf)

### 1.1 O que este tipo de diagrama mostra

Um diagrama de componentes UML mostra as peças de software que existem fisicamente em execução (interfaces web, serviços de backend, sistemas de terceiros) e as dependências de chamada entre elas. Ele não mostra atores nem lógica interna, mostra "caixas que conversam com caixas" — por isso esta versão não traz atores (Denunciante, Voluntário, Coordenador, Veterinário): eles pertencem ao diagrama de casos de uso (`docs/documentacao-casos-de-uso.md`), não a este.

### 1.2 Componentes do sistema

**Portal Público de Denúncia**: a única porta de entrada que não exige login. A rota multi-tenant prevista é `/o/{slug}/denuncia`: como não há login, é essa parte da URL que diz ao sistema **para qual organização** aquela denúncia é destinada. Hoje a rota ainda é `/denuncia`, sem o slug — o `resolvePublicOrganization` (`convex/lib/organizations.ts`) já existe para resolver a ONG a partir do slug, mas o roteamento por slug em si segue pendente (nota laranja no diagrama).

**Cliente Web SPA**: a aplicação React autenticada. O schema já suporta uma conta com vínculo em mais de uma ONG (tabela `memberships`), mas a resolução hoje é implícita — `resolveDefaultMembership` (`convex/lib/auth.ts`) escolhe um vínculo padrão; um seletor de organização na interface segue pendente (nota laranja no diagrama).

**Convex API**: o componente central. Concentra as *queries* (leitura), *mutations* (escrita) e *actions* (chamadas a serviços externos) do backend. É nele que o Portal e a SPA "batem" através da interface fornecida `ConvexAPI` (o círculo, notação de interface fornecida em UML).

A partir da Convex API, seis sub-componentes são acionados:

- **Convex Auth** (`sessão + ONG ativa`): autentica a conta (`@convex-dev/auth`) e resolve o vínculo/ONG ativa da sessão (`getCurrentUser`, `convex/lib/auth.ts`). É também esta camada — não um componente separado — que expõe o guard `requireOrganizationId`/`requirePermission`, chamado manualmente no início de cada função de domínio sensível. A ADR 0001 previa builders `orgQuery`/`orgMutation` e uma regra de ESLint para tornar essa chamada obrigatória em tempo de compilação; **nenhum dos dois existe no código hoje** — o isolamento depende de cada função lembrar de chamar o guard (nota laranja no diagrama, porque é exatamente o padrão que a própria ADR chamou de "o modo de falha que se quer eliminar").
- **Organizations & Memberships**: as tabelas do tenant. `organizations` é a raiz (nome, cidade, slug); `memberships` liga conta e ONG e é onde a permissão realmente mora — a mesma conta pode ser `manage` numa ONG e `read` em outra. O Convex Auth consulta esta camada para resolver o vínculo efetivo.
- **Módulos de Domínio**: os arquivos de domínio do backend (`dogs`, `people`, `occurrences`, `rescues`, `castration`, `appointments`, `services`/`supplies`, `medical_records`, `public_reports`, `bairros`, `occurrence_types`, `notifications`, `audit`, entre outros). Quase toda tabela de domínio carrega `organization_id` e todo índice de listagem o usa como primeiro campo; a garantia de que o campo certo é usado vem do Convex Auth (`actor` + `organizationId`), não de um mecanismo do próprio banco.
- **Convex Storage**: gera URLs assinadas para upload e leitura de arquivos (fotos, XML/PDF de nota fiscal).
- **Convex Cron Jobs**: tarefa agendada (`crons.ts`) que dispara diariamente `adoptionFollowups.runDaily` para todas as ONGs.
- **Integração OCR** e **Integração de E-mail**: *actions* Convex que chamam serviços externos — a fronteira que separa "código do sistema" de "serviço de terceiro".

### 1.3 Sistemas externos

Fora da fronteira do sistema, em amarelo, estão os serviços de terceiros:

- **OCR.space API**: faz a leitura por OCR do número do microchip a partir de uma foto (`convex/ocrRecognize.ts`).
- **Resend**: envia e-mails transacionais (convite de novo usuário, redefinição de senha) a partir de `convex/emails.ts`.

As setas tracejadas rotuladas `«call»` indicam que as integrações da Convex API invocam esses serviços via *actions*.

### 1.4 Legenda de cores e bordas

| Elemento | Significado |
|---|---|
| Caixa azul | Componente que é código do próprio Sistema OOPA |
| Caixa amarela | Sistema externo (serviço de terceiro) |
| Nota de borda laranja | Item do desenho multi-tenant ainda pendente de implementação |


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


## 3. Arquitetura em Quatro Camadas (RP IV — Issue #130)

Na refatoração de RP IV, a estrutura do sistema foi reorganizada e formalizada em **quatro camadas nomeadas com responsabilidades estritas**:

```mermaid
flowchart TD
    subgraph Layer1["1. Apresentação (src/)"]
        direction LR
        UI["Páginas, Componentes React e Hooks
(src/app, src/components, src/hooks)"]
        UI_Val["Validadores de UI
(src/lib/validations.ts)"]
    end

    subgraph Layer2["2. Aplicação (convex/*.ts)"]
        direction LR
        Mutations["Mutações, Queries e Actions
(people.ts, dogs.ts, organization.ts, platform.ts)"]
    end

    subgraph Layer3["3. Domínio (convex/domain/)"]
        direction TB
        VO["Objetos de Valor Imutáveis
(Cpf, Cnpj, Rg, Phone, Email,
Cep, Address, Microchip, Slug, BrandColor)"]
        Entities["Entidades com Operações Ricas
(Person, Dog, Organization)"]
        Chain["Cadeia de Responsabilidade
(DataValidator e elos concretos)"]
    end

    subgraph Layer4["4. Infraestrutura (convex/lib/)"]
        direction LR
        MultiTenant["Isolamento Multi-Tenant
(orgFunctions, auth.ts)"]
        DBAdapters["Apoio a Banco e Storage
(storage.ts, organizations.ts, people.ts)"]
        ExternalServices["Serviços Externos
(OCR, Resend)"]
    end

    %% Dependencies
    Layer1 -->|invoca mutações| Layer2
    Layer1 -.->|reutiliza validações puras de| VO

    Layer2 -->|orquestra validação com| Chain
    Layer2 -->|instancia e opera| Entities
    Layer2 -->|utiliza infraestrutura| Layer4

    Chain -->|aplica regras sobre| VO
    Chain -->|consulta banco via| Layer4
    Entities -->|compostas por| VO

    classDef l1 fill:#e3f2fd,stroke:#1565c0,stroke-width:2px;
    classDef l2 fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px;
    classDef l3 fill:#fff3e0,stroke:#e65100,stroke-width:2px;
    classDef l4 fill:#f3e5f5,stroke:#6a1b9a,stroke-width:2px;

    class Layer1,UI,UI_Val l1;
    class Layer2,Mutations l2;
    class Layer3,VO,Entities,Chain l3;
    class Layer4,MultiTenant,DBAdapters,ExternalServices l4;
```

### 3.1 Descrição das Quatro Camadas

1. **Camada de Apresentação (`src/`)**:
   - Composta por páginas, rotas, componentes shadcn/ui e hooks da SPA React.
   - Fornece feedback instantâneo ao usuário enquanto ele digita nos formulários.
   - **Eliminação de duplicação**: o frontend importa diretamente os mesmos Value Objects da Camada de Domínio (`Cpf.validate`, `Cnpj.validate`, `Phone.validate`, etc.). `src/lib/validations.ts` foi reduzido estritamente a helpers de UI (`validateRequired`), garantindo que qualquer alteração de regra ou texto de mensagem seja única para o sistema inteiro.

2. **Camada de Aplicação (`convex/*.ts`)**:
   - Pontos de entrada do backend Convex (`orgMutation`, `orgQuery`, `mutation`, `query`, `action`).
   - Orquestra autorizações de acesso, monta a cadeia `DataValidator` para validar as operações, delega operações de estado para as entidades de domínio e persiste as alterações no banco de dados.

3. **Camada de Domínio Puro (`convex/domain/`)**:
   - Código TypeScript **100% puro**, agnóstico de frameworks e de bibliotecas externas.
   - **Objetos de Valor (`convex/domain/valueObjects/`)**: `Cpf`, `Cnpj`, `Rg`, `Phone`, `Email`, `Cep`, `Address`, `Microchip`, `Slug` e `BrandColor`.
   - **Entidades (`convex/domain/entities/`)**: `Person`, `Dog` e `Organization`, responsáveis pelas transições de estado (`changeStatus`), snapshots e cálculo de risco (`alertLevel`).
   - **Cadeia de Responsabilidade (`convex/domain/validation/`)**: classe abstrata `DataValidator<T>` e elos concretos especializados.

4. **Camada de Infraestrutura (`convex/lib/`)**:
   - Adaptadores técnicos para banco de dados, storage de arquivos (`storage.ts`), isolamento multi-tenant (`orgFunctions.ts`, `auth.ts`), integração de OCR e e-mails.

### 3.2 Regra de Lint para Fronteira de Domínio Puro

Para garantir que a Camada de Domínio permaneça pura e que nenhum acoplamento acidental com o servidor Convex ou com o React seja introduzido, uma regra estrita de `no-restricted-imports` foi configurada no `eslint.config.js`:

```javascript
{
  // Fronteira da Camada de Domínio (Issue #130)
  files: [
    "convex/domain/valueObjects/**/*.{ts,tsx}",
    "convex/domain/entities/**/*.{ts,tsx}",
  ],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            group: ["convex/server", "**/_generated/server", "**/_generated/server.js"],
            message: "Objetos de valor e entidades de Domínio devem ser TypeScript puro e não podem depender do servidor Convex.",
          },
          {
            group: ["react", "react-dom", "react/*", "react-dom/*"],
            message: "A camada de Domínio não pode depender de React ou de bibliotecas de UI.",
          },
          {
            group: ["**/lib/**", "../lib/**", "../../lib/**"],
            message: "A camada de Domínio não pode depender de módulos de Infraestrutura (convex/lib).",
          },
        ],
      },
    ],
  },
}
```
