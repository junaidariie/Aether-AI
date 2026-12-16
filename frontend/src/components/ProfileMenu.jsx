import { useEffect, useRef } from 'react';
import { Settings, Trash2, LogOut } from 'lucide-react';

export default function ProfileMenu({ name, onSettings, onClearHistory, onResetProfile, onClose }) {
  const ref = useRef(null);

  useEffect(() => {
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [onClose]);

  return (
    <div className="popover profile-menu" ref={ref} role="menu" aria-label="Profile menu">
      <div className="profile-menu-name">{name || 'Guest'}</div>
      <button role="menuitem" className="menu-item" onClick={() => { onClose(); onSettings(); }}><Settings size={16} /> Settings</button>
      <button role="menuitem" className="menu-item" onClick={() => { onClose(); onClearHistory(); }}><Trash2 size={16} /> Clear history</button>
      <button role="menuitem" className="menu-item danger" onClick={() => { onClose(); onResetProfile(); }}><LogOut size={16} /> Sign out</button>
    </div>
  );
}
