## Diagramas de Sequência

### Caso de uso
#### UC01 — Registrar Ocorrência de Animal
Registro de uma ocorrência (categoria, gravidade, descrição, fotos) associada a um animal e/ou pessoa, de forma imutável, alimentando o histórico de risco.

**Ator Principal** Voluntário de Campo, Veterinário ou Coordenador da ONG — qualquer um pode executar

<img width="1978" height="1327" alt="UC01 (4)" src="https://github.com/user-attachments/assets/d8a8c414-0c61-4040-be39-e628014fccb7" />

------------------------------------------------------
#### UC02 — Gerenciar denúncia pública
Registro de uma denúncia anônima pelo público, sem login, e triagem feita pelo Coordenador da ONG, que converte a denúncia em ocorrência interna ou a arquiva.

**Ator Principal:** Coordenador da ONG (executa a triagem)

**Atores Secundários:** Denunciante anônimo (inicia o processo ao registrar a denúncia)

![Gerenciar denúncia pública](../assets/diagrama-de-sequencia-uc02-gerenciar-denuncia-publica.png)

--------------------------------------------------------
#### UC03 — Conduzir Fluxo de Adoção
valiação do tutor, aviso de compatibilidade com o bairro, upload do termo assinado e acompanhamento pós-adoção, com geração automática de ocorrência quando o tutor não responde.

**Ator Principal:** Coordenador da ONG

![Conduzir fluxo de adoção](../assets/diagrama-de-sequencia-uc03-conduzir-fluxo-de-adocao.png)

--------------------------------------------------------
#### UC04 — Gerenciar Solicitação de Resgate
Registro de uma solicitação de resgate (atropelamento, animal preso, comportamento agressivo, ferimento, filhotes abandonados) com gravidade, disparo de alerta imediato para gravidade alta e registro do desfecho do atendimento.

**Ator Principal:** Voluntário de Campo ou Coordenador da ONG

![Gerenciar Solicitação de Resgate](../assets/diagrama-de-sequencia-uc04-gerenciar-solicitacao-de-resgate.png)

--------------------------------------------------------
#### UC05 — Gerenciar Fila de Castração
Organização da fila de solicitações de castração por ordem de chegada, com reordenação manual auditável, registro de conclusão e criação opcional do cadastro do animal.

**Ator Principal:** Coordenador da ONG ou Veterinário

![Gerenciar Fila de Castração](../assets/diagrama-de-sequencia-uc05-gerenciar-fila-de-castracao.png)

--------------------------------------------------------
#### UC06 — Registrar Atendimento Veterinário
Registro de um atendimento clínico com seleção de serviços e insumos, cálculo automático do valor total, atualização do prontuário do animal e emissão de comprovante.

**Ator Principal:** Veterinário

![Registrar Atendimento Veterinário](../assets/diagrama-de-sequencia-uc06-registrar-atendimento-veterinario.png)

--------------------------------------------------------
#### UC07 — Identificar Animal por Microchip
Localização de um animal a partir do número do microchip, digitado ou lido por câmera com OCR, sempre com confirmação manual antes da busca.

**Ator Principal:** Voluntário de Campo

![Identificar animal por microchip](../assets/diagrama-de-sequencia-uc07-identificar-animal-por-microchip.png)
