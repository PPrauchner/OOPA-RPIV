import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/auth-errors";

/**
 * O seletor da ONG ativa. **Some para quem tem um vínculo só** — o sistema não
 * mostra um conceito que não diz respeito àquela pessoa; quem atende uma ONG
 * apenas não precisa saber que existem outras.
 *
 * A troca não exige logout: a mutation grava a escolha na conta, e as queries
 * do Convex reagem porque o documento de `users` está no read set delas. O que
 * não some sozinho é o estado local dos componentes — quem cuida disso é o
 * `AppLayout`, remontando a aplicação pela ONG ativa.
 */
export function OrganizationSwitcher() {
  const navigate = useNavigate();
  const organizations = useQuery(api.users.myOrganizations, {});
  const active = useQuery(api.users.activeOrganization, {});
  const setActiveOrganization = useMutation(api.users.setActiveOrganization);
  const [error, setError] = useState<string | null>(null);

  // A troca pode ser recusada entre o render e o clique — vínculo revogado, ONG
  // suspensa. Sem tratar, o `value` controlado volta sozinho para a ONG
  // anterior e a pessoa não fica sabendo por quê.
  const trocarOrganizacao = async (organizationId: Id<"organizations">) => {
    setError(null);
    try {
      await setActiveOrganization({ organizationId });
      // A rota atual aponta para registro da ONG anterior, e o isolamento
      // devolve `null` para id alheio: ficar nela faria a página renascer
      // direto em "não encontrado".
      void navigate("/");
    } catch (trocaError) {
      setError(getErrorMessage(trocaError, "Não foi possível trocar de organização."));
    }
  };

  if (!organizations || organizations.length < 2) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1">
      <Select
        aria-label="Organização ativa"
        onChange={(event) =>
          void trocarOrganizacao(event.target.value as Id<"organizations">)
        }
        value={active?._id ?? ""}
      >
        {organizations.map((organization) => (
          <option key={organization._id} value={organization._id}>
            {organization.nome}
          </option>
        ))}
      </Select>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
