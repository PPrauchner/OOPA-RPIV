import { useAction, useMutation } from "convex/react";
import { ArrowLeftIcon, Building2Icon, GlobeIcon, UserPlusIcon } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { api } from "../../../convex/_generated/api";
import { PageHeader } from "@/components/PageHeader";
import { PermissionDenied } from "@/components/PermissionDenied";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { getErrorMessage, getFieldErrors } from "@/lib/auth-errors";
import { maskCnpj, maskPhone } from "@/lib/masks";
import { Cnpj, Email, Phone, Slug } from "../../../convex/domain/valueObjects";
import { validateRequired } from "@/lib/validations";

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function PlatformOrganizationNewPage() {
  const { user, isLoading: userLoading } = useCurrentUser();
  const createOrganization = useMutation(api.platform.createOrganization);
  const inviteFirstCoordinator = useAction(api.platform.inviteFirstCoordinator);
  const navigate = useNavigate();

  const [nome, setNome] = useState("");
  const [cidade, setCidade] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouchedManually, setSlugTouchedManually] = useState(false);
  const [cnpj, setCnpj] = useState("");
  const [email, setEmail] = useState("");
  const [telefone, setTelefone] = useState("");

  const [coordNome, setCoordNome] = useState("");
  const [coordEmail, setCoordEmail] = useState("");
  const [coordTelefone, setCoordTelefone] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!(field in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const isPlatformAdmin = Boolean(user?.platform_admin);

  if (!userLoading && !isPlatformAdmin) {
    return (
      <PermissionDenied message="Apenas administradores da plataforma têm acesso a este console." />
    );
  }

  const handleNomeChange = (value: string) => {
    setNome(value);
    setGeneralError(null);
    clearFieldError("nome");
    if (!slugTouchedManually) {
      setSlug(slugify(value));
      clearFieldError("slug");
    }
  };

  const handleSlugChange = (value: string) => {
    setSlugTouchedManually(true);
    setSlug(value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
    clearFieldError("slug");
    setGeneralError(null);
  };

  const handleCnpjChange = (value: string) => {
    setCnpj(value);
    clearFieldError("cnpj");
    setGeneralError(null);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setGeneralError(null);
    setFieldErrors({});

    // Client-side validations
    const nomeErr = validateRequired(nome);
    if (nomeErr) {
      setGeneralError("Informe o nome da organização.");
      return;
    }

    const cidadeErr = validateRequired(cidade);
    if (cidadeErr) {
      setGeneralError("Informe a cidade da organização.");
      return;
    }

    const slugErr = Slug.validate(slug);
    if (slugErr) {
      setFieldErrors({ slug: slugErr });
      return;
    }

    if (cnpj.trim() !== "") {
      const cnpjErr = Cnpj.validate(cnpj);
      if (cnpjErr) {
        setFieldErrors({ cnpj: cnpjErr });
        return;
      }
    }

    if (email.trim() !== "") {
      const emailErr = Email.validate(email);
      if (emailErr) {
        setGeneralError(emailErr);
        return;
      }
    }

    if (telefone.trim() !== "") {
      const telErr = Phone.validate(telefone);
      if (telErr) {
        setGeneralError(telErr);
        return;
      }
    }

    if (coordNome.trim() !== "" || coordEmail.trim() !== "") {
      const coordNomeErr = validateRequired(coordNome);
      if (coordNomeErr) {
        setGeneralError("Informe o nome do primeiro coordenador.");
        return;
      }
      const coordEmailErr = Email.validate(coordEmail);
      if (coordEmailErr) {
        setGeneralError(coordEmailErr);
        return;
      }
      if (coordTelefone.trim() !== "") {
        const coordTelErr = Phone.validate(coordTelefone);
        if (coordTelErr) {
          setGeneralError(coordTelErr);
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const result = await createOrganization({
        nome: nome.trim(),
        cidade: cidade.trim(),
        slug: slug.trim(),
        cnpj: cnpj.trim() || undefined,
        email: email.trim() || undefined,
        telefone: telefone.trim() || undefined,
      });

      if (coordNome.trim() && coordEmail.trim()) {
        try {
          await inviteFirstCoordinator({
            organizationId: result.organizationId,
            nome: coordNome.trim(),
            email: coordEmail.trim(),
            telefone: coordTelefone.trim() || undefined,
          });
        } catch (error) {
          setGeneralError(
            getErrorMessage(
              error,
              "A organização foi criada, mas o convite do coordenador não pôde ser enviado.",
            ),
          );
        }
      }

      void navigate("/platform/organizations");
    } catch (error) {
      const mapped = getFieldErrors(error);
      if (Object.keys(mapped).length > 0) {
        setFieldErrors(mapped);
      } else {
        setGeneralError(getErrorMessage(error, "Não foi possível cadastrar a organização."));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const effectiveSlug = slug || "slug-da-ong";

  return (
    <section className="flex flex-col gap-6">
      <div className="flex items-center gap-2">
        <Button asChild size="sm" variant="ghost">
          <Link to="/platform/organizations">
            <ArrowLeftIcon aria-hidden="true" className="size-4" />
            Voltar para Organizações
          </Link>
        </Button>
      </div>

      <PageHeader
        description="Cadastre uma nova organização na plataforma com dados institucionais, contato e identificador público exclusivo."
        title="Nova Organização"
      />

      <Card className="max-w-2xl border-border bg-card shadow-xs">
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <Building2Icon aria-hidden="true" className="size-5" />
            </span>
            <div>
              <CardTitle>Identificação da ONG</CardTitle>
              <CardDescription>
                O slug e o CNPJ devem ser únicos em toda a plataforma. O slug é imutável após a criação.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-5"
            noValidate
            onSubmit={(event) => void handleSubmit(event)}
          >
            {generalError ? (
              <div
                className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
                role="alert"
              >
                {generalError}
              </div>
            ) : null}

            <Field
              error={fieldErrors.nome}
              id="nome"
              label="Nome da Organização"
              onChange={handleNomeChange}
              placeholder="Ex: Associação Protetora dos Animais"
              required
              value={nome}
            />

            <div className="flex flex-col gap-1.5">
              <Field
                error={fieldErrors.slug}
                hint="Identificador exclusivo usado no endereço web público. Apenas minúsculas, números e hífens."
                id="slug"
                label="Identificador Público (Slug)"
                onChange={handleSlugChange}
                placeholder="ex: ong-protetora"
                required
                validate={Slug.validate}
                value={slug}
              />
              <div className="flex items-center gap-1.5 rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                <GlobeIcon aria-hidden="true" className="size-3.5 shrink-0 text-foreground" />
                <span>Rota do canal público:</span>
                <code className="font-semibold text-foreground">
                  /o/{effectiveSlug}/denuncia
                </code>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                error={fieldErrors.cidade}
                id="cidade"
                label="Cidade"
                onChange={(val) => {
                  setCidade(val);
                  clearFieldError("cidade");
                  setGeneralError(null);
                }}
                placeholder="Ex: Bagé"
                required
                value={cidade}
              />

              <Field
                error={fieldErrors.cnpj}
                hint="Único na plataforma. Digite apenas os números."
                id="cnpj"
                label="CNPJ"
                mask={maskCnpj}
                onChange={handleCnpjChange}
                placeholder="00.000.000/0000-00"
                validate={(val) => (val.trim() ? Cnpj.validate(val) : null)}
                value={cnpj}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                error={fieldErrors.email}
                id="email"
                label="Email de Contato (opcional)"
                onChange={(val) => {
                  setEmail(val);
                  clearFieldError("email");
                  setGeneralError(null);
                }}
                placeholder="contato@ong.org.br"
                type="email"
                validate={(val) => (val.trim() ? Email.validate(val) : null)}
                value={email}
              />

              <Field
                error={fieldErrors.telefone}
                id="telefone"
                label="Telefone (opcional)"
                mask={maskPhone}
                onChange={(val) => {
                  setTelefone(val);
                  clearFieldError("telefone");
                  setGeneralError(null);
                }}
                placeholder="(00) 00000-0000"
                validate={(val) => (val.trim() ? Phone.validate(val) : null)}
                value={telefone}
              />
            </div>

            <div className="pt-3 border-t border-border flex flex-col gap-4">
              <div className="flex items-center gap-2">
                <UserPlusIcon aria-hidden="true" className="size-4 text-primary" />
                <h3 className="text-sm font-semibold text-foreground">
                  Primeiro Coordenador da ONG (Opcional)
                </h3>
              </div>
              <p className="text-xs text-muted-foreground -mt-2">
                Defina quem receberá o convite com permissão total para operar a organização. Você também poderá convidá-lo a qualquer momento pelo console.
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="coordNome"
                  label="Nome do Coordenador"
                  onChange={(val) => {
                    setCoordNome(val);
                    setGeneralError(null);
                  }}
                  placeholder="Ex: Maria da Silva"
                  value={coordNome}
                />

                <Field
                  id="coordEmail"
                  label="Email do Coordenador"
                  onChange={(val) => {
                    setCoordEmail(val);
                    setGeneralError(null);
                  }}
                  placeholder="coordenador@ong.org"
                  type="email"
                  validate={(val) => (val.trim() ? Email.validate(val) : null)}
                  value={coordEmail}
                />
              </div>

              <Field
                id="coordTelefone"
                label="Telefone do Coordenador (opcional)"
                mask={maskPhone}
                onChange={(val) => {
                  setCoordTelefone(val);
                  setGeneralError(null);
                }}
                placeholder="(00) 00000-0000"
                validate={(val) => (val.trim() ? Phone.validate(val) : null)}
                value={coordTelefone}
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-border">
              <Button asChild type="button" variant="outline">
                <Link to="/platform/organizations">Cancelar</Link>
              </Button>
              <Button disabled={submitting} type="submit">
                {submitting ? "Cadastrando..." : "Cadastrar Organização"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </section>
  );
}
