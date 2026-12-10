import React,{useEffect,useMemo,useRef,useState} from 'react';
import CentroNotificaciones from './CentroNotificaciones';
import BuscadorGestion from './BuscadorGestion';
import PushControl from './PushControl';
import {AREAS_GESTION,ACCIONES_RAPIDAS,areaPorModo,moduloPorModo} from '../utils/navegacionGestion';
import {IconSearch,IconPlus,IconChevronDown,IconX,IconFileText,IconWallet,
  IconArrowUpRight} from './Icons';

const pesos=valor=>new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',
  maximumFractionDigits:0}).format(Math.max(0,Number(valor)||0));
const saldo=i=>i.status==='paid'?0:Math.max(0,(Number(i.amount)||0)-(Number(i.paidAmount)||0));

export default function ProWorkspace({
  mode,onNavigate,onOpenNotification,onQuickAction,onSelectSearch,
  collectItems=[],payItems=[],pagosAvanzados,searchTerm,setSearchTerm,
  user,onLogout,online=true
}){
  const [menuAbierto,setMenuAbierto]=useState('');
  const [buscar,setBuscar]=useState(false);
  const [rapidos,setRapidos]=useState(false);
  const [pushAbierto,setPushAbierto]=useState(false);
  const menuRef=useRef(null);
  const actual=areaPorModo(mode),modulo=moduloPorModo(mode);
  const resumen=useMemo(()=>{
    const cobros=collectItems.reduce((s,i)=>s+saldo(i),0);
    const pagos=pagosAvanzados?.ready&&Array.isArray(pagosAvanzados.items)?
      pagosAvanzados.items.filter(i=>!['PAGADO','ANULADO','CANCELADO'].includes(
        String(i.estado||'').toLocaleUpperCase('es-AR'))).reduce((s,i)=>s+Math.max(0,Number(i.importe)||0),0):null;
    return{cobros,pagos};
  },[collectItems,pagosAvanzados]);
  const cerrarMenus=()=>{setMenuAbierto('');setRapidos(false)};
  const navegar=id=>{cerrarMenus();onNavigate(id)};
  useEffect(()=>{
    cerrarMenus();
  },[mode]);
  useEffect(()=>{
    const key=e=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
        e.preventDefault();setBuscar(true);cerrarMenus();
      }else if(e.key==='Escape')cerrarMenus();
    };
    const outside=e=>{if(menuRef.current&&!menuRef.current.contains(e.target))cerrarMenus();};
    document.addEventListener('keydown',key);
    document.addEventListener('pointerdown',outside);
    return()=>{document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside)};
  },[]);
  return <>
    <div className="sii-erp-top" ref={menuRef}>
      <header className="sii-erp-header">
        <button type="button" className="sii-erp-brand" onClick={()=>navegar('home')} title="Ir al Inicio">
          <img src="/app-icon.svg" alt="Logo de SII PALLETS"/>
          <span><strong>SII PALLETS</strong><small>GESTIÓN EMPRESARIAL</small></span>
        </button>
        <div className="sii-erp-head-current">
          <small>{actual.titulo} / Plataforma SII</small>
          <strong>{modulo.titulo}</strong>
        </div>
        <div className="sii-erp-head-actions">
          <button type="button" className="sii-erp-search-trigger" onClick={()=>{setBuscar(true);cerrarMenus()}}
            title="Buscar en toda la aplicación · Ctrl+K" aria-label="Abrir búsqueda global">
            <IconSearch className="w-5 h-5"/><span>Buscar</span><kbd>Ctrl K</kbd>
          </button>
          <div className="sii-erp-action-wrap">
            <button type="button" className="sii-erp-create" onClick={()=>{
                setRapidos(v=>!v);setMenuAbierto('');
              }} aria-haspopup="menu" aria-expanded={rapidos}>
              <IconPlus className="w-4 h-4"/><span>Nuevo</span>
            </button>
            {rapidos&&<div className="sii-erp-floating-menu sii-erp-create-menu" role="menu" aria-label="Crear operación">
              <p>ACCIONES RÁPIDAS</p>
              {ACCIONES_RAPIDAS.map(op=><button type="button" role="menuitem" key={op.id}
                onClick={()=>{cerrarMenus();onQuickAction(op.id);}}>
                <strong>{op.titulo}</strong><small>{op.descripcion}</small>
              </button>)}
            </div>}
          </div>
          <CentroNotificaciones onOpen={onOpenNotification}/>
          <div className="sii-erp-action-wrap sii-erp-push-area">
            <button type="button" className="sii-erp-quiet" onClick={()=>setPushAbierto(v=>!v)}
              aria-label="Opciones de notificaciones push">Push</button>
          </div>
          <span className={'sii-erp-connection '+(!online?'sii-erp-connection-offline':'')}
            title={online?'Con conexión de red':'Modo sin conexión'}>
            <span/>{online?'En línea':'Sin red'}
          </span>
          {user&&<button type="button" className="sii-erp-logout" onClick={onLogout} title="Cerrar sesión">Salir</button>}
        </div>
      </header>
      <nav className="sii-erp-nav" aria-label="Áreas del sistema de gestión">
        {AREAS_GESTION.map(area=>{
          const abierto=menuAbierto===area.id;
          const activo=actual.id===area.id;
          // Con un menú abierto, la línea azul señala el desplegable
          // que estás explorando; al cerrarlo vuelve a la sección actual.
          const resaltado=menuAbierto?abierto:activo;
          return <div key={area.id} className="sii-erp-nav-item">
            <button type="button" aria-haspopup="menu" aria-expanded={abierto}
              aria-current={activo&&!menuAbierto?'page':undefined}
              className={'sii-erp-area-button '+(resaltado?'is-active ':'')+(abierto?'is-open':'')}
              onClick={()=>{setMenuAbierto(abierto?'':area.id);setRapidos(false);}}>
              {area.titulo}<IconChevronDown className={'w-3.5 h-3.5 '+(abierto?'sii-erp-rotated':'')}/>
            </button>
            {abierto&&<div role="menu" aria-label={'Opciones de '+area.titulo}
              className="sii-erp-floating-menu sii-erp-area-menu">
              {area.items.map(item=><button type="button" role="menuitem" key={item.id}
                onClick={()=>navegar(item.id)} className={mode===item.id?'is-selected':''}>
                <strong>{item.titulo}</strong><small>{item.descripcion}</small>
              </button>)}
            </div>}
          </div>;
        })}
      </nav>
      <div className="sii-erp-context-nav">
        <span className="sii-erp-context-label">{actual.titulo}</span>
        <div>
          {actual.items.map(item=><button key={item.id} type="button"
            aria-current={mode===item.id?'page':undefined}
            className={mode===item.id?'is-active':''}
            onClick={()=>navegar(item.id)}>{item.titulo}</button>)}
        </div>
        <span className="sii-erp-context-caption">{modulo.descripcion}</span>
      </div>
    </div>
    {pushAbierto&&<PushControl cerrar={()=>setPushAbierto(false)}/>}
    {buscar&&<BuscadorGestion cobros={collectItems}
      pagos={pagosAvanzados?.ready?pagosAvanzados.items:payItems}
      online={online} onClose={()=>setBuscar(false)} onChoose={onSelectSearch}/>}
    {mode==='collect'&&<div className="sii-erp-finance-line">
      <span><IconWallet className="w-4 h-4"/> Por cobrar <strong>{pesos(resumen.cobros)}</strong></span>
      <span>Pagos pendientes <strong>{resumen.pagos===null?'No disponible':pesos(resumen.pagos)}</strong></span>
      <button type="button" onClick={()=>navegar('home')}>Ver panorama <IconArrowUpRight className="w-4 h-4"/></button>
    </div>}
    {(mode==='collect'||mode==='wallet'||mode==='expenses')&&<label className="sii-pro-search sii-erp-local-search">
      <IconSearch className="w-5 h-5 text-blue-700 shrink-0"/>
      <input type="search" aria-label="Filtrar esta sección por cliente o número"
        placeholder="Filtrar esta sección: cliente o número de comprobante…"
        value={searchTerm} onChange={e=>setSearchTerm(e.target.value)}/>
      <span className="sii-erp-local-label">FILTRO LOCAL</span>
    </label>}
  </>;
}
