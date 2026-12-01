import React,{useMemo} from 'react';
import {hoyGestion,pesosGestion} from '../utils/gestionCPallet';
import {IconBriefcase,IconFileText,IconWallet,IconTrendingUp,IconLayers,IconBox,IconSearch} from '../components/Icons';

const money=n=>pesosGestion(n/100);
const dateNow=()=>new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Buenos_Aires',
  day:'2-digit',month:'long',year:'numeric'}).format(new Date());
const resumenMes=(facturas,hoy=hoyGestion())=>{
  const ym=hoy.slice(0,7);
  const inMonth=facturas.filter(item=>String(item.issueDate||'').startsWith(ym));
  return inMonth.reduce((a,i)=>a+Math.round((Number(i.amount)||0)*100),0);
};
export default function PanelCPallet({
  cartera,collectItems=[],pagosAvanzados,
  onCotizaciones,onFactura,onCuentas,onCobros,onPagos,onIVA
}){
  const recientes=useMemo(()=>[...collectItems].filter(x=>x).sort((a,b)=>
    String(b.issueDate||b.dueDate||'').localeCompare(String(a.issueDate||a.dueDate||''))).slice(0,5),[collectItems]);
  const vencidos=useMemo(()=>cartera.clientes.filter(c=>c.vencidoCentavos>0).slice(0,5),[cartera]);
  const pagosPendientes=useMemo(()=>pagosAvanzados?.ready?(
    pagosAvanzados.items||[]).filter(i=>String(i.estado||'').toUpperCase()!=='PAGADO')
    .reduce((sum,i)=>sum+Math.round((Number(i.importe)||0)*100),0):null,[pagosAvanzados]);
  const cards=[
    {titulo:'Registrado este mes',dato:money(resumenMes(collectItems)),descripcion:'Comprobantes de Cobros · no acredita emisión ARCA',icon:IconFileText},
    {titulo:'Cartera pendiente',dato:money(cartera.totales.saldosCentavos),descripcion:cartera.totales.conSaldo+' clientes con saldo',icon:IconWallet},
    {titulo:'Deuda vencida',dato:money(cartera.totales.vencidosCentavos),descripcion:cartera.clientes.filter(c=>c.vencidoCentavos>0).length+' clientes a revisar',icon:IconTrendingUp,urgente:true},
    {titulo:'Pagos pendientes',dato:pagosPendientes===null?'Sin sincronizar':money(pagosPendientes),
      descripcion:'Compromisos del módulo Pagos',icon:IconBriefcase}
  ];
  const quick=[
    {label:'Nueva cotización',detalle:'Preparar propuesta comercial',Icon:IconFileText,action:onCotizaciones},
    {label:'Preparar factura',detalle:'Borrador ARCA · Sin emitir',Icon:IconBriefcase,action:onFactura},
    {label:'Cuentas corrientes',detalle:'Deuda y pagos por cliente',Icon:IconWallet,action:onCuentas},
    {label:'Registrar cobro',detalle:'Ir a facturas pendientes',Icon:IconBox,action:onCobros}
  ];
  return <section role="tabpanel" aria-label="Panel empresarial CPallet" className="space-y-5">
    <div className="cpallet-section-heading">
      <div><p className="cpallet-eyebrow">Visión general</p>
        <h2 className="cpallet-h2">Lo importante, en una pantalla</h2>
        <p className="text-sm text-slate-500 mt-1">{dateNow()} · Indicadores calculados con la información registrada</p>
      </div>
      <button type="button" onClick={onIVA} className="cpallet-btn-quiet">Análisis IVA ↗</button>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-3">
      {cards.map((c,i)=><button key={c.titulo} type="button"
        onClick={i===3?onPagos:i===0?onIVA:i===1||i===2?onCuentas:onCobros}
        className={'cpallet-kpi text-left '+(c.urgente?'cpallet-kpi-alert':'')}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs font-extrabold text-slate-500 uppercase tracking-wide">{c.titulo}</span>
          <c.icon className="w-5 h-5 text-blue-800 shrink-0"/>
        </div>
        <strong className={'block text-xl lg:text-2xl font-black tracking-tight tabular-nums mt-3 break-words '+(c.urgente?'text-rose-700':'text-slate-900')}>{c.dato}</strong>
        <span className="block text-xs text-slate-500 mt-2">{c.descripcion}</span>
      </button>)}
    </div>
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.3fr)_minmax(300px,.9fr)] gap-4">
      <section className="cpallet-panel-card">
        <div className="flex flex-wrap justify-between gap-2 items-center mb-4">
          <div><p className="cpallet-eyebrow">Pendientes</p><h3 className="font-black text-slate-900 text-lg">Requieren atención</h3></div>
          <button type="button" onClick={onCuentas} className="cpallet-link">Ver todas las cuentas ↗</button>
        </div>
        {!vencidos.length?<p className="text-sm text-emerald-800 rounded-xl bg-emerald-50 p-4">
          No aparecen clientes con deuda vencida en los registros cargados.</p>:
        <div className="divide-y divide-slate-100">
          {vencidos.map(c=><button type="button" onClick={onCuentas} key={c.id}
            className="w-full flex items-center justify-between gap-3 py-3 text-left hover:bg-slate-50 rounded-lg px-1">
            <div className="min-w-0">
              <strong className="block text-sm text-slate-900 truncate">{c.cliente}</strong>
              <span className="text-xs text-rose-700">{c.vencidos} comprobante(s) vencido(s)</span>
            </div>
            <strong className="text-sm text-rose-700 tabular-nums shrink-0">{money(c.vencidoCentavos)}</strong>
          </button>)}
        </div>}
        <div className="mt-4 border-t border-slate-100 pt-4 flex flex-wrap gap-2">
          <button type="button" className="cpallet-btn-quiet" onClick={onCotizaciones}>Cotizaciones y OC ↗</button>
          <button type="button" className="cpallet-btn-quiet" onClick={onPagos}>Vencimientos de pagos ↗</button>
        </div>
      </section>
      <section className="cpallet-panel-card">
        <p className="cpallet-eyebrow">Acciones frecuentes</p><h3 className="font-black text-slate-900 text-lg mb-4">¿Qué necesitás hacer?</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
          {quick.map(({label,detalle,Icon,action})=><button type="button" onClick={action} key={label}
            className="cpallet-quick-action">
            <span className="cpallet-quick-icon"><Icon className="w-5 h-5"/></span>
            <span className="flex-1 min-w-0">
              <strong className="block text-sm text-slate-900">{label}</strong>
              <small className="text-xs text-slate-500">{detalle}</small>
            </span>
            <span className="text-slate-400" aria-hidden="true">↗</span>
          </button>)}
        </div>
      </section>
    </div>
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.3fr)_minmax(300px,.9fr)] gap-4">
      <section className="cpallet-panel-card">
        <div className="flex justify-between gap-3 mb-3">
          <div><p className="cpallet-eyebrow">Actividad comercial</p>
            <h3 className="text-lg font-black text-slate-900">Últimos comprobantes registrados</h3></div>
          <button type="button" onClick={onCobros} className="cpallet-link">Ver Cobros ↗</button>
        </div>
        {!recientes.length?<p className="text-sm text-slate-500 py-6">No hay movimientos sincronizados en este dispositivo.</p>:
        <div className="divide-y divide-slate-100">
          {recientes.map((i,idx)=><div key={i.id||idx} className="flex justify-between items-center gap-3 py-3">
            <div className="min-w-0"><strong className="text-sm text-slate-900 truncate block">{i.payee||'Sin cliente'}</strong>
              <p className="text-xs text-slate-500">{i.number||'Sin número'} · {i.issueDate||'Sin fecha'}</p>
            </div>
            <div className="text-right shrink-0"><strong className="text-sm text-slate-900 tabular-nums">{pesosGestion(i.amount)}</strong>
              <p className="text-[11px] text-slate-500">{i.status==='paid'?'Saldado':'Registrado'}</p></div>
          </div>)}
        </div>}
      </section>
      <section className="cpallet-panel-card">
        <p className="cpallet-eyebrow">Circuito de la empresa</p>
        <h3 className="text-lg font-black text-slate-900 mb-3">De una cotización al cobro</h3>
        <ol className="cpallet-process-list">
          <li><strong>Cotizar</strong><span>Cliente, productos y precio</span></li>
          <li><strong>Aprobar / OC</strong><span>Seguimiento comercial</span></li>
          <li><strong>Preparar factura</strong><span>Emisión ARCA pendiente de homologación</span></li>
          <li><strong>Cuenta corriente</strong><span>Deuda, pagos y vencimiento</span></li>
          <li><strong>Cobrar</strong><span>Aplicación y conciliación</span></li>
        </ol>
        <div className="mt-4 text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-200">
          La producción, stock y remitos se integrarán en las siguientes etapas. El panel no inventa pedidos ni facturación fiscal.
        </div>
      </section>
    </div>
  </section>;
}
