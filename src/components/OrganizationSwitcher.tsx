import { useMutation, useQuery } from "convex/react";

import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Select } from "@/components/ui/select";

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
  const organizations = useQuery(api.users.myOrganizations, {});
  const active = useQuery(api.users.activeOrganization, {});
  const setActiveOrganization = useMutation(api.users.setActiveOrganization);

  if (!organizations || organizations.length < 2) {
    return null;
  }

  return (
    <Select
      aria-label="Organização ativa"
      onChange={(event) =>
        void setActiveOrganization({
          organizationId: event.target.value as Id<"organizations">,
        })
      }
      value={active?._id ?? ""}
    >
      {organizations.map((organization) => (
        <option key={organization._id} value={organization._id}>
          {organization.nome}
        </option>
      ))}
    </Select>
  );
}
