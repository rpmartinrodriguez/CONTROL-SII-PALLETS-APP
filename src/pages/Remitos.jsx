import React,{useEffect,useMemo,useState,useRef} from 'react';
import {collection,onSnapshot} from 'firebase/firestore';
import {db} from '../firebase';
import {coincideCliente} from '../utils/clientesPresupuesto';
import {fechaAR} from '../utils/presupuestosSii';
import {
  REMITO_MAX_ITEMS,REMITO_BORRADOR_KEY,REMITO_CLIENTES_CACHE_KEY,
  nuevoRemito,lineaRemitoVacia,validarRemito
} from '../utils/remitosSii';
import {generarPdfRemito,descargarRemito} from '../utils/generarPdfRemito';

const getSaved=(key,defaultValue)=>{
  try{const data=JSON.parse(localStorage.getItem(key)||'null');
    return data===null?defaultValue:data;
  }catch{return defaultValue;}
};
const inicio=()=>{
  const saved=getSaved(REMITO_BORRADOR_KEY,null);
  if(!saved||typeof saved!=='object'||!Array.isArray(saved.items))return nuevoRemito();
  return {...nuevoRemito(),...saved,cliente:{...nuevoRemito().cliente,...(saved.cliente||{})}};
};
const input='w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-300';
const label='block text-xs font-bold text-slate-700 space-y-1.5';
const btn='inline-flex items-center justify-center rounded-xl px-4 py-3 text-sm font-extrabold disabled:opacity-50 disabled:cursor-not-allowed';
const etiquetas=['Razón social','CUIT','Domicilio','Condición frente al IVA'];

export default function Remitos(){
  const [remito,setRemito]=useState(inicio);
  const [clientes,setClientes]=useState(()=>getSaved(REMITO_CLIENTES_CACHE_KEY,[]));
  const [clienteFiltro,setClienteFiltro]=useState(()=>inicio().cliente?.razonSocial||'');
  const [verClientes,setVerClientes]=useState(false);
  const [desdeCache,setDesdeCache]=useState(true);
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  const [mensaje,setMensaje]=useState('');
  const [vistaPrevia,setVistaPrevia]=useState(true);
  const lastNotice=useRef('');
  useEffect(()=>{
    const unsub=onSnapshot(collection(db,'clientes_presupuestos_sii'),
      {includeMetadataChanges:true},snap=>{
        const data=snap.docs.map(d=>({id:d.id,...d.data()}))
          .sort((a,b)=>String(a.razonSocial||'').localeCompare(String(b.razonSocial||''),'es-AR'));
        setDesdeCache(snap.metadata.fromCache);
        if(data.length||!snap.metadata.fromCache){
          setClientes(data);
          try{localStorage.setItem(REMITO_CLIENTES_CACHE_KEY,JSON.stringify(data));}catch{}
        }
      },err=>{
        if(lastNotice.current!==err?.code){
          setMensaje('No se pudo actualizar la lista de clientes. Podés usar los clientes guardados en este dispositivo o ingresar uno a mano.');
          lastNotice.current=err?.code;
        }
      });
    return ()=>unsub();
  },[]);
  // Borrador automático únicamente local. No crea numeración ni registros en Firebase.
  useEffect(()=>{
    try{localStorage.setItem(REMITO_BORRADOR_KEY,JSON.stringify(remito));}
    catch{/* Puede ser bloqueo de almacenamiento. La impresión sigue disponible. */}
  },[remito]);
  const candidatos=useMemo(()=>clientes.filter(c=>coincideCliente(c,clienteFiltro)).slice(0,8),
    [clientes,clienteFiltro]);
  const setCampo=(key,value)=>{setRemito(v=>({...v,[key]:value}));setError('');setMensaje('');};
  const setClienteCampo=(key,value)=>setRemito(v=>({...v,cliente:{...v.cliente,[key]:value}}));
  const seleccionarCliente=c=>{
    setClienteFiltro(c.razonSocial||'');
    setRemito(v=>({...v,clienteId:c.id||'',cliente:{
      razonSocial:c.razonSocial||'',cuit:c.cuit||'',domicilio:c.domicilio||'',
      condicionIVA:c.condicionIVA||''
    }}));
    setVerClientes(false);
    setError('');
    setMensaje('Cliente seleccionado desde la base de Cotizaciones.');
  };
  const setItem=(index,key,value)=>setRemito(r=>({...r,
    items:r.items.map((p,i)=>i===index?{...p,[key]:value}:p)
  }));
  const agregarItem=()=>setRemito(r=>({...r,items:[
    ...r.items,lineaRemitoVacia()
  ]}));
  const quitarItem=index=>setRemito(r=>({...r,items:r.items.length>1?
    r.items.filter((_,i)=>i!==index):[lineaRemitoVacia()]
  }));
  const limpiar=()=>{
    if(!window.confirm('¿Limpiar el remito actual? Se sustituirá el borrador local.'))return;
    const nuevo=nuevoRemito();
    setRemito(nuevo);setClienteFiltro('');setMensaje('Formulario nuevo. La numeración anterior no se reutiliza automáticamente.');
    setError('');
  };
  const ejecutar=async(accion)=>{
    if(busy)return;
    const enBlanco=accion==='blanco';
    let nuevaVentana=null;
    try{
      // Validar antes de abrir ventanas, excepto el modelo en blanco.
      validarRemito(remito,{enBlanco});
      if(accion==='imprimir')nuevaVentana=window.open('','_blank');
    }catch(err){setError(err?.message||'Revisá los datos del remito.');return;}
    setBusy(accion);setError('');setMensaje('');
    try{
      const {blob,filename,copias}=await generarPdfRemito(remito,{enBlanco});
      if(nuevaVentana&&!nuevaVentana.closed){
        const url=URL.createObjectURL(blob);
        nuevaVentana.location.href=url;
        nuevaVentana.focus();
        setTimeout(()=>URL.revokeObjectURL(url),15*60*1000);
        setMensaje('PDF listo: '+copias+' hojas. Elegí Imprimir en el lector de PDF y seleccioná todas las páginas.');
      }else{
        descargarRemito(blob,filename);
        setMensaje(enBlanco?
          'Descargaste el modelo en blanco: ORIGINAL, DUPLICADO y TRIPLICADO. Guardá una copia para contingencias.':
          'PDF descargado con ORIGINAL, DUPLICADO y TRIPLICADO. Imprimí las tres páginas.');
      }
    }catch(err){
      if(nuevaVentana&&!nuevaVentana.closed)nuevaVentana.close();
      setError('No se pudo generar el PDF: '+(err?.message||String(err)));
    }finally{setBusy('');}
  };
  const vista=useMemo(()=>{
    try{return {data:validarRemito(remito),error:''};}
    catch(err){return {data:null,error:err?.message||'Completar datos'};}
  },[remito]);
  return <div className="max-w-[1400px] mx-auto space-y-5 pb-8 animate-fade-in">
    <header className="rounded-2xl bg-slate-900 text-white p-5 sm:p-6 flex flex-wrap justify-between gap-4">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest text-blue-300">SII PALLETS · Documentación de entregas</p>
        <h1 className="text-2xl font-black mt-1">Remitos</h1>
        <p className="text-sm text-slate-300 mt-1">Membrete institucional · Datos de Cotizaciones · Impresión por triplicado</p>
      </div>
      <div className="flex items-start gap-2">
        {['ORIGINAL','DUPLICADO','TRIPLICADO'].map(x=><span key={x}
          className="rounded-lg bg-white/10 border border-white/20 px-2 py-2 text-[10px] font-extrabold">{x}</span>)}
      </div>
    </header>
    <div className="border border-amber-200 bg-amber-50 text-amber-950 p-3 rounded-xl text-xs sm:text-sm">
      <strong>Para contingencias:</strong> podés descargar e imprimir remitos en blanco por triplicado antes de necesitarlos.
      Los remitos completados se generan en este dispositivo y no requieren una escritura en Firebase.
      El número lo ingresás vos: no se reserva ni verifica contra otros equipos. Controlá la numeración para evitar duplicados.
    </div>
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.5fr)_minmax(300px,.8fr)] gap-4 items-start">
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm p-4 sm:p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-black text-slate-900">Datos del remito</h2>
          <button type="button" className="text-sm font-bold text-blue-700 hover:underline" onClick={limpiar}>Nuevo remito</button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className={label}>Número de remito *
            <input value={remito.numero} onChange={e=>setCampo('numero',e.target.value)}
              className={input} placeholder="0005-00001401" maxLength={13}/>
          </label>
          <label className={label}>Fecha de emisión *
            <input type="date" value={remito.fecha} className={input}
              onChange={e=>setCampo('fecha',e.target.value)}/>
          </label>
          <label className={label}>Vendedor
            <input value={remito.vendedor} className={input} maxLength={45}
              onChange={e=>setCampo('vendedor',e.target.value)} placeholder="Opcional"/>
          </label>
        </div>
        <div className="border-t border-slate-100 pt-4 space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="font-black text-base text-slate-900">Cliente</h3>
            <span className={'text-[11px] font-bold rounded-full px-3 py-1 '+(desdeCache?'text-amber-800 bg-amber-50':'text-emerald-700 bg-emerald-50')}>
              {desdeCache?'Clientes guardados en el equipo':'Base de clientes sincronizada'}
            </span>
          </div>
          <div className="relative">
            <label className={label}>Buscar cliente de Cotizaciones o escribir uno nuevo *
              <input value={clienteFiltro} onFocus={()=>setVerClientes(true)}
                onChange={e=>{
                  setClienteFiltro(e.target.value);setVerClientes(true);
                  setRemito(r=>{
                    // Al reemplazar un cliente seleccionado, no conservar el CUIT,
                    // domicilio ni condición IVA del destinatario anterior.
                    const cambiandoCliente=Boolean(r.clienteId);
                    return {...r,clienteId:'',cliente:cambiandoCliente
                      ?{razonSocial:e.target.value,cuit:'',domicilio:'',condicionIVA:''}
                      :{...r.cliente,razonSocial:e.target.value}};
                  });
                }} className={input} autoComplete="off" placeholder="Nombre, razón social o CUIT"/>
            </label>
            {verClientes&&clienteFiltro.trim().length>0&&candidatos.length>0&&<div
              className="absolute z-20 left-0 right-0 top-full mt-1 bg-white border border-blue-200 rounded-xl shadow-xl overflow-auto max-h-[240px]">
              {candidatos.map(c=><button type="button" key={c.id} onClick={()=>seleccionarCliente(c)}
                className="w-full p-3 text-left hover:bg-blue-50 border-b border-slate-100">
                <strong className="text-sm text-slate-900 block">{c.razonSocial}</strong>
                <span className="text-xs text-slate-500">{c.cuit||'Sin CUIT'} · {c.domicilio||'Sin domicilio'}</span>
              </button>)}
            </div>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {['cuit','domicilio','condicionIVA'].map((key,i)=><label key={key} className={label}>
              {etiquetas[i+1]}
              <input className={input} value={remito.cliente[key]||''}
                onChange={e=>setClienteCampo(key,e.target.value)}
                placeholder={key==='cuit'?'CUIT del cliente':'Completar si no está registrado'}/>
            </label>)}
            <label className={label}>Condición de venta
              <input className={input} value={remito.condicionVenta}
                onChange={e=>setCampo('condicionVenta',e.target.value)}
                placeholder="Cuenta Corriente"/>
            </label>
          </div>
        </div>
        <div className="border-t border-slate-100 pt-4 space-y-3">
          <div className="flex flex-wrap justify-between gap-2 items-center">
            <h3 className="font-black text-base text-slate-900">Detalle de mercadería</h3>
            <button type="button" disabled={remito.items.length>=REMITO_MAX_ITEMS}
              onClick={agregarItem} className="rounded-xl bg-blue-700 text-white px-3 py-2 text-xs font-extrabold disabled:opacity-40">
              + Agregar renglón
            </button>
          </div>
          {remito.items.map((item,i)=><div key={i} className="border border-slate-200 rounded-xl bg-slate-50 p-3 space-y-2">
            <div className="flex justify-between items-center">
              <strong className="text-xs text-slate-600">Ítem {i+1}</strong>
              <button type="button" onClick={()=>quitarItem(i)}
                className="text-rose-700 text-xs font-bold hover:underline">Quitar</button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-[90px_1fr_100px_100px] gap-2">
              <label className={label}>Código
                <input className={input} value={item.codigo||''} maxLength={14}
                  onChange={e=>setItem(i,'codigo',e.target.value)} placeholder="0001"/>
              </label>
              <label className={label+' col-span-2 sm:col-span-1'}>Descripción *
                <input className={input} value={item.descripcion||''} maxLength={170}
                  onChange={e=>setItem(i,'descripcion',e.target.value)} placeholder="C - PALLETS DESCARTABLES"/>
              </label>
              <label className={label}>Auxiliar
                <input className={input} value={item.auxiliar||''} maxLength={25}
                  onChange={e=>setItem(i,'auxiliar',e.target.value)}/>
              </label>
              <label className={label}>Cantidad *
                <input className={input} type="number" min="0.001" step="any"
                  value={item.cantidad} onChange={e=>setItem(i,'cantidad',e.target.value)}/>
              </label>
            </div>
          </div>)}
          <p className="text-xs text-slate-500">Sin importes ni impuestos. Máximo {REMITO_MAX_ITEMS} renglones para mantener las tres copias en una hoja cada una.</p>
        </div>
        <div className="border-t border-slate-100 pt-4 space-y-3">
          <h3 className="font-black text-base text-slate-900">Datos de entrega y notas</h3>
          <p className="text-xs text-slate-500">Estos campos aparecen debajo de Firma, Aclaración y DNI, igual que en el modelo.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              ['origen','Origen'],['destino','Destino'],
              ['transporte','Transporte'],['chofer','Chofer']
            ].map(([id,nombre])=><label className={label} key={id}>{nombre}
              <input className={input} value={remito[id]} maxLength={75}
                onChange={e=>setCampo(id,e.target.value)} placeholder={nombre}/>
            </label>)}
          </div>
          <label className={label}>Notas y observaciones
            <textarea className={input+' min-h-[100px]'} value={remito.nota} maxLength={650}
              onChange={e=>setCampo('nota',e.target.value)}
              placeholder="Observaciones que deben figurar al pie del remito"/>
          </label>
        </div>
        {error&&<p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 text-rose-800 text-sm p-3">{error}</p>}
        {mensaje&&<p role="status" className="rounded-xl border border-blue-200 bg-blue-50 text-blue-900 text-sm p-3">{mensaje}</p>}
        <div className="sticky bottom-0 z-10 bg-white border-t border-slate-200 pt-3 pb-2 flex flex-wrap gap-2">
          <button type="button" onClick={()=>ejecutar('imprimir')} disabled={Boolean(busy)}
            className={btn+' bg-blue-800 text-white hover:bg-blue-900 flex-1 min-w-[170px]'}>
            {busy==='imprimir'?'Generando…':'Ver e imprimir · 3 hojas'}
          </button>
          <button type="button" onClick={()=>ejecutar('descargar')} disabled={Boolean(busy)}
            className={btn+' bg-slate-800 text-white hover:bg-slate-900 flex-1 min-w-[150px]'}>
            {busy==='descargar'?'Generando…':'Descargar PDF'}
          </button>
        </div>
      </section>
      <aside className="space-y-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h2 className="text-base font-black text-slate-900">Comprobación del remito</h2>
            <button type="button" onClick={()=>setVistaPrevia(v=>!v)} className="text-xs font-bold text-blue-700">
              {vistaPrevia?'Ocultar':'Mostrar'}
            </button>
          </div>
          {vistaPrevia&&<>
            <p className="text-xs text-slate-600">El documento final repite este contenido en tres hojas; solo cambia la palabra de arriba.</p>
            <div className="grid grid-cols-3 gap-1.5">
              {['ORIGINAL','DUPLICADO','TRIPLICADO'].map((x,i)=><div key={x}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-center">
                <span className="block text-[10px] font-black text-slate-900">{x}</span>
                <span className="block text-[10px] text-slate-500">Hoja {i+1}</span>
              </div>)}
            </div>
            <dl className="text-xs space-y-2 border-t border-slate-100 pt-3">
              <div className="flex gap-2 justify-between"><dt className="text-slate-600">Número</dt><dd className="font-bold">{remito.numero||'Pendiente de completar'}</dd></div>
              <div className="flex gap-2 justify-between"><dt className="text-slate-600">Fecha</dt><dd>{fechaAR(remito.fecha)}</dd></div>
              <div className="flex gap-2 justify-between"><dt className="text-slate-600">Cliente</dt><dd className="font-bold text-right">{remito.cliente?.razonSocial||'Sin seleccionar'}</dd></div>
              <div className="flex gap-2 justify-between"><dt className="text-slate-600">Productos</dt><dd>{remito.items.filter(x=>x.descripcion?.trim()).length}</dd></div>
            </dl>
            <p className={'text-xs font-bold rounded-xl p-3 '+(vista.error?'bg-amber-50 text-amber-900':'bg-emerald-50 text-emerald-800')}>
              {vista.error?'Falta completar: '+vista.error:'Datos necesarios completos. Podés generar el PDF.'}
            </p>
          </>}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
          <h2 className="text-base font-black text-slate-900">Respaldo para emergencias</h2>
          <p className="text-sm text-slate-600">Descargá ahora un formulario en blanco, con membrete, grilla, firmas y notas. Podrás imprimirlo incluso si más adelante no podés entrar al sistema.</p>
          <button type="button" onClick={()=>ejecutar('blanco')} disabled={Boolean(busy)}
            className={btn+' bg-emerald-700 text-white w-full hover:bg-emerald-800'}>
            Descargar remito en blanco · 3 hojas
          </button>
          <p className="text-xs text-slate-500">
            Los clientes sincronizados y el borrador se conservan localmente en este navegador.
            En otro dispositivo deberás abrir el módulo una vez con conexión para preparar su caché.
          </p>
        </section>
      </aside>
    </div>
  </div>;
}
