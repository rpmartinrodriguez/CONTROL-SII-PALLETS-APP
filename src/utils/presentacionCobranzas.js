// Agrupación exclusivamente visual del historial de Cobranzas.
// No recalcula deuda contable ni modifica el orden persistido en Firebase.
export function clasificarVencimientoCobro(item,getDays){
  if(item?.status==='paid')return 'pagados';
  if(!item?.dueDate)return 'sinFecha';
  const dias=getDays(item?.dueDate);
  if(!Number.isFinite(dias))return 'sinFecha';
  if(dias<0)return 'vencidos';
  if(dias<=7)return 'semana';
  return 'futuro';
}

export function resumirVencimientosCliente(items=[],getDays){
  const grupos={vencidos:[],semana:[],futuro:[],sinFecha:[],pagados:[]};
  const saldos={vencidos:0,semana:0,futuro:0,sinFecha:0};
  for(const item of items){
    if(!item)continue;
    const tipo=clasificarVencimientoCobro(item,getDays);
    grupos[tipo].push(item);
    if(tipo!=='pagados')
      saldos[tipo]+=Math.max(0,(Number(item.amount)||0)-(Number(item.paidAmount)||0));
  }
  return {
    grupos,
    saldos,
    pendientes:grupos.vencidos.length+grupos.semana.length+grupos.futuro.length+grupos.sinFecha.length,
    total:grupos.vencidos.length+grupos.semana.length+grupos.futuro.length+grupos.sinFecha.length+grupos.pagados.length
  };
}
