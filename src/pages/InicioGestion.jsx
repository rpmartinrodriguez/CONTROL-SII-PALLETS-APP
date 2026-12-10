import React,{useMemo} from 'react';
import {diasDeAtraso,hoyArgentinaISO} from '../utils/saldosCuentasCorrientes';
import {IconWallet,IconBriefcase,IconTrendingUp,IconCalendar,IconArrowUpRight,
  IconFileText,IconBox,IconBank} from '../components/Icons';

const fmt=new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0});
const importe=n=>fmt.format(Math.max(0,Number(n)||0));
const pendiente=item=>item?.status==='paid'?0:
  Math.max(0,(Number(item?.amount)||0)-(Number(item?.paidAmount)||0));
const fechaAR=value=>{
  const match=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match?match[3]+'/'+match[2]+'/'+match[1]:'Sin fecha';
};

// Solo operaciones de lectura. No duplica indicadores contables ni emite facturas.
// Los movimientos de Cobros son registros cargados, no comprobantes ARCA verificados.
export default function InicioGestion({collectItems=[],pagosAvanzados,onNavigate,onQuickAction,online=true}){
  const resumen=useMemo(()=>{
    const hoy=hoyArgentinaISO();
    let porCobrar=0,porVencer=0,vencido=0,cantidadVencida=0,cantidadPorCobrar=0;
    const vencimientos=[];
    const clientes=new Set();
    for(const item of collectItems){
      if(!item)continue;
      const saldo=pendiente(item);
      if(saldo<=0)continue;
      porCobrar+=saldo;cantidadPorCobrar++;
      clientes.add(String(item.payee||'').trim().toLocaleLowerCase('es-AR'));
      const dias=diasDeAtraso(item.dueDate,hoy);
      if(dias!==null&&dias>0){vencido+=saldo;cantidadVencida++;}
      if(dias!==null&&dias>=-7&&dias<=0)porVencer+=saldo;
      if(dias!==null&&dias>0){
        vencimientos.push({id:item.id||item.number||'s/n',cliente:item.payee||'Cliente sin nombre',
          numero:item.number||'Sin número',saldo,dias});
      }
    }
    vencimientos.sort((a,b)=>b.dias-a.dias||b.saldo-a.saldo);
    const pagosValidos=pagosAvanzados?.ready&&Array.isArray(pagosAvanzados.items);
    let pagoPendiente=0,cantidadPagos=0;
    if(pagosValidos)for(const p of pagosAvanzados.items){
      const status=String(p.estado||'').toLocaleUpperCase('es-AR');
      if(['PAGADO','ANULADO','CANCELADO'].includes(status))continue;
      pagoPendiente+=Math.max(0,Number(p.importe)||0);cantidadPagos++;
    }
    return{porCobrar,porVencer,vencido,cantidadVencida,cantidadPorCobrar,
      clientes:clientes.size,vencimientos:vencimientos.slice(0,5),
      pagoPendiente,cantidadPagos,pagosValidos};
  },[collectItems,pagosAvanzados]);
  const tarjetas=[
    {title:'Cuentas por cobrar',value:importe(resumen.porCobrar),meta:resumen.clientes+' clientes con saldo',Icon:IconWallet,mode:'collect'},
    {title:'Deuda vencida',value:importe(resumen.vencido),meta:resumen.cantidadVencida+' comprobantes atrasados',Icon:IconTrendingUp,mode:'collect',danger:true},
    {title:'Próximos 7 días',value:importe(resumen.porVencer),meta:'Cobros con vencimiento próximo',Icon:IconCalendar,mode:'collect'},
    {title:'Pagos pendientes',value:resumen.pagosValidos?importe(resumen.pagoPendiente):'Sin sincronizar',
      meta:resumen.pagosValidos?resumen.cantidadPagos+' compromisos registrados':'Requiere datos de Pagos',Icon:IconBriefcase,mode:'pay'}
  ];
  const atajos=[
    {title:'Preparar cotización',subtitle:'Nueva propuesta comercial',Icon:IconFileText,action:()=>onQuickAction('quote')},
    {title:'Preparar remito',subtitle:'Original, duplicado y triplicado',Icon:IconBox,action:()=>onQuickAction('remito')},
    {title:'Registrar comprobante',subtitle:'Carga en Cobranzas',Icon:IconWallet,action:()=>onQuickAction('collect')},
    {title:'Consultar pagos',subtitle:'Proveedores y vencimientos',Icon:IconBank,action:()=>onNavigate('pay')}
  ];
  return <section className="sii-erp-home" aria-label="Centro de operaciones">
    <div className="sii-erp-home-head">
      <div>
        <div className="sii-erp-eyebrow">Panel empresarial · SII PALLETS</div>
        <h1>Centro de operaciones</h1>
        <p>La situación de la empresa y lo que necesita atención, en un solo lugar.</p>
      </div>
      <span className={'sii-erp-status '+(online?'is-online':'is-offline')}>
        <span aria-hidden="true"/>{online?'Datos conectados':'Información disponible sin conexión'}
      </span>
    </div>
    <div className="sii-erp-kpis">
      {tarjetas.map(({title,value,meta,Icon,mode,danger})=><button type="button" key={title}
        onClick={()=>onNavigate(mode)} className={'sii-erp-kpi '+(danger?'is-danger':'')}>
        <div className="sii-erp-kpi-top"><span>{title}</span><Icon className="w-5 h-5"/></div>
        <strong>{value}</strong><small>{meta}</small>
      </button>)}
    </div>
    <div className="sii-erp-home-grid">
      <article className="sii-erp-panel">
        <div className="sii-erp-panel-heading">
          <div><div className="sii-erp-eyebrow">Cobranzas</div><h2>Requieren atención</h2></div>
          <button type="button" className="sii-erp-link" onClick={()=>onNavigate('collect')}>
            Ver cuentas <IconArrowUpRight className="w-4 h-4"/>
          </button>
        </div>
        {!resumen.vencimientos.length?
          <div className="sii-erp-empty">No se registran facturas vencidas entre los datos cargados.</div>:
          <div className="sii-erp-attention-list">
            {resumen.vencimientos.map(i=><div key={i.id} className="sii-erp-attention-row">
              <div><strong>{i.cliente}</strong>
                <small>{i.numero} · <span className="sii-erp-overdue">Vencida hace {i.dias} {i.dias===1?'día':'días'}</span></small>
              </div>
              <b>{importe(i.saldo)}</b>
            </div>)}
          </div>}
        <div className="sii-erp-panel-foot">
          <span>Por vencer esta semana</span><strong>{importe(resumen.porVencer)}</strong>
        </div>
      </article>
      <article className="sii-erp-panel">
        <div className="sii-erp-panel-heading">
          <div><div className="sii-erp-eyebrow">Accesos rápidos</div><h2>¿Qué necesitás hacer?</h2></div>
        </div>
        <div className="sii-erp-shortcuts">
          {atajos.map(({title,subtitle,Icon,action})=><button type="button" key={title}
            onClick={action} className="sii-erp-shortcut">
            <span className="sii-erp-shortcut-icon"><Icon className="w-5 h-5"/></span>
            <span><strong>{title}</strong><small>{subtitle}</small></span>
            <IconArrowUpRight className="w-4 h-4"/>
          </button>)}
        </div>
      </article>
    </div>
    <div className="sii-erp-home-grid">
      <article className="sii-erp-panel">
        <div className="sii-erp-panel-heading"><div>
          <div className="sii-erp-eyebrow">Flujo comercial</div><h2>Del pedido al cobro</h2>
        </div></div>
        <div className="sii-erp-workflow">
          {[
            {label:'Cotizaciones',hint:'Propuestas y clientes',mode:'quotesPDF'},
            {label:'Remitos',hint:'Entrega de mercadería',mode:'remitos'},
            {label:'Cobranzas',hint:'Factura registrada y saldo',mode:'collect'},
            {label:'Balance',hint:'Resultados y posición',mode:'balance'}
          ].map((step,i)=><React.Fragment key={step.mode}>
            <button type="button" onClick={()=>onNavigate(step.mode)}>
              <span>{String(i+1).padStart(2,'0')}</span>
              <strong>{step.label}</strong><small>{step.hint}</small>
            </button>{i<3&&<span className="sii-erp-flow-arrow" aria-hidden="true">›</span>}
          </React.Fragment>)}
        </div>
        <p className="sii-erp-note">Estos módulos conservan sus datos actuales. La secuencia muestra cómo trabajar, no automatiza el movimiento entre documentos.</p>
      </article>
      <article className="sii-erp-panel">
        <div className="sii-erp-panel-heading">
          <div><div className="sii-erp-eyebrow">Dirección</div><h2>Lecturas claras</h2></div>
        </div>
        <div className="sii-erp-insights">
          <button type="button" onClick={()=>onNavigate('billing')}>
            <IconFileText className="w-5 h-5"/><span><b>Análisis IVA</b><small>Informe actual, no emisión ARCA</small></span>
            <IconArrowUpRight className="w-4 h-4"/>
          </button>
          <button type="button" onClick={()=>onNavigate('pallets')}>
            <IconBox className="w-5 h-5"/><span><b>Pallets y costos</b><small>Modelos y parámetros operativos</small></span>
            <IconArrowUpRight className="w-4 h-4"/>
          </button>
        </div>
      </article>
    </div>
  </section>;
}
