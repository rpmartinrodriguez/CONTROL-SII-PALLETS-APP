import React,{useMemo,useState,useRef} from 'react';
import {gruposAliasCobros} from '../utils/clientesMaestros';
import {normalizarBusqueda} from '../utils/clientesPresupuesto';
import {formatMoney} from '../utils/helpers';
export default function VincularClientes({items,maestro,online}){
 const [abierto,setAbierto]=useState(false),[filtro,setFiltro]=useState(''),[selecciones,setSelecciones]=useState({}),[ocupado,setOcupado]=useState(''),[aviso,setAviso]=useState('');
 const bloqueo=useRef(false);
 const grupos=useMemo(()=>gruposAliasCobros(items,maestro.vinculos),[items,maestro.vinculos]);
 const clientes=maestro.clientes;
 async function guardar(g,nuevo){
  if(bloqueo.current||nuevo===g.clienteId)return;
  const nombre=clientes.find(c=>c.id===nuevo)?.razonSocial;if(nuevo&&!nombre)return;
  if(!window.confirm(nuevo?'Vincular '+g.nombre+' ('+g.cantidad+' comprobantes históricos) a '+nombre+'? No se modifican los comprobantes.':'Desvincular '+g.nombre+'? Volverá a aparecer por su nombre original.'))return;
  bloqueo.current=true;setOcupado(g.alias);setAviso('');
  try{await maestro.vincular(g.alias,g.clienteId,nuevo);setSelecciones(s=>{const copia={...s};delete copia[g.alias];return copia;});setAviso('Vínculo guardado. No se modificaron comprobantes.');}
  catch(e){setAviso('No se pudo guardar: '+(e.message||String(e)));}finally{bloqueo.current=false;setOcupado('');}
 }
 return <section className="bg-white border border-slate-200 rounded-2xl p-4 mt-3 space-y-3">
  <button type="button" className="w-full flex flex-wrap items-center justify-between gap-2 text-left" aria-expanded={abierto} onClick={()=>setAbierto(x=>!x)}>
   <span><strong>Vincular clientes existentes</strong><span className="block text-xs text-slate-500">Base de Cotizaciones · {grupos.filter(g=>!g.clienteId).length} nombres sin vincular</span></span><span className="text-blue-800 text-sm font-bold">{abierto?'Cerrar':'Administrar'}</span>
  </button>
  {abierto&&<>
   <p className="text-xs text-slate-600">Asociación reversible, sin modificar facturas, pagos ni importes. Los comprobantes con un mismo nombre se vinculan juntos; si corresponden a empresas distintas, no vincules ese grupo.</p>
   {(!maestro.listo||!online)&&<p role="status" className="text-xs text-amber-800">{maestro.error||'Esperando conexión y confirmación del servidor.'}</p>}
   <input aria-label="Buscar nombre histórico" value={filtro} onChange={e=>setFiltro(e.target.value)} placeholder="Buscar nombre de Cobranzas" className="w-full p-3 border rounded-xl text-sm"/>
   {aviso&&<p role="status" className="text-sm text-slate-700">{aviso}</p>}
   <div className="max-h-[28rem] overflow-y-auto space-y-2">
   {grupos.filter(g=>normalizarBusqueda(g.nombre).includes(normalizarBusqueda(filtro))).map(g=>{
    const actual=Object.hasOwn(selecciones,g.alias)?selecciones[g.alias]:g.clienteId;
    const sugeridos=clientes.filter(c=>normalizarBusqueda(c.razonSocial)===normalizarBusqueda(g.nombre));
    return <div key={g.alias} className="border rounded-xl p-3 space-y-2">
     <div className="flex flex-wrap justify-between gap-1"><strong className="text-sm break-all">{g.nombre}</strong><span className="text-xs text-slate-500">{g.cantidad} comprobantes · {formatMoney(g.saldo)} pendientes</span></div>
     {g.clienteId?<p className="text-xs text-emerald-700">Vinculado a {clientes.find(c=>c.id===g.clienteId)?.razonSocial||'cliente no disponible (revisar)'}</p>:sugeridos.length===1&&<p className="text-xs text-blue-800">Coincidencia sugerida: {sugeridos[0].razonSocial}</p>}
     <div className="flex flex-wrap gap-2">
      <select aria-label={'Cliente maestro para '+g.nombre} value={actual} disabled={!!ocupado||!maestro.listo||!online} onChange={e=>setSelecciones(s=>({...s,[g.alias]:e.target.value}))} className="min-w-0 flex-1 border rounded-lg p-2 text-sm">
       <option value="">Sin vincular</option>{actual&&!clientes.some(c=>c.id===actual)&&<option value={actual}>Cliente no disponible</option>}
       {clientes.map(c=><option key={c.id} value={c.id}>{c.razonSocial}{c.cuit?' · '+c.cuit:''}</option>)}
      </select>
      <button type="button" disabled={!!ocupado||!maestro.listo||!online||actual===g.clienteId} onClick={()=>guardar(g,actual)} className="rounded-lg bg-blue-800 text-white font-bold text-xs px-3 py-2 disabled:opacity-40">{ocupado===g.alias?'Guardando…':'Confirmar'}</button>
     </div>
    </div>;
   })}
   {!grupos.length&&<p className="text-sm text-slate-500">No hay nombres para revisar.</p>}
   </div>
  </>}
 </section>;
}
