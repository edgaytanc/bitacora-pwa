export function ClientsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Cargando clientes…" className="surface-card overflow-hidden">
      {/* Skeleton tabular escritorio (md+) */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-rule bg-paper-3 text-xs font-medium text-muted">
              <th scope="col" className="px-4 py-2.5 font-medium">
                Cliente
              </th>
              <th scope="col" className="px-4 py-2.5 font-medium">
                Contacto
              </th>
              <th scope="col" className="px-4 py-2.5 font-medium">
                Teléfono
              </th>
              <th scope="col" className="px-4 py-2.5 font-medium">
                Dirección
              </th>
              <th scope="col" className="px-4 py-2.5 font-medium">
                Estado
              </th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {[1, 2, 3, 4, 5].map((row) => (
              <tr key={row} className="animate-pulse motion-reduce:animate-none">
                <td className="px-4 py-3.5">
                  <div className="h-4 w-40 rounded-pill bg-paper-3" />
                </td>
                <td className="px-4 py-3.5">
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-28 rounded-pill bg-paper-3" />
                    <div className="h-3 w-36 rounded-pill bg-paper-3" />
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  <div className="h-3.5 w-24 rounded-pill bg-paper-3" />
                </td>
                <td className="px-4 py-3.5">
                  <div className="h-3.5 w-44 rounded-pill bg-paper-3" />
                </td>
                <td className="px-4 py-3.5">
                  <div className="h-5 w-16 rounded-pill bg-paper-3" />
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex items-center justify-end gap-2">
                    <div className="h-9 w-16 rounded-pill bg-paper-3" />
                    <div className="h-9 w-24 rounded-pill bg-paper-3" />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Skeleton móvil apilado (< md) */}
      <div className="divide-y divide-rule md:hidden">
        {[1, 2, 3, 4].map((card) => (
          <div
            key={card}
            className="animate-pulse space-y-3 p-4 motion-reduce:animate-none"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="h-4 w-44 rounded-pill bg-paper-3" />
              <div className="h-5 w-16 rounded-pill bg-paper-3" />
            </div>
            <div className="space-y-1.5">
              <div className="h-3.5 w-36 rounded-pill bg-paper-3" />
              <div className="h-3.5 w-48 rounded-pill bg-paper-3" />
              <div className="h-3.5 w-28 rounded-pill bg-paper-3" />
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-rule pt-3">
              <div className="h-11 w-20 rounded-pill bg-paper-3 sm:h-9" />
              <div className="h-11 w-28 rounded-pill bg-paper-3 sm:h-9" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
