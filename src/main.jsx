import React,{useState,useRef,useEffect,useCallback} from 'react';
import {createRoot} from 'react-dom/client';
import {Excalidraw,MainMenu,WelcomeScreen,exportToBlob,exportToSvg,serializeAsJSON,CaptureUpdateAction,convertToExcalidrawElements} from '@excalidraw/excalidraw';
import {PenLine,Plus,Search,PanelLeftClose,PanelLeftOpen,NotebookPen,Folder,Pin,Settings,Download,Upload,Archive,Check,CloudOff,FileText,LayoutTemplate,X,Copy,ExternalLink,History,HelpCircle,ChevronDown,RotateCcw,Maximize2,StickyNote,Link,FileImage,Save,Sun,Moon,Keyboard,CheckSquare,ArrowDownToLine,MoreHorizontal} from 'lucide-react';
import {templates,makeTemplate} from './templates';
import {draftGet,draftPut,draftDelete} from './storage';
import '@excalidraw/excalidraw/index.css';
import './style.css';
import {mountFloatingToolbars} from './floating-toolbars';

let sessionToken='';
async function request(url,method='GET',body) {
  const res=await fetch(url,{method,headers:{'Content-Type':'application/json','X-Paul-Token':sessionToken},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  const data=await res.json();if(!res.ok) throw new Error(data.error || `操作失败 (${res.status})`);return data;
}
function download(name,content,type='application/json') {
  const url=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
const prettyDate=value=>new Date(value).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
const sceneText=b=>(b.scene?.elements || []).filter(e=>!e.isDeleted&&e.text).sort((a,b)=>a.y-b.y||a.x-b.x).map(e=>e.text).join('\n\n');
function noteMarkdown(b) {return `# ${b.title}\n\n${b.tags?.length?`标签：${b.tags.join('、')}\n\n`:''}${b.notes || ''}\n\n${sceneText(b)?`## 画板文字\n\n${sceneText(b)}`:''}`;}
const safeName=name=>name.replace(/[\\/:*?"<>|]/g,'-').slice(0,100) || '画板';
const sceneState=s=>Object.fromEntries(['viewBackgroundColor','gridSize','gridStep','gridModeEnabled','scrollX','scrollY','zoom','theme'].filter(k=>s[k]!==undefined).map(k=>[k,s[k]]));

class ErrorBoundary extends React.Component {
  state={error:null};
  static getDerivedStateFromError(error){return {error};}
  render(){return this.state.error?<div className="fatal"><h1>画板未能载入</h1><p>本地保存的画板仍在。重新载入后继续。</p><button onClick={()=>location.reload()}>重新载入</button><details><summary>错误详情</summary>{String(this.state.error)}</details></div>:this.props.children;}
}
function App() {
  const canvasRoot=useRef(null);
  const [config,setConfig]=useState(null),[boards,setBoards]=useState([]),[board,setBoard]=useState(null);
  const [search,setSearch]=useState(''),[filter,setFilter]=useState('all'),[folderFilter,setFolderFilter]=useState('');
  const [sidebar,setSidebar]=useState(innerWidth>900),[notesOpen,setNotesOpen]=useState(innerWidth>1280);
  const [panel,setPanel]=useState(null),[saveState,setSaveState]=useState('saved'),[error,setError]=useState(''),[toast,setToast]=useState('');
  const [busy,setBusy]=useState(false),[history,setHistory]=useState([]),[lastExport,setLastExport]=useState(null),[dark,setDark]=useState(false);
  const [settingDraft,setSettingDraft]=useState(null),[loading,setLoading]=useState(true),[tagsInput,setTagsInput]=useState('');
  useEffect(()=>{if(!loading&&canvasRoot.current)return mountFloatingToolbars(canvasRoot.current);},[loading,board?.id]);
  const libraryRef=useRef([]),libraryTimer=useRef(null),librarySignature=useRef('[]'),needsFit=useRef(false);
  const boardRef=useRef(null),apiRef=useRef(null),timer=useRef(null),draftTimer=useRef(null),saveQueue=useRef(Promise.resolve()),seq=useRef(0),savedSeq=useRef(0),fingerprint=useRef(''),importRef=useRef(null),searchRef=useRef(null),loadTicket=useRef(0),configRef=useRef(null);
  const notify=useCallback(message=>setToast(message),[]);
  useEffect(()=>{if(toast){const id=setTimeout(()=>setToast(''),4500);return()=>clearTimeout(id);}},[toast]);
  const refresh=useCallback(async()=>setBoards(await request('/api/boards')),[]);
  const flush=useCallback(()=>{
    clearTimeout(timer.current);
    const operation=saveQueue.current.catch(()=>{}).then(async()=>{
      const current=boardRef.current;if(!current || seq.current===savedSeq.current) return current;
      const id=current.id,at=seq.current;setSaveState('saving');clearTimeout(draftTimer.current);
      try {
        await draftPut(current);
        const result=await request(`/api/boards/${id}`,'PUT',current);
        if(boardRef.current?.id===id) {
          boardRef.current={...boardRef.current,revision:result.revision,updatedAt:result.updatedAt};
          setBoard(boardRef.current);savedSeq.current=at;
          if(seq.current===at){setSaveState('saved');await draftDelete(id);}else{setSaveState('pending');await draftPut(boardRef.current);}
          setError('');
        }
        await refresh();return result;
      } catch(e){setSaveState('error');setError(e.message);throw e;}
    });
    saveQueue.current=operation;return operation;
  },[refresh]);
  const change=useCallback((patch)=>{
    if(!boardRef.current) return;
    const next={...boardRef.current,...patch};boardRef.current=next;setBoard(next);seq.current++;setSaveState('pending');
    clearTimeout(draftTimer.current);draftTimer.current=setTimeout(()=>draftPut(boardRef.current).catch(()=>setError('浏览器恢复草稿保存失败。请保持窗口打开并点击保存。')),180);
    clearTimeout(timer.current);timer.current=setTimeout(()=>flush().catch(()=>{}),850);
  },[flush]);
  const openBoard=useCallback(async(id)=>{
    const ticket=++loadTicket.current;setLoading(true);
    try {
      await flush();const loaded=await request(`/api/boards/${id}`),draft=await draftGet(id);
      if(ticket!==loadTicket.current) return;
      let next=loaded,recovered=false;
      if(draft && draft.draftAt > Date.parse(loaded.updatedAt)) {
        if(draft.revision===loaded.revision){next={...draft,revision:loaded.revision};delete next.draftAt;recovered=true;notify('已恢复上次未保存的草稿');}
        else {next=await request('/api/boards','POST',{...draft,title:`${draft.title}（恢复副本）`,archived:false});notify('已恢复为独立副本，原画板保留');}
      }
      boardRef.current=next;apiRef.current=null;setBoard(next);setTagsInput((next.tags||[]).join('、'));setDark(next.scene?.appState?.theme==='dark');seq.current=recovered?1:0;savedSeq.current=0;
      fingerprint.current='';needsFit.current=innerWidth<600 || !!(next.scene.viewport?.width&&Math.abs(next.scene.viewport.width-innerWidth)>400);setSaveState(recovered?'pending':'saved');setLastExport(null);setError('');
      const url=new URL(location.href);url.searchParams.set('board',next.id);window.history.replaceState(null,'',url);
      localStorage.setItem('paul-board-last',next.id);
      if(innerWidth<900)setSidebar(false);
      if(recovered)timer.current=setTimeout(()=>flush().catch(()=>{}),850);
    }catch(e){setError(e.message);}finally{if(ticket===loadTicket.current)setLoading(false);}
  },[flush,notify]);
  const create=useCallback(async(template='blank')=>{
    if(busy)return;setBusy(true);
    try {await flush();const t=templates.find(t=>t.id===template);const result=await request('/api/boards','POST',{title:template==='blank'?'未命名画板':t.name,folder:'随手记',notes:'',tags:[],scene:makeTemplate(template)});await refresh();setPanel(null);await openBoard(result.id);notify('新画板已创建');}
    catch(e){setError(e.message);}finally{setBusy(false);}
  },[busy,flush,openBoard,refresh,notify]);
  useEffect(()=>{
    let live=true;
    (async()=>{
      try{
        const c=await request('/api/config');sessionToken=c.token;configRef.current=c;if(!live)return;setConfig(c);
        libraryRef.current=await request('/api/library');librarySignature.current=JSON.stringify(libraryRef.current);
        const list=await request('/api/boards');setBoards(list);
        const requested=new URLSearchParams(location.search).get('board') || localStorage.getItem('paul-board-last');
        const chosen=list.find(b=>b.id===requested) || list.find(b=>!b.archived);
        if(chosen)await openBoard(chosen.id);
        else {const result=await request('/api/boards','POST',{title:'我的第一张画板',folder:'随手记',notes:'',tags:[],scene:makeTemplate('blank')});await refresh();await openBoard(result.id);}
      }catch(e){setError(e.message);setLoading(false);}
    })();return()=>{live=false;};
  },[]);
  useEffect(()=>{
    const before=e=>{if(seq.current!==savedSeq.current){e.preventDefault();e.returnValue='';}};
    const hidden=()=>{if(document.visibilityState==='hidden')flush().catch(()=>{});};
    window.addEventListener('beforeunload',before);document.addEventListener('visibilitychange',hidden);
    const key=e=>{
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();flush().then(()=>notify('已保存到本机')).catch(()=>{});}
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setSidebar(true);setTimeout(()=>searchRef.current?.focus(),0);}
      if(e.key==='Escape'){setPanel(null);}
    };
    window.addEventListener('keydown',key);return()=>{window.removeEventListener('beforeunload',before);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('keydown',key);};
  },[flush,notify]);
  useEffect(()=>{
    window.paulBoardPrepareClose=async()=>{try{await flush();clearTimeout(libraryTimer.current);await request('/api/library','PUT',{items:libraryRef.current});return true;}catch{return false;}};
    return()=>{delete window.paulBoardPrepareClose;};
  },[flush]);
  function onLibraryChange(items){
    const signature=JSON.stringify(items);if(signature===librarySignature.current)return;
    librarySignature.current=signature;libraryRef.current=items;clearTimeout(libraryTimer.current);
    libraryTimer.current=setTimeout(()=>request('/api/library','PUT',{items}).catch(e=>setError(`素材库保存失败：${e.message}`)),500);
  }
  const archive=useCallback(async(silent=false)=>{
    if(!boardRef.current || busy)return;setBusy(true);
    try {
      await flush();const b=boardRef.current;
      let png;
      if(b.scene.elements.some(e=>!e.isDeleted)) {
        const blob=await exportToBlob({elements:b.scene.elements,files:b.scene.files,appState:{...b.scene.appState,exportBackground:true,exportWithDarkMode:false},maxWidthOrHeight:2400});
        png=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);});
      }
      const result=await request(`/api/boards/${b.id}/archive`,'POST',{revision:b.revision,png});setLastExport(result);
      boardRef.current={...boardRef.current,exportedAt:result.exportedAt};setBoard(boardRef.current);await refresh();if(!silent)notify('已归档：文字、预览图和可编辑画板');
    }catch(e){setError(e.message);}finally{setBusy(false);}
  },[busy,flush,refresh,notify]);
  // Optional archiving is opt-in and only runs after a successful, stable local save.
  useEffect(()=>{
    if(!config?.autoArchive || saveState!=='saved' || !board || board.exportedAt && Date.parse(board.exportedAt)>=Date.parse(board.updatedAt))return;
    const id=setTimeout(()=>archive(true),10000);return()=>clearTimeout(id);
  },[config?.autoArchive,saveState,board?.updatedAt,board?.exportedAt,archive]);
  function onScene(elements,appState,files) {
    if(!boardRef.current)return;
    if(needsFit.current && elements.some(e=>!e.isDeleted) && apiRef.current){needsFit.current=false;requestAnimationFrame(()=>apiRef.current?.scrollToContent(elements,{fitToContent:true,animate:false}));}
    const scene={elements,appState:sceneState(appState),files,viewport:{width:innerWidth,height:innerHeight}};
    const signature=JSON.stringify(scene);
    if(signature===fingerprint.current)return;fingerprint.current=signature;change({scene});
  }
  async function exportFile(type) {
    try {
      await flush();const b=boardRef.current,name=safeName(b.title);if(!b)return;
      if(type==='md')download(`${name}.md`,noteMarkdown(b),'text/markdown');
      else if(type==='json')download(`${name}.paulboard.json`,JSON.stringify({type:'paul-whiteboard',version:1,board:b},null,2));
      else if(type==='excalidraw')download(`${name}.excalidraw`,serializeAsJSON(b.scene.elements,b.scene.appState,b.scene.files,'local'));
      else if(type==='backup')download('Paul画板-完整备份.json',JSON.stringify(await request('/api/backup')));
      else {
        if(!b.scene.elements.some(e=>!e.isDeleted))throw new Error('画板还是空的。先画些内容，再导出图片。');
        const opts={elements:b.scene.elements,appState:{...b.scene.appState,exportBackground:true,exportWithDarkMode:dark},files:b.scene.files,maxWidthOrHeight:4096};
        if(type==='svg'){const svg=await exportToSvg(opts);download(`${name}.svg`,svg.outerHTML,'image/svg+xml');}
        if(type==='png')download(`${name}.png`,await exportToBlob(opts));
      }
      notify('文件已导出');
    }catch(e){setError(e.message);}
  }
  async function importFile(event) {
    const file=event.target.files?.[0];event.target.value='';if(!file)return;
    try {
      if(file.size>64*1024*1024)throw new Error('文件超过 64 MB，请拆分后导入');
      const input=JSON.parse(await file.text());await flush();
      if(input.type==='paul-whiteboard-backup') {const list=await request('/api/import','POST',input);libraryRef.current=await request('/api/library');librarySignature.current=JSON.stringify(libraryRef.current);await refresh();if(list[0])await openBoard(list[0].id);notify(`已导入 ${list.length} 张画板，原有内容保留`);}
      else {
        const b=input.type==='paul-whiteboard'?input.board:{title:file.name.replace(/\.[^.]+$/,''),scene:{elements:input.elements,appState:input.appState || {},files:input.files || {}}};
        if(!Array.isArray(b?.scene?.elements))throw new Error('请选择 .excalidraw、.paulboard.json 或完整备份文件');
        const result=await request('/api/boards','POST',{...b,archived:false,pinned:false});await refresh();await openBoard(result.id);notify('已导入为新画板');
      }
      setPanel(null);
    }catch(e){setError(e.message);}
  }
  async function duplicate(source) {
    try{await flush();const result=await request('/api/boards','POST',{...source,title:`${source.title}（副本）`,archived:false,pinned:false});await refresh();await openBoard(result.id);setPanel(null);notify('已创建副本');}catch(e){setError(e.message);}
  }
  async function showHistory(){try{await flush();setHistory(await request(`/api/boards/${boardRef.current.id}/history`));setPanel('history');}catch(e){setError(e.message);}}
  async function saveSettings(){
    try{const result=await request('/api/settings','PUT',settingDraft);configRef.current={...config,...result};setConfig(configRef.current);setPanel(null);notify('设置已保存');}catch(e){setError(e.message);}
  }
  function insertNote(kind) {
    const api=apiRef.current;if(!api)return;
    const s=api.getAppState(),z=s.zoom.value,x=(s.width/2)/z-s.scrollX,y=(s.height/2)/z-s.scrollY;
    // Reuse the engine's native text/shape interaction for editing and resizing.
      const skeleton=kind==='sticky'?[{type:'rectangle',x:x-130,y:y-95,width:260,height:190,backgroundColor:'#fff0b3',strokeColor:'#c3a23f',fillStyle:'solid',roughness:0,label:{text:'双击写下你的想法',fontFamily:2,fontSize:20,strokeColor:'#53451c'}}]
        :kind==='task'?[{type:'text',x:x-140,y:y-70,text:'待办清单\n☐ 第一件事\n☐ 第二件事',fontFamily:2,fontSize:24,strokeColor:'#263732'}]
        :[{type:'text',x:x-150,y:y-40,text:'粘贴链接，然后双击编辑',fontFamily:2,fontSize:22,strokeColor:'#286d5c'}];
      const added=convertToExcalidrawElements(skeleton);api.updateScene({elements:[...api.getSceneElements(),...added],captureUpdate:CaptureUpdateAction.IMMEDIATELY,appState:{selectedElementIds:Object.fromEntries(added.map(e=>[e.id,true]))}});
  }
  const filtered=boards.filter(b=>(filter==='archived'?b.archived:!b.archived)&&(filter!=='pinned'||b.pinned)&&(!folderFilter||b.folder===folderFilter)&&(!search||b.search?.toLowerCase().includes(search.toLowerCase())));
  const folders=[...new Set(boards.filter(b=>!b.archived).map(b=>b.folder))];
  const run=fn=>()=>Promise.resolve(fn()).catch(e=>setError(e.message));
  return <div className={`app ${dark?'dark':''} ${sidebar?'has-sidebar':''} ${notesOpen?'has-notes':''}`}>
    <input className="visually-hidden" ref={importRef} type="file" accept=".json,.excalidraw,.paulboard" onChange={importFile}/>
    {sidebar&&<aside className="sidebar" aria-label="画板管理">
      <div className="brand"><span className="brand-mark"><PenLine size={22}/></span><div><strong>Paul 画板</strong><span>把想法留下来</span></div><button className="icon-button collapse" aria-label="收起画板列表" onClick={()=>setSidebar(false)}><PanelLeftClose size={19}/></button></div>
      <button className="primary new-board" onClick={()=>create()} disabled={busy||!config}><Plus size={18}/>新建画板</button>
      <div className="search-field"><Search size={17}/><input ref={searchRef} aria-label="搜索画板" placeholder="搜索标题、文字、标签" value={search} onChange={e=>setSearch(e.target.value)}/><kbd>⌘K</kbd></div>
      <nav className="filters" aria-label="画板范围"><button className={filter==='all'?'active':''} onClick={()=>{setFilter('all');setFolderFilter('');}}><NotebookPen size={17}/>全部画板<span>{boards.filter(b=>!b.archived).length}</span></button><button className={filter==='pinned'?'active':''} onClick={()=>{setFilter('pinned');setFolderFilter('');}}><Pin size={17}/>已置顶</button><button className={filter==='archived'?'active':''} onClick={()=>{setFilter('archived');setFolderFilter('');}}><Archive size={17}/>已收起</button></nav>
      <div className="list-heading"><span>{search?'搜索结果':'我的画板'}</span><button className="text-button" onClick={()=>setPanel('templates')}><LayoutTemplate size={15}/>模板</button></div>
      {folders.length>1&&<select className="folder-filter" aria-label="按分类筛选" value={folderFilter} onChange={e=>setFolderFilter(e.target.value)}><option value="">所有分类</option>{folders.map(f=><option key={f}>{f}</option>)}</select>}
      <div className="board-list">{filtered.map(b=><button className={`board-item ${board?.id===b.id?'selected':''}`} key={b.id} onClick={()=>openBoard(b.id)}><div className="board-item-title"><span>{b.title}</span>{b.pinned&&<Pin size={13}/>}</div><p>{b.snippet||'空白画板，等一个新想法'}</p><div className="board-item-meta"><span>{b.folder}</span><time>{prettyDate(b.updatedAt)}</time></div></button>)}{!filtered.length&&<div className="empty-list">{search?'没有找到相关画板。试试其他关键词。':'这里还没有画板。点「新建画板」开始。'}</div>}</div>
      <div className="sidebar-footer"><span><CloudOff size={15}/>仅保存在这台 Mac</span><button className="icon-button" aria-label="设置" onClick={()=>{setSettingDraft({...config});setPanel('settings');}} disabled={!config}><Settings size={18}/></button></div>
    </aside>}
    <main className="workspace">
      <header className="topbar"><div className="title-group">{!sidebar&&<button className="icon-button" aria-label="展开画板列表" onClick={()=>setSidebar(true)}><PanelLeftOpen size={20}/></button>}<input className="board-title" aria-label="画板标题" maxLength={200} value={board?.title||''} placeholder="正在载入画板" onChange={e=>change({title:e.target.value})} disabled={!board}/><span className={`save-state ${saveState}`} aria-live="polite">{saveState==='saved'?<Check size={14}/>:saveState==='error'?<CloudOff size={14}/>:<Save size={14}/>}<span>{saveState==='saved'?'已保存':saveState==='saving'?'保存中':saveState==='error'?'保存失败':'待保存'}</span></span></div>
        <div className="top-actions"><button className={`icon-button ${notesOpen?'is-on':''}`} aria-label="文字笔记" title="文字笔记" onClick={()=>setNotesOpen(!notesOpen)}><FileText size={19}/></button><button className="button export-button" aria-label="导出画板" onClick={()=>setPanel(panel==='export'?null:'export')} disabled={!board}><Download size={16}/><span>导出</span></button><button className="primary archive-button" onClick={()=>archive()} disabled={busy||!board}><ArrowDownToLine size={17}/><span>{busy?'处理中…':'存入知识库'}</span></button><button className="icon-button" aria-label="更多画板操作" onClick={()=>setPanel(panel==='more'?null:'more')} disabled={!board}><MoreHorizontal size={20}/></button></div>
      </header>
      {error&&<div className="error-banner" role="alert"><span>{error}</span><button className="text-button" onClick={()=>flush().catch(()=>{})}>重试保存</button><button className="text-button" onClick={()=>{const b=boardRef.current;if(b)download(`${safeName(b.title)}-恢复副本.paulboard.json`,JSON.stringify({type:'paul-whiteboard',version:1,board:b}));}}>备份当前内容</button><button className="icon-button" aria-label="关闭错误提示" onClick={()=>setError('')}><X size={16}/></button></div>}
      {lastExport&&<div className="export-banner" role="status"><Check size={16}/><span>已存入知识库</span><a href={lastExport.obsidianUrl}>在 Obsidian 中打开<ExternalLink size={13}/></a><button className="icon-button" aria-label="关闭归档提示" onClick={()=>setLastExport(null)}><X size={14}/></button></div>}
      <div className="editor-row"><section ref={canvasRoot} className="canvas-area" aria-label="绘图画布">
        {!loading&&board?<Excalidraw key={board.id} initialData={{...board.scene,scrollToContent:innerWidth<600||!board.scene.appState?.scrollX,libraryItems:libraryRef.current}} excalidrawAPI={api=>{apiRef.current=api;}} onChange={onScene} langCode="zh-CN" theme={dark?'dark':'light'} name={board.title} onLibraryChange={onLibraryChange} UIOptions={{canvasActions:{loadScene:false,saveToActiveFile:false,export:false,saveAsImage:true}}}>
          <MainMenu><MainMenu.DefaultItems.ClearCanvas/><MainMenu.DefaultItems.SaveAsImage/><MainMenu.DefaultItems.ChangeCanvasBackground/></MainMenu>
          <WelcomeScreen><WelcomeScreen.Center><WelcomeScreen.Center.Heading>想到了，就记下来。</WelcomeScreen.Center.Heading><div className="canvas-welcome"><p>画一笔，写一行，或直接粘贴图片。</p><button className="button" onClick={()=>setPanel('templates')}><LayoutTemplate size={16}/>从模板开始</button><span>文字 T · 画笔 P · 拖入图片 · 空格拖动画布</span></div></WelcomeScreen.Center></WelcomeScreen>
        </Excalidraw>:<div className="loading-state">{loading?'正在打开你的画板…':'画板暂时无法载入。请检查上方提示。'}</div>}
        <div className="quick-tools" aria-label="快捷插入"><button title="便签" onClick={()=>insertNote('sticky')} disabled={!board}><StickyNote size={17}/><span>便签</span></button><button title="待办清单" onClick={()=>insertNote('task')} disabled={!board}><CheckSquare size={17}/><span>待办</span></button><button title="插入图片" onClick={()=>apiRef.current?.setActiveTool({type:'image'})} disabled={!board}><FileImage size={17}/><span>图片</span></button><button title="显示全部内容" onClick={()=>apiRef.current?.scrollToContent(undefined,{fitToContent:true,animate:true})} disabled={!board}><Maximize2 size={17}/><span>全览</span></button></div>
        <button className="help-fab" aria-label="快捷键与使用帮助" onClick={()=>setPanel('help')}><HelpCircle size={19}/></button>
      </section>
      {notesOpen&&<aside className="notes-panel" aria-label="文字笔记面板"><div className="panel-title"><strong><FileText size={17}/>文字笔记</strong><button className="icon-button" aria-label="收起文字笔记" onClick={()=>setNotesOpen(false)}><X size={17}/></button></div><p className="panel-caption">和画板一起保存，也能在知识库中搜索。</p><textarea className="note-editor" aria-label="笔记正文" placeholder={'写下刚才的想法…\n\n支持 Markdown：\n# 标题\n- 要点\n- [ ] 待办\n[[知识库笔记]]'} value={board?.notes||''} onChange={e=>change({notes:e.target.value})} disabled={!board}/><div className="note-details"><label>分类<input aria-label="画板分类" maxLength={80} value={board?.folder||''} onChange={e=>change({folder:e.target.value})} onBlur={()=>{if(boardRef.current&&!boardRef.current.folder.trim())change({folder:'随手记'});}} list="board-folders"/></label><datalist id="board-folders">{folders.map(f=><option key={f} value={f}/>)}</datalist><label>标签<input aria-label="画板标签" placeholder="学习、灵感、项目" value={tagsInput} onChange={e=>{setTagsInput(e.target.value);change({tags:e.target.value.split(/[,，、]/).map(t=>t.trim()).filter(Boolean)});}}/></label><div className="note-count">{board?.notes?.length||0} 字 · {board?.scene?.elements.filter(e=>!e.isDeleted).length||0} 个画板元素</div></div></aside>}
      </div>
      <footer className="statusbar"><span><Folder size={13}/>{board?.folder||'随手记'}{board?.tags?.length?` / ${board.tags.join(' · ')}`:''}</span><div><span className="keyboard-hint">空格拖动 · ⌘S 保存</span><button className="text-button" onClick={()=>setDark(!dark)}>{dark?<Sun size={14}/>:<Moon size={14}/>}<span>{dark?'浅色':'深色'}</span></button></div></footer>
    </main>
    {panel&&<><div className="panel-scrim" onClick={()=>setPanel(null)}/><section className={`drawer ${panel==='templates'?'wide':''}`} aria-label={{templates:'选择模板',export:'导出画板',settings:'画板设置',history:'历史版本',help:'使用帮助',more:'画板操作'}[panel]}><div className="drawer-heading"><h2>{{templates:'从一个好起点开始',export:'把想法带走',settings:'画板设置',history:'找回之前的想法',help:'随手就能用',more:'画板操作'}[panel]}</h2><button className="icon-button" aria-label="关闭面板" onClick={()=>setPanel(null)}><X size={21}/></button></div>
      {panel==='templates'&&<><p className="drawer-description">每个模板都会新建画板，当前内容会先保存。</p><div className="template-list">{templates.map((t,i)=><button key={t.id} onClick={()=>create(t.id)} disabled={busy}><div className={`template-preview template-${t.id}`} aria-hidden="true">{t.id==='blank'?<Plus size={30}/>:t.id==='mindmap'?<><i/><i/><i/><i/><i/></>:t.id==='flow'?<><i/><b/><i/><b/><i/></>:<><i/><i/><i/></>}</div><strong>{t.name}</strong><span>{t.description}</span></button>)}</div></>}
      {panel==='export'&&<><p className="drawer-description">图片用于分享，原文件用于继续编辑。完整备份包含全部画板。</p><div className="action-list"><button onClick={()=>exportFile('png')}><FileImage/><span><strong>PNG 图片</strong><small>高分辨率，适合发给别人</small></span></button><button onClick={()=>exportFile('svg')}><PenLine/><span><strong>SVG 矢量图</strong><small>放大清晰，可继续排版</small></span></button><button onClick={()=>exportFile('md')}><FileText/><span><strong>Markdown 笔记</strong><small>正文和画板文字，可全文检索</small></span></button><button onClick={()=>exportFile('json')}><Save/><span><strong>完整画板文件</strong><small>包含笔记、标签、图片与可编辑图形</small></span></button><button onClick={()=>exportFile('excalidraw')}><PenLine/><span><strong>Excalidraw 文件</strong><small>兼容 Excalidraw 和相关插件</small></span></button></div><div className="drawer-section"><button className="button full" onClick={()=>exportFile('backup')}><Download size={16}/>备份全部画板</button><button className="button full" onClick={()=>importRef.current?.click()}><Upload size={16}/>导入画板或完整备份</button></div></>}
      {panel==='settings'&&settingDraft&&<><p className="drawer-description">画板保存在本机。归档时才会写入知识库；开启自动归档后，保存完成 10 秒会自动归档。</p><div className="settings-form"><label>知识库目录<input aria-label="知识库目录" value={settingDraft.vaultPath} onChange={e=>setSettingDraft({...settingDraft,vaultPath:e.target.value})}/></label><label>库内归档目录<input aria-label="库内归档目录" value={settingDraft.exportFolder} onChange={e=>setSettingDraft({...settingDraft,exportFolder:e.target.value})}/></label><label className="checkbox-label"><input type="checkbox" checked={settingDraft.autoArchive} onChange={e=>setSettingDraft({...settingDraft,autoArchive:e.target.checked})}/>保存后自动归档到知识库</label><button className="primary" onClick={saveSettings}>保存设置</button></div><div className="drawer-section"><h3>本地数据位置</h3><p className="path-text">{config.dataDir}</p><p>每张画板独立保存，最多保留 20 份历史快照。关闭窗口前会提示未保存内容。</p><button className="button full" onClick={()=>exportFile('backup')}><Download size={16}/>备份全部画板</button><button className="button full" onClick={()=>importRef.current?.click()}><Upload size={16}/>导入备份</button></div></>}
      {panel==='more'&&<div className="action-list"><button onClick={()=>{change({pinned:!board.pinned});flush().catch(()=>{});setPanel(null);}}><Pin/><span>{board?.pinned?'取消置顶':'置顶这张画板'}</span></button><button onClick={()=>duplicate(boardRef.current)}><Copy/><span>复制画板</span></button><button onClick={showHistory}><History/><span>历史版本</span></button><button onClick={()=>{change({archived:!board.archived});flush().catch(()=>{});setPanel(null);notify(board.archived?'画板已恢复到列表':'已收起，可在「已收起」中恢复');}}><Archive/><span>{board?.archived?'恢复到列表':'收起画板（保留内容）'}</span></button><button onClick={()=>importRef.current?.click()}><Upload/><span>导入画板</span></button></div>}
      {panel==='history'&&<><p className="drawer-description">快照间隔至少 2 分钟。恢复会创建副本，保留当前画板。</p>{history.length?history.map(h=><div className="history-row" key={h.revision}><div><strong>{h.title}</strong><span>{prettyDate(h.updatedAt)} · 版本 {h.revision}</span></div><button className="button" onClick={()=>duplicate({...h,title:`${h.title}（历史恢复）`})}><RotateCcw size={15}/>恢复副本</button></div>):<p className="empty-history">开始编辑后，这里会出现历史快照。</p>}</>}
      {panel==='help'&&<><p className="drawer-description">画板负责随手记录，文字笔记负责整理，知识库负责长期留存。</p><div className="shortcut-list">{[['选择 / 移动','V 或 1'],['画笔 / 手写','P 或 7'],['文字','T 或 8'],['矩形 / 椭圆 / 箭头','R / O / A'],['拖动画布','按住空格拖动'],['撤销 / 重做','⌘Z / ⇧⌘Z'],['复制 / 粘贴','⌘C / ⌘V'],['保存 / 搜索','⌘S / ⌘K'],['图片','拖入或粘贴'],['分组 / 取消分组','⌘G / ⇧⌘G']].map(([label,key])=><div key={label}><span>{label}</span><kbd>{key}</kbd></div>)}</div><div className="drawer-section"><h3>存入知识库会得到什么？</h3><p>一篇可搜索的 Markdown 笔记、一张预览图、一份可编辑画板，以及 Obsidian 画布。重复归档会保留版本。</p><h3>断网也能用</h3><p>界面、画板和字体均在本机。网页链接打开时仍需要网络。</p></div></>}
    </section></>}
    {toast&&<div className="toast" role="status"><Check size={17}/>{toast}</div>}
  </div>;
}
createRoot(document.getElementById('root')).render(<ErrorBoundary><App/></ErrorBoundary>);
