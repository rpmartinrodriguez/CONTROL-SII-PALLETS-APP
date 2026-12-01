import React,{useEffect,useMemo,useState} from 'react';
import {auth} from '../firebase';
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

export default function GestionCPallet({collectItems=[],online=true,onGoQuotes,onGoIVA,onGoCobros,onOpenAccount,origenCotizacion,onConsumirCotizacion}){
  const [tab,setTab]=useState('panel');
  const [buscar,setBuscar]=useState('');
  const [cuentaAbierta,setCuentaAbierta]=useState('');
  const [borrador,setBorrador]=useState(inicialGuardado);
  const [aviso,setAviso]=useState('');
  const [arca,setArca]=useState(null);
  const [arcaError,setArcaError]=useState('');
  const [loadingArca,setLoadingArca]=useState(false);
  const [cotejo,setCotejo]=useState(false);
  useEffect(()=>{
    if(!origenCotizacion)return;
    try{
      setBorrador(prev=>crearBorradorDesdeCotizacion(origenCotizacion,prev));
      setTab('facturacion');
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
  const tabs=[['panel','Panel empresarial'],['facturacion','Facturación ARCA'],['cuentas','Cuentas corrientes']];
  const kpis=[
    ['Registrado en Cobros',cartera.totales.registradosCentavos,'Importes históricos cargados'],
    ['Cartera pendiente',cartera.totales.saldosCentavos,'Saldo que resta cobrar'],
    ['Cartera vencida',cartera.totales.vencidosCentavos,'Facturas y comprobantes atrasados'],
    ['Próximos 7 días',cartera.totales.proximosCentavos,'Vencen hoy o dentro de la semana']
  ];
  const input='w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-300';
  const buttonSecondary='rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50';
  return <div className="animate-fade-in space-y-5 px-2 sm:px-0">
    <header className="rounded-2xl bg-slate-900 p-5 sm:p-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-widest font-bold text-sky-300">CPallet · Gestión empresarial · Rama de prueba</p>
          <h1 className="text-xl sm:text-2xl font-black mt-2">Centro de operaciones</h1>
          <p className="text-sm text-slate-300 mt-2">Unificá facturación, seguimiento de clientes y posición de cobranzas sin perder los módulos anteriores.</p>
        </div>
        <span className="bg-slate-800 rounded-full border border-slate-700 px-3 py-1.5 text-xs font-bold">Etapa 1 · Base operativa</span>
      </div>
    </header>
    <div role="tablist" aria-label="Secciones de gestión CPallet" className="grid grid-cols-1 sm:grid-cols-3 gap-2">
      {tabs.map(([id,label])=><button type="button" role="tab" aria-selected={tab===id} key={id}
        onClick={()=>setTab(id)}
        className={'rounded-xl px-3 py-3 text-sm font-extrabold border '+(tab===id?
          'bg-blue-800 border-blue-800 text-white':'bg-white border-slate-200 text-slate-700 hover:bg-slate-50')}>
        {label}
      </button>)}
    </div>

    {tab==='panel'&&<section role="tabpanel" className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {kpis.map(([title,value,detail],i)=><div key={title} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{title}</p>
          <strong className={'block text-xl sm:text-2xl mt-2 tabular-nums '+(i===2?'text-rose-700':'text-slate-900')}>{pesosGestion(value/100)}</strong>
          <p className="text-xs text-slate-500 mt-1">{detail}</p>
        </div>)}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-black text-slate-900">Circuito comercial</h2>
          <p className="text-sm text-slate-600">Cotización → aprobación / OC → preparación de factura → autorización ARCA → cuenta corriente → cobro.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonSecondary} onClick={onGoQuotes}>Abrir Cotizaciones</button>
            <button type="button" className={buttonSecondary} onClick={()=>setTab('facturacion')}>Preparar factura</button>
            <button type="button" className={buttonSecondary} onClick={()=>setTab('cuentas')}>Ver cuentas corrientes</button>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
          <h2 className="text-base font-black text-slate-900">Situación financiera</h2>
          <p className="text-sm text-slate-600">{cartera.totales.conSaldo} de {cartera.totales.clientes} clientes tienen saldo pendiente.</p>
          <p className="text-sm text-slate-600">El importe de «Registrado en Cobros» incluye registros históricos manuales y no acredita, por sí solo, emisión fiscal ante ARCA.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonSecondary} onClick={onGoCobros}>Abrir cobranzas actuales</button>
            <button type="button" className={buttonSecondary} onClick={onGoIVA}>Ver análisis de IVA</button>
          </div>
        </div>
      </div>
    </section>}

    {tab==='cuentas'&&<section role="tabpanel" className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="font-black text-lg text-slate-900">Cuentas corrientes · Clientes</h2>
        <p className="text-sm text-slate-600 mt-1">Vista ampliada de los mismos datos de Cobros. No duplica registros ni modifica Firebase.</p>
        <div className="flex flex-wrap gap-2 mt-4">
          <input className={input+' flex-1 min-w-[210px]'} type="search" aria-label="Buscar cliente o factura"
            placeholder="Buscar cliente o comprobante…" value={buscar} onChange={e=>setBuscar(e.target.value)}/>
          <button type="button" onClick={onGoCobros} className={buttonSecondary}>Abrir cobranza operativa</button>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {[['Clientes',cartera.totales.clientes],['Con deuda',cartera.totales.conSaldo],
          ['Saldo pendiente',pesosGestion(cartera.totales.saldosCentavos/100)],
          ['Vencido',pesosGestion(cartera.totales.vencidosCentavos/100)]].map(([label,val])=>
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-3">
            <p className="text-xs text-slate-500 font-bold">{label}</p>
            <p className="text-base font-black text-slate-900 mt-1 break-words">{val}</p>
          </div>)}
      </div>
      {!clientes.length?<p className="rounded-xl bg-white border border-slate-200 p-5 text-sm text-slate-500">No se encontraron clientes para esta búsqueda.</p>:
      <div className="space-y-3">
        {clientes.map(c=>{
          const abierto=cuentaAbierta===c.id;
          return <article key={c.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <button type="button" onClick={()=>setCuentaAbierta(abierto?'':c.id)}
              aria-expanded={abierto} className="w-full text-left p-4 sm:p-5 flex flex-wrap justify-between items-center gap-3 hover:bg-slate-50">
              <div className="min-w-0">
                <strong className="text-base font-black text-slate-900 break-words">{c.cliente}</strong>
                <p className="text-xs text-slate-500 mt-1">{c.comprobantes.length} comprobantes · {c.pendientes} pendientes · {c.vencidos} vencidos</p>
              </div>
              <div className="text-right">
                <span className="block text-xs text-slate-500 font-bold">Saldo</span>
                <strong className={'text-lg tabular-nums '+(c.saldoCentavos>0?'text-rose-700':'text-emerald-700')}>
                  {pesosGestion(c.saldoCentavos/100)}
                </strong>
              </div>
            </button>
            {abierto&&<div className="border-t border-slate-200 p-3 sm:p-4 space-y-3">
              <div className="flex flex-wrap gap-2 text-xs font-bold">
                <span className="rounded-lg bg-slate-100 text-slate-700 p-2">Registrado: {pesosGestion(c.facturadoCentavos/100)}</span>
                <span className="rounded-lg bg-emerald-50 text-emerald-800 p-2">Cobrado: {pesosGestion(c.cobradoCentavos/100)}</span>
                <span className="rounded-lg bg-rose-50 text-rose-800 p-2">Vencido: {pesosGestion(c.vencidoCentavos/100)}</span>
                <span className="rounded-lg bg-amber-50 text-amber-800 p-2">1–7 días: {pesosGestion(c.antiguedadCentavos.de1a7/100)}</span>
                <span className="rounded-lg bg-amber-50 text-amber-800 p-2">8–30 días: {pesosGestion(c.antiguedadCentavos.de8a30/100)}</span>
                <span className="rounded-lg bg-rose-50 text-rose-800 p-2">Más de 30 días: {pesosGestion(c.antiguedadCentavos.mas30/100)}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-xs border-collapse">
                  <thead className="bg-slate-100 text-slate-700"><tr>
                    <th className="text-left p-2">Comprobante</th><th className="text-left p-2">Vencimiento</th>
                    <th className="text-left p-2">Estado</th><th className="text-right p-2">Original</th>
                    <th className="text-right p-2">Cobrado</th><th className="text-right p-2">Saldo</th>
                  </tr></thead>
                  <tbody>{c.comprobantes.map((p,i)=><tr key={p.id||i} className="border-b border-slate-100">
                    <td className="p-2 font-bold">{p.numero}</td>
                    <td className="p-2">{fechaAR(p.vencimiento)}</td>
                    <td className={'p-2 '+(p.saldoCentavos>0&&p.diasAtraso>0?'text-rose-700 font-extrabold':'text-slate-600')}>
                      {p.saldoCentavos===0?'Saldado':p.diasAtraso===null?'Sin fecha':p.diasAtraso>0?
                        'Vencido '+p.diasAtraso+' d':p.diasAtraso===0?'Vence hoy':'En término'}
                    </td>
                    <td className="p-2 text-right">{pesosGestion(p.facturadoCentavos/100)}</td>
                    <td className="p-2 text-right">
                      {pesosGestion(p.cobradoCentavos/100)}
                      {p.cobradoCentavos>0&&<div className="mt-1 text-[10px] font-normal text-slate-500 space-y-1">
                        {p.cobros.length?p.cobros.map((c,i)=><div key={i} className="border-t border-dashed border-slate-200 pt-1">
                          {fechaCobro(c.date)} · {medioCobro(c.method)} · {pesosGestion(c.amount)}
                          {c.proof?' · '+c.proof:''}
                        </div>):<span>Sin desglose histórico</span>}
                      </div>}
                    </td>
                    <td className="p-2 text-right font-black">{pesosGestion(p.saldoCentavos/100)}</td>
                  </tr>)}</tbody>
                </table>
              </div>
              <div className="flex justify-end"><button type="button" className={buttonSecondary} onClick={()=>onOpenAccount(c.cliente)}>
                Ir a Cobros · {c.cliente}
              </button></div>
            </div>}
          </article>;
        })}
      </div>}
    </section>}

    {tab==='facturacion'&&<section role="tabpanel" className="space-y-4">
      <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-950">
        <strong>Integración ARCA en preparación.</strong> Este formulario genera únicamente borradores locales.
        La emisión fiscal y la obtención de CAE no se ejecutan ni se simulan como autorizadas hasta completar homologación, certificados, punto de venta y controles del servidor.
      </div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <article className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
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

        <article className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <h2 className="font-black text-lg text-slate-900">Borrador de factura</h2>
          {borrador.referenciaCotizacion&&<div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-xs text-emerald-900">
            <strong>Origen: Cotización {borrador.referenciaCotizacion}</strong>
            {borrador.notaOC&&<p className="mt-1">OC / referencia comercial: {borrador.notaOC}</p>}
            <p className="mt-1">Los ítems se copiaron como valores comerciales NETOS. Verificá sus impuestos y la condición fiscal; no se generó una factura ARCA.</p>
          </div>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
          </div>
          <div className="space-y-2 border-t border-slate-100 pt-3">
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
          </div>
          <div className="rounded-xl bg-slate-100 p-3 text-xs text-slate-700 space-y-1">
            <p>Neto estimado: <strong>{pesosGestion(revision.netoCentavos/100)}</strong></p>
            <p>IVA estimado 21%: <strong>{pesosGestion(revision.ivaEstimadoCentavos/100)}</strong></p>
            <p className="text-sm font-black">Total preliminar: {pesosGestion(revision.totalEstimadoCentavos/100)}</p>
            <p className="text-amber-800">Cálculo comercial preliminar, no determina todavía alícuotas fiscales.</p>
          </div>
          <div className="space-y-1">
            {revision.errores.slice(0,5).map((err,i)=><p key={i} className="text-xs text-amber-800">• {err}</p>)}
          </div>
          {aviso&&<p role="status" className="rounded-lg bg-blue-50 border border-blue-100 p-3 text-sm text-blue-900">{aviso}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={guardarBorrador}
              className="rounded-xl bg-blue-800 text-white px-4 py-3 text-sm font-black hover:bg-blue-900">Guardar borrador local</button>
            <button type="button" onClick={recuperar} className={buttonSecondary}>Recuperar</button>
            <button type="button" onClick={limpiar} className={buttonSecondary}>Limpiar</button>
          </div>
          <button type="button" disabled aria-disabled="true"
            title="Falta conectar y homologar la emisión fiscal WSFEv1"
            className="w-full rounded-xl bg-slate-200 text-slate-500 font-extrabold p-3 cursor-not-allowed">
            Emitir factura y obtener CAE · Próxima etapa
          </button>
        </article>
      </div>
    </section>}
  </div>;
}
