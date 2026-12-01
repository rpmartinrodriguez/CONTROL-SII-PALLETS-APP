import React,{useEffect,useMemo,useState} from 'react';
import {auth} from '../firebase';
import PanelCPallet from './PanelCPallet';
import CuentasCPallet from './CuentasCPallet';
import {cuentasCorrientesGestion,hoyGestion,pesosGestion,revisarBorradorFactura,crearBorradorDesdeCotizacion} from '../utils/gestionCPallet';

const BORRADOR_KEY='sii_cpallet_factura_borrador_v1';
const hoy=hoyGestion();
const iniciar=()=>({
  cliente:'',cuitReceptor:'',condicionIVA:'',tipo:'B',
  puntoVenta:'',fecha:hoy,concepto:'1',
  items:[{descripcion:'',cantidad:'1',precioNeto:''}]
});
const inicialGuardado=()=>{
  try{
    const antiguo=JSON.parse(localStorage.getItem(BORRADOR_KEY)||'null');
    return antiguo?.items&&Array.isArray(antiguo.items)?{...iniciar(),...antiguo}:iniciar();
  }catch{return iniciar();}
};
const arcaItems=[
  ['cuit','CUIT del emisor'],
  ['puntoVenta','Punto de venta Web Services'],
  ['certificado','Certificado digital X.509'],
  ['clavePrivada','Clave privada, solo servidor'],
  ['ambiente','Entorno homologación / producción']
];
const fechaAR=iso=>{
  const m=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m?m[3]+'/'+m[2]+'/'+m[1]:'—';
};
const fechaCobro=iso=>{
  if(/^\d{4}-\d{2}-\d{2}$/.test(String(iso||'')))return fechaAR(iso);
  const d=new Date(iso);
  return Number.isNaN(d.getTime())?'Sin fecha':new Intl.DateTimeFormat('es-AR',{
    timeZone:'America/Argentina/Buenos_Aires',day:'2-digit',month:'2-digit',year:'numeric'
  }).format(d);
};
const medioCobro=id=>({transfer:'Transferencia',cash:'Efectivo',cheque:'Cheque',echeq:'E-Cheq'}[id]||id||'Sin medio');
const arcaLink='https://www.arca.gob.ar/ws/documentacion/ws-factura-electronica.asp';

export default function GestionCPallet({collectItems=[],pagosAvanzados,online=true,pestanaDestino,onGoQuotes,onGoIVA,onGoCobros,onGoPagos,onOpenAccount,origenCotizacion,onConsumirCotizacion}){
  const [tab,setTab]=useState('panel');
  const [pasoFactura,setPasoFactura]=useState(0);
  const [borrador,setBorrador]=useState(inicialGuardado);
  const [aviso,setAviso]=useState('');
  const [arca,setArca]=useState(null);
  const [arcaError,setArcaError]=useState('');
  const [loadingArca,setLoadingArca]=useState(false);
  const [cotejo,setCotejo]=useState(false);
  useEffect(()=>{
    if(pestanaDestino?.tab==='facturacion'||pestanaDestino?.tab==='panel')setTab(pestanaDestino.tab);
  },[pestanaDestino?.tab,pestanaDestino?.clave]);
  useEffect(()=>{
    if(!origenCotizacion)return;
    try{
      setBorrador(prev=>crearBorradorDesdeCotizacion(origenCotizacion,prev));
      setTab('facturacion');
      setPasoFactura(0);
      setAviso('Datos preparados desde la cotización '+origenCotizacion.numero+
        '. Revisá CUIT, condición IVA, tipo de factura y punto de venta antes de emitir. Todavía NO se emitió ningún comprobante fiscal.');
    }catch(error){setAviso(error?.message||'No fue posible preparar la factura.');}
    onConsumirCotizacion?.();
  },[origenCotizacion,onConsumirCotizacion]);
  const cartera=useMemo(()=>cuentasCorrientesGestion(collectItems),[collectItems]);
  const revision=useMemo(()=>revisarBorradorFactura(borrador),[borrador]);
  const clientes=useMemo(()=>{
    const query=buscar.trim().toLowerCase();
    return !query?cartera.clientes:cartera.clientes.filter(c=>c.cliente.toLowerCase().includes(query)||
      c.comprobantes.some(p=>p.numero.toLowerCase().includes(query)));
  },[cartera,buscar]);
  const comprobarArca=async()=>{
    if(!online){setArcaError('Necesitás Internet para revisar la configuración del servidor.');return;}
    if(!auth.currentUser){setArcaError('Iniciá sesión con la cuenta administrativa.');return;}
    setLoadingArca(true);setArcaError('');
    try{
      const token=await auth.currentUser.getIdToken();
      const response=await fetch('/.netlify/functions/arca-status',{
        headers:{Authorization:'Bearer '+token},cache:'no-store'
      });
      const data=await response.json();
      if(!response.ok)throw Error(data.error||'No se pudo verificar ARCA.');
      setArca(data);
    }catch(error){setArcaError(error.message||'Error de conexión con Netlify.');}
    finally{setLoadingArca(false);}
  };
  useEffect(()=>{
    if(tab==='facturacion'&&!cotejo){
      setCotejo(true);
      void comprobarArca();
    }
  },[tab,cotejo]);
  const modificar=(key,value)=>{setBorrador(p=>({...p,[key]:value}));setAviso('');};
  const modificarItem=(idx,key,value)=>{
    setBorrador(prev=>({...prev,items:prev.items.map((i,n)=>n===idx?{...i,[key]:value}:i)}));
    setAviso('');
  };
  const agregarItem=()=>setBorrador(p=>({...p,items:[...p.items,{descripcion:'',cantidad:'1',precioNeto:''}]}));
  const guardarBorrador=()=>{
    try{
      localStorage.setItem(BORRADOR_KEY,JSON.stringify(borrador));
      setAviso('Borrador guardado en este dispositivo. No se generó una factura, CAE ni deuda en cuentas corrientes.');
    }catch(error){setAviso('No se pudo guardar localmente: '+(error?.message||String(error)));}
  };
  const limpiar=()=>{
    if(!window.confirm('¿Descartar los campos actuales? Podés conservar el último borrador guardado.'))return;
    setBorrador(iniciar());setAviso('Formulario limpio. El último borrador guardado no fue borrado.');
  };
  const recuperar=()=>{
    try{
      const saved=JSON.parse(localStorage.getItem(BORRADOR_KEY)||'null');
      if(!saved?.items?.length)throw Error('No hay borrador guardado en este dispositivo.');
      setBorrador({...iniciar(),...saved});setAviso('Borrador local recuperado.');
    }catch(err){setAviso(err?.message||'No se pudo recuperar el borrador.');}
  };
  const tabs=[['panel','Inicio'],['cuentas','Cuentas corrientes'],['facturacion','Facturación ARCA']];
  const input='w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-300';
  const buttonSecondary='rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50';
  return <div className="cpallet-workspace animate-fade-in space-y-5 px-1 sm:px-0">
    <header className="cpallet-v3-hero">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[.2em] font-extrabold text-blue-200">CPallet Business · SII PALLETS</p>
          <h1 className="text-2xl sm:text-3xl font-black mt-1.5 tracking-tight">Un sistema. Toda la operación.</h1>
          <p className="text-sm text-slate-300 mt-1.5">Gestión comercial, financiera y operativa en un mismo lugar.</p>
        </div>
        <span className="cpallet-version-chip">Vista previa · 3.0</span>
      </div>
    </header>
    <div role="tablist" aria-label="Áreas de CPallet" className="cpallet-workspace-tabs">
      {tabs.map(([id,label])=><button type="button" role="tab" aria-selected={tab===id} key={id}
        onClick={()=>setTab(id)}
        className={'cpallet-workspace-tab '+(tab===id?'cpallet-workspace-tab-active':'')}>
        {label}
      </button>)}
    </div>

    {tab==='panel'&&<PanelCPallet cartera={cartera} collectItems={collectItems} pagosAvanzados={pagosAvanzados}
      onCotizaciones={onGoQuotes} onFactura={()=>{setPasoFactura(0);setTab('facturacion');}}
      onCuentas={()=>setTab('cuentas')} onCobros={onGoCobros} onPagos={onGoPagos} onIVA={onGoIVA}/>}
    {tab==='cuentas'&&<CuentasCPallet cartera={cartera} collectItems={collectItems} onOpenAccount={onOpenAccount}/>}

    {tab==='facturacion'&&<section role="tabpanel" className="space-y-4">
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950">
        <strong>Integración ARCA en preparación.</strong> Este formulario genera únicamente borradores locales.
        La emisión fiscal y la obtención de CAE no se ejecutan ni se simulan como autorizadas hasta completar homologación, certificados, punto de venta y controles del servidor.
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.55fr)_minmax(285px,.85fr)] gap-4 items-start">
        <article className="cpallet-panel-card order-2 cpallet-fiscal-status space-y-3">
          <div className="flex flex-wrap gap-2 justify-between">
            <div>
              <h2 className="font-black text-lg text-slate-900">Conexión fiscal segura</h2>
              <p className="text-xs text-slate-500 mt-1">Estado de variables protegidas en Netlify. Ninguna credencial aparece aquí.</p>
            </div>
            <button type="button" onClick={comprobarArca} disabled={loadingArca||!online}
              className={buttonSecondary+' disabled:opacity-50'}>{loadingArca?'Verificando…':'Verificar ARCA'}</button>
          </div>
          {arcaError&&<p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{arcaError}</p>}
          <div className="space-y-2">
            {arcaItems.map(([id,label])=><div key={id} className="flex justify-between gap-2 items-center border-b border-slate-100 py-2">
              <span className="text-sm text-slate-700">{label}</span>
              <span className={'text-xs font-extrabold '+(arca?.configuracion?.[id]?'text-emerald-700':'text-slate-500')}>
                {arca?.configuracion?.[id]?'Configurado':'Pendiente'}
              </span>
            </div>)}
          </div>
          <p className="text-xs text-slate-600">Entorno: <strong>{arca?.ambiente||'Sin verificar'}</strong> · Emisión: <strong>Deshabilitada en esta etapa</strong></p>
          <a href={arcaLink} target="_blank" rel="noreferrer" className="inline-block text-sm font-bold text-blue-700 underline">
            Documentación oficial ARCA WSFEv1
          </a>
          <p className="text-xs text-slate-500">La clave fiscal no se solicita ni se almacena en esta pantalla. Se utilizan certificados digitales y permisos de web services gestionados en ARCA.</p>
        </article>

        <article className="cpallet-panel-card order-1 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div>
              <p className="cpallet-eyebrow">Facturación / Preparación</p>
              <h2 className="font-black text-lg text-slate-900">Borrador de factura</h2>
            </div>
            <span className="text-[11px] font-bold rounded-full bg-blue-50 text-blue-800 px-3 py-1.5 border border-blue-100">
              Paso {pasoFactura+1} de 3
            </span>
          </div>
          <nav className="cpallet-wizard-steps" aria-label="Pasos para preparar factura">
            {['Cliente y datos fiscales','Productos y cantidades','Revisión'].map((nombre,i)=><button
              key={nombre} type="button" onClick={()=>setPasoFactura(i)}
              className={'cpallet-wizard-step '+(pasoFactura===i?'cpallet-wizard-step-active':'')}
              aria-current={pasoFactura===i?'step':undefined}>
              <span className="cpallet-step-number">{i+1}</span>
              <span>{nombre}</span>
            </button>)}
          </nav>
          {borrador.referenciaCotizacion&&<div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-xs text-emerald-900">
            <strong>Origen: Cotización {borrador.referenciaCotizacion}</strong>
            {borrador.notaOC&&<p className="mt-1">OC / referencia comercial: {borrador.notaOC}</p>}
            <p className="mt-1">Los ítems se copiaron como valores comerciales NETOS. Verificá sus impuestos y la condición fiscal; no se generó una factura ARCA.</p>
          </div>}
          {pasoFactura===0&&<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-bold text-slate-700 sm:col-span-2">Cliente / razón social
              <input className={input+' mt-1'} value={borrador.cliente} onChange={e=>modificar('cliente',e.target.value)} placeholder="Razón social"/>
            </label>
            <label className="text-xs font-bold text-slate-700">CUIT receptor
              <input className={input+' mt-1'} value={borrador.cuitReceptor} onChange={e=>modificar('cuitReceptor',e.target.value)} inputMode="numeric" maxLength={13} placeholder="11 dígitos"/>
            </label>
            <label className="text-xs font-bold text-slate-700">Condición frente al IVA
              <select className={input+' mt-1'} value={borrador.condicionIVA} onChange={e=>modificar('condicionIVA',e.target.value)}>
                <option value="">Seleccionar…</option>
                <option value="No especificado">No especificado (revisar)</option>
                <option value="Responsable Inscripto">Responsable inscripto</option>
                <option value="Monotributista">Monotributista</option>
                <option value="Exento">Exento</option>
                <option value="Consumidor Final">Consumidor final</option>
              </select>
            </label>
            <label className="text-xs font-bold text-slate-700">Tipo
              <select className={input+' mt-1'} value={borrador.tipo} onChange={e=>modificar('tipo',e.target.value)}>
                <option value="A">Factura A</option><option value="B">Factura B</option>
              </select>
            </label>
            <label className="text-xs font-bold text-slate-700">Punto de venta WS
              <input type="number" min="1" max="99999" className={input+' mt-1'} value={borrador.puntoVenta}
                onChange={e=>modificar('puntoVenta',e.target.value)} placeholder="N.º"/>
            </label>
            <label className="text-xs font-bold text-slate-700">Fecha del comprobante
              <input type="date" className={input+' mt-1'} value={borrador.fecha} onChange={e=>modificar('fecha',e.target.value)}/>
            </label>
            <label className="text-xs font-bold text-slate-700">Concepto
              <select className={input+' mt-1'} value={borrador.concepto} onChange={e=>modificar('concepto',e.target.value)}>
                <option value="1">Productos</option><option value="2">Servicios</option><option value="3">Productos y servicios</option>
              </select>
            </label>
          </div>}
          {pasoFactura===1&&<div className="space-y-2 border-t border-slate-100 pt-3">
            <h3 className="text-sm font-black text-slate-900">Renglones · precios netos, sin IVA</h3>
            {borrador.items.map((item,i)=><div key={i} className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-2">
              <div className="flex gap-2">
                <input aria-label={'Descripción '+(i+1)} placeholder="Descripción / pallet" className={input+' flex-1 min-w-0'}
                  value={item.descripcion} onChange={e=>modificarItem(i,'descripcion',e.target.value)}/>
                <button type="button" disabled={borrador.items.length===1}
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 text-rose-800 font-bold disabled:opacity-30"
                  onClick={()=>setBorrador(p=>({...p,items:p.items.filter((_,index)=>index!==i)}))}>×</button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs font-bold text-slate-600">Cantidad
                  <input type="number" min="0.001" step="any" className={input+' mt-1'} value={item.cantidad}
                    onChange={e=>modificarItem(i,'cantidad',e.target.value)}/>
                </label>
                <label className="text-xs font-bold text-slate-600">Precio unitario neto
                  <input type="number" min="0" step="0.01" className={input+' mt-1'} value={item.precioNeto}
                    onChange={e=>modificarItem(i,'precioNeto',e.target.value)}/>
                </label>
              </div>
            </div>)}
            <button type="button" onClick={agregarItem} disabled={borrador.items.length>=100} className={buttonSecondary}>+ Agregar producto</button>
            <p className="text-xs text-slate-500">La cantidad y el precio neto se cargan por renglón. La autorización fiscal definirá el impuesto aplicable.</p>
          </div>}
          {pasoFactura===2&&<div className="space-y-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm space-y-2">
              <h3 className="font-black text-slate-900">Datos a revisar</h3>
              <p className="text-slate-600">Cliente: <strong className="text-slate-900">{borrador.cliente||'Sin cargar'}</strong></p>
              <p className="text-slate-600">CUIT: {borrador.cuitReceptor||'Sin cargar'} · IVA: {borrador.condicionIVA||'Sin especificar'}</p>
              <p className="text-slate-600">Comprobante: {borrador.tipo} · PV: {borrador.puntoVenta||'Sin configurar'} · {fechaAR(borrador.fecha)}</p>
              <p className="text-slate-600">Productos: {borrador.items.length} renglón(es)</p>
              {borrador.referenciaCotizacion&&<p className="text-blue-800 text-xs">Cotización origen: {borrador.referenciaCotizacion}</p>}
            </div>
            <div className="rounded-xl bg-slate-100 p-3 text-xs text-slate-700 space-y-1">
            <p>Neto estimado: <strong>{pesosGestion(revision.netoCentavos/100)}</strong></p>
            <p>IVA estimado 21%: <strong>{pesosGestion(revision.ivaEstimadoCentavos/100)}</strong></p>
            <p className="text-sm font-black">Total preliminar: {pesosGestion(revision.totalEstimadoCentavos/100)}</p>
            <p className="text-amber-800">Cálculo comercial preliminar, no determina todavía alícuotas fiscales.</p>
          </div>
          <div className="space-y-1">
            {revision.valido?<p className="text-xs text-emerald-800">Datos comerciales completos para un borrador. La validación fiscal oficial sigue pendiente.</p>:
              revision.errores.slice(0,8).map((err,i)=><p key={i} className="text-xs text-amber-800">• {err}</p>)}
          </div>
          <button type="button" disabled aria-disabled="true"
            title="Falta conectar y homologar la emisión fiscal WSFEv1"
            className="w-full rounded-xl bg-slate-200 text-slate-500 font-extrabold p-3 cursor-not-allowed">
            Emitir factura y obtener CAE · Próxima etapa
          </button>
          </div>}
          {aviso&&<p role="status" className="rounded-lg bg-blue-50 border border-blue-100 p-3 text-sm text-blue-900">{aviso}</p>}
          <div className="cpallet-wizard-footer">
            <div className="flex flex-wrap gap-2">
            <button type="button" onClick={guardarBorrador}
              className="rounded-xl bg-blue-800 text-white px-4 py-3 text-sm font-black hover:bg-blue-900">Guardar borrador local</button>
            <button type="button" onClick={recuperar} className={buttonSecondary}>Recuperar</button>
            <button type="button" onClick={limpiar} className={buttonSecondary}>Limpiar</button>
            </div>
            <div className="flex gap-2">
              {pasoFactura>0&&<button type="button" className={buttonSecondary}
                onClick={()=>setPasoFactura(v=>Math.max(0,v-1))}>← Anterior</button>}
              {pasoFactura<2&&<button type="button" className="cpallet-btn-primary"
                onClick={()=>setPasoFactura(v=>Math.min(2,v+1))}>Siguiente →</button>}
            </div>
          </div>
        </article>
      </div>
    </section>}
  </div>;
}
