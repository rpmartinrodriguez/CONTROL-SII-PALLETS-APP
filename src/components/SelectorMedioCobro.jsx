import React,{useState,useRef} from 'react';
import {nombreMedioCobro} from '../utils/gestionarCobros';
export default function SelectorMedioCobro({valor,onChange,catalogo,disabled=false}){
 const [abierto,setAbierto]=useState(false),[nombre,setNombre]=useState(''),[ocupado,setOcupado]=useState(false),[error,setError]=useState('');
 const bloqueo=useRef(false);
 async function guardar(){
  if(bloqueo.current||disabled||!catalogo.listo)return;
  bloqueo.current=true;setOcupado(true);setError('');
  try{const id=await catalogo.agregar(nombre);onChange(id);setNombre('');setAbierto(false);}
  catch(e){setError('No se pudo agregar: '+(e?.message||String(e)));}
  finally{bloqueo.current=false;setOcupado(false);}
 }
 return <div className="space-y-2">
  <select aria-label="Medio de cobro" disabled={disabled||ocupado} className="w-full p-2 border rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none" value={valor} onChange={e=>onChange(e.target.value)}>
   {valor&&!catalogo.medios.some(m=>m.id===valor)&&<option value={valor}>{nombreMedioCobro(valor)}</option>}
   {catalogo.medios.map(m=><option key={m.id} value={m.id}>{m.nombre}</option>)}
  </select>
  <button type="button" disabled={disabled||ocupado} aria-expanded={abierto} onClick={()=>{setAbierto(v=>!v);setError('');}} className="text-xs font-bold text-blue-800 hover:underline disabled:opacity-50">{abierto?'Cancelar nuevo medio':'+ Agregar medio de cobro'}</button>
  {abierto&&<div className="rounded-lg border border-blue-100 bg-blue-50 p-2 space-y-2">
   <label className="block text-xs font-bold text-slate-700">Nombre del medio
    <input maxLength={60} value={nombre} disabled={disabled||ocupado} onChange={e=>setNombre(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(nombre.trim())void guardar();}}} placeholder="Ej. Compensación comercial" className="mt-1 w-full p-2 border rounded-lg bg-white text-sm"/>
   </label>
   <p className="text-[11px] text-slate-600">Quedará disponible en futuros cobros y en todos los equipos.</p>
   {!catalogo.listo&&<p role="status" className="text-xs text-amber-800">{catalogo.error||'Esperando confirmación del servidor.'}</p>}
   {error&&<p role="alert" className="text-xs text-rose-700">{error}</p>}
   <button type="button" disabled={disabled||ocupado||!catalogo.listo||!nombre.trim()} onClick={guardar} className="w-full p-2 rounded-lg text-xs font-bold text-white bg-blue-800 disabled:opacity-40">{ocupado?'Guardando…':'Guardar y seleccionar'}</button>
  </div>}
 </div>;
}
