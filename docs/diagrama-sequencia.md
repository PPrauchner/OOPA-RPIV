<img width="2854" height="4156" alt="Gerenciar denúncia pública" src="https://github.com/user-attachments/assets/c45e1666-926c-4a65-b828-83833c8706d4" />
## Diagramas de Sequência

### Caso de uso
#### UC01 — Registrar ocorrência animal
Registro de uma ocorrência (categoria, gravidade, descrição, fotos) associada a um animal e/ou pessoa, de forma imutável, alimentando o histórico de risco.

**Ator Principal** Voluntário de Campo, Veterinário ou Coordenador da ONG — qualquer um pode executar

<img width="2076" height="2453" alt="Registrar Ocorrência Animal" src="https://github.com/user-attachments/assets/62c1e7d6-ffc5-4869-83b5-64e5b98a5996" />

------------------------------------------------------
#### UC02 — Gerenciar denúncia pública
Registro de uma denúncia anônima pelo público, sem login, e triagem feita pelo Coordenador da ONG, que converte a denúncia em ocorrência interna ou a arquiva.

**Ator Principal:** Coordenador da ONG (executa a triagem)

**Atores Secundários:** Denunciante anônimo (inicia o processo ao registrar a denúncia)

<img width="2854" height="4156" alt="Gerenciar denúncia pública" src="https://github.com/user-attachments/assets/b73cb082-0376-4b84-8258-79e5996ab189" />

--------------------------------------------------------
#### UC03 — Conduzir Fluxo de Adoção
valiação do tutor, aviso de compatibilidade com o bairro, upload do termo assinado e acompanhamento pós-adoção, com geração automática de ocorrência quando o tutor não responde.

**Ator Principal:** Coordenador da ONG

<img width="2233" height="3840" alt="Conduzir fluxo de adoção" src="https://github.com/user-attachments/assets/0bbe1f3a-83b8-4250-91db-3772a91c915b" />

--------------------------------------------------------
#### UC04 — Gerenciar Solicitação de Resgate
Registro de uma solicitação de resgate (atropelamento, animal preso, comportamento agressivo, ferimento, filhotes abandonados) com gravidade, disparo de alerta imediato para gravidade alta e registro do desfecho do atendimento.

**Ator Principal:** Voluntário de Campo ou Coordenador da ONG

<img width="2690" height="3388" alt="Gerenciar Solicitação de Resgate" src="https://github.com/user-attachments/assets/d4c24aec-a96f-4a78-9bea-b971985270b6" />

--------------------------------------------------------
#### UC05 — Gerenciar Fila de Castração
Organização da fila de solicitações de castração por ordem de chegada, com reordenação manual auditável, registro de conclusão e criação opcional do cadastro do animal.

**Ator Principal:** Coordenador da ONG ou Veterinário

<img width="2498" height="4554" alt="Gerenciar Fila de Castração" src="https://github.com/user-attachments/assets/4b02bc5f-6d13-4e36-95ff-f8296035fd1f" />

--------------------------------------------------------
#### UC06 — Registrar Atendimento Veterinário
Registro de um atendimento clínico com seleção de serviços e insumos, cálculo automático do valor total, atualização do prontuário do animal e emissão de comprovante.

**Ator Principal:** Veterinário

<img width="3285" height="2954" alt="Registrar Atendimento Veterinário" src="https://github.com/user-attachments/assets/e25fe182-4820-4675-bd68-2d753e080df6" />

--------------------------------------------------------
#### UC07 — Identificar Animal por Microchip
Localização de um animal a partir do número do microchip, digitado ou lido por câmera com OCR, sempre com confirmação manual antes da busca.

**Ator Principal:** Voluntário de Campo

<img width="1482" height="1856" alt="Identificar animal por microchip" src="https://github.com/user-attachments/assets/3a31b8df-ed07-4e97-9499-683fce352e8d" />
