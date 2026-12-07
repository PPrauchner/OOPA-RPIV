import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useMemo, useRef, useState } from "react";

import { ArrowLeftIcon } from "lucide-react";
import { Link } from "react-router-dom";

import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { BairroAutocomplete } from "@/components/BairroAutocomplete";
import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { PageHeader } from "@/components/PageHeader";
import { PermissionDenied } from "@/components/PermissionDenied";
import { PhotoUpload } from "@/components/PhotoUpload";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useDirtyFormGuard } from "@/hooks/useDirtyFormGuard";
import { UnsavedChangesDialog } from "@/components/UnsavedChangesDialog";
import { usePermissions } from "@/hooks/usePermissions";
import { getErrorMessage } from "@/lib/auth-errors";
import { fetchAddressByCep, normalizeBairroName } from "@/lib/cep";
import { maskCep, maskCnpj, maskPhone } from "@/lib/masks";
import { Cep, Cnpj, Email, Phone } from "../../../convex/domain/valueObjects";
import { validateRequired } from "@/lib/validations";

/** O caramelo do tema padrao, so para o seletor abrir em algum lugar. */
const COR_DO_TEMA_PADRAO = "#a8651f";

/** Aplica um validador apenas quando o campo está preenchido (campos opcionais). */
function optional(validate: (value: string) => string | null) {
  return (value: string) => (value.trim() ? validate(value) : null);
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4 rounded-xl border bg-card p-4">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

export function OrganizationSettingsPage() {
  const { can } = usePermissions();
  const canManage = can("organization.manage");

  const settings = useQuery(api.organization.get, canManage ? {} : "skip");

  if (!canManage) {
    return <PermissionDenied />;
  }

  if (settings === undefined) {
    return <LoadingSkeleton rows={6} />;
  }

  return <OrganizationSettingsForm initial={settings} key={settings._id ?? "new"} />;
}

type OrganizationSettingsFormProps = {
  initial: FunctionReturnType<typeof api.organization.get>;
};

function OrganizationSettingsForm({ initial }: OrganizationSettingsFormProps) {
  const updateOrganization = useMutation(api.organization.update);
  const bairroOptions = useQuery(api.bairros.search, { limit: 50 });

  const [razaoSocial, setRazaoSocial] = useState(initial.razao_social);
  const [nomeFantasia, setNomeFantasia] = useState(initial.nome_fantasia ?? "");
  const [cnpj, setCnpj] = useState(initial.cnpj ? maskCnpj(initial.cnpj) : "");
  const [inscricaoEstadual, setInscricaoEstadual] = useState(initial.inscricao_estadual ?? "");
  const [telefone, setTelefone] = useState(
    initial.telefone ? maskPhone(initial.telefone) : "",
  );
  const [email, setEmail] = useState(initial.email ?? "");
  const [logradouro, setLogradouro] = useState(initial.endereco_logradouro ?? "");
  const [numero, setNumero] = useState(initial.endereco_numero ?? "");
  const [complemento, setComplemento] = useState(initial.endereco_complemento ?? "");
  const [cep, setCep] = useState(initial.endereco_cep ? maskCep(initial.endereco_cep) : "");
  const [bairroId, setBairroId] = useState<Id<"bairros"> | undefined>(undefined);
  const [bairroCleared, setBairroCleared] = useState(false);
  const [bairroLabel, setBairroLabel] = useState(initial.bairro_nome ?? "");
  const resolvedBairroId = useMemo(() => {
    if (
      bairroId !== undefined ||
      bairroCleared ||
      !initial.bairro_nome ||
      !Array.isArray(bairroOptions)
    ) {
      return bairroId;
    }
    const target = normalizeBairroName(initial.bairro_nome);
    return bairroOptions.find((option) => normalizeBairroName(option.nome) === target)?._id;
  }, [bairroCleared, bairroId, bairroOptions, initial.bairro_nome]);
  // O payload do `update` e a ficha inteira, entao o formulario precisa levar
  // o logo que ja esta la: sem isso, salvar qualquer outro campo o apagava.
  const [logoStorageId, setLogoStorageId] = useState<Id<"_storage"> | undefined>(
    initial.logo_storage_id,
  );
  const [corMarca, setCorMarca] = useState(initial.cor_marca ?? "");
  const [corSuperficie, setCorSuperficie] = useState(initial.cor_superficie ?? "");
  const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(initial.logo_url ?? null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const [cepLoading, setCepLoading] = useState(false);
  const [cepError, setCepError] = useState<string | null>(null);
  const lastLookedUpCep = useRef<string | null>(null);

  const { blocker, allowNavigation } = useDirtyFormGuard(isDirty);

  const cepDigits = cep.replace(/\D/g, "");

  useEffect(() => {
    if (cepDigits.length !== 8) {
      lastLookedUpCep.current = null;
      return;
    }
    if (lastLookedUpCep.current === cepDigits) {
      return;
    }
    lastLookedUpCep.current = cepDigits;

    let cancelled = false;
    setCepLoading(true);
    setCepError(null);

    fetchAddressByCep(cepDigits)
      .then((address) => {
        if (cancelled) {
          return;
        }
        if (!address) {
          setCepError("CEP não encontrado.");
          return;
        }
        if (address.logradouro) {
          setLogradouro(address.logradouro);
        }
        if (address.complemento) {
          setComplemento(address.complemento);
        }
        if (address.bairro && bairroOptions) {
          const target = normalizeBairroName(address.bairro);
          const match = bairroOptions.find(
            (option) => normalizeBairroName(option.nome) === target,
          );
          if (match) {
            setBairroId(match._id);
            setBairroCleared(false);
            setBairroLabel(match.nome);
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCepError("Não foi possível consultar o CEP agora.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setCepLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cepDigits, bairroOptions]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaved(false);

    const checks = [
      validateRequired(razaoSocial),
      Cnpj.validate(cnpj),
      telefone ? Phone.validate(telefone) : null,
      email ? Email.validate(email) : null,
      cep ? Cep.validate(cep) : null,
    ];
    const firstError = checks.find((message) => message);
    if (firstError) {
      setError(firstError);
      return;
    }

    setSubmitting(true);
    try {
      await updateOrganization({
        razao_social: razaoSocial.trim(),
        nome_fantasia: nomeFantasia || undefined,
        cnpj,
        inscricao_estadual: inscricaoEstadual || undefined,
        endereco_logradouro: logradouro || undefined,
        endereco_numero: numero || undefined,
        endereco_complemento: complemento || undefined,
        endereco_cep: cep || undefined,
        bairro_id: resolvedBairroId,
        telefone: telefone || undefined,
        email: email || undefined,
        logo_storage_id: logoStorageId ?? undefined,
        cor_marca: corMarca || undefined,
        cor_superficie: corSuperficie || undefined,
      });
      setIsDirty(false);
      allowNavigation();
      setSaved(true);
    } catch (submitError) {
      setError(getErrorMessage(submitError, "Não foi possível salvar os dados da ONG."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="flex flex-col gap-6">
      <div className="flex items-center gap-2">
        <Button asChild size="sm" variant="ghost">
          <Link to="/settings">
            <ArrowLeftIcon aria-hidden="true" className="size-4" />
            Voltar para Configurações
          </Link>
        </Button>
      </div>

      <PageHeader
        description="Dados institucionais usados em comprovantes e documentos da ONG."
        title="Dados da ONG"
      />

      {initial._id === null ? (
        <p className="max-w-2xl rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-warning">
          Estes dados foram preenchidos no cadastro da ONG na plataforma. Revise, complete e salve para que os
          comprovantes saiam com a identificação certa da ONG.
        </p>
      ) : null}

      <form
        className="flex max-w-2xl flex-col gap-5"
        onChange={() => setIsDirty(true)}
        onSubmit={(event) => void handleSubmit(event)}
      >
        <Section title="Identificação">
          <Field
            id="razao-social"
            label="Razão social"
            onChange={setRazaoSocial}
            required
            validate={validateRequired}
            value={razaoSocial}
          />
          <Field
            id="nome-fantasia"
            label="Nome fantasia"
            onChange={setNomeFantasia}
            value={nomeFantasia}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="cnpj"
              inputMode="numeric"
              label="CNPJ"
              mask={maskCnpj}
              onChange={setCnpj}
              required
              validate={Cnpj.validate}
              value={cnpj}
            />
            <Field
              id="inscricao-estadual"
              label="Inscrição estadual"
              onChange={setInscricaoEstadual}
              value={inscricaoEstadual}
            />
          </div>
        </Section>

        <Section title="Contato">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="telefone"
              inputMode="tel"
              label="Telefone"
              mask={maskPhone}
              onChange={setTelefone}
              validate={optional(Phone.validate)}
              value={telefone}
            />
            <Field
              id="email"
              label="Email"
              onChange={setEmail}
              type="email"
              validate={optional(Email.validate)}
              value={email}
            />
          </div>
        </Section>

        <Section title="Endereço">
          <div className="flex flex-col gap-2">
            <Field
              hint={cepLoading ? "Buscando endereço…" : "Digite o CEP para preencher o endereço."}
              id="cep"
              inputMode="numeric"
              label="CEP"
              mask={maskCep}
              onChange={(value) => {
                setCep(value);
                setCepError(null);
              }}
              validate={optional(Cep.validate)}
              value={cep}
            />
            {cepError ? <p className="text-sm text-destructive">{cepError}</p> : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <Field
              id="logradouro"
              label="Logradouro"
              onChange={setLogradouro}
              value={logradouro}
            />
            <Field id="numero" label="Número" onChange={setNumero} value={numero} />
          </div>

          <Field
            id="complemento"
            label="Complemento"
            onChange={setComplemento}
            value={complemento}
          />

          <BairroAutocomplete
            initialLabel={bairroLabel}
            key={bairroLabel || "empty-bairro"}
            onChange={(id, label) => {
              setBairroId(id);
              setBairroCleared(id === undefined);
              setBairroLabel(label);
            }}
            value={resolvedBairroId}
          />
        </Section>

        <Section title="Marca">
          <PhotoUpload
            label="Logo da ONG"
            onChange={(storageId, previewUrl) => {
              setLogoStorageId(storageId);
              setLogoPreviewUrl(previewUrl);
              setIsDirty(true);
            }}
            previewUrl={logoPreviewUrl}
            storageId={logoStorageId}
          />
          <Field
            hint="A cor entra no tema como matiz: os contrastes do sistema seguem os mesmos."
            id="cor-marca"
            label="Cor de marca"
            onChange={setCorMarca}
            type="color"
            value={corMarca || COR_DO_TEMA_PADRAO}
          />
          {corMarca ? (
            <Button
              className="min-h-11 self-start"
              onClick={() => {
                setCorMarca("");
                setIsDirty(true);
              }}
              type="button"
              variant="ghost"
            >
              Usar o tema padrão
            </Button>
          ) : null}
          <Field
            hint="Vazia, a barra lateral segue a cor de marca. Cinza deixa a barra neutra."
            id="cor-superficie"
            label="Cor da barra lateral"
            onChange={setCorSuperficie}
            type="color"
            value={corSuperficie || corMarca || COR_DO_TEMA_PADRAO}
          />
          {corSuperficie ? (
            <Button
              className="min-h-11 self-start"
              onClick={() => {
                setCorSuperficie("");
                setIsDirty(true);
              }}
              type="button"
              variant="ghost"
            >
              Seguir a cor de marca
            </Button>
          ) : null}
        </Section>

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {saved ? <p className="text-sm text-success">Dados da ONG salvos.</p> : null}

        <div className="flex items-center gap-3">
          <Button className="min-h-11 self-start" disabled={submitting} type="submit">
            {submitting ? "Salvando..." : "Salvar dados da ONG"}
          </Button>
          <Button asChild className="min-h-11" type="button" variant="outline">
            <Link to="/settings">Cancelar</Link>
          </Button>
        </div>
      </form>
      <UnsavedChangesDialog blocker={blocker} />
    </section>
  );
}
