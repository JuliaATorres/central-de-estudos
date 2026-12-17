import type {StudyAppState,StudyPreferences,StudentProfile,StudyTask} from '../types/study';
export type Marks=NonNullable<StudyAppState['materialMarks']>;
export type Workspace={marks?:Marks;tasks:StudyTask[];preferences:StudyPreferences;profile:Pick<StudentProfile,'name'|'course'|'semester'|'institution'|'avatar'|'studyPeriod'>};
export type WorkspacePage={revision:number;workspace:Workspace|null};
export type WorkspaceStatus='unavailable'|'saved'|'pending'|'error'|'conflict';
export function workspaceOf(s:StudyAppState):Workspace {
 const {name,course,semester,institution,avatar,studyPeriod}=s.profile;
 return {marks:marksOf(s),tasks:s.tasks,preferences:s.preferences,profile:{name,course,semester,institution:institution??'',avatar,studyPeriod}};
}
export function applyWorkspace(s:StudyAppState,w:Workspace|null):StudyAppState {
 if(!w)return s;
 return {...s,materialMarks:w.marks??{},subjects:applyMarks(s.subjects,w.marks??{}),tasks:w.tasks,preferences:w.preferences,profile:{...s.profile,...w.profile,email:s.profile.email,role:s.profile.role,notificationsEnabled:w.preferences.notificationsEnabled}};
}
export function validWorkspacePage(v:unknown):v is WorkspacePage {
 if(!v||typeof v!=='object')return false;
 const p=v as WorkspacePage;
 if(!Number.isSafeInteger(p.revision)||p.revision<0)return false;
 if(p.revision===0)return p.workspace===null;
 const w=p.workspace;
 return !!w&&Array.isArray(w.tasks)&&w.tasks.every(t=>typeof t.id==='string'&&typeof t.title==='string'&&typeof t.dateISO==='string')&&!!w.preferences&&typeof w.preferences.defaultReminderMinutes==='number'&&!!w.profile&&typeof w.profile.name==='string'&&typeof w.profile.avatar==='string';
}

export function marksOf(s:StudyAppState):Marks {
 const next:Marks={...(s.materialMarks??{})};
 const mark=(id:string,completed?:boolean,favorite?:boolean)=>{if(completed||favorite)next[id]={completed:!!completed,favorite:!!favorite};else delete next[id]};
 for(const subject of s.subjects)for(const topic of subject.topics){
   mark('topic:'+topic.id,topic.completed);
   for(const source of topic.sources??[])mark('source:'+source.id,source.completed,source.favorite);
   for(const material of topic.generatedMaterials??[])mark('material:'+(material.notebookArtifactId||material.id),material.completed,material.favorite);
 }
 return next;
}
export function applyMarks(subjects:StudyAppState['subjects'],marks:Marks){
 const value=(id:string)=>marks[id]??{completed:false,favorite:false};
 return subjects.map(subject=>({...subject,topics:subject.topics.map(topic=>({...topic,completed:value('topic:'+topic.id).completed,
 sources:(topic.sources??[]).map(source=>({...source,...value('source:'+source.id)})),
 generatedMaterials:(topic.generatedMaterials??[]).map(material=>({...material,...value('material:'+(material.notebookArtifactId||material.id))}))
 }))}));
}
