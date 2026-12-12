export default function Paginacion({ page, total, pageSize, onChange }) {
  const paginas = Math.max(1, Math.ceil(total / pageSize))
  if (total <= pageSize) return null
  return (
    <div className="flex items-center justify-between mt-4 text-xs text-gray-500">
      <span>{total} registros · Página {page} de {paginas}</span>
      <div className="flex gap-2">
        <button className="btn-secondary disabled:opacity-40 !px-3 !py-1.5" disabled={page <= 1} onClick={() => onChange(page - 1)}>‹ Anterior</button>
        <button className="btn-secondary disabled:opacity-40 !px-3 !py-1.5" disabled={page >= paginas} onClick={() => onChange(page + 1)}>Siguiente ›</button>
      </div>
    </div>
  )
}
