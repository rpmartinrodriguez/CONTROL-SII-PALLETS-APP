import { generarPdfInformeNativo } from './pdfInformeNativo';
/* Visor de informes seguro para escritorio y PWA móvil.
 * Safari iOS puede bloquear .print() dentro de un iframe: en móvil usamos
 * una vista previa DOM y exportamos un PDF para la hoja nativa de compartir.
 */
const clean=s=>String(s||'Reporte_SII').replace(/[^a-zA-Z0-9_.-]+/g,'_').slice(0,90);
export function abrirVisorImpresion({titulo,contenido,css,nombreArchivo,accionInicial}){
  if(typeof document==='undefined')return;
  document.getElementById('sii-visor-impresion')?.querySelector('[data-close]')?.click();
  const mobile=window.matchMedia?.('(max-width:767px)').matches || /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const overlay=document.createElement('section');
  overlay.id='sii-visor-impresion';
  overlay.setAttribute('role','dialog');
  overlay.setAttribute('aria-modal','true');
  overlay.setAttribute('aria-label','Imprimir o compartir informe');
  overlay.className='sii-print-overlay';
  const header=document.createElement('header');
  header.className='sii-print-toolbar';
  const label=document.createElement('div');
  label.className='sii-print-heading';
  const title=document.createElement('strong');
  title.textContent=titulo||'Informe SII PALLETS';
  const desc=document.createElement('small');
  desc.textContent='Vista previa · Imprimir, compartir o volver sin salir de la aplicación.';
  label.append(title,desc);
  header.appendChild(label);
  const actions=document.createElement('div');
  actions.className='sii-print-actions';
  const makeButton=(text,action,extra='')=>{
    const b=document.createElement('button');
    b.type='button';b.textContent=text;b.className='sii-print-btn '+extra;
    b.addEventListener('click',action);actions.appendChild(b);
    return b;
  };
  const previousFocus=document.activeElement;
  const previousOverflow=document.body.style.overflow;
  let closed=false;
  const close=()=>{
    if(closed)return;
    closed=true;
    window.removeEventListener('keydown',escape);
    document.body.style.overflow=previousOverflow;
    overlay.remove();
    previousFocus?.focus?.();
  };
  const escape=e=>{if(e.key==='Escape')close();};
  const filename=clean(nombreArchivo)+'.pdf';
  const srcdoc='<!doctype html><html lang="es"><head><meta charset="utf-8"/>'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"/><style>'+
    (css||'')+' @media print{@page{size:A4;margin:12mm}body{padding:0!important}}</style></head>'+
    '<body><div class="report-container">'+(contenido||'')+'</div></body></html>';
  const iframe=document.createElement('iframe');
  iframe.className='sii-print-frame';
  iframe.title='Vista previa del informe';
  iframe.setAttribute('sandbox','allow-same-origin allow-modals');
  iframe.srcdoc=srcdoc;
  // En iOS un iframe srcdoc puede quedar en blanco. La vista previa móvil
  // es DOM normal, con scroll independiente y un botón Volver siempre visible.
  const mobilePreview=document.createElement('div');
  mobilePreview.className='sii-print-mobile-preview';
  const sheet=document.createElement('div');
  sheet.className='sii-print-mobile-sheet report-container';
  sheet.innerHTML=contenido||'';
  mobilePreview.appendChild(sheet);

  const status=document.createElement('p');
  status.className='sii-print-status';
  status.setAttribute('role','status');
  status.style.cssText='font-size:12px;font-weight:700;color:#17447f;padding:0 12px;background:#fff;';
  const notify=text=>{status.textContent=text;};
  async function pdfBlob(){
    // El PDF se arma con texto/tablas nativas, desde el mismo HTML del visor.
    // A diferencia de la captura html2canvas, no depende de capas visibles,
    // scroll, zoom ni ventanas superpuestas de la PWA.
    return await generarPdfInformeNativo({titulo,contenido});
  }
  function downloadBlob(blob){
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  async function shareOrSave(blob,printIntent){
    const file=typeof File==='function'
      ?new File([blob],filename,{type:'application/pdf'}):null;
    if(file&&navigator.share && (!navigator.canShare||navigator.canShare({files:[file]}))){
      try{
        await navigator.share({title:titulo||'Informe SII PALLETS',files:[file]});
        notify(printIntent?'Desde la hoja del dispositivo podés elegir Imprimir.':'Se abrió el menú de compartir.');
        return;
      }catch(err){
        if(err?.name==='AbortError'){notify('Operación cancelada. Podés volver o guardar el PDF.');return;}
        // Si Safari rechaza la acción nativa, descargar en vez de bloquear.
        console.warn('Compartir PDF no disponible:',err?.message||String(err));
      }
    }
    downloadBlob(blob);
    notify(printIntent?'PDF guardado: abrilo en Archivos para imprimirlo.':'PDF descargado: podés adjuntarlo a WhatsApp o correo.');
  }
  // Preparar el PDF al abrir el visor: cuando el usuario pulsa Compartir,
  // navigator.share recibe el archivo ya listo durante el gesto del usuario.
  // En iPhone, esperar a html2canvas/importaciones tras el toque podía perder
  // la autorización del sistema para abrir la hoja de compartir.
  let preparedPdf=null;
  let preparation=null;
  const prepare=()=>{
    if(!preparation){
      preparation=pdfBlob().then(blob=>{
        preparedPdf=blob;
        if(!closed){
          notify('PDF listo para imprimir, guardar o compartir.');
          exportButtons.forEach(button=>{button.disabled=false;});
        }
        return blob;
      }).catch(err=>{
        if(!closed)notify('No se pudo generar el PDF: '+(err?.message||String(err))+
          '. La impresión en pantalla sigue disponible.');
        throw err;
      });
    }
    return preparation;
  };
  const exportButtons=[];
  let busy=false;
  async function operate(action){
    if(busy||closed)return;
    busy=true;
    const buttons=[...actions.querySelectorAll('button')].filter(x=>!x.hasAttribute('data-close'));
    buttons.forEach(b=>{b.disabled=true;});
    notify(preparedPdf?'Preparando acción…':'Preparando el documento…');
    try{
      const blob=preparedPdf||await prepare();
      if(closed)return;
      if(action==='save'){downloadBlob(blob);notify('PDF guardado. Podés volver a Cobros.');}
      else await shareOrSave(blob,action==='print');
    }catch(err){
      if(!closed)notify('No se pudo preparar el PDF: '+(err?.message||String(err))+'. Probá nuevamente o usá la vista de escritorio.');
    }finally{busy=false;buttons.forEach(b=>{b.disabled=false;});}
  }
  const back=makeButton('← Volver a la app',close,'sii-print-back');
  back.setAttribute('data-close','true');
  const printButton=makeButton('Imprimir',()=>{
    if(mobile){void operate('print');return;}
    try{iframe.contentWindow?.focus();iframe.contentWindow?.print();}
    catch{notify('No se pudo abrir Imprimir. Usá Guardar PDF.');}
  },'sii-print-primary');
  const shareButton=makeButton('Compartir',()=>{void operate('share');});
  const saveButton=makeButton('Guardar PDF',()=>{void operate('save');});
  exportButtons.push(shareButton,saveButton);
  if(mobile)exportButtons.push(printButton);
  exportButtons.forEach(button=>{button.disabled=true;});
  header.appendChild(actions);
  overlay.append(header,status,iframe,mobilePreview);
  document.body.style.overflow='hidden';
  document.body.appendChild(overlay);
  window.addEventListener('keydown',escape);
  back.focus();
  notify('Preparando PDF con el contenido del informe…');
  void prepare().catch(()=>{});
  if(accionInicial==='save'){
    // Mantiene la descarga directa desde los botones de cada cliente, usando
    // el mismo motor y mostrando la vista previa si el dispositivo bloquea
    // la descarga automática.
    void operate('save');
  }
}
