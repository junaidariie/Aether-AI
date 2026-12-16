import { FileText, Globe, Lightbulb, PenLine } from 'lucide-react';

export default function WelcomeScreen({ name, onPrompt }) {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="welcome">
      <div className="welcome-center">
        <h1 className="welcome-greeting">{greeting}, {name?.trim() || 'there'}</h1>
        <p className="welcome-sub">What can I help with?</p>
        <div className="starter-grid" aria-label="Conversation starters">
          {[
            [Globe, 'Explore a topic', 'Help me research a topic. Ask me what I want to explore.'],
            [FileText, 'Understand a document', 'Summarize the key ideas in my uploaded documents.'],
            [PenLine, 'Find the right words', 'Help me write something. Ask me about the audience and tone.'],
            [Lightbulb, 'Think it through', 'Help me think through a decision. Ask me what I am considering.'],
          ].map(([Icon, label, prompt]) => <button className="starter" key={label} onClick={() => onPrompt(prompt)}><Icon size={17} aria-hidden="true" /><span>{label}</span></button>)}
        </div>
      </div>
    </div>
  );
}
