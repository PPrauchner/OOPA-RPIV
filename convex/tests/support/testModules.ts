type TestModuleLoader = () => Promise<unknown>;

/** Mantem explicito que o mapa foi criado apenas para o convex-test. */
export function defineTestModules<TModules extends Record<string, TestModuleLoader>>(
  modules: TModules,
): TModules {
  return modules;
}
