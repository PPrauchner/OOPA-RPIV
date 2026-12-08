import type { Doc, Id } from "../../_generated/dataModel";
import type { OrgMutationCtx, OrgQueryCtx } from "../../lib/orgFunctions";
import { ServiceItem } from "../entities/ServiceItem";
import type { ServiceItemLookup } from "./ServiceItemLookup";
import type { ServiceItemWriter } from "./ServiceItemWriter";

type Ctx = OrgQueryCtx | OrgMutationCtx;

export class ServiceItemRepository implements ServiceItemLookup, ServiceItemWriter {
  private readonly ctx: Ctx;
  private readonly organizationId: Id<"organizations">;

  public constructor(ctx: Ctx, organizationId: Id<"organizations">) {
    this.ctx = ctx;
    this.organizationId = organizationId;
  }

  public async findDocumentById(id: Id<"services">): Promise<Doc<"services"> | null> {
    return this.ctx.db.get("services", id);
  }

  public async findById(id: Id<"services">): Promise<ServiceItem | null> {
    const doc = await this.findDocumentById(id);
    return doc ? this.toEntity(doc) : null;
  }

  public async findByName(name: string, excluding?: Id<"services">): Promise<ServiceItem | null> {
    const normalized = name.trim().toLowerCase();
    const doc = (await this.ctx.db.query("services").withIndex("by_organization", q => q.eq("organization_id", this.organizationId)).collect())
      .find(item => item._id !== excluding && item.nome.toLowerCase() === normalized);
    return doc ? this.toEntity(doc) : null;
  }

  public async list(search?: string, active?: boolean): Promise<Doc<"services">[]> {
    const term = search?.trim().toLowerCase();
    const docs = await this.ctx.db.query("services").withIndex("by_organization", q => q.eq("organization_id", this.organizationId)).collect();
    return docs.filter(item => (active === undefined || item.ativo === active) && (!term || item.nome.toLowerCase().includes(term)))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }

  public async save(item: ServiceItem, actorId: Id<"users">): Promise<Id<"services">> {
    return (this.ctx.db as OrgMutationCtx["db"]).insert("services", { organization_id: this.organizationId, nome: item.nome, descricao: item.descricao, categoria: item.categoria as never, valor_padrao: item.valorPadrao, ativo: item.ativo, criado_em: Date.now(), criado_por: actorId });
  }

  public async update(item: ServiceItem, actorId: Id<"users">): Promise<void> {
    if (!item.id) throw new Error("Serviço sem identidade não pode ser atualizado.");
    await (this.ctx.db as OrgMutationCtx["db"]).patch(item.id, { nome: item.nome, descricao: item.descricao, categoria: item.categoria as never, valor_padrao: item.valorPadrao, ativo: item.ativo, atualizado_em: Date.now(), atualizado_por: actorId });
  }

  public async setActive(id: Id<"services">, active: boolean, actorId: Id<"users">): Promise<void> {
    await (this.ctx.db as OrgMutationCtx["db"]).patch(id, { ativo: active, atualizado_em: Date.now(), atualizado_por: actorId });
  }

  private toEntity(doc: Doc<"services">): ServiceItem {
    return new ServiceItem({ id: doc._id, nome: doc.nome, descricao: doc.descricao, categoria: doc.categoria, valorPadrao: doc.valor_padrao, ativo: doc.ativo });
  }
}
