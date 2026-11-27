let dbPromise;
function db() {
  return dbPromise ||= new Promise((resolve,reject)=>{
    const req=indexedDB.open('paul-whiteboard-recovery',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('drafts');
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
}
export async function draftGet(id) {
  const database=await db();
  return new Promise((resolve,reject)=>{const req=database.transaction('drafts').objectStore('drafts').get(id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
}
export async function draftPut(board) {
  const database=await db();
  return new Promise((resolve,reject)=>{const tx=database.transaction('drafts','readwrite');tx.objectStore('drafts').put({...board,draftAt:Date.now()},board.id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
}
export async function draftDelete(id) {
  const database=await db();
  return new Promise((resolve,reject)=>{const tx=database.transaction('drafts','readwrite');tx.objectStore('drafts').delete(id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});
}
