import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  X, Moon, CheckCircle2, XCircle, Loader2, ExternalLink, LogOut, Settings2,
  Sun, MessageSquare, Mic, Volume2, Info, UserRound, Github, Instagram, Trash2,
} from 'lucide-react';
import { checkHealth } from '../services/api';
import { checkSpeechServices } from '../services/speechService';
import { SPEED_OPTIONS } from '../utils/constants';

const TABS = [
  { name: 'Appearance', Icon: Sun },
  { name: 'Chat history', Icon: MessageSquare },
  { name: 'Speech-to-text', Icon: Mic },
  { name: 'Text-to-speech', Icon: Volume2 },
  { name: 'Account', Icon: UserRound },
  { name: 'About', Icon: Info },
];

function Toggle({ id, label, hint, checked, onChange, disabled }) {
  return (
    <div className="setting-row">
      <div><label htmlFor={id}>{label}</label>{hint && <p className="muted small">{hint}</p>}</div>
      <input id={id} type="checkbox" role="switch" className="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </div>
  );
}

function ThemePicker({ value, onChange }) {
  return (
    <div className="seg" role="radiogroup" aria-label="Theme">
      <button type="button" role="radio" aria-checked={value === 'dark'} className={value === 'dark' ? 'on' : ''} onClick={() => onChange('dark')}>
        <Moon size={16} aria-hidden="true" /> Dark
      </button>
    </div>
  );
}

function Status({ ok, pending }) {
  if (pending) return <span className="act-status pending"><Loader2 size={14} className="spin" /> Checking</span>;
  return ok
    ? <span className="act-status completed"><CheckCircle2 size={14} /> Available</span>
    : <span className="act-status failed"><XCircle size={14} /> Unavailable</span>;
}

export default function SettingsModal({ settings, onChange, profileName, username, displayName, onDisplayNameChange, voices, onRetryVoices, storageError, onClearHistory, onClose, onLogout }) {
  const [tab, setTab] = useState('Appearance');
  const [voiceFilter, setVoiceFilter] = useState('');
  const [tech, setTech] = useState({ pending: true, api: false, stt: false, tts: false });
  const [mic, setMic] = useState('unknown');

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const runChecks = useCallback(async () => {
    setTech((t) => ({ ...t, pending: true }));
    const [h, s] = await Promise.all([checkHealth(), checkSpeechServices()]);
    setTech({ pending: false, api: h.ok, ...s });
  }, []);

  useEffect(() => { if (tab === 'Account') runChecks(); }, [tab, runChecks]);

  useEffect(() => {
    if (tab !== 'Speech-to-text' || !navigator.permissions?.query) return undefined;
    let status;
    navigator.permissions.query({ name: 'microphone' }).then((p) => {
      status = p; setMic(p.state); p.onchange = () => setMic(p.state);
    }).catch(() => setMic('unknown'));
    return () => { if (status) status.onchange = null; };
  }, [tab]);

  const filteredVoices = useMemo(() => {
    const q = voiceFilter.trim().toLowerCase();
    const list = q ? voices.list.filter((v) => v.id.toLowerCase().includes(q)) : voices.list;
    return list.some((v) => v.id === settings.voice) || !voices.list.length
      ? list
      : [voices.list.find((v) => v.id === settings.voice) || { id: settings.voice, gender: '' }, ...list];
  }, [voices.list, voiceFilter, settings.voice]);

  const micSupported = !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
  const activeTabId = `settings-tab-${tab.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

  return (
    <div className="modal-backdrop settings-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal settings" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="settings-head">
          <div className="settings-title-wrap">
            <span className="settings-mark"><Settings2 size={19} aria-hidden="true" /></span>
            <div>
              <h2 id="settings-title">Settings</h2>
              <p>Make Aether AI feel like your workspace.</p>
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close settings"><X size={20} /></button>
        </div>
        <div className="settings-layout">
          <nav className="tabs" role="tablist" aria-label="Settings sections">
            {[
              { label: 'Preferences', items: TABS.slice(0, 4) },
              { label: 'More', items: TABS.slice(4) },
            ].map((group) => (
              <div className="settings-tab-group" key={group.label}>
                <span className="settings-nav-label">{group.label}</span>
                {group.items.map(({ name, Icon }) => {
                  const id = `settings-tab-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
                  return (
                    <button
                      key={name}
                      id={id}
                      type="button"
                      role="tab"
                      aria-selected={tab === name}
                      aria-controls="settings-panel"
                      className={tab === name ? 'on' : ''}
                      onClick={() => setTab(name)}
                    >
                      <Icon size={17} aria-hidden="true" />
                      <span>{name}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
          <div className="settings-panel" id="settings-panel" role="tabpanel" aria-labelledby={activeTabId}>
            {tab === 'Appearance' && (
              <section className="settings-section settings-appearance">
                <div>
                  <h3>Appearance</h3>
                  <p className="muted small">A focused, dark workspace with fewer distractions.</p>
                </div>
                <div className="appearance-card">
                  <div className="appearance-preview" aria-hidden="true">
                    <span /><span /><span />
                    <i /><i />
                  </div>
                  <div className="appearance-card-copy">
                    <strong>Dark appearance</strong>
                    <p className="muted small">Deep black canvas with clear, comfortable text.</p>
                  </div>
                  <ThemePicker value={settings.theme} onChange={(v) => onChange({ theme: v })} />
                </div>
              </section>
            )}
            {tab === 'Speech-to-text' && (
              <section className="settings-section">
                <div>
                  <h3>Speech-to-text</h3>
                  <p className="muted small">Voice transcripts are added to the message box for review. They are never sent automatically.</p>
                </div>
                <Toggle id="s-translate" label="Translate non-English speech to English" hint="When enabled, speech in another language is translated to English. English speech stays unlabeled." checked={settings.translateSpeech} onChange={(v) => onChange({ translateSpeech: v })} />
                <div className="setting-row">
                  <div><span className="label">Microphone</span><p className="muted small">{!micSupported ? 'Recording is not supported in this browser.' : mic === 'granted' ? 'Permission granted.' : mic === 'denied' ? 'Permission denied. Allow access in your browser settings.' : mic === 'prompt' ? 'Your browser will ask for permission when you start recording.' : 'Recording is supported. Permission status is unknown.'}</p></div>
                </div>
              </section>
            )}
            {tab === 'Text-to-speech' && (
              <section className="settings-section settings-speech">
                <div>
                  <h3>Text-to-speech</h3>
                  <p className="muted small">Choose how written answers are read aloud.</p>
                </div>
                <div className="settings-tts-grid">
                  <div className="setting-col tts-voice">
                    <label htmlFor="s-voice-filter">Read-aloud voice</label>
                    {voices.loading && <p className="muted small"><Loader2 size={14} className="spin" /> Loading voices from the backend…</p>}
                    {voices.error && <p className="error-text" role="alert">{voices.error} <button className="link-btn" onClick={onRetryVoices}>Retry</button></p>}
                    <input id="s-voice-filter" className="field" placeholder="Filter voices (e.g. en-US, Jenny)" value={voiceFilter} onChange={(e) => setVoiceFilter(e.target.value)} disabled={!voices.list.length} />
                    <select className="field" aria-label="Voice" value={settings.voice} onChange={(e) => onChange({ voice: e.target.value })}>
                      {filteredVoices.length === 0 && <option value={settings.voice}>{settings.voice}</option>}
                      {filteredVoices.map((v) => <option key={v.id} value={v.id}>{v.id}{v.gender ? ` (${v.gender})` : ''}</option>)}
                    </select>
                    {!voices.list.length && !voices.loading && <p className="muted small">Voice list unavailable. Only the backend's default voice is offered.</p>}
                  </div>
                  <div className="setting-col">
                    <label htmlFor="s-speed">Speech speed</label>
                    <select id="s-speed" className="field" value={settings.speed} onChange={(e) => onChange({ speed: Number(e.target.value) })}>
                      {SPEED_OPTIONS.map((s) => <option key={s} value={s}>{s}x</option>)}
                    </select>
                  </div>
                  <div className="setting-col">
                    <label htmlFor="s-volume">Speech volume <output htmlFor="s-volume">{Math.round((settings.volume ?? 1) * 100)}%</output></label>
                    <input id="s-volume" className="range-field" type="range" min="0" max="2" step="0.1" value={settings.volume ?? 1} onChange={(e) => onChange({ volume: Number(e.target.value) })} />
                    <p className="muted small">100% is the default. Adjust from silent to 200%.</p>
                  </div>
                </div>
                <Toggle id="s-auto" label="Read answers aloud automatically" checked={settings.autoRead} onChange={(v) => onChange({ autoRead: v })} />
              </section>
            )}
            {tab === 'Chat history' && (
              <section className="settings-section settings-history">
                <div>
                  <h3>Chat history</h3>
                  <p className="muted small">Conversations are kept in this browser. IP addresses are not used to identify or separate people.</p>
                </div>
                <Toggle id="s-enter" label="Enter to send" hint={settings.enterToSend ? 'Shift+Enter inserts a new line.' : 'Ctrl/Cmd+Enter sends; Enter inserts a new line.'} checked={settings.enterToSend} onChange={(v) => onChange({ enterToSend: v })} />
                {storageError && <p className="error-text" role="alert">{storageError}</p>}
                <Toggle id="s-save" label="Save conversations locally" hint="Stored in this browser only. Turning this off keeps chats for this session." checked={settings.saveLocally} onChange={(v) => onChange({ saveLocally: v })} />
                <Toggle id="s-confirm" label="Confirm before deleting a conversation" checked={settings.confirmDelete} onChange={(v) => onChange({ confirmDelete: v })} />
                <div className="setting-row">
                  <div><span className="label">Clear conversation history</span><p className="muted small">Removes every saved conversation from this device.</p></div>
                  <button className="btn btn-danger" onClick={onClearHistory}><Trash2 size={16} aria-hidden="true" /> Clear history</button>
                </div>
              </section>
            )}
            {tab === 'About' && (
              <section className="settings-section about-section">
                <div>
                  <h3>About Aether AI</h3>
                  <p className="muted small">A multi-agent assistant built by Junaid, an AI/ML practitioner and builder of AI tools.</p>
                </div>
                <div>
                  <h4>What it can do</h4>
                  <p>Aether AI can answer general questions, research the web, find images, summarize recent news, check weather, perform calculations, and answer questions grounded in your uploaded PDFs. It also supports speech-to-text and read-aloud responses.</p>
                </div>
                <div>
                  <h4>How it works</h4>
                  <p>A request is first routed by Laya, then a supervisor delegates it to specialist agents. Agents call focused tools when needed, and the frontend streams the response while showing activity.</p>
                  <p className="muted small">The stack uses a React frontend, FastAPI backend, LangGraph supervisor/agents, and a Pinecone-backed retrieval pipeline for PDF knowledge.</p>
                </div>
                <div>
                  <h4>Connect</h4>
                  <p>Follow the work and explore what’s being built.</p>
                  <div className="settings-contacts">
                    <a className="settings-contact" href="https://github.com/junaidariie" target="_blank" rel="noopener noreferrer">
                      <span className="settings-contact-icon"><Github size={19} aria-hidden="true" /></span>
                      <span className="settings-contact-copy"><strong>GitHub</strong><small>github.com/junaidariie</small></span>
                      <ExternalLink size={16} aria-hidden="true" />
                    </a>
                    <a className="settings-contact" href="https://www.instagram.com/junaidariie/" target="_blank" rel="noopener noreferrer">
                      <span className="settings-contact-icon"><Instagram size={19} aria-hidden="true" /></span>
                      <span className="settings-contact-copy"><strong>Instagram</strong><small>instagram.com/junaidariie</small></span>
                      <ExternalLink size={16} aria-hidden="true" />
                    </a>
                  </div>
                </div>
              </section>
            )}
            {tab === 'Account' && (
              <section className="settings-section">
                <div>
                  <h3>Account</h3>
                  <p className="muted small">Personalize your workspace and manage your session.</p>
                </div>
                <div className="account-identity"><span className="account-avatar">{profileName.charAt(0).toUpperCase()}</span><div><strong>{profileName}</strong><span>@{username}</span></div></div>
                <div className="settings-status-grid" aria-label="Service availability">
                  <div><span>API</span><Status ok={tech.api} pending={tech.pending} /></div>
                  <div><span>Speech recognition</span><Status ok={tech.stt} pending={tech.pending} /></div>
                  <div><span>Text-to-speech</span><Status ok={tech.tts} pending={tech.pending} /></div>
                </div>
                <div className="setting-col">
                  <label htmlFor="s-display-name">Display name</label>
                  <input id="s-display-name" className="field" type="text" maxLength={40} autoComplete="nickname" placeholder={username} value={displayName} onChange={(e) => onDisplayNameChange(e.target.value)} />
                  <p className="muted small">Used in greetings and as your chat name. Leave blank to use your username.</p>
                </div>
                <div className="account-signout"><div><strong>Sign out of Aether AI</strong><p className="muted small">Your conversations remain on this device for your next sign-in.</p></div><button className="btn account-signout-button" onClick={() => { onClose(); onLogout(); }}><LogOut size={16} /> Sign out</button></div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
