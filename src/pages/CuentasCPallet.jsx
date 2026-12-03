import React,{useEffect,useMemo,useState} from 'react';
import {pesosGestion} from '../utils/gestionCPallet';
import {resumirSaldosCuentasCorrientes,htmlSaldosCuentasCorrientes} from '../utils/saldosCuentasCorrientes';
import {handleReportAction} from '../utils/helpers';
import {IconSearch,IconPrinter,IconX,IconBriefcase} from '../components/Icons';

const money=value=>pesosGestion(value/100);
const fechaAR=iso=>{
  const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m?m[3]+'/'+m[2]+'/'+m[1]:'—';
};
const fechaPago=iso=>{
  if(/^\d{4}-\d{2}-\d{2}$/.test(String(iso||'')))return fechaAR(iso);
  const d=new Date(iso);
  return Number.isNaN(d.getTime())?'—':new Intl.DateTimeFormat('es-AR',
    {timeZone:'America/Argentina/Buenos_Aires',day:'2-digit',month:'2-digit',year:'numeric'}).format(d);
};
const medio=id=>({transfer:'Transferencia',cash:'Efectivo',cheque:'Cheque',echeq:'E-Cheq'}[id]||id||'Sin medio');
export default function CuentasCPallet({cartera,collectItems=[],onOpenAccount}){
  const [buscar,setBuscar]=useState('');
  const [filtro,setFiltro]=useState('pendientes');
  const [seleccion,setSeleccion]=useState(null);
  const [mensaje,setMensaje]=useState('');
  const filas=useMemo(()=>{
    const needle=buscar.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
    return cartera.clientes.filter(c=>{
      if(filtro==='pendientes'&&c.saldoCentavos<=0)return false;
      if(filtro==='vencidos'&&c.vencidoCentavos<=0)return false;
      if(filtro==='saldados'&&c.saldoCentavos!==0)return false;
      if(!needle)return true;
      const valor=[c.cliente,...c.comprobantes.map(p=>p.numero)].join(' ')
        .normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
      return valor.includes(needle);
    });
  },[cartera,buscar,filtro]);
  const detalle=useMemo(()=>cartera.clientes.find(c=>c.id===seleccion)||null,[cartera,seleccion]);
  useEffect(()=>{
    if(!detalle)return;
    const esc=e=>{if(e.key==='Escape')setSeleccion(null);};
    const old=document.body.style.overflow;
    document.body.style.overflow='hidden';
    window.addEventListener('keydown',esc);
    return()=>{document.body.style.overflow=old;window.removeEventListener('keydown',esc);};
  },[detalle]);
  const imprimirCuenta=cuenta=>{
    setMensaje('');
    const docs=collectItems.filter(i=>{
      const key=String(i.payee||'').trim().replace(/\s+/g,' ').toLocaleUpperCase('es-AR');
      return key===cuenta.id;
    });
    const resumen=resumirSaldosCuentasCorrientes(docs);
    if(!resumen.clientes){setMensaje('Este cliente no tiene facturas pendientes para imprimir.');return;}
    handleReportAction('Estado de cuenta · '+cuenta.cliente,htmlSaldosCuentasCorrientes(resumen),
      'print','CPallet_Estado_Cuenta_'+cuenta.cliente.replace(/[^a-zA-Z0-9]+/g,'_').slice(0,35));
  };
  const tabs=[['pendientes','Con deuda'],['vencidos','Vencidas'],['saldados','Saldadas'],['todas','Todas']];
  return <section role="tabpanel" className="space-y-4" aria-label="Cuentas corrientes CPallet">
    <header className="cpallet-section-heading">
      <div><p className="cpallet-eyebrow">Finanzas / Clientes</p>
        <h2 className="cpallet-h2">Cuentas corrientes</h2>
        <p className="text-sm text-slate-500 mt-1">Saldo, vencimientos y pagos vinculados a cada cliente; sin registros duplicados.</p></div>
      <button type="button" className="cpallet-btn-primary" onClick={()=>onOpenAccount('')}>Ir a Cobranzas ↗</button>
    </header>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[
        ['Clientes',cartera.totales.clientes],
        ['Con deuda',cartera.totales.conSaldo],
        ['Saldo pendiente',money(cartera.totales.saldosCentavos)],
        ['Vencido',money(cartera.totales.vencidosCentavos)]
      ].map(([title,val],i)=><div key={title} className="cpallet-mini-kpi">
        <span>{title}</span><strong className={i===3?'text-rose-700':''}>{val}</strong>
      </div>)}
    </div>
    <div className="cpallet-panel-card p-3 sm:p-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4">
        <label className="cpallet-inline-search"><IconSearch className="w-5 h-5 shrink-0 text-blue-700"/>
          <input type="search" value={buscar} onChange={e=>setBuscar(e.target.value)}
            aria-label="Buscar cliente o factura" placeholder="Buscar cliente, número de factura…" />
        </label>
        <div className="flex gap-1.5 overflow-auto pb-1" role="group" aria-label="Filtrar cuentas corrientes">
          {tabs.map(([id,label])=><button key={id} type="button" onClick={()=>setFiltro(id)}
            aria-pressed={filtro===id} className={'cpallet-filter '+(filtro===id?'cpallet-filter-active':'')}>
            {label}</button>)}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="cpallet-data-table min-w-[660px] w-full">
          <thead><tr><th>Cliente</th><th>Comprobantes</th><th>Estado</th>
            <th className="text-right">Saldo pendiente</th><th className="text-right">Vencido</th><th></th></tr></thead>
          <tbody>
            {filas.map(c=><tr key={c.id}>
              <td><strong className="text-slate-900">{c.cliente}</strong>
                <span className="block text-xs text-slate-500">{c.comprobantes.length} registrados</span></td>
              <td>{c.pendientes} pendientes</td>
              <td>{c.vencidos>0?<span className="cpallet-status cpallet-status-danger">{c.vencidos} vencido(s)</span>:
                c.saldoCentavos>0?<span className="cpallet-status cpallet-status-warning">Por cobrar</span>:
                <span className="cpallet-status cpallet-status-success">Saldado</span>}</td>
              <td className="text-right font-extrabold tabular-nums">{money(c.saldoCentavos)}</td>
              <td className="text-right text-rose-700 font-bold tabular-nums">{money(c.vencidoCentavos)}</td>
              <td className="text-right"><button type="button" className="cpallet-link"
                onClick={()=>setSeleccion(c.id)}>Ver detalle ↗</button></td>
            </tr>)}
          </tbody>
        </table>
      </div>
      {!filas.length&&<p className="text-sm text-slate-500 text-center py-8">No se encontraron cuentas con ese filtro.</p>}
      <p className="text-xs text-slate-500 mt-4">Mostrando {filas.length} de {cartera.totales.clientes} clientes · Elegí «Ver detalle» para consultar el historial.</p>
      {mensaje&&<p role="status" className="text-sm text-amber-800 mt-2">{mensaje}</p>}
    </div>
    {detalle&&<div role="presentation" className="cpallet-drawer-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setSeleccion(null);}}>
      <aside className="cpallet-drawer" role="dialog" aria-modal="true" aria-label={'Cuenta corriente de '+detalle.cliente}>
        <header className="cpallet-drawer-head">
          <div className="min-w-0"><p className="cpallet-eyebrow">Ficha de cuenta corriente</p>
            <h2 className="text-xl font-black text-slate-900 break-words">{detalle.cliente}</h2>
            <p className="text-xs text-slate-500 mt-1">{detalle.comprobantes.length} comprobantes · {detalle.pendientes} pendientes</p></div>
          <button type="button" className="rounded-xl border p-2 border-slate-200 hover:bg-slate-50"
            onClick={()=>setSeleccion(null)} aria-label="Cerrar ficha"><IconX className="w-5 h-5"/></button>
        </header>
        <div className="cpallet-drawer-content">
          <div className="grid grid-cols-2 gap-2">
            {[
              ['Total registrado',detalle.facturadoCentavos],
              ['Cobrado',detalle.cobradoCentavos],
              ['Saldo',detalle.saldoCentavos],
              ['Vencido',detalle.vencidoCentavos]
            ].map(([title,val],i)=><div key={title} className="cpallet-mini-kpi"><span>{title}</span>
              <strong className={i===3?'text-rose-700':''}>{money(val)}</strong></div>)}
          </div>
          <section className="cpallet-panel-card p-3">
            <h3 className="font-black text-slate-900 mb-3 text-sm">Antigüedad de la deuda</h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                ['En término',detalle.antiguedadCentavos.corriente],
                ['1–7 días',detalle.antiguedadCentavos.de1a7],
                ['8–30 días',detalle.antiguedadCentavos.de8a30],
                ['Más de 30 días',detalle.antiguedadCentavos.mas30],
                ['Sin vencimiento',detalle.antiguedadCentavos.sinFecha]
              ].map(([t,v])=><div key={t} className="p-2 rounded-lg bg-slate-50">
                <span className="block text-slate-500">{t}</span>
                <strong className="text-slate-900">{money(v)}</strong>
              </div>)}
            </div>
          </section>
          <section className="space-y-2">
            <h3 className="text-sm font-black text-slate-900">Historial de comprobantes</h3>
            {detalle.comprobantes.map((p,i)=><article key={p.id||i} className="cpallet-invoice-row">
              <div className="flex justify-between items-start gap-3">
                <div><strong className="text-sm text-slate-900">{p.numero}</strong>
                  <p className="text-xs text-slate-500">Vence: {fechaAR(p.vencimiento)}</p></div>
                <span className={p.saldoCentavos>0&&p.diasAtraso>0?'cpallet-status cpallet-status-danger':'cpallet-status cpallet-status-success'}>
                  {p.saldoCentavos===0?'Saldado':p.diasAtraso>0?'Vencido '+p.diasAtraso+' d':'Pendiente'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3 text-xs">
                <div><span className="block text-slate-500">Original</span><strong>{money(p.facturadoCentavos)}</strong></div>
                <div><span className="block text-slate-500">Cobrado</span><strong>{money(p.cobradoCentavos)}</strong></div>
                <div><span className="block text-slate-500">Saldo</span><strong>{money(p.saldoCentavos)}</strong></div>
              </div>
              {p.cobradoCentavos>0&&<div className="mt-2 text-xs text-slate-600 border-t border-slate-100 pt-2">
                {p.cobros.length?p.cobros.map((c,n)=><p key={n} className="py-0.5">
                  {fechaPago(c.date)} · {medio(c.method)} · {pesosGestion(c.amount)}{c.proof?' · '+c.proof:''}
                </p>):<p>No se conserva el desglose histórico de este cobro.</p>}
              </div>}
            </article>)}
          </section>
        </div>
        <footer className="cpallet-drawer-footer">
          <button type="button" className="cpallet-btn-quiet flex items-center justify-center gap-2"
            onClick={()=>imprimirCuenta(detalle)}><IconPrinter className="w-4 h-4"/> Imprimir estado</button>
          <button type="button" className="cpallet-btn-primary flex items-center justify-center gap-2"
            onClick={()=>{setSeleccion(null);onOpenAccount(detalle.cliente);}}>
            <IconBriefcase className="w-4 h-4"/> Ir a cobrar
          </button>
        </footer>
      </aside>
    </div>}
  </section>;
}
