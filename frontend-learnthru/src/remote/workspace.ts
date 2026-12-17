import type {StudyAppState,StudyPreferences,StudentProfile,StudyTask} from '../types/study';
export type Workspace={tasks:StudyTask[];preferences:StudyPreferences;profile:Pick<StudentProfile,'name'|'course'|'semester'|'institution'|'avatar'|'studyPeriod'>};
export type WorkspacePage={revision:number;workspace:Workspace|null};
export type WorkspaceStatus='unavailable'|'saved'|'pending'|'error'|'conflict';
export function workspaceOf(s:StudyAppState):Workspace {
 const {name,course,semester,institution,avatar,studyPeriod}=s.profile;
 return {tasks:s.tasks,preferences:s.preferences,profile:{name,course,semester,institution:institution??'',avatar,studyPeriod}};
}
export function applyWorkspace(s:StudyAppState,w:Workspace|null):StudyAppState {
 if(!w)return s;
 return {...s,tasks:w.tasks,preferences:w.preferences,profile:{...s.profile,...w.profile,email:s.profile.email,role:s.profile.role,notificationsEnabled:w.preferences.notificationsEnabled}};
}
export function validWorkspacePage(v:unknown):v is WorkspacePage {
 if(!v||typeof v!=='object')return false;
 const p=v as WorkspacePage;
 if(!Number.isSafeInteger(p.revision)||p.revision<0)return false;
 if(p.revision===0)return p.workspace===null;
 const w=p.workspace;
 return !!w&&Array.isArray(w.tasks)&&w.tasks.every(t=>typeof t.id==='string'&&typeof t.title==='string'&&typeof t.dateISO==='string')&&!!w.preferences&&typeof w.preferences.defaultReminderMinutes==='number'&&!!w.profile&&typeof w.profile.name==='string'&&typeof w.profile.avatar==='string';
}
