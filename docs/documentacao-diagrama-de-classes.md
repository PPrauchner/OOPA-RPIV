# Diagrama de Classes

Este documento descreve o diagrama unificado do sistema de gestão da ONG. As seções organizam a leitura da imagem por assunto: pessoas e animais, ocorrências, solicitações, adoções, atendimentos veterinários e administração.

![Diagrama de classes do sistema](../assets/diagrama-de-classes.png)

[Abrir a imagem em tamanho original](../assets/diagrama-de-classes.png).

## 1. Notação e escopo

Nas associações, `1` significa exatamente um, `0..1` significa zero ou um, e `0..*` significa zero ou vários. Nos atributos, `[0..1]` indica um valor opcional e `[]` indica uma coleção. O sinal `-` indica atributos privados e o sinal `+` indica operações públicas.

Esta versão substitui a apresentação em cinco diagramas separados. O texto descreve o modelo da imagem, sem representar uma verificação da implementação. Classes presentes apenas na versão anterior, como `DescricaoAnimal`, `ConviteUsuario`, `TokenRedefinicaoSenha`, `ModeloPermissao`, `Servico` e `Insumo`, não integram esta descrição.

## 2. Pessoas, animais e ocorrências

| Classe | Responsabilidade |
|---|---|
| `Pessoa` | Mantém nome, CPF, telefone, e-mail, data de nascimento, papéis e observações. Permite atualizar o cadastro. |
| `Animal` | Mantém nome, microchip opcional, espécie, sexo, porte, raça aparente, pelagem, castração, vacinação e status atual. Permite atualizar cadastro, alterar status, adicionar foto e registrar adoção. |
| `FotoAnimal` | Armazena arquivo, descrição opcional e data de criação da foto. |
| `Ocorrencia` | Registra data, gravidade, descrição do local, descrição do fato e indicação de atribuição a uma pessoa. |
| `TipoOcorrencia` | Classifica ocorrências por nome e categoria, com exigência de foto, gravidade padrão e indicador de ativo. Permite ativação e desativação. |
| `HistoricoResponsabilidade` | Registra início, fim opcional e tipos de início e fim da responsabilidade de uma pessoa por um animal. Permite iniciar e encerrar o vínculo. |

### Relacionamentos e regras

- Toda ocorrência é classificada por exatamente um tipo; um tipo pode classificar várias ocorrências.
- Uma ocorrência pode estar associada a no máximo uma pessoa; uma pessoa pode possuir várias ocorrências.
- Cada histórico de responsabilidade pertence a exatamente uma pessoa e um animal. Pessoas e animais podem possuir vários registros históricos.
- Para cada animal, pode existir no máximo um `HistoricoResponsabilidade` com `fim` não preenchido, conforme a restrição explícita na imagem.
- As associações `inicia` e `encerra`, entre ocorrência e histórico, são opcionais e limitadas a um em ambas as extremidades.
- A associação `responsavelAtual` permite que um animal tenha no máximo uma pessoa responsável no momento e que uma pessoa seja responsável por vários animais.
- Um animal pode ter várias fotos; cada foto pertence a exatamente um animal.

### Enumerações

| Enumeração | Valores representados |
|---|---|
| `PapelPessoa` | `TUTOR`, `DENUNCIANTE`, `SOLICITANTE_CASTRACAO`, `SOLICITANTE_RESGATE` |
| `EspecieAnimal` | `CAO`, `GATO` |
| `SexoAnimal` | `MACHO`, `FEMEA` |
| `PorteAnimal` | `MEDIO`, `PEQUENO`, `GRANDE` |
| `Gravidade` | `BAIXA`, `MEDIA`, `ALTA` |

## 3. Denúncias e resgates

| Classe | Responsabilidade |
|---|---|
| `DenunciaPublica` | Mantém nome e contato opcionais do denunciante, tipo, descrição, localização, fotos, status e data de criação. Permite converter a denúncia em ocorrência ou arquivá-la. |
| `SolicitacaoResgate` | Mantém tipo, gravidade, descrição do solicitante, localização, status, descrição da ONG, fotos e data de criação. Permite alterar o status e registrar a descrição da ONG. |
| `Bairro` | Padroniza a localização dos registros por nome e indicador de ativo. Permite ativação e desativação. |

### Relacionamentos e regras

- Uma denúncia pode ser convertida em no máximo uma ocorrência, e uma ocorrência pode ter origem em no máximo uma denúncia.
- Cada denúncia está localizada em exatamente um bairro; um bairro pode concentrar várias denúncias.
- Uma pessoa pode residir em no máximo um bairro; um bairro pode estar associado a várias pessoas.
- Cada solicitação de resgate está localizada em um bairro e pode ter no máximo uma pessoa solicitante identificada. Uma pessoa pode solicitar vários resgates.
- A associação `relacionadaA` conecta a solicitação de resgate ao animal envolvido.
- Cada solicitação de resgate é registrada por exatamente um usuário; um usuário pode registrar várias solicitações.

## 4. Castrações, adoções e atendimentos veterinários

| Classe | Responsabilidade |
|---|---|
| `SolicitacaoCastracao` | Mantém data da solicitação, data agendada opcional, status, observações e data de criação. Permite agendar, reagendar, cancelar, concluir e reordenar na fila. |
| `AcompanhamentoAdocao` | Mantém data prevista, status, número de tentativas e resultado opcional. Permite registrar contato. |
| `AtendimentoVeterinario` | Mantém data, tipo de atendimento, histórico e status. Permite concluir ou cancelar o atendimento. |

### Relacionamentos e regras

- Cada solicitação de castração é feita por exatamente uma pessoa e registrada por exatamente um usuário. Pessoas e usuários podem estar associados a várias solicitações.
- Uma solicitação de castração pode estar relacionada a no máximo um animal; um animal pode estar relacionado a várias solicitações.
- A data agendada é opcional, permitindo registrar a demanda antes de definir o atendimento.
- Cada acompanhamento de adoção está associado a exatamente um animal e à participação de exatamente uma pessoa. Animais e pessoas podem estar associados a vários acompanhamentos.
- Cada atendimento veterinário está associado a exatamente um animal e é realizado por exatamente um usuário. Um animal pode receber vários atendimentos, e um usuário pode realizar vários atendimentos.
- Um atendimento veterinário pode ter no máximo uma pessoa solicitante identificada; uma pessoa pode solicitar vários atendimentos.
- `Pessoa` representa quem participa dos processos da ONG, enquanto `Usuario` representa quem opera o sistema. A imagem não apresenta associação direta entre essas classes.

## 5. Usuários, notificações e auditoria

| Classe | Responsabilidade |
|---|---|
| `Usuario` | Mantém nome, e-mail, situação ativa, telefone, organização, permissões, último acesso e indicadores de veterinário e recebimento de alertas de resgate. Permite atualizar cadastro e permissões, ativar, desativar e verificar permissão. |
| `Notificacao` | Mantém tipo, título, mensagem, referência à entidade, indicador de leitura, data de criação e data de leitura opcional. Permite marcar a mensagem como lida. |
| `RegistroAuditoria` | Mantém ação, tipo e identificador da entidade, resumo, metadados e data de criação. Permite registrar auditoria. |

### Relacionamentos e regras

- Um usuário pode receber várias notificações; cada notificação pertence a exatamente um usuário.
- Um usuário pode realizar várias ações auditadas. Cada registro de auditoria pode estar associado a no máximo um usuário, permitindo registros sem usuário identificado.
- Os campos `lida` e `dataLeitura` permitem acompanhar a leitura das notificações.
- As permissões aparecem como uma coleção de strings em `Usuario`, acompanhadas da operação `verificarPermissao()`.

## 6. Configuração da ONG

`ConfiguracaoONG` reúne razão social, nome fantasia, CNPJ, inscrição estadual, endereço, telefone, e-mail, logotipo e data de atualização. Os campos opcionais estão identificados por `[0..1]` na imagem. As operações `atualizarDadosInstitucionais()` e `alterarLogo()` representam a manutenção dessas informações.

Cada configuração está localizada em exatamente um bairro; um bairro pode estar associado a várias configurações. O atributo `ativo` de `Bairro` permite controlar sua disponibilidade no cadastro.
