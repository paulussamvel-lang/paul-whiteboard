import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createApp} from '../server.mjs';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'paul-board-test-'));
const vault=path.join(temp,'总知识库');fs.mkdirSync(vault);
const server=createApp({dataDir:path.join(temp,'data'),vault});let base,token;
before(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));base=`http://127.0.0.1:${server.address().port}`;token=(await (await fetch(base+'/api/config')).json()).token;});
after(async()=>{await new Promise(r=>server.close(r));fs.rmSync(temp,{recursive:true,force:true});});
async function api(url,method='GET',body,headers={}){const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json','X-Paul-Token':token,...headers},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};}
const sample=()=>({title:'学习思路',folder:'学习',tags:['学习','草稿'],notes:'原始笔记\n- [ ] 练习',scene:{elements:[{id:'t1',type:'text',text:'重要观点',x:20,y:50,isDeleted:false}],appState:{},files:{}}});
test('save preserves embedded images and rejects stale multi-window updates',async()=>{
  const b=(await api('/api/boards','POST',sample())).data;
  assert.equal(b.revision,1);
  const saved=await api(`/api/boards/${b.id}`,'PUT',{...b,notes:'第二次保存'});assert.equal(saved.status,200);assert.equal(saved.data.revision,2);
  const stale=await api(`/api/boards/${b.id}`,'PUT',{...b,notes:'旧窗口覆盖'});assert.equal(stale.status,409);
  assert.equal((await api(`/api/boards/${b.id}`)).data.notes,'第二次保存');
  assert.equal((await api(`/api/boards/${b.id}/history`)).data[0].notes,sample().notes);
});
test('archive writes linked Markdown, editable source, valid Canvas and versioned PNG without touching existing notes',async()=>{
  fs.writeFileSync(path.join(vault,'原笔记.md'),'不要修改');
  const b=(await api('/api/boards','POST',sample())).data;
  const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jKqsAAAAASUVORK5CYII=';
  const a=await api(`/api/boards/${b.id}/archive`,'POST',{revision:b.revision,png});assert.equal(a.status,200);
  const text=fs.readFileSync(a.data.path,'utf8');assert.match(text,/重要观点/);assert.match(text,/原始笔记/);assert.match(text,/!\[\[/);
  const folder=path.dirname(a.data.path),versions=path.join(folder,'版本');
  const v1=path.join(versions,fs.readdirSync(versions)[0]);
  assert.equal(JSON.parse(fs.readFileSync(path.join(v1,'画板.excalidraw'))).elements[0].text,'重要观点');
  const canvas=JSON.parse(fs.readFileSync(path.join(v1,'画布.canvas')));assert.equal(canvas.nodes.length,2);
  assert.ok(fs.existsSync(path.join(vault,canvas.nodes[0].file)));
  const updated=(await api(`/api/boards/${b.id}`,'PUT',{...b,notes:'新的笔记'})).data;
  const a2=await api(`/api/boards/${b.id}/archive`,'POST',{revision:updated.revision,png});assert.equal(a2.status,200);
  assert.equal(fs.readdirSync(versions).length,2);assert.match(fs.readFileSync(path.join(v1,'笔记.md'),'utf8'),/原始笔记/);
  assert.equal(fs.readFileSync(path.join(vault,'原笔记.md'),'utf8'),'不要修改');
});
test('empty drawing can still archive a text-only note',async()=>{
  const b=(await api('/api/boards','POST',{...sample(),scene:{elements:[],appState:{},files:{}}})).data;
  const a=await api(`/api/boards/${b.id}/archive`,'POST',{revision:b.revision});assert.equal(a.status,200);assert.match(fs.readFileSync(a.data.path,'utf8'),/原始笔记/);
});
test('full backup import creates independent boards including image files',async()=>{
  const s={...sample(),title:'含图片备份'};s.scene.files={image1:{id:'image1',mimeType:'image/png',dataURL:'data:image/png;base64,AA=='}};
  const original=(await api('/api/boards','POST',s)).data;
  const backup=(await api('/api/backup')).data;const out=await api('/api/import','POST',backup);assert.equal(out.status,201);
  const copy=out.data.find(b=>b.title===original.title&&b.id!==original.id);assert.ok(copy);
  const imported=(await api(`/api/boards/${copy.id}`)).data;assert.deepEqual(imported.scene.files,s.scene.files);
});
test('reusable shape library is stored locally and included in a full backup',async()=>{
  const items=[{id:'lib1',status:'unpublished',elements:[]}];
  assert.equal((await api('/api/library','PUT',{items})).status,200);
  assert.deepEqual((await api('/api/library')).data,items);
  assert.deepEqual((await api('/api/backup')).data.library,items);
});
test('origin and session validation block cross-site changes',async()=>{
  assert.equal((await api('/api/boards','POST',sample(),{Origin:'https://malicious.example'})).status,403);
  assert.equal((await api('/api/boards','POST',sample(),{'X-Paul-Token':'wrong'})).status,403);
});
test('archive rejects path traversal and symlink targets',async()=>{
  assert.equal((await api('/api/settings','PUT',{vaultPath:vault,exportFolder:'../outside'})).status,400);
  fs.symlinkSync(temp,path.join(vault,'escape'));
  assert.equal((await api('/api/settings','PUT',{vaultPath:vault,exportFolder:'escape/nested'})).status,200);
  const b=(await api('/api/boards','POST',sample())).data;
  assert.equal((await api(`/api/boards/${b.id}/archive`,'POST',{revision:b.revision})).status,400);
  await api('/api/settings','PUT',{vaultPath:vault,exportFolder:'05白板/Paul画板'});
});
test('malformed backup fails validation before importing anything',async()=>{
  const beforeCount=(await api('/api/boards')).data.length;
  assert.equal((await api('/api/import','POST',{type:'paul-whiteboard-backup',boards:[sample(),{}]})).status,400);
  assert.equal((await api('/api/boards')).data.length,beforeCount);
});
