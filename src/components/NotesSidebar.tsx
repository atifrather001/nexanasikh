import React, { useMemo, useState } from 'react';
import type { Note } from '../types';
import { computeStatistics } from '../lib/stats';
import { Plus, Trash2, Search, FileText } from 'lucide-react';

interface NotesSidebarProps {
  visible: boolean;
  notes: Note[];
  activeId: string | null;
  onOpenNote: (note: Note) => void;
  onCreateNote: () => void;
  onDeleteNote: (id: string) => void;
}

function NotesSidebar({
  visible,
  notes,
  activeId,
  onOpenNote,
  onCreateNote,
  onDeleteNote,
}: NotesSidebarProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'active' | 'trash'>('active');

  const visibleNotes = useMemo(() => {
    const isDeleted = (n: Note) => n.deleted === true;
    let list = notes.filter((n) => (filter === 'trash' ? isDeleted(n) : !isDeleted(n)));
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (n) =>
          (n.title || '').toLowerCase().includes(q) ||
          (n.content || '').toLowerCase().includes(q),
      );
    }
    return [...list].sort((a, b) => {
      if (a.id === activeId) return -1;
      if (b.id === activeId) return 1;
      return (b.updated || '').localeCompare(a.updated || '');
    });
  }, [notes, query, filter, activeId]);

  if (!visible) return null;

  const handleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (window.confirm('Delete this note? It will move to the trash.')) {
      onDeleteNote(id);
    }
  };

  return (
    <aside className="sidebar notes-sidebar">
      <div className="sidebar-header">
        <span className="sidebar-title">Notes</span>
        <button
          className="icon-btn primary"
          title="New note"
          onClick={onCreateNote}
          aria-label="New note"
          style={{ width: 28, height: 28, borderRadius: 8 }}
        >
          <Plus size={15} strokeWidth={2} />
        </button>
      </div>
      <div className="sidebar-body">
        <div className="search-box">
          <Search size={13} strokeWidth={1.7} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes…"
            spellCheck={false}
          />
        </div>
        <div style={{ display: 'flex', gap: 6, margin: '2px 0 8px' }}>
          <button
            className="dir-btn"
            data-active={filter === 'active'}
            onClick={() => setFilter('active')}
          >
            Notes
          </button>
          <button
            className="dir-btn"
            data-active={filter === 'trash'}
            onClick={() => setFilter('trash')}
          >
            Trash
          </button>
        </div>
        {visibleNotes.length === 0 ? (
          <div className="empty-state">
            {filter === 'trash' ? 'Trash is empty.' : 'No notes yet.\nCreate one to start writing.'}
          </div>
        ) : (
          <ul className="notes-list">
            {visibleNotes.map((note) => {
              const stats = computeStatistics(note.content || '');
              return (
                <li key={note.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    className={`note-item ${note.id === activeId ? 'selected' : ''}`}
                    onClick={() => onOpenNote(note)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') onOpenNote(note);
                    }}
                  >
                    <FileText size={13} style={{ flex: '0 0 auto', opacity: 0.55 }} />
                    <div className="note-item-main">
                      <div className="note-item-title">
                        {note.title?.trim() || 'Untitled'}
                      </div>
                      <div className="note-item-sub">
                        {stats.words} {stats.words === 1 ? 'word' : 'words'}
                        {note.updated ? ` · ${new Date(note.updated).toLocaleDateString()}` : ''}
                      </div>
                    </div>
                    <button
                      className="icon-btn note-delete"
                      title="Delete note"
                      aria-label="Delete note"
                      onClick={(e) => handleDelete(e, note.id)}
                    >
                      <Trash2 size={13} strokeWidth={1.6} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}

export default NotesSidebar;
