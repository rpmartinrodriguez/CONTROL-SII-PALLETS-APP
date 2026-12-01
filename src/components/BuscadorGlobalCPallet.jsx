import React,{useEffect,useMemo,useRef,useState} from 'react';
import {collection,getDocs} from 'firebase/firestore';
import {db} from '../firebase';
import {indiceGlobalCPallet,buscarGlobalCPallet} from '../utils/buscadorGlobalCPallet';
import {IconSearch,IconX,IconFileText,IconBriefcase,IconWallet,IconUserGroup} from './Icons';

// Las cotizaciones y fichas comerciales se cargan SOLO cuando el usuario abre
// el buscador. No hay listeners globales ni lecturas extra por pulsación.
export default function BuscadorGlobalCPallet({cobros=[],pagos=[],onClose,onSelect}){
  const [texto,setTexto]=useState('');
  const [extra,setExtra]=useState({cotizaciones:[],clientes:[]});
  const [cargando,setCargando]=useState(true);
  const [error,setError]=useState('');
  const input=useRef(null);
  useEffect(()=>{
    input.current?.focus();
    let mounted=true;
    Promise.all([
      getDocs(collection(db,'historial_presupuestos_sii')),
      getDocs(collection(db,'clientes_presupuestos_sii'))
    ]).then(([quotes,customers])=>{
      if(!mounted)return;
      setExtra({cotizaciones:quotes.docs.map(d=>({id:d.id,...d.data()})),
        clientes:customers.docs.map(d=>({id:d.id,...d.data()}))});
    }).catch(err=>{
      if(mounted)setError('No se pudo cargar el catálogo de cotizaciones y clientes. Podés seguir buscando entre cobros y pagos visibles.');
      console.warn('CPallet búsqueda comercial:',err?.code||err?.message||err);
    }).finally(()=>{if(mounted)setCargando(false);});
    const key=e=>{if(e.key==='Escape')onClose();};
    window.addEventListener('keydown',key);
    return()=>{mounted=false;window.removeEventListener('keydown',key);};
  },[onClose]);
  const index=useMemo(()=>indiceGlobalCPallet({...extra,cobros,pagos}),[extra,cobros,pagos]);
  const results=useMemo(()=>buscarGlobalCPallet(index,texto),[index,texto]);
  const icons={cobro:IconBriefcase,pago:IconWallet,cotizacion:IconFileText,cliente:IconUserGroup};
  const elegir=item=>{onSelect(item);onClose();};
  return <div className="cpallet-search-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section role="dialog" aria-modal="true" aria-label="Buscar en CPallet" className="cpallet-search-dialog">
      <div className="flex items-center gap-3 border-b border-slate-200 p-4">
        <IconSearch className="w-5 h-5 text-blue-700 shrink-0"/>
        <input ref={input} className="w-full min-w-0 outline-none bg-transparent text-base text-slate-900"
          aria-label="Buscar en todo CPallet" type="search" placeholder="Cliente, CUIT, factura, cotización, OC…"
          value={texto} onChange={e=>setTexto(e.target.value)}
          onKeyDown={e=>{if(e.key==='Enter'&&results[0])elegir(results[0]);}}/>
        <button type="button" onClick={onClose} className="p-2 rounded-lg hover:bg-slate-100" aria-label="Cerrar buscador">
          <IconX className="w-5 h-5"/></button>
      </div>
      <div className="p-3 max-h-[min(65dvh,560px)] overflow-auto">
        {cargando&&<p role="status" className="text-xs text-blue-800 bg-blue-50 rounded-lg px-3 py-2 mb-2">Cargando cotizaciones y clientes desde Firebase…</p>}
        {error&&<p role="alert" className="text-xs text-amber-800 bg-amber-50 rounded-lg px-3 py-2 mb-2">{error}</p>}
        {texto.trim().length<2?<div className="py-8 text-center text-sm text-slate-500">Escribí al menos dos caracteres para buscar en los registros de la empresa.<p className="text-xs mt-2">Atajo: Ctrl + K (o ⌘ + K). Enter abre el primer resultado.</p></div>
        :results.length===0?<div className="p-6 text-sm text-slate-500 text-center">No encontramos coincidencias {cargando?'en los datos cargados hasta ahora':'en los registros disponibles'}.</div>
        :<div className="space-y-1">{results.map(item=>{
          const Icon=icons[item.tipo]||IconFileText;
          return <button type="button" key={item.tipo+':'+item.id}
            onClick={()=>elegir(item)}
            className="flex items-center gap-3 w-full rounded-xl p-3 text-left hover:bg-blue-50 focus:bg-blue-50 focus:outline-blue-600">
            <span className="w-10 h-10 flex items-center justify-center bg-slate-100 text-blue-700 rounded-xl shrink-0">
              <Icon className="w-5 h-5"/></span>
            <span className="min-w-0 flex-1"><strong className="block text-sm text-slate-900 truncate">{item.titulo}</strong>
              <span className="block text-xs text-slate-500 truncate">{item.subtitulo}</span></span>
            <span className="text-blue-600 text-sm font-bold" aria-hidden="true">↗</span>
          </button>;
        })}</div>}
      </div>
      <div className="px-4 py-2.5 text-xs border-t border-slate-200 text-slate-500">
        Búsqueda de consulta · No crea ni modifica movimientos · Esc para cerrar
      </div>
    </section>
  </div>;
}
