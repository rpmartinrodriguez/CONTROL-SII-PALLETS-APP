import React,{useEffect,useState} from 'react';
import {
  IconBox,IconBriefcase,IconDownload,IconFileText,IconLayers,IconTrendingUp,
  IconWallet,IconX,IconBuilding,IconBank,IconPieChart
} from './Icons';

const principales=[
  {id:'gestion',nombre:'Inicio',Icono:IconBuilding},
  {id:'quotesPDF',nombre:'Comercial',Icono:IconFileText},
  {id:'collect',nombre:'Cobranzas',Icono:IconBriefcase},
  {id:'pay',nombre:'Pagos',Icono:IconWallet}
];
const grupos=[
  {titulo:'Finanzas',items:[
    {id:'cashbox',nombre:'Caja',Icono:IconBox},
    {id:'wallet',nombre:'Cartera de cheques',Icono:IconBank}]},
  {titulo:'Operaciones',items:[
    {id:'pallets',nombre:'Producción y pallets',Icono:IconLayers}]},
  {titulo:'Dirección',items:[
    {id:'balance',nombre:'Balance',Icono:IconTrendingUp},
    {id:'billing',nombre:'Análisis IVA',Icono:IconPieChart},
    {id:'migration',nombre:'Respaldo',Icono:IconDownload}]}
];
const otros=grupos.flatMap(x=>x.items);
export default function NavegacionMovil({modo,cambiarModo}){
  const [abierto,setAbierto]=useState(false);
  useEffect(()=>{setAbierto(false);},[modo]);
  useEffect(()=>{
    if(!abierto)return;
    const key=e=>{if(e.key==='Escape')setAbierto(false);};
    window.addEventListener('keydown',key);
    return()=>window.removeEventListener('keydown',key);
  },[abierto]);
  const elegir=id=>{setAbierto(false);cambiarModo(id);};
  const esOtro=otros.some(x=>x.id===modo);
  return <nav className="sii-mobile-dock md:hidden" aria-label="Navegación de CPallet">
    {abierto&&<>
      <button type="button" className="sii-mobile-backdrop" aria-label="Cerrar menú" onClick={()=>setAbierto(false)}/>
      <div className="sii-mobile-more" role="dialog" aria-modal="true" aria-label="Más módulos de CPallet">
        <div className="flex items-center justify-between mb-2">
          <strong className="text-slate-900 text-sm">Áreas de CPallet</strong>
          <button type="button" aria-label="Cerrar" onClick={()=>setAbierto(false)} className="rounded-xl p-2 bg-slate-100">
            <IconX className="w-5 h-5"/>
          </button>
        </div>
        {grupos.map(grupo=><section key={grupo.titulo}>
          <h2 className="text-[10px] tracking-widest uppercase font-extrabold text-slate-500 mt-4 mb-2">{grupo.titulo}</h2>
          <div className="grid grid-cols-2 gap-2">
            {grupo.items.map(({id,nombre,Icono})=><button key={id} type="button" onClick={()=>elegir(id)}
              aria-current={modo===id?'page':undefined}
              className={'sii-mobile-more-item '+(modo===id?'sii-mobile-more-item-active':'')}>
              <Icono className="w-5 h-5"/><span>{nombre}</span>
            </button>)}
          </div>
        </section>)}
      </div>
    </>}
    <div className="sii-mobile-tabs">
      {principales.map(({id,nombre,Icono})=><button key={id} type="button" onClick={()=>elegir(id)}
        aria-label={'Abrir '+nombre} aria-current={modo===id?'page':undefined}
        className={'sii-mobile-tab '+(modo===id?'sii-mobile-tab-active':'')}>
        <Icono className="w-5 h-5"/><span>{nombre}</span>
      </button>)}
      <button type="button" onClick={()=>setAbierto(v=>!v)} aria-expanded={abierto}
        aria-label="Más módulos" className={'sii-mobile-tab '+(abierto||esOtro?'sii-mobile-tab-active':'')}>
        <IconLayers className="w-5 h-5"/><span>Más</span>
      </button>
    </div>
  </nav>;
}
