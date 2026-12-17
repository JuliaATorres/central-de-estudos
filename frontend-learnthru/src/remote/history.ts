import type {QuestionAttemptRecord,StudySessionLog} from '../types/study';
export type HistoryRecord={session:StudySessionLog;attempts:QuestionAttemptRecord[]};
export type HistoryPage={records:HistoryRecord[];next:number|null};
export type HistoryStatus='unavailable'|'saved'|'pending'|'error';
export function validHistoryRecord(value:unknown):value is HistoryRecord {
 if(!value||typeof value!=='object')return false;
 const r=value as HistoryRecord;
 return !!r.session&&typeof r.session.id==='string'&&typeof r.session.subjectId==='string'&&!r.session.isDemo&&Number.isFinite(r.session.minutes)&&typeof r.session.dateISO==='string'&&Array.isArray(r.attempts)&&r.attempts.every(a=>a.sessionId===r.session.id&&typeof a.id==='string'&&typeof a.questionId==='string'&&typeof a.answeredAtISO==='string'&&typeof a.isCorrect==='boolean'&&!a.isDemo);
}
/** Deduplicate immutable records and compute attempt classification from the complete history. */
export function mergeHistory(local:HistoryRecord[],remote:HistoryRecord[]){
 const records=new Map<string,HistoryRecord>();
 for(const r of [...local,...remote])if(validHistoryRecord(r))records.set(r.session.id,r);
 const sessions=[...records.values()].map(r=>({...r.session}));
 const attempts=[...new Map([...records.values()].flatMap(r=>r.attempts).map(a=>[a.id,{...a}])).values()];
 attempts.sort((a,b)=>a.answeredAtISO.localeCompare(b.answeredAtISO)||a.id.localeCompare(b.id));
 const seen=new Map<string,number>();
 for(const a of attempts){const n=(seen.get(a.questionId)||0)+1;seen.set(a.questionId,n);a.attemptNumber=n;a.isFirstAttempt=n===1}
 for(const s of sessions){const aa=attempts.filter(a=>a.sessionId===s.id);if(aa.length){const first=aa.filter(a=>a.isFirstAttempt),repeat=aa.filter(a=>!a.isFirstAttempt);s.firstAttemptQuestions=first.length;s.firstAttemptCorrect=first.filter(a=>a.isCorrect).length;s.repeatedQuestions=repeat.length;s.repeatedCorrect=repeat.filter(a=>a.isCorrect).length}}
 return {sessions,questionAttempts:attempts};
}
export function recordsOf(sessions:StudySessionLog[],attempts:QuestionAttemptRecord[]):HistoryRecord[]{
 return sessions.filter(s=>!s.isDemo).map(session=>({session,attempts:attempts.filter(a=>!a.isDemo&&a.sessionId===session.id)}));
}
