import {useEffect,useMemo,useState} from 'react';
import {collection,doc,onSnapshot,runTransaction,serverTimestamp} from 'firebase/firestore';
import {auth,db} from '../firebase';
import {cambiarVinculo,proyectarClientesCobros} from '../utils/clientesMaestros';
const ruta=()=>doc(db,'config_sii','clientes_cobranzas_v1');
export default function useClientesMaestros(user,items){
 const [clientes,setClientes]=useState([]),[vinculos,setVinculos]=useState([]);
 const [clientesListos,setClientesListos]=useState(false),[vinculosListos,setVinculosListos]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  setClientes([]);setVinculos([]);setClientesListos(false);setVinculosListos(false);setError('');
  if(!user)return;
  const fallo=e=>setError('No se pudo consultar la base de clientes: '+(e?.message||String(e)));
  const a=onSnapshot(collection(db,'clientes_presupuestos_sii'),{includeMetadataChanges:true},s=>{
   setClientes(s.docs.map(d=>({...d.data(),id:d.id})).filter(c=>typeof c.razonSocial==='string'&&c.razonSocial.trim()).sort((a,b)=>a.razonSocial.localeCompare(b.razonSocial,'es-AR')));
   setClientesListos(!s.metadata.fromCache&&!s.metadata.hasPendingWrites);
  },e=>{setClientesListos(false);fallo(e);});
  const b=onSnapshot(ruta(),{includeMetadataChanges:true},s=>{
   const v=s.data()?.vinculos;
   if(s.exists()&&!Array.isArray(v)){setVinculosListos(false);setError('Formato de vínculos desconocido. No se modificará.');return;}
   setVinculos(v||[]);setVinculosListos(!s.metadata.fromCache&&!s.metadata.hasPendingWrites);
  },e=>{setVinculosListos(false);fallo(e);});
  return()=>{a();b();};
 },[user?.uid]);
 const listo=clientesListos&&vinculosListos&&!error;
 const proyectados=useMemo(()=>proyectarClientesCobros(items,clientes,vinculos),[items,clientes,vinculos]);
 async function vincular(alias,anterior,nuevo){
  if(!listo||!navigator.onLine||!auth.currentUser)throw Error('Se requiere conexión y datos confirmados por el servidor.');
  await runTransaction(db,async tx=>{
   const ref=ruta(),s=await tx.get(ref);
   if(nuevo){const c=await tx.get(doc(db,'clientes_presupuestos_sii',nuevo));if(!c.exists()||!c.data().razonSocial?.trim())throw Error('Cliente no disponible.');}
   const data=s.data()||{};
   if(s.exists()&&!Array.isArray(data.vinculos))throw Error('Formato de vínculos desconocido.');
   tx.set(ref,{vinculos:cambiarVinculo(data.vinculos||[],alias,anterior,nuevo),ultimaModificacion:{alias,anterior,nuevo,usuario:auth.currentUser.uid,fecha:serverTimestamp()}},{merge:true});
  });
 }
 return {clientes,vinculos,listo,error,proyectados,vincular};
}
