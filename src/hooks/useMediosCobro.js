import {useEffect,useMemo,useState} from 'react';
import {doc,onSnapshot,runTransaction,serverTimestamp} from 'firebase/firestore';
import {auth,db} from '../firebase';
import {agregarMedioManual,mediosDisponibles,esMedioManual} from '../utils/gestionarCobros';
const ruta=()=>doc(db,'config_sii','medios_cobro_v1');
function leerManuales(s){
 if(!s.exists())return [];
 const lista=s.data().manuales;
 if(!Array.isArray(lista)||lista.some(id=>!esMedioManual(id)))throw Error('Formato de medios personalizados no reconocido.');
 return lista;
}
export default function useMediosCobro(user){
 const [manuales,setManuales]=useState([]),[listo,setListo]=useState(false),[error,setError]=useState('');
 useEffect(()=>{
  setManuales([]);setListo(false);setError('');
  if(!user)return;
  return onSnapshot(ruta(),{includeMetadataChanges:true},s=>{
   try{setManuales(leerManuales(s));setListo(!s.metadata.fromCache&&!s.metadata.hasPendingWrites);setError('');}
   catch(e){setListo(false);setError(e.message);}
  },e=>{setListo(false);setError(e.message||String(e));});
 },[user?.uid]);
 const medios=useMemo(()=>mediosDisponibles(manuales),[manuales]);
 async function agregar(nombre){
  if(!listo||!auth.currentUser||!navigator.onLine)throw Error('Se necesita conexión y permiso para guardar medios personalizados.');
  const resultado=await runTransaction(db,async tx=>{
   const ref=ruta(),snap=await tx.get(ref),r=agregarMedioManual(leerManuales(snap),nombre);
   if(r.cambio)tx.set(ref,{manuales:r.manuales,actualizadoEn:serverTimestamp(),actualizadoPor:auth.currentUser.uid},{merge:true});
   return r;
  });
  return resultado.id;
 }
 return {medios,listo,error,agregar};
}
