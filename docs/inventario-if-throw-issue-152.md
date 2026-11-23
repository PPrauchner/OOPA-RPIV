# Inventário de if/throw — Adoções e Acompanhamentos Pós-Adoção (Issue #152)

Inventário realizado para o passo 1 da issue #152 (Fatia 3: Adoção e acompanhamento pós-adoção).

---

## 1. Módulo `convex/adoptions.ts` (18 if/throw)

### `evaluatePerson`
1. `!hasPermission(actor.permissions, "dogs.read")` → `throw forbidden()`
   - **Destino:** Controller (permissão de acesso).
2. `!hasPermission(actor.permissions, "people.read")` → `throw forbidden()`
   - **Destino:** Controller (permissão de acesso).
3. `!dog || dog.organization_id !== organizationId` → `throw notFound("Cão")`
   - **Destino:** Controller / Lookup (escopo e existência).
4. `!person || person.organization_id !== organizationId` → `throw notFound("Pessoa")`
   - **Destino:** Controller / Lookup (escopo e existência).

### `create`
5. `!dog` → `throw notFound("Cão")`
   - **Destino:** `AdoptionValidator` / Lookup.
6. `dog.organization_id !== organizationId` → `throw forbidden()`
   - **Destino:** Controller / `AdoptionValidator` (isolamento de organização).
7. `dog.status_atual !== "na_ong"` → `throw validationError("Animal não está disponível para adoção.")`
   - **Destino:** `AdoptionValidator` (regra de contexto: animal disponível).
8. `!person` → `throw notFound("Pessoa")`
   - **Destino:** `AdoptionValidator` / Lookup.
9. `person.organization_id !== organizationId` → `throw forbidden()`
   - **Destino:** Controller / `AdoptionValidator` (isolamento de organização).
10. `!responsavel || !(await isActiveOrganizationMember(...))` → `throw validationError("Responsavel ONG inválido.")`
    - **Destino:** `AdoptionValidator` (regra de vínculo efetivo com a ONG).
11. `args.termo_adocao_storage_id` (validação de PDF até 8 MB) → `throw validationError(...)`
    - **Destino:** `AdoptionValidator` (validação do arquivo anexado).
12. Confirmações e dados obrigatórios (`validateAdoptionPayload`):
    - `data_adocao <= 0` → `throw validationError("Data de adoção inválida.")`
    - `!numero_termo_adocao.trim()` → `throw validationError("Número do termo de adoção obrigatório.")`
    - `!condicoes_adocao.trim()` → `throw validationError("Condições de adoção obrigatórias.")`
    - `!confirmou_documentos` → `throw validationError("Confirme a entrega dos documentos.")`
    - `!confirmou_orientacoes` → `throw validationError("Confirme as orientacoes ao tutor.")`
    - **Destino:** `AdoptionValidator` / Entidade / Objeto de Valor.

### `returnToOng`
13. `!dog` → `throw notFound("Cão")`
    - **Destino:** `AdoptionValidator` / Lookup.
14. `!dog.pessoa_atual_id` → `throw validationError("Cão não possui tutor atual para devolução.")`
    - **Destino:** `AdoptionValidator` (regra de devolução: animal com tutor).
15. `!descricao` (vazia após trim) → `throw validationError("Motivo da devolução obrigatório.")`
    - **Destino:** `AdoptionValidator` (validação de entrada).

### `transferTutor`
16. `!dog || dog.organization_id !== organizationId` → `throw notFound("Cão")`
    - **Destino:** `AdoptionValidator` / Lookup.
17. `!dog.pessoa_atual_id` → `throw validationError("Cão não possui tutor atual para transferencia.")`
    - **Destino:** `AdoptionValidator` (regra de transferência: animal com tutor).
18. `!newPerson || newPerson.organization_id !== organizationId` → `throw notFound("Pessoa")`
    - **Destino:** `AdoptionValidator` / Lookup.
19. `dog.pessoa_atual_id === args.newPersonId` → `throw validationError("O tutor de destino deve ser diferente do tutor atual.")`
    - **Destino:** `AdoptionValidator` (regra de transferência: tutor diferente).
20. `!descricao` (vazia após trim) → `throw validationError("Descrição da transferencia obrigatória.")`
    - **Destino:** `AdoptionValidator` (validação de entrada).

---

## 2. Módulo `convex/adoptionFollowups.ts`

### `get`
1. `followup.organization_id !== ctx.organizationId` → `throw notFound("Acompanhamento pós-adoção")`
   - **Destino:** Repository / Controller (filtro por tenant).

### `registerContact`
2. `!followup` → `throw notFound("Acompanhamento pós-adoção")`
   - **Destino:** `AdoptionFollowupValidator` / Repository.
3. `followup.organization_id !== organizationId` → `throw notFound("Acompanhamento pós-adoção")`
   - **Destino:** `AdoptionFollowupValidator` / Repository.
4. `followup.status !== "pendente"` → `throw validationError("Este acompanhamento já foi encerrado.")`
   - **Destino:** Entidade `AdoptionFollowup.registerContact()`.
5. `!resultado` (vazio após trim) → `throw validationError("Informe a observação do contato.")`
   - **Destino:** Entidade `AdoptionFollowup.registerContact()` / `AdoptionFollowupValidator`.

---

## 3. Módulo `convex/lib/personDogHistory.ts`

1. `vigentes.length > 1` → `throw validationError("Mais de um histórico vigente para o mesmo cão.")`
   - **Destino:** `PersonDogLinkRepository` (invariante de integridade).
2. `openHistory` com vigente existente → `throw validationError("Já existe histórico vigente para este cão.")`
   - **Destino:** `PersonDogLinkRepository` / Entidade.
3. Tentativa de encerrar vínculo já encerrado:
   - **Destino:** Entidade `PersonDogLink.close(data)` recusa encerrar o que já está encerrado.
