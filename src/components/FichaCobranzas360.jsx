import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {IconX,IconPrinter,IconDownload,IconMessage,IconEye,
  IconPencil,IconCheck,IconCalendar,IconFileText,IconChevronLeft} from './Icons';
import {formatMoney} from '../utils/helpers';

const pesosCentavos=n=>formatMoney(n/100);
const fechaAR=value=>{
  const m=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if(m)return m[3]+'/'+m[2]+'/'+m[1];
  const t=new Date(value);
  return value&&!Number.isNaN(t.getTime())?
    new Intl.DateTimeFormat('es-AR',{timeZone:'America/Argentina/Buenos_Aires',day:'2-digit',month:'2-digit',year:'numeric'}).format(t):'Sin fecha';
};
const tabs=[
  {id:'pendientes',titulo:'Pendientes'},
  {id:'vencidas',titulo:'Vencidas'},
  {id:'parciales',titulo:'Parciales'},
  {id:'pagadas',titulo:'Saldadas'},
  {id:'todas',titulo:'Todas'}
];
const estadoFactura=d=>{
  if(d.saldado)return {nombre:'Saldada',css:'is-paid'};
  if(d.atraso===null)return {nombre:'Sin vencimiento',css:'is-undated'};
  if(d.atraso>0)return {nombre:'Vencida · '+d.atraso+' '+(d.atraso===1?'día':'días'),css:'is-overdue'};
  if(d.atraso===0)return {nombre:'Vence hoy',css:'is-today'};
  return {nombre:'Vence en '+(-d.atraso)+' '+(d.atraso===-1?'día':'días'),css:'is-future'};
};

export default function FichaCobranzas360({
  ficha,onClose,onReport,onMarkFull,onMarkPartial,onHistory,onEdit,onAnular,
  online=true,operandoCobro=false
}){
  const [tab,setTab]=useState('pendientes');
  const [filtroNumero,setFiltroNumero]=useState('');
  const [mostrarHistorial,setMostrarHistorial]=useState({});
  const dialog=useRef(null);
  const cerrar=useRef(null);
  const onCloseRef=useRef(onClose);
  onCloseRef.current=onClose;
  useEffect(()=>{
    const previous=document.activeElement;
    const previousOverflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    cerrar.current?.focus();
    const handleKey=e=>{
      if(e.key==='Escape'){e.preventDefault();onCloseRef.current();return;}
      if(e.key!=='Tab'||!dialog.current)return;
      const active=[...dialog.current.querySelectorAll('button:not([disabled]),input:not([disabled]),a[href],select:not([disabled])')]
        .filter(el=>el.getClientRects().length>0);
      if(!active.length)return;
      const first=active[0],last=active[active.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    };
    document.addEventListener('keydown',handleKey);
    return()=>{
      document.body.style.overflow=previousOverflow;
      document.removeEventListener('keydown',handleKey);
      if(previous?.isConnected)previous.focus();
    };
  },[]);
  const documentos=useMemo(()=>{
    if(!ficha)return[];
    const needle=filtroNumero.trim().toLocaleLowerCase('es-AR');
    return ficha.documentos.filter(d=>{
      if(tab==='pagadas'&&!d.saldado)return false;
      if(tab==='pendientes'&&d.saldado)return false;
      if(tab==='vencidas'&&(d.saldado||d.atraso===null||d.atraso<=0))return false;
      if(tab==='parciales'&&!d.parcial)return false;
      if(needle&&!d.numero.toLocaleLowerCase('es-AR').includes(needle))return false;
      return true;
    });
  },[ficha,tab,filtroNumero]);
  if(!ficha)return null;
  const shareWhatsapp=()=>{
    const text='Hola, te contacto desde SII PALLETS por una consulta sobre el estado de cuenta. Gracias.';
    window.open('https://wa.me/?text='+encodeURIComponent(text),'_blank','noopener,noreferrer');
  };
  const accion=(handler,item)=>{onClose();handler(item);};
  return createPortal(
    <div className="sii-c360-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
      <aside ref={dialog} className="sii-c360-drawer" role="dialog" aria-modal="true"
        aria-labelledby="sii-c360-titulo">
        <header className="sii-c360-head">
          <div className="sii-c360-headline">
            <span className="sii-c360-overline">Finanzas / Cobranzas / Cliente</span>
            <h2 id="sii-c360-titulo">{ficha.nombre}</h2>
            <span className="sii-c360-head-sub">{ficha.documentos.length} comprobantes registrados · Ficha de consulta</span>
          </div>
          <button ref={cerrar} type="button" className="sii-c360-close" onClick={onClose}
            aria-label="Cerrar ficha y volver al listado"><IconX className="w-5 h-5"/></button>
        </header>
        <main className="sii-c360-scroll">
          <section className="sii-c360-summary" aria-label="Resumen de la cuenta">
            <div className="sii-c360-kpi is-primary"><small>Saldo pendiente</small>
              <strong>{pesosCentavos(ficha.saldoCentavos)}</strong><span>{ficha.pendientes} comprobantes por cobrar</span></div>
            <div className="sii-c360-kpi is-overdue"><small>Deuda vencida</small>
              <strong>{pesosCentavos(ficha.vencidoCentavos)}</strong><span>{ficha.vencidas} facturas vencidas</span></div>
            <div className="sii-c360-kpi"><small>Abonado registrado</small>
              <strong>{pesosCentavos(ficha.cobradoRegistradoCentavos)}</strong><span>Pagos a cuenta registrados</span></div>
            <div className="sii-c360-kpi"><small>Parciales</small>
              <strong>{ficha.parciales}</strong><span>Facturas con saldo restante</span></div>
          </section>
          <section className="sii-c360-section">
            <div className="sii-c360-section-heading"><h3>Comprobantes del cliente</h3>
              <small>Se muestran todos, aunque tengas filtros aplicados al listado</small></div>
            <nav className="sii-c360-tabs" aria-label="Filtrar los comprobantes del cliente">
              {tabs.map(t=><button type="button" key={t.id}
                onClick={()=>setTab(t.id)} aria-pressed={tab===t.id}
                className={tab===t.id?'is-active':''}>{t.titulo}</button>)}
            </nav>
            <label className="sii-c360-search">
              <IconFileText className="w-4 h-4"/>
              <input type="search" value={filtroNumero} onChange={e=>setFiltroNumero(e.target.value)}
                placeholder="Buscar número de factura o comprobante…"
                aria-label="Filtrar los comprobantes del cliente por número"/>
            </label>
            <div className="sii-c360-invoice-list">
              {documentos.map((d,i)=>{
                const estado=estadoFactura(d);
                const hist=mostrarHistorial[d.id]||false;
                return <article key={d.id+':'+i} className="sii-c360-invoice">
                  <div className="sii-c360-invoice-top">
                    <div><strong className="sii-c360-invoice-number">{d.numero}</strong>
                      <span className="sii-c360-invoice-dates">
                        <IconCalendar className="w-3.5 h-3.5"/>
                        Emisión {fechaAR(d.emision)} · Vence {fechaAR(d.vencimiento)}
                      </span></div>
                    <span className={'sii-c360-chip '+estado.css}>{estado.nombre}</span>
                  </div>
                  <div className="sii-c360-invoice-values">
                    <span><small>Importe original</small><strong>{pesosCentavos(d.originalCentavos)}</strong></span>
                    <span><small>Cobrado a cuenta</small><strong>{pesosCentavos(d.cobradoCentavos)}</strong></span>
                    <span><small>Saldo</small><strong className={d.saldoCentavos>0?'is-open':'is-zero'}>{pesosCentavos(d.saldoCentavos)}</strong></span>
                  </div>
                  {d.cobradoCentavos>0&&<div className="sii-c360-payments">
                    <button type="button" className="sii-c360-payments-toggle"
                      aria-expanded={hist} onClick={()=>setMostrarHistorial(p=>({...p,[d.id]:!p[d.id]}))}>
                      <IconEye className="w-4 h-4"/>{hist?'Ocultar cobros registrados':'Ver detalle de cobros registrados'} ({d.detalle.length})
                    </button>
                    {hist&&(d.detalle.length?
                      <ul>{d.detalle.map((p,j)=><li key={j}>
                        <span>{fechaAR(p.fecha)} · {p.metodo}{p.comprobante?' · Ref. '+p.comprobante:''}</span>
                        <strong>{pesosCentavos(p.importeCentavos)}</strong>
                      </li>)}</ul>:
                      <p className="sii-c360-missing-history">Importe cobrado registrado, sin desglose histórico disponible.</p>)}
                  </div>}
                  {(d.auditoria.anulaciones.length>0||d.auditoria.correcciones.length>0)&&
                    <details className="sii-c360-audit">
                      <summary>Historial administrativo · {d.auditoria.anulaciones.length} anulaciones · {d.auditoria.correcciones.length} correcciones</summary>
                      <div className="sii-c360-audit-items">
                        {d.auditoria.anulaciones.map((a,j)=><p key={'a'+j}>
                          <strong>Anulación · {fechaAR(a.fecha)}</strong>
                          <span>{pesosCentavos(a.importeCentavos)} · {a.pagos} cobro(s) del registro anterior</span>
                        </p>)}
                        {d.auditoria.correcciones.map((a,j)=><p key={'c'+j}>
                          <strong>Corrección · {fechaAR(a.fecha)}</strong>
                          <span>{a.medioAnterior} → {a.medioNuevo} · {pesosCentavos(a.importeAnteriorCentavos)} → {pesosCentavos(a.importeNuevoCentavos)}</span>
                        </p>)}
                      </div>
                    </details>}
                  <div className="sii-c360-invoice-actions">
                    {!d.saldado&&<button type="button" className="is-accent" disabled={!online||operandoCobro}
                      onClick={()=>accion(onMarkFull,d.item)} title="Abrir confirmación del cobro total">
                      <IconCheck className="w-4 h-4"/> Cobrar
                    </button>}
                    {!d.saldado&&<button type="button" disabled={!online||operandoCobro}
                      onClick={()=>accion(onMarkPartial,d.item)}>Cobro parcial</button>}
                    <button type="button" onClick={()=>accion(onHistory,d.item)}>
                      <IconEye className="w-4 h-4"/> Historial
                    </button>
                    <button type="button" onClick={()=>accion(onEdit,d.item)} disabled={!online||operandoCobro}>
                      <IconPencil className="w-4 h-4"/> Editar
                    </button>
                    {d.saldado&&<button type="button" className="is-danger" disabled={!online||operandoCobro}
                      onClick={()=>accion(onAnular,d.item)}>Anular todos los cobros</button>}
                  </div>
                </article>;
              })}
              {!documentos.length&&<div className="sii-c360-no-results">
                No hay comprobantes que coincidan con esta vista.
              </div>}
            </div>
          </section>
          <div className="sii-c360-footnote">
            El saldo sale de los comprobantes actuales de Cobros. El importe abonado refleja los pagos registrados;
            para registros saldados antiguos puede no existir el desglose histórico. Las cotizaciones y los remitos
            todavía no se vinculan automáticamente con esta ficha.
          </div>
        </main>
        <footer className="sii-c360-footer">
          <button type="button" onClick={()=>accion(onReport,'print')}>
            <IconPrinter className="w-4 h-4"/> Imprimir estado
          </button>
          <button type="button" onClick={()=>accion(onReport,'download')}>
            <IconDownload className="w-4 h-4"/> Descargar PDF
          </button>
          <button type="button" onClick={shareWhatsapp}>
            <IconMessage className="w-4 h-4"/> WhatsApp
          </button>
          <button type="button" className="sii-c360-back" onClick={onClose}>
            <IconChevronLeft className="w-4 h-4"/> Volver
          </button>
        </footer>
      </aside>
    </div>,document.body
  );
}
