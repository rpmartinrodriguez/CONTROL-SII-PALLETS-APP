import {escapeHtml} from './resumenCuentasCobros.js';

// Usa la colección completa de Cobros (no la lista filtrada en pantalla).
// La misma definición de deuda que las tarjetas de las cuentas corrientes.
const money = cents=>new Intl.NumberFormat('es-AR',{
  style:'currency',currency:'ARS',minimumFractionDigits:2,maximumFractionDigits:2
}).format(cents/100);
const cents = n=>Math.round((Number(n)||0)*100);
export function resumirSaldosCuentasCorrientes(items=[]){
  const clientes=new Map();
  for(const item of items){
    if(!item||item.status==='paid')continue;
    const pendiente=Math.max(0,cents(item.amount)-cents(item.paidAmount));
    if(pendiente<=0)continue;
    const nombre=String(item.payee||'').trim()||'SIN NOMBRE';
    const key=nombre.replace(/\\s+/g,' ').toLocaleUpperCase('es-AR');
    if(!clientes.has(key))clientes.set(key,{cliente:nombre,comprobantes:0,originalCentavos:0,abonadoCentavos:0,saldoCentavos:0});
    const row=clientes.get(key);
    row.comprobantes++;
    row.originalCentavos+=cents(item.amount);
    row.abonadoCentavos+=cents(item.paidAmount);
    row.saldoCentavos+=pendiente;
  }
  const filas=[...clientes.values()].sort((a,b)=>b.saldoCentavos-a.saldoCentavos||
    a.cliente.localeCompare(b.cliente,'es-AR'));
  const totalSaldoCentavos=filas.reduce((sum,x)=>sum+x.saldoCentavos,0);
  return {filas,totalSaldoCentavos,clientes:filas.length,comprobantes:filas.reduce((sum,x)=>sum+x.comprobantes,0)};
}

export function htmlSaldosCuentasCorrientes(resumen,fecha=new Date().toLocaleDateString('es-AR')){
  const filas=resumen.filas.map((c,i)=>`<tr>
    <td class="center">${i+1}</td>
    <td><strong>${escapeHtml(c.cliente)}</strong></td>
    <td class="center">${c.comprobantes}</td>
    <td class="amount">${money(c.originalCentavos)}</td>
    <td class="amount">${money(c.abonadoCentavos)}</td>
    <td class="amount red">${money(c.saldoCentavos)}</td>
  </tr>`).join('');
  return `<h1>Estado general de cuentas corrientes</h1>
    <p class="meta">SII PALLETS · Tu producción, nuestro compromiso. · Emitido: ${escapeHtml(fecha)}</p>
    <div class="total-box"><strong>Total pendiente: ${money(resumen.totalSaldoCentavos)}</strong>
      <span style="float:right">${resumen.clientes} clientes · ${resumen.comprobantes} comprobantes pendientes</span>
    </div>
    <table>
      <thead><tr><th class="center">N.º</th><th>Cliente</th>
        <th class="center">Facturas</th><th class="amount">Importe original</th>
        <th class="amount">Cobrado a cuenta</th><th class="amount">Saldo pendiente</th>
      </tr></thead>
      <tbody>${filas||'<tr><td colspan="6" class="center">No hay saldos pendientes.</td></tr>'}</tbody>
      <tfoot><tr class="total-row"><td colspan="5" style="text-align:right">TOTAL GENERAL</td>
        <td class="amount red">${money(resumen.totalSaldoCentavos)}</td></tr></tfoot>
    </table>
    <p class="meta" style="margin-top:12px">Incluye todas las cuentas con saldo pendiente, independientemente de filtros de pantalla. No incluye facturas canceladas.</p>`;
}
