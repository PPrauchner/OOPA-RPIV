# Documentação de Casos de Uso — Sistema OOPA (multi-tenant)

> Este documento acompanha o diagrama de casos de uso elaborado através da ferramenta Astah:

![Diagrama de Casos de Uso do Sistema OOPA](../assets/diagrama-de-casos-de-uso-multitenant.png)

## Atores

| Ator | Papel |
|---|---|
| **Denunciante anônimo** | Público em geral; registra denúncia pelo portal, sem login |
| **Voluntário de campo** | Membro da equipe que atua em campo: ocorrências, resgates, identificação de animal |
| **Veterinário** | Membro da equipe responsável pela parte clínica |
| **Coordenador da ONG** | Administrador do tenant: gestão, triagem, relatórios, adoção, castração |
| **Administrador da plataforma** | Não pertence a nenhuma ONG específica; provisiona novas organizações (tenants) na plataforma |

---

## UC01 — Registrar Ocorrência de Animal

| Campo | Descrição |
|---|---|
| **Identificação** | UC01 – Registrar Ocorrência de Animal |
| **Resumo** | Registro de uma ocorrência (categoria, gravidade, descrição, fotos) associada a um animal e/ou pessoa, de forma imutável, alimentando o histórico de risco. |
| **Ator Principal** | Voluntário de Campo, Veterinário ou Coordenador da ONG — qualquer um pode executar |
| **Atores Secundários** | — |
| **Pré-condições** | Usuário autenticado com permissão de escrita no módulo Ocorrências; animal e/ou pessoa cadastrados no tenant. |
| **Pós-condições** | Ocorrência registrada de forma imutável e associada ao tenant do usuário; alerta de risco da pessoa recalculado quando aplicável; ação registrada no log de auditoria. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Seleciona "Nova ocorrência" a partir da ficha do animal, da pessoa ou da visão geral | Exibe formulário com categoria, gravidade, descrição e upload de fotos |
| Vincula o animal e/ou a pessoa envolvidos, quando existirem cadastros | Sugere cadastros compatíveis por busca |
| Preenche categoria, gravidade, descrição e anexa fotos | Valida os campos obrigatórios em tempo real |
| Confirma o registro | Grava a ocorrência de forma imutável, vinculada ao tenant do usuário logado; recalcula o alerta de risco da pessoa envolvida quando o histórico indicar padrão de gravidade; registra o evento no log de auditoria |

**Regras de Negócio, Restrições e Validações**
- Ocorrência é imutável: não existe edição direta de uma ocorrência já salva.
- É permitido registrar ocorrência sem animal e/ou sem pessoa vinculados, desde que a origem esteja identificada (ex.: triagem de denúncia, ver UC02).
- Toda ocorrência pertence a exatamente um tenant (ONG); não pode referenciar animais ou pessoas de outro tenant.

**Cenário Alternativo I – Corrigir uma ocorrência já registrada**

| Ações do Ator | Ações do Sistema |
|---|---|
| Seleciona uma ocorrência existente e escolhe "registrar correção" | Abre formulário pré-preenchido para uma nova ocorrência |
| Ajusta os dados e confirma | Grava uma nova ocorrência vinculada à original como correção, mantendo a original inalterada |

**Cenário de Exceção I – Campos obrigatórios ausentes**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta confirmar o registro sem preencher categoria ou gravidade | Bloqueia o envio e exibe mensagem indicando os campos pendentes |

**Cenário de Exceção II – Usuário sem permissão**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta acessar "Nova ocorrência" sem permissão de escrita no módulo | Nega a ação no backend e exibe mensagem de acesso negado |

---

## UC02 — Gerenciar Denúncia Pública

| Campo | Descrição |
|---|---|
| **Identificação** | UC02 – Gerenciar Denúncia Pública |
| **Resumo** | Registro de uma denúncia anônima pelo público, sem login, e triagem feita pelo Coordenador da ONG, que converte a denúncia em ocorrência interna ou a arquiva. |
| **Ator Principal** | Coordenador da ONG (executa a triagem) |
| **Atores Secundários** | Denunciante anônimo (inicia o processo ao registrar a denúncia) |
| **Pré-condições** | Para a triagem: existe ao menos uma denúncia pendente; Coordenador autenticado com permissão no módulo Ocorrências. Para o registro: nenhuma, pois é intencionalmente sem login. |
| **Pós-condições** | Denúncia registrada e/ou triada; se convertida, uma nova ocorrência é criada; trilha de auditoria da decisão de triagem. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Denunciante acessa o portal público sem login | Exibe formulário de denúncia (categoria, descrição, fotos, localização, opção de anonimato) |
| Denunciante preenche e envia a denúncia | Grava a denúncia como pendente de triagem, vinculada ao tenant identificado pelo portal acessado |
| Coordenador acessa a fila de triagem | Lista denúncias pendentes com filtros por categoria, gravidade, bairro e status |
| Analisa uma denúncia e decide convertê-la | Cria uma nova ocorrência interna com os dados da denúncia e marca a denúncia como triada, registrando a decisão em auditoria |

**Regras de Negócio, Restrições e Validações**
- O portal público não exige login em nenhuma etapa.
- O denunciante pode optar por identificação ou anonimato completo.
- Cada instância do portal público está associada a exatamente uma ONG (tenant).

**Cenário Alternativo I – Arquivar denúncia improcedente**

| Ações do Ator | Ações do Sistema |
|---|---|
| Analisa a denúncia e decide arquivá-la, informando o motivo | Marca a denúncia como arquivada, sem gerar ocorrência, e registra o motivo em auditoria |

**Cenário de Exceção I – Denúncia com dados insuficientes**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta enviar sem preencher categoria e descrição mínima | Impede o envio e destaca os campos obrigatórios |

**Cenário de Exceção II – Denúncia fora da área de atuação da ONG**

| Ações do Ator | Ações do Sistema |
|---|---|
| Denunciante registra pelo portal de uma ONG, mas o caso não é da área dela | Aceita o registro normalmente (o vínculo é só com o tenant do portal acessado); na triagem, o Coordenador arquiva indicando o motivo "fora da área de atuação" |

---

## UC03 — Conduzir Fluxo de Adoção

| Campo | Descrição |
|---|---|
| **Identificação** | UC03 – Conduzir Fluxo de Adoção |
| **Resumo** | Avaliação do tutor, aviso de compatibilidade com o bairro, upload do termo assinado e acompanhamento pós-adoção, com geração automática de ocorrência quando o tutor não responde. |
| **Ator Principal** | Coordenador da ONG |
| **Atores Secundários** | — |
| **Pré-condições** | Animal com status disponível para adoção; pessoa interessada cadastrada. |
| **Pós-condições** | Adoção registrada; termo de adoção anexado; agenda de acompanhamento pós-adoção criada. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Inicia o processo de adoção a partir da ficha do animal | Exibe painel de avaliação do tutor, com histórico e alerta de risco |
| Preenche a avaliação e confirma a intenção de adoção | Exibe aviso não bloqueante de compatibilidade com o bairro |
| Faz upload do termo de adoção assinado em PDF | Associa o PDF ao animal e à pessoa |
| Confirma a conclusão do processo | Atualiza o status do animal para "adotado" e agenda o primeiro lembrete de acompanhamento em 3 meses |
| — | Decorridos os 3 meses, gera automaticamente um lembrete para a equipe contatar o tutor; sem resposta em 7 dias corridos, cria automaticamente uma ocorrência de visita |

**Regras de Negócio, Restrições e Validações**
- O aviso de compatibilidade com o bairro é apenas informativo — não bloqueia a adoção.
- O acompanhamento se repete a cada 6 meses após o primeiro contato.
- Ausência de resposta em 7 dias corridos gera ocorrência automática vinculada ao animal e à pessoa.

**Cenário Alternativo I – Devolução do animal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Registra a devolução em vez de concluir o fluxo | Reverte o status do animal para disponível e encerra os lembretes de acompanhamento pendentes |

**Cenário de Exceção I – Termo de adoção não enviado**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta concluir a adoção sem anexar o termo assinado | Permite salvar como rascunho, mas impede marcar como concluída até o upload do termo |

**Cenário de Exceção II – Tutor não localizado após lembrete automático**

| Ações do Ator | Ações do Sistema |
|---|---|
| — | Ao não obter resposta do tutor em 7 dias após o lembrete, cria automaticamente uma ocorrência de "visita sem resposta" vinculada ao animal e à pessoa |

---

## UC04 — Gerenciar Solicitação de Resgate

| Campo | Descrição |
|---|---|
| **Identificação** | UC04 – Gerenciar Solicitação de Resgate |
| **Resumo** | Registro de uma solicitação de resgate (atropelamento, animal preso, comportamento agressivo, ferimento, filhotes abandonados) com gravidade, disparo de alerta imediato para gravidade alta e registro do desfecho do atendimento. |
| **Ator Principal** | Voluntário de Campo ou Coordenador da ONG |
| **Atores Secundários** | Veterinário — não registra nem executa a solicitação; apenas recebe o alerta imediato quando a gravidade é alta e ele optou por recebê-lo (RF18) |
| **Pré-condições** | Usuário autenticado com permissão no módulo Resgates. |
| **Pós-condições** | Solicitação registrada com gravidade; alerta disparado se gravidade alta; registro do desfecho do atendimento. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Registra a solicitação de resgate com tipo e gravidade | Grava a solicitação vinculada ao tenant e ao bairro informado |
| — | Se a gravidade for alta, notifica o Veterinário (ator secundário) e os demais usuários que optaram por receber o alerta |
| Registra o que foi feito no atendimento ao chamado | Atualiza o status da solicitação para atendida |

**Regras de Negócio, Restrições e Validações**
- O alerta de gravidade alta é opcional por usuário, conforme preferência de perfil.
- Toda solicitação pertence a um único tenant.

**Cenário Alternativo I – Encaminhar resgate para triagem como ocorrência**

| Ações do Ator | Ações do Sistema |
|---|---|
| Identifica que o resgate está relacionado a maus-tratos | Permite vincular a solicitação a uma ocorrência existente ou criar uma nova (ligação com UC01) |

**Cenário de Exceção I – Gravidade não informada**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta salvar sem selecionar a gravidade | Bloqueia o registro e solicita a informação, pois ela decide se há alerta imediato |

**Cenário de Exceção II – Nenhum usuário habilitado a receber alerta de gravidade alta**

| Ações do Ator | Ações do Sistema |
|---|---|
| — | Ao tentar notificar sobre um resgate de gravidade alta, não encontra usuários com a preferência ativada; registra o resgate como pendente de alerta e exibe aviso no painel inicial do coordenador |

---

## UC05 — Gerenciar Fila de Castração

| Campo | Descrição |
|---|---|
| **Identificação** | UC05 – Gerenciar Fila de Castração |
| **Resumo** | Organização da fila de solicitações de castração por ordem de chegada, com reordenação manual auditável, registro de conclusão e criação opcional do cadastro do animal. |
| **Ator Principal** | Veterinário |
| **Atores Secundários** | Coordenador da ONG — não reordena nem opera a fila; é apenas notificado quando uma castração é concluída, para fins de acompanhamento |
| **Pré-condições** | Usuário autenticado com permissão no módulo Castração. |
| **Pós-condições** | Fila atualizada; ordem registrada; auditoria da reordenação, se houver; opcionalmente, novo cadastro de animal criado; Coordenador notificado da conclusão. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Adiciona uma solicitação de castração à fila | Insere a solicitação ao final da fila, em ordem de chegada — FIFO |
| Reordena manualmente a fila, quando necessário | Atualiza a posição da solicitação e grava o evento no log de auditoria |
| Registra a conclusão de uma castração | Marca a solicitação como concluída e notifica o Coordenador da ONG (ator secundário) sobre a conclusão |
| Solicita, opcionalmente, a criação do cadastro do animal | Cria o cadastro do animal sem exigir microchip |

**Regras de Negócio, Restrições e Validações**
- A ordem padrão da fila é FIFO (ordem de chegada).
- Toda reordenação manual precisa ficar auditável.
- O Coordenador da ONG não reordena nem opera a fila diretamente; seu envolvimento se limita a receber a notificação de conclusão, para fins de acompanhamento operacional.

**Cenário Alternativo I – Cancelamento de solicitação na fila**

| Ações do Ator | Ações do Sistema |
|---|---|
| Cancela uma solicitação | Remove a solicitação da fila e registra o motivo do cancelamento |

**Cenário de Exceção I – Tentativa de reordenar sem permissão de gestão**

| Ações do Ator | Ações do Sistema |
|---|---|
| Usuário com permissão apenas de leitura tenta reordenar a fila | Bloqueia a ação no backend (RNF02) e exibe mensagem de acesso negado |

---

## UC06 — Registrar Atendimento Veterinário

| Campo | Descrição |
|---|---|
| **Identificação** | UC06 – Registrar Atendimento Veterinário |
| **Resumo** | Registro de um atendimento clínico com seleção de serviços e insumos, cálculo automático do valor total, atualização do prontuário do animal e emissão de comprovante. |
| **Ator Principal** | Veterinário |
| **Atores Secundários** | — |
| **Pré-condições** | Usuário marcado como veterinário no sistema; catálogos de Serviços e Insumos previamente cadastrados no tenant. |
| **Pós-condições** | Atendimento registrado no prontuário do animal; valor total calculado; comprovante disponível para emissão. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Seleciona animal, solicitante e inicia o atendimento | Exibe formulário com seleção de serviços e insumos do catálogo do tenant |
| Seleciona os serviços e insumos utilizados | Calcula automaticamente o valor total com base no catálogo (RF28) |
| Preenche dados clínicos (anamnese, diagnóstico, procedimentos, peso, temperatura) | Grava o registro no prontuário cronológico do animal (RF30) |
| Confirma o atendimento | Disponibiliza a emissão do comprovante de venda para impressão; verifica se o animal já tem microchip cadastrado e, se não, notifica a equipe |

**Regras de Negócio, Restrições e Validações**
- O valor total é sempre calculado a partir do catálogo — nunca digitado manualmente.
- Cada atendimento pertence a exatamente um tenant, e os catálogos usados precisam pertencer ao mesmo tenant.

**Cenário Alternativo I – Ler nota fiscal em XML para conferência de insumos**

| Ações do Ator | Ações do Sistema |
|---|---|
| Faz upload do XML da nota fiscal do fornecedor | Lê automaticamente número, valor e data da nota e exibe para confirmação do usuário antes de salvar |

**Cenário de Exceção I – Nenhum serviço ou insumo selecionado**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta confirmar o atendimento sem selecionar ao menos um serviço | Impede a confirmação, pois não há como calcular o valor total |

**Cenário de Exceção II – Falha na leitura automática do XML**

| Ações do Ator | Ações do Sistema |
|---|---|
| Envia um arquivo XML corrompido ou fora do padrão da NF-e | Exibe mensagem de erro e libera o preenchimento manual dos dados da nota |

---

## UC07 — Identificar Animal por Microchip

| Campo | Descrição |
|---|---|
| **Identificação** | UC07 – Identificar Animal por Microchip |
| **Resumo** | Localização de um animal a partir do número do microchip, digitado ou lido por câmera com OCR, sempre com confirmação manual antes da busca. |
| **Ator Principal** | Voluntário de Campo, Veterinário ou Coordenador da ONG |
| **Atores Secundários** | — |
| **Pré-condições** | Usuário autenticado com permissão de leitura no módulo Animais. |
| **Pós-condições** | Animal localizado e ficha exibida, ou mensagem de "não encontrado". |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Aponta a câmera do celular para o microchip | Lê o microchip via OCR e devolve o número reconhecido para confirmação manual do ator |
| Confirma o número exibido | Busca o animal correspondente no cadastro do tenant atual e exibe a ficha completa |

**Regras de Negócio, Restrições e Validações**
- A leitura por OCR é sempre confirmada manualmente antes da busca — nunca é automática/silenciosa.
- A busca é restrita ao tenant do usuário logado.

**Cenário Alternativo I – Buscar por número digitado sem usar a câmera**

| Ações do Ator | Ações do Sistema |
|---|---|
| Digita o número do microchip manualmente | Realiza a busca diretamente, sem usar a leitura por câmera |

**Cenário de Exceção I – Animal não encontrado**

| Ações do Ator | Ações do Sistema |
|---|---|
| Confirma um número de microchip que não corresponde a nenhum cadastro | Exibe mensagem de "nenhum animal encontrado" e oferece a opção de cadastrar um novo animal com esse microchip |

**Cenário de Exceção II – OCR não consegue ler o chip com confiança**

| Ações do Ator | Ações do Sistema |
|---|---|
| Captura a foto do chip | Não obtém um número legível e solicita nova foto ou digitação manual |

---

## UC08 — Gerenciar Equipe da ONG

| Campo | Descrição |
|---|---|
| **Identificação** | UC08 – Gerenciar Equipe da ONG |
| **Resumo** | Convite de novos usuários com permissões granulares por módulo (ou templates de perfil), aceite do convite e desativação de usuários. |
| **Ator Principal** | Coordenador da ONG |
| **Atores Secundários** | — |
| **Pré-condições** | Coordenador autenticado com permissão de gestão no módulo Equipe. |
| **Pós-condições** | Usuário convidado, com permissões atribuídas por módulo; ou usuário desativado; log de auditoria atualizado. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Informa o e-mail do novo membro e define permissões módulo a módulo | Gera um convite com token de expiração e envia um e-mail transacional notificando o convidado |
| — | Usuário convidado acessa o link, define a senha e a conta é ativada com as permissões definidas |
| Desativa um usuário, quando necessário | Revoga o acesso imediatamente e registra a ação em auditoria |

**Regras de Negócio, Restrições e Validações**
- Permissões são granulares por módulo, com quatro níveis: nenhum, leitura, escrita, gestão.
- Templates de perfil (Administrador ONG, Agente da Prefeitura, Voluntário de Campo, Pet Shop Parceiro, Leitura Restrita) agilizam a atribuição.
- Um usuário pertence a exatamente um tenant.

**Cenário Alternativo I – Aplicar template de permissão em vez de configurar manualmente**

| Ações do Ator | Ações do Sistema |
|---|---|
| Seleciona um template de perfil pronto | Preenche automaticamente as permissões do convite, permitindo ajustes pontuais antes de enviar |

**Cenário de Exceção I – Token de convite expirado**

| Ações do Ator | Ações do Sistema |
|---|---|
| Usuário convidado tenta acessar o link após o prazo de expiração | Recusa o acesso e oferece a opção de solicitar um novo convite |

**Cenário de Exceção II – E-mail já vinculado a outro tenant**

| Ações do Ator | Ações do Sistema |
|---|---|
| Coordenador convida um e-mail que já possui conta ativa em outra ONG da plataforma | Impede a duplicidade e exibe mensagem explicando que o e-mail já está vinculado a outra organização |

---

## UC09 — Provisionar ONG na Plataforma

| Campo | Descrição |
|---|---|
| **Identificação** | UC09 – Provisionar ONG na Plataforma |
| **Resumo** | Criação de uma nova ONG (tenant) na plataforma, com dados institucionais e o primeiro usuário administrador, garantindo isolamento de dados frente às demais organizações. |
| **Ator Principal** | Administrador da Plataforma |
| **Atores Secundários** | — |
| **Pré-condições** | Administrador da plataforma autenticado com permissão de provisionamento. |
| **Pós-condições** | Nova ONG criada como tenant isolado; dados institucionais cadastrados; primeiro usuário administrador convidado. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Inicia o cadastro de uma nova ONG | Exibe formulário com razão social, CNPJ, endereço e logotipo |
| Preenche os dados institucionais e informa o e-mail do responsável | Cria o novo tenant, isolado dos demais, associa a ele os dados informados e envia um e-mail transacional convidando o responsável |
| — | O responsável convidado aceita o convite, define a senha e a conta é ativada como administradora daquele tenant |

**Regras de Negócio, Restrições e Validações**
- Cada tenant possui seus próprios dados de animais, pessoas, ocorrências etc., sem visibilidade cruzada entre ONGs.
- O CNPJ da ONG deve ser único em toda a plataforma.

**Cenário Alternativo I – Suspender temporariamente uma ONG**

| Ações do Ator | Ações do Sistema |
|---|---|
| Identifica a necessidade de suspender o acesso de uma ONG (ex.: inadimplência, encerramento de parceria) | Bloqueia o acesso de todos os usuários daquele tenant, preservando os dados |

**Cenário de Exceção I – CNPJ já cadastrado**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta cadastrar uma ONG com CNPJ já existente na plataforma | Impede o cadastro duplicado e exibe mensagem de erro |

**Cenário de Exceção II – Falha no envio do convite inicial**

| Ações do Ator | Ações do Sistema |
|---|---|
| — | Ao tentar enviar o e-mail de convite e o serviço estar indisponível, mantém a ONG criada, registra a falha e permite reenvio manual do convite |

---

## UC10 — Gerar Relatórios Operacionais

| Campo | Descrição |
|---|---|
| **Identificação** | UC10 – Gerar Relatórios Operacionais |
| **Resumo** | Consulta consolidada de indicadores operacionais (castrações, denúncias, atendimentos urgentes, atendimentos veterinários/financeiros, acompanhamento pós-adoção), com filtro por período e exportação em CSV. |
| **Ator Principal** | Coordenador da ONG |
| **Atores Secundários** | — |
| **Pré-condições** | Coordenador autenticado com permissão de leitura no módulo Relatórios; existem dados operacionais no tenant. |
| **Pós-condições** | Relatório exibido em tela e, quando solicitado, exportado em CSV. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Acessa o hub de relatórios e escolhe um tipo | Exibe os filtros de período disponíveis para aquele relatório |
| Aplica os filtros desejados | Consolida e exibe os dados agregados, restritos ao tenant do usuário |
| Solicita exportação | Gera um arquivo CSV para download |

**Regras de Negócio, Restrições e Validações**
- Todo relatório é calculado apenas com dados do tenant do usuário — nunca cruza dados entre ONGs diferentes.
- Os filtros de período seguem o mesmo padrão usado no calendário (este mês, mês passado, últimos 30 dias, personalizado).

**Cenário Alternativo I – Repetir a exportação com novos filtros**

| Ações do Ator | Ações do Sistema |
|---|---|
| Altera os filtros após uma primeira exportação | Recalcula os dados e permite nova exportação sem recarregar a tela |

**Cenário de Exceção I – Nenhum dado no período selecionado**

| Ações do Ator | Ações do Sistema |
|---|---|
| Aplica um filtro sem resultados | Exibe mensagem "nenhum dado encontrado para o período", em vez de um relatório vazio sem explicação |

---

## UC11 — Gerenciar Cadastro de Animais

| Campo | Descrição |
|---|---|
| **Identificação** | UC11 – Gerenciar Cadastro de Animais |
| **Resumo** | Manutenção do cadastro de animais do tenant: registrar, consultar, editar dados (espécie, porte, saúde, foto, status) e encerrar o cadastro quando aplicável, mantendo o histórico consistente para os demais módulos (ocorrências, resgates, adoção, atendimentos). |
| **Ator Principal** | Voluntário de Campo ou Coordenador|
| **Atores Secundários** | Veterinário — não cadastra nem edita diretamente pelo módulo Animais; apenas consulta os dados gerais do cadastro (espécie, porte, status) ao preparar um atendimento, e é informado quando esses dados são alterados por outro membro da equipe |
| **Pré-condições** | Usuário autenticado com permissão no módulo Animais. |
| **Pós-condições** | Cadastro criado, atualizado ou consultado, sempre restrito ao tenant do usuário; ação registrada no log de auditoria quando há alteração. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Seleciona "Novo animal" ou acessa a ficha de um animal existente | Exibe formulário com espécie, porte, saúde, foto e status |
| Preenche ou edita os dados e confirma | Valida os campos obrigatórios, grava o cadastro vinculado ao tenant do usuário, registra a alteração em auditoria e disponibiliza os dados atualizados para consulta do Veterinário (ator secundário) |
| Consulta a listagem de animais, com filtros | Exibe apenas os animais cadastrados no tenant ativo |

**Regras de Negócio, Restrições e Validações**
- Todo animal pertence a exatamente um tenant; nenhuma listagem, ficha ou edição alcança animal de outra ONG.
- O cadastro pode existir sem microchip (ver Cenário Alternativo I).

**Cenário Alternativo I – Cadastro sem microchip no momento**

| Ações do Ator | Ações do Sistema |
|---|---|
| Salva o cadastro sem informar o número de microchip | Permite salvar normalmente; o microchip pode ser adicionado depois |

**Cenário de Exceção I – Usuário sem permissão**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta editar um cadastro sem permissão de escrita no módulo | Nega a ação no backend e exibe mensagem de acesso negado |

---

## UC12 — Gerenciar Cadastro de Pessoas

| Campo | Descrição |
|---|---|
| **Identificação** | UC12 – Gerenciar Cadastro de Pessoas |
| **Resumo** | Manutenção do cadastro de pessoas do tenant (tutores, denunciantes, solicitantes), incluindo dados pessoais, endereço/bairro, registro de CadÚnico quando aplicável, e os papéis que a pessoa desempenha. |
| **Ator Principal** | Voluntário de Campo ou Coordenador |
| **Atores Secundários** | — |
| **Pré-condições** | Usuário autenticado com permissão no módulo Pessoas. |
| **Pós-condições** | Cadastro de pessoa criado ou atualizado, restrito ao tenant; papéis da pessoa atualizados; alerta de tutor recalculado quando aplicável. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Seleciona "Nova pessoa" ou acessa um cadastro existente | Exibe formulário com dados pessoais, CPF/RG, endereço e bairro |
| Preenche ou edita os dados e confirma | Valida unicidade de CPF/RG dentro do tenant e grava o cadastro |
| Ajusta manualmente os papéis da pessoa (tutor, denunciante, solicitante), quando necessário | Atualiza os papéis associados à pessoa |

**Regras de Negócio, Restrições e Validações**
- CPF/RG é único por tenant; a mesma pessoa pode existir, sem conflito, em ONGs diferentes.
- Uma pessoa pode acumular múltiplos papéis simultaneamente.
- O alerta de risco do tutor considera apenas o histórico de ocorrências do tenant ativo.

**Cenário Alternativo I – Papel derivado automaticamente**

| Ações do Ator | Ações do Sistema |
|---|---|
| Vincula a pessoa a uma ocorrência, denúncia ou solicitação de resgate/castração | Deriva e atribui automaticamente o papel correspondente, sem exigir edição manual |

**Cenário de Exceção I – CPF/RG já cadastrado no tenant**

| Ações do Ator | Ações do Sistema |
|---|---|
| Tenta cadastrar uma pessoa com CPF/RG já existente no mesmo tenant | Impede o cadastro duplicado e sugere o cadastro já existente |

---

## UC13 — Gerenciar Configurações da ONG

| Campo | Descrição |
|---|---|
| **Identificação** | UC13 – Gerenciar Configurações da ONG |
| **Resumo** | Administração dos parâmetros próprios do tenant: dados institucionais, identidade visual (marca), catálogos locais (bairros, tipos de ocorrência, serviços e insumos) e modelos de permissão usados nos convites. |
| **Ator Principal** | Coordenador da ONG |
| **Atores Secundários** | — |
| **Pré-condições** | Coordenador autenticado com permissão de gestão no módulo Configurações. |
| **Pós-condições** | Configuração do tenant atualizada; alteração registrada em auditoria; nenhuma outra ONG é afetada. |

**Cenário Principal**

| Ações do Ator | Ações do Sistema |
|---|---|
| Acessa a área de configurações e escolhe uma seção (dados institucionais, marca, catálogos ou modelos de permissão) | Exibe o formulário correspondente, pré-preenchido com os valores atuais do tenant |
| Ajusta os dados e confirma | Valida os campos, grava a alteração restrita ao tenant e registra em auditoria |

**Regras de Negócio, Restrições e Validações**
- Toda configuração pertence a exatamente um tenant; alterações nunca afetam outras ONGs.
- Catálogos locais (bairros, tipos de ocorrência, serviços, insumos) nascem de uma semente da plataforma no provisionamento (ver UC09) e depois evoluem de forma independente por ONG.
- A cor de marca gera automaticamente uma rampa de cores com contraste e legibilidade preservados.

**Cenário Alternativo I – ONG não personaliza a marca**

| Ações do Ator | Ações do Sistema |
|---|---|
| Não define logo, nome de exibição ou cor | Aplica o tema neutro padrão da plataforma |

**Cenário de Exceção I – Usuário sem permissão de gestão**

| Ações do Ator | Ações do Sistema |
|---|---|
| Usuário com permissão apenas de leitura tenta alterar uma configuração | Bloqueia a ação no backend e exibe mensagem de acesso negado |
