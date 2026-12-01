import {escapeHtml} from './resumenCuentasCobros.js';

// Un único informe con cuentas independientes por cliente.
// Datos ya cargados en Cobros: no genera nuevas lecturas de Firebase.
const money = value=>new Intl.NumberFormat('es-AR',{
  style:'currency',currency:'ARS',minimumFractionDigits:2,maximumFractionDigits:2
}).format(value/100);
const cents = n=>Math.round((Number(n)||0)*100);
const fechaAR = value=>{
  const m=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? m[3]+'/'+m[2]+'/'+m[1] : '—';
};

export function resumirSaldosCuentasCorrientes(items=[]){
  const clientes=new Map();
  for(const item of items){
    if(!item||item.status==='paid')continue;
    const original=cents(item.amount),abonado=cents(item.paidAmount);
    const pendiente=Math.max(0,original-abonado);
    if(pendiente<=0)continue;
    const nombre=String(item.payee||'').trim()||'SIN NOMBRE';
    const key=nombre.replace(/\s+/g,' ').toLocaleUpperCase('es-AR');
    if(!clientes.has(key))clientes.set(key,{
      cliente:nombre,comprobantes:0,originalCentavos:0,abonadoCentavos:0,
      saldoCentavos:0,facturas:[]
    });
    const row=clientes.get(key);
    row.comprobantes++;
    row.originalCentavos+=original;
    row.abonadoCentavos+=abonado;
    row.saldoCentavos+=pendiente;
    row.facturas.push({
      id:String(item.id||''),
      numero:String(item.number||'S/N'),
      vencimiento:String(item.dueDate||''),
      originalCentavos:original,abonadoCentavos:abonado,saldoCentavos:pendiente
    });
  }
  const filas=[...clientes.values()].sort((a,b)=>b.saldoCentavos-a.saldoCentavos||
    a.cliente.localeCompare(b.cliente,'es-AR'));
  for(const row of filas){
    row.facturas.sort((a,b)=>a.vencimiento.localeCompare(b.vencimiento)||
      a.numero.localeCompare(b.numero,'es-AR',{numeric:true}));
  }
  return {
    filas,
    totalSaldoCentavos:filas.reduce((sum,x)=>sum+x.saldoCentavos,0),
    clientes:filas.length,
    comprobantes:filas.reduce((sum,x)=>sum+x.comprobantes,0)
  };
}

export function htmlSaldosCuentasCorrientes(resumen,fecha=new Date().toLocaleDateString('es-AR')){
  const secciones=resumen.filas.map((cliente,index)=>{
    const movimientos=cliente.facturas.map(f=>`<tr>
      <td>${escapeHtml(f.numero)}</td>
      <td class="date">${escapeHtml(fechaAR(f.vencimiento))}</td>
      <td class="amount">${money(f.originalCentavos)}</td>
      <td class="amount">${f.abonadoCentavos>0?money(f.abonadoCentavos):'—'}</td>
      <td class="amount red">${money(f.saldoCentavos)}</td>
    </tr>`).join('');
    return `<section class="sii-cuenta-cliente">
      <div class="sii-cliente-cabecera">
        <strong>${index+1}. ${escapeHtml(cliente.cliente)}</strong>
        <span>${cliente.comprobantes} factura(s) pendiente(s)</span>
      </div>
      <table class="sii-cuenta-detalle">
        <thead><tr>
          <th>Factura / Referencia</th><th>Vencimiento</th>
          <th class="amount">Importe original</th>
          <th class="amount">Cobrado a cuenta</th>
          <th class="amount">Saldo pendiente</th>
        </tr></thead>
        <tbody>${movimientos}</tbody>
        <tfoot><tr class="sii-subtotal">
          <td colspan="2"><strong>SUBTOTAL · ${escapeHtml(cliente.cliente)}</strong></td>
          <td class="amount">${money(cliente.originalCentavos)}</td>
          <td class="amount">${money(cliente.abonadoCentavos)}</td>
          <td class="amount red"><strong>${money(cliente.saldoCentavos)}</strong></td>
        </tr></tfoot>
      </table>
    </section>`;
  }).join('');
  return `<style>
    .sii-cuenta-cliente{margin:0 0 24px;padding:0 0 14px;border-bottom:2px solid #cbd5e1}
    .sii-cliente-cabecera{display:flex;justify-content:space-between;align-items:center;gap:10px;
      background:#dbeafe;color:#1e3a8a;border:1px solid #bfdbfe;padding:11px 12px;
      border-radius:8px 8px 0 0;font-size:14px;break-after:avoid;page-break-after:avoid}
    .sii-cliente-cabecera span{font-weight:600;font-size:10px;color:#334155}
    .sii-cuenta-detalle{width:100%;table-layout:fixed;border-collapse:collapse}
    .sii-cuenta-detalle th,.sii-cuenta-detalle td{padding:7px 6px;border-bottom:1px solid #e2e8f0;
      overflow-wrap:anywhere}
    .sii-cuenta-detalle th{font-size:9px}
    .sii-cuenta-detalle td{font-size:10px}
    .sii-cuenta-detalle .date{white-space:nowrap}
    .sii-cuenta-detalle .sii-subtotal td{background:#f1f5f9;border-top:2px solid #94a3b8;
      font-weight:800;font-size:10px}
    .sii-cuenta-detalle tr{break-inside:avoid;page-break-inside:avoid}
    .sii-cuenta-detalle thead{display:table-header-group}
    .sii-total-general{padding:14px;background:#dbeafe;border:2px solid #1d4ed8;
      color:#1e3a8a;border-radius:8px;text-align:right;font-size:16px;font-weight:900;
      break-inside:avoid;page-break-inside:avoid}
    @media print{.sii-cuenta-cliente{margin-bottom:18px}}
  </style>
  <h1>Estado general de cuentas corrientes</h1>
  <p class="meta">SII PALLETS · Tu producción, nuestro compromiso. · Emitido: ${escapeHtml(fecha)}</p>
  <div class="total-box">Clientes con deuda: ${resumen.clientes} &nbsp; · &nbsp;
    Facturas pendientes: ${resumen.comprobantes} &nbsp; · &nbsp;
    <strong>Saldo general: ${money(resumen.totalSaldoCentavos)}</strong>
  </div>
  ${secciones||'<p>No hay saldos pendientes.</p>'}
  <div class="sii-total-general">TOTAL GENERAL DE TODAS LAS CUENTAS: ${money(resumen.totalSaldoCentavos)}</div>
  <p class="meta" style="margin-top:12px">Cada cuenta corriente presenta sus facturas, cobros parciales y subtotal de forma independiente. No se incluyen facturas saldadas.</p>`;
}
