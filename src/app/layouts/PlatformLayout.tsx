import { useAuthActions, useConvexAuth } from "@convex-dev/auth/react";
import { Building2Icon, DogIcon, LogOutIcon, ShieldCheckIcon } from "lucide-react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";

import { LoadingSkeleton } from "@/components/LoadingSkeleton";
import { PermissionDenied } from "@/components/PermissionDenied";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/useCurrentUser";

export function PlatformLayout() {
  const { isLoading: authLoading, isAuthenticated } = useConvexAuth();
  const { user, isLoading: userLoading } = useCurrentUser();
  const { signOut } = useAuthActions();
  const location = useLocation();

  if (authLoading || userLoading) {
    return (
      <div className="flex min-h-svh flex-col bg-background text-foreground">
        <header className="border-b border-border bg-card/60 px-6 py-4">
          <LoadingSkeleton rows={1} />
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
          <LoadingSkeleton rows={4} />
        </main>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate replace state={{ from: location.pathname }} to="/login" />;
  }

  if (!user.platform_admin) {
    return (
      <div className="flex min-h-svh flex-col bg-background text-foreground">
        <header className="border-b border-border bg-card/80 px-6 py-4">
          <div className="mx-auto flex max-w-5xl items-center justify-between">
            <span className="font-heading text-lg font-bold">oopa</span>
            <Button onClick={() => void signOut()} size="sm" variant="ghost">
              <LogOutIcon aria-hidden="true" className="size-4" />
              Sair
            </Button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:px-6">
          <PermissionDenied message="Apenas administradores da plataforma têm acesso ao console." />
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <header className="border-b border-border bg-card/80 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <Link className="flex items-center gap-2.5" to="/platform/organizations">
              <span className="flex size-9 items-center justify-center rounded-xl bg-foreground text-background">
                <DogIcon aria-hidden="true" className="size-5" />
              </span>
              <span className="leading-tight">
                <span className="block font-heading text-lg font-bold tracking-tight">
                  oopa
                </span>
                <span className="block text-xs text-muted-foreground">
                  Console da Plataforma
                </span>
              </span>
            </Link>

            <nav aria-label="Navegação da plataforma" className="flex items-center gap-1">
              <NavLink
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                  }`
                }
                to="/platform/organizations"
              >
                <Building2Icon aria-hidden="true" className="size-4" />
                Organizações
              </NavLink>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <span className="block text-sm font-medium">
                {user.nome || user.name || "Admin"}
              </span>
              <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
                <ShieldCheckIcon aria-hidden="true" className="size-3 text-primary" />
                Admin da Plataforma
              </span>
            </div>
            <Badge className="font-normal" variant="outline">
              Plataforma
            </Badge>
            <Button
              className="min-h-9"
              onClick={() => void signOut()}
              size="sm"
              type="button"
              variant="ghost"
            >
              <LogOutIcon aria-hidden="true" className="size-4" />
              <span className="hidden sm:inline">Sair</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
