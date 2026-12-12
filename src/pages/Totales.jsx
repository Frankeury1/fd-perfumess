import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { fmt, hoyRD, fechaLegible } from '../lib/format'
import { listarLineasActivas } from '../services/ventas'
import { listarDecants } from '../services/decants'
import { listarTodosPerfumes } from '../services/perfumes'
const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
               'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']

export default function Totales({ session }) {
  const uid = session.user.id
  const now = new Date()
  const [ventas, setVentas]     = useState([])
  const [decants, setDecants]   = useState([])
  const [perfumes, setPerfumes] = useState([])
  const [mes, setMes]           = useState(now.getMonth())
  const [anio, setAnio]         = useState(now.getFullYear())
  const [error, setError]       = useState('')
  const [cargado, setCargado]   = useState(false)

  useEffect(() => {
    async function load() {
      try {
        // Las ventas anuladas no se incluyen (vienen ya filtradas)
        const [v, d, p] = await Promise.all([listarLineasActivas(uid), listarDecants(uid), listarTodosPerfumes(uid)])
        setVentas(v)
        setDecants(d)
        setPerfumes(p)
      } catch (e) { setError(e.message) }
      setCargado(true)
    }
    load()
  }, [uid])

  // La fecha viene como 'YYYY-MM-DD': se lee tal cual (con new Date() una venta del día 1
  // caía en el mes anterior por la zona horaria de República Dominicana)
  const ventasMes = ventas.filter(v => {
    const [y, m] = String(v.fecha).split('-').map(Number)
    return m - 1 === mes && y === anio
  })

  // Ganancia decants acumulada globalmente - no se resetea por mes
  const decantGanancias = decants.map(d => {
    const costoTotal        = (d.costo_perfume || 0) + (d.gastos_extras || 0)
    const recaudadoTotal    = ventas.filter(v => v.nombre === d.nombre && v.tipo === 'Decant').reduce((s,v) => s+v.total, 0)
    const recaudadoMes      = ventasMes.filter(v => v.nombre === d.nombre && v.tipo === 'Decant').reduce((s,v) => s+v.total, 0)
    const gananciaAcum      = recaudadoTotal - costoTotal
    const recaudadoAnterior = recaudadoTotal - recaudadoMes
    const costoPendiente    = Math.max(0, costoTotal - recaudadoAnterior)
    const gananciaMes       = recaudadoMes - costoPendiente
    return { ...d, recaudadoTotal, recaudadoMes, costoTotal, gananciaAcum, gananciaMes, costoPendiente }
  }).filter(d => d.recaudadoTotal > 0)

  const totalIngresos  = ventasMes.reduce((s,v) => s+v.total, 0)
  const gananciaDecMes = decantGanancias.reduce((s,d) => s+Math.max(0,d.gananciaMes), 0)
  const gananciaPerfMes= ventasMes.filter(v=>v.tipo==='Perfume Completo').reduce((s,v)=>s+(v.ganancia||0),0)
  const totalCostosMes = decantGanancias.reduce((s,d)=>s+d.costoPendiente,0)
                       + ventasMes.filter(v=>v.tipo==='Perfume Completo').reduce((s,v)=>s+(v.costo||0),0)
  const totalGanancia  = gananciaDecMes + gananciaPerfMes

  // Ranking mes
  const perfMes = {}
  ventasMes.forEach(v => {
    if (!perfMes[v.nombre]) perfMes[v.nombre] = { uds:0, total:0, tipo:v.tipo }
    perfMes[v.nombre].uds += v.cant; perfMes[v.nombre].total += v.total
  })
  const rankingMes = Object.entries(perfMes).map(([nombre,r])=>({nombre,...r})).sort((a,b)=>b.total-a.total).slice(0,5)

  // Ranking histórico
  const perfHist = {}
  ventas.forEach(v => {
    if (!perfHist[v.nombre]) perfHist[v.nombre] = { uds:0, total:0 }
    perfHist[v.nombre].uds += v.cant; perfHist[v.nombre].total += v.total
  })
  const rankingHist = Object.entries(perfHist).map(([nombre,r])=>({nombre,...r})).sort((a,b)=>b.total-a.total).slice(0,5)

  // Clientes frecuentes
  const clienteMap = {}
  ventas.filter(v=>v.cliente&&v.cliente.trim()).forEach(v => {
    if (!clienteMap[v.cliente]) clienteMap[v.cliente] = { compras:0, total:0, ultimo:v.fecha }
    clienteMap[v.cliente].compras++; clienteMap[v.cliente].total += v.total
    if (v.fecha > clienteMap[v.cliente].ultimo) clienteMap[v.cliente].ultimo = v.fecha
  })
  const topClientes = Object.entries(clienteMap).map(([nombre,r])=>({nombre,...r})).sort((a,b)=>b.total-a.total).slice(0,5)

  const chartData = decantGanancias.filter(d=>d.gananciaMes>0).map(d=>({
    name: d.nombre.length>12?d.nombre.slice(0,12)+'…':d.nombre,
    ganancia: Math.round(d.gananciaMes)
  }))

  // ---- Resumen de hoy e inventario (datos reales; en cero si aún no hay registros) ----
  const hoy              = hoyRD()
  const ventasHoy        = ventas.filter(v => v.fecha === hoy)
  const totalHoy         = ventasHoy.reduce((s,v) => s+(v.total||0), 0)
  const nVentasHoy       = new Set(ventasHoy.map(v => v.comprobante_id || v.id)).size
  const perfumesActivos  = perfumes.filter(p => p.estado === 'Activo')
  const unidadesPerf     = perfumesActivos.reduce((s,p) => s+(p.stock||0), 0)
  const muestrasDec      = decants.reduce((s,d) => s+(d.stock||0), 0)
  const stockBajo = [
    ...perfumesActivos.filter(p => (p.stock||0) <= (p.alerta_stock ?? 2)).map(p => ({ id:'p'+p.id, nombre:p.nombre, stock:p.stock||0, unidad:'uds.' })),
    ...decants.filter(d => (d.stock||0) <= (d.alerta_stock ?? 10)).map(d => ({ id:'d'+d.id, nombre:d.nombre, stock:d.stock||0, unidad:'muestras' })),
  ]
  const ultimasVentas = ventas.slice().sort((a,b) => (b.created_at||'').localeCompare(a.created_at||'')).slice(0,5)

  const esMesActual = mes===now.getMonth()&&anio===now.getFullYear()
  function cambiarMes(dir){
    let m=mes+dir,a=anio
    if(m<0){m=11;a--} if(m>11){m=0;a++}
    setMes(m);setAnio(a)
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Totales de ventas</h1>
      <p className="text-gray-400 text-sm mb-6">Ganancia acumulada real • Stock permanente</p>

      {error && <div className="bg-red-900/30 border border-red-800 text-red-400 text-sm px-4 py-3 rounded-xl mb-4">{error}</div>}

      {/* Resumen de hoy */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
        <div className="card">
          <p className="text-xs text-gray-500 mb-1">Ventas de hoy</p>
          <p className="text-2xl font-bold text-blue-400">{fmt(totalHoy)}</p>
          <p className="text-xs text-gray-600 mt-1">{nVentasHoy} venta{nVentasHoy===1?'':'s'}</p>
        </div>
        <div className="card">
          <p className="text-xs text-gray-500 mb-1">Productos activos</p>
          <p className="text-2xl font-bold text-white">{perfumesActivos.length + decants.length}</p>
          <p className="text-xs text-gray-600 mt-1">{perfumesActivos.length} perfumes · {decants.length} decants</p>
        </div>
        <div className="card">
          <p className="text-xs text-gray-500 mb-1">Unidades disponibles</p>
          <p className="text-2xl font-bold text-white">{unidadesPerf}</p>
          <p className="text-xs text-gray-600 mt-1">perfumes · {muestrasDec} muestras de decant</p>
        </div>
        <div className="card">
          <p className="text-xs text-gray-500 mb-1">Stock bajo</p>
          <p className={`text-2xl font-bold ${stockBajo.length ? 'text-amber-400' : 'text-emerald-400'}`}>{stockBajo.length}</p>
          <p className="text-xs text-gray-600 mt-1">{stockBajo.length ? 'productos por reponer' : 'todo en orden'}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <div className="card">
          <h2 className="text-sm font-semibold text-gray-300 mb-3">Accesos rápidos</h2>
          <div className="flex flex-col gap-2">
            <Link to="/ventas" className="btn-primary text-center">🧾 Registrar venta</Link>
            <Link to="/perfumes" className="btn-secondary text-center">💎 Registrar producto</Link>
            <Link to="/movimientos" className="btn-secondary text-center">📋 Ver movimientos</Link>
          </div>
        </div>
        <div className="card">
          <h2 className="text-sm font-semibold text-gray-300 mb-3">Últimas ventas</h2>
          {!cargado ? <p className="text-xs text-gray-600">Cargando...</p> : ultimasVentas.length ? (
            <div className="space-y-2">
              {ultimasVentas.map(v => (
                <div key={v.id} className="flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <p className="text-gray-200 truncate">{v.nombre}</p>
                    <p className="text-gray-600">{fechaLegible(v.fecha)} · {v.tipo}</p>
                  </div>
                  <span className="text-blue-400 font-semibold ml-2">{fmt(v.total)}</span>
                </div>
              ))}
            </div>
          ) : <p className="text-xs text-gray-600">Aún no hay ventas registradas.</p>}
        </div>
        <div className="card">
          <h2 className="text-sm font-semibold text-gray-300 mb-3">Productos con inventario bajo</h2>
          {!cargado ? <p className="text-xs text-gray-600">Cargando...</p> : stockBajo.length ? (
            <div className="space-y-2 max-h-40 overflow-auto">
              {stockBajo.map(x => (
                <div key={x.id} className="flex items-center justify-between text-xs">
                  <span className="text-gray-200 truncate">{x.nombre}</span>
                  <span className={`font-bold ml-2 ${x.stock<=0?'text-red-400':'text-amber-400'}`}>{x.stock<=0?'Agotado':`${x.stock} ${x.unidad}`}</span>
                </div>
              ))}
            </div>
          ) : <p className="text-xs text-gray-600">Ningún producto con inventario bajo.</p>}
        </div>
      </div>

      {/* Selector mes */}
      <div className="card mb-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <button onClick={()=>cambiarMes(-1)} className="w-8 h-8 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 flex items-center justify-center text-lg">‹</button>
            <div className="text-center min-w-[160px]">
              <p className="text-lg font-bold text-white">{MESES[mes]} {anio}</p>
              {esMesActual&&<p className="text-xs text-brand-400">Mes actual</p>}
            </div>
            <button onClick={()=>cambiarMes(1)} disabled={esMesActual} className="w-8 h-8 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 flex items-center justify-center text-lg disabled:opacity-30 disabled:cursor-not-allowed">›</button>
          </div>
          {!esMesActual&&<button onClick={()=>{setMes(now.getMonth());setAnio(now.getFullYear())}} className="text-xs bg-brand-900/50 text-brand-400 border border-brand-800 px-3 py-1.5 rounded-lg hover:bg-brand-800 transition-colors">Ir al mes actual</button>}
          <p className="text-xs text-gray-500">{ventasMes.length} ventas en {MESES[mes]}</p>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          {label:'Ventas del mes',  value:ventasMes.length,  color:'text-white'},
          {label:'Ingresos',        value:fmt(totalIngresos),color:'text-blue-400'},
          {label:'Costos',          value:fmt(totalCostosMes),color:'text-amber-400'},
          {label:'Ganancia real',   value:fmt(totalGanancia),color:'text-emerald-400'},
        ].map(k=>(
          <div key={k.label} className="card">
            <p className="text-xs text-gray-500 mb-1">{k.label}</p>
            <p className={`text-2xl font-bold ${k.color}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* 60/40 */}
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div className="card border-emerald-800 bg-emerald-950/30">
          <p className="text-xs text-emerald-500 mb-1">🔄 Reinversión (60%) — {MESES[mes]}</p>
          <p className="text-3xl font-bold text-emerald-400">{fmt(totalGanancia*0.6)}</p>
          <p className="text-xs text-gray-500 mt-1">Para seguir comprando inventario</p>
        </div>
        <div className="card border-amber-800 bg-amber-950/30">
          <p className="text-xs text-amber-500 mb-1">💵 Para ti (40%) — {MESES[mes]}</p>
          <p className="text-3xl font-bold text-amber-400">{fmt(totalGanancia*0.4)}</p>
          <p className="text-xs text-gray-500 mt-1">Tu ganancia personal</p>
        </div>
      </div>

      {/* Gráfica */}
      {chartData.length>0&&(
        <div className="card mb-6">
          <h2 className="text-sm font-semibold text-gray-300 mb-4">Ganancia decants — {MESES[mes]}</h2>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={chartData}>
              <XAxis dataKey="name" tick={{fill:'#6b7280',fontSize:11}}/>
              <YAxis tick={{fill:'#6b7280',fontSize:11}}/>
              <Tooltip formatter={v=>fmt(v)} contentStyle={{background:'#111827',border:'1px solid #374151',borderRadius:8,color:'#f9fafb'}}/>
              <Bar dataKey="ganancia" radius={[6,6,0,0]}>
                {chartData.map((_,i)=><Cell key={i} fill="#9a2fc0"/>)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Decants + Perfumes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <div className="card">
          <h2 className="text-sm font-semibold text-gray-300 mb-1">🧪 Decants — {MESES[mes]}</h2>
          <p className="text-xs text-gray-600 mb-3">La ganancia se acumula globalmente hasta cubrir el costo</p>
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-gray-500 border-b border-gray-800">
              <th className="text-left pb-2">Perfume</th>
              <th className="text-right pb-2">Mes</th>
              <th className="text-right pb-2">Acum.</th>
              <th className="text-right pb-2">Gan. mes</th>
            </tr></thead>
            <tbody>
              {decantGanancias.length ? decantGanancias.map(d=>(
                <tr key={d.id} className="border-b border-gray-800/50 last:border-0">
                  <td className="py-2.5">
                    <div className="font-medium text-gray-200 text-xs">{d.nombre}</div>
                    <div className="text-xs mt-0.5">
                      {d.gananciaAcum>=0
                        ?<span className="text-emerald-600">✓ Costo cubierto</span>
                        :<span className="text-amber-600">Faltan {fmt(Math.abs(d.gananciaAcum))}</span>}
                    </div>
                  </td>
                  <td className="py-2.5 text-right text-blue-400 text-xs">{fmt(d.recaudadoMes)}</td>
                  <td className="py-2.5 text-right text-xs">
                    <span className={d.gananciaAcum>=0?'text-emerald-400':'text-red-400'}>
                      {d.gananciaAcum>=0?fmt(d.gananciaAcum):`-${fmt(Math.abs(d.gananciaAcum))}`}
                    </span>
                  </td>
                  <td className="py-2.5 text-right font-bold text-xs">
                    {d.gananciaMes>=0
                      ?<span className="text-emerald-400">{fmt(d.gananciaMes)}</span>
                      :<span className="text-red-400">-{fmt(Math.abs(d.gananciaMes))}</span>}
                  </td>
                </tr>
              )):<tr><td colSpan={4} className="text-center text-gray-600 py-6 text-xs">Sin ventas de decants</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="card">
          <h2 className="text-sm font-semibold text-gray-300 mb-4">💎 Perfumes completos — {MESES[mes]}</h2>
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-gray-500 border-b border-gray-800">
              <th className="text-left pb-2">Perfume</th>
              <th className="text-center pb-2">Uds.</th>
              <th className="text-right pb-2">Recaudado</th>
              <th className="text-right pb-2">Ganancia</th>
            </tr></thead>
            <tbody>
              {rankingMes.filter(r=>r.tipo==='Perfume Completo').length
                ? rankingMes.filter(r=>r.tipo==='Perfume Completo').map(r=>(
                  <tr key={r.nombre} className="border-b border-gray-800/50 last:border-0">
                    <td className="py-2.5 font-medium text-gray-200">{r.nombre}</td>
                    <td className="py-2.5 text-center text-gray-400">{r.uds}</td>
                    <td className="py-2.5 text-right text-blue-400">{fmt(r.total)}</td>
                    <td className="py-2.5 text-right text-emerald-400 font-bold">
                      {fmt(ventasMes.filter(v=>v.nombre===r.nombre&&v.tipo==='Perfume Completo').reduce((s,v)=>s+(v.ganancia||0),0))}
                    </td>
                  </tr>
                ))
                :<tr><td colSpan={4} className="text-center text-gray-600 py-6 text-xs">Sin ventas de perfumes</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Más vendidos */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <div className="card">
          <h2 className="text-sm font-semibold text-gray-300 mb-4">📈 Más vendidos — {MESES[mes]}</h2>
          {rankingMes.length ? (
            <div className="space-y-3">
              {rankingMes.map((r,i)=>(
                <div key={r.nombre} className="flex items-center gap-3">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${i===0?'bg-amber-500 text-black':i===1?'bg-gray-400 text-black':i===2?'bg-amber-700 text-white':'bg-gray-800 text-gray-400'}`}>{i+1}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium text-gray-200 truncate">{r.nombre}</span>
                      <span className="text-sm font-bold text-blue-400 ml-2">{fmt(r.total)}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex-1 bg-gray-800 rounded-full h-1.5">
                        <div className="bg-brand-500 h-1.5 rounded-full" style={{width:`${(r.total/rankingMes[0].total)*100}%`}}/>
                      </div>
                      <span className="text-xs text-gray-500">{r.uds} uds.</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ):<p className="text-xs text-gray-600 text-center py-4">Sin ventas en {MESES[mes]}</p>}
        </div>

        <div className="card">
          <h2 className="text-sm font-semibold text-gray-300 mb-4">🏆 Más vendidos — Histórico</h2>
          {rankingHist.length ? (
            <div className="space-y-3">
              {rankingHist.map((r,i)=>(
                <div key={r.nombre} className="flex items-center gap-3">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${i===0?'bg-amber-500 text-black':i===1?'bg-gray-400 text-black':i===2?'bg-amber-700 text-white':'bg-gray-800 text-gray-400'}`}>{i+1}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-medium text-gray-200 truncate">{r.nombre}</span>
                      <span className="text-sm font-bold text-blue-400 ml-2">{fmt(r.total)}</span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex-1 bg-gray-800 rounded-full h-1.5">
                        <div className="bg-emerald-600 h-1.5 rounded-full" style={{width:`${(r.total/rankingHist[0].total)*100}%`}}/>
                      </div>
                      <span className="text-xs text-gray-500">{r.uds} uds.</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ):<p className="text-xs text-gray-600 text-center py-4">Sin ventas registradas</p>}
        </div>
      </div>

      {/* Clientes frecuentes */}
      <div className="card">
        <h2 className="text-sm font-semibold text-gray-300 mb-4">👥 Clientes frecuentes — Histórico</h2>
        {topClientes.length ? (
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-gray-500 border-b border-gray-800">
              <th className="text-left pb-2 pr-3">#</th>
              <th className="text-left pb-2 pr-3">Cliente</th>
              <th className="text-center pb-2 pr-3">Compras</th>
              <th className="text-right pb-2 pr-3">Total gastado</th>
              <th className="text-right pb-2">Última compra</th>
            </tr></thead>
            <tbody>
              {topClientes.map((c,i)=>(
                <tr key={c.nombre} className="border-b border-gray-800/50 last:border-0 hover:bg-gray-800/20 transition-colors">
                  <td className="py-3 pr-3">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${i===0?'bg-amber-500 text-black':i===1?'bg-gray-400 text-black':i===2?'bg-amber-700 text-white':'bg-gray-800 text-gray-400'}`}>{i+1}</div>
                  </td>
                  <td className="py-3 pr-3 font-medium text-gray-100">{c.nombre}</td>
                  <td className="py-3 pr-3 text-center">
                    <span className="bg-brand-900/50 text-brand-400 border border-brand-800 text-xs px-2 py-0.5 rounded-full">{c.compras} compra{c.compras>1?'s':''}</span>
                  </td>
                  <td className="py-3 pr-3 text-right font-bold text-emerald-400">{fmt(c.total)}</td>
                  <td className="py-3 text-right text-gray-500 text-xs">{c.ultimo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ):<p className="text-xs text-gray-600 text-center py-6">Registra ventas con nombre de cliente para ver estadísticas</p>}
      </div>
    </div>
  )
}
