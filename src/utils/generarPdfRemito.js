import { LOGO_PRESUPUESTO } from '../assets/logoPresupuesto';
import { EMISOR,fechaAR } from './presupuestosSii.js';
import { REMITO_COPIAS,validarRemito,nombreArchivoRemito } from './remitosSii.js';

const t=(pdf,value,x,y,size=8,options={})=>{
  pdf.setFont('helvetica',options.bold?'bold':'normal');
  pdf.setFontSize(size);
  pdf.setTextColor(25,30,35);
  pdf.text(String(value??''),x,y,{align:options.align||'left'});
};
const fmtCantidad=n=>Number(n).toLocaleString('es-AR',{minimumFractionDigits:3,maximumFractionDigits:3});
const textoLineas=(pdf,value,width,max=2)=>{
  const raw=String(value||'');
  const arr=pdf.splitTextToSize(raw,width);
  if(arr.length<=max)return arr;
  throw Error('Una descripción no entra en el remito. Abreviá: '+raw.slice(0,45));
};
const logoOriginalPNG=async()=>new Promise((resolve,reject)=>{
  const image=new Image();
  image.onload=()=>{
    try{
      const canvas=document.createElement('canvas');
      canvas.width=image.naturalWidth;
      canvas.height=image.naturalHeight;
      const ctx=canvas.getContext('2d');
      if(!ctx)throw Error('Canvas no disponible.');
      ctx.drawImage(image,0,0);
      resolve(canvas.toDataURL('image/png'));
    }catch(error){reject(error);}
  };
  image.onerror=()=>reject(Error('No se pudo cargar el logo original de SII PALLETS.'));
  image.src=LOGO_PRESUPUESTO;
});
const camposCabecera=(pdf,remito,logo,copia)=>{
  pdf.setDrawColor(62,68,76);pdf.setLineWidth(.22);
  pdf.rect(8,8,194,281);
  pdf.line(8,15,202,15);
  t(pdf,copia,105,12.7,8,{bold:true,align:'center'});
  pdf.line(8,72,202,72);
  pdf.line(106,15,106,72);
  if(logo)pdf.addImage(logo,'PNG',11,20,30,28);
  t(pdf,'SOLUCIONES INDUSTRIALES',72,26,6.8,{bold:true,align:'center'});
  t(pdf,'INTEGRALES EN PALLETS',72,31,6.8,{bold:true,align:'center'});
  t(pdf,'www.siipallets.com',24,51,6.3,{align:'center'});
  t(pdf,'Razón Social: '+EMISOR.razonSocial,11,55.5,7);
  t(pdf,'Domicilio Comercial: '+EMISOR.domicilio,11,61,6.65);
  t(pdf,EMISOR.localidad,11,65.5,6.7);
  t(pdf,'Condición frente al IVA: '+EMISOR.iva,11,70,6.6);
  pdf.rect(109,18,15,15);
  t(pdf,'R',116.5,30.2,18,{bold:true,align:'center'});
  t(pdf,'REMITO',166,27.4,13,{bold:true,align:'center'});
  t(pdf,'Compr. Nro.: '+(remito.numero||'________________'),110.5,38.4,8,{bold:true});
  t(pdf,'Fecha de Emisión: '+(remito.fecha?fechaAR(remito.fecha):'____/____/________'),110.5,44,7.5);
  t(pdf,'CUIT: '+EMISOR.cuit,110.5,50.5,8,{bold:true});
  t(pdf,'Ingresos Brutos: '+EMISOR.ingresosBrutos,110.5,56.5,7);
  t(pdf,'Fecha de Inicio de Actividades: '+EMISOR.inicioActividades,110.5,63,7);
  // Cliente de la misma colección usada por Cotizaciones.
  pdf.line(8,95,202,95);
  const cliente=remito.cliente||{};
  const r1=textoLineas(pdf,'Señor(es): '+(cliente.razonSocial||'___________________'),90,2);
  const r2=textoLineas(pdf,'Domicilio: '+(cliente.domicilio||'___________________'),89,2);
  r1.forEach((s,i)=>t(pdf,s,11,78+i*4.2,7.2,{bold:i===0}));
  r2.forEach((s,i)=>t(pdf,s,109,78+i*4.2,7.05));
  t(pdf,'CUIT: '+(cliente.cuit||'________________'),11,90.3,7);
  const iva=String(cliente.condicionIVA||'___________________');
  const ivaLines=textoLineas(pdf,'Condición frente al IVA: '+iva,91,2);
  ivaLines.forEach((s,i)=>t(pdf,s,109,88.2+i*4.0,6.8));
  pdf.line(8,103,202,103);
  t(pdf,'Cond. Venta: '+(remito.condicionVenta||'_________________'),11,100.5,7.1);
  t(pdf,'Vendedor: '+(remito.vendedor||'_________________'),137,100.5,7.1);
};
const tablaRemito=(pdf,remito,enBlanco)=>{
  // La columna Auxiliar mide 12 mm (1,2 cm); el espacio recuperado
  // se aprovecha en Descripción para productos largos.
  const xs=[8,20,148,160,202];
  pdf.setDrawColor(70,77,86);pdf.setLineWidth(.18);
  pdf.setFillColor(229,231,234);
  pdf.rect(8,103,194,9,'FD');
  xs.slice(1,-1).forEach(x=>pdf.line(x,103,x,220));
  ['Ítem','Descripción','Auxiliar','Cantidad'].forEach((label,i)=>
    t(pdf,label,xs[i]+(i>=2?(xs[i+1]-xs[i])/2:2),108.7,i===2?6.2:7,
      {bold:true,align:i>=2?'center':'left'}));
  let y=112;
  const rows=enBlanco?Array.from({length:10},()=>null):remito.items;
  for(let i=0;i<rows.length;i++){
    const row=rows[i];
    pdf.setFont('helvetica','normal');pdf.setFontSize(7.1);
    const descripcion=row?(row.codigo?row.codigo+' - ':'')+row.descripcion:'';
    const parts=row?textoLineas(pdf,descripcion,123,2):[];
    const h=row?Math.max(7.4,parts.length*4.1+2.6):9;
    if(y+h>220)throw Error('Los productos superan el espacio de la hoja. Reducí los renglones o abreviá las descripciones.');
    if(row){
      t(pdf,String(i+1).padStart(4,'0'),9.4,y+4.6,6.7);
      parts.forEach((line,j)=>t(pdf,line,22,y+4.5+j*4.1,7.1));
      const auxiliar=String(row.auxiliar||'');
      pdf.setFont('helvetica','normal');pdf.setFontSize(6.4);
      if(pdf.getTextWidth(auxiliar)>xs[3]-xs[2]-1.2)
        throw Error('El campo Auxiliar del ítem '+(i+1)+' no entra en la columna de 1,2 cm. Acortalo.');
      t(pdf,auxiliar,(xs[2]+xs[3])/2,y+4.5,6.4,{align:'center'});
      t(pdf,fmtCantidad(row.cantidad),180.5,y+4.5,8,{align:'center'});
    }
    y+=h;
    pdf.setDrawColor(210,214,220);pdf.setLineWidth(.10);
    pdf.line(8,y,202,y);
  }
  pdf.setDrawColor(70,77,86);pdf.setLineWidth(.22);
  pdf.line(8,220,202,220);
};
const firmasYNotas=(pdf,remito)=>{
  pdf.setDrawColor(66,73,80);pdf.setLineWidth(.22);
  pdf.line(8,249,202,249);
  // Área de recepción a completar por el receptor.
  [[12,67,'Firma'],[78,142,'Aclaración'],[155,197,'DNI']].forEach(([a,b,label])=>{
    pdf.line(a,238,b,238);
    t(pdf,label,(a+b)/2,243,7.1,{align:'center'});
  });
  const label=(l,v)=>l+': '+(v||'_________________');
  pdf.setFont('helvetica','normal');pdf.setFontSize(8);
  // Origen y destino son opcionales: no imprimir ni el rótulo ni
  // una línea de guiones cuando no fueron completados.
  const origen=String(remito.origen||'').trim();
  const destino=String(remito.destino||'').trim();
  const par1=[origen?'ORIGEN: '+origen:'',destino?'DESTINO: '+destino:'']
    .filter(Boolean).join('  -  ');
  const par2=label('TRANSPORTE',remito.transporte)+'  -  '+label('CHOFER',remito.chofer);
  const lines1=par1?pdf.splitTextToSize(par1,185):[];
  const lines2=pdf.splitTextToSize(par2,185);
  if(lines1.length>2||lines2.length>2)
    throw Error('Los campos de origen, destino, transporte o chofer son demasiado largos.');
  let y=255.3;
  for(const linea of lines1){t(pdf,linea,11,y,7.1);y+=4;}
  for(const linea of lines2){t(pdf,linea,11,y,7.1);y+=4;}
  pdf.line(8,268,202,268);
  const nota=String(remito.nota||'');
  if(nota){
    pdf.setFont('helvetica','bold');pdf.setFontSize(7.3);
    const notaLines=pdf.splitTextToSize('NOTAS: '+nota,187);
    if(notaLines.length>3)throw Error('Las notas no entran en el espacio del remito. Acortá el texto.');
    notaLines.forEach((line,i)=>t(pdf,line,11,273+i*3.85,7.3,{bold:true}));
  }else t(pdf,'NOTAS:',11,273,7.1,{bold:true});
  pdf.line(8,284,202,284);
};
export async function generarPdfRemito(form,{enBlanco=false}={}){
  const data=validarRemito(form,{enBlanco});
  const [{jsPDF},logo]=await Promise.all([import('jspdf'),logoOriginalPNG()]);
  const pdf=new jsPDF({orientation:'portrait',unit:'mm',format:'a4',compress:true});
  pdf.setProperties({
    title:'Remito '+(data.numero||'en blanco')+' · SII PALLETS',
    subject:'Remito de entrega por triplicado',author:EMISOR.razonSocial
  });
  REMITO_COPIAS.forEach((copia,i)=>{
    if(i>0)pdf.addPage('a4','portrait');
    camposCabecera(pdf,data,logo,copia);
    tablaRemito(pdf,data,enBlanco);
    firmasYNotas(pdf,data);
  });
  return {blob:pdf.output('blob'),filename:nombreArchivoRemito(data,enBlanco),copias:REMITO_COPIAS.length};
}
export function descargarRemito(blob,nombre){
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download=nombre;
  document.body.appendChild(a);
  a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10*60*1000);
}
