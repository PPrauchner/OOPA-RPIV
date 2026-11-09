/**
 * Os dados da demonstração do multi-tenant (issue #128), em constantes: o
 * reset (`demoSeed.ts`) recria sempre o mesmo estado, sem sorteio nenhum. As
 * datas são relativas ao momento do reset (`daysAgo`), para a demo nunca
 * parecer velha. Os porquês de cada escolha estão no log de grill
 * `docs/grills_logs/dados-demo-multi-tenant.md`, e o roteiro que estes dados
 * servem em `docs/roteiro-apresentacao-multi-tenant.md`.
 *
 * Os CPFs e CNPJs são fictícios, mas com dígito verificador válido — o
 * cadastro recusaria os outros.
 */
import type { Doc } from "./_generated/dataModel";
import {
  moduleMapToPermissions,
  SEED_PERMISSION_TEMPLATES,
  type ModulePermissionMap,
  type Permission,
} from "./permissions";

export const DEMO_SLUG_PREFIX = "demo-";
export const DEMO_EMAIL_DOMAIN = "@demo.oopa";

export type DemoVolume = "completo" | "metade" | "minimo";

export type DemoTemplateName =
  | "Administrador ONG"
  | "Agente Prefeitura"
  | "Leitura Restrita"
  | typeof DEMO_PRESENTER_PELOTAS_PROFILE.nome;

/**
 * Perfil que só existe na demo, para o vínculo do apresentador em Pelotas: o
 * Administrador ONG com Animais em leitura. Sem `dogs.create`, o botão de
 * cadastrar some (ato 3); com gestão de equipe e de configurações, Equipe,
 * Bairros e Modelos de permissão abrem em Pelotas para comparar com Bagé
 * (atos 2.4, 4.1 e 4.3). A Leitura Restrita não servia: ela nega essas telas.
 */
export const DEMO_PRESENTER_PELOTAS_PROFILE = {
  nome: "Gestão sem Animais",
  moduleMap: {
    ...SEED_PERMISSION_TEMPLATES.find((item) => item.nome === "Administrador ONG")!.moduleMap,
    dogs: "read",
  } satisfies ModulePermissionMap,
} as const;

export function demoProfilePermissions(nome: DemoTemplateName): Permission[] {
  const profile = [...SEED_PERMISSION_TEMPLATES, DEMO_PRESENTER_PELOTAS_PROFILE].find(
    (item) => item.nome === nome,
  );
  if (!profile) {
    throw new Error(`Perfil de permissão da demo inexistente: ${nome}`);
  }
  return moduleMapToPermissions(profile.moduleMap);
}

export type DemoAccount = {
  email: string;
  nome: string;
  platformAdmin?: boolean;
  veterinario?: boolean;
  /**
   * Na ordem de criação: sem ONG escolhida, a resolução cai na mais antiga.
   * Todos os vínculos nascem na mesma mutation, com o mesmo `criado_em`
   * (`Date.now()` fica congelado nela); o empate da resolução fica com o
   * primeiro do índice `by_user`, que é o primeiro inserido — por isso a ordem
   * desta lista é a que vale.
   */
  memberships: readonly {
    slug: string;
    template: DemoTemplateName;
    pendente?: boolean;
  }[];
};

export const DEMO_PLATFORM_ADMIN_EMAIL = `plataforma${DEMO_EMAIL_DOMAIN}`;
export const DEMO_PRESENTER_EMAIL = `apresentador${DEMO_EMAIL_DOMAIN}`;
export const DEMO_VETERINARIAN_EMAIL = `veterinaria${DEMO_EMAIL_DOMAIN}`;

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    email: DEMO_PLATFORM_ADMIN_EMAIL,
    nome: "Administração da Plataforma",
    platformAdmin: true,
    memberships: [],
  },
  {
    email: DEMO_PRESENTER_EMAIL,
    nome: "Apresentador da Demo",
    memberships: [
      { slug: "demo-bage", template: "Administrador ONG" },
      { slug: "demo-pelotas", template: DEMO_PRESENTER_PELOTAS_PROFILE.nome },
      { slug: "demo-riogrande", template: "Administrador ONG" },
      { slug: "demo-cangucu", template: "Administrador ONG", pendente: true },
    ],
  },
  {
    email: DEMO_VETERINARIAN_EMAIL,
    nome: "Dra. Helena Duarte",
    veterinario: true,
    memberships: [
      { slug: "demo-bage", template: "Administrador ONG" },
      { slug: "demo-pelotas", template: "Leitura Restrita" },
    ],
  },
  {
    email: `agente.prefeitura${DEMO_EMAIL_DOMAIN}`,
    nome: "Marcos Pereira",
    memberships: [
      { slug: "demo-bage", template: "Agente Prefeitura" },
      { slug: "demo-pelotas", template: "Agente Prefeitura" },
    ],
  },
  {
    email: `coordenacao.bage${DEMO_EMAIL_DOMAIN}`,
    nome: "Luciana Fagundes",
    memberships: [{ slug: "demo-bage", template: "Administrador ONG" }],
  },
  {
    email: `coordenacao.pelotas${DEMO_EMAIL_DOMAIN}`,
    nome: "Rafael Moreira",
    memberships: [{ slug: "demo-pelotas", template: "Administrador ONG" }],
  },
  {
    email: `coordenacao.santamaria${DEMO_EMAIL_DOMAIN}`,
    nome: "Patrícia Antunes",
    memberships: [{ slug: "demo-santamaria", template: "Administrador ONG" }],
  },
  {
    email: `coordenacao.cangucu${DEMO_EMAIL_DOMAIN}`,
    nome: "Gilberto Schiavon",
    memberships: [{ slug: "demo-cangucu", template: "Administrador ONG" }],
  },
];

/** Os papéis da história: cada ONG dá nome e cara própria a cada um. */
export type DogKey =
  | "adotadoRecente"
  | "adotadoAntigo"
  | "devolvido"
  | "desaparecido"
  | "falecido"
  | "rotina"
  | "castrado"
  | "resgatado"
  | "transferido"
  | "comunitario";

export type PersonKey =
  | "adotante"
  | "adotanteAntigo"
  | "devolveu"
  | "agressor"
  | "solicitante"
  | "denunciante";

export type ServiceKey = "consulta" | "vacina" | "castracao" | "hemograma" | "curativo";
export type SupplyKey = "vermifugo" | "antipulgas" | "antirrabica" | "seringa" | "gaze";

export type DemoDog = {
  key: DogKey;
  nome: string;
  especie: NonNullable<Doc<"dogs">["especie"]>;
  sexo: Doc<"dogs">["sexo"];
  porte: Doc<"dogs">["porte"];
  cor_pelagem: string;
  raca_aparente?: string;
  microchip?: string;
  castrado: boolean;
  vacinas_em_dia: boolean;
  idadeAnos: number;
};

export type DemoPerson = {
  key: PersonKey;
  nome_completo: string;
  cpf: string;
  telefone: string;
  /** Índice em `bairros` da ONG. */
  bairro: number;
  endereco_logradouro: string;
  endereco_numero: string;
};

export type DemoOrganization = {
  slug: string;
  nome: string;
  cidade: string;
  cnpj: string;
  situacao: Doc<"organizations">["situacao"];
  /** Ausente: a ONG segue a marca padrão do sistema. */
  corMarca?: string;
  /**
   * A conta que assina o que o seed registra na ONG — cadastros, ocorrências,
   * auditoria. Precisa ter vínculo aceito de Administrador ONG nela.
   */
  responsavel: string;
  volume: DemoVolume;
  bairros: readonly string[];
  servicePrices?: Readonly<Record<ServiceKey, number>>;
  supplyPrices?: Readonly<Record<SupplyKey, number>>;
  dogs: readonly DemoDog[];
  people: readonly DemoPerson[];
};

export const SERVICE_CATALOG: Readonly<
  Record<ServiceKey, { nome: string; categoria: Doc<"services">["categoria"] }>
> = {
  consulta: { nome: "Consulta clínica", categoria: "consulta" },
  vacina: { nome: "Vacina V10", categoria: "vacina" },
  castracao: { nome: "Castração", categoria: "castracao" },
  hemograma: { nome: "Hemograma completo", categoria: "exame" },
  curativo: { nome: "Curativo", categoria: "outro" },
};

export const SUPPLY_CATALOG: Readonly<
  Record<
    SupplyKey,
    { nome: string; categoria: Doc<"supplies">["categoria"]; unidade_medida: string }
  >
> = {
  vermifugo: {
    nome: "Vermífugo",
    categoria: "medicamento",
    unidade_medida: "comprimido",
  },
  antipulgas: {
    nome: "Antipulgas",
    categoria: "medicamento",
    unidade_medida: "pipeta",
  },
  antirrabica: {
    nome: "Vacina antirrábica",
    categoria: "vacina",
    unidade_medida: "dose",
  },
  seringa: {
    nome: "Seringa descartável",
    categoria: "material",
    unidade_medida: "unidade",
  },
  gaze: { nome: "Gaze estéril", categoria: "material", unidade_medida: "pacote" },
};

/**
 * O CPF que Bagé e Santa Maria compartilham: dois cadastros independentes da
 * mesma pessoa, que nenhuma das duas ONGs enxerga na outra.
 */
export const DEMO_SHARED_CPF = "13712345747";

export const DEMO_ORGANIZATIONS: readonly DemoOrganization[] = [
  {
    slug: "demo-bage",
    nome: "Patas de Bagé",
    cidade: "Bagé",
    cnpj: "12333444000128",
    situacao: "ativa",
    corMarca: "#b8732e",
    responsavel: `coordenacao.bage${DEMO_EMAIL_DOMAIN}`,
    volume: "completo",
    bairros: [
      "Centro",
      "São Judas Tadeu",
      "Getúlio Vargas",
      "Ivo Ferronato",
      "Prado Velho",
    ],
    servicePrices: {
      consulta: 90,
      vacina: 75,
      castracao: 220,
      hemograma: 60,
      curativo: 35,
    },
    supplyPrices: {
      vermifugo: 12,
      antipulgas: 38,
      antirrabica: 25,
      seringa: 1.5,
      gaze: 6,
    },
    dogs: [
      {
        key: "adotadoRecente",
        nome: "Paçoca",
        especie: "cao",
        sexo: "femea",
        porte: "medio",
        cor_pelagem: "caramelo",
        raca_aparente: "SRD",
        microchip: "982000411000101",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 2,
      },
      {
        key: "adotadoAntigo",
        nome: "Tobias",
        especie: "cao",
        sexo: "macho",
        porte: "grande",
        cor_pelagem: "preto",
        raca_aparente: "SRD",
        microchip: "982000411000102",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 5,
      },
      {
        key: "devolvido",
        nome: "Mel",
        especie: "cao",
        sexo: "femea",
        porte: "pequeno",
        cor_pelagem: "bege",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 3,
      },
      {
        key: "desaparecido",
        nome: "Bidu",
        especie: "cao",
        sexo: "macho",
        porte: "medio",
        cor_pelagem: "malhado",
        castrado: false,
        vacinas_em_dia: false,
        idadeAnos: 4,
      },
      {
        key: "falecido",
        nome: "Velho Chico",
        especie: "cao",
        sexo: "macho",
        porte: "grande",
        cor_pelagem: "cinza",
        castrado: true,
        vacinas_em_dia: false,
        idadeAnos: 13,
      },
      {
        key: "rotina",
        nome: "Frida",
        especie: "gato",
        sexo: "femea",
        porte: "pequeno",
        cor_pelagem: "tricolor",
        microchip: "982000411000106",
        castrado: false,
        vacinas_em_dia: true,
        idadeAnos: 1,
      },
      {
        key: "castrado",
        nome: "Pipoca",
        especie: "gato",
        sexo: "macho",
        porte: "pequeno",
        cor_pelagem: "laranja",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 2,
      },
      {
        key: "resgatado",
        nome: "Caramelo",
        especie: "cao",
        sexo: "macho",
        porte: "medio",
        cor_pelagem: "caramelo",
        raca_aparente: "SRD",
        castrado: false,
        vacinas_em_dia: false,
        idadeAnos: 6,
      },
      {
        key: "transferido",
        nome: "Nina",
        especie: "gato",
        sexo: "femea",
        porte: "pequeno",
        cor_pelagem: "branco",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 3,
      },
      {
        key: "comunitario",
        nome: "Xerife",
        especie: "cao",
        sexo: "macho",
        porte: "grande",
        cor_pelagem: "marrom",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 8,
      },
    ],
    people: [
      {
        key: "adotante",
        nome_completo: "Ana Paula Rodrigues",
        cpf: DEMO_SHARED_CPF,
        telefone: "53991110001",
        bairro: 0,
        endereco_logradouro: "Rua Sete de Setembro",
        endereco_numero: "412",
      },
      {
        key: "adotanteAntigo",
        nome_completo: "João Carlos Mendes",
        cpf: "17424691406",
        telefone: "53991110002",
        bairro: 1,
        endereco_logradouro: "Rua Barão do Triunfo",
        endereco_numero: "88",
      },
      {
        key: "devolveu",
        nome_completo: "Carla Beatriz Souza",
        cpf: "21137037180",
        telefone: "53991110003",
        bairro: 2,
        endereco_logradouro: "Avenida Tupy Silveira",
        endereco_numero: "1503",
      },
      {
        key: "agressor",
        nome_completo: "Valdir Antônio Lemos",
        cpf: "24849382843",
        telefone: "53991110004",
        bairro: 3,
        endereco_logradouro: "Rua Marcílio Dias",
        endereco_numero: "27",
      },
      {
        key: "solicitante",
        nome_completo: "Rosane Teixeira",
        cpf: "28561728574",
        telefone: "53991110005",
        bairro: 4,
        endereco_logradouro: "Rua Gomes Carneiro",
        endereco_numero: "640",
      },
      {
        key: "denunciante",
        nome_completo: "Eduardo Lacerda",
        cpf: "32274074267",
        telefone: "53991110006",
        bairro: 0,
        endereco_logradouro: "Rua General Osório",
        endereco_numero: "1200",
      },
    ],
  },
  {
    slug: "demo-pelotas",
    nome: "Amigos de Pelotas",
    cidade: "Pelotas",
    cnpj: "13444555000174",
    situacao: "ativa",
    corMarca: "#2f7d4f",
    responsavel: `coordenacao.pelotas${DEMO_EMAIL_DOMAIN}`,
    volume: "completo",
    bairros: ["Centro", "Fragata", "Três Vendas", "Areal", "Laranjal"],
    servicePrices: {
      consulta: 110,
      vacina: 85,
      castracao: 260,
      hemograma: 70,
      curativo: 40,
    },
    supplyPrices: {
      vermifugo: 15,
      antipulgas: 42,
      antirrabica: 30,
      seringa: 2,
      gaze: 7.5,
    },
    dogs: [
      {
        key: "adotadoRecente",
        nome: "Amora",
        especie: "cao",
        sexo: "femea",
        porte: "pequeno",
        cor_pelagem: "preto e branco",
        microchip: "982000422000201",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 1,
      },
      {
        key: "adotadoAntigo",
        nome: "Bolinha",
        especie: "gato",
        sexo: "macho",
        porte: "pequeno",
        cor_pelagem: "cinza rajado",
        microchip: "982000422000202",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 4,
      },
      {
        key: "devolvido",
        nome: "Thor",
        especie: "cao",
        sexo: "macho",
        porte: "grande",
        cor_pelagem: "dourado",
        raca_aparente: "Labrador mestiço",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 3,
      },
      {
        key: "desaparecido",
        nome: "Luna",
        especie: "cao",
        sexo: "femea",
        porte: "medio",
        cor_pelagem: "tigrado",
        castrado: true,
        vacinas_em_dia: false,
        idadeAnos: 5,
      },
      {
        key: "falecido",
        nome: "Dona Bené",
        especie: "gato",
        sexo: "femea",
        porte: "pequeno",
        cor_pelagem: "preto",
        castrado: true,
        vacinas_em_dia: false,
        idadeAnos: 15,
      },
      {
        key: "rotina",
        nome: "Faísca",
        especie: "cao",
        sexo: "macho",
        porte: "pequeno",
        cor_pelagem: "branco",
        microchip: "982000422000206",
        castrado: false,
        vacinas_em_dia: true,
        idadeAnos: 1,
      },
      {
        key: "castrado",
        nome: "Jabuticaba",
        especie: "gato",
        sexo: "femea",
        porte: "pequeno",
        cor_pelagem: "escaminha",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 2,
      },
      {
        key: "resgatado",
        nome: "Pretinho",
        especie: "cao",
        sexo: "macho",
        porte: "medio",
        cor_pelagem: "preto",
        raca_aparente: "SRD",
        castrado: false,
        vacinas_em_dia: false,
        idadeAnos: 7,
      },
      {
        key: "transferido",
        nome: "Pérola",
        especie: "cao",
        sexo: "femea",
        porte: "pequeno",
        cor_pelagem: "branco",
        raca_aparente: "Poodle mestiço",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 9,
      },
      {
        key: "comunitario",
        nome: "Sargento",
        especie: "cao",
        sexo: "macho",
        porte: "grande",
        cor_pelagem: "caramelo",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 10,
      },
    ],
    people: [
      {
        key: "adotante",
        nome_completo: "Fernanda Lopes Kruger",
        cpf: "35986419901",
        telefone: "53992220001",
        bairro: 1,
        endereco_logradouro: "Avenida Duque de Caxias",
        endereco_numero: "310",
      },
      {
        key: "adotanteAntigo",
        nome_completo: "Marcelo Bierhals",
        cpf: "39698765670",
        telefone: "53992220002",
        bairro: 2,
        endereco_logradouro: "Avenida Fernando Osório",
        endereco_numero: "2045",
      },
      {
        key: "devolveu",
        nome_completo: "Juliana Peres",
        cpf: "43411111321",
        telefone: "53992220003",
        bairro: 3,
        endereco_logradouro: "Rua Doutor Amarante",
        endereco_numero: "77",
      },
      {
        key: "agressor",
        nome_completo: "Sérgio Luís Hax",
        cpf: "47123457056",
        telefone: "53992220004",
        bairro: 0,
        endereco_logradouro: "Rua Andrade Neves",
        endereco_numero: "1580",
      },
      {
        key: "solicitante",
        nome_completo: "Tânia Ribeiro",
        cpf: "50835802760",
        telefone: "53992220005",
        bairro: 4,
        endereco_logradouro: "Avenida Rio Grande do Sul",
        endereco_numero: "960",
      },
      {
        key: "denunciante",
        nome_completo: "Gustavo Weber",
        cpf: "54548148493",
        telefone: "53992220006",
        bairro: 1,
        endereco_logradouro: "Rua Almirante Barroso",
        endereco_numero: "455",
      },
    ],
  },
  {
    slug: "demo-riogrande",
    nome: "Focinhos de Rio Grande",
    cidade: "Rio Grande",
    cnpj: "14555666000110",
    situacao: "suspensa",
    responsavel: DEMO_PRESENTER_EMAIL,
    volume: "minimo",
    bairros: ["Centro", "Cassino", "Cidade Nova", "Parque Marinha", "Vila São Miguel"],
    dogs: [
      {
        key: "rotina",
        nome: "Maré",
        especie: "cao",
        sexo: "femea",
        porte: "medio",
        cor_pelagem: "cinza",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 4,
      },
      {
        key: "castrado",
        nome: "Farol",
        especie: "cao",
        sexo: "macho",
        porte: "grande",
        cor_pelagem: "branco e marrom",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 6,
      },
      {
        key: "comunitario",
        nome: "Marujo",
        especie: "gato",
        sexo: "macho",
        porte: "pequeno",
        cor_pelagem: "laranja",
        castrado: true,
        vacinas_em_dia: false,
        idadeAnos: 3,
      },
    ],
    people: [
      {
        key: "adotante",
        nome_completo: "Cristiane Farias",
        cpf: "58260494132",
        telefone: "53993330001",
        bairro: 1,
        endereco_logradouro: "Avenida Rio Grande",
        endereco_numero: "123",
      },
      {
        key: "solicitante",
        nome_completo: "Paulo Roberto Silveira",
        cpf: "61972839802",
        telefone: "53993330002",
        bairro: 0,
        endereco_logradouro: "Rua Marechal Floriano",
        endereco_numero: "56",
      },
    ],
  },
  {
    slug: "demo-santamaria",
    nome: "SOS Bichos Santa Maria",
    cidade: "Santa Maria",
    cnpj: "15666777000167",
    situacao: "ativa",
    corMarca: "#2f63a8",
    responsavel: `coordenacao.santamaria${DEMO_EMAIL_DOMAIN}`,
    volume: "metade",
    bairros: [
      "Centro",
      "Camobi",
      "Nossa Senhora de Lourdes",
      "Tancredo Neves",
      "Patronato",
    ],
    servicePrices: {
      consulta: 80,
      vacina: 70,
      castracao: 190,
      hemograma: 55,
      curativo: 30,
    },
    supplyPrices: {
      vermifugo: 10,
      antipulgas: 35,
      antirrabica: 22,
      seringa: 1.2,
      gaze: 5.5,
    },
    dogs: [
      {
        key: "adotadoRecente",
        nome: "Biscoito",
        especie: "cao",
        sexo: "macho",
        porte: "pequeno",
        cor_pelagem: "caramelo",
        microchip: "982000433000301",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 2,
      },
      {
        key: "devolvido",
        nome: "Estrela",
        especie: "cao",
        sexo: "femea",
        porte: "medio",
        cor_pelagem: "preto",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 4,
      },
      {
        key: "castrado",
        nome: "Mingau",
        especie: "gato",
        sexo: "macho",
        porte: "pequeno",
        cor_pelagem: "branco",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 3,
      },
      {
        key: "resgatado",
        nome: "Tufão",
        especie: "cao",
        sexo: "macho",
        porte: "grande",
        cor_pelagem: "marrom",
        castrado: false,
        vacinas_em_dia: false,
        idadeAnos: 5,
      },
      {
        key: "comunitario",
        nome: "Bigode",
        especie: "gato",
        sexo: "macho",
        porte: "pequeno",
        cor_pelagem: "cinza",
        castrado: true,
        vacinas_em_dia: false,
        idadeAnos: 6,
      },
    ],
    people: [
      {
        key: "adotante",
        nome_completo: "Ana Paula Rodrigues",
        cpf: DEMO_SHARED_CPF,
        telefone: "55994440001",
        bairro: 1,
        endereco_logradouro: "Avenida Roraima",
        endereco_numero: "1000",
      },
      {
        key: "devolveu",
        nome_completo: "Leandro Brum",
        cpf: "65685185570",
        telefone: "55994440002",
        bairro: 2,
        endereco_logradouro: "Rua do Acampamento",
        endereco_numero: "320",
      },
      {
        key: "solicitante",
        nome_completo: "Simone Pippi",
        cpf: "69397531255",
        telefone: "55994440003",
        bairro: 3,
        endereco_logradouro: "Rua Venâncio Aires",
        endereco_numero: "2201",
      },
    ],
  },
  {
    slug: "demo-cangucu",
    nome: "Lar Animal Canguçu",
    cidade: "Canguçu",
    cnpj: "16777888000103",
    situacao: "ativa",
    responsavel: `coordenacao.cangucu${DEMO_EMAIL_DOMAIN}`,
    volume: "minimo",
    bairros: ["Centro", "Vila Nova", "Prado", "Triângulo", "Uruguai"],
    dogs: [
      {
        key: "rotina",
        nome: "Chimarrão",
        especie: "cao",
        sexo: "macho",
        porte: "medio",
        cor_pelagem: "marrom",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 3,
      },
      {
        key: "castrado",
        nome: "Pitanga",
        especie: "cao",
        sexo: "femea",
        porte: "pequeno",
        cor_pelagem: "caramelo",
        castrado: true,
        vacinas_em_dia: true,
        idadeAnos: 2,
      },
      {
        key: "comunitario",
        nome: "Tropeiro",
        especie: "cao",
        sexo: "macho",
        porte: "grande",
        cor_pelagem: "preto",
        castrado: true,
        vacinas_em_dia: false,
        idadeAnos: 7,
      },
    ],
    people: [
      {
        key: "adotante",
        nome_completo: "Neusa Bubolz",
        cpf: "73109876914",
        telefone: "53995550001",
        bairro: 0,
        endereco_logradouro: "Rua General Osório",
        endereco_numero: "45",
      },
      {
        key: "solicitante",
        nome_completo: "Ademir Krolow",
        cpf: "76822222634",
        telefone: "53995550002",
        bairro: 1,
        endereco_logradouro: "Rua Sete de Setembro",
        endereco_numero: "810",
      },
    ],
  },
];

export type OccurrenceKey =
  | "adocaoAntiga"
  | "adocaoDevolvido"
  | "mausTratos"
  | "fuga"
  | "visita"
  | "devolucao"
  | "obito"
  | "castracao"
  | "vacinacao"
  | "retificacao"
  | "denunciaExterna"
  | "adocaoRecente"
  | "consulta";

/**
 * Uma ocorrência da história. A pessoa segue a regra do registro de verdade
 * (`createOccurrenceWithHistory`): na adoção é `newPerson`; nas outras,
 * `person` quando a ocorrência é atribuída a alguém, e senão o tutor atual do
 * animal. A retificação (`original`) segue o `rectify`: copia a pessoa da
 * original e nunca é atribuível.
 */
export type StoryOccurrence = {
  key: OccurrenceKey;
  typeName: string;
  dog?: DogKey;
  person?: PersonKey;
  newPerson?: PersonKey;
  original?: OccurrenceKey;
  descricao: string;
  daysAgo: number;
};

/**
 * Em ordem cronológica: os efeitos de adoção e devolução sobre o tutor atual
 * e o histórico de posse dependem da ordem em que acontecem.
 *
 * Dois alertas saem daqui, e só eles: o agressor fica vermelho pela denúncia
 * de maus-tratos (`legal`, alta) e quem devolveu fica amarelo pela devolução
 * (`adocao`, média). Fuga, óbito e denúncia externa não têm pessoa, para não
 * acender alerta em mais ninguém.
 */
export const STORY_OCCURRENCES: readonly StoryOccurrence[] = [
  {
    key: "adocaoAntiga",
    typeName: "Adoção",
    dog: "adotadoAntigo",
    newPerson: "adotanteAntigo",
    descricao: "Adoção após duas visitas de avaliação.",
    daysAgo: 160,
  },
  {
    key: "adocaoDevolvido",
    typeName: "Adoção",
    dog: "devolvido",
    newPerson: "devolveu",
    descricao: "Adoção em feira de adoção no centro.",
    daysAgo: 120,
  },
  {
    key: "mausTratos",
    typeName: "Denúncia de Maus-Tratos",
    dog: "resgatado",
    person: "agressor",
    descricao: "Animal encontrado acorrentado, sem água e com ferimentos antigos.",
    daysAgo: 90,
  },
  {
    key: "visita",
    typeName: "Visita de acompanhamento",
    dog: "adotadoAntigo",
    descricao: "Visita de três meses: animal adaptado, casa telada.",
    daysAgo: 70,
  },
  {
    key: "fuga",
    typeName: "Fuga Confirmada",
    dog: "desaparecido",
    descricao: "Fugiu do canil durante a tempestade; buscas no bairro sem sucesso.",
    daysAgo: 60,
  },
  {
    key: "devolucao",
    typeName: "Devolução a ONG",
    dog: "devolvido",
    descricao: "Devolvido por mudança para apartamento que não aceita animais.",
    daysAgo: 45,
  },
  {
    key: "obito",
    typeName: "Óbito",
    dog: "falecido",
    descricao: "Óbito por insuficiência renal, em acompanhamento havia meses.",
    daysAgo: 30,
  },
  {
    key: "castracao",
    typeName: "Castração",
    dog: "castrado",
    descricao: "Castração sem intercorrências.",
    daysAgo: 25,
  },
  {
    key: "vacinacao",
    typeName: "Vacinação",
    dog: "rotina",
    descricao: "Primeira dose da V10.",
    daysAgo: 20,
  },
  {
    key: "retificacao",
    typeName: "Correção/Retificação",
    dog: "rotina",
    original: "vacinacao",
    descricao: "Correção: a dose aplicada foi a V8, não a V10.",
    daysAgo: 19,
  },
  {
    key: "denunciaExterna",
    typeName: "Denúncia Externa",
    descricao: "Denúncia pelo portal: cão preso em terreno baldio.",
    daysAgo: 15,
  },
  {
    key: "adocaoRecente",
    typeName: "Adoção",
    dog: "adotadoRecente",
    newPerson: "adotante",
    descricao: "Adoção com termo assinado na sede.",
    daysAgo: 10,
  },
  {
    key: "consulta",
    typeName: "Consulta/Visualização",
    dog: "resgatado",
    descricao: "Reavaliação: ferimentos cicatrizados.",
    daysAgo: 5,
  },
];

export type StoryFollowup = {
  adoption: OccurrenceKey;
  status: Doc<"adoption_followups">["status"];
  visit?: OccurrenceKey;
  resultado?: string;
};

export const STORY_FOLLOWUPS: readonly StoryFollowup[] = [
  { adoption: "adocaoRecente", status: "pendente" },
  {
    adoption: "adocaoAntiga",
    status: "concluido",
    visit: "visita",
    resultado: "Animal bem adaptado; nada a acompanhar.",
  },
];

export type StoryPublicReport = {
  status: Doc<"public_reports">["status"];
  tipo_denuncia: string;
  descricao: string;
  nome_denunciante?: string;
  contato?: string;
  bairro: number;
  local_descricao?: string;
  generated?: OccurrenceKey;
  daysAgo: number;
};

export const STORY_PUBLIC_REPORTS: readonly StoryPublicReport[] = [
  {
    status: "convertido",
    tipo_denuncia: "abandono",
    descricao: "Cão preso em terreno baldio há dias, latindo à noite.",
    contato: "53999990001",
    bairro: 2,
    local_descricao: "Terreno ao lado do mercado",
    generated: "denunciaExterna",
    daysAgo: 16,
  },
  {
    status: "arquivado",
    tipo_denuncia: "outro",
    descricao: "Gato no telhado do vizinho.",
    bairro: 0,
    daysAgo: 12,
  },
  {
    status: "em_analise",
    tipo_denuncia: "acumulo_animais",
    descricao: "Casa com muitos cães, cheiro forte na rua.",
    nome_denunciante: "Morador da rua",
    bairro: 3,
    daysAgo: 4,
  },
  {
    status: "novo",
    tipo_denuncia: "maus_tratos",
    descricao: "Cachorro apanhando do dono no pátio.",
    contato: "53999990002",
    bairro: 1,
    local_descricao: "Casa de muro azul",
    daysAgo: 1,
  },
];

export type StoryRescue = {
  status: Doc<"rescue_requests">["status"];
  tipo: string;
  gravidade: Doc<"rescue_requests">["gravidade"];
  descricao_solicitante: string;
  descricao_ong?: string;
  solicitante?: PersonKey;
  dog?: DogKey;
  bairro: number;
  daysAgo: number;
};

export const STORY_RESCUES: readonly StoryRescue[] = [
  {
    status: "concluida",
    tipo: "ferido",
    gravidade: "media",
    descricao_solicitante: "Cão ferido acorrentado no pátio do vizinho.",
    descricao_ong: "Resgatado junto com a denúncia de maus-tratos; levado à sede.",
    solicitante: "denunciante",
    dog: "resgatado",
    bairro: 3,
    daysAgo: 90,
  },
  {
    status: "cancelada",
    tipo: "outro",
    gravidade: "baixa",
    descricao_solicitante: "Gato no alto da árvore.",
    descricao_ong: "O gato desceu sozinho antes de a equipe chegar.",
    bairro: 0,
    daysAgo: 21,
  },
  {
    status: "em_atendimento",
    tipo: "atropelado",
    gravidade: "alta",
    descricao_solicitante: "Cão atropelado na avenida, ainda consciente.",
    solicitante: "denunciante",
    bairro: 1,
    daysAgo: 2,
  },
  {
    status: "aberta",
    tipo: "filhotes_abandonados",
    gravidade: "baixa",
    descricao_solicitante: "Caixa com quatro filhotes deixada na praça.",
    bairro: 4,
    daysAgo: 0,
  },
];

export type StoryCastration = {
  status: Doc<"castration_requests">["status"];
  pessoa: PersonKey;
  /**
   * Com `dog`, a descrição do animal sai do cadastro dele; sem, `animal` é o
   * que o pedido conta de um animal que a ONG não tem cadastrado.
   */
  dog?: DogKey;
  animal?: Doc<"castration_requests">["animal_descricao"];
  daysAgo: number;
  /** Negativo é no passado; positivo, no futuro. */
  agendadaEmDias?: number;
};

export const STORY_CASTRATIONS: readonly StoryCastration[] = [
  {
    status: "realizada",
    pessoa: "solicitante",
    dog: "castrado",
    daysAgo: 40,
    agendadaEmDias: -25,
  },
  {
    status: "nao_compareceu",
    pessoa: "solicitante",
    animal: {
      nome: "Fumaça",
      especie: "gato",
      porte: "pequeno",
      sexo: "femea",
      cor: "cinza",
    },
    daysAgo: 30,
    agendadaEmDias: -14,
  },
  {
    status: "cancelada",
    pessoa: "adotante",
    animal: {
      nome: "Rex",
      especie: "cao",
      porte: "grande",
      sexo: "macho",
      cor: "preto",
    },
    daysAgo: 20,
  },
  {
    status: "agendada",
    pessoa: "denunciante",
    animal: {
      nome: "Lua",
      especie: "cao",
      porte: "medio",
      sexo: "femea",
      cor: "caramelo",
    },
    daysAgo: 8,
    agendadaEmDias: 3,
  },
  {
    status: "aguardando",
    pessoa: "solicitante",
    animal: { especie: "cao", porte: "pequeno", sexo: "femea", cor: "branco" },
    daysAgo: 1,
  },
];

export type AppointmentKey = "realizado" | "agendado" | "cancelado";

export type StoryAppointment = {
  key: AppointmentKey;
  status: Doc<"service_appointments">["status"];
  dog: DogKey;
  solicitante?: PersonKey;
  tipo_atendimento: Doc<"service_appointments">["tipo_atendimento"];
  historico: string;
  servicos: readonly { service: ServiceKey; quantidade: number }[];
  insumos: readonly { supply: SupplyKey; quantidade: number }[];
  /** Negativo é no passado; positivo, no futuro. */
  emDias: number;
};

export const STORY_APPOINTMENTS: readonly StoryAppointment[] = [
  {
    key: "realizado",
    status: "realizado",
    dog: "resgatado",
    tipo_atendimento: "consulta",
    historico: "Avaliação pós-resgate: ferimentos limpos, vermifugação.",
    servicos: [
      { service: "consulta", quantidade: 1 },
      { service: "curativo", quantidade: 2 },
    ],
    insumos: [
      { supply: "vermifugo", quantidade: 1 },
      { supply: "gaze", quantidade: 2 },
    ],
    emDias: -6,
  },
  {
    key: "cancelado",
    status: "cancelado",
    dog: "devolvido",
    tipo_atendimento: "exame",
    historico: "Hemograma de rotina; desmarcado por falta de vaga na clínica.",
    servicos: [{ service: "hemograma", quantidade: 1 }],
    insumos: [{ supply: "seringa", quantidade: 1 }],
    emDias: -3,
  },
  {
    key: "agendado",
    status: "agendado",
    dog: "rotina",
    tipo_atendimento: "vacina",
    historico: "Segunda dose da vacina.",
    servicos: [{ service: "vacina", quantidade: 1 }],
    insumos: [{ supply: "seringa", quantidade: 1 }],
    emDias: 7,
  },
];

export type StoryMedicalRecord = {
  dog: DogKey;
  appointment?: AppointmentKey;
  tipo: Doc<"medical_records">["tipo"];
  anamnese: string;
  diagnostico: string;
  procedimentos: string;
  medicamentos?: string;
  peso_kg: number;
  temperatura_c: number;
  daysAgo: number;
};

export const STORY_MEDICAL_RECORDS: readonly StoryMedicalRecord[] = [
  {
    dog: "resgatado",
    appointment: "realizado",
    tipo: "consulta",
    anamnese: "Resgatado há três meses com ferimentos no pescoço.",
    diagnostico: "Cicatrização completa; leve desnutrição.",
    procedimentos: "Limpeza e curativo.",
    medicamentos: "Vermífugo, dose única.",
    peso_kg: 14.2,
    temperatura_c: 38.6,
    daysAgo: 6,
  },
  {
    dog: "castrado",
    tipo: "castracao",
    anamnese: "Gato jovem, saudável, para castração eletiva.",
    diagnostico: "Apto ao procedimento.",
    procedimentos: "Castração eletiva.",
    peso_kg: 3.8,
    temperatura_c: 38.4,
    daysAgo: 25,
  },
];
