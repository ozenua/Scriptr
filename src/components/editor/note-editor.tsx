"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { cleanForWeb } from "@/lib/notes/clean";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import UnderlineExt from "@tiptap/extension-underline";
import HighlightExt from "@tiptap/extension-highlight";
import LinkExt from "@tiptap/extension-link";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import { Extension } from "@tiptap/core";
import {
  AlertTriangle, BookOpen, CalendarDays, Check, ChevronDown, CloudOff, Layers, Loader2, MapPin, Mic, Mic2, MoreHorizontal, Trash2, User, Users,
} from "lucide-react";
import { ScriptureHighlight, scripturePluginKey, type ScriptureStorage } from "./scripture-extension";
import { Toolbar, promptLink } from "./toolbar";
import { PhotoImport } from "./photo-import";
import { useAutosave, readDraft, type SaveState } from "./use-autosave";
import { ScripturePanel } from "./scripture-panel";
import { TopicsField } from "./topics-field";
import { NoteSummaryPanel } from "@/components/ai/insight-panel";
import { AudioSection } from "@/components/audio/audio-section";
import { PassagePopover } from "@/components/scripture/passage-popover";
import { loadPassage, resolveBible } from "@/components/scripture/bible-client";
import { ConfirmDialog } from "@/components/confirm";
import { usePrefs } from "@/components/prefs";
import { BackLink, Button, cx, compactInputClass } from "@/components/ui";
import { trashNote, setNoteSeries } from "@/app/actions/notes";
import { ShareNoteDialog } from "@/components/community/share-note";
import { createSeries } from "@/app/actions/series";
import { formatRef, parseRefKey, parseSingleRef, refKey } from "@/lib/scripture/parse";
import { NOTE_TYPE_LABEL, noteTitle, type Note, type NoteScripture, type Series, type Topic, type TiptapDoc } from "@/lib/types";

const SIZE = { sm: "1rem", md: "1.125rem", lg: "1.25rem" } as const;
const LEADING = { normal: "1.55", relaxed: "1.75", loose: "2" } as const;

/** Asks the scripture panel to focus its "Add a scripture" field. */
export function promptScripture() {
  window.dispatchEvent(new CustomEvent("scriptr:add-scripture"));
}

// Desktop shortcuts (web PRD). Runs ahead of StarterKit so ⌘⇧7 is the checklist, not a numbered list.
const Shortcuts = Extension.create({
  name: "scriptrShortcuts",
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      "Mod-k": () => {
        promptScripture();
        return true;
      },
      "Mod-Shift-k": () => {
        promptLink(this.editor as Editor);
        return true;
      },
      "Mod-Shift-7": () => this.editor.commands.toggleTaskList(),
      "Mod-Shift-9": () => this.editor.commands.toggleOrderedList(),
    };
  },
});

function useMinWidth(px: number) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${px}px)`);
    const sync = () => setOn(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [px]);
  return on;
}

function countWords(text: string) {
  const m = text.trim().match(/\S+/g);
  return m ? m.length : 0;
}

interface Props {
  note: Note;
  scriptures: NoteScripture[];
  topics: Topic[];
  noteTopics: Topic[];
  series: Pick<Series, "id" | "title">[];
  autoRecord?: boolean;
}

export function NoteEditor({ note, scriptures: initialScriptures, topics, noteTopics, series: initialSeries, autoRecord }: Props) {
  const router = useRouter();
  const { prefs } = usePrefs();
  const [title, setTitle] = useState(note.title);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  // Grow the title box to fit its text: on load, while typing, and when the width changes.
  useLayoutEffect(() => {
    const t = titleRef.current;
    if (!t) return;
    const fit = () => {
      t.style.height = "auto";
      t.style.height = `${t.scrollHeight}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(t.parentElement ?? t);
    return () => ro.disconnect();
  }, [title]);
  const [newSeries, setNewSeries] = useState<string | null>(null);
  const [meta, setMeta] = useState({
    minister_name: note.minister_name ?? "",
    location: note.location ?? "",
    study_topic: note.study_topic ?? "",
    note_date: note.note_date,
  });
  const [primary, setPrimary] = useState(note.primary_scripture ? formatRef(parseRefKey(note.primary_scripture)!) : "");
  const [primaryError, setPrimaryError] = useState<string | null>(null);
  const [seriesId, setSeriesId] = useState(note.series_id);
  const [seriesList, setSeriesList] = useState(initialSeries);
  const [rows, setRows] = useState(initialScriptures);
  const [liveKeys, setLiveKeys] = useState<string[]>([]);
  const [open, setOpen] = useState<{ key: string; anchor: DOMRect | null } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [menu, setMenu] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [, startSeries] = useTransition();
  const [copyLink, setCopyLink] = useState<string | null>(null);

  const save = useAutosave(note.id, note.revision, setRows);
  const wide = useMinWidth(1280);
  const [words, setWords] = useState(0);
  const [stuck, setStuck] = useState(false);
  const toolbarSentinel = useRef<HTMLDivElement>(null);
  const isSermon = note.note_type === "sermon";

  const storage = useRef<ScriptureStorage | null>(null);
  const refresh = useCallback((ed: Editor | null) => {
    if (ed && !ed.isDestroyed) ed.view.dispatch(ed.state.tr.setMeta(scripturePluginKey, true));
  }, []);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      UnderlineExt,
      HighlightExt,
      LinkExt.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({
        placeholder: isSermon
          ? "Start writing. Scripture references like John 3:16 are linked automatically."
          : "What are you studying today? References like Romans 8:28 are linked automatically.",
      }),
      ScriptureHighlight,
      Shortcuts,
    ],
    content: cleanForWeb(note.content),
    editorProps: {
      attributes: { class: "note-editor", "aria-label": "Note content", role: "textbox", "aria-multiline": "true" },
    },
    onCreate: ({ editor }) => {
      const st = editor.storage.scripture as ScriptureStorage;
      storage.current = st;
      st.onOpen = (key, anchor) => setOpen({ key, anchor });
      st.onKeys = setLiveKeys;
      st.mode = prefs.scripture_display_mode;
      st.removed = new Set(rows.filter((r) => r.source_type === "removed").map((r) => r.ref_key));
      refresh(editor);
    },
    onUpdate: ({ editor }) => {
      save.setContent(editor.getJSON() as TiptapDoc);
      setWords(countWords(editor.getText()));
    },
  });

  // Restore an unsynced draft from a previous visit (offline / closed tab).
  const restored = useRef(false);
  useEffect(() => {
    if (!editor || restored.current) return;
    restored.current = true;
    const d = readDraft(note.id);
    if (!d) return;
    if (d.content) editor.commands.setContent(d.content, false);
    if (d.fields.title !== undefined) setTitle(d.fields.title);
    setMeta((m) => ({
      ...m,
      ...Object.fromEntries(Object.entries(d.fields).filter(([k]) => k in m).map(([k, v]) => [k, v ?? ""])),
    }));
    save.restoreDraft(d, note);
  }, [editor, note, save]);

  // Keep decorations in sync with removals and display mode.
  useEffect(() => {
    const st = storage.current;
    if (!st) return;
    st.removed = new Set(rows.filter((r) => r.source_type === "removed").map((r) => r.ref_key));
    st.mode = prefs.scripture_display_mode;
    refresh(editor);
  }, [rows, prefs.scripture_display_mode, editor, refresh]);

  // Compact / full display modes need verse text.
  useEffect(() => {
    const st = storage.current;
    if (!st || prefs.scripture_display_mode === "hidden") return;
    let live = true;
    for (const k of liveKeys.slice(0, 30)) {
      if (st.passages.has(k)) continue;
      resolveBible(prefs.default_bible_version)
        .then((id) => loadPassage(k, id))
        .then((p) => {
          if (!live) return;
          st.passages.set(k, p.text);
          refresh(editor);
        })
        .catch(() => {});
    }
    return () => {
      live = false;
    };
  }, [liveKeys, prefs.scripture_display_mode, prefs.default_bible_version, editor, refresh]);

  const field = <K extends keyof typeof meta>(k: K, v: string) => {
    setMeta((m) => ({ ...m, [k]: v }));
    save.setField(k, v);
  };

  function commitPrimary() {
    if (!primary.trim()) {
      setPrimaryError(null);
      save.setField("primary_scripture", null);
      return;
    }
    const r = parseSingleRef(primary);
    if (!r) return setPrimaryError("Try a format like Romans 8 or John 3:16.");
    setPrimaryError(null);
    setPrimary(formatRef(r));
    save.setField("primary_scripture", refKey(r));
  }

  function changeSeries(v: string) {
    if (v === "__new") {
      setNewSeries("");
      return;
    }
    const id = v || null;
    setSeriesId(id);
    startSeries(() => setNoteSeries(note.id, id));
  }

  function createNewSeries() {
    const t = newSeries?.trim();
    if (!t) return;
    setNewSeries(null);
    startSeries(async () => {
      const s = await createSeries({ title: t });
      setSeriesList((l) => [...l, s]);
      setSeriesId(s.id);
      await setNoteSeries(note.id, s.id);
    });
  }

  // Conflict resolution
  function adoptTheirs() {
    const n = save.conflict;
    if (!n || !editor) return;
    editor.commands.setContent(n.content, false);
    setTitle(n.title);
    setMeta({ minister_name: n.minister_name ?? "", location: n.location ?? "", study_topic: n.study_topic ?? "", note_date: n.note_date });
    save.adopt(n);
  }
  async function keepBoth() {
    if (!editor) return;
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        note_type: note.note_type,
        title: `${title || noteTitle(note)} (copy from this device)`,
        content: editor.getJSON(),
        minister_name: meta.minister_name,
        location: meta.location,
        study_topic: meta.study_topic,
        note_date: meta.note_date,
      }),
    });
    if (!res.ok) return;
    const { id } = await res.json();
    setCopyLink(id);
    adoptTheirs();
  }

  useEffect(() => {
    if (editor) setWords(countWords(editor.getText()));
  }, [editor]);

  // The toolbar gets its hairline only once the page has scrolled under it.
  useEffect(() => {
    const el = toolbarSentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // At 1280 and up the passage sits beside the note, so show the first one straight away.
  const firstKey = rows[0]?.ref_key;
  useEffect(() => {
    if (wide && !open && firstKey) setOpen({ key: firstKey, anchor: null });
    // Only when the panel first has something to show, not every time it is closed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wide, firstKey]);

  const sourceForPopover = useMemo(() => ({ id: note.id, title: title || noteTitle(note) }), [note, title]);
  const ep = prefs.editor_preferences;

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,760px)_clamp(300px,28vw,420px)] xl:justify-center xl:gap-10">
      <article className="min-w-0 xl:col-start-1">
        <div className="mb-5 flex items-center gap-3 text-sm text-muted">
          <BackLink href="/notes" label="Notes" onPaper />
          <span className="h-5 w-px bg-line max-lg:hidden" aria-hidden />
          <span className="inline-flex items-center gap-1.5 font-medium text-ink-2 max-lg:hidden">
            {isSermon ? <Mic2 className="size-4" aria-hidden /> : <BookOpen className="size-4" aria-hidden />}
            {NOTE_TYPE_LABEL[note.note_type]}
          </span>
          {/* Phone: a "Study" pill for studies, then the save state beside the actions button. */}
          <span className="ml-auto flex items-center gap-3 lg:hidden">
            {!isSermon ? (
              <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-study-tint px-3 text-[13px] font-medium text-study">
                <BookOpen className="size-3.5" aria-hidden /> Study
              </span>
            ) : null}
            <span className="text-ink-faint">
              <SaveIndicator state={save.state} savedAt={save.savedAt} onRetry={() => save.flush()} />
            </span>
          </span>
          <div className="relative lg:ml-auto">
            <button
              type="button"
              onClick={() => setMenu((m) => !m)}
              aria-haspopup="menu"
              aria-expanded={menu}
              aria-label="Note actions"
              className="grid size-11 place-items-center rounded-full bg-sunken hover:bg-sunken-hover lg:size-9"
            >
              <MoreHorizontal className="size-4" />
            </button>
            {menu ? (
              <div role="menu" className="absolute right-0 z-30 mt-1 w-52 rounded-lg border border-line bg-surface p-1 shadow-lg">
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    setSharing(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-surface-2"
                >
                  <Users className="size-4" /> Share with a group
                </button>
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    setConfirmDelete(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-danger hover:bg-surface-2"
                >
                  <Trash2 className="size-4" /> Move to trash
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {save.state === "conflict" ? (
          <div role="alert" className="mb-5 rounded-lg border border-warn/40 bg-warn/10 p-4 text-sm">
            <p className="flex items-center gap-2 font-medium text-warn">
              <AlertTriangle className="size-4" /> This note was changed somewhere else
            </p>
            <p className="mt-1 text-ink-2">
              Your edits here haven&apos;t been saved yet, and nothing has been overwritten. Choose which version to keep.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => save.flush({ force: true })} className="rounded-md bg-accent px-3 py-1.5 font-medium text-accent-ink">Keep mine</button>
              <button onClick={adoptTheirs} className="rounded-md border border-line-strong px-3 py-1.5">Use the other version</button>
              <button onClick={keepBoth} className="rounded-md border border-line-strong px-3 py-1.5">Keep both</button>
            </div>
          </div>
        ) : null}
        {copyLink ? (
          <p className="mb-4 rounded-md bg-ok/10 px-3 py-2 text-sm text-ok">
            Your version was saved as a separate note. <Link className="underline" href={`/notes/${copyLink}`}>Open it</Link>
          </p>
        ) : null}

        <label htmlFor="note-title" className="sr-only">{isSermon ? "Sermon title" : "Study title"}</label>
        <textarea
          id="note-title"
          ref={titleRef}
          rows={1}
          value={title}
          maxLength={300}
          onChange={(e) => {
            setTitle(e.target.value);
            save.setField("title", e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              editor?.commands.focus("start");
            }
          }}
          placeholder={isSermon ? "Sermon title" : "Study title (optional)"}
          className="w-full resize-none overflow-hidden bg-transparent font-bold text-3xl leading-tight tracking-tight placeholder:text-muted/70 focus:outline-none sm:text-4xl"
        />
        {isSermon && !title.trim() ? <p className="mt-1 text-xs text-muted">Add a title when you&apos;re ready. It&apos;s needed to find this sermon later.</p> : null}

        {/* Phone layout (mobile design): date line, then the details as chips. */}
        <div className="lg:hidden">
          <label className="relative mt-1 inline-block text-[13px] text-ink-faint">
            <span>{meta.note_date ? formatLongDate(meta.note_date) : "Add a date"}</span>
            <input
              type="date"
              aria-label="Date"
              value={meta.note_date}
              onChange={(e) => e.target.value && field("note_date", e.target.value)}
              onClick={(e) => (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.()}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
          {isSermon ? (
            <div className="relative -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
              <label className={chipClass}>
                <Mic className="size-4 shrink-0 text-coral" aria-hidden />
                <span className="sr-only">Ministering</span>
                <input value={meta.minister_name} onChange={(e) => field("minister_name", e.target.value)} placeholder="Who preached?" className={cx(chipInput, "w-32")} />
              </label>
              {newSeries === null ? (
                <label className={cx(chipClass, "relative pr-9")}>
                  <span className="sr-only">Series</span>
                  <select value={seriesId ?? ""} onChange={(e) => changeSeries(e.target.value)} className={cx(chipInput, "max-w-36 appearance-none truncate [field-sizing:content]")}>
                    <option value="">No series</option>
                    {seriesList.map((s) => (
                      <option key={s.id} value={s.id}>{s.title}</option>
                    ))}
                    <option value="__new">+ New series…</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3.5 size-4 text-ink-secondary" aria-hidden />
                </label>
              ) : null}
              <label className={chipClass}>
                <MapPin className="size-4 shrink-0 text-ink-secondary" aria-hidden />
                <span className="sr-only">Location</span>
                <input value={meta.location} onChange={(e) => field("location", e.target.value)} placeholder="Location" className={cx(chipInput, "w-28")} />
              </label>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <label className="flex h-14 items-center gap-3 rounded-2xl bg-inverse px-4 text-on-inverse">
                <BookOpen className="size-5 shrink-0 text-study" aria-hidden />
                <span className="sr-only">Primary scripture</span>
                <input
                  value={primary}
                  onChange={(e) => setPrimary(e.target.value)}
                  onBlur={commitPrimary}
                  placeholder="Main passage, e.g. Romans 8"
                  aria-invalid={!!primaryError}
                  className="min-w-0 flex-1 bg-transparent text-base font-semibold placeholder:text-on-inverse/50 focus:outline-none"
                />
              </label>
              {primaryError ? <p className="text-xs text-danger">{primaryError}</p> : null}
              <label className={cx(chipClass, "w-fit")}>
                <Layers className="size-4 shrink-0 text-ink-secondary" aria-hidden />
                <span className="sr-only">Study topic</span>
                <input value={meta.study_topic} onChange={(e) => field("study_topic", e.target.value)} placeholder="Theme" className={cx(chipInput, "w-40")} />
              </label>
            </div>
          )}
        </div>

        <div className={cx("mt-5 grid gap-x-6 gap-y-3 border-y border-line py-4 xl:grid-cols-2", newSeries === null && "max-lg:hidden", newSeries !== null && "max-lg:mt-3 max-lg:border-0 max-lg:py-0 max-lg:[&>*:not(:first-child)]:hidden")}>
          {isSermon ? (
            <>
              <MetaRow icon={<Layers className="size-4" />} label="Series" htmlFor="m-series">
                {newSeries === null ? (
                  <select id="m-series" value={seriesId ?? ""} onChange={(e) => changeSeries(e.target.value)} className={cx(compactInputClass, "h-9")}>
                    <option value="">No series</option>
                    {seriesList.map((s) => (
                      <option key={s.id} value={s.id}>{s.title}</option>
                    ))}
                    <option value="__new">+ New series…</option>
                  </select>
                ) : (
                  <div className="flex gap-1.5">
                    <input
                      id="m-series"
                      autoFocus
                      value={newSeries}
                      maxLength={200}
                      onChange={(e) => setNewSeries(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); createNewSeries(); }
                        if (e.key === "Escape") setNewSeries(null);
                      }}
                      placeholder="New series name"
                      className={cx(compactInputClass, "h-9 min-w-0 flex-1")}
                    />
                    <Button type="button" size="sm" variant="primary" disabled={!newSeries.trim()} onClick={createNewSeries}>Add</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setNewSeries(null)} aria-label="Cancel new series">Cancel</Button>
                  </div>
                )}
              </MetaRow>
              <MetaRow icon={<User className="size-4" />} label="Ministering" htmlFor="m-minister">
                <input id="m-minister" value={meta.minister_name} onChange={(e) => field("minister_name", e.target.value)} placeholder="Who preached?" className={cx(compactInputClass, "h-9")} />
              </MetaRow>
              <MetaRow icon={<CalendarDays className="size-4" />} label="Date" htmlFor="m-date">
                <input id="m-date" type="date" required value={meta.note_date} onChange={(e) => e.target.value && field("note_date", e.target.value)} className={cx(compactInputClass, "h-9")} />
              </MetaRow>
              <MetaRow icon={<MapPin className="size-4" />} label="Location" htmlFor="m-location">
                <input id="m-location" value={meta.location} onChange={(e) => field("location", e.target.value)} placeholder="Church or event" className={cx(compactInputClass, "h-9")} />
              </MetaRow>
            </>
          ) : (
            <>
              <MetaRow icon={<BookOpen className="size-4" />} label="Primary scripture" htmlFor="m-primary">
                <div className="w-full">
                  <input
                    id="m-primary"
                    value={primary}
                    onChange={(e) => setPrimary(e.target.value)}
                    onBlur={commitPrimary}
                    placeholder="e.g. Romans 8"
                    aria-invalid={!!primaryError}
                    className={cx(compactInputClass, "h-9")}
                  />
                  {primaryError ? <p className="mt-1 text-xs text-danger">{primaryError}</p> : null}
                </div>
              </MetaRow>
              <MetaRow icon={<CalendarDays className="size-4" />} label="Date" htmlFor="m-date">
                <input id="m-date" type="date" value={meta.note_date} onChange={(e) => e.target.value && field("note_date", e.target.value)} className={cx(compactInputClass, "h-9")} />
              </MetaRow>
              <MetaRow icon={<Layers className="size-4" />} label="Study topic" htmlFor="m-topic">
                <input id="m-topic" value={meta.study_topic} onChange={(e) => field("study_topic", e.target.value)} placeholder="What's the theme?" className={cx(compactInputClass, "h-9")} />
              </MetaRow>
            </>
          )}
        </div>

        {/* Tags are for study notes only (they help search). Sermons are organised by title and series. */}
        {!isSermon ? <TopicsField noteId={note.id} all={topics} initial={noteTopics} autoKey={save.savedAt?.getTime() ?? 0} /> : null}

        <div ref={toolbarSentinel} aria-hidden className="h-px" />
        <div
          className={cx(
            "sticky top-0 z-20 -mx-1 mt-3 border-b bg-paper px-1 transition-colors lg:flex lg:min-h-14 lg:items-center",
            stuck ? "border-hairline" : "border-transparent max-lg:border-line",
          )}
        >
          <div className="min-w-0 flex-1">
            <Toolbar editor={editor}>
              <PhotoImport editor={editor} />
              <div className="ml-auto hidden h-13 shrink-0 items-center gap-3 pl-3 lg:mt-0 text-xs text-ink-secondary lg:flex">
                <span className="tabular-nums" aria-label={`${words} words`}>{words.toLocaleString()} {words === 1 ? "word" : "words"}</span>
                <SaveIndicator state={save.state} savedAt={save.savedAt} onRetry={() => save.flush()} />
              </div>
            </Toolbar>
          </div>
        </div>
        <div
          className="pt-5"
          style={{ ["--editor-size" as string]: SIZE[ep.fontSize ?? "md"], ["--editor-leading" as string]: LEADING[ep.lineSpacing ?? "relaxed"] }}
        >
          <EditorContent editor={editor} />
        </div>
      </article>

      <div className="space-y-6 xl:sticky xl:top-6 xl:col-start-2 xl:row-span-3 xl:row-start-1 xl:max-h-[calc(100dvh-48px)] xl:self-start xl:overflow-y-auto">
        {wide && open ? (
          <PassagePopover docked refKey={open.key} anchor={null} onClose={() => setOpen(null)} source={sourceForPopover} />
        ) : null}
        <ScripturePanel
          noteId={note.id}
          rows={rows}
          liveKeys={liveKeys}
          activeKey={wide ? open?.key : undefined}
          onRows={setRows}
          onOpen={(key, anchor) => setOpen({ key, anchor })}
        />
      </div>

      <div className="mt-6 xl:col-start-1">
        <AudioSection
          noteId={note.id}
          autoOpen={autoRecord}
          onScriptures={setRows}
          onInsert={(text) => {
            if (!editor) return;
            // Appended as a new section at the end; the user's own notes are never replaced (PRD 12.5).
            const paras = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
            editor
              .chain()
              .focus("end")
              .insertContent([
                { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Transcript" }] },
                ...paras.map((p) => ({ type: "paragraph", content: [{ type: "text", text: p }] })),
              ])
              .run();
          }}
        />
      </div>

      <div className="mt-6 xl:col-start-1">
        <NoteSummaryPanel noteId={note.id} isSermon={isSermon} autoKey={save.savedAt?.getTime() ?? 0} />
      </div>

      {open && !wide ? <PassagePopover refKey={open.key} anchor={open.anchor} onClose={() => setOpen(null)} source={sourceForPopover} /> : null}

      <ShareNoteDialog noteId={note.id} open={sharing} onClose={() => setSharing(false)} />
      <ConfirmDialog
        open={confirmDelete}
        title="Move this note to trash?"
        body="You can restore it from Trash for 30 days. After that it's deleted permanently."
        confirmLabel="Move to trash"
        busy={deleting}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() =>
          startDelete(async () => {
            await save.flush();
            await trashNote(note.id);
            router.push("/notes");
          })
        }
      />
    </div>
  );
}

function MetaRow({ icon, label, htmlFor, children }: { icon: React.ReactNode; label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <label htmlFor={htmlFor} className="flex w-32 shrink-0 items-center gap-2 text-sm text-muted">
        <span aria-hidden>{icon}</span>
        {label}
      </label>
      {children}
    </div>
  );
}

const chipClass = "flex h-11 shrink-0 items-center gap-2 rounded-full bg-sunken px-4 text-[15px] font-medium";
const chipInput = "min-w-0 bg-transparent placeholder:font-normal placeholder:text-ink-faint focus:outline-none";
const formatLongDate = (d: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"));

function SaveIndicator({ state, savedAt, onRetry }: { state: SaveState; savedAt: Date | null; onRetry: () => void }) {
  const base = "inline-flex items-center gap-1.5 text-xs";
  return (
    <span aria-live="polite" className={base}>
      {state === "saving" || state === "pending" ? (
        <>
          <Loader2 className="size-3.5 animate-spin" aria-hidden /> Saving…
        </>
      ) : state === "offline" ? (
        <span className={cx(base, "text-warn")}>
          <CloudOff className="size-3.5" aria-hidden /> Offline. Changes kept on this device
        </span>
      ) : state === "error" ? (
        <button onClick={onRetry} className={cx(base, "text-danger underline")}>
          <AlertTriangle className="size-3.5" aria-hidden /> Save failed. Retry
        </button>
      ) : state === "conflict" ? (
        <span className={cx(base, "text-warn")}>
          <AlertTriangle className="size-3.5" aria-hidden /> Needs your choice
        </span>
      ) : (
        <>
          <Check className="size-3.5 text-ok" aria-hidden />
          {savedAt ? `Saved ${savedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Saved"}
        </>
      )}
    </span>
  );
}
