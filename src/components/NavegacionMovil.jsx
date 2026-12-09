import React,{useEffect,useState} from 'react';
import {AREAS_GESTION,areaPorModo} from '../utils/navegacionGestion';
import {IconBox,IconFileText,IconWallet,IconBriefcase,IconLayers,IconX,
  IconPieChart,IconBank,IconDownload,IconTrendingUp} from './Icons';

const ICONOS={
  home:IconTrendingUp,quotesPDF:IconFileText,remitos:IconFileText,
  collect:IconWallet,pay:IconBriefcase,cashbox:IconBox,wallet:IconBank,
  pallets:IconLayers,balance:IconTrendingUp,billing:IconPieChart,
  migration:IconDownload
};
const PRINCIPALES=[
  {id:'home',nombre:'Inicio',Icon:IconTrendingUp},
  {id:'quotesPDF',nombre:'Comercial',Icon:IconFileText},
  {id:'collect',nombre:'Cobros',Icon:IconWallet},
  {id:'pay',nombre:'Pagos',Icon:IconBriefcase}
];
const RESTO=AREAS_GESTION.flatMap(area=>area.items.filter(i=>!PRINCIPALES.some(p=>p.id===i.id))
  .map(item=>({...item,area:area.titulo})));
export default function NavegacionMovil({modo,cambiarModo}){
  const [abierto,setAbierto]=useState(false);
  useEffect(()=>setAbierto(false),[modo]);
  useEffect(()=>{
    if(!abierto)return;
    const key=e=>{if(e.key==='Escape')setAbierto(false)};
    window.addEventListener('keydown',key);
    return()=>window.removeEventListener('keydown',key);
  },[abierto]);
  const navegar=id=>{setAbierto(false);cambiarModo(id)};
  const activaResto=RESTO.some(r=>r.id===modo);
  return <nav className="sii-mobile-dock md:hidden" aria-label="Navegación móvil de SII PALLETS">
    {abierto&&<>
      <button type="button" className="sii-mobile-backdrop" aria-label="Cerrar menú" onClick={()=>setAbierto(false)}/>
      <section role="dialog" aria-modal="true" aria-label="Áreas adicionales" className="sii-mobile-more">
        <div className="flex justify-between items-center gap-3 mb-3">
          <div><p className="text-[10px] font-black text-blue-700 tracking-widest">SII PALLETS</p>
            <h2 className="text-base font-black text-slate-900">Todas las áreas</h2></div>
          <button type="button" aria-label="Cerrar menú" className="rounded-xl p-2 bg-slate-100"
            onClick={()=>setAbierto(false)}><IconX className="w-5 h-5"/></button>
        </div>
        {AREAS_GESTION.filter(a=>a.items.some(i=>RESTO.some(r=>r.id===i.id))).map(area=>
          <div key={area.id} className="mb-3">
            <p className="text-[10px] tracking-wider font-black text-slate-500 uppercase mb-2">{area.titulo}</p>
            <div className="grid grid-cols-2 gap-2">
              {area.items.filter(i=>RESTO.some(r=>r.id===i.id)).map(item=>{
                const Icon=ICONOS[item.id]||IconLayers;
                return <button type="button" key={item.id} onClick={()=>navegar(item.id)}
                  aria-current={modo===item.id?'page':undefined}
                  className={'sii-mobile-more-item '+(modo===item.id?'sii-mobile-more-item-active':'')}>
                  <Icon className="w-5 h-5"/><span>{item.titulo}</span>
                </button>;
              })}
            </div>
          </div>)}
      </section>
    </>}
    <div className="sii-mobile-tabs">
      {PRINCIPALES.map(({id,nombre,Icon})=><button key={id} type="button"
        onClick={()=>navegar(id)} aria-current={modo===id?'page':undefined}
        className={'sii-mobile-tab '+(modo===id?'sii-mobile-tab-active':'')}>
        <Icon className="w-5 h-5"/><span>{nombre}</span>
      </button>)}
      <button type="button" onClick={()=>setAbierto(v=>!v)} aria-expanded={abierto}
        aria-label="Ver más áreas" className={'sii-mobile-tab '+(abierto||activaResto?'sii-mobile-tab-active':'')}>
        <IconLayers className="w-5 h-5"/><span>Más</span>
      </button>
    </div>
  </nav>;
}
