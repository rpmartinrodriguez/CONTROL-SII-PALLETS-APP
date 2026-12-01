import React,{useEffect,useMemo,useRef,useState} from 'react';
import CentroNotificaciones from './CentroNotificaciones';
import BuscadorGlobalCPallet from './BuscadorGlobalCPallet';
import {
  IconBriefcase,IconBox,IconDownload,IconFileText,IconLayers,IconSearch,
  IconWallet,IconChevronLeft,IconChevronRight,IconBank,IconPieChart,IconBuilding,
  IconPlus,IconTrendingUp,IconFolder
} from './Icons';
import PushControl from './PushControl';

const grupos=[
  {nombre:'Inicio',items:[
    {id:'gestion',titulo:'Centro de operaciones',Icon:IconBuilding,descripcion:'Panel empresarial, ARCA y cuentas corrientes'}]},
  {nombre:'Comercial',items:[
    {id:'quotesPDF',titulo:'Cotizaciones',Icon:IconFileText,descripcion:'Propuestas, aprobaciones y OC'}]},
  {nombre:'Finanzas',items:[
    {id:'collect',titulo:'Cobranzas',Icon:IconBriefcase,descripcion:'Clientes, facturas y pagos parciales'},
    {id:'pay',titulo:'Pagos',Icon:IconWallet,descripcion:'Compromisos y proveedores'},
    {id:'cashbox',titulo:'Caja',Icon:IconBox,descripcion:'Ingresos y egresos'},
    {id:'wallet',titulo:'Cartera de cheques',Icon:IconBank,descripcion:'Cheques y eCheq'}]},
  {nombre:'Operaciones',items:[
    {id:'pallets',titulo:'Producción y pallets',Icon:IconLayers,descripcion:'Pallets, costos y producción'}]},
  {nombre:'Dirección',items:[
    {id:'balance',titulo:'Balance',Icon:IconTrendingUp,descripcion:'Posición financiera'},
    {id:'billing',titulo:'Análisis de IVA',Icon:IconPieChart,descripcion:'Análisis tributario actual'},
    {id:'migration',titulo:'Respaldo y auditoría',Icon:IconDownload,descripcion:'Migración y respaldos'}]}
];
const accesos=[
  {id:'quote',label:'Nueva cotización',sub:'Preparar propuesta comercial',Icon:IconFileText},
  {id:'invoice',label:'Preparar factura ARCA',sub:'Borrador fiscal, sin emisión',Icon:IconBuilding},
  {id:'collect',label:'Registrar cobranza',sub:'Ir a facturas pendientes',Icon:IconBriefcase},
  {id:'pay',label:'Registrar pago',sub:'Abrir módulo de Pagos',Icon:IconWallet},
  {id:'cash',label:'Movimiento de caja',sub:'Registrar entrada o salida',Icon:IconBox}
];
const mapa=Object.fromEntries(grupos.flatMap(g=>g.items.map(i=>[i.id,{...i,grupo:g.nombre}])));
const pesos=number=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(Number(number)||0);
export default function ProWorkspace({
  mode,onNavigate,onOpenNotification,onQuickAction,onSelectGlobal,
  collectItems=[],payItems=[],pagosAvanzados,searchTerm,setSearchTerm,
  sidebarMinimizado,setSidebarMinimizado,user,onLogout,online=true
}){
  const [pushAbierto,setPushAbierto]=useState(false);
  const [busqueda,setBusqueda]=useState(false);
  const [rapidos,setRapidos]=useState(false);
  const rapidRef=useRef(null);
  useEffect(()=>{
    const key=e=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault();setBusqueda(true);setRapidos(false);
      }else if(e.key==='Escape')setRapidos(false);
    };
    const outside=e=>{if(!rapidRef.current?.contains(e.target))setRapidos(false);};
    window.addEventListener('keydown',key);
    document.addEventListener('pointerdown',outside);
    return()=>{window.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside);};
  },[]);
  const resumen=useMemo(()=>{
    const cobros=collectItems.filter(i=>i.status!=='paid');
    const pag=pagosAvanzados?.ready&&Array.isArray(pagosAvanzados.items)?
      pagosAvanzados.items.filter(i=>String(i.estado||'').toUpperCase()!=='PAGADO'):[];
    const pendientes=cobros.reduce((a,i)=>a+Math.max(0,Number(i.amount||0)-Number(i.paidAmount||0)),0);
    const gastos=pag.reduce((a,i)=>a+Math.max(0,Number(i.importe||0)),0);
    return{pendientes,gastos,diferencia:pendientes-gastos};
  },[collectItems,pagosAvanzados]);
  const actual=mapa[mode]||{titulo:'Centro de operaciones',grupo:'Inicio'};
  return <>
    <aside className="sii-pro-sidebar hidden md:flex cpallet-sidebar" aria-label="Áreas del sistema CPallet">
      <button type="button" className="sii-pro-brand cpallet-brand text-left w-full" onClick={()=>onNavigate('gestion')}
        title="Ir al centro de operaciones">
        <img src="/app-icon.svg" alt="Logo SII PALLETS" className="w-11 h-11 rounded-xl object-contain bg-white p-1 shrink-0"/>
        <span className="sii-sidebar-text min-w-0">
          <strong className="text-lg block tracking-tight leading-tight">CPallet <span className="text-blue-300 font-semibold text-xs">3.0</span></strong>
          <small className="text-[10px] tracking-[.14em] uppercase text-slate-400">SII PALLETS · Business</small>
        </span>
      </button>
      <button type="button" className="sii-sidebar-toggle" onClick={()=>setSidebarMinimizado(v=>!v)}
        aria-label={sidebarMinimizado?'Expandir menú lateral':'Minimizar menú lateral'} aria-expanded={!sidebarMinimizado}
        title={sidebarMinimizado?'Expandir menú':'Minimizar menú'}>
        {sidebarMinimizado?<IconChevronRight className="w-5 h-5"/>:<IconChevronLeft className="w-5 h-5"/>}
        <span className="sii-sidebar-text">Minimizar menú</span>
      </button>
      <nav className="sii-pro-navigation cpallet-navigation" aria-label="Módulos de CPallet">
        {grupos.map(grupo=><div className="cpallet-nav-section" key={grupo.nombre}>
          <p className="sii-pro-nav-label sii-sidebar-text">{grupo.nombre}</p>
          {grupo.items.map(({id,titulo,Icon,descripcion})=><button key={id} type="button"
            onClick={()=>onNavigate(id)} className={'sii-pro-navitem '+(mode===id?'sii-pro-navitem-active':'')}
            aria-current={mode===id?'page':undefined} aria-label={titulo} title={descripcion}>
            <Icon className="w-5 h-5 shrink-0"/>
            <span className="sii-sidebar-text truncate">{titulo}</span>
            {mode===id&&<span className="sii-pro-navdot" aria-hidden="true"/>}
          </button>)}
        </div>)}
      </nav>
      <div className="sii-pro-sidefoot"><span className="sii-pro-live"/>
        <span className="sii-sidebar-text">{online?'RED DISPONIBLE':'SIN CONEXIÓN'}
          <small className="block mt-1 text-slate-400 truncate">{user?.email||'SII PALLETS · Gestión'}</small>
        </span>
      </div>
    </aside>
    <header className="sii-pro-topline cpallet-topbar">
      <div className="flex items-center gap-3 min-w-0">
        <img src="/app-icon.svg" alt="" className="md:hidden h-10 w-10 rounded-xl bg-white p-1 object-contain"/>
        <div className="min-w-0">
          <span className="sii-pro-eyebrow">{actual.grupo} / CPallet</span>
          <p className="text-sm sm:text-base font-black tracking-tight text-slate-900 truncate">{actual.titulo}</p>
        </div>
      </div>
      <div className="cpallet-toolbar flex items-center gap-2">
        <button type="button" onClick={()=>setBusqueda(true)} className="cpallet-global-trigger"
          title="Buscar en todo CPallet · Ctrl + K" aria-label="Abrir buscador global">
          <IconSearch className="w-[18px] h-[18px]"/><span className="hidden xl:inline">Buscar en CPallet</span>
          <span className="hidden xl:inline cpallet-kbd">Ctrl K</span>
        </button>
        <div className="relative" ref={rapidRef}>
          <button type="button" className="cpallet-new-button"
            onClick={()=>setRapidos(v=>!v)} aria-expanded={rapidos} aria-haspopup="menu">
            <IconPlus className="w-4 h-4"/><span className="hidden sm:inline">Nuevo</span>
          </button>
          {rapidos&&<div className="cpallet-quick-menu" role="menu" aria-label="Crear nueva operación">
            <p className="text-[11px] uppercase font-extrabold tracking-widest text-slate-400 px-3 pt-2 pb-1">Acciones rápidas</p>
            {accesos.map(({id,label,sub,Icon})=><button key={id} type="button" role="menuitem"
              onClick={()=>{setRapidos(false);onQuickAction(id);}}
              className="cpallet-quick-item">
              <Icon className="w-5 h-5 text-blue-700 shrink-0"/>
              <span><strong className="block text-sm text-slate-900">{label}</strong>
                <small className="block text-[11px] text-slate-500">{sub}</small>
              </span>
            </button>)}
          </div>}
        </div>
        <span className="sii-pro-connection"><span className="sii-pro-live"/>{online?'En línea':'Sin conexión'}</span>
        <CentroNotificaciones onOpen={onOpenNotification}/>
        <button type="button" onClick={()=>setPushAbierto(v=>!v)}
          className="sii-pro-action cpallet-push-button" aria-label="Configuración de notificaciones push"
          title="Notificaciones push">Push</button>
        {user&&<button type="button" className="sii-pro-action cpallet-exit-button" onClick={onLogout}
          title={'Cerrar sesión de '+(user.email||'SII PALLETS')}>Salir</button>}
      </div>
    </header>
    {pushAbierto&&<PushControl cerrar={()=>setPushAbierto(false)}/>}
    {busqueda&&<BuscadorGlobalCPallet
      cobros={collectItems} pagos={pagosAvanzados?.items||payItems}
      onClose={()=>setBusqueda(false)} onSelect={onSelectGlobal}/>}
    {mode==='collect'&&<div className="sii-pro-hero sii-hero-compact cpallet-finance-strip">
      <div className="sii-finance-board">
        <button type="button" className="sii-finance-collect" onClick={()=>onNavigate('collect')}>
          <span className="sii-finance-label">COBRANZAS PENDIENTES</span>
          <strong className="sii-finance-primary-value">{pesos(resumen.pendientes)}</strong>
        </button>
        <div className="sii-finance-secondary">
          <button type="button" className="sii-finance-small" onClick={()=>onNavigate('pay')}>
            <span className="sii-finance-label">PAGOS PENDIENTES</span>
            <strong className="sii-finance-value">{pesos(resumen.gastos)}</strong>
          </button>
          <div className="sii-finance-small sii-finance-difference">
            <span className="sii-finance-label">DIFERENCIA ESTIMADA</span>
            <strong className={'sii-finance-value '+(resumen.diferencia>=0?'sii-finance-positive':'sii-finance-negative')}>{pesos(resumen.diferencia)}</strong>
          </div>
        </div>
        <p className="sii-finance-footnote">Pendientes estimados, no saldo de caja.</p>
      </div>
    </div>}
    {(mode==='collect'||mode==='wallet'||mode==='expenses')&&<label className="sii-pro-search">
      <IconSearch className="w-5 h-5 text-blue-600 shrink-0"/>
      <input type="search" aria-label="Filtrar registros de esta sección"
        placeholder="Filtrar esta sección por cliente, número o comprobante…"
        value={searchTerm} onChange={e=>setSearchTerm(e.target.value)}/>
      <span className="hidden sm:inline text-xs text-slate-400">Filtro</span>
    </label>}
  </>;
}
