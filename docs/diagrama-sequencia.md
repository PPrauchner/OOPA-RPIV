## Diagramas de Sequência

### Caso de uso
#### UC01 — Registrar ocorrência animal
Registro de uma ocorrência (categoria, gravidade, descrição, fotos) associada a um animal e/ou pessoa, de forma imutável, alimentando o histórico de risco.

**Ator Principal** Voluntário de Campo, Veterinário ou Coordenador da ONG — qualquer um pode executar

<img width="2076" height="2453" alt="Registrar Ocorrência Animal" src="https://github.com/user-attachments/assets/62c1e7d6-ffc5-4869-83b5-64e5b98a5996" />

--------------------------------------------------------
#### UC02 — Gerenciar denúncia pública
Registro de uma denúncia anônima pelo público, sem login, e triagem feita pelo Coordenador da ONG, que converte a denúncia em ocorrência interna ou a arquiva.

**Ator Principal:** Coordenador da ONG (executa a triagem)

**Atores Secundários:** Denunciante anônimo (inicia o processo ao registrar a denúncia)

<img width="2854" height="4156" alt="Gerenciar denúncia pública" src="https://github.com/user-attachments/assets/00c2b289-25de-4cec-8b69-09e1fe455d19" />

--------------------------------------------------------
#### UC03 — Conduzir Fluxo de Adoção
valiação do tutor, aviso de compatibilidade com o bairro, upload do termo assinado e acompanhamento pós-adoção, com geração automática de ocorrência quando o tutor não responde.

**Ator Principal:** Coordenador da ONG

<img width="2233" height="3840" alt="Conduzir fluxo de adoção" src="https://github.com/user-attachments/assets/a4838545-26fa-407b-897f-4a500ecac58e" />

#### UC04 — Gerenciar resgate
Registro de uma solicitação de resgate (atropelamento, animal preso, comportamento agressivo, ferimento, filhotes abandonados) com gravidade, disparo de alerta imediato para gravidade alta e registro do desfecho do atendimento.

**Ator Principal:** Voluntário de Campo ou Coordenador da ONG

imagem

#### UC05 — Fila de castração
Organização da fila de solicitações de castração por ordem de chegada, com reordenação manual auditável, registro de conclusão e criação opcional do cadastro do animal.

**Ator Principal:** Coordenador da ONG ou Veterinário

imagem

#### UC06 — Atendimento veterinário
#### UC07 — Identificar microchip
#### UC08 — Gerenciar equipe
#### UC09 — Provisionar ONG
UC10 — Relatórios operacionais
