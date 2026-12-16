import { useState } from 'react';
import { Copy, Check, RefreshCw, ListChecks, Cpu } from 'lucide-react';
import AudioControls from './AudioControls';
import SourceCards from './SourceCards';

const displayModel = (model) => model
  ?.replace('groq:openai/gpt-oss-20b', 'GPT-OSS 20B')
  ?.replace('groq:openai/gpt-oss-120b', 'GPT-OSS 120B')
  ?.replace('xkiro:meta/muse-ember-1.1:free', 'Muse Ember 1.1 (Free)')
  ?.replace('xkiro:qwen/qwen3.8-max:free', 'Qwen3.8 Max (Free)') || model;

export default function MessageActions({ message, tts, canRegenerate, onRegenerate, onSpeak, showProgress, onToggleProgress, timeline }) {
  const [copied, setCopied] = useState(false);
  const [showModelReason, setShowModelReason] = useState(false);
  const hasText = !!message.content;
  const routing = message.activity?.routing;
  const model = routing?.model;
  const modelName = displayModel(model);
  const task = routing?.task;
  const reason = routing?.reason || (task
    ? `Classified as a ${task} request and selected from the available model pool.`
    : 'Selected automatically for this request.');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch { /* clipboard unavailable */ }
  };

  return (
    <div className="message-actions" role="group" aria-label="Response actions">
      {hasText && (
        <button className="action-btn" onClick={copy} aria-label="Copy response" title="Copy response">
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </button>
      )}
      {canRegenerate && (
        <button className="action-btn" onClick={onRegenerate} aria-label="Regenerate response" title="Regenerate response"><RefreshCw size={16} /></button>
      )}
      {message.activity && (
        <button className={`action-btn progress-toggle ${showProgress ? 'active' : ''}`} onClick={onToggleProgress} aria-expanded={showProgress} aria-label={showProgress ? 'Hide progress' : 'Show progress'} title={showProgress ? 'Hide progress' : 'Show progress'}>
          <ListChecks size={16} />
        </button>
      )}
      {model && (
        <span className="model-selector">
          <button
            type="button"
            className="model-label"
            onClick={() => setShowModelReason((visible) => !visible)}
            aria-expanded={showModelReason}
            aria-label={`Model used: ${model}. Show selection details.`}
            title={modelName}
          >
            <Cpu size={14} aria-hidden="true" />
            <span>{modelName}</span>
          </button>
          {showModelReason && (
            <span className="model-reason" role="note">
              <strong>{modelName}</strong>
              {task && <span>Request type: {task}</span>}
              <span>{reason}</span>
            </span>
          )}
        </span>
      )}
      {hasText && <AudioControls messageId={message.id} tts={tts} onSpeak={onSpeak} />}
      {timeline && <SourceCards timeline={timeline} />}
    </div>
  );
}
