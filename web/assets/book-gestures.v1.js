/* Touch-only page turns. Scrolling, zooming, links and selection retain native behavior. */
(function(root){
  "use strict";
  function direction(dx,dy,elapsed,rtl=false){
    if(elapsed>850 || Math.abs(dx)<42 || Math.abs(dx)<Math.abs(dy)*1.5) return 0;
    return (dx<0?1:-1)*(rtl?-1:1);
  }
  function bind(target,turn,{enabled=()=>true,isRtl=()=>false}={}){
    let start=null;
    const blocked="a,button,input,select,textarea,label,[role=button],[contenteditable],canvas,pre,video,audio,.tool-leaf";
    target.addEventListener("pointerdown",event=>{
      if(event.pointerType!=="touch")return;
      if(!event.isPrimary){start=null;return;}
      if(!enabled()||event.target.closest?.(blocked)||event.clientX<20 || event.clientX>document.documentElement.clientWidth-20) return;
      start={id:event.pointerId,x:event.clientX,y:event.clientY,at:event.timeStamp};
    },{passive:true});
    target.addEventListener("pointercancel",()=>{start=null;},{passive:true});
    target.addEventListener("pointerup",event=>{
      if(!start||event.pointerId!==start.id)return;
      const gesture=start;start=null;
      if(!enabled()||root.getSelection?.()?.toString()) return;
      const step=direction(event.clientX-gesture.x,event.clientY-gesture.y,event.timeStamp-gesture.at,isRtl());
      if(step)turn(step);
    },{passive:true});
  }
  root.HCUPageGestures={bind,direction};
  if(typeof module==="object"&&module.exports) module.exports={bind,direction};
})(typeof window==="object"?window:globalThis);
