import type { Id } from "../../_generated/dataModel";
import { Microchip } from "../valueObjects/Microchip";

export type DogStatus =
  | "na_ong"
  | "adotado"
  | "desaparecido"
  | "falecido"
  | "transferido"
  | "comunitario";

export type DogSpecies = "cao" | "gato";
export type DogSex = "macho" | "femea";
export type DogSize = "pequeno" | "medio" | "grande";

export type DogProps = {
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
};

export type DogDocument = {
  nome: string;
  especie?: DogSpecies;
  sexo: DogSex;
  porte: DogSize;
  status_atual: DogStatus;
  microchip?: string;
  data_nascimento_aproximada?: number;
  raca_aparente?: string;
  cor_pelagem?: string;
  caracteristicas_visuais?: string;
  caracteristicas_comportamentais?: string;
  condicoes_saude?: string;
  castrado: boolean;
  vacinas_em_dia: boolean;
  foto_perfil_storage_id?: Id<"_storage">;
  pessoa_atual_id?: Id<"people">;
  observacoes?: string;
};

export type StatusTransitionResult = {
  changed: boolean;
  previousStatus: DogStatus;
  currentStatus: DogStatus;
};

/**
 * Entidade de Domínio Dog (Animal).
 * Encapsula as regras de ciclo de vida e operações do animal.
 */
export class Dog {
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

  public constructor(props: DogProps) {
    this._nome = props.nome.trim();
    this._especie = props.especie;
    this._sexo = props.sexo;
    this._porte = props.porte;
    this._statusAtual = props.statusAtual ?? "na_ong";
    this._microchip = props.microchip;
    this._dataNascimentoAproximada = props.dataNascimentoAproximada;
    this._racaAparente = props.racaAparente?.trim() || undefined;
    this._corPelagem = props.corPelagem?.trim() || undefined;
    this._caracteristicasVisuais = props.caracteristicasVisuais?.trim() || undefined;
    this._caracteristicasComportamentais =
      props.caracteristicasComportamentais?.trim() || undefined;
    this._condicoesSaude = props.condicoesSaude?.trim() || undefined;
    this._castrado = props.castrado;
    this._vacinasEmDia = props.vacinasEmDia;
    this._fotoPerfilStorageId = props.fotoPerfilStorageId;
    this._pessoaAtualId = props.pessoaAtualId;
    this._observacoes = props.observacoes?.trim() || undefined;
  }

  public static fromDocument(doc: Partial<DogDocument> & { nome: string; sexo: DogSex; porte: DogSize; castrado: boolean; vacinas_em_dia: boolean }): Dog {
    return new Dog({
      nome: doc.nome,
      especie: doc.especie,
      sexo: doc.sexo,
      porte: doc.porte,
      statusAtual: doc.status_atual,
      microchip: doc.microchip ? Microchip.create(doc.microchip) : undefined,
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
    });
  }

  public toDocument(): DogDocument {
    return {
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
    };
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
    return {
      changed: true,
      previousStatus: previous,
      currentStatus: newStatus,
    };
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
