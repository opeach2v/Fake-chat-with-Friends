import { createHash, randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { maxRoomTitleLength, roomTokenPattern } from '../../chat-settings';
import { people } from '../../people';
import { guestNickname } from './guest-nickname';

const messageFields = 'id,body,created_at,sender_name,sender_color,guest_key,guest_nickname,chat_people(name,color)';
const guestCookie = 'urikkiri_guest';
const reply = (data, status = 200) => NextResponse.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});

function hashToken(token) {
  return createHash('sha256').update(token.toLowerCase()).digest('hex');
}

function browserGuest(request) {
  const cookie = request.cookies.get(guestCookie)?.value;
  return cookie && roomTokenPattern.test(cookie) ? cookie.toLowerCase() : randomUUID();
}

function withGuest(response, request, guest) {
  if (request.cookies.get(guestCookie)?.value !== guest) {
    response.cookies.set(guestCookie, guest, {
      httpOnly: true,
      secure: request.nextUrl.protocol === 'https:',
      sameSite: 'lax',
      path: '/api/chat',
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return response;
}

function guestOwnerHash(request) {
  const key = request.headers.get('x-chat-room-owner');
  return key && roomTokenPattern.test(key) ? hashToken(key) : null;
}

async function database(table, params, { method = 'GET', body } = {}) {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    throw new Error('Supabase 환경 변수를 설정해 주세요.');
  }

  const url = new URL(`/rest/v1/${table}`, SUPABASE_URL);
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, {
    method,
    headers: {
      apikey: SUPABASE_SECRET_KEY,
      ...(body && {
        'Content-Type': 'application/json',
      }),
      ...(method === 'POST' && { Prefer: 'resolution=ignore-duplicates,return=representation' }),
      ...((method === 'PATCH' || method === 'DELETE') && { Prefer: 'return=representation' }),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    if (['PGRST200', 'PGRST204', 'PGRST205', '42703', '42P01'].includes(detail?.code)) {
      throw new Error('Supabase SQL Editor에서 최신 schema.sql을 실행해 주세요.');
    }
    throw new Error('Supabase에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
  }
  return response.json();
}

function formatMessage({ id, body, created_at, sender_name, sender_color, chat_people, guest_key, guest_nickname }, revealGuest) {
  const sender = sender_name ? { name: sender_name, color: sender_color } : chat_people;
  return {
    id, body, created_at, sender,
    ...(revealGuest && { guestLabel: guest_nickname ?? (guest_key ? `게스트 ${guest_key.slice(0, 8).toUpperCase()}` : null) }),
  };
}

function findRoom(room, ownerHash) {
  return database('chat_rooms', {
    room: `eq.${room}`, select: 'title,owner_key_hash,guest_labels_public',
    ...(ownerHash && { owner_key_hash: `eq.${ownerHash}` }),
  });
}

function canRevealGuest(room, ownerHash) {
  return room.guest_labels_public || Boolean(ownerHash && ownerHash === room.owner_key_hash);
}

const missingRoom = () => reply({ error: '채팅방을 찾을 수 없어요.' }, 404);

export async function GET(request) {
  const token = request.headers.get('x-chat-room');
  if (token !== null && !roomTokenPattern.test(token)) {
    return reply({ error: '채팅방 주소를 확인해 주세요.' }, 400);
  }

  try {
    const guest = browserGuest(request);
    if (token === null) {
      const rooms = await database('chat_rooms', {
        public_id: 'not.is.null', select: 'token:public_id,title', order: 'created_at.desc,public_id.desc',
      });
      return withGuest(reply({ rooms, guestNickname: guestNickname(guest) }), request, guest);
    }

    const room = hashToken(token);
    const ownerHash = guestOwnerHash(request);
    const [[savedRoom], messages] = await Promise.all([
      findRoom(room),
      database('chat_messages', {
        room: `eq.${room}`, select: messageFields,
        order: 'created_at.desc,id.desc', limit: '300',
      }),
    ]);
    if (!savedRoom) return missingRoom();
    const revealGuest = canRevealGuest(savedRoom, ownerHash);
    return withGuest(reply({
      title: savedRoom.title,
      guestNickname: guestNickname(guest),
      guestLabelsPublic: savedRoom.guest_labels_public,
      messages: messages.reverse().map((message) => formatMessage(message, revealGuest)),
    }), request, guest);
  } catch (error) {
    return reply({ error: error.name === 'Error' ? error.message : '채팅방에 연결할 수 없어요.' }, 503);
  }
}

export async function POST(request) {
  const token = request.headers.get('x-chat-room');
  if (!token || !roomTokenPattern.test(token)) return reply({ error: '채팅방 주소를 확인해 주세요.' }, 400);

  const room = hashToken(token);
  const input = await request.json().catch(() => null);
  try {
    if (input?.type === 'room') {
      const title = typeof input.title === 'string' ? input.title.trim() : '';
      if (!title || title.length > maxRoomTitleLength) {
        return reply({ error: '방 제목을 1~60자로 입력해 주세요.' }, 400);
      }
      if (typeof input.ownerKey !== 'string' || !roomTokenPattern.test(input.ownerKey)
          || input.ownerKey.toLowerCase() === token.toLowerCase()) {
        return reply({ error: '채팅방 관리 키를 확인해 주세요.' }, 400);
      }
      const ownerHash = hashToken(input.ownerKey);
      const [created] = await database('chat_rooms', { on_conflict: 'room', select: 'title' }, {
        method: 'POST', body: { room, title, public_id: token.toLowerCase(), owner_key_hash: ownerHash },
      });
      if (created) return reply(created, 201);
      const [existing] = await findRoom(room, ownerHash);
      return existing ? reply({ title: existing.title }) : reply({ error: '이미 사용 중인 채팅방 주소예요.' }, 409);
    }

    const body = typeof input?.body === 'string' ? input.body.trim() : '';
    const sender = people.find((person) => person.name === input?.sender);
    if (input?.type !== 'message' || typeof input.id !== 'string' || !roomTokenPattern.test(input.id)
        || !sender || !body || body.length > 2000) {
      return reply({ error: '보내는 사람과 메시지를 확인해 주세요.' }, 400);
    }

    const [savedRoom] = await findRoom(room);
    if (!savedRoom) return missingRoom();
    const guest = browserGuest(request);
    const revealGuest = canRevealGuest(savedRoom, guestOwnerHash(request));
    const id = input.id.toLowerCase();
    const [created] = await database('chat_messages', { on_conflict: 'room,id', select: messageFields }, {
      method: 'POST', body: {
        room, id, body, sender_name: sender.name, sender_color: sender.color,
        guest_key: hashToken(`${room}:${guest}`),
        guest_nickname: guestNickname(guest),
      },
    });
    if (created) return withGuest(reply(formatMessage(created, revealGuest), 201), request, guest);

    const [saved] = await database('chat_messages', { room: `eq.${room}`, id: `eq.${id}`, select: messageFields });
    if (!saved) return reply({ error: '메시지를 저장하지 못했어요.' }, 503);
    return withGuest(reply(formatMessage(saved, revealGuest)), request, guest);
  } catch (error) {
    return reply({ error: error.name === 'Error' ? error.message : '저장하지 못했어요. 잠시 후 다시 시도해 주세요.' }, 503);
  }
}

export async function PATCH(request) {
  const token = request.headers.get('x-chat-room');
  if (!token || !roomTokenPattern.test(token)) return reply({ error: '채팅방 주소를 확인해 주세요.' }, 400);

  const ownerHash = guestOwnerHash(request);
  const forbidden = () => reply({ error: '방장만 공개 설정을 바꿀 수 있어요.' }, 403);
  if (!ownerHash) return forbidden();

  const input = await request.json().catch(() => null);
  if (typeof input?.guestLabelsPublic !== 'boolean') {
    return reply({ error: '공개 설정 값을 확인해 주세요.' }, 400);
  }

  try {
    const [updated] = await database('chat_rooms', {
      room: `eq.${hashToken(token)}`, owner_key_hash: `eq.${ownerHash}`, select: 'guest_labels_public',
    }, {
      method: 'PATCH', body: { guest_labels_public: input.guestLabelsPublic },
    });
    if (!updated) return forbidden();
    return reply({ guestLabelsPublic: updated.guest_labels_public });
  } catch (error) {
    return reply({ error: error.name === 'Error' ? error.message : '공개 설정을 바꾸지 못했어요.' }, 503);
  }
}

export async function DELETE(request) {
  const token = request.headers.get('x-chat-room');
  if (!token || !roomTokenPattern.test(token)) return reply({ error: '채팅방 주소를 확인해 주세요.' }, 400);

  const input = await request.json().catch(() => null);
  if (typeof input?.ownerKey !== 'string' || !roomTokenPattern.test(input.ownerKey)) {
    return reply({ error: '채팅방을 만든 브라우저에서만 삭제할 수 있어요.' }, 403);
  }

  try {
    const room = hashToken(token);
    const [removed] = await database('chat_rooms', {
      room: `eq.${room}`, owner_key_hash: `eq.${hashToken(input.ownerKey)}`, select: 'public_id',
    }, { method: 'DELETE' });
    if (!removed) {
      const [existing] = await findRoom(room);
      if (existing) return reply({ error: '채팅방을 만든 브라우저에서만 삭제할 수 있어요.' }, 403);
    }
    return reply({ ok: true });
  } catch (error) {
    return reply({ error: error.name === 'Error' ? error.message : '채팅방을 삭제하지 못했어요.' }, 503);
  }
}
