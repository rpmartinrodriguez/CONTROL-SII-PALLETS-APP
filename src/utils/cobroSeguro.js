// Solo para confirmación dentro de una transacción sobre el comprobante.
const cents=v=>Math.round(Number(v)*100);
// Los mapas de Firestore no tienen un orden contractual de propiedades.
// Mantener el orden de los arrays: dos pagos intercambiados sí son un cambio.
function iguales(a,b){
 if(Object.is(a,b))return true;
 if(a==null||b==null||typeof a!=='object'||typeof b!=='object')return false;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>iguales(v,b[i]));
 if(typeof a.isEqual==='function')return a.isEqual(b);
 if(typeof b.isEqual==='function')return b.isEqual(a);
 if(a instanceof Date||b instanceof Date)return a instanceof Date&&b instanceof Date&&a.getTime()===b.getTime();
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.prototype.hasOwnProperty.call(b,k)&&iguales(a[k],b[k]));
}
export function prepararCobroSeguro(actual,abierto,modal,fecha=new Date().toISOString()){
 const total=cents(actual.amount),pagado=cents(actual.paidAmount??0);
 if(!Number.isSafeInteger(total)||!Number.isSafeInteger(pagado)||total<=0||pagado<0||pagado>=total||actual.status==='paid')throw Error('Factura sin saldo válido pendiente.');
 if(total!==cents(abierto.amount)||pagado!==cents(abierto.paidAmount??0)||actual.status!==abierto.status||
    !iguales(actual.paymentHistory||[],abierto.paymentHistory||[])||
    !iguales(actual.paymentDetails||null,abierto.paymentDetails||null))throw Error('La factura cambió desde que la abriste. Cerrá el formulario y revisá el saldo actual.');
 const pendiente=total-pagado;
 if(!['total','partial'].includes(modal.type))throw Error('Tipo de cobro no válido.');
 const abono=modal.type==='total'?pendiente:cents(modal.amount);
 if(!Number.isSafeInteger(abono)||abono<=0||abono>pendiente)throw Error('El cobro debe ser mayor que cero y no superar el saldo pendiente.');
 const pago={amount:abono/100,method:modal.method,proof:modal.proof||'',date:fecha};
 const anterior=Array.isArray(actual.paymentHistory)?actual.paymentHistory:[];
 const historial=anterior.length?anterior:pagado>0&&actual.paymentDetails&&typeof actual.paymentDetails==='object'?[actual.paymentDetails]:[];
 return {status:abono===pendiente?'paid':'partial',paidAmount:(pagado+abono)/100,paymentHistory:[...historial,pago],paymentDetails:pago};
}
