export async function parseUrl(url: string): Promise<{ title: string, content: string }> {
  try {
    let cleanUrl = url.trim(); 
    
    if (!cleanUrl.startsWith('http')) {
      cleanUrl = `https://${cleanUrl}`;
    }

    // --- THE TWITTER/X BYPASS ---
    if (cleanUrl.includes('x.com') || cleanUrl.includes('twitter.com')) {
      
      // 🟢 NEW: Explicitly catch X Articles and reject them gracefully
      if (cleanUrl.includes('/article/')) {
        throw new Error("X_ARTICLE_BLOCKED");
      }

      cleanUrl = cleanUrl.split('?')[0]; 
      const urlObj = new URL(cleanUrl);
      urlObj.hostname = 'api.vxtwitter.com';
      const apiUrl = urlObj.toString();
      
      const res = await fetch(apiUrl);
      if (!res.ok) throw new Error(`Failed to fetch Tweet. Status: ${res.status}`);
      const data = await res.json();
      
      return {
        title: `Tweet: ${data.user_name}`,
        content: `### 🐦 X/Twitter Post\n**Author:** ${data.user_name} (@${data.user_screen_name})\n**Date:** ${new Date(data.date_epoch * 1000).toLocaleString()}\n\n---\n\n${data.text}\n\n[Original Link](${cleanUrl})`
      };
    }

    // --- THE STANDARD WEB PARSER (Using Jina Reader) ---
    const res = await fetch(`https://r.jina.ai/${cleanUrl}`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' }
    });
    
    if (!res.ok) throw new Error(`Failed to scrape website. Status: ${res.status}`);
    
    const jsonResponse = await res.json();
    const articleData = jsonResponse.data || jsonResponse;
    const scrapedTitle = articleData.title || new URL(cleanUrl).hostname.replace('www.', '') + ' Article';
    const scrapedContent = articleData.content || articleData.text || '';

    if (!scrapedContent || scrapedContent.length < 50) {
       throw new Error("Jina returned empty content. The site might have strict anti-bot protection.");
    }

    return { 
      title: scrapedTitle.slice(0, 50), 
      content: `${scrapedContent}\n\n---\n*Source: ${cleanUrl}*` 
    };

  } catch (error) {
    console.error("URL Parsing Error:", error);
    throw error;
  }
}