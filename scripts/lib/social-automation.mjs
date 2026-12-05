export const workflows = [{id:'dispatch.yml',label:'Posting dispatcher',maxAgeHours:6,event:'schedule'},{id:'calendar.yml',label:'Calendar import',maxAgeHours:48,event:'schedule'},{id:'render.yml',label:'Social Hub deployment',maxAgeHours:null}];
const safeRun = (run, failedSteps) => run ? {id:run.id,status:run.status,conclusion:run.conclusion,startedAt:run.run_started_at || run.created_at,url:run.html_url,...(failedSteps?{failedSteps}:{})} : null;
const API='https://api.github.com/repos/ASME-OSU/ASME-Social-Hub/actions';
async function readGitHub(fetcher,url,token) {
 let response=await fetcher(url,{headers:{Accept:'application/vnd.github+json','User-Agent':'ASME-Officer-Hub',...(token?{Authorization:`Bearer ${token}`}:{})},signal:AbortSignal.timeout(15000)});
 if(response.status===403 && token) response=await fetcher(url,{headers:{Accept:'application/vnd.github+json','User-Agent':'ASME-Officer-Hub'},signal:AbortSignal.timeout(15000)});
 if(!response.ok) throw Error('Workflow read unavailable');
 return response.json();
}
// Name the steps that failed so the dashboard can tell a failed post from a
// failed GitHub Pages deploy after posting already succeeded. Unknown stays unknown.
async function failedStepsOf(fetcher,run,token) {
 if(!run || run.status!=='completed' || run.conclusion==='success') return undefined;
 try {
  const payload=await readGitHub(fetcher,`${API}/runs/${encodeURIComponent(run.id)}/jobs?per_page=20`,token);
  if(!Array.isArray(payload.jobs)) return undefined;
  const names=payload.jobs.flatMap(job=>Array.isArray(job.steps)?job.steps:[]).filter(step=>step?.conclusion==='failure'&&typeof step.name==='string').map(step=>step.name.slice(0,120));
  return names.length?[...new Set(names)].slice(0,10):undefined;
 } catch {return undefined;}
}
export async function collectAutomation({fetcher=fetch,now=new Date(),token}={}) {
 const records=await Promise.all(workflows.map(async workflow=>{
  try {
   const query=new URLSearchParams({branch:'main',per_page:'20',...(workflow.event?{event:workflow.event}:{})});
   const payload=await readGitHub(fetcher,`${API}/workflows/${workflow.id}/runs?${query}`,token);
   if(!Array.isArray(payload.workflow_runs))throw Error('Invalid runs');
   const runs=payload.workflow_runs.filter(r=>r.head_branch==='main' && (!workflow.event || r.event===workflow.event));
   const completed=runs.find(r=>r.status==='completed' && r.conclusion!=='cancelled' && r.conclusion!=='skipped');
   return {...workflow,available:true,latest:safeRun(runs[0]),completed:safeRun(completed,await failedStepsOf(fetcher,completed,token))};
  } catch {return {...workflow,available:false,latest:null,completed:null};}
 }));
 return {schemaVersion:1,generatedAt:now.toISOString(),workflows:records};
}
