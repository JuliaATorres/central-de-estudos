import type {TopicSource} from '../../types/study';
import {ExternalLink} from 'lucide-react';
export function privatePdfUrl(id?:string) {
 return id&&/^[A-Za-z0-9_-]{10,180}$/.test(id)?'https://drive.google.com/file/d/'+id+'/view':null;
}
export function PrivatePdfLink({source}:{source:TopicSource}) {
 const url=privatePdfUrl(source.driveFileId);
 if(!url)return <p className="text-sm text-[#526074]">O PDF original ainda não tem vínculo com o Drive neste catálogo.</p>;
 return <div className="rounded-[10px] bg-[#F6F5FA] p-4 border border-[#D6DDE6] space-y-3">
  <p className="text-sm text-[#344052]">Abra o PDF original com a conta Google de estudos autorizada. O documento continua privado.</p>
  <a href={url} target="_blank" rel="noopener noreferrer" className="lt-btn lt-btn--primary inline-flex items-center gap-2"><ExternalLink className="w-4 h-4"/> Abrir PDF original</a>
 </div>;
}
