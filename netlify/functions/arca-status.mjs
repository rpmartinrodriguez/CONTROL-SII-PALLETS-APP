import {firebaseAdmin,allowedEmails,loginRequired,jsonResponse} from '../lib/push-core.mjs';

// Solo diagnóstico de preparación. No devuelve secretos, claves, certificados,
// tokens de ARCA, ni habilita la emisión en producción.
export default async function handler(request){
  if(request.method!=='GET')return jsonResponse(405,{error:'Método no permitido.'});
  try{
    const origin=request.headers.get('origin');
    if(origin&&origin!==new URL(request.url).origin)return jsonResponse(403,{error:'Origen no permitido.'});
    // Un endpoint fiscal nunca se habilita con acceso anónimo, ni aunque
    // el entorno antiguo de notificaciones acepte cuentas anónimas.
    if(!loginRequired()||!allowedEmails().length)
      return jsonResponse(503,{error:'Primero habilitá el acceso administrativo seguro.'});
    const token=(request.headers.get('authorization')||'').replace(/^Bearer\s+/i,'');
    if(!token)return jsonResponse(401,{error:'Necesitás iniciar sesión.'});
    const decoded=await firebaseAdmin().auth.verifyIdToken(token,true);
    if(decoded.firebase?.sign_in_provider!=='password'||
       !allowedEmails().includes(String(decoded.email||'').toLowerCase()))
      return jsonResponse(403,{error:'Acceso no autorizado.'});
    const environment=String(process.env.ARCA_AMBIENTE||'').toLowerCase();
    const configuracion={
      cuit:Boolean(/^\d{11}$/.test(String(process.env.ARCA_CUIT||'').replace(/\D/g,''))),
      puntoVenta:Boolean(/^\d{1,5}$/.test(String(process.env.ARCA_PUNTO_VENTA||''))&&Number(process.env.ARCA_PUNTO_VENTA)>0),
      certificado:Boolean(String(process.env.ARCA_CERT_PEM||'').includes('BEGIN CERTIFICATE')),
      clavePrivada:Boolean(String(process.env.ARCA_KEY_PEM||'').includes('BEGIN')&&String(process.env.ARCA_KEY_PEM||'').includes('PRIVATE KEY')),
      ambiente:['homologacion','produccion'].includes(environment)
    };
    return jsonResponse(200,{
      integracion:'ARCA · WSAA / WSFEv1',
      ambiente:configuracion.ambiente?environment:'sin_configurar',
      configuracion,
      configuracionCompleta:Object.values(configuracion).every(Boolean),
      emisionHabilitada:false,
      mensaje:'Etapa de prueba: lectura segura de configuración. Sin emisor WSFEv1 activo, no se autoriza ningún comprobante, no se pide CAE ni se consume numeración fiscal.'
    });
  }catch(error){
    console.error('CPallet / estado ARCA:',error?.code||'error');
    return jsonResponse(503,{error:'No fue posible verificar la configuración fiscal desde el servidor.'});
  }
}
