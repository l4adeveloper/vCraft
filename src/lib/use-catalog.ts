import { useRouterState } from '@tanstack/react-router'
import { DEFAULT_CATALOG } from './catalog'
import type { Catalog } from './catalog'

/** Danh mục hiện hành, do route gốc tải sẵn. */
export function useCatalog(): Catalog {
  return useRouterState({
    select: (state) =>
      (state.matches.at(0)?.loaderData as Catalog | undefined) ??
      DEFAULT_CATALOG,
  })
}
