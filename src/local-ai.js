const base='http://127.0.0.1:11434';
export function createLocalAI(fetcher=fetch) {
  async function models() {
    let response;
    try {response=await fetcher(base+'/api/tags',{signal:AbortSignal.timeout(3000)});}
    catch {throw new Error('Local Ollama is unavailable. Start it and try again.');}
    if(!response.ok)throw new Error('Unable to list local models.');
    const data=await response.json();
    return (Array.isArray(data.models)?data.models:[]).map(m=>m.name).filter(n=>typeof n==='string');
  }
  async function generate({model,task,text,language}) {
    if(typeof model!=='string' || !model || typeof text!=='string' || !text.trim() || text.length>12000 ||
      !['summary','translate','assist'].includes(task) || !['en','ar'].includes(language))
      throw new Error('Choose a model and task, and provide up to 12000 characters.');
    if(!(await models()).includes(model))throw new Error('Model is not available from the local provider.');
    const instruction=task==='summary'?'Summarize the supplied text concisely.':
      task==='translate'?'Translate the supplied text into '+(language==='ar'?'Arabic':'English')+'.':
      'Respond helpfully to the supplied request.';
    let response;
    try {
      response=await fetcher(base+'/api/generate',{method:'POST',headers:{'Content-Type':'application/json'},
        signal:AbortSignal.timeout(120000),body:JSON.stringify({model,stream:false,prompt:instruction+'\n\n'+text})});
    }catch {throw new Error('Local generation failed or timed out.');}
    if(!response.ok)throw new Error('Local model could not generate a response.');
    const data=await response.json();
    if(typeof data.response!=='string')throw new Error('Invalid model response.');
    return data.response;
  }
  return {models,generate};
}