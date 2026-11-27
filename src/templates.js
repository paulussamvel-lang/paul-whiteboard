import { convertToExcalidrawElements } from '@excalidraw/excalidraw';

const box=(id,x,y,w,h,text,color='#e7f2ef')=>({id,type:'rectangle',x,y,width:w,height:h,backgroundColor:color,fillStyle:'solid',strokeColor:'#387565',strokeWidth:1,roughness:0,roundness:{type:3},label:{text,fontSize:20,fontFamily:2}});
const text=(x,y,value,size=24)=>({type:'text',x,y,text:value,fontSize:size,fontFamily:2,strokeColor:'#263732'});
const arrow=(from,to)=>({type:'arrow',x:0,y:0,start:{id:from},end:{id:to},strokeColor:'#667a73',roughness:0});
export const templates=[
  {id:'blank',name:'空白画板',description:'从一个想法开始',elements:()=>[]},
  {id:'study',name:'学习笔记',description:'问题、要点、例子、行动',elements:()=>[
    text(80,55,'学习笔记',32),box('question',80,135,360,150,'我想弄懂的问题','#e2efec'),
    box('points',500,135,360,150,'三个关键要点','#edf0f7'),box('example',80,355,360,180,'用自己的话解释 / 举例','#fff2d7'),
    box('action',500,355,360,180,'接下来怎么用','#f5e8ed'),arrow('question','points'),arrow('points','action')]},
  {id:'mindmap',name:'思维导图',description:'从中心主题展开想法',elements:()=>[
    box('center',360,260,230,130,'中心主题','#dcefe7'),box('a',35,70,220,120,'为什么','#edf0f7'),
    box('b',700,70,220,120,'是什么','#fff2d7'),box('c',35,450,220,120,'怎么做','#f5e8ed'),
    box('d',700,450,220,120,'下一步','#e0f1f4'),...['a','b','c','d'].map(id=>arrow('center',id))]},
  {id:'flow',name:'流程图',description:'把过程一步步画清楚',elements:()=>[
    text(80,60,'把流程想清楚',32),box('start',80,180,210,110,'输入 / 起点'),
    box('process',380,180,210,110,'处理 / 方法','#edf0f7'),box('result',680,180,210,110,'输出 / 结果','#fff2d7'),
    arrow('start','process'),arrow('process','result'),text(80,390,'补充说明：这一步为什么需要？卡在哪里？',20)]},
  {id:'plan',name:'行动看板',description:'待办、进行中、已完成',elements:()=>[
    text(60,45,'行动看板',32),box('todo',60,130,270,480,'待办\n\n\n\n\n\n','#f1f3f5'),
    box('doing',370,130,270,480,'进行中\n\n\n\n\n\n','#fff2d7'),box('done',680,130,270,480,'已完成\n\n\n\n\n\n','#e2efec'),
    box('task',85,240,220,100,'双击填写第一个任务','#ffffff')]}
];
export function makeTemplate(id) {
  const template=templates.find(t=>t.id===id) || templates[0];
  return {elements:convertToExcalidrawElements(template.elements()),appState:{viewBackgroundColor:'#ffffff',scrollX:20,scrollY:20,zoom:{value:0.85}},files:{}};
}
