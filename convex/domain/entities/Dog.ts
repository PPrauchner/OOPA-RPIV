import type { Doc, Id } from "../../_generated/dataModel";
import { validationError } from "../../errors";
import { Microchip } from "../valueObjects/Microchip";
import { Custody } from "./Custody";

type SystemField = "_id" | "_creationTime";
type ControlField =
  | "organization_id"
  | "criado_em"
  | "criado_por"
  | "atualizado_em"
  | "atualizado_por";

/** Campos da tabela `dogs` que a entidade guarda. O compilador acusa campo novo no schema. */
export type DogDocument = Omit<Doc<"dogs">, SystemField | ControlField>;

/** O documento como sai do banco: os campos de domínio e, se já gravado, o `_id`. */
export type StoredDogDocument = DogDocument & { _id?: Id<"dogs"> };

export type DogStatus = DogDocument["status_atual"];
export type DogSpecies = NonNullable<DogDocument["especie"]>;
export type DogSex = DogDocument["sexo"];
export type DogSize = DogDocument["porte"];

/** O que a tela informa ao cadastrar: a situação começa em `na_ong` se vier vazia. */
export type DogInput = Omit<DogDocument, "status_atual"> & {
  status_atual?: DogStatus;
};

/** O que a tela informa ao editar. Campo opcional que não vem mantém o valor atual. */
export type DogProfileChanges = Pick<
  DogDocument,
  "nome" | "especie" | "sexo" | "porte" | "castrado" | "vacinas_em_dia"
> &
  Partial<
    Pick<
      DogDocument,
      | "data_nascimento_aproximada"
      | "raca_aparente"
      | "cor_pelagem"
      | "caracteristicas_visuais"
      | "caracteristicas_comportamentais"
      | "condicoes_saude"
      | "foto_perfil_storage_id"
      | "observacoes"
    >
  >;

export type DogProps = {
  id?: Id<"dogs">;
  nome: string;
  especie?: DogSpecies;
  sexo: DogSex;
  porte: DogSize;
  statusAtual?: DogStatus;
  microchip?: Microchip;
  dataNascimentoAproximada?: number;
  racaAparente?: string;
  corPelagem?: string;
  caracteristicasVisuais?: string;
  caracteristicasComportamentais?: string;
  condicoesSaude?: string;
  castrado: boolean;
  vacinasEmDia: boolean;
  fotoPerfilStorageId?: Id<"_storage">;
  pessoaAtualId?: Id<"people">;
  observacoes?: string;
  vigenteCustody?: Custody;
};

export type DogChanges = {
  dog: boolean;
  custody: boolean;
};

export type StatusTransitionResult = {
  changed: boolean;
  previousStatus: DogStatus;
  currentStatus: DogStatus;
};

function clean(value: string | undefined): string | undefined {
  return value?.trim() || undefined;
}

/**
 * Entidade de Domínio Dog (Animal).
 * Encapsula as regras de ciclo de vida e operações do animal.
 */
export class Dog {
  /** Vazio até o primeiro `save`: a identidade é dada pelo banco. */
  private readonly _id: Id<"dogs"> | undefined;
  private _nome: string;
  private _especie?: DogSpecies;
  private _sexo: DogSex;
  private _porte: DogSize;
  private _statusAtual: DogStatus;
  private _microchip?: Microchip;
  private _dataNascimentoAproximada?: number;
  private _racaAparente?: string;
  private _corPelagem?: string;
  private _caracteristicasVisuais?: string;
  private _caracteristicasComportamentais?: string;
  private _condicoesSaude?: string;
  private _castrado: boolean;
  private _vacinasEmDia: boolean;
  private _fotoPerfilStorageId?: Id<"_storage">;
  private _pessoaAtualId?: Id<"people">;
  private _observacoes?: string;
  private _vigenteCustody?: Custody;
  private _closedCustody?: Custody;
  private _openedCustody?: Custody;
  private readonly _changes: DogChanges = { dog: false, custody: false };

  public constructor(props: DogProps) {
    this._id = props.id;
    this._nome = props.nome.trim();
    this._especie = props.especie;
    this._sexo = props.sexo;
    this._porte = props.porte;
    this._statusAtual = props.statusAtual ?? "na_ong";
    this._microchip = props.microchip;
    this._dataNascimentoAproximada = props.dataNascimentoAproximada;
    this._racaAparente = clean(props.racaAparente);
    this._corPelagem = clean(props.corPelagem);
    this._caracteristicasVisuais = clean(props.caracteristicasVisuais);
    this._caracteristicasComportamentais = clean(props.caracteristicasComportamentais);
    this._condicoesSaude = clean(props.condicoesSaude);
    this._castrado = props.castrado;
    this._vacinasEmDia = props.vacinasEmDia;
    this._fotoPerfilStorageId = props.fotoPerfilStorageId;
    this._pessoaAtualId = props.pessoaAtualId;
    this._observacoes = clean(props.observacoes);

    if (props.vigenteCustody) {
      if (!props.vigenteCustody.isVigente()) {
        throw validationError("Apenas uma guarda vigente pode ser carregada no cão.");
      }
      if (this._pessoaAtualId && this._pessoaAtualId !== props.vigenteCustody.pessoaId) {
        throw validationError("O guardião do cão deve ser a pessoa da guarda vigente.");
      }
      this._pessoaAtualId = props.vigenteCustody.pessoaId;
      this._vigenteCustody = props.vigenteCustody;
    }
  }

  /**
   * Cria um animal novo, conferindo presença e formato na ordem de sempre:
   * nome, foto de perfil (só no cadastro pela tela) e microchip.
   * Quem cadastra pela tela exige a foto; a castração cria o animal sem ela.
   */
  public static create(
    input: DogInput,
    options: { requireProfilePhoto?: boolean } = {},
  ): Dog {
    if (!input.nome || !input.nome.trim()) {
      throw validationError("Nome obrigatório.");
    }
    if (options.requireProfilePhoto && !input.foto_perfil_storage_id) {
      throw validationError("Foto de perfil obrigatória.");
    }

    return new Dog({
      nome: input.nome,
      especie: input.especie,
      sexo: input.sexo,
      porte: input.porte,
      statusAtual: input.status_atual,
      microchip: input.microchip ? Microchip.create(input.microchip) : undefined,
      dataNascimentoAproximada: input.data_nascimento_aproximada,
      racaAparente: input.raca_aparente,
      corPelagem: input.cor_pelagem,
      caracteristicasVisuais: input.caracteristicas_visuais,
      caracteristicasComportamentais: input.caracteristicas_comportamentais,
      condicoesSaude: input.condicoes_saude,
      castrado: input.castrado,
      vacinasEmDia: input.vacinas_em_dia,
      fotoPerfilStorageId: input.foto_perfil_storage_id,
      pessoaAtualId: input.pessoa_atual_id,
      observacoes: input.observacoes,
    });
  }

  /** Reidrata o que está no banco, sem conferir o formato de novo. */
  public static fromDocument(doc: StoredDogDocument, vigenteCustody?: Custody): Dog {
    return new Dog({
      id: doc._id,
      nome: doc.nome,
      especie: doc.especie,
      sexo: doc.sexo,
      porte: doc.porte,
      statusAtual: doc.status_atual,
      microchip: doc.microchip ? Microchip.fromPersisted(doc.microchip) : undefined,
      dataNascimentoAproximada: doc.data_nascimento_aproximada,
      racaAparente: doc.raca_aparente,
      corPelagem: doc.cor_pelagem,
      caracteristicasVisuais: doc.caracteristicas_visuais,
      caracteristicasComportamentais: doc.caracteristicas_comportamentais,
      condicoesSaude: doc.condicoes_saude,
      castrado: doc.castrado,
      vacinasEmDia: doc.vacinas_em_dia,
      fotoPerfilStorageId: doc.foto_perfil_storage_id,
      pessoaAtualId: doc.pessoa_atual_id,
      observacoes: doc.observacoes,
      vigenteCustody,
    });
  }

  public toDocument(): DogDocument {
    const document = {
      nome: this._nome,
      especie: this._especie,
      sexo: this._sexo,
      porte: this._porte,
      status_atual: this._statusAtual,
      microchip: this._microchip?.value,
      data_nascimento_aproximada: this._dataNascimentoAproximada,
      raca_aparente: this._racaAparente,
      cor_pelagem: this._corPelagem,
      caracteristicas_visuais: this._caracteristicasVisuais,
      caracteristicas_comportamentais: this._caracteristicasComportamentais,
      condicoes_saude: this._condicoesSaude,
      castrado: this._castrado,
      vacinas_em_dia: this._vacinasEmDia,
      foto_perfil_storage_id: this._fotoPerfilStorageId,
      pessoa_atual_id: this._pessoaAtualId,
      observacoes: this._observacoes,
    } satisfies Record<keyof DogDocument, unknown>;
    return document;
  }

  /**
   * Edição da ficha. O nome continua obrigatório; o microchip, a situação e a
   * pessoa atual não mudam por aqui. Campo opcional que não vem mantém o atual.
   */
  public updateProfile(changes: DogProfileChanges): void {
    if (!changes.nome || !changes.nome.trim()) {
      throw validationError("Nome obrigatório.");
    }

    this._nome = changes.nome.trim();
    this._especie = changes.especie;
    this._sexo = changes.sexo;
    this._porte = changes.porte;
    this._castrado = changes.castrado;
    this._vacinasEmDia = changes.vacinas_em_dia;
    this._changes.dog = true;

    if (changes.data_nascimento_aproximada !== undefined) {
      this._dataNascimentoAproximada = changes.data_nascimento_aproximada;
    }
    if (changes.raca_aparente !== undefined) {
      this._racaAparente = clean(changes.raca_aparente);
    }
    if (changes.cor_pelagem !== undefined) {
      this._corPelagem = clean(changes.cor_pelagem);
    }
    if (changes.caracteristicas_visuais !== undefined) {
      this._caracteristicasVisuais = clean(changes.caracteristicas_visuais);
    }
    if (changes.caracteristicas_comportamentais !== undefined) {
      this._caracteristicasComportamentais = clean(changes.caracteristicas_comportamentais);
    }
    if (changes.condicoes_saude !== undefined) {
      this._condicoesSaude = clean(changes.condicoes_saude);
    }
    if (changes.foto_perfil_storage_id !== undefined) {
      this._fotoPerfilStorageId = changes.foto_perfil_storage_id;
    }
    if (changes.observacoes !== undefined) {
      this._observacoes = clean(changes.observacoes);
    }
  }

  /**
   * Transfere a guarda do animal para uma pessoa.
   * Encerra a guarda vigente anterior (se houver), abre a nova e atualiza
   * o guardião atual para a nova pessoa nesta só operação.
   */
  public transferCustody(
    pessoaId: Id<"people">,
    params: {
      em: number;
      tipo: string;
      ocorrencia?: Id<"occurrences">;
    },
  ): void {
    if (this._vigenteCustody) {
      this._vigenteCustody.close({
        em: params.em,
        tipo: params.tipo,
        ocorrencia: params.ocorrencia,
      });
      this._closedCustody = this._vigenteCustody;
    }

    const newCustody = Custody.open({
      dogId: this._id,
      pessoaId,
      inicio: params.em,
      tipoInicio: params.tipo,
      occurrenceIdInicio: params.ocorrencia,
    });

    this._vigenteCustody = newCustody;
    this._openedCustody = newCustody;
    this._pessoaAtualId = pessoaId;
    this._changes.dog = true;
    this._changes.custody = true;
  }

  /**
   * Encerra a guarda vigente sem abrir outra (ex.: devolução à ONG, óbito).
   * O guardião atual passa a ser indefinido.
   */
  public endCustody(params: {
    em: number;
    tipo: string;
    ocorrencia?: Id<"occurrences">;
  }): void {
    if (this._vigenteCustody) {
      this._vigenteCustody.close({
        em: params.em,
        tipo: params.tipo,
        ocorrencia: params.ocorrencia,
      });
      this._closedCustody = this._vigenteCustody;
      this._vigenteCustody = undefined;
      this._changes.custody = true;
    }
    this._pessoaAtualId = undefined;
    this._changes.dog = true;
  }

  /**
   * Transição de situação do animal.
   * Se a nova situação for idêntica à atual, informa que não houve mudança
   * para evitar gravação desnecessária no banco e poluição do log de auditoria.
   */
  public changeStatus(newStatus: DogStatus): StatusTransitionResult {
    const previous = this._statusAtual;
    if (previous === newStatus) {
      return {
        changed: false,
        previousStatus: previous,
        currentStatus: previous,
      };
    }

    this._statusAtual = newStatus;
    this._changes.dog = true;
    return {
      changed: true,
      previousStatus: previous,
      currentStatus: newStatus,
    };
  }

  public get vigenteCustody(): Custody | undefined {
    return this._vigenteCustody;
  }

  public get closedCustody(): Custody | undefined {
    return this._closedCustody;
  }

  public get openedCustody(): Custody | undefined {
    return this._openedCustody;
  }

  public changes(): Readonly<DogChanges> {
    return this._changes;
  }

  public get id(): Id<"dogs"> | undefined {
    return this._id;
  }

  public get nome(): string {
    return this._nome;
  }

  public get especie(): DogSpecies | undefined {
    return this._especie;
  }

  public get sexo(): DogSex {
    return this._sexo;
  }

  public get porte(): DogSize {
    return this._porte;
  }

  public get statusAtual(): DogStatus {
    return this._statusAtual;
  }

  public get microchip(): Microchip | undefined {
    return this._microchip;
  }

  public get dataNascimentoAproximada(): number | undefined {
    return this._dataNascimentoAproximada;
  }

  public get racaAparente(): string | undefined {
    return this._racaAparente;
  }

  public get corPelagem(): string | undefined {
    return this._corPelagem;
  }

  public get caracteristicasVisuais(): string | undefined {
    return this._caracteristicasVisuais;
  }

  public get caracteristicasComportamentais(): string | undefined {
    return this._caracteristicasComportamentais;
  }

  public get condicoesSaude(): string | undefined {
    return this._condicoesSaude;
  }

  public get castrado(): boolean {
    return this._castrado;
  }

  public get vacinasEmDia(): boolean {
    return this._vacinasEmDia;
  }

  public get fotoPerfilStorageId(): Id<"_storage"> | undefined {
    return this._fotoPerfilStorageId;
  }

  public get pessoaAtualId(): Id<"people"> | undefined {
    return this._pessoaAtualId;
  }

  public get observacoes(): string | undefined {
    return this._observacoes;
  }
}
