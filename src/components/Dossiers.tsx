import { useState, useEffect, useRef } from 'react';
import { Box, Send, Trash, Archive, FolderKey, ArrowLeft, Plus, Upload, Database, X, Loader2, Download, DownloadCloud } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { chatWithDossier } from '../lib/gemini';
import { parseFile } from '../lib/fileParser';

interface DossiersProps {
  gridData: any[];
  dossiers: string[];
  setDossiers: (d: string[]) => void;
  onNodeSelect: (id: string) => void;
  triggerRefresh: () => void;
}

export function Dossiers({ gridData, dossiers, setDossiers, onNodeSelect, triggerRefresh }: DossiersProps) {
  const [selectedDossier, setSelectedDossier] = useState<string | null>(null);
  const [dossierChatQuery, setDossierChatQuery] = useState('');
  const [dossierChats, setDossierChats] = useState<Record<string, {role: 'user' | 'ai', text: string}[]>>({});
  const [isThinking, setIsThinking] = useState(false);

  const [showExistingModal, setShowExistingModal] = useState(false);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const savedDossierChats = localStorage.getItem('infoos_dossier_chats');
    if (savedDossierChats) try { setDossierChats(JSON.parse(savedDossierChats)); } catch (e) {}
  }, []);

  useEffect(() => { localStorage.setItem('infoos_dossier_chats', JSON.stringify(dossierChats)); }, [dossierChats]);

  const dossierFiles = selectedDossier ? gridData.filter(item => item.dossier === selectedDossier) : [];
  const currentDossierChat = selectedDossier ? (dossierChats[selectedDossier] || []) : [];

  const handleDossierChat = async () => {
    if (!dossierChatQuery.trim() || !selectedDossier) return;
    const userMsg = dossierChatQuery; setDossierChatQuery(''); 
    const updatedChat = [...currentDossierChat, { role: 'user' as const, text: userMsg }];
    setDossierChats(prev => ({ ...prev, [selectedDossier]: updatedChat }));
    setIsThinking(true);
    
    const answer = await chatWithDossier(userMsg, selectedDossier);
    setDossierChats(prev => ({ ...prev, [selectedDossier]: [...updatedChat, { role: 'ai', text: answer }] }));
    setIsThinking(false);
  };
  
  const clearDossierChat = () => {
    if(window.confirm(`Clear memory buffer for ${selectedDossier}?`) && selectedDossier) {
       setDossierChats(prev => ({ ...prev, [selectedDossier]: [] }));
    }
  };
  
  const saveDossierChatToBrain = async () => {
    if (currentDossierChat.length === 0 || !selectedDossier) return;
    const archiveTitle = window.prompt(`Archive dialogue into ${selectedDossier}? Enter title:`, `Dossier Chat: ${selectedDossier}`);
    if (!archiveTitle) return; setIsThinking(true); 
    const content = currentDossierChat.map(msg => msg.role === 'user' ? `### 👤 USER:\n${msg.text}` : `### 🧠 INFO-OS:\n${msg.text}`).join('\n\n---\n\n');
    
    const { error } = await supabase.from('artifacts').insert([{ title: archiveTitle, content, media_type: 'dialogue', tags: ['dialogue'], dossier: selectedDossier }]);
    if (!error) triggerRefresh(); setIsThinking(false);
  };

  const createNewDossier = () => {
    const name = window.prompt("Enter new Dossier name:");
    if (name && name.trim()) {
      const cleanName = name.trim();
      if (!dossiers.includes(cleanName)) setDossiers([...dossiers, cleanName]);
    }
  };

  const handleDirectUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0] || !selectedDossier) return;
    const file = e.target.files[0];
    setIsUploadingFile(true);

    try {
      let extractedText = "";
      let fileUrl = null;
      const mediaType = file.type.split('/')[0] || 'text';

      if (!file.type.startsWith('image/')) {
         extractedText = await parseFile(file) || "";
      }

      const fileName = `${Date.now()}.${file.name.split('.').pop()}`;
      const { error: uploadError } = await supabase.storage.from('library').upload(fileName, file);
      if (!uploadError) {
         const { data } = supabase.storage.from('library').getPublicUrl(fileName);
         fileUrl = data.publicUrl;
      }

      const title = file.name.split('.')[0];
      const { error } = await supabase.from('artifacts').insert([{
         title: title,
         content: extractedText,
         media_type: mediaType,
         tags: [],
         dossier: selectedDossier,
         original_url: fileUrl,
         file_path: fileUrl
      }]);

      if (error) throw error;
      triggerRefresh();

    } catch (err) {
      console.error("Direct upload failed", err);
      alert("Failed to upload file to dossier.");
    } finally {
      setIsUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = ''; 
    }
  };

  const assignExistingFile = async (artifactId: string) => {
     const { error } = await supabase.from('artifacts').update({ dossier: selectedDossier }).eq('id', artifactId);
     if (!error) triggerRefresh();
  };

  // --- NEW: DOWNLOAD LOGIC FOR EXTERNAL LLM CONTEXT ---
  
  // 1. Download Entire Dossier
  const downloadAllDossierContent = () => {
    if (dossierFiles.length === 0 || !selectedDossier) return;

    let combinedText = `# DOSSIER: ${selectedDossier.toUpperCase()}\n\n`;
    combinedText += `Generated on: ${new Date().toLocaleString()}\n`;
    combinedText += `Total Files: ${dossierFiles.length}\n\n`;
    combinedText += `=================================================================\n\n`;

    dossierFiles.forEach(file => {
      combinedText += `### FILE: ${file.title}\n`;
      combinedText += `- Type: ${file.media_type}\n`;
      combinedText += `- Date Added: ${new Date(file.created_at).toLocaleDateString()}\n\n`;
      combinedText += `${file.content || '[No readable text content found]'}\n\n`;
      combinedText += `-----------------------------------------------------------------\n\n`;
    });

    const blob = new Blob([combinedText], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Dossier_Export_${selectedDossier}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // 2. Download Single File
  const downloadSingleFile = (e: React.MouseEvent, file: any) => {
    e.stopPropagation(); // Prevents the modal from opening when you just want to download
    const content = `# ${file.title}\n\n${file.content || '[No readable text content found]'}`;
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${file.title.replace(/\s+/g, '_')}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };


  return (
    <main className="w-full h-[750px] border-4 border-black bg-white shadow-hard flex flex-col animate-in fade-in duration-300 relative">
       <div className="bg-bauhaus-red text-white p-4 flex items-center border-b-4 border-black z-10">
          {selectedDossier ? (
            <div className="flex items-center w-full">
              <button onClick={() => setSelectedDossier(null)} className="flex items-center gap-2 font-mono text-sm font-bold border-2 border-transparent hover:border-white px-3 py-1 transition-colors mr-6">
                <ArrowLeft size={16}/> BACK TO FOLDERS
              </button>
              <div className="font-black text-2xl tracking-widest flex items-center gap-4 border-l-4 border-white pl-6">
                <FolderKey size={24} /> DOSSIER: {selectedDossier.toUpperCase()}
              </div>
            </div>
          ) : (
            <div className="font-black text-2xl tracking-widest flex items-center gap-4 uppercase">
              <FolderKey size={24} /> Intelligence Dossiers
            </div>
          )}
       </div>

       <div className="flex-grow overflow-hidden relative">
          {!selectedDossier && (
             <div className="w-full h-full overflow-y-auto bg-gray-50 p-8 grid grid-cols-4 gap-6 content-start">
                <div onClick={createNewDossier} className="border-4 border-dashed border-gray-300 p-6 flex flex-col items-center justify-center cursor-pointer hover:border-black hover:bg-bauhaus-yellow transition-colors text-gray-400 hover:text-black group">
                   <Plus size={48} className="mb-4 group-hover:scale-125 transition-transform" />
                   <div className="font-black text-xl uppercase text-center w-full">NEW DOSSIER</div>
                </div>

                {dossiers.map(dossierName => {
                  const fileCount = gridData.filter(item => item.dossier === dossierName).length;
                  return (
                    <div key={dossierName} onClick={() => setSelectedDossier(dossierName)} className="border-4 border-black p-6 bg-white hover:bg-bauhaus-yellow cursor-pointer transition-all hover:-translate-y-1 shadow-hard flex flex-col items-center text-center group">
                       <FolderKey size={48} className="mb-4 text-black group-hover:text-bauhaus-red transition-colors" />
                       <div className="font-black text-xl uppercase truncate w-full">{dossierName}</div>
                       <div className="font-mono text-xs mt-3 bg-black text-white px-3 py-1 font-bold">{fileCount} FILES</div>
                    </div>
                  );
                })}
             </div>
          )}

          {selectedDossier && (
             <div className="w-full h-full flex bg-gray-100">
                {/* Left Panel: Files */}
                <div className="w-1/3 h-full border-r-4 border-black flex flex-col bg-white">
                   
                   {/* ACTION BAR */}
                   <div className="p-3 bg-bauhaus-gray border-b-2 border-black flex justify-between items-center">
                      <span className="font-mono text-xs font-bold tracking-widest">FILES ({dossierFiles.length})</span>
                      <div className="flex gap-2">
                         <input type="file" ref={fileInputRef} className="hidden" onChange={handleDirectUpload} accept=".pdf,.docx,.txt,.html,image/*"/>
                         
                         <button onClick={() => fileInputRef.current?.click()} className="p-1 hover:bg-black hover:text-white transition-colors border-2 border-transparent hover:border-black" title="Direct Upload to Dossier">
                            {isUploadingFile ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16}/>}
                         </button>
                         
                         <button onClick={() => setShowExistingModal(true)} className="p-1 hover:bg-black hover:text-white transition-colors border-2 border-transparent hover:border-black" title="Move Existing Files Here">
                            <Database size={16}/>
                         </button>

                         <div className="w-px bg-black/20 mx-1 my-1"></div>

                         {/* NEW: DOWNLOAD ALL BUTTON */}
                         <button onClick={downloadAllDossierContent} className="p-1 hover:bg-bauhaus-blue hover:text-white transition-colors border-2 border-transparent hover:border-black text-bauhaus-blue" title="Export Dossier as Context Text">
                            <DownloadCloud size={16}/>
                         </button>
                      </div>
                   </div>

                   <div className="flex-grow overflow-y-auto p-4 flex flex-col gap-4">
                      {dossierFiles.length === 0 && <div className="text-center text-gray-400 mt-10 font-mono text-sm">Folder is empty.</div>}
                      {dossierFiles.map(file => (
                         <div key={file.id} onClick={() => onNodeSelect(file.id)} className="border-2 border-black p-4 bg-white cursor-pointer hover:bg-black hover:text-white transition-colors group">
                            <div className="font-black text-lg truncate">{file.title}</div>
                            <div className="font-mono text-xs mt-2 uppercase flex items-center justify-between">
                              <span className={`px-2 py-0.5 ${file.media_type === 'dialogue' ? 'bg-black text-white' : 'bg-gray-200 text-black group-hover:bg-gray-700'}`}>{file.media_type}</span>
                              
                              <div className="flex items-center gap-3">
                                <span className="opacity-50">{new Date(file.created_at).toLocaleDateString()}</span>
                                {/* NEW: DOWNLOAD SINGLE FILE BUTTON */}
                                <button onClick={(e) => downloadSingleFile(e, file)} className="opacity-50 hover:opacity-100 hover:text-bauhaus-yellow transition-colors" title="Download Text">
                                  <Download size={14}/>
                                </button>
                              </div>
                            </div>
                         </div>
                      ))}
                   </div>
                </div>

                {/* Right Panel: Dossier Chat */}
                <div className="w-2/3 h-full flex flex-col bg-white relative">
                   <div className="p-3 bg-black text-white font-mono text-xs font-bold tracking-widest flex justify-between items-center">
                      <span>SCOPED ANALYSIS ENGINE</span>
                      <div className="flex gap-4">
                         {currentDossierChat.length > 0 && (
                           <>
                            <button onClick={saveDossierChatToBrain} className="hover:text-bauhaus-red flex items-center gap-1" title="Archive dialogue to this folder"><Archive size={14}/> ARCHIVE</button>
                            <button onClick={clearDossierChat} className="hover:text-bauhaus-red flex items-center gap-1" title="Clear buffer"><Trash size={14}/> CLEAR</button>
                           </>
                         )}
                      </div>
                   </div>
                   
                   <div className="flex-grow p-6 overflow-y-auto bg-gray-50">
                      {currentDossierChat.length === 0 && (
                        <div className="h-full flex flex-col items-center justify-center text-gray-400 font-mono text-sm text-center">
                          <Box size={48} className="mb-4 opacity-50"/>
                          ASK A QUESTION ABOUT <br/><span className="font-bold text-bauhaus-red mt-2">{selectedDossier.toUpperCase()}</span>
                        </div>
                      )}
                      {currentDossierChat.map((msg, i) => (
                        <div key={i} className={`flex mb-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[85%] p-4 border-2 border-black font-mono text-sm whitespace-pre-wrap ${msg.role === 'user' ? 'bg-white shadow-sm text-black' : 'bg-black text-white shadow-hard'}`}>
                            {msg.text}
                          </div>
                        </div>
                      ))}
                      {isThinking && <div className="text-xs font-mono animate-pulse p-4 text-bauhaus-red">... ANALYZING FOLDER CONTENTS</div>}
                   </div>

                   <div className="p-4 bg-white border-t-4 border-black flex gap-3">
                      <input type="text" className="flex-grow border-4 border-black p-3 font-mono text-sm focus:outline-none focus:border-bauhaus-blue transition-colors" placeholder={`Query the ${selectedDossier} dossier...`} value={dossierChatQuery} onChange={(e) => setDossierChatQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleDossierChat()}/>
                      <button onClick={handleDossierChat} className="bg-bauhaus-red text-white px-6 font-bold hover:bg-black transition-colors border-4 border-black flex items-center justify-center"><Send size={20}/></button>
                   </div>
                </div>
             </div>
          )}
       </div>

       {showExistingModal && selectedDossier && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-8">
            <div className="bg-white border-4 border-black shadow-hard max-w-2xl w-full max-h-[80vh] flex flex-col animate-in zoom-in duration-200">
               <div className="bg-bauhaus-yellow border-b-4 border-black p-4 flex justify-between items-center">
                 <h2 className="text-xl font-black">MOVE FILE TO: {selectedDossier.toUpperCase()}</h2>
                 <button onClick={() => setShowExistingModal(false)} className="hover:text-white hover:bg-black p-1 transition-colors"><X size={24}/></button>
               </div>
               <div className="p-4 overflow-y-auto flex-grow bg-gray-50 flex flex-col gap-2">
                 {gridData.filter(item => item.dossier !== selectedDossier).length === 0 && (
                    <div className="text-center text-gray-400 font-mono mt-4">All database files are already in this folder.</div>
                 )}
                 {gridData.filter(item => item.dossier !== selectedDossier).map(item => (
                    <div key={item.id} className="border-2 border-black p-3 bg-white flex justify-between items-center hover:bg-gray-100 transition-colors">
                       <div className="overflow-hidden">
                         <div className="font-bold truncate max-w-[400px]">{item.title}</div>
                         <div className="text-xs font-mono text-gray-500 mt-1">Current Folder: <span className="text-bauhaus-red">{item.dossier || 'Unassigned'}</span></div>
                       </div>
                       <button onClick={() => assignExistingFile(item.id)} className="bg-black text-white px-4 py-2 font-mono text-xs font-bold hover:bg-bauhaus-blue transition-colors flex-shrink-0 ml-4">
                         MOVE HERE
                       </button>
                    </div>
                 ))}
               </div>
            </div>
          </div>
       )}
    </main>
  );
}