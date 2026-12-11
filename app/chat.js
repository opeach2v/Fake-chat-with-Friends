"use client";

import { startTransition, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  ChevronUp,
  MessageCircle,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { maxRoomTitleLength, roomTokenPattern } from "./chat-settings";
import { people } from "./people";

const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "full" });
const timeFormat = new Intl.DateTimeFormat("ko-KR", {
  hour: "numeric",
  minute: "2-digit",
});

const ownerStorageKey = (token) => `urikkiri-room-owner:${token}`;

function readOwnerKey(token) {
  try {
    const key = localStorage.getItem(ownerStorageKey(token));
    return key && roomTokenPattern.test(key) ? key : null;
  } catch {
    return null;
  }
}

async function requestChat(
  token,
  { method = "GET", input, signal, ownerKey } = {},
) {
  const result = await fetch("/api/chat", {
    method,
    headers: {
      ...(token && { "x-chat-room": token }),
      ...(ownerKey && { "x-chat-room-owner": ownerKey }),
      ...(input && { "Content-Type": "application/json" }),
    },
    body: input ? JSON.stringify(input) : undefined,
    cache: "no-store",
    signal,
  });
  const response = await result.json();
  if (!result.ok) {
    const error = new Error(response.error);
    error.status = result.status;
    throw error;
  }
  return response;
}

function Avatar({ person, small = false }) {
  return (
    <span
      className={`avatar color-${person.color}${small ? " small" : ""}`}
      aria-hidden="true"
    >
      {Array.from(person.name)[0]}
    </span>
  );
}

function EmptyState({ title, detail }) {
  return (
    <div className="empty-state">
      <strong>{title}</strong>
      {detail && <p>{detail}</p>}
    </div>
  );
}

function GuestIdentity({ nickname }) {
  if (!nickname) return null;
  return (
    <p className="guest-identity">
      <span>내 닉네임</span> <strong>{nickname}</strong>
    </p>
  );
}

function RoomList({ online, onAdd, roomOwners }) {
  const [rooms, setRooms] = useState(null);
  const [nickname, setNickname] = useState("");
  const [listError, setListError] = useState("");
  const [target, setTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const deleteDialog = useRef(null);
  const listVersion = useRef(0);

  useEffect(() => {
    if (!online) return;
    const controller = new AbortController();
    let timer;

    async function sync() {
      const version = listVersion.current;
      try {
        const snapshot = await requestChat(null, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setNickname(snapshot.guestNickname);
        if (version === listVersion.current) {
          setRooms(
            snapshot.rooms.map((room) => ({
              ...room,
              ownerKey:
                roomOwners.current.get(room.token) ?? readOwnerKey(room.token),
            })),
          );
        }
        setListError("");
      } catch (error) {
        if (controller.signal.aborted) return;
        setListError(error.message || "채팅방 목록을 불러오지 못했어요.");
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(sync, 2000);
      }
    }

    sync();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [online, roomOwners]);

  async function deleteRoom(event) {
    event.preventDefault();
    if (!target?.ownerKey || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await requestChat(target.token, {
        method: "DELETE",
        input: { ownerKey: target.ownerKey },
      });
      listVersion.current += 1;
      roomOwners.current.delete(target.token);
      try {
        localStorage.removeItem(ownerStorageKey(target.token));
      } catch {}
      setRooms((current) =>
        current.filter((room) => room.token !== target.token),
      );
      deleteDialog.current?.close();
    } catch (error) {
      setDeleteError(error.message || "채팅방을 삭제하지 못했어요.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="lobby" aria-labelledby="lobby-title">
      <header className="room-header">
        <h1 id="lobby-title">채팅방 목록</h1>
        <button className="add-button" onClick={onAdd} disabled={!online}>
          <Plus size={17} /> 채팅방 추가
        </button>
      </header>
      <div className="lobby-content">
        {!online ? (
          <EmptyState
            title="Supabase 연결이 필요해요"
            detail="배포 환경에 Supabase URL과 시크릿 키를 설정해 주세요."
          />
        ) : (
          <>
            {listError && (
              <p className="lobby-error" role="status">
                {listError}
              </p>
            )}
            {rooms?.length > 0 ? (
              <ul className="room-list">
                {rooms.map((room) => (
                  <li className="room-row" key={room.token}>
                    <a className="room-link" href={`#${room.token}`}>
                      <MessageCircle size={19} aria-hidden="true" />
                      <span className="room-link-title">{room.title}</span>
                      <ChevronRight
                        className="room-link-arrow"
                        size={17}
                        aria-hidden="true"
                      />
                    </a>
                    {room.ownerKey && (
                      <button
                        className="room-delete-button"
                        aria-label={`${room.title} 삭제`}
                        onClick={() => {
                          setTarget(room);
                          setDeleteError("");
                          deleteDialog.current.showModal();
                        }}
                      >
                        <Trash2 size={17} aria-hidden="true" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              !listError && (
                <EmptyState
                  title={
                    rooms
                      ? "아직 채팅방이 없어요"
                      : "채팅방 목록을 불러오는 중이에요"
                  }
                  detail={
                    rooms ? "채팅방을 만들어 대화를 시작해 보세요." : undefined
                  }
                />
              )
            )}
          </>
        )}
      </div>
      <GuestIdentity nickname={nickname} />
      <dialog
        ref={deleteDialog}
        aria-labelledby="delete-room-heading"
        aria-describedby="delete-room-detail"
        onClose={(event) => {
          if (!event.currentTarget.open) setTarget(null);
        }}
        onCancel={(event) => {
          if (deleting) event.preventDefault();
        }}
      >
        <form className="dialog-content" onSubmit={deleteRoom}>
          <h2 id="delete-room-heading">채팅방 삭제</h2>
          <p id="delete-room-detail">
            ‘{target?.title}’ 방과 대화 내용이 삭제됩니다.
          </p>
          {deleteError && (
            <p className="form-error" role="alert">
              {deleteError}
            </p>
          )}
          <div className="dialog-actions">
            <button
              className="cancel-button"
              type="button"
              autoFocus
              disabled={deleting}
              onClick={() => deleteDialog.current.close()}
            >
              취소
            </button>
            <button className="delete-button" disabled={deleting || !target}>
              {deleting ? "삭제 중…" : "삭제"}
            </button>
          </div>
        </form>
      </dialog>
    </section>
  );
}

function Room({ token, roomOwners }) {
  const [title, setTitle] = useState("");
  const [nickname, setNickname] = useState("");
  const [messages, setMessages] = useState([]);
  const [visibleMessages, addOptimisticMessage] = useOptimistic(messages, (current, pending) =>
    current.some((message) => message.id === pending.id) ? current : [...current, pending],
  );
  const [connection, setConnection] = useState("연결 중");
  const [connectionError, setConnectionError] = useState("");
  const [ownerKey, setOwnerKey] = useState(null);
  const [showGuests, setShowGuests] = useState(false);
  const [guestLabelsPublic, setGuestLabelsPublic] = useState(false);
  const [changingVisibility, setChangingVisibility] = useState(false);
  const [visibilityError, setVisibilityError] = useState("");
  const messageList = useRef(null);
  const stickyScroll = useRef(true);
  const writeVersion = useRef(0);
  const lastMessage = visibleMessages.at(-1)?.id;
  const revealOwnerKey = showGuests ? ownerKey : null;

  useEffect(() => {
    setOwnerKey(roomOwners.current.get(token) ?? readOwnerKey(token));
  }, [token, roomOwners]);

  useEffect(() => {
    const controller = new AbortController();
    let timer;

    async function sync() {
      const version = writeVersion.current;
      let retry = true;
      try {
        const snapshot = await requestChat(token, {
          signal: controller.signal,
          ownerKey: revealOwnerKey,
        });
        if (controller.signal.aborted) return;
        setNickname(snapshot.guestNickname);
        if (version === writeVersion.current) {
          setMessages(snapshot.messages);
          setGuestLabelsPublic(snapshot.guestLabelsPublic);
        }
        setTitle(snapshot.title);
        setConnection("공유 중");
        setConnectionError("");
      } catch (error) {
        if (controller.signal.aborted) return;
        retry = error.status !== 404;
        if (!retry) setMessages([]);
        setConnection(retry ? "재연결 중" : "입장 불가");
        setConnectionError(error.message || "채팅방에 연결할 수 없어요.");
      } finally {
        if (retry && !controller.signal.aborted)
          timer = window.setTimeout(sync, 2000);
      }
    }

    sync();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [token, revealOwnerKey]);

  useEffect(() => {
    if (stickyScroll.current)
      messageList.current.scrollTop = messageList.current.scrollHeight;
  }, [lastMessage]);

  async function saveMessageAction(input, sender) {
    stickyScroll.current = true;
    addOptimisticMessage({
      id: input.id,
      body: input.body,
      sender,
      created_at: new Date().toISOString(),
      guestLabel: nickname || undefined,
    });
    const saved = await requestChat(token, {
      method: "POST",
      input,
      ownerKey: revealOwnerKey,
    });
    writeVersion.current += 1;
    startTransition(() => {
      setMessages((current) => {
        if (current.some((message) => message.id === saved.id)) return current;
        return [...current, saved].sort(
          (a, b) =>
            a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
        );
      });
    });
  }

  async function togglePublicGuests() {
    if (!ownerKey || changingVisibility) return;
    setChangingVisibility(true);
    setVisibilityError("");
    try {
      const updated = await requestChat(token, {
        method: "PATCH",
        ownerKey,
        input: { guestLabelsPublic: !guestLabelsPublic },
      });
      writeVersion.current += 1;
      setGuestLabelsPublic(updated.guestLabelsPublic);
    } catch (error) {
      setVisibilityError(error.message || "공개 설정을 바꾸지 못했어요.");
    } finally {
      setChangingVisibility(false);
    }
  }

  return (
    <section className="chat-panel" aria-labelledby="room-title">
      <header className="room-header">
        <h1 id="room-title">{title || "채팅방"}</h1>
        <span className="status" role="status">
          {connection}
        </span>
      </header>
      {ownerKey && (
        <div
          className="guest-controls"
          role="group"
          aria-label="보낸 사람 구분"
        >
          <button
            type="button"
            className="guest-toggle"
            aria-pressed={showGuests}
            onClick={() => setShowGuests(!showGuests)}
          >
            나만 보기
          </button>
          <button
            type="button"
            className="guest-toggle"
            aria-pressed={guestLabelsPublic}
            disabled={changingVisibility || connection !== "공유 중"}
            onClick={togglePublicGuests}
          >
            모두에게 표시
          </button>
          {visibilityError && (
            <p className="form-error" role="alert">
              {visibilityError}
            </p>
          )}
        </div>
      )}
      <div
        className="messages"
        ref={messageList}
        role="log"
        aria-label="채팅 메시지"
        tabIndex={0}
        onScroll={(event) => {
          const list = event.currentTarget;
          stickyScroll.current =
            list.scrollHeight - list.scrollTop - list.clientHeight < 80;
        }}
      >
        {visibleMessages.length === 0 && (
          <EmptyState
            title={
              connectionError ||
              (connection === "공유 중"
                ? "아직 메시지가 없어요"
                : "채팅방에 연결하는 중이에요")
            }
          />
        )}
        {visibleMessages.map((message, index) => {
          const { sender, body, created_at, guestLabel } = message;
          if (!sender) return null;
          const day = dateFormat.format(new Date(created_at));
          const previous = visibleMessages[index - 1];
          const showDay =
            !previous ||
            day !== dateFormat.format(new Date(previous.created_at));
          return (
            <div key={message.id}>
              {showDay && (
                <div className="day">
                  <span>{day}</span>
                </div>
              )}
              <article className="message">
                <Avatar person={sender} />
                <div className="message-content">
                  <div className="message-name">
                    {sender.name}
                    {(showGuests || guestLabelsPublic) &&
                      guestLabel !== undefined && (
                        <span className="guest-label">
                          {guestLabel ?? "기록 없음"}
                        </span>
                      )}
                  </div>
                  <div className="bubble-row">
                    <p className="bubble">{body}</p>
                    <time dateTime={created_at}>
                      {timeFormat.format(new Date(created_at))}
                    </time>
                  </div>
                </div>
              </article>
            </div>
          );
        })}
      </div>
      <GuestIdentity nickname={nickname} />
      <Composer connected={connection === "공유 중"} sendAction={saveMessageAction} />
    </section>
  );
}

function Composer({ connected, sendAction }) {
  const [selected, setSelected] = useState(people[0]);
  const [draft, setDraft] = useState("");
  const [sendError, setSendError] = useState("");
  const [sending, startSending] = useTransition();
  const [pickerOpen, setPickerOpen] = useState(false);
  const textarea = useRef(null);
  const picker = useRef(null);
  const retry = useRef(null);

  useEffect(() => {
    if (!pickerOpen) return;
    const closeOutside = (event) => {
      if (!picker.current?.contains(event.target)) setPickerOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [pickerOpen]);

  function send(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!connected || !selected || !body || sending) return;

    const previous = retry.current;
    const sender = selected.name;
    const id =
      previous?.body === body && previous.sender === sender
        ? previous.id
        : crypto.randomUUID();
    retry.current = { body, sender, id };
    setSendError("");
    startSending(async () => {
      try {
        await sendAction({ type: "message", body, sender, id }, selected);
        retry.current = null;
        setDraft((current) => (current === draft ? "" : current));
        textarea.current?.focus();
      } catch (error) {
        setSendError(error.message || "메시지를 보내지 못했어요.");
      }
    });
  }

  return (
    <form className="composer" onSubmit={send}>
      {sendError && (
        <p className="form-error" role="alert">
          {sendError}
        </p>
      )}
      <div className="composer-row">
        <div
          className="picker"
          ref={picker}
          onKeyDown={(event) => {
            if (event.key === "Escape" && pickerOpen) {
              setPickerOpen(false);
              picker.current.querySelector(".picker-trigger").focus();
            }
          }}
        >
          <button
            type="button"
            className="picker-trigger"
            aria-expanded={pickerOpen}
            aria-controls={pickerOpen ? "sender-options" : undefined}
            aria-label={`보내는 사람 선택${selected ? `, 현재 ${selected.name}` : ""}`}
            onClick={() => setPickerOpen(!pickerOpen)}
            disabled={!selected}
          >
            {selected && <Avatar person={selected} small />}
            <span>{selected?.name ?? "사람 선택"}</span>
            <ChevronUp size={15} />
          </button>
          {pickerOpen && (
            <div className="picker-menu" id="sender-options">
              <p>보내는 사람</p>
              {people.map((person) => (
                <button
                  type="button"
                  key={person.name}
                  aria-pressed={selected === person}
                  onClick={() => {
                    setSelected(person);
                    setPickerOpen(false);
                    textarea.current.focus();
                  }}
                >
                  <Avatar person={person} small />
                  <span>{person.name}</span>
                  {selected === person && <Check size={15} />}
                </button>
              ))}
            </div>
          )}
        </div>
        <textarea
          ref={textarea}
          rows={1}
          maxLength={2000}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label="메시지"
          placeholder="메시지를 입력하세요"
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing &&
              event.keyCode !== 229
            ) {
              event.preventDefault();
              event.currentTarget.form.requestSubmit();
            }
          }}
        />
        <button
          className="send-button"
          aria-label="메시지 보내기"
          disabled={!connected || !selected || !draft.trim() || sending}
        >
          전송
        </button>
      </div>
    </form>
  );
}

export default function Chat({ online }) {
  const [token, setToken] = useState(null);
  const [title, setTitle] = useState("");
  const [addError, setAddError] = useState("");
  const [adding, setAdding] = useState(false);
  const addDialog = useRef(null);
  const pendingRoom = useRef(null);
  const roomOwners = useRef(new Map());

  useEffect(() => {
    function followLink() {
      const hash = window.location.hash.slice(1);
      setToken(roomTokenPattern.test(hash) ? hash.toLowerCase() : "");
    }
    followLink();
    window.addEventListener("hashchange", followLink);
    return () => window.removeEventListener("hashchange", followLink);
  }, []);

  async function createRoom(event) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!online || !cleanTitle || adding) return;

    const previous = pendingRoom.current;
    const attempt =
      previous?.title === cleanTitle
        ? previous
        : {
            token: crypto.randomUUID(),
            title: cleanTitle,
            ownerKey: crypto.randomUUID(),
          };
    pendingRoom.current = attempt;
    roomOwners.current.set(attempt.token, attempt.ownerKey);
    try {
      localStorage.setItem(ownerStorageKey(attempt.token), attempt.ownerKey);
    } catch {}
    setAdding(true);
    setAddError("");
    try {
      await requestChat(attempt.token, {
        method: "POST",
        input: { type: "room", title: cleanTitle, ownerKey: attempt.ownerKey },
      });
      pendingRoom.current = null;
      addDialog.current.close();
      window.location.hash = attempt.token;
    } catch (error) {
      if (error.status === 409) pendingRoom.current = null;
      setAddError(error.message || "채팅방을 만들지 못했어요.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="shell">
      <header className="site-header">
        <div className="brand">누가 누구게</div>
        {online && token && (
          <a className="back-link" href="#">
            <ArrowLeft size={16} /> 채팅방 목록
          </a>
        )}
      </header>

      <main className="workspace">
        {token === null ? null : online && token ? (
          <Room key={token} token={token} roomOwners={roomOwners} />
        ) : (
          <RoomList
            online={online}
            roomOwners={roomOwners}
            onAdd={() => {
              setTitle("");
              setAddError("");
              addDialog.current.showModal();
            }}
          />
        )}
      </main>

      <dialog
        ref={addDialog}
        aria-labelledby="add-room-heading"
        onCancel={(event) => {
          if (adding) event.preventDefault();
        }}
      >
        <form className="dialog-content" onSubmit={createRoom}>
          <div className="dialog-heading">
            <h2 id="add-room-heading">채팅방 추가</h2>
            <button
              className="close-button"
              aria-label="닫기"
              type="button"
              disabled={adding}
              onClick={() => addDialog.current.close()}
            >
              <X size={20} />
            </button>
          </div>
          <label htmlFor="room-name">채팅방 제목</label>
          <input
            id="room-name"
            autoFocus
            required
            maxLength={maxRoomTitleLength}
            value={title}
            disabled={adding}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="예: 주말 약속"
          />
          {addError && (
            <p className="form-error" role="alert">
              {addError}
            </p>
          )}
          <button className="add-button" disabled={adding || !title.trim()}>
            <Plus size={18} />
            {adding ? "만드는 중…" : "채팅방 만들기"}
          </button>
        </form>
      </dialog>
    </div>
  );
}
