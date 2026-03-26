import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import TurndownService from 'turndown';

// 🟢 FIX: Use dynamic versioning so the API and Worker ALWAYS match perfectly
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

export async function parseFile(file: File): Promise<string> {
  const fileType = file.type;
  const fileName = file.name.toLowerCase();

  try {
    // 1. Handle Word Documents (.docx)
    if (fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      console.log("📄 Reading Word Doc...");
      const arrayBuffer = await file.arrayBuffer();
      const result = await mammoth.extractRawText({ arrayBuffer });
      return result.value; 
    }
    
    // 2. Handle PDFs (.pdf)
    if (fileType === 'application/pdf') {
      console.log(`📄 Reading PDF using PDF.js version: ${pdfjsLib.version}...`);
      const arrayBuffer = await file.arrayBuffer();
      
      // Initialize the PDF document
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      console.log(`✅ PDF Loaded. Total pages: ${pdf.numPages}`);
      
      let fullText = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        // Extract the text strings and join them
        const pageText = textContent.items.map((item: any) => item.str).join(' ');
        fullText += `[Page ${i}]\n${pageText}\n\n`;
      }
      return fullText;
    }

    // 3. Handle Saved Webpages (.html)
    if (fileType === 'text/html' || fileName.endsWith('.html')) {
      console.log("🌐 Parsing HTML Webpage...");
      const htmlText = await file.text();
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlText, 'text/html');

      const junkSelectors = ['script', 'style', 'noscript', 'nav', 'footer', 'header', 'iframe', 'svg', '.ad', '.sidebar'];
      junkSelectors.forEach(selector => {
        doc.querySelectorAll(selector).forEach(el => el.remove());
      });

      const articleNode = doc.querySelector('article') || doc.querySelector('main') || doc.body;
      const turndownService = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced' });
      return turndownService.turndown(articleNode.innerHTML);
    }

    // 4. Handle Plain Text (.txt, .md, .csv)
    if (fileType.startsWith('text/')) {
       console.log("📝 Reading Plain Text...");
       return await file.text();
    }

    console.warn("⚠️ Unsupported file type:", fileType);
    return ""; 

  } catch (error: any) {
    console.error("❌ File Parsing Failed:", error);
    alert(`Failed to extract text from file: ${error.message}`);
    throw new Error("Could not read file contents.");
  }
}