import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { randomUUID, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.dirname(fileURLToPath(import.meta.url));
const MAX_BODY = 64 * 1024 * 1024;
const idPattern = /^[a-zA-Z0-9-]{1,80}$/;
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
export function atomicWrite(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${randomUUID()}.tmp`;
  const fd = fs.openSync(temp, 'wx', 0o600);
  try { fs.writeFileSync(fd, data); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  fs.renameSync(temp, file);
}
export function boardText(board) {
  return (board.scene?.elements || []).filter(e => !e.isDeleted && (e.text || e.link))
    .sort((a,b) => a.y - b.y || a.x - b.x).map(e => e.text || e.link).join('\n\n');
}
export function markdown(board, image = '') {
  const q = JSON.stringify;
  return `---\n类型: "白板草稿"\n创建时间: ${q(board.createdAt)}\n更新时间: ${q(board.updatedAt)}\n关键词: ${q(board.tags || [])}\n来源: "Paul画板"\n画板ID: ${q(board.id)}\n---\n\n# ${board.title.replace(/[\r\n]/g, ' ')}\n\n${image ? `![[${image}]]\n\n` : ''}${board.notes ? `${board.notes}\n\n` : ''}${boardText(board) ? `## 画板文字\n\n${boardText(board)}\n\n` : ''}`;
}
function summarize(b) {
  return { id:b.id, title:b.title, folder:b.folder, tags:b.tags, pinned:b.pinned, archived:b.archived,
    createdAt:b.createdAt, updatedAt:b.updatedAt, revision:b.revision, exportedAt:b.exportedAt,
    snippet:(b.notes || boardText(b)).slice(0,130), search:[b.title,b.notes,boardText(b),...(b.tags || [])].join('\n'),
    elementCount:(b.scene?.elements || []).filter(e => !e.isDeleted).length };
}
export function createApp({ dataDir = process.env.PAUL_BOARD_DATA || path.join(os.homedir(), 'Library/Application Support/PaulWhiteboard'), vault = path.join(os.homedir(), '总知识库'), staticDir = path.join(ROOT, 'dist') } = {}) {
  const boardsDir = path.join(dataDir, 'boards');
  fs.mkdirSync(boardsDir, { recursive:true });
  const token = randomBytes(32).toString('hex');
  const boardFile = id => { if (!idPattern.test(id)) fail(400,'画板编号无效'); return path.join(boardsDir,`${id}.json`); };
  const load = id => { const f=boardFile(id); if(!fs.existsSync(f)) fail(404,'画板不存在'); return JSON.parse(fs.readFileSync(f,'utf8')); };
  const all = () => fs.readdirSync(boardsDir).filter(n=>n.endsWith('.json')).map(n=>JSON.parse(fs.readFileSync(path.join(boardsDir,n),'utf8')));
  const configFile = path.join(dataDir,'settings.json');
  const libraryFile=path.join(dataDir,'library.json');
  const library=()=>fs.existsSync(libraryFile)?JSON.parse(fs.readFileSync(libraryFile,'utf8')):[];
  const settings = () => fs.existsSync(configFile) ? JSON.parse(fs.readFileSync(configFile,'utf8')) : { vaultPath:vault, exportFolder:'05白板/Paul画板', autoArchive:false };
  const exportRoot = () => {
    const s=settings();
    if (!fs.existsSync(s.vaultPath) || !fs.statSync(s.vaultPath).isDirectory()) fail(400,'知识库目录不存在，请在设置中修改');
    const root=fs.realpathSync(s.vaultPath), out=path.resolve(root,s.exportFolder);
    if (!out.startsWith(root+path.sep)) fail(400,'归档目录必须位于知识库内');
    // Reject symlink ancestors so export paths cannot escape the selected vault.
    let cursor=root;
    for(const segment of path.relative(root,out).split(path.sep)) {
      cursor=path.join(cursor,segment);
      if(fs.existsSync(cursor) && fs.lstatSync(cursor).isSymbolicLink()) fail(400,'归档目录不能使用符号链接');
    }
    return out;
  };
  function save(input, create = false) {
    const old=create ? null : load(input.id);
    if(old && input.revision !== old.revision) fail(409,'其他窗口已更新此画板。请备份当前内容后重新载入');
    if(typeof input.title !== 'string' || input.title.length > 200) fail(400,'标题需在 200 字以内');
    if(input.scene && (!Array.isArray(input.scene.elements) || typeof input.scene.files !== 'object')) fail(400,'画板文件格式无效');
    const now=new Date().toISOString();
    const b={ id:create ? randomUUID() : old.id, title:input.title.trim() || '未命名画板',
      notes:String(input.notes || ''), folder:String(input.folder || '随手记').slice(0,80),
      tags:Array.isArray(input.tags) ? input.tags.filter(x=>typeof x==='string').slice(0,30).map(x=>x.slice(0,60)) : [],
      pinned:!!input.pinned, archived:!!input.archived, createdAt:old?.createdAt || now, updatedAt:now,
      revision:(old?.revision || 0)+1, exportedAt:old?.exportedAt || null,archiveTitle:old?.archiveTitle || null,
      scene:input.scene || {elements:[],appState:{viewBackgroundColor:'#ffffff'},files:{}} };
    if(old) {
      const dir=path.join(dataDir,'history',b.id); fs.mkdirSync(dir,{recursive:true});
      const history=fs.readdirSync(dir).filter(n=>n.endsWith('.json')).sort();
      const last=history.at(-1);
      if(!last || Date.now()-fs.statSync(path.join(dir,last)).mtimeMs > 120000) {
        atomicWrite(path.join(dir,`${String(old.revision).padStart(10,'0')}.json`),JSON.stringify(old));
        for(const name of history.slice(0, Math.max(0,history.length-19))) fs.unlinkSync(path.join(dir,name));
      }
    }
    atomicWrite(boardFile(b.id),JSON.stringify(b)); return b;
  }
  function archive(id, payload) {
    const b=load(id);
    if(payload.revision !== b.revision) fail(409,'归档前画板已变化，请重新保存后再试');
    b.archiveTitle ||= b.title.replace(/[\\/:*?"<>|\r\n\[\]]/g,'-').replace(/^\.+/,'').trim().slice(0,80) || '未命名画板';
    const base=exportRoot(), out=path.join(base,`${b.archiveTitle}-${b.id.slice(0,8)}`);
    if(fs.existsSync(out) && fs.lstatSync(out).isSymbolicLink()) fail(400,'归档目标不能使用符号链接');
    fs.mkdirSync(out,{recursive:true});
    const stamp=b.updatedAt.replace(/[:.]/g,'-'), snapshot=path.join(out,'版本',stamp);
    fs.mkdirSync(snapshot,{recursive:true});
    const png=payload.png;
    let image='';
    if(png) {
      if(!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png)) fail(400,'预览图格式无效');
      const binary=Buffer.from(png.split(',')[1],'base64');
      if(binary.length > 16*1024*1024 || !binary.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) fail(400,'PNG 预览图无效或过大');
      atomicWrite(path.join(snapshot,'预览.png'),binary);
      image=path.relative(settings().vaultPath,path.join(snapshot,'预览.png')).split(path.sep).join('/');
    }
    const scene={type:'excalidraw',version:2,source:'Paul画板',...b.scene};
    atomicWrite(path.join(snapshot,'画板.excalidraw'),JSON.stringify(scene,null,2));
    atomicWrite(path.join(snapshot,'笔记.md'),markdown(b,image));
    const nodes=[],edges=[];
    if(image) nodes.push({id:'preview',type:'file',file:image,x:0,y:0,width:900,height:650});
    const content=[b.notes,boardText(b)].filter(Boolean).join('\n\n');
    if(content) nodes.push({id:'notes',type:'text',text:content,x:image?960:0,y:0,width:500,height:650});
    if(nodes.length===2) edges.push({id:'relation',fromNode:'preview',fromSide:'right',toNode:'notes',toSide:'left'});
    atomicWrite(path.join(snapshot,'画布.canvas'),JSON.stringify({nodes,edges},null,2));
    // Commit the human-facing entry last. Each export keeps its own attachments and source.
    const sourceRel=path.relative(settings().vaultPath,path.join(snapshot,'画板.excalidraw')).split(path.sep).join('/');
    const canvasRel=path.relative(settings().vaultPath,path.join(snapshot,'画布.canvas')).split(path.sep).join('/');
    const entry=markdown(b,image)+`## 继续使用\n\n- [[${sourceRel}|下载可编辑画板]]\n- [[${canvasRel}|打开 Obsidian 画布]]\n- [在 Paul 画板中继续编辑](http://127.0.0.1:${server.address()?.port || 43821}/?board=${b.id})\n`;
    const entryFile=path.join(out,`${b.archiveTitle}.md`);
    atomicWrite(entryFile,entry);
    b.exportedAt=new Date().toISOString(); atomicWrite(boardFile(b.id),JSON.stringify(b));
    const relative=path.relative(settings().vaultPath,entryFile);
    return {path:entryFile,relativePath:relative,exportedAt:b.exportedAt,
      obsidianUrl:`obsidian://open?vault=${encodeURIComponent(path.basename(settings().vaultPath))}&file=${encodeURIComponent(relative)}`};
  }
  const server=http.createServer(async(req,res)=>{
    const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));};
    try {
      const host=req.headers.host;
      if(!/^127\.0\.0\.1:\d+$/.test(host || '')) fail(403,'仅接受本机访问');
      const url=new URL(req.url,`http://${host}`), pathname=url.pathname;
      if(pathname.startsWith('/api/')) {
        if(req.method !== 'GET') {
          if(req.headers.origin && req.headers.origin!==`http://${host}`) fail(403,'来源不被允许');
          if(req.headers['x-paul-token']!==token) fail(403,'会话失效，请刷新画板');
        }
        let data={};
        if(req.method!=='GET') {
          const chunks=[]; let size=0;
          for await(const chunk of req) {size+=chunk.length;if(size>MAX_BODY) fail(413,'内容超过 64 MB，请减少图片或拆分画板');chunks.push(chunk);}
          try {data=JSON.parse(Buffer.concat(chunks).toString() || '{}');} catch {fail(400,'请求格式无效');}
        }
        if(pathname==='/api/config' && req.method==='GET') return json(200,{...settings(),dataDir,token,version:'1.0.0'});
        if(pathname==='/api/library' && req.method==='GET') return json(200,library());
        if(pathname==='/api/library' && req.method==='PUT') {
          if(!Array.isArray(data.items) || data.items.length>1000) fail(400,'素材库格式无效或超过 1000 项');
          atomicWrite(libraryFile,JSON.stringify(data.items));return json(200,{saved:true});
        }
        if(pathname==='/api/settings' && req.method==='PUT') {
          if(typeof data.vaultPath!=='string' || !path.isAbsolute(data.vaultPath) || !fs.existsSync(data.vaultPath) || !fs.statSync(data.vaultPath).isDirectory()) fail(400,'请选择已存在的知识库绝对路径');
          const relative=String(data.exportFolder || '05白板/Paul画板');
          if(path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..') || !relative.trim()) fail(400,'归档目录需为知识库内的相对路径');
          atomicWrite(configFile,JSON.stringify({vaultPath:data.vaultPath,exportFolder:relative,autoArchive:!!data.autoArchive}));
          return json(200,settings());
        }
        if(pathname==='/api/boards' && req.method==='GET') return json(200,all().map(summarize).sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.updatedAt.localeCompare(a.updatedAt)));
        if(pathname==='/api/boards' && req.method==='POST') return json(201,save(data,true));
        if(pathname==='/api/backup' && req.method==='GET') return json(200,{type:'paul-whiteboard-backup',version:1,createdAt:new Date().toISOString(),boards:all(),library:library()});
        if(pathname==='/api/import' && req.method==='POST') {
          if(data.type!=='paul-whiteboard-backup' || !Array.isArray(data.boards) || data.boards.length>300) fail(400,'备份格式无效（单次最多 300 张）');
          for(const b of data.boards) if(typeof b.title!=='string' || !Array.isArray(b.scene?.elements) || !b.scene.files) fail(400,'备份包含无效画板，未导入');
          if(data.library && (!Array.isArray(data.library) || data.library.length>1000)) fail(400,'备份中的素材库格式无效');
          if(data.library) {const combined=new Map([...library(),...data.library].map(item=>[item.id || randomUUID(),item]));atomicWrite(libraryFile,JSON.stringify([...combined.values()]));}
          return json(201,data.boards.map(b=>save({...b,archived:false},true)).map(summarize));
        }
        const match=pathname.match(/^\/api\/boards\/([a-zA-Z0-9-]+)(?:\/(archive|history))?$/);
        if(match) {
          const [,id,action]=match;
          if(action==='archive' && req.method==='POST') return json(200,archive(id,data));
          if(action==='history' && req.method==='GET') {
            load(id);const dir=path.join(dataDir,'history',id);
            return json(200,fs.existsSync(dir)?fs.readdirSync(dir).filter(n=>n.endsWith('.json')).sort().reverse().map(n=>JSON.parse(fs.readFileSync(path.join(dir,n),'utf8'))):[]);
          }
          if(!action && req.method==='GET') return json(200,load(id));
          if(!action && req.method==='PUT') {if(data.id!==id) fail(400,'画板编号不匹配');return json(200,save(data));}
        }
        return json(404,{error:'接口不存在'});
      }
      if(req.method!=='GET' && req.method!=='HEAD') fail(405,'不支持此操作');
      let file=path.resolve(staticDir,`.${decodeURIComponent(pathname)}`);
      if(!file.startsWith(path.resolve(staticDir)+path.sep)) file=path.join(staticDir,'index.html');
      if(!fs.existsSync(file) || !fs.statSync(file).isFile()) file=path.join(staticDir,'index.html');
      if(!fs.existsSync(file)) fail(503,'请先运行 npm run build');
      const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2','.woff':'font/woff','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
      res.writeHead(200,{'Content-Type':types[path.extname(file)] || 'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':path.extname(file)==='.html'?'no-cache':'public, max-age=86400','Referrer-Policy':'no-referrer'});
      if(req.method==='HEAD') return res.end();fs.createReadStream(file).pipe(res);
    } catch(error) {if(!res.headersSent) json(error.status || 500,{error:error.status ? error.message : '本地文件操作失败，请检查目录权限和可用空间'});else res.end();}
  });
  return server;
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const server=createApp(),port=Number(process.env.PAUL_BOARD_PORT || 43821);
  server.listen(port,'127.0.0.1',()=>console.log(`Paul 画板 http://127.0.0.1:${port}`));
}
