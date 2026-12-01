// En equipos donde la rueda llega con Ctrl presionado (tecla/driver),
// el navegador intenta ampliar la página. Dentro de SII se interpreta
// como desplazamiento vertical. El wheel normal se deja intacto.
(()=>{
  const scrollable = el=>{
    if(!(el instanceof Element))return false;
    const css=getComputedStyle(el);
    return /^(auto|scroll|overlay)$/.test(css.overflowY) && el.scrollHeight>el.clientHeight+1;
  };
  const wheelPixels=e=>{
    if(e.deltaMode===1)return e.deltaY*16;
    if(e.deltaMode===2)return e.deltaY*(window.innerHeight||720);
    return e.deltaY;
  };
  const onWheel=e=>{
    if(!e.ctrlKey || e.altKey || e.metaKey || !e.cancelable || !e.deltaY)return;
    e.preventDefault();
    const delta=wheelPixels(e);
    let parent=e.target instanceof Element?e.target:null;
    while(parent){
      if(scrollable(parent)){
        // Si el contenedor llegó al límite, continúa por la página.
        const down=delta>0;
        if((down&&parent.scrollTop+parent.clientHeight<parent.scrollHeight-1)||
           (!down&&parent.scrollTop>0)){
          parent.scrollBy({top:delta,behavior:'auto'});
          return;
        }
      }
      parent=parent.parentElement;
    }
    window.scrollBy({top:delta,behavior:'auto'});
  };
  document.addEventListener('wheel',onWheel,{capture:true,passive:false});
})();
