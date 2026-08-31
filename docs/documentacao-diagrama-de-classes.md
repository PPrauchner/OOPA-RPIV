# Documentação dos Diagramas de Classes — Sistema OOPA

Este documento descreve os cinco diagramas de classes do sistema OOPA. O modelo foi separado em visões menores para facilitar a leitura, mas todas elas representam partes do mesmo domínio. Assim, classes repetidas em mais de um diagrama, como `Pessoa`, `Animal`, `Ocorrencia`, `Usuario` e `Bairro`, correspondem às mesmas entidades e não a classes duplicadas.

## Convenções utilizadas

- `1`: associação obrigatória com exatamente uma instância.
- `0..1`: associação opcional com, no máximo, uma instância.
- `0..*`: associação opcional com várias instâncias.
- Losango preenchido: composição, indicando que a parte pertence ao ciclo de vida da classe que contém o losango.
- Seta tracejada: dependência entre classes.
- Associação iniciada por `/`: propriedade derivada de outros dados do modelo.
- A indicação `[0..1]` em um atributo representa um valor opcional; `[0..*]` representa uma coleção que pode estar vazia.

## 1. Núcleo do Sistema

O núcleo concentra as entidades compartilhadas pelos demais módulos: pessoas, animais, ocorrências, tipos de ocorrência e o histórico de responsabilidade por um animal. Essa visão estabelece a identidade dos principais registros e permite reconstruir tanto a situação atual quanto o histórico de vínculos e fatos relevantes.

### Entidades

| Entidade | Responsabilidade |
|---|---|
| `Pessoa` | Armazena identificação, contato, data de nascimento, papéis desempenhados e observações. |
| `Animal` | Armazena identificação, características físicas e informações sobre castração, vacinação e estado atual. |
| `HistoricoResponsabilidade` | Registra o período e os motivos de início e término da responsabilidade de uma pessoa por um animal. |
| `Ocorrencia` | Registra um fato datado, classificado por gravidade e associado opcionalmente a uma pessoa e/ou a um animal. |
| `TipoOcorrencia` | Mantém o catálogo usado para classificar ocorrências, incluindo categoria, exigência de foto, gravidade padrão e situação ativa. |

### Relacionamentos e regras

- Cada `HistoricoResponsabilidade` está associado a exatamente uma `Pessoa` e um `Animal`; pessoas e animais podem possuir vários registros históricos.
- Para cada `Animal`, pode existir no máximo um `HistoricoResponsabilidade` sem o campo `fim` preenchido. Esse é o vínculo vigente.
- A associação derivada `/responsavelAtual` representa a pessoa do histórico vigente. Um animal possui no máximo um responsável atual, enquanto uma pessoa pode ser responsável por vários animais.
- O início e o encerramento de um `HistoricoResponsabilidade` podem estar vinculados, cada um, a uma `Ocorrencia`. Essas associações opcionais preservam a origem da mudança de responsabilidade.
- Uma `Ocorrencia` pode envolver no máximo uma `Pessoa` e possuir no máximo um `Animal`; cada pessoa ou animal pode acumular várias ocorrências.
- Toda `Ocorrencia` é classificada por exatamente um `TipoOcorrencia`, e um tipo pode classificar várias ocorrências.

### Enumerações

| Enumeração | Valores |
|---|---|
| `PapelPessoa` | `TUTOR`, `DENUNCIANTE`, `SOLICITANTE_CASTRACAO`, `SOLICITANTE_RESGATE` |
| `EspecieAnimal` | `CAO`, `GATO` |
| `SexoAnimal` | `MACHO`, `FEMEA` |
| `PorteAnimal` | `PEQUENO`, `MEDIO`, `GRANDE` |
| `Gravidade` | `INFORMATIVA`, `BAIXA`, `MEDIA`, `ALTA` |

![Diagrama de classes 01 — Núcleo do Sistema](../assets/diagrama-de-classes-nucleo-do-sistema.png)

## 2. Denúncias e Resgates

Esta visão representa a entrada de informações vindas do público e o atendimento de pedidos de resgate. Ela diferencia uma denúncia pública, que passa por triagem e pode originar uma ocorrência interna, de uma solicitação de resgate, que acompanha um pedido de atendimento e pode ser relacionada a uma pessoa, um animal e uma localização.

### Entidades

| Entidade | Responsabilidade |
|---|---|
| `DenunciaPublica` | Registra identificação e contato opcionais do denunciante, tipo, descrição, localização, fotos, estado e data de criação. |
| `SolicitacaoResgate` | Registra tipo, gravidade, descrição do solicitante, localização, estado, conclusão, fotos e data de criação do pedido. |
| `Bairro` | Padroniza a referência territorial utilizada pelos registros do sistema. |
| `Pessoa` | Representa, nesta visão, o solicitante de um resgate e a pessoa residente em determinado bairro. |
| `Animal` | Representa o animal relacionado a um resgate ou a uma ocorrência. |
| `Ocorrencia` | Representa o registro interno que pode resultar da triagem de uma denúncia pública. |

### Relacionamentos e regras

- Uma `DenunciaPublica` pode ser localizada em um `Bairro`; um bairro pode concentrar várias denúncias.
- Uma denúncia pode ser convertida em no máximo uma `Ocorrencia`, e uma ocorrência pode ter origem em no máximo uma denúncia.
- Uma `SolicitacaoResgate` pode ser localizada em um `Bairro`, solicitada por uma `Pessoa` e relacionada a um `Animal`. As três associações são opcionais para a solicitação.
- Um bairro pode estar associado a várias solicitações de resgate, ocorrências e pessoas; cada um desses registros possui, no máximo, um bairro.
- Uma pessoa pode solicitar várias solicitações de resgate, enquanto cada solicitação possui no máximo um solicitante identificado.
- Um animal pode estar relacionado a várias solicitações de resgate e ocorrências; cada solicitação ou ocorrência possui no máximo um animal.
- Os atributos de estado de `DenunciaPublica` e `SolicitacaoResgate` permitem acompanhar a evolução da triagem e do atendimento sem perder os dados originalmente recebidos.

![Diagrama de classes 02 — Denúncias e Resgates](../assets/diagrama-de-classes-denuncias-e-resgates.png)

## 3. Castrações

O módulo de castrações registra pedidos feitos por pessoas, identifica o usuário responsável pelo cadastro e permite associar o pedido a um animal já existente. Quando essa associação ainda não é possível, a própria solicitação mantém uma descrição do animal informado pelo solicitante.

### Entidades

| Entidade | Responsabilidade |
|---|---|
| `SolicitacaoCastracao` | Mantém as datas de solicitação, agendamento e criação, além do estado e das observações do pedido. |
| `Pessoa` | Representa quem solicita a castração. |
| `Usuario` | Representa o membro da equipe que registra a solicitação no sistema. |
| `Animal` | Representa o cadastro formal do animal, quando ele já existe no sistema. |
| `DescricaoAnimal` | Mantém nome opcional, espécie, porte, sexo e cor informados no momento da solicitação. |

### Relacionamentos e regras

- Cada `SolicitacaoCastracao` é feita por exatamente uma `Pessoa`, e uma pessoa pode realizar várias solicitações.
- Cada solicitação é registrada por exatamente um `Usuario`, e um usuário pode registrar várias solicitações.
- Uma solicitação pode ser relacionada a no máximo um `Animal`; um animal pode aparecer em várias solicitações ao longo do tempo.
- `SolicitacaoCastracao` e `DescricaoAnimal` possuem uma relação de composição um para um. A descrição pertence à solicitação e registra os dados fornecidos mesmo quando ainda não existe um cadastro formal do animal.
- A data de agendamento é opcional, permitindo cadastrar inicialmente a demanda e definir a execução posteriormente.
- A separação entre `Pessoa` e `Usuario` distingue quem pede o serviço de quem opera o sistema para registrá-lo.

![Diagrama de classes 03 — Castrações](../assets/diagrama-de-classes-castracoes.png)

## 4. Usuários e Segurança

Esta visão reúne as classes responsáveis por acesso ao sistema, convites, redefinição de senha, permissões, notificações e auditoria. O objetivo é representar tanto o ciclo de acesso de um usuário quanto os registros necessários para segurança e rastreabilidade.

### Entidades

| Entidade | Responsabilidade |
|---|---|
| `Usuario` | Mantém os dados da conta, organização, permissões, último acesso e preferências operacionais. |
| `ConviteUsuario` | Controla convites por e-mail mediante hash de token, expiração, utilização e data de criação. |
| `TokenRedefinicaoSenha` | Controla solicitações de redefinição de senha com validade e uso rastreáveis. |
| `ModeloPermissao` | Define conjuntos reutilizáveis de permissões que podem servir de base para usuários. |
| `Notificacao` | Entrega mensagens ao usuário e registra entidade relacionada, leitura e data de criação. |
| `RegistroAuditoria` | Registra ações realizadas no sistema, a entidade afetada, resumo, metadados e data. |

### Relacionamentos e regras

- Um `Usuario` pode receber várias `Notificacao`, enquanto cada notificação pertence a exatamente um usuário.
- Um usuário pode criar vários `ConviteUsuario` e também receber vários convites. Cada convite possui exatamente um criador e um destinatário no modelo.
- Um usuário pode solicitar vários `TokenRedefinicaoSenha`; cada token está vinculado a exatamente um usuário.
- Um `RegistroAuditoria` pode estar associado a no máximo um usuário, permitindo também registrar ações sem usuário identificado. Um usuário pode realizar várias ações auditadas.
- A dependência `utilizaComoBase` indica que um `Usuario` pode receber permissões inicialmente definidas por um `ModeloPermissao`; as permissões efetivas continuam armazenadas na conta.
- Convites e redefinições armazenam `tokenHash`, data de expiração e data opcional de utilização, permitindo validar o uso único e evitar a persistência direta do token original.
- A notificação mantém `lida` e `dataLeitura`, possibilitando diferenciar mensagens pendentes das já visualizadas.

![Diagrama de classes 04 — Usuários e Segurança](../assets/diagrama-de-classes-usuarios-e-seguranca.png)

## 5. Configuração e Catálogos

Esta visão concentra os dados institucionais da ONG e os catálogos administrativos reutilizados por outros módulos. A configuração mantém identidade, endereço e contato da organização, enquanto serviços e insumos fornecem referências padronizadas e valores para operações futuras.

### Entidades

| Entidade | Responsabilidade |
|---|---|
| `ConfiguracaoONG` | Mantém razão social, nome fantasia, documentos, endereço, contato, logotipo e data de atualização da organização. |
| `Usuario` | Representa o usuário que atualiza os dados de configuração. |
| `Bairro` | Padroniza o bairro utilizado no endereço da ONG. |
| `Servico` | Mantém nome, descrição, categoria, valor padrão e situação ativa de um serviço. |
| `Insumo` | Mantém nome, descrição, categoria, unidade de medida, valor padrão e situação ativa de um insumo. |

### Relacionamentos e regras

- A associação `atualiza` entre `Usuario` e `ConfiguracaoONG` é opcional nos dois lados e identifica a participação do usuário na manutenção da configuração.
- Uma `ConfiguracaoONG` pode estar localizada em no máximo um `Bairro`; conforme a multiplicidade representada, um bairro também se relaciona com no máximo uma configuração.
- `Servico` e `Insumo` aparecem como catálogos independentes nesta visão. Eles não possuem associação estrutural desenhada com `ConfiguracaoONG`, mas compõem as referências administrativas utilizadas pelo sistema.
- Os campos `ativo` de bairro, serviço e insumo permitem retirar opções de uso sem apagar os registros já referenciados historicamente.
- Os valores padrão de serviços e insumos centralizam a precificação de referência, evitando que a mesma informação precise ser repetida em cada operação.

![Diagrama de classes 05 — Configuração e Catálogos](../assets/diagrama-de-classes-configuracao-e-catalogos.png)

## Visão integrada

Os cinco diagramas formam um único modelo de domínio. O núcleo fornece as entidades compartilhadas; denúncias, resgates e castrações registram demandas operacionais; usuários e segurança controlam acesso e rastreabilidade; configuração e catálogos mantêm os dados institucionais e as referências administrativas. A divisão em visões reduz a quantidade de relacionamentos exibidos simultaneamente sem alterar a unidade do modelo.
