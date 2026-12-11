import { createHash } from 'node:crypto';
import { maxRoomTitleLength, roomTokenPattern } from '../../chat-settings';
import { people } from '../../people';

const messageFields = 'id,body,created_at,sender_name,sender_color,chat_people(name,color)';
const reply = (data, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});

function hashToken(token) {
  return createHash('sha256').update(token.toLowerCase()).digest('hex');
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
        Prefer: 'resolution=ignore-duplicates,return=representation',
      }),
      ...(method === 'DELETE' && { Prefer: 'return=representation' }),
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

function formatMessage({ id, body, created_at, sender_name, sender_color, chat_people }) {
  const sender = sender_name ? { name: sender_name, color: sender_color } : chat_people;
  return { id, body, created_at, sender };
}

function findRoom(room, ownerHash) {
  return database('chat_rooms', {
    room: `eq.${room}`, select: 'title', ...(ownerHash && { owner_key_hash: `eq.${ownerHash}` }),
  });
}

const missingRoom = () => reply({ error: '채팅방을 찾을 수 없어요.' }, 404);

export async function GET(request) {
  const token = request.headers.get('x-chat-room');
  if (token !== null && !roomTokenPattern.test(token)) {
    return reply({ error: '채팅방 주소를 확인해 주세요.' }, 400);
  }

  try {
    if (token === null) {
      const rooms = await database('chat_rooms', {
        public_id: 'not.is.null', select: 'token:public_id,title', order: 'created_at.desc,public_id.desc',
      });
      return reply({ rooms });
    }

    const room = hashToken(token);
    const [[savedRoom], messages] = await Promise.all([
      findRoom(room),
      database('chat_messages', {
        room: `eq.${room}`, select: messageFields, order: 'created_at.desc,id.desc', limit: '300',
      }),
    ]);
    if (!savedRoom) return missingRoom();
    return reply({ title: savedRoom.title, messages: messages.reverse().map(formatMessage) });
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
      return existing ? reply(existing) : reply({ error: '이미 사용 중인 채팅방 주소예요.' }, 409);
    }

    const body = typeof input?.body === 'string' ? input.body.trim() : '';
    const sender = people.find((person) => person.name === input?.sender);
    if (input?.type !== 'message' || typeof input.id !== 'string' || !roomTokenPattern.test(input.id)
        || !sender || !body || body.length > 2000) {
      return reply({ error: '보내는 사람과 메시지를 확인해 주세요.' }, 400);
    }

    const [savedRoom] = await findRoom(room);
    if (!savedRoom) return missingRoom();
    const id = input.id.toLowerCase();
    const [created] = await database('chat_messages', { on_conflict: 'room,id', select: messageFields }, {
      method: 'POST', body: { room, id, body, sender_name: sender.name, sender_color: sender.color },
    });
    if (created) return reply(formatMessage(created), 201);

    const [saved] = await database('chat_messages', { room: `eq.${room}`, id: `eq.${id}`, select: messageFields });
    if (!saved) return reply({ error: '메시지를 저장하지 못했어요.' }, 503);
    return reply(formatMessage(saved));
  } catch (error) {
    return reply({ error: error.name === 'Error' ? error.message : '저장하지 못했어요. 잠시 후 다시 시도해 주세요.' }, 503);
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
