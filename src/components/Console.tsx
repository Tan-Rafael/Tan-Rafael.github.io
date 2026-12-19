import { useEffect, useMemo, useRef, useState } from 'react';
import { matchCommands, parseCommand, type Action, type CommandItem } from '../lib/commands';
import { useBackdropClose } from '../lib/useBackdropClose';
import { useSettings } from '../state/settings';
import type { Key } from '../i18n';

interface Props {
  open: boolean;
  onClose: () => void;
  items: readonly CommandItem[];
  onRun: (a: Action) => void;
}

const GROUP_KEY: Record<CommandItem['group'], Key> = { go: 'console.group.go', view: 'console.group.view', do: 'console.group.do' };

export function Console({ open, onClose, items, onRun }: Props) {
  const { tr } = useSettings();
  const dlg = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  useBackdropClose(dlg, onClose);

  const list = useMemo<CommandItem[]>(() => {
    const m = matchCommands(items, q);
    if (m.length > 0) return m;
    const free = parseCommand(q);
    return free ? [{ id: 'free', group: 'do', label: q.trim(), keywords: '', action: free }] : [];
  }, [items, q]);

  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open) {
      if (!d.open) d.showModal();
      input.current?.focus();
    } else {
      if (d.open) d.close();
      // Bersihkan saat ditutup (juga bila ditutup lewat Esc), supaya dibuka lagi tidak sempat menampilkan kueri lama.
      setQ('');
      setIdx(0);
    }
  }, [open]);

  useEffect(() => {
    // Hanya saat konsol terbuka: scrollIntoView tidak boleh menyentuh scroll halaman.
    if (!open) return;
    document.getElementById(`cmd-${idx}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, idx, list]);

  const hasList = list.length > 0;

  const run = (item: CommandItem | undefined) => {
    if (!item) return;
    if (item.action.type === 'help') {
      setQ('');
      setIdx(0);
      return;
    }
    onRun(item.action);
    onClose();
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIdx((i) => (list.length ? (i + 1) % list.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIdx((i) => (list.length ? (i - 1 + list.length) % list.length : 0));
    } else if (e.key === 'PageUp') {
      // Home dan End dibiarkan menggerakkan kursor di kolom ketik (pola combobox yang dapat diedit).
      e.preventDefault();
      setIdx(0);
    } else if (e.key === 'PageDown') {
      e.preventDefault();
      setIdx(Math.max(0, list.length - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      run(list[idx]);
    }
  };

  return (
    <dialog
      ref={dlg}
      className="dlg dlg--console"
      aria-label={tr('console.title')}
      // Event "close" dikirim sebagai task terpisah. Bila konsol sudah dibuka lagi sebelum event lama tiba, abaikan.
      onClose={() => {
        if (!dlg.current?.open) onClose();
      }}
      data-testid="console"
    >
      <div className="console">
        <div className="console__field">
          <span className="console__prompt" aria-hidden="true">
            $
          </span>
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-expanded={hasList}
            aria-controls={hasList ? 'cmd-list' : undefined}
            aria-activedescendant={hasList ? `cmd-${idx}` : undefined}
            aria-autocomplete="list"
            aria-label={tr('console.title')}
            placeholder={tr('console.placeholder')}
            autoComplete="off"
            spellCheck={false}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIdx(0);
            }}
            onKeyDown={onKey}
            data-testid="console-input"
          />
        </div>
        {hasList ? (
          <ul id="cmd-list" className="console__list" role="listbox" aria-label={tr('console.title')}>
            {list.map((it, i) => (
              // Keyboard ditangani oleh input combobox (aria-activedescendant); klik adalah kemudahan untuk mouse.
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events
              <li
                key={it.id}
                id={`cmd-${i}`}
                role="option"
                aria-selected={i === idx}
                className={`console__item${i === idx ? ' is-on' : ''}`}
                onMouseMove={() => setIdx(i)}
                onClick={() => run(it)}
              >
                <span>{it.label}</span>
                <span className="console__group">{tr(GROUP_KEY[it.group])}</span>
              </li>
            ))}
          </ul>
        ) : (
          // Teks yang sama sudah diumumkan oleh wilayah status di bawah; disembunyikan di sini agar tidak terbaca dua kali.
          <p className="console__empty" aria-hidden="true">
            {tr('console.empty')}
          </p>
        )}
        {/* Wadah pengumuman selalu ada (bukan dibuat bersama isinya) agar pembaca layar mengumumkan jumlah hasil saat mengetik. */}
        <p className="sr-only" role="status" aria-live="polite">
          {hasList ? tr('console.count', { n: list.length }) : tr('console.empty')}
        </p>
        <p className="console__hint">{tr('console.hint')}</p>
      </div>
    </dialog>
  );
}
