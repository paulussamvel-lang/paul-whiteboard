// Keep the editor's native controls and event handlers; only add a movable shell.
export function mountFloatingToolbars(root) {
  const attached = new Map();
  const specs = [
    ['.App-toolbar-container', 'drawing', '绘图工具', 'top'],
    ['.quick-tools', 'quick', '快捷插入', 'bottom'],
    ['.App-menu__left', 'properties', '样式设置', 'left'],
  ];
  const icon = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M8 5h1m6 0h1M8 12h1m6 0h1M8 19h1m6 0h1"/></svg>';
  function attach(node, id, label, anchor) {
    const key = `paul-toolbar-${id}-v1`, originalStyle = node.getAttribute('style');
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
    let folded = saved.folded === true;
    let position = Number.isFinite(saved.x) && Number.isFinite(saved.y) ? {x:saved.x,y:saved.y} : null;
    const naturalWidth = Math.max(node.getBoundingClientRect().width, 180);
    const bar = document.createElement('div'); bar.className = 'float-controls';
    const handle = document.createElement('button'); handle.type='button'; handle.className='float-grip';
    handle.innerHTML=icon; handle.setAttribute('aria-label',`拖动${label}`);
    handle.title='拖动调整位置；方向键微调，Home 复位';
    const title=document.createElement('span'); title.textContent=label;
    const reset=document.createElement('button'); reset.type='button';reset.className='float-reset';
    reset.setAttribute('aria-label',`重置${label}位置`);reset.title='恢复默认位置';
    reset.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 11a9 9 0 1 1 3 8M3 4v7h7"/></svg>';
    const toggle=document.createElement('button');toggle.type='button';toggle.className='float-toggle';
    bar.append(handle,title,reset,toggle);node.prepend(bar);node.classList.add('paul-float');node.dataset.floatingToolbar=id;
    const persist=()=>{try{localStorage.setItem(key,JSON.stringify({...position,folded}));}catch{}};
    function layout() {
      const bounds=root.getBoundingClientRect();
      node.style.width=`${Math.min(folded?180:naturalWidth,Math.max(0,bounds.width-16))}px`;
      node.style.maxHeight=`${Math.max(40,bounds.height-(anchor==='left'?82:16))}px`;
      const width=node.getBoundingClientRect().width,height=node.getBoundingClientRect().height;
      const target=position || {x:anchor==='left'?12:(bounds.width-width)/2,y:anchor==='bottom'?bounds.height-height-62:anchor==='left'?66:14};
      const x=Math.min(Math.max(8,target.x),Math.max(8,bounds.width-width-8));
      const y=Math.min(Math.max(8,target.y),Math.max(8,bounds.height-height-8));
      node.style.left=`${bounds.left+x}px`;node.style.top=`${bounds.top+y}px`;
    }
    function fold() {
      node.classList.toggle('float-folded',folded);
      toggle.textContent=folded?'展开':'收起';toggle.setAttribute('aria-label',`${folded?'展开':'收起'}${label}`);
      toggle.setAttribute('aria-expanded',String(!folded));layout();
    }
    const stop=e=>e.stopPropagation();bar.addEventListener('pointerdown',stop);bar.addEventListener('click',stop);
    toggle.onclick=()=>{folded=!folded;fold();persist();};
    reset.onclick=()=>{position=null;layout();persist();};
    let dragging=null;
    function move(e) {
      if(!dragging || e.pointerId!==dragging.id)return;
      e.preventDefault();e.stopPropagation();
      position={x:dragging.x+e.clientX-dragging.clientX,y:dragging.y+e.clientY-dragging.clientY};layout();
    }
    function end(e) {
      if(!dragging || e.pointerId!==dragging.id)return;
      e.stopPropagation();
      dragging=null;node.classList.remove('float-dragging');
      const r=node.getBoundingClientRect(),b=root.getBoundingClientRect();position={x:r.left-b.left,y:r.top-b.top};persist();
      if(handle.hasPointerCapture(e.pointerId))handle.releasePointerCapture(e.pointerId);
    }
    handle.onpointerdown=e=>{
      if(e.button!==0)return;e.preventDefault();e.stopPropagation();
      const r=node.getBoundingClientRect(),b=root.getBoundingClientRect();
      dragging={id:e.pointerId,x:r.left-b.left,y:r.top-b.top,clientX:e.clientX,clientY:e.clientY};
      handle.setPointerCapture(e.pointerId);node.classList.add('float-dragging');
    };
    handle.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      if(e.key==='Home')position=null;
      else{const r=node.getBoundingClientRect(),b=root.getBoundingClientRect(),step=e.shiftKey?10:2;
        position={x:r.left-b.left+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),y:r.top-b.top+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0)};}
      layout();persist();
    };
    handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);handle.addEventListener('lostpointercapture',end);
    const resize=new ResizeObserver(layout);resize.observe(root);resize.observe(node);
    window.addEventListener('resize',layout);fold();
    attached.set(node,()=>{resize.disconnect();window.removeEventListener('resize',layout);bar.remove();node.classList.remove('paul-float','float-folded','float-dragging');delete node.dataset.floatingToolbar;originalStyle===null?node.removeAttribute('style'):node.setAttribute('style',originalStyle);});
  }
  function scan() {
    for(const [node,dispose] of attached)if(!root.contains(node)){dispose();attached.delete(node);}
    for(const [selector,id,label,anchor] of specs)for(const node of root.querySelectorAll(selector))if(!attached.has(node))attach(node,id,label,anchor);
  }
  const observer=new MutationObserver(scan);observer.observe(root,{childList:true,subtree:true});scan();
  return()=>{observer.disconnect();for(const dispose of attached.values())dispose();attached.clear();};
}
