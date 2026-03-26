# Project Context: InfoOS (Personal Knowledge Lab)

## 1. Vision & Core Philosophy
* **The Goal:** A sovereign, AI-enabled repository to gather inputs (text, video, voice) and actively refine them into personal knowledge.
* **The Differentiator:** Strict separation of "Source Material" (External) vs. "Synthesized Thoughts" (Internal). We track how consumption shapes user thinking.
* **The Vibe:** "Bauhaus Minimalist." Functional, geometric, high-contrast, distinct. No clutter.

## 2. Tech Stack
* **Frontend:** React (Vite) + TypeScript
* **Styling:** Tailwind CSS + Shadcn UI (customized for sharp/Bauhaus look)
* **Backend/Database:** Supabase (PostgreSQL for data, Storage for media, Pgvector for semantic search)
* **AI Engine:** Google Gemini 1.5 Pro (via Google AI Studio API)
    * *Capabilities:* Multimodal analysis (Video/Audio/Image), Grounding (Web Search), Long-context retrieval.

## 3. Data Architecture (Mental Model)
We treat data as two distinct streams that can interact:
* **Artifacts (Sources):** Immutable inputs.
    * *Types:* Tweet, Article, Video, Voice Memo, Image.
    * *Metadata:* Source URL, Author, Date, Raw Content/Transcript.
* **Nodes (Thoughts):** Mutable user outputs.
    * *Types:* Note, Synthesis, Rebuttal, Hypothesis.
    * *Relation:* Can be standalone OR linked to an Artifact (Parent-Child relationship).

## 4. Core Features (MVP)
1.  **Universal Input:** A "Drop Zone" dashboard to paste URLs, upload files, or type notes.
2.  **The Lab (Dashboard):** A split-view or grid view showing Artifacts alongside AI-generated summaries and User Thoughts.
3.  **Active Query:** A chat interface where the user can ask questions like "Based on the videos I uploaded about macroeconomics, what is the counter-argument to X?" (Uses Vector Search + Gemini).

## 5. Design Tokens (The Bauhaus Theme)
* **Typography:** Sans-serif, monospaced headers for data.
* **Shapes:** Zero border-radius (`rounded-none`). Sharp edges.
* **Colors:** High contrast. Black/White primary. One accent color (e.g., International Orange or Signal Blue) for "Active" states.
* **Layout:** Grid-based. Information density is high but organized.

## 6. Development Rules
* **Linting:** Strict TypeScript. No `any` types.
* **Components:** Small, atomic components.
* **State:** Use TanStack Query for server state (Supabase) and React Context for complex UI state.