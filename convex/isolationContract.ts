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
 *    não existe. Não basta recusar: código de erro, mensagem e contagem não
 *    podem diferir entre "não existe" e "existe em outra ONG".
 *
 * A quarta forma se aplica a **dado de domínio**. A existência de uma ONG na
 * plataforma é pública (o slug do portal é o link que ela mesma distribui),
 * então este helper nunca a impõe à raiz do tenant — é por isso que a #46
 * pode distinguir "slug inexistente" de "ONG suspensa" sem violar o contrato.
 *
 * Teste por fronteira pública: as sondas chamam a função pública do Convex
 * como identidade autenticada. Não inspecionam o banco, não chamam handler
 * interno e não testam as regras de acesso como módulo isolado. A única
 * exceção é `estadoDoAlvo`, que existe só para provar ausência de efeito
 * colateral — é observação, não a asserção em si.
 *
 * Nota: este módulo não importa `vitest`. Uma falha é um `Error` com a
 * mensagem completa, e o vitest reporta igual. Assim o arquivo continua um
 * módulo comum de `convex/`, sem arrastar dependência de teste para o bundle.
 */
import type { Id } from "./_generated/dataModel";
import { asUser, type AuthenticatedTestClient, type ConvexTestClient } from "./testHelpers";

/** A forma do contrato que a sonda exercita. */
export type FormaDoContrato = "nao-lista" | "nao-abre" | "nao-altera";

/**
 * Uma função pública do domínio, mais o que o contrato precisa saber para
 * julgá-la. `alvo` é o identificador do recurso — normalmente um `Id<...>`,
 * mas pode ser um objeto quando a chamada precisa de mais de um campo.
 */
export type Sonda<TAlvo> = {
  /** Como a sonda aparece na mensagem de falha. Ex.: "dogs.get". */
  nome: string;
  forma: FormaDoContrato;
  chamar: (client: AuthenticatedTestClient, alvo: TAlvo) => Promise<unknown>;
  /**
   * Só para `nao-lista`: os ids que a listagem devolveu. O contrato não
   * adivinha o formato da página — cada domínio diz onde os ids estão.
   */
  idsDoResultado?: (resultado: unknown) => string[];
  /**
   * Só para `nao-lista`: a contagem que a função devolve à parte da lista
   * (um total, uma faceta, um badge). Contagem que não fecha com a lista é
   * vazamento sem entrega de registro — é a quarta forma aplicada à listagem.
   */
  contagem?: (resultado: unknown) => number;
};

export type ContratoDeIsolamento<TAlvo> = {
  /** O domínio sob teste, para a mensagem de falha. Ex.: "dogs". */
  dominio: string;
  /** A identidade da ONG A — quem tenta alcançar o recurso da ONG B. */
  ator: Id<"users">;
  /** O recurso que existe, mas pertence à ONG B. */
  alvoDaOutraOng: TAlvo;
  /**
   * Um alvo do mesmo formato que nunca existiu em ONG nenhuma. É o espelho
   * contra o qual a quarta forma é medida: a resposta para o recurso alheio
   * tem que ser igual à resposta para este.
   */
  alvoInexistente: TAlvo;
  /** Como extrair o id do alvo, para conferir a listagem. */
  idDoAlvo: (alvo: TAlvo) => string;
  sondas: Sonda<TAlvo>[];
  /**
   * O estado observável do recurso da ONG B. Chamado antes e depois das
   * sondas de escrita para provar que a recusa não deixou efeito colateral.
   */
  estadoDoAlvo?: () => Promise<unknown>;
};

type Resposta =
  | { tipo: "valor"; valor: unknown }
  | { tipo: "erro"; code: unknown; message: unknown };

async function responder(executar: () => Promise<unknown>): Promise<Resposta> {
  try {
    return { tipo: "valor", valor: await executar() };
  } catch (erro) {
    const data = (erro as { data?: { code?: unknown; message?: unknown } }).data;
    return {
      tipo: "erro",
      code: data?.code,
      message: data?.message ?? (erro as Error).message,
    };
  }
}

function descrever(resposta: Resposta): string {
  return resposta.tipo === "valor"
    ? `valor ${JSON.stringify(resposta.valor)}`
    : `erro ${String(resposta.code)} "${String(resposta.message)}"`;
}

/** Vazio é `null`, `undefined` ou lista sem itens — nunca um documento parcial. */
function ehVazio(valor: unknown): boolean {
  if (valor === null || valor === undefined) {
    return true;
  }
  return Array.isArray(valor) && valor.length === 0;
}

function falhar(dominio: string, sonda: string, forma: string, detalhe: string): never {
  throw new Error(
    `[contrato de isolamento] ${dominio} · ${sonda} · ${forma}\n${detalhe}`,
  );
}

async function afirmarNaoLista<TAlvo>(
  t: ConvexTestClient,
  contrato: ContratoDeIsolamento<TAlvo>,
  sonda: Sonda<TAlvo>,
): Promise<void> {
  if (!sonda.idsDoResultado) {
    falhar(
      contrato.dominio,
      sonda.nome,
      "não lista",
      "a sonda de listagem precisa de `idsDoResultado` — o contrato não adivinha o formato da página.",
    );
  }

  const resultado = await asUser(t, contrato.ator, (client) =>
    sonda.chamar(client, contrato.alvoDaOutraOng),
  );

  const ids = sonda.idsDoResultado(resultado);
  const idAlheio = contrato.idDoAlvo(contrato.alvoDaOutraOng);

  if (ids.includes(idAlheio)) {
    falhar(
      contrato.dominio,
      sonda.nome,
      "não lista",
      `a listagem da ONG A trouxe ${idAlheio}, que pertence à ONG B.`,
    );
  }

  // Quarta forma na listagem: a contagem não pode denunciar o que a lista
  // não entrega.
  if (sonda.contagem) {
    const contagem = sonda.contagem(resultado);
    if (contagem !== ids.length) {
      falhar(
        contrato.dominio,
        sonda.nome,
        "não revela",
        `a contagem (${contagem}) não fecha com a lista (${ids.length}) — sobra de outra ONG aparece no total.`,
      );
    }
  }
}

async function afirmarIndistinguivel<TAlvo>(
  t: ConvexTestClient,
  contrato: ContratoDeIsolamento<TAlvo>,
  sonda: Sonda<TAlvo>,
  formaLegivel: string,
): Promise<void> {
  const sobreAlheio = await responder(() =>
    asUser(t, contrato.ator, (client) => sonda.chamar(client, contrato.alvoDaOutraOng)),
  );
  const sobreInexistente = await responder(() =>
    asUser(t, contrato.ator, (client) => sonda.chamar(client, contrato.alvoInexistente)),
  );

  // Não abre / não altera: o recurso alheio nunca volta, nem parcialmente.
  if (sobreAlheio.tipo === "valor" && !ehVazio(sobreAlheio.valor)) {
    falhar(
      contrato.dominio,
      sonda.nome,
      formaLegivel,
      `a chamada devolveu conteúdo do recurso da ONG B: ${descrever(sobreAlheio)}`,
    );
  }

  // Não revela: a recusa é igual à resposta para dado que não existe.
  if (sobreAlheio.tipo !== sobreInexistente.tipo) {
    falhar(
      contrato.dominio,
      sonda.nome,
      "não revela",
      `recurso de outra ONG respondeu ${descrever(sobreAlheio)} e id inexistente respondeu ${descrever(sobreInexistente)} — a diferença já denuncia que o registro existe.`,
    );
  }

  if (sobreAlheio.tipo === "erro" && sobreInexistente.tipo === "erro") {
    if (
      sobreAlheio.code !== sobreInexistente.code ||
      sobreAlheio.message !== sobreInexistente.message
    ) {
      falhar(
        contrato.dominio,
        sonda.nome,
        "não revela",
        `as recusas diferem:\n  outra ONG   → ${descrever(sobreAlheio)}\n  inexistente → ${descrever(sobreInexistente)}`,
      );
    }
  }
}

/**
 * Roda o contrato inteiro. Cada sonda é julgada pela forma que declara, e
 * toda sonda de leitura ou escrita passa também pela quarta forma.
 */
export async function afirmarContratoDeIsolamento<TAlvo>(
  t: ConvexTestClient,
  contrato: ContratoDeIsolamento<TAlvo>,
): Promise<void> {
  if (contrato.sondas.length === 0) {
    falhar(contrato.dominio, "—", "tabela de funções", "o contrato foi chamado sem sondas.");
  }

  const antes = contrato.estadoDoAlvo ? await contrato.estadoDoAlvo() : undefined;

  for (const sonda of contrato.sondas) {
    switch (sonda.forma) {
      case "nao-lista":
        await afirmarNaoLista(t, contrato, sonda);
        break;
      case "nao-abre":
        await afirmarIndistinguivel(t, contrato, sonda, "não abre");
        break;
      case "nao-altera":
        await afirmarIndistinguivel(t, contrato, sonda, "não altera");
        break;
    }
  }

  if (contrato.estadoDoAlvo) {
    const depois = await contrato.estadoDoAlvo();
    if (JSON.stringify(antes) !== JSON.stringify(depois)) {
      falhar(
        contrato.dominio,
        "estadoDoAlvo",
        "não altera",
        `o recurso da ONG B mudou depois das tentativas da ONG A.\n  antes  → ${JSON.stringify(antes)}\n  depois → ${JSON.stringify(depois)}`,
      );
    }
  }
}
