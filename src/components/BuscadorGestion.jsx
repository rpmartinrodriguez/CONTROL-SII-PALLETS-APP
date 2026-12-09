import React,{useEffect,useMemo,useRef,useState} from 'react';
import {collection,getDocs,limit,query} from 'firebase/firestore';
import {db} from '../firebase';
import {IconSearch,IconX,IconFileText,IconWallet,IconBriefcase,IconUserGroup,
  IconArrowUpRight} from './Icons';

import {indexarBusquedaGestion,filtrarBusquedaGestion} from '../utils/busquedaGestion';
const ICONS={cobro:IconWallet,pago:IconBriefcase,cotizacion:IconFileText,cliente:IconUserGroup};

// Se monta SOLO al abrir el buscador; lee hasta 250 documentos por colección.
// La pantalla Cotizaciones mantiene su propio buscador sin ese límite.
export default function BuscadorGestion({cobros=[],pagos=[],online=true,onClose,onChoose}){
  const [texto,setTexto]=useState('');
  const [extra,setExtra]=useState({cotizaciones:[],clientes:[]});
  const [loading,setLoading]=useState(online);
  const [error,setError]=useState('');
  const input=useRef(null);
  useEffect(()=>{
    input.current?.focus();
    const esc=e=>{if(e.key==='Escape')onClose();};
    document.addEventListener('keydown',esc);
    return()=>document.removeEventListener('keydown',esc);
  },[onClose]);
  useEffect(()=>{
    if(!online){setLoading(false);return;}
    let mounted=true;
    Promise.all([
      getDocs(query(collection(db,'historial_presupuestos_sii'),limit(250))),
      getDocs(query(collection(db,'clientes_presupuestos_sii'),limit(250)))
    ]).then(([a,b])=>{
      if(mounted)setExtra({cotizaciones:a.docs.map(d=>({id:d.id,...d.data()})),
        clientes:b.docs.map(d=>({id:d.id,...d.data()}))});
    }).catch(e=>{if(mounted)setError('No se pudieron cargar las referencias comerciales. Podés buscar en Cobros y Pagos.');})
      .finally(()=>{if(mounted)setLoading(false)});
    return()=>{mounted=false;};
  },[online]);
  const index=useMemo(()=>indexarBusquedaGestion({cobros,pagos,...extra}),[cobros,pagos,extra]);
  const resultados=useMemo(()=>filtrarBusquedaGestion(index,texto),[index,texto]);
  const elegir=r=>{onChoose(r);onClose();};
  return <div className="sii-erp-search-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section role="dialog" aria-modal="true" aria-label="Buscar en toda la aplicación" className="sii-erp-search-panel">
      <div className="sii-erp-search-input-row">
        <IconSearch className="w-5 h-5 text-blue-700"/>
        <input ref={input} type="search" value={texto} onChange={e=>setTexto(e.target.value)}
          placeholder="Buscar cliente, CUIT, factura, cotización…"
          aria-label="Buscar comprobante o cliente"
          onKeyDown={e=>{if(e.key==='Enter'&&resultados[0])elegir(resultados[0]);}}/>
        <button type="button" aria-label="Cerrar búsqueda" onClick={onClose}><IconX className="w-5 h-5"/></button>
      </div>
      <div className="sii-erp-search-results">
        {loading&&<p className="sii-erp-search-message">Cargando referencias de Cotizaciones y Clientes…</p>}
        {error&&<p role="alert" className="sii-erp-search-warning">{error}</p>}
        {texto.trim().length<2?<p className="sii-erp-search-message">Escribí al menos dos caracteres. Atajo: Ctrl + K.</p>
        :resultados.length===0?<p className="sii-erp-search-message">No se encontraron coincidencias entre los registros disponibles.</p>
        :resultados.map(r=>{
          const Icon=ICONS[r.tipo]||IconFileText;
          return <button type="button" key={r.id} className="sii-erp-search-hit" onClick={()=>elegir(r)}>
            <span><Icon className="w-5 h-5"/></span>
            <span><strong>{r.titulo}</strong><small>{r.subtitulo}</small></span>
            <IconArrowUpRight className="w-4 h-4"/>
          </button>;
        })}
      </div>
      <footer>Consulta sin modificaciones. Para el historial completo de cotizaciones, abrí Comercial → Cotizaciones.</footer>
    </section>
  </div>;
}
