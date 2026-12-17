import {useStudy} from '../../context/StudyContext';
export function CalendarExportPanel({open}:{open:boolean}){
 const {calendarSync:c,state}=useStudy();
 if(!open)return null;
 return <div className="space-y-4">
  <p className="text-sm text-[#526074]">A agenda principal de {state.profile.email} será sincronizada automaticamente nos dois sentidos. Ao criar um compromisso na Central, ele aparecerá no Google Agenda; os eventos do Google aparecerão aqui.</p>
  <p role="status" className="text-sm font-semibold">{c.busy?'Sincronizando…':c.status==='connected'?'Google Agenda conectado':c.status==='checking'?'Verificando autorização…':'Google Agenda não conectado'}</p>
  {c.status!=='connected'&&<button type="button" onClick={()=>void c.connect()} disabled={c.busy||c.status==='checking'} className="lt-btn lt-btn--primary">Conectar Google Agenda</button>}
  {c.status==='connected'&&<><button type="button" className="lt-btn lt-btn--secondary" disabled={c.busy} onClick={()=>void c.sync()}>Atualizar agora</button> <button type="button" className="lt-btn lt-btn--subtle" disabled={c.busy} onClick={()=>void c.disconnect()}>Desconectar</button></>}
  {c.message&&<p role="status" className="text-sm text-[#A52F48]">{c.message}</p>}
  {!c.persistent&&<p className="text-xs text-[#526074]">A autorização permanente do servidor ainda não está configurada. Até lá, a conexão funciona nesta sessão e precisa ser renovada quando expirar.</p>}
  <p className="text-xs text-[#526074]">A agenda é atualizada a cada 30 segundos enquanto a Central está aberta e ao voltar para a página. As notificações são entregues pelo Google Agenda no celular, conforme as permissões do aparelho.</p>
 </div>;
}
