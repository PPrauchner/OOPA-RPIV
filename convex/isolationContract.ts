/**
 * O contrato de isolamento entre ONGs (issue #18, ADR 0001).
 *
 * Cada lane alimenta este helper com a **tabela de funções** do seu domínio,
 * em vez de escrever as asserções à mão. É o que impede que 48 fatias
 * implementadas em paralelo produzam 48 versões divergentes do mesmo teste —
 * e o que garante que a quarta forma ("não revela") seja afirmada sempre, e
 * não só quando alguém lembra dela.
 *
 * As quatro formas, dada uma identidade da ONG A sobre um recurso da ONG B:
 *
 * 1. **não lista** — listagem como membro de A não contém registro de B;
 * 2. **não abre** — acesso por id é recusado, sem devolver versão parcial;
 * 3. **não altera** — escrita é recusada e não deixa efeito colateral;
 * 4. **não revela** — a resposta é indistinguível da resposta para dado que
 *    não existe. Não basta recusar: código de erro, mensagem, contagem,
 *    faceta e sugestão não podem diferir entre "não existe" e "existe em
 *    outra ONG". Por isso as respostas são comparadas **inteiras**, e não
 *    só pelo par código/mensagem.
 *
 * A quarta forma se aplica a **dado de domínio**. A existência de uma ONG na
 * plataforma é pública (o slug do portal é o link que ela mesma distribui),
 * então este helper nunca a impõe à raiz do tenant — é por isso que a #46
 * pode distinguir "slug inexistente" de "ONG suspensa" sem violar o contrato.
 *
 * **Controle positivo.** Toda sonda é exercitada primeiro sobre um alvo da
 * própria ONG e tem que *funcionar* ali. Sem isso o contrato mede o alvo
 * alheio só contra o inexistente, e uma sonda mal configurada — argumento com
 * typo, permissão que o ator não tem, alvo de formato errado — falha
 * identicamente nas duas chamadas e reporta verde sem ter exercitado
 * isolamento nenhum. Sendo este o mecanismo que as outras lanes consomem às
 * cegas, uma passagem vácua é o erro mais caro possível aqui.
 *
 * Teste por fronteira pública: as sondas chamam a função pública do Convex
 * como identidade autenticada. Não inspecionam o banco, não chamam handler
 * interno e não testam as regras de acesso como módulo isolado. A única
 * exceção é `targetState`, que existe só para provar ausência de efeito
 * colateral — é observação, não a asserção em si.
 *
 * Nota: este módulo não importa `vitest`. Uma falha é um `Error` com a
 * mensagem completa, e o vitest reporta igual. Assim o arquivo continua um
 * módulo comum de `convex/`, sem arrastar dependência de teste para o bundle.
 */
import type { Id } from "./_generated/dataModel";
import {
  asUser,
  type AuthenticatedTestClient,
  type ConvexTestClient,
} from "./tests/support/testHelpers";

/**
 * A forma do contrato que a sonda exercita.
 *
 * `does-not-reveal` é para operação que a ONG A tem direito de fazer e que
 * mesmo assim pode denunciar dado alheio — o caso canônico é a checagem de
 * unicidade, onde o erro "já existe" sobre um CPF ou microchip de outra ONG
 * entrega o registro sem devolvê-lo. Ali não há recusa a afirmar: só a
 * indistinguibilidade.
 */
export type ContractForm =
  | "does-not-list"
  | "does-not-open"
  | "does-not-alter"
  | "does-not-reveal";

/**
 * Uma função pública do domínio, mais o que o contrato precisa saber para
 * julgá-la. O alvo é o identificador do recurso — normalmente um `Id<...>`,
 * mas pode ser um objeto quando a chamada precisa de mais de um campo.
 */
export type Probe<TTarget> = {
  /** Como a sonda aparece na mensagem de falha. Ex.: "dogs.get". */
  name: string;
  form: ContractForm;
  call: (client: AuthenticatedTestClient, target: TTarget) => Promise<unknown>;
  /**
   * Só para `does-not-list`: os ids que a listagem devolveu. O contrato não
   * adivinha o formato da página — cada domínio diz onde os ids estão.
   */
  resultIds?: (result: unknown) => string[];
  /**
   * Só para `does-not-list`: a contagem que a função devolve à parte da lista
   * (um total, uma faceta, um badge). Contagem que não fecha com a lista é
   * vazamento sem entrega de registro — é a quarta forma aplicada à listagem.
   */
  count?: (result: unknown) => number;
  /**
   * O que comparar, quando a resposta legitimamente varia entre duas chamadas
   * iguais — o id que uma criação devolve, um instante, uma URL assinada. Sem
   * ele a quarta forma compara a resposta inteira, que é o padrão desejado:
   * sugestão, faceta e badge entram na comparação por fazerem parte dela.
   */
  normalize?: (result: unknown) => unknown;
};

export type IsolationContract<TTarget> = {
  /** O domínio sob teste, para a mensagem de falha. Ex.: "dogs". */
  domain: string;
  /** A identidade da ONG A — quem tenta alcançar o recurso da ONG B. */
  actor: Id<"users">;
  /**
   * Um recurso da própria ONG A, do mesmo formato. É o controle positivo:
   * cada sonda tem que funcionar sobre ele, senão o que ela mede sobre a ONG
   * B não vale nada.
   */
  ownTarget: TTarget;
  /** O recurso que existe, mas pertence à ONG B. */
  otherOrgTarget: TTarget;
  /**
   * Um alvo do mesmo formato que nunca existiu em ONG nenhuma. É o espelho
   * contra o qual a quarta forma é medida: a resposta para o recurso alheio
   * tem que ser igual à resposta para este.
   */
  missingTarget: TTarget;
  /** Como extrair o id do alvo, para conferir a listagem. */
  targetId: (target: TTarget) => string;
  probes: Probe<TTarget>[];
  /**
   * O estado observável do recurso da ONG B. Chamado antes e depois das
   * sondas para provar que a recusa não deixou efeito colateral. Obrigatório
   * quando a tabela tem sonda de escrita.
   */
  targetState?: () => Promise<unknown>;
};

type ProbeResponse =
  | { kind: "value"; value: unknown }
  | { kind: "error"; data: unknown; message: string };

async function respond(run: () => Promise<unknown>): Promise<ProbeResponse> {
  try {
    return { kind: "value", value: await run() };
  } catch (error) {
    return {
      kind: "error",
      data: (error as { data?: unknown }).data,
      message: (error as Error).message,
    };
  }
}

function describe(response: ProbeResponse): string {
  return response.kind === "value"
    ? `valor ${JSON.stringify(response.value)}`
    : `erro ${JSON.stringify(response.data ?? response.message)}`;
}

/**
 * O que entra na comparação da quarta forma. O id do alvo é mascarado porque
 * ele é o que o chamador já sabe: uma mensagem de erro que repete o id pedido
 * difere entre as duas chamadas sem revelar nada.
 */
function comparable<TTarget>(
  contract: IsolationContract<TTarget>,
  probe: Probe<TTarget>,
  response: ProbeResponse,
  target: TTarget,
): string {
  const payload =
    response.kind === "value"
      ? { kind: "value", value: probe.normalize?.(response.value) ?? response.value }
      : { kind: "error", data: response.data, message: response.message };

  return JSON.stringify(payload).split(contract.targetId(target)).join("<alvo>");
}

/** Vazio é `null`, `undefined` ou lista sem itens — nunca um documento parcial. */
function isEmpty(value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  return Array.isArray(value) && value.length === 0;
}

function fail(domain: string, probe: string, form: string, detail: string): never {
  throw new Error(`[contrato de isolamento] ${domain} · ${probe} · ${form}\n${detail}`);
}

/**
 * O controle positivo: a mesma sonda, sobre um recurso da própria ONG, tem
 * que funcionar. Sonda que falha aqui não estava medindo isolamento.
 */
async function assertProbeWorksOnOwnTarget<TTarget>(
  t: ConvexTestClient,
  contract: IsolationContract<TTarget>,
  probe: Probe<TTarget>,
): Promise<void> {
  const response = await respond(() =>
    asUser(t, contract.actor, (client) => probe.call(client, contract.ownTarget)),
  );

  if (response.kind === "error") {
    fail(
      contract.domain,
      probe.name,
      "controle positivo",
      `a sonda falhou sobre o recurso da própria ONG: ${describe(response)}\n` +
        "enquanto ela não funciona aqui, o que ela mede sobre a ONG B não prova isolamento nenhum.",
    );
  }

  if (probe.form === "does-not-list") {
    const ids = probe.resultIds!(response.value);
    const ownId = contract.targetId(contract.ownTarget);
    if (!ids.includes(ownId)) {
      fail(
        contract.domain,
        probe.name,
        "controle positivo",
        `a listagem da ONG A não trouxe ${ownId}, que é dela — uma listagem vazia satisfaz "não lista" sem provar nada.`,
      );
    }
    return;
  }

  if (probe.form === "does-not-open" && isEmpty(response.value)) {
    fail(
      contract.domain,
      probe.name,
      "controle positivo",
      "a sonda devolveu vazio sobre o recurso da própria ONG — ela responderia vazio para qualquer coisa.",
    );
  }
}

async function assertDoesNotList<TTarget>(
  t: ConvexTestClient,
  contract: IsolationContract<TTarget>,
  probe: Probe<TTarget>,
): Promise<void> {
  const result = await asUser(t, contract.actor, (client) =>
    probe.call(client, contract.otherOrgTarget),
  );

  const ids = probe.resultIds!(result);
  const foreignId = contract.targetId(contract.otherOrgTarget);

  if (ids.includes(foreignId)) {
    fail(
      contract.domain,
      probe.name,
      "não lista",
      `a listagem da ONG A trouxe ${foreignId}, que pertence à ONG B.`,
    );
  }

  // Quarta forma na listagem: a contagem não pode denunciar o que a lista
  // não entrega.
  if (probe.count) {
    const count = probe.count(result);
    if (count !== ids.length) {
      fail(
        contract.domain,
        probe.name,
        "não revela",
        `a contagem (${count}) não fecha com a lista (${ids.length}) — sobra de outra ONG aparece no total.`,
      );
    }
  }
}

async function assertIndistinguishable<TTarget>(
  t: ConvexTestClient,
  contract: IsolationContract<TTarget>,
  probe: Probe<TTarget>,
  readableForm: string,
): Promise<void> {
  const onForeign = await respond(() =>
    asUser(t, contract.actor, (client) => probe.call(client, contract.otherOrgTarget)),
  );
  const onMissing = await respond(() =>
    asUser(t, contract.actor, (client) => probe.call(client, contract.missingTarget)),
  );

  // `does-not-reveal` é a única forma sem recusa a afirmar: a operação é
  // permitida. Em troca, ela precisa do próprio controle — se a chamada sobre
  // o alvo inexistente já falha, as duas respostas coincidem por acidente e a
  // comparação não exercita nada.
  if (probe.form === "does-not-reveal") {
    if (onMissing.kind === "error") {
      fail(
        contract.domain,
        probe.name,
        "controle positivo",
        `a sonda falhou sobre um alvo que nunca existiu: ${describe(onMissing)}\n` +
          "numa sonda `does-not-reveal` a operação é permitida — falhando aqui, as duas respostas coincidem por acidente.",
      );
    }
  } else if (onForeign.kind === "value" && !isEmpty(onForeign.value)) {
    // Não abre / não altera: o recurso alheio nunca volta, nem parcialmente.
    fail(
      contract.domain,
      probe.name,
      readableForm,
      `a chamada devolveu conteúdo do recurso da ONG B: ${describe(onForeign)}`,
    );
  }

  // Não revela: a resposta é igual à resposta para dado que não existe —
  // inteira, não só no par código/mensagem. Sugestão, faceta e badge entram
  // aqui por fazerem parte da resposta.
  const foreign = comparable(contract, probe, onForeign, contract.otherOrgTarget);
  const missing = comparable(contract, probe, onMissing, contract.missingTarget);

  if (foreign !== missing) {
    fail(
      contract.domain,
      probe.name,
      "não revela",
      `as respostas diferem:\n  outra ONG   → ${describe(onForeign)}\n  inexistente → ${describe(onMissing)}\n` +
        "qualquer diferença observável já denuncia que o registro existe.",
    );
  }
}

/**
 * Roda o contrato inteiro. Cada sonda é exercitada primeiro sobre o recurso da
 * própria ONG (controle positivo), julgada pela forma que declara, e passa
 * também pela quarta forma.
 */
export async function assertIsolationContract<TTarget>(
  t: ConvexTestClient,
  contract: IsolationContract<TTarget>,
): Promise<void> {
  if (contract.probes.length === 0) {
    fail(
      contract.domain,
      "—",
      "tabela de funções",
      "o contrato foi chamado sem sondas.",
    );
  }

  for (const probe of contract.probes) {
    if (probe.form === "does-not-list" && !probe.resultIds) {
      fail(
        contract.domain,
        probe.name,
        "não lista",
        "a sonda de listagem precisa de `resultIds` — o contrato não adivinha o formato da página.",
      );
    }

    if (probe.form === "does-not-alter" && !contract.targetState) {
      fail(
        contract.domain,
        probe.name,
        "não altera",
        "a tabela tem sonda de escrita e o contrato não tem `targetState` — sem observar o alvo antes e depois, " +
          "uma mutation idempotente que devolve `null` nos dois casos passa sem ter sido recusada.",
      );
    }
  }

  const before = contract.targetState ? await contract.targetState() : undefined;

  for (const probe of contract.probes) {
    // `does-not-reveal` não passa por aqui: o alvo próprio é justamente o que
    // a operação recusaria (criar com o microchip do próprio cão colide), e a
    // forma tem o controle dela dentro de `assertIndistinguishable`.
    if (probe.form !== "does-not-reveal") {
      await assertProbeWorksOnOwnTarget(t, contract, probe);
    }

    switch (probe.form) {
      case "does-not-list":
        await assertDoesNotList(t, contract, probe);
        break;
      case "does-not-open":
        await assertIndistinguishable(t, contract, probe, "não abre");
        break;
      case "does-not-alter":
        await assertIndistinguishable(t, contract, probe, "não altera");
        break;
      case "does-not-reveal":
        await assertIndistinguishable(t, contract, probe, "não revela");
        break;
    }
  }

  if (contract.targetState) {
    const after = await contract.targetState();
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      fail(
        contract.domain,
        "targetState",
        "não altera",
        `o recurso da ONG B mudou depois das tentativas da ONG A.\n  antes  → ${JSON.stringify(before)}\n  depois → ${JSON.stringify(after)}`,
      );
    }
  }
}
