import { useAction, useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PermissionLevelSelector } from "@/components/PermissionLevelSelector";
import { PermissionSummary } from "@/components/PermissionSummary";
import { PageHeader } from "@/components/PageHeader";
import { PermissionDenied } from "@/components/PermissionDenied";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/auth-errors";
import { maskPhone } from "@/lib/masks";
import { createEmptyModuleMap, type ModulePermissionMap } from "@/lib/permissions";
import { moduleMapToPermissions } from "@/lib/permission-map";
import { usePermissions } from "@/hooks/usePermissions";
import { Email, Phone } from "../../../convex/domain/valueObjects";

export function TeamInvitePage() {
  const { can } = usePermissions();
  const navigate = useNavigate();
  const invite = useAction(api.users.invite);
  const templates = useQuery(api.permissionTemplates.listForInvite, can("users.invite") ? {} : "skip");

  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [organizacao, setOrganizacao] = useState("ONG OOPA");
  const [telefone, setTelefone] = useState("");
  const [permissionTemplateId, setPermissionTemplateId] =
    useState<Id<"permission_templates"> | null>(null);
  const [moduleMap, setModuleMap] = useState<ModulePermissionMap>(createEmptyModuleMap());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const permissions = useMemo(() => moduleMapToPermissions(moduleMap), [moduleMap]);

  if (!can("users.invite")) {
    return <PermissionDenied />;
  }

  const handleTemplateChange = (templateId: Id<"permission_templates">) => {
    const template = templates?.find((item) => item._id === templateId);
    if (template) {
      setPermissionTemplateId(template._id);
      setModuleMap(template.moduleMap);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    const emailErr = Email.validate(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }

    if (telefone.trim()) {
      const telErr = Phone.validate(telefone);
      if (telErr) {
        setError(telErr);
        return;
      }
    }

    setLoading(true);

    try {
      await invite({
        nome: nome.trim(),
        email: Email.normalize(email),
        organizacao: organizacao.trim(),
        telefone: telefone.trim() ? Phone.normalize(telefone) : undefined,
        ...(permissionTemplateId ? { permissionTemplateId } : {}),
        permissions,
      });
      void navigate("/team");
    } catch (submitError) {
      setError(getErrorMessage(submitError, "Não foi possível enviar o convite."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        description="Escolha um modelo, ajuste as permissões e revise antes de enviar."
        title="Convidar usuário"
      />

      <form className="flex flex-col gap-6" onSubmit={(event) => void handleSubmit(event)}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="nome">Nome</Label>
            <Input id="nome" onChange={(e) => setNome(e.target.value)} required value={nome} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              onChange={(e) => setEmail(e.target.value)}
              required
              value={email}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="organizacao">Organização</Label>
            <Input
              id="organizacao"
              onChange={(e) => setOrganizacao(e.target.value)}
              required
              value={organizacao}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="telefone">Telefone</Label>
            <Input
              id="telefone"
              onChange={(e) => setTelefone(maskPhone(e.target.value))}
              value={telefone}
            />
          </div>
        </div>

        {templates && templates.length > 0 ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="template">Modelo de permissão</Label>
            <select
              className="h-11 w-full appearance-none rounded-lg border border-input bg-card px-3 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              id="template"
              onChange={(event) =>
                handleTemplateChange(event.target.value as Id<"permission_templates">)
              }
              defaultValue=""
            >
              <option disabled value="">
                Selecione um modelo
              </option>
              {templates.map((template) => (
                <option key={template._id} value={template._id}>
                  {template.nome}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <PermissionLevelSelector onChange={setModuleMap} value={moduleMap} />

        <section className="border-t pt-5">
          <h2 className="mb-3 font-semibold">Resumo antes de enviar</h2>
          <PermissionSummary moduleMap={moduleMap} />
        </section>

        {/* Convidar quem já está na equipe não muda nada, e a resposta é a mesma
            de qualquer convite — dizer outra coisa revelaria de quem é o e-mail.
            A orientação vem antes, igual para todo e-mail. */}
        <p className="text-sm text-muted-foreground">
          As permissões de quem já está na equipe se editam na ficha da pessoa, em{" "}
          <Link className="underline underline-offset-4" to="/team">
            Equipe
          </Link>
          . O convite só vale para quem ainda não faz parte dela.
        </p>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <Button asChild className="min-h-11" type="button" variant="outline">
            <Link to="/team">Cancelar</Link>
          </Button>
          <Button className="min-h-11" disabled={loading} type="submit">
            {loading ? "Enviando..." : "Enviar convite"}
          </Button>
        </div>
      </form>
    </section>
  );
}
