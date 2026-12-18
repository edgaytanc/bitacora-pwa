export function UsersSkeleton() {
  return (
    <div aria-busy="true" aria-label="Cargando usuarios…">
      {/* Skeleton tabular escritorio (lg+) */}
      <div className="surface-card hidden overflow-hidden lg:block">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule bg-paper-3">
                <th scope="col" className="px-4 py-2.5 text-xs font-medium text-muted">
                  Operador
                </th>
                <th scope="col" className="px-4 py-2.5 text-xs font-medium text-muted">
                  Usuario
                </th>
                <th scope="col" className="px-4 py-2.5 text-xs font-medium text-muted">
                  Correo
                </th>
                <th scope="col" className="px-4 py-2.5 text-xs font-medium text-muted">
                  Último acceso
                </th>
                <th scope="col" className="px-4 py-2.5 text-xs font-medium text-muted">
                  Rol
                </th>
                <th scope="col" className="px-4 py-2.5 text-xs font-medium text-muted">
                  Estado
                </th>
                <th scope="col" className="px-4 py-2.5 text-right text-xs font-medium text-muted">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {[1, 2, 3, 4, 5].map((row) => (
                <tr key={row} className="animate-pulse motion-reduce:animate-none">
                  <td className="px-4 py-3.5">
                    <div className="h-4 w-36 rounded-pill bg-paper-3" />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="h-3.5 w-24 rounded-pill bg-paper-3" />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="h-3.5 w-40 rounded-pill bg-paper-3" />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="h-3.5 w-28 rounded-pill bg-paper-3" />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="h-5 w-20 rounded-pill bg-paper-3" />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="h-5 w-16 rounded-pill bg-paper-3" />
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center justify-end gap-1.5">
                      <div className="h-9 w-16 rounded-pill bg-paper-3" />
                      <div className="h-9 w-24 rounded-pill bg-paper-3" />
                      <div className="h-9 w-24 rounded-pill bg-paper-3" />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Skeleton de tarjetas móvil y tableta (< 1024px) */}
      <div className="panels grid-cols-1 lg:hidden">
        {[1, 2, 3, 4].map((card) => (
          <div
            key={card}
            className="flex animate-pulse flex-col gap-3 p-4 motion-reduce:animate-none"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-2">
                <div className="h-4 w-40 rounded-pill bg-paper-3" />
                <div className="h-3 w-24 rounded-pill bg-paper-3" />
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <div className="h-5 w-20 rounded-pill bg-paper-3" />
                <div className="h-5 w-16 rounded-pill bg-paper-3" />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="h-3.5 w-48 rounded-pill bg-paper-3" />
              <div className="h-3.5 w-36 rounded-pill bg-paper-3" />
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-rule pt-3">
              <div className="h-11 w-20 rounded-pill bg-paper-3 sm:h-9" />
              <div className="h-11 w-28 rounded-pill bg-paper-3 sm:h-9" />
              <div className="h-11 w-28 rounded-pill bg-paper-3 sm:h-9" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
