import { useState, useEffect } from 'react';
import { Database, Briefcase, X, Edit2, CheckCircle2, Trash2, Loader2, FileText, Search } from 'lucide-react';
import { supabase } from './lib/supabase';
import ReactMarkdown from 'react-markdown';
import { Dashboard } from './components/Dashboard';
import { Dossiers } from './components/Dossiers';

function App() {
  const [activeAppTab, setActiveAppTab] = useState<'dashboard' | 'dossiers'>('dashboard');
  const [gridData, setGridData] = useState<any[]>([]);
  const [graphRefresh, setGraphRefresh] = useState(0);
  
  // NEW: Global Search State
  const [globalSearch, setGlobalSearch] = useState('');
  
  const [dossiers, setDossiers] = useState<string[]>([]);

  // Inspector State
  const [inspectingArtifact, setInspectingArtifact] = useState<any>(null);
  const [isFetchingArtifact, setIsFetchingArtifact] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editDossier, setEditDossier] = useState('');
  const [isAutoSaving, setIsAutoSaving] = useState(false);

  const triggerRefresh = () => setGraphRefresh(prev => prev + 1);

  useEffect(() => {
    const saved = localStorage.getItem('infoos_dossiers');
    if (saved) try { setDossiers(JSON.parse(saved)); } catch(e){}
  }, []);

  useEffect(() => { localStorage.setItem('infoos_dossiers', JSON.stringify(dossiers)); }, [dossiers]);

  useEffect(() => {
    const fetchGridData = async () => {
      const { data, error } = await supabase.from('artifacts').select('id, title, media_type, tags, created_at, file_path, dossier, content').order('created_at', { ascending: false }); 
      if (!error && data) setGridData(data);
    };
    fetchGridData();
  }, [graphRefresh]); 

  // --- AUTO-SAVE ENGINE ---
  useEffect(() => {
    if (!isEditing || !inspectingArtifact) return;
    const tagArray = editTags.split(',').map(t => t.trim()).filter(t => t.length > 0);
    const tagsChanged = JSON.stringify(tagArray) !== JSON.stringify(inspectingArtifact.tags || []);
    
    if (editTitle === inspectingArtifact.title && editContent === inspectingArtifact.content && editDossier === (inspectingArtifact.dossier || '') && !tagsChanged) return; 

    setIsAutoSaving(true);
    const timer = setTimeout(async () => {
      const { error } = await supabase.from('artifacts').update({ title: editTitle, content: editContent, tags: tagArray, dossier: editDossier || null }).eq('id', inspectingArtifact.id);
      if (!error) {
        setInspectingArtifact((prev: any) => ({ ...prev, title: editTitle, content: editContent, tags: tagArray, dossier: editDossier || null }));
        triggerRefresh(); 
      }
      setIsAutoSaving(false);
    }, 1000);
    return () => clearTimeout(timer); 
  }, [editTitle, editContent, editTags, editDossier, isEditing, inspectingArtifact]);

  const handleNodeSelect = async (id: string) => {
    setIsFetchingArtifact(true); setIsEditing(false); 
    const { data, error } = await supabase.from('artifacts').select('*').eq('id', id).single();
    if (!error && data) setInspectingArtifact(data);
    setIsFetchingArtifact(false);
  };
  const closeInspector = () => { setInspectingArtifact(null); setIsEditing(false); };
  
  const startEditing = () => { 
    setEditTitle(inspectingArtifact.title || ''); 
    setEditContent(inspectingArtifact.content || ''); 
    setEditTags(inspectingArtifact.tags ? inspectingArtifact.tags.join(', ') : ''); 
    setEditDossier(inspectingArtifact.dossier || '');
    setIsEditing(true); 
  };

  const deleteArtifact = async () => {
    if (!window.confirm("Permanently delete this memory?")) return;
    const { error } = await supabase.from('artifacts').delete().eq('id', inspectingArtifact.id);
    if (!error) { closeInspector(); triggerRefresh(); }
  };

  const dbDossiers = Array.from(new Set(gridData.map(d => d.dossier).filter(Boolean)));
  const combinedDossiers = Array.from(new Set([...dossiers, ...dbDossiers]));

  // --- NEW: GLOBAL SEARCH FILTER ---
  // This intercepts the data before passing it to Dashboard or Dossiers
  const filteredGridData = gridData.filter(item => {
    if (!globalSearch.trim()) return true;
    const query = globalSearch.toLowerCase();
    return (
      (item.title && item.title.toLowerCase().includes(query)) ||
      (item.content && item.content.toLowerCase().includes(query)) ||
      (item.dossier && item.dossier.toLowerCase().includes(query)) ||
      (item.tags && item.tags.some((t: string) => t.toLowerCase().includes(query)))
    );
  });

  return (
    <div className="min-h-screen p-8 flex flex-col gap-8 bg-white text-black font-sans relative">
      
      {/* HEADER & TAB SWITCHER */}
      <header className="border-b-4 border-black pb-6 flex items-end justify-between">
        <div className="flex items-end gap-12">
          <h1 className="text-6xl font-black tracking-tighter flex items-center gap-1 leading-none m-0 p-0">
            INFO<span className="text-bauhaus-blue">OS</span>
          </h1>
          <div className="flex gap-4 font-mono text-sm h-12">
             <button onClick={() => setActiveAppTab('dashboard')} className={`flex items-center gap-2 border-4 border-black px-6 font-bold transition-all ${activeAppTab === 'dashboard' ? 'bg-black text-white shadow-hard translate-x-1 translate-y-1' : 'bg-white hover:bg-gray-100'}`}>
               <Database size={16} /> MAIN DASHBOARD
             </button>
             <button onClick={() => setActiveAppTab('dossiers')} className={`flex items-center gap-2 border-4 border-black px-6 font-bold transition-all ${activeAppTab === 'dossiers' ? 'bg-bauhaus-red text-white shadow-hard translate-x-1 translate-y-1' : 'bg-white hover:bg-red-50'}`}>
               <Briefcase size={16} /> DOSSIERS
             </button>
          </div>
        </div>

        {/* NEW: THE GLOBAL SEARCH BAR */}
        <div className="flex items-center border-4 border-black bg-white px-4 py-2 w-[400px] shadow-hard focus-within:translate-x-1 focus-within:translate-y-1 transition-all">
          <Search size={18} className="text-gray-400 mr-3"/>
          <input 
            type="text" 
            placeholder="Search all files & memory..." 
            className="w-full font-mono text-sm focus:outline-none bg-transparent"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
          />
          {globalSearch && (
             <button onClick={() => setGlobalSearch('')} className="text-gray-400 hover:text-bauhaus-red transition-colors ml-2">
               <X size={16}/>
             </button>
          )}
        </div>
      </header>

      {/* RENDER THE ACTIVE APP TAB (Passing the FILTERED data!) */}
      {activeAppTab === 'dashboard' ? (
        <Dashboard gridData={filteredGridData} graphRefresh={graphRefresh} isFetchingArtifact={isFetchingArtifact} onNodeSelect={handleNodeSelect} triggerRefresh={triggerRefresh} dossiers={combinedDossiers} />
      ) : (
        <Dossiers gridData={filteredGridData} onNodeSelect={handleNodeSelect} triggerRefresh={triggerRefresh} dossiers={combinedDossiers} setDossiers={setDossiers} />
      )}

      {/* THE GLOBAL ARTIFACT INSPECTOR MODAL */}
      {inspectingArtifact && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-8">
          <div className="bg-white border-4 border-black shadow-hard max-w-5xl w-full max-h-[90vh] flex flex-col animate-in fade-in zoom-in duration-200">
            <div className={`border-b-4 border-black p-4 flex justify-between items-start ${inspectingArtifact.media_type === 'dialogue' ? 'bg-bauhaus-blue text-white' : 'bg-bauhaus-yellow'}`}>
              <div className="flex-grow pr-4">
                <div className="font-mono text-xs font-bold mb-1 opacity-80 flex items-center gap-3">
                  {inspectingArtifact.media_type === 'dialogue' ? '🧠 NEURAL ARCHIVE // ' : ''}ID: {inspectingArtifact.id.split('-')[0]}
                  {!isEditing && inspectingArtifact.dossier && <span className="bg-black text-white px-2 py-0.5 ml-2">FOLDER: {inspectingArtifact.dossier}</span>}
                </div>
                {isEditing ? ( <input type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="w-full text-2xl font-black bg-white text-black border-2 border-black p-1 focus:outline-none"/> ) : ( <h2 className="text-2xl font-black">{inspectingArtifact.title}</h2> )}
              </div>
              <div className="flex items-center gap-3">
                {isEditing && ( <div className={`font-mono text-xs font-bold flex items-center gap-2 ${isAutoSaving ? 'text-black animate-pulse' : 'text-green-600'}`}> {isAutoSaving ? <><Loader2 size={14} className="animate-spin"/> SAVING...</> : <><CheckCircle2 size={14}/> SAVED</>} </div> )}
                {isEditing ? ( <button onClick={() => setIsEditing(false)} className="flex items-center gap-2 bg-black text-white px-3 py-2 border-2 border-black hover:bg-gray-800 transition-colors font-mono text-sm font-bold ml-4">DONE</button> ) : ( <div className="flex gap-2"><button onClick={deleteArtifact} className="flex items-center gap-2 bg-white text-bauhaus-red px-3 py-2 border-2 border-black hover:bg-black transition-colors font-mono text-sm font-bold mr-2"><Trash2 size={16}/> DELETE</button><button onClick={startEditing} className="flex items-center gap-2 bg-white text-black px-3 py-2 border-2 border-black hover:bg-gray-100 transition-colors font-mono text-sm font-bold"><Edit2 size={16}/> EDIT</button></div> )}
                <button onClick={closeInspector} className="p-2 hover:bg-black hover:text-white transition-colors border-2 border-black bg-white text-black ml-2"><X size={24} /></button>
              </div>
            </div>
            
            <div className={`p-6 overflow-y-auto flex-grow flex flex-col gap-6 ${isEditing ? 'bg-gray-100' : 'bg-white'}`}>
              
              {isEditing && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="font-mono text-xs font-bold mb-2 text-bauhaus-red">ASSIGN DOSSIER:</div>
                    <select value={editDossier} onChange={(e) => setEditDossier(e.target.value)} className="w-full font-mono text-sm border-2 border-black p-3 bg-white focus:outline-none appearance-none">
                      <option value="">-- UNASSIGNED --</option>
                      {combinedDossiers.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                  <div>
                    <div className="font-mono text-xs font-bold mb-2 text-bauhaus-red">TAGS:</div>
                    <input type="text" value={editTags} onChange={(e) => setEditTags(e.target.value)} placeholder="tag1, tag2..." className="w-full font-mono text-sm border-2 border-black p-3 bg-white focus:outline-none"/>
                  </div>
                </div>
              )}

              {inspectingArtifact.media_type === 'image' && inspectingArtifact.file_path && ( <div className="border-4 border-black p-2 bg-bauhaus-gray flex justify-center"><img src={inspectingArtifact.file_path} alt={inspectingArtifact.title} className="w-auto h-auto max-h-[400px] object-contain" /></div> )}
              
              {inspectingArtifact.file_path && inspectingArtifact.media_type !== 'image' && inspectingArtifact.media_type !== 'dialogue' && (
                 <div className="mb-2">
                    <a href={inspectingArtifact.file_path} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 bg-bauhaus-blue text-white px-4 py-2 font-mono text-sm font-bold hover:bg-black transition-colors border-2 border-black shadow-hard hover:translate-x-1 hover:translate-y-1">
                      <FileText size={16}/> OPEN ORIGINAL FILE
                    </a>
                 </div>
              )}

              <div className="flex-grow flex flex-col">
                {isEditing ? ( <textarea value={editContent} onChange={(e) => setEditContent(e.target.value)} className="w-full h-full min-h-[400px] font-mono text-sm border-2 border-black p-6 bg-white focus:outline-none focus:ring-4 focus:ring-bauhaus-blue/20 resize-none shadow-inner" placeholder="Start typing..."/> ) : ( inspectingArtifact.content && ( <div className="font-sans text-base border-2 border-black p-8 bg-gray-50 leading-relaxed break-words shadow-sm"> <ReactMarkdown components={{ h1: ({node, ...props}) => <h1 className="text-3xl font-black mb-4 mt-6 uppercase tracking-tight" {...props} />, h2: ({node, ...props}) => <h2 className="text-2xl font-bold mb-3 mt-5" {...props} />, h3: ({node, ...props}) => <h3 className="text-xl font-bold mb-2 mt-4 text-bauhaus-blue" {...props} />, p:  ({node, ...props}) => <p className="mb-4" {...props} />, ul: ({node, ...props}) => <ul className="list-square pl-6 mb-4 marker:text-bauhaus-red" {...props} />, ol: ({node, ...props}) => <ol className="list-decimal pl-6 mb-4 font-bold" {...props} />, li: ({node, ...props}) => <li className="mb-1 pl-1 font-normal" {...props} />, a:  ({node, ...props}) => <a className="text-bauhaus-blue hover:text-bauhaus-red underline font-bold transition-colors" target="_blank" {...props} />, strong: ({node, ...props}) => <strong className="font-black bg-bauhaus-yellow/30 px-1" {...props} />, blockquote: ({node, ...props}) => <blockquote className="border-l-8 border-bauhaus-yellow pl-4 italic mb-4 py-1 bg-white" {...props} />, code: ({node, ...props}) => <code className="bg-black text-white px-1.5 py-0.5 font-mono text-sm" {...props} />, pre: ({node, ...props}) => <pre className="bg-bauhaus-gray border-2 border-black text-black p-4 mb-4 overflow-x-auto font-mono text-sm" {...props} /> }}>{inspectingArtifact.content}</ReactMarkdown> </div> ) )}
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default App;