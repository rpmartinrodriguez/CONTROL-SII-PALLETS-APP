// No se encolan operaciones financieras que requieran servidor para validar
// saldos, correlativos o autorización. La caché local es solo para lectura.
export const sinConexion=()=>typeof navigator!=='undefined'&&navigator.onLine===false;
export function exigirConexion(accion='guardar cambios'){
  if(!sinConexion())return true;
  if(typeof window!=='undefined')window.alert(
    'Sin conexión. Podés consultar lo sincronizado y preparar una cotización local, pero para '+accion+
    ' necesitás volver a conectarte. No se registró ningún movimiento.'
  );
  return false;
}
