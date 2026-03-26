import { useState, useRef, useEffect, type DragEvent } from 'react';
import { Box, Loader2, Paperclip, X, Tag, Type, MessageSquare, Send, FileText, Image as ImageIcon, Network, Table, Trash, Archive, Briefcase, Link } from 'lucide-react';
import TurndownService from 'turndown'; // 🟢 NEW: Import the Markdown converter
import { supabase } from '../lib/supabase';
import { chatWithBrain } from '../lib/gemini';
import { parseFile } from '../lib/fileParser';
import { parseUrl } from '../lib/urlParser';
import { KnowledgeGraph } from './KnowledgeGraph';

interface DashboardProps {
  gridData: any[];
  graphRefresh: number;
  isFetchingArtifact: boolean;
  dossiers: string[];
  onNodeSelect: (id: string) => void;
  triggerRefresh: () => void;
}

export function Dashboard({ gridData, graphRefresh, isFetchingArtifact, dossiers, onNodeSelect, triggerRefresh }: DashboardProps) {
  const [input, setInput] = useState('');
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState('');
  const [uploadDossier, setUploadDossier] = useState('');
  
  const [isUploading, setIsUploading] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  
  const [isDragging, setIsDragging] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [chatQuery, setChatQuery] = useState('');
  const [chatHistory, setChatHistory] = useState<{role: 'user' | 'ai', text: string}[]>([]);
  const [isThinking, setIsThinking] = useState(false);
  const [viewMode, setViewMode] = useState<'graph' | 'grid'>('graph');

  useEffect(() => {
    const savedChat = localStorage.getItem('infoos_chat');
    if (savedChat) try { setChatHistory(JSON.parse(savedChat)); } catch (e) {}
  }, []);
  
  useEffect(() => { localStorage.setItem('infoos_chat', JSON.stringify(chatHistory)); }, [chatHistory]);

  const handleChat = async () => {
    if (!chatQuery.trim()) return;
    const userMsg = chatQuery; setChatQuery(''); setChatHistory(prev => [...prev, { role: 'user', text: userMsg }]); setIsThinking(true);
    const answer = await chatWithBrain(userMsg);
    setChatHistory(prev => [...prev, { role: 'ai', text: answer }]); setIsThinking(false);
  };

  const clearChat = () => { if(window.confirm("Clear global memory buffer?")) setChatHistory([]); };
  
  const saveGlobalChatToBrain = async () => {
    if (chatHistory.length === 0) return;
    const archiveTitle = window.prompt("Archive this dialogue? Enter a title:", `Chat: ${chatHistory[0].text.slice(0, 30)}...`);
    if (!archiveTitle) return; setIsThinking(true); 
    const content = chatHistory.map(msg => msg.role === 'user' ? `### 👤 USER:\n${msg.text}` : `### 🧠 INFO-OS:\n${msg.text}`).join('\n\n---\n\n');
    const { error } = await supabase.from('artifacts').insert([{ title: archiveTitle, content, media_type: 'dialogue', tags: ['dialogue'] }]);
    if (!error) triggerRefresh(); setIsThinking(false);
  };

  const processFile = async (file: File) => {
    setSelectedFile(file);
    if (!file.type.startsWith('image/')) {
      setIsParsing(true);
      try { 
        const text = await parseFile(file); 
        if (text) { 
          setInput(prev => prev ? prev + "\n\n" + text : text); 
          if (!title) setTitle(file.name.split('.')[0]); 
        } 
      } 
      catch (err) { console.error("Auto-extraction failed", err); } 
      finally { setIsParsing(false); }
    } else { 
      if (!title) setTitle(file.name.split('.')[0]); 
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) processFile(e.target.files[0]);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => { e.preventDefault(); setIsDragging(false); };
  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault(); setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) processFile(e.dataTransfer.files[0]);
  };

  const handleUrlSubmit = async (e?: React.KeyboardEvent) => {
    if (e && e.key !== 'Enter') return;
    if (!urlInput.trim()) return;

    setIsParsing(true);
    try {
      const { title: scrapedTitle, content: scrapedContent } = await parseUrl(urlInput);
      setInput(prev => prev ? prev + "\n\n" + scrapedContent : scrapedContent);
      if (!title) setTitle(scrapedTitle);
      setUrlInput('');
    } catch (err: any) {
      if (err.message === "X_ARTICLE_BLOCKED") {
         alert("X Articles are locked behind Twitter's login wall and cannot be auto-scraped.\n\nWORKAROUND: Highlight the article text on Twitter, press Cmd+C, and paste it directly into your Input Stream!");
      } else {
         alert("Failed to scrape URL. The site might be heavily protected.");
      }
    } finally {
      setIsParsing(false);
    }
  };

  const handleIngest = async () => {
    if (!title.trim() && !input.trim() && !selectedFile) return;
    setIsUploading(true); let fileUrl = null; let mediaType = 'text';
    
    if (selectedFile) {
      const fileName = `${Date.now()}.${selectedFile.name.split('.').pop()}`;
      const { error: uploadError } = await supabase.storage.from('library').upload(fileName, selectedFile);
      if (!uploadError) { 
        const { data } = supabase.storage.from('library').getPublicUrl(fileName); 
        fileUrl = data.publicUrl; mediaType = selectedFile.type.split('/')[0]; 
      }
    }
    const tagArray = tags.split(',').map(t => t.trim()).filter(t => t.length > 0);
    const { error } = await supabase.from('artifacts').insert([{ title: title || 'Untitled', content: input, media_type: mediaType, tags: tagArray, original_url: fileUrl, file_path: fileUrl, dossier: uploadDossier || null }]);
    if (!error) { setInput(''); setTitle(''); setTags(''); setUploadDossier(''); setSelectedFile(null); triggerRefresh(); }
    setIsUploading(false);
  };

  const existingTags = Array.from(new Set(gridData.flatMap(item => item.tags || []))).filter(Boolean) as string[];
  const tagsArray = tags.split(',');
  const currentTagFragment = tagsArray[tagsArray.length - 1].trim().toLowerCase();
  
  const suggestedTags = currentTagFragment.length > 0 
    ? existingTags.filter(tag => tag.toLowerCase().includes(currentTagFragment) && !tagsArray.map(t => t.trim().toLowerCase()).includes(tag.toLowerCase()))
    : [];

  const handleSuggestionClick = (suggestion: string) => {
    const currentTags = tags.split(',').map(t => t.trim());
    currentTags.pop(); currentTags.push(suggestion); 
    setTags(currentTags.join(', ') + ', '); 
  };

  // 🟢 NEW: The Magic Paste Interceptor
  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    // Check if there is rich HTML in the clipboard
    const htmlData = e.clipboardData.getData('text/html');
    
    if (htmlData) {
      e.preventDefault(); // Stop the browser from crushing it to plain text
      
      try {
        const turndownService = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' });
        // Strip out invisible junk that websites try to copy over
        turndownService.remove(['script', 'style', 'button', 'nav', 'footer']);
        
        const markdown = turndownService.turndown(htmlData);
        
        // Insert the Markdown exactly where your cursor is
        const target = e.target as HTMLTextAreaElement;
        const start = target.selectionStart;
        const end = target.selectionEnd;
        
        const newValue = input.substring(0, start) + markdown + input.substring(end);
        setInput(newValue);
        
        // Move the cursor to the end of the pasted text
        setTimeout(() => { target.selectionStart = target.selectionEnd = start + markdown.length; }, 0);
        
      } catch (err) {
        console.error("Markdown conversion failed, falling back to standard paste.", err);
        // If it fails, we fall back to pasting normal plain text manually
        const plainText = e.clipboardData.getData('text/plain');
        const target = e.target as HTMLTextAreaElement;
        const start = target.selectionStart;
        const end = target.selectionEnd;
        setInput(input.substring(0, start) + plainText + input.substring(end));
      }
    }
  };

  return (
    <main className="grid grid-cols-12 gap-8 h-full flex-grow min-h-[600px] animate-in fade-in duration-300">
      
      <section 
        className="col-span-4 flex flex-col gap-6 relative"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div className={`border-4 border-black p-0 shadow-hard bg-white relative transition-all ${isDragging ? 'border-dashed border-bauhaus-blue scale-[1.02]' : ''}`}>
          
          {isDragging && (
            <div className="absolute inset-0 bg-bauhaus-blue/10 backdrop-blur-sm z-50 flex items-center justify-center pointer-events-none">
               <div className="font-black text-2xl text-bauhaus-blue bg-white border-4 border-black px-6 py-4 shadow-hard">
                 DROP FILE TO PARSE
               </div>
            </div>
          )}

          <div className="bg-bauhaus-yellow border-b-4 border-black p-3 font-bold flex items-center justify-between">
            <span className="flex items-center gap-2"><Box className="w-5 h-5"/> INPUT STREAM</span>
          </div>
          
          <div className="p-4 flex flex-col gap-4">
             <div className="flex items-center border-2 border-black bg-white">
                <div className="bg-bauhaus-gray p-3 border-r-2 border-black"><Type size={16}/></div>
                <input type="text" className="w-full p-3 font-bold focus:outline-none" placeholder="Title..." value={title} onChange={(e) => setTitle(e.target.value)}/>
             </div>
             
             <div className="flex items-center border-2 border-black bg-white">
                <div className="bg-bauhaus-gray p-3 border-r-2 border-black"><Link size={16}/></div>
                <input 
                  type="url" 
                  className="w-full p-3 font-mono text-sm focus:outline-none text-bauhaus-blue" 
                  placeholder="Paste URL & Hit Enter..." 
                  value={urlInput} 
                  onChange={(e) => setUrlInput(e.target.value)}
                  onKeyDown={handleUrlSubmit}
                />
                <button onClick={() => handleUrlSubmit()} className="bg-black text-white px-4 py-3 font-bold hover:bg-bauhaus-red transition-colors">FETCH</button>
             </div>

             <div className="relative">
                {/* 🟢 NEW: onPaste handler attached to the textarea */}
                <textarea 
                  className="w-full h-48 border-2 border-black p-4 font-mono text-sm focus:outline-none bg-bauhaus-gray resize-none" 
                  placeholder="// Drag & drop a file, paste text, or fetch a URL..." 
                  value={input} 
                  onChange={(e) => setInput(e.target.value)}
                  onPaste={handlePaste}
                ></textarea>
                {isParsing && ( <div className="absolute inset-0 bg-white/90 flex flex-col items-center justify-center font-bold text-bauhaus-blue"><Loader2 className="animate-spin mb-2" size={32}/> EXTRACTING DATA...</div> )}
             </div>

             <div className="flex items-center border-2 border-black bg-white relative z-20">
                <div className="bg-bauhaus-gray p-3 border-r-2 border-black"><Briefcase size={16}/></div>
                <select className="w-full p-3 font-mono text-sm focus:outline-none appearance-none bg-transparent cursor-pointer" value={uploadDossier} onChange={(e) => setUploadDossier(e.target.value)}>
                  <option value="">-- Unassigned (Select a Dossier) --</option>
                  {dossiers.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
             </div>

             <div className="relative flex flex-col">
               <div className="flex items-center border-2 border-black bg-white">
                  <div className="bg-bauhaus-gray p-3 border-r-2 border-black"><Tag size={16}/></div>
                  <input type="text" className="w-full p-3 font-mono text-sm focus:outline-none" placeholder="Tags (comma separated)..." value={tags} onChange={(e) => setTags(e.target.value)}/>
               </div>
               {suggestedTags.length > 0 && (
                 <div className="absolute top-full left-0 right-0 bg-white border-2 border-t-0 border-black z-30 shadow-hard max-h-40 overflow-y-auto">
                    {suggestedTags.map(s => (
                       <div key={s} onClick={() => handleSuggestionClick(s)} className="p-2 font-mono text-sm cursor-pointer hover:bg-bauhaus-yellow hover:text-black border-b border-gray-100 last:border-0">#{s}</div>
                    ))}
                 </div>
               )}
             </div>

            <div className="flex items-center gap-2 pt-2 relative z-10 flex-wrap">
              <input type="file" ref={fileInputRef} className="hidden" onChange={onFileChange} accept=".pdf,.docx,.txt,.html,image/*"/>
              
              <button onClick={() => fileInputRef.current?.click()} className={`border-2 border-black p-3 transition-colors ${selectedFile ? 'bg-bauhaus-blue text-white' : 'bg-white hover:bg-gray-100'}`} title="Upload File">
                <Paperclip size={20} />
              </button>

              <button onClick={handleIngest} disabled={isUploading || isParsing} className="flex-grow bg-bauhaus-red text-white border-2 border-black py-3 px-6 font-bold hover:translate-x-1 hover:translate-y-1 shadow-hard transition-all disabled:opacity-50 ml-2">
                {isUploading ? <Loader2 className="animate-spin mx-auto"/> : 'SAVE TO DISK'}
              </button>
            </div>
            
             {selectedFile && (
                <div className="flex items-center gap-2 font-mono text-xs bg-bauhaus-blue text-white px-2 py-1 w-fit mt-2">
                  {selectedFile.type.startsWith('image/') ? <ImageIcon size={12}/> : <FileText size={12}/>}
                  <span className="truncate max-w-[200px]">{selectedFile.name}</span>
                  <button onClick={() => setSelectedFile(null)}><X size={12}/></button>
                </div>
              )}
          </div>
        </div>
      </section>

      <section className="col-span-8 border-4 border-black bg-white shadow-hard relative flex flex-col h-[700px]">
        <div className="bg-black text-white p-3 flex justify-between items-center px-4 z-10">
           <div className="font-mono text-xs flex gap-2 items-center"><MessageSquare size={16} className="text-bauhaus-yellow"/> <span className="tracking-widest font-bold">NEURAL CONSOLE</span></div>
        </div>
        <div className="flex-grow flex flex-col relative h-full overflow-hidden">
           
           <div className="h-1/2 flex flex-col border-b-4 border-black relative">
              <div className="absolute top-2 right-4 flex gap-3 z-10 bg-white/80 p-1 border-2 border-black shadow-hard">
                {chatHistory.length > 0 && (
                  <>
                    <button onClick={saveGlobalChatToBrain} className="text-bauhaus-blue hover:text-black transition-colors" title="Archive Dialogue"><Archive size={16}/></button>
                    <div className="w-px bg-black/20 mx-1"></div>
                    <button onClick={clearChat} className="text-bauhaus-red hover:text-black transition-colors" title="Clear Buffer"><Trash size={16}/></button>
                  </>
                )}
              </div>
              <div className="flex-grow p-4 overflow-y-auto bg-white">
                {chatHistory.length === 0 && <div className="h-full flex items-center justify-center text-gray-300 font-mono text-xs">[ CONSOLE READY ]</div>}
                {chatHistory.map((msg, i) => (
                  <div key={i} className={`flex mb-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[80%] p-3 border-2 border-black text-sm font-mono whitespace-pre-wrap ${msg.role === 'user' ? 'bg-bauhaus-gray text-black' : 'bg-black text-white'}`}>{msg.text}</div>
                  </div>
                ))}
                {isThinking && <div className="text-xs font-mono animate-pulse p-4 text-bauhaus-red">... THINKING</div>}
              </div>
              <div className="p-2 bg-bauhaus-gray flex gap-2 border-t-2 border-black z-20">
                <input type="text" className="flex-grow border-2 border-black p-2 font-mono text-sm focus:outline-none" placeholder="Ask your entire brain..." value={chatQuery} onChange={(e) => setChatQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleChat()}/>
                <button onClick={handleChat} className="bg-black text-white px-4 hover:bg-bauhaus-red transition-colors"><Send size={16}/></button>
              </div>
           </div>
           
           <div className="h-1/2 relative w-full bg-gray-50 flex flex-col">
              <div className="bg-bauhaus-gray border-b-2 border-black p-2 flex justify-end gap-2 z-10">
                 <button onClick={() => setViewMode('graph')} className={`px-3 py-1 border-2 border-black font-mono text-xs font-bold flex items-center gap-2 transition-colors ${viewMode === 'graph' ? 'bg-black text-white shadow-hard' : 'bg-white text-black hover:bg-gray-100'}`}><Network size={14}/> GRAPH</button>
                 <button onClick={() => setViewMode('grid')} className={`px-3 py-1 border-2 border-black font-mono text-xs font-bold flex items-center gap-2 transition-colors ${viewMode === 'grid' ? 'bg-black text-white shadow-hard' : 'bg-white text-black hover:bg-gray-100'}`}><Table size={14}/> GRID</button>
              </div>
              
              {isFetchingArtifact && <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/50 backdrop-blur-sm"><Loader2 className="animate-spin text-bauhaus-blue" size={32} /></div>}
              
              <div className="flex-grow relative overflow-hidden">
                 {viewMode === 'graph' && <KnowledgeGraph onNodeSelect={onNodeSelect} refreshTrigger={graphRefresh} />}
                 {viewMode === 'grid' && (
                   <div className="w-full h-full overflow-y-auto bg-white">
                      <table className="w-full text-left font-mono text-sm border-collapse">
                         <thead className="sticky top-0 bg-bauhaus-yellow shadow-sm border-b-4 border-black z-10">
                            <tr>
                               <th className="p-3 font-bold border-r-2 border-black w-1/3">TITLE</th>
                               <th className="p-3 font-bold border-r-2 border-black w-32">TYPE</th>
                               <th className="p-3 font-bold border-r-2 border-black w-48">DOSSIER</th>
                               <th className="p-3 font-bold">TAGS</th>
                            </tr>
                         </thead>
                         <tbody>
                            {gridData.map(item => (
                               <tr key={item.id} onClick={() => onNodeSelect(item.id)} className={`border-b-2 border-gray-200 cursor-pointer transition-colors group hover:bg-black hover:text-white`}>
                                  <td className="p-3 border-r-2 border-gray-100 font-bold truncate max-w-[200px]">{item.title}</td>
                                  <td className="p-3 border-r-2 border-gray-100 uppercase text-xs font-black">{item.media_type}</td>
                                  <td className="p-3 border-r-2 border-gray-100 text-xs truncate max-w-[150px] font-bold text-bauhaus-red group-hover:text-bauhaus-yellow">{item.dossier || '--'}</td>
                                  <td className="p-3 border-r-2 border-gray-100 truncate max-w-[200px]">{item.tags?.map((t: string) => <span key={t} className="mr-1 opacity-80">#{t}</span>)}</td>
                               </tr>
                            ))}
                         </tbody>
                      </table>
                   </div>
                 )}
              </div>
           </div>
        </div>
      </section>
    </main>
  );
}