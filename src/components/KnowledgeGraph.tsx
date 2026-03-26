import { useEffect, useState, useRef } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import { supabase } from '../lib/supabase';

// --- TYPESCRIPT INTERFACES ---
interface GraphProps {
  onNodeSelect?: (id: string) => void;
  refreshTrigger?: number; // NEW: Tells the graph to reload
}

interface GraphNode {
  id: string;
  name: string;
  group: string;
  val: number;
}

interface GraphLink {
  source: string;
  target: string;
  color: string;
}

interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

export function KnowledgeGraph({ onNodeSelect, refreshTrigger = 0 }: GraphProps) {
  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], links: [] });
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 });

  // Whenever refreshTrigger changes, it re-runs this effect
  useEffect(() => {
    fetchGraphData();

    function handleResize() {
        if (containerRef.current) {
            setDimensions({
                width: containerRef.current.offsetWidth,
                height: containerRef.current.offsetHeight
            });
        }
    }
    
    window.addEventListener('resize', handleResize);
    setTimeout(handleResize, 100);

    return () => window.removeEventListener('resize', handleResize);
  }, [refreshTrigger]);

  const fetchGraphData = async () => {
    const { data: artifacts } = await supabase
      .from('artifacts')
      .select('id, title, tags, media_type');

    if (!artifacts) return;

    const nodes: GraphNode[] = artifacts.map((art: any) => ({
      id: art.id,
      name: art.title || "Untitled",
      group: art.media_type || 'text',
      val: 5 
    }));

    const links: GraphLink[] = [];
    
    for (let i = 0; i < artifacts.length; i++) {
      for (let j = i + 1; j < artifacts.length; j++) {
        const artA = artifacts[i];
        const artB = artifacts[j];

        const tagsA = artA.tags || [];
        const tagsB = artB.tags || [];
        
        const sharedTags = tagsA.filter((t: string) => tagsB.includes(t));
        
        if (sharedTags.length > 0) {
          links.push({
            source: artA.id,
            target: artB.id,
            color: '#000000'
          });
        }
      }
    }

    setGraphData({ nodes, links });
  };

  return (
    <div ref={containerRef} className="w-full h-full bg-white relative overflow-hidden">
      <ForceGraph2D
        width={dimensions.width} 
        height={dimensions.height}
        graphData={graphData}
        
        nodeLabel="name"
        nodeColor={(node: any) => {
           if (node.group === 'image') return '#E93F33'; 
           if (node.group === 'application') return '#FCDD09'; 
           return '#0051BA'; 
        }}
        nodeRelSize={6}
        linkColor={() => '#000000'} 
        linkWidth={1.5}
        backgroundColor="#ffffff" 
        
        onNodeClick={(node: any) => {
          if (onNodeSelect) onNodeSelect(node.id);
        }}
        
        d3VelocityDecay={0.2} 
        d3AlphaDecay={0.02}
        cooldownTicks={100}
      />
      
      <div className="absolute bottom-4 left-4 font-mono text-xs text-gray-400 bg-white border border-black px-2 py-1 z-10 pointer-events-none">
         NODES: {graphData.nodes.length} | LINKS: {graphData.links.length}
      </div>
    </div>
  );
}