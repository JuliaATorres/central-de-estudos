import {type Catalog, type Material, materialsOf} from './catalog';
import {parseCards, parseQuiz} from './study';
import {DEFAULT_PREFERENCES} from '../data/initialData';
import type {StudyAppState, TopicStudyMaterial, Subject, TopicSource} from '../types/study';

type Reader = {content: (material: Material) => Promise<unknown>};
const label = {quiz:'Questões',flashcards:'Flashcards',report:'Resumo'} as const;
function record(value:unknown): Record<string,unknown> {return value && typeof value==='object' ? value as Record<string,unknown> : {}}
function string(value:unknown):string {return typeof value==='string'?value:''}
export async function mapCatalog(catalog:Catalog, email:string, reader:Reader) {
  const warnings: string[] = [];
  const loaded = new Map<string,TopicStudyMaterial>();
  const artifacts = materialsOf(catalog.collections);
  // Read stored output only. Never call generation to fill a missing artifact.
  for(let offset=0;offset<artifacts.length;offset+=4){
    await Promise.all(artifacts.slice(offset,offset+4).map(async m=>{
      try{
        const raw=await reader.content(m);
        const mData=record(m.generation);
        const sourceIds=Array.isArray(mData.source_ids) ? mData.source_ids.filter((id):id is string=>typeof id==='string') : [];
        const output:TopicStudyMaterial={
          id:m.id,topicId:m.notebook.id,kind:label[m.kind],title:m.output.title||label[m.kind],
          createdAt:string(m.generation.created_at).slice(0,10),sourceIds,sourceTitles:m.notebook.sources.filter(s=>sourceIds.includes(s.id)).map(s=>s.title),
          notebookArtifactId:m.output.artifact_id,isDemo:false,
        };
        if(m.kind==='report'){
          if(typeof raw!=='string'||!raw.trim())throw Error('empty report');
          output.summaryBody=raw;
        } else if(m.kind==='quiz'){
          const questions=parseQuiz(raw); if(!questions)throw Error('invalid quiz');
          output.questions=questions.map((q,i)=>({
            id:m.id+'-q'+i,prompt:q.question,options:q.answerOptions.map(o=>o.text),
            correctIndex:q.answerOptions.findIndex(o=>o.isCorrect),
            explanation:q.answerOptions.find(o=>o.isCorrect)?.rationale||'',
          }));
        } else {
          const cards=parseCards(raw);if(!cards)throw Error('invalid cards');
          output.flashcards=cards.map((c,i)=>({id:m.id+'-c'+i,...c}));
        }
        loaded.set(m.id,output);
      }catch{warnings.push(m.output.title||label[m.kind]);}
    }));
  }
  const subjects:Subject[]=catalog.collections.map((c,i)=>({
    id:c.id,code:c.name.split(/\s+/).map(x=>x[0]).join('').slice(0,5).toUpperCase(),name:c.name,unit:'',subtitle:'',
    variant:(['strong','medium','soft'] as const)[i%3],studiedHours:0,notebookCollectionId:c.id,
    topics:c.notebooks.map(n=>({
      id:n.id,title:n.title,completed:false,notes:'',notebookId:n.id,
      sources:n.sources.map(s=>{
        const data=record(s);
        const docs=record(record(n).documents);
        const matching=Object.values(docs).map(record).filter(d=>d.notebooklm_source_id===s.id&&d.status==='complete');
        const doc=matching.length===1?matching[0]:{};
        const candidate=string(data.drive_file_id)||string(record(doc.drive).id);
        const driveFileId=/^[A-Za-z0-9_-]{10,180}$/.test(candidate)?candidate:undefined;
        const bytes=doc.bytes;
        return {id:s.id,topicId:n.id,title:s.title,fileName:string(doc.original_filename)||string(data.filename)||s.title,mimeType:'application/pdf',sizeLabel:typeof bytes==='number'&&bytes>0?(bytes/1048576).toFixed(1)+' MB':'Tamanho não informado',uploadedAt:string(data.created_at).slice(0,10),previewText:'Documento original registrado no catálogo.',driveFileId,isDemo:false} as TopicSource;
      }),
      generatedMaterials:artifacts.filter(m=>m.collection.id===c.id&&m.notebook.id===n.id).flatMap(m=>{
        const item=loaded.get(m.id); return item?[item]:[];
      }),
    })),
  }));
  const state:StudyAppState={isDemoData:false,
    profile:{name:'Júlia',role:'Estudante',course:'Medicina',semester:'',institution:'',email,avatar:'',studyPeriod:'Manhã',notificationsEnabled:true},
    preferences:{...DEFAULT_PREFERENCES},subjects,materials:[],tasks:[],reminders:[],sessions:[],questionAttempts:[]};
  return {state,warnings};
}
