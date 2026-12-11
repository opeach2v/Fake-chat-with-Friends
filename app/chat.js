'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp, ArrowUpRight, Check, ChevronUp, Link2, MessageCircle, MessagesSquare, Plus, UsersRound, X,
} from 'lucide-react';

const storageKey = 'urikkiri-demo-v1';
const roomPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const empty = { people: [], messages: [] };
const demoPeople = ['지우', '민서', '도윤', '서연'].map((name, color) => ({ id: `demo-${color}`, name, color }));
const demoMessages = [
  [0, '얘들아, 이번 주말에 뭐 해? ☀️', '14:30'],
  [1, '나 토요일은 완전 비어 있어! 오랜만에 다 같이 만날까?', '14:31'],
  [2, '좋지! 지난번에 말한 그 커피집 어때? ☕', '14:32'],
  [3, '좋아! 내가 장소 링크 찾아볼게 🙌', '14:33'],
];
const dateFormat = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });
const timeFormat = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' });

function readDemo() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved) return saved;
  } catch {}

  const today = new Date();
  if (today.getHours() < 15) today.setDate(today.getDate() - 1);
  return {
    people: demoPeople,
    messages: demoMessages.map(([person, body, time], index) => {
      const [hour, minute] = time.split(':').map(Number);
      const created = new Date(today);
      created.setHours(hour, minute, 0, 0);
      return { id: `sample-${index}`, person_id: demoPeople[person].id, body, created_at: created.toISOString() };
    }),
  };
}

async function requestRoom(room, input, signal) {
  const result = await fetch('/api/chat', {
    method: input ? 'POST' : 'GET',
    headers: { 'x-chat-room': room, ...(input && { 'Content-Type': 'application/json' }) },
    body: input ? JSON.stringify(input) : undefined,
    cache: 'no-store',
    signal,
  });
  const response = await result.json();
  if (!result.ok) throw new Error(response.error);
  return response;
}

function Avatar({ person, small = false }) {
  return <span className={`avatar color-${person.color}${small ? ' small' : ''}`} aria-hidden="true">{Array.from(person.name)[0]}</span>;
}

export default function Chat({ online }) {
  const [chat, setChat] = useState(online ? empty : { people: demoPeople, messages: [] });
  const [selectedId, setSelectedId] = useState(null);
  const [room, setRoom] = useState('');
  const [connection, setConnection] = useState('연결 중');
  const [draft, setDraft] = useState('');
  const [name, setName] = useState('');
  const [addError, setAddError] = useState('');
  const [sendError, setSendError] = useState('');
  const [adding, setAdding] = useState(false);
  const [sending, setSending] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const addDialog = useRef(null);
  const shareDialog = useRef(null);
  const messageList = useRef(null);
  const textarea = useRef(null);
  const picker = useRef(null);
  const retry = useRef(null);
  const pendingPerson = useRef(null);
  const stickyScroll = useRef(true);
  const writeVersion = useRef(0);
  const selected = chat.people.find((person) => person.id === selectedId) ?? chat.people[0];
  const lastMessage = chat.messages.at(-1)?.id;

  useEffect(() => {
    if (!online) {
      setChat(readDemo());
      const readOtherTab = (event) => {
        if (event.key === storageKey) setChat(readDemo());
      };
      window.addEventListener('storage', readOtherTab);
      return () => window.removeEventListener('storage', readOtherTab);
    }

    function followLink() {
      const token = window.location.hash.slice(1);
      if (roomPattern.test(token)) {
        setRoom(token);
        return;
      }
      const newRoom = crypto.randomUUID();
      window.history.replaceState(null, '', `#${newRoom}`);
      setRoom(newRoom);
    }

    followLink();
    window.addEventListener('hashchange', followLink);
    return () => window.removeEventListener('hashchange', followLink);
  }, [online]);

  useEffect(() => {
    if (!room) return;
    const controller = new AbortController();
    let timer;
    setChat(empty);
    setConnection('연결 중');

    async function sync() {
      const version = writeVersion.current;
      try {
        const snapshot = await requestRoom(room, null, controller.signal);
        if (controller.signal.aborted) return;
        if (version === writeVersion.current) setChat(snapshot);
        setConnection('공유 중');
      } catch {
        if (!controller.signal.aborted) setConnection('재연결 중');
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(sync, 2000);
      }
    }

    sync();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [room]);

  useEffect(() => {
    if (stickyScroll.current) messageList.current.scrollTop = messageList.current.scrollHeight;
  }, [lastMessage]);

  useEffect(() => {
    if (!pickerOpen) return;
    const closeOutside = (event) => {
      if (!picker.current?.contains(event.target)) setPickerOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [pickerOpen]);

  async function write(input) {
    if (online) {
      const saved = await requestRoom(room, input);
      if (window.location.hash.slice(1) !== room) return;
      const key = input.type === 'person' ? 'people' : 'messages';
      writeVersion.current += 1;
      setChat((current) => {
        if (current[key].some((item) => item.id === saved.id)) return current;
        const items = [...current[key], saved].sort((a, b) =>
          a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
        return { ...current, [key]: items };
      });
      return;
    }

    const current = readDemo();
    const created_at = new Date().toISOString();
    if (input.type === 'person') {
      if (current.people.some((person) => person.name.toLowerCase() === input.name.toLowerCase())) {
        throw new Error('이미 등록된 이름이에요.');
      }
      current.people.push({ id: input.id, name: input.name, color: input.color, created_at });
    } else {
      current.messages.push({ id: input.id, person_id: input.person_id, body: input.body, created_at });
    }
    localStorage.setItem(storageKey, JSON.stringify(current));
    setChat(current);
  }

  function openAdd() {
    setPickerOpen(false);
    setAddError('');
    setName('');
    addDialog.current.showModal();
  }

  async function addPerson(event) {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || adding) return;
    if (chat.people.some((person) => person.name.toLowerCase() === cleanName.toLowerCase())) {
      setAddError('이미 등록된 이름이에요.');
      return;
    }

    const previous = pendingPerson.current;
    const id = previous?.room === room && previous.name === cleanName ? previous.id : crypto.randomUUID();
    pendingPerson.current = { room, name: cleanName, id };
    setAdding(true);
    setAddError('');
    try {
      await write({ type: 'person', name: cleanName, color: chat.people.length % 6, id });
      pendingPerson.current = null;
      setSelectedId(id);
      addDialog.current.close();
    } catch (error) {
      setAddError(error.message || '사람을 추가하지 못했어요.');
    } finally {
      setAdding(false);
    }
  }

  async function send(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!selected || !body || sending || (online && connection !== '공유 중')) return;

    const previous = retry.current;
    const person_id = selected.id;
    const id = previous?.room === room && previous.body === body && previous.person_id === person_id
      ? previous.id
      : crypto.randomUUID();
    retry.current = { room, body, person_id, id };
    setSending(true);
    setSendError('');
    stickyScroll.current = true;
    try {
      await write({ type: 'message', body, person_id, id });
      retry.current = null;
      setDraft((current) => current === draft ? '' : current);
      textarea.current.focus();
    } catch (error) {
      setSendError(error.message || '메시지를 보내지 못했어요.');
    } finally {
      setSending(false);
    }
  }

  function choose(person) {
    setSelectedId(person.id);
    setPickerOpen(false);
    textarea.current.focus();
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      shareDialog.current.querySelector('input').select();
    }
  }

  return (
    <div className="shell">
      <header className="site-header">
        <div className="brand"><span className="brand-icon"><MessagesSquare size={22} /></span>우리끼리<span className="brand-dot">.</span></div>
        <button className="share-button" onClick={() => { setCopied(false); shareDialog.current.showModal(); }}>
          <Link2 size={17} /> 친구 초대 <ArrowUpRight className="share-arrow" size={14} />
        </button>
      </header>

      <main className="workspace">
        <aside className="sidebar" aria-label="등록한 사람">
          <div className="sidebar-top">
            <div className="section-label"><UsersRound size={17} /><h2>등록한 사람</h2><span className="count">{chat.people.length}</span></div>
            <button className="add-button" onClick={openAdd} disabled={online && connection !== '공유 중'}><Plus size={19} /> 사람 추가</button>
          </div>
          <ul className="people">
            {chat.people.map((person) => (
              <li key={person.id}>
                <button className={`person-button${selected?.id === person.id ? ' active' : ''}`} onClick={() => choose(person)} aria-pressed={selected?.id === person.id}>
                  <Avatar person={person} /><span className="person-name">{person.name}</span>
                  {selected?.id === person.id && <Check className="person-check" size={16} />}
                </button>
              </li>
            ))}
          </ul>
          <div className="sidebar-tip"><MessageCircle size={17} /><p>사람을 선택하고 메시지를 보내면<br />그 사람 이름으로 표시돼요.</p></div>
        </aside>

        <section className="chat-panel" aria-labelledby="room-title">
          <header className="room-header">
            <div className="room-symbol"><MessageCircle size={23} /></div>
            <div><h1 id="room-title">친구들의 대화방</h1><p>등록한 사람 {chat.people.length}명</p></div>
            <span className={`status${online && connection === '공유 중' ? ' connected' : ''}`} role="status"><i />{online ? connection : '체험 모드'}</span>
          </header>

          <div className="messages" ref={messageList} role="log" aria-label="채팅 메시지" tabIndex={0} onScroll={(event) => {
            const list = event.currentTarget;
            stickyScroll.current = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
          }}>
            {chat.messages.length === 0 && (
              <div className="empty-state"><span className="room-symbol"><MessagesSquare size={25} /></span><strong>{online && connection !== '공유 중' ? '대화방에 연결하는 중이에요' : '아직 메시지가 없어요'}</strong><p>{chat.people.length ? '첫 메시지로 대화를 시작해 보세요.' : '사람을 추가하고 첫 메시지를 보내 보세요.'}</p></div>
            )}
            {chat.messages.map((message, index) => {
              const person = chat.people.find((entry) => entry.id === message.person_id);
              if (!person) return null;
              const day = dateFormat.format(new Date(message.created_at));
              const previous = chat.messages[index - 1];
              const showDay = !previous || day !== dateFormat.format(new Date(previous.created_at));
              return (
                <div key={message.id}>
                  {showDay && <div className="day"><span>{day}</span></div>}
                  <article className="message">
                    <Avatar person={person} />
                    <div className="message-content"><div className="message-name">{person.name}</div>
                      <div className="bubble-row"><p className={`bubble${person.color === 0 ? ' warm' : ''}`}>{message.body}</p><time dateTime={message.created_at}>{timeFormat.format(new Date(message.created_at))}</time></div>
                    </div>
                  </article>
                </div>
              );
            })}
          </div>

          <form className="composer" onSubmit={send}>
            {sendError && <p className="form-error" role="alert">{sendError}</p>}
            <div className="composer-row">
              <div className="picker" ref={picker} onKeyDown={(event) => {
                if (event.key === 'Escape' && pickerOpen) {
                  setPickerOpen(false);
                  picker.current.querySelector('.picker-trigger').focus();
                }
              }}>
                <button type="button" className="picker-trigger" aria-expanded={pickerOpen} aria-controls="sender-options" aria-label={`보내는 사람 선택${selected ? `, 현재 ${selected.name}` : ''}`} onClick={() => selected ? setPickerOpen(!pickerOpen) : openAdd()} disabled={online && connection !== '공유 중'}>
                  {selected && <Avatar person={selected} small />}<span>{selected?.name ?? '사람 선택'}</span><ChevronUp size={15} />
                </button>
                {pickerOpen && <div className="picker-menu" id="sender-options"><p>보내는 사람</p>{chat.people.map((person) => (
                  <button type="button" key={person.id} aria-pressed={selected?.id === person.id} onClick={() => choose(person)}><Avatar person={person} small /><span>{person.name}</span>{selected?.id === person.id && <Check size={15} />}</button>
                ))}</div>}
              </div>
              <textarea ref={textarea} rows={1} maxLength={2000} value={draft} onChange={(event) => setDraft(event.target.value)} aria-label="메시지" placeholder="메시지를 입력하세요" onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229) {
                  event.preventDefault();
                  event.currentTarget.form.requestSubmit();
                }
              }} />
              <button className="send-button" aria-label="메시지 보내기" disabled={!selected || !draft.trim() || sending || (online && connection !== '공유 중')}><ArrowUp size={22} /></button>
            </div>
            <p className="composer-hint"><kbd>Enter</kbd> 전송 <span>·</span> <kbd>Shift</kbd> + <kbd>Enter</kbd> 줄바꿈</p>
          </form>
        </section>
      </main>

      <dialog ref={addDialog} onCancel={(event) => { if (adding) event.preventDefault(); }}>
        <form className="dialog-content" onSubmit={addPerson}>
          <div className="dialog-heading"><h2>사람 추가</h2><button className="close-button" aria-label="닫기" type="button" disabled={adding} onClick={() => addDialog.current.close()}><X size={20} /></button></div>
          <label htmlFor="person-name">대화에 표시할 이름</label>
          <input id="person-name" autoFocus required maxLength={24} value={name} onChange={(event) => setName(event.target.value)} placeholder="예: 사람1" />
          {addError && <p className="form-error" role="alert">{addError}</p>}
          <button className="add-button" disabled={adding || !name.trim()}><Plus size={18} />{adding ? '추가 중…' : '추가하기'}</button>
        </form>
      </dialog>

      <dialog ref={shareDialog}>
        <div className="dialog-content">
          <div className="dialog-heading"><h2>친구 초대</h2><button className="close-button" aria-label="닫기" onClick={() => shareDialog.current.close()}><X size={20} /></button></div>
          {online && room ? <><label htmlFor="invite-link">이 링크를 열면 같은 대화방에 들어와요.</label><input id="invite-link" readOnly value={typeof window === 'undefined' ? '' : `${window.location.origin}${window.location.pathname}#${room}`} /><button className="add-button" onClick={copyLink}><Link2 size={18} />{copied ? '링크 복사 완료' : '링크 복사'}</button></> : <p>체험 모드에서는 이 브라우저에 대화가 저장돼요. Supabase를 연결하면 초대 링크를 공유할 수 있어요.</p>}
        </div>
      </dialog>
    </div>
  );
}
