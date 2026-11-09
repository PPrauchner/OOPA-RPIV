/**
 * Objetos de valor do domínio: cada propriedade com regra própria é uma classe
 * imutável que não existe em estado inválido. TypeScript puro, sem Convex
 * server nem React (regra de lint em eslint.config.js), para o frontend
 * importar as mesmas regras e mensagens que o backend aplica.
 */
export { Address, type AddressFields } from "./Address";
export { BrandColor, type BrandColorKind } from "./BrandColor";
export { Cep } from "./Cep";
export { Cnpj } from "./Cnpj";
export { Email } from "./Email";
export { Phone } from "./Phone";
export { Slug } from "./Slug";
