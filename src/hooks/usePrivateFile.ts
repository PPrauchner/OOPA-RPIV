import { useAuthToken } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";

/** O token vai somente no header para o servidor Convex configurado. */
export function usePrivateFile(path: string) {
  const token = useAuthToken();
  const organization = useQuery(api.users.activeOrganization, {});
  const scope = JSON.stringify(organization);
  const [result, setResult] = useState<{ path: string; token: string; scope: string; url: string } | null>(null);
  useEffect(() => {
    if (!token || !organization || !path.startsWith("/files?")) return;
    const configured = import.meta.env.VITE_CONVEX_SITE_URL as string | undefined;
    const cloudUrl = import.meta.env.VITE_CONVEX_URL as string | undefined;
    const siteUrl = configured ?? cloudUrl?.replace(/\.convex\.cloud\/?$/, ".convex.site");
    if (!siteUrl) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    void fetch(new URL(path, siteUrl), {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
      cache: "no-store",
      credentials: "omit",
    }).then(async (response) => {
      if (!response.ok) return;
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setResult({ path, token, scope, url: objectUrl });
    }).catch(() => {
      // Recusa e arquivo inexistente têm a mesma apresentação.
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path, token, scope, organization]);
  return result?.path === path && result.token === token && result.scope === scope ? result.url : undefined;
}
