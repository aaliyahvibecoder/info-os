import { GoogleGenerativeAI } from "@google/generative-ai";
import { supabase } from "./supabase";

const keysString = import.meta.env.VITE_GEMINI_API_KEYS || import.meta.env.VITE_GEMINI_API_KEY;
const apiKeys = keysString ? keysString.split(',').map((k: string) => k.trim()) : [];
if (apiKeys.length === 0) console.error("CRITICAL: Gemini API Keys are missing.");

let currentKeyIndex = 0;

function getActiveAI() {
  if (currentKeyIndex >= apiKeys.length) currentKeyIndex = 0; 
  return new GoogleGenerativeAI(apiKeys[currentKeyIndex]);
}

// 🟢 NEW: We added "export" to this function so App.tsx can use it for Briefings
export async function generateWithFallback(systemPrompt: string) {
  const modelQueue = ["gemini-2.5-flash", "gemini-2.5-flash-lite"];
  let lastError = null;

  while (currentKeyIndex < apiKeys.length) {
    const genAI = getActiveAI();
    for (const modelName of modelQueue) {
      try {
        console.log(`🧠 Generating with ${modelName} (Key ${currentKeyIndex + 1}/${apiKeys.length})...`);
        const model = genAI.getGenerativeModel({ model: modelName });
        const result = await model.generateContent(systemPrompt);
        const response = await result.response;
        if (!response.text()) throw new Error("Empty response");
        return response.text(); 
      } catch (err: any) {
        lastError = err;
        const errorMsg = err.message?.toLowerCase() || "";
        if (errorMsg.includes("429") || errorMsg.includes("quota") || errorMsg.includes("rate limit")) {
          console.warn(`⚠️ API Key hit a limit. Cascading down the waterfall...`);
          break; 
        }
      }
    }
    const isQuotaError = lastError?.message?.toLowerCase().match(/(429|quota|rate limit|exhausted)/);
    if (isQuotaError) currentKeyIndex++; 
    else throw lastError; 
  }
  currentKeyIndex = 0; 
  throw lastError || new Error("SYSTEM OVERLOAD.");
}

async function extractKeywords(userQuery: string): Promise<string> {
  try {
    const genAI = getActiveAI(); 
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash-lite" }); 
    const prompt = `You are a database routing AI. 
    Analyze this user query: "${userQuery}"
    1. If asking for a general summary of everything, output EXACTLY: __FETCH_ALL__
    2. Otherwise, extract the single most important specific noun or name to search for. 
    Output ONLY the exact string or keyword, nothing else.`;
    
    const result = await model.generateContent(prompt);
    return result.response.text().trim().replace(/"/g, '');
  } catch (e) { return userQuery; }
}

export async function chatWithBrain(query: string) {
  try {
    const searchParam = await extractKeywords(query);
    let matchedArtifacts = [];

    if (searchParam === '__FETCH_ALL__') {
       const { data, error } = await supabase.from('artifacts').select('title, content').order('created_at', { ascending: false }).limit(10); 
       if (error) throw error;
       matchedArtifacts = data || [];
    } else {
       const { data, error } = await supabase.from('artifacts').select('title, content').or(`title.ilike.%${searchParam}%,content.ilike.%${searchParam}%,tags.cs.{${searchParam}}`).limit(5);
       if (error) throw error;
       matchedArtifacts = data || [];
    }

    const context = matchedArtifacts?.map((doc: any) => `[Title: ${doc.title}]\nContent: ${doc.content}`).join("\n\n---\n\n") || "";
    const systemPrompt = `You are InfoOS, an advanced intelligence analyst.
    Your task is to answer the user's question by CROSS-REFERENCING their personal database with your own broad world knowledge and web research.
    
    RULES:
    1. Read the "CONTEXT FROM DATABASE" below.
    2. Synthesize this context with your external knowledge to elaborate, fact-check, or significantly expand on the topic.
    3. You MUST clearly distinguish between the user's data and external data. Use phrasing like "According to your notes..." and "External context/research adds that...".
    4. If the database context is empty, state that the database has no records, and answer entirely based on your external research.
    
    USER QUESTION: ${query}
    
    CONTEXT FROM DATABASE:
    ${context.length > 0 ? context : "[DATABASE RETURNED 0 MATCHES. RELY ENTIRELY ON EXTERNAL RESEARCH.]"}`;

    return await generateWithFallback(systemPrompt);
  } catch (err) { return "SYSTEM ERROR: Neural link broken."; }
}

export async function embedText(_text: string) { return []; }

// --- 5. DOSSIER CHAT (Scoped RAG) ---
export async function chatWithDossier(query: string, dossierName: string) {
  try {
    // Query the specific dossier column
    const { data, error } = await supabase
      .from('artifacts')
      .select('title, content, media_type')
      .eq('dossier', dossierName)
      .limit(10); 
      
    if (error) throw error;
    const matchedArtifacts = data || [];

    const context = matchedArtifacts.map((doc: any) => 
      `[Title: ${doc.title} | Type: ${doc.media_type}]\nContent: ${doc.content}`
    ).join("\n\n---\n\n") || "";

    const systemPrompt = `You are InfoOS. The user is currently inside their "${dossierName.toUpperCase()}" Dossier.
    Answer their question based PRIMARILY on the database context provided below. 
    You may supplement with your own knowledge, but clearly state what comes from the user's files vs the outside world.
    
    USER QUESTION: ${query}
    
    DOSSIER CONTEXT:
    ${context.length > 0 ? context : "No documents found in this folder."}`;

    return await generateWithFallback(systemPrompt);

  } catch (err) {
    console.error("Dossier Chat Failed:", err);
    return "SYSTEM ERROR: Neural link broken."; 
  }
}