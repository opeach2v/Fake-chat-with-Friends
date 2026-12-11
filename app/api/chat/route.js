import { createHash } from 'node:crypto';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const reply = (data, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'no-store' },
});

function getRoom(request) {
  const token = request.headers.get('x-chat-room');
  return token && uuid.test(token) ? createHash('sha256').update(token).digest('hex') : null;
}

async function database(table, params, body) {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  const url = new URL(`/rest/v1/${table}`, SUPABASE_URL);
  url.search = new URLSearchParams(params).toString();
  return fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: {
      apikey: SUPABASE_SECRET_KEY,
      ...(body && {
        'Content-Type': 'application/json',
        Prefer: 'resolution=ignore-duplicates,return=representation',
      }),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
}

export async function GET(request) {
  const room = getRoom(request);
  if (!room) return reply({ error: '초대 링크를 확인해 주세요.' }, 400);

  try {
    const [people, messages] = await Promise.all([
      database('chat_people', {
        room: `eq.${room}`, select: 'id,name,color,created_at', order: 'created_at.asc,id.asc',
      }),
      database('chat_messages', {
        room: `eq.${room}`, select: 'id,person_id,body,created_at', order: 'created_at.desc,id.desc', limit: '300',
      }),
    ]);
    if (!people.ok || !messages.ok) throw new Error('Read failed');
    return reply({ people: await people.json(), messages: (await messages.json()).reverse() });
  } catch {
    return reply({ error: '대화방에 연결할 수 없어요.' }, 503);
  }
}

export async function POST(request) {
  const room = getRoom(request);
  if (!room) return reply({ error: '초대 링크를 확인해 주세요.' }, 400);

  const input = await request.json().catch(() => null);
  if (typeof input?.id !== 'string' || !uuid.test(input.id)) {
    return reply({ error: '요청을 확인해 주세요.' }, 400);
  }

  let table;
  let record;
  if (input.type === 'person') {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name || name.length > 24 || !Number.isInteger(input.color) || input.color < 0 || input.color > 5) {
      return reply({ error: '이름을 1~24자로 입력해 주세요.' }, 400);
    }
    table = 'chat_people';
    record = { name, color: input.color };
  } else if (input.type === 'message') {
    const body = typeof input.body === 'string' ? input.body.trim() : '';
    if (!body || body.length > 2000 || typeof input.person_id !== 'string' || !uuid.test(input.person_id)) {
      return reply({ error: '보내는 사람과 메시지를 확인해 주세요.' }, 400);
    }
    table = 'chat_messages';
    record = { body, person_id: input.person_id };
  } else {
    return reply({ error: '요청을 확인해 주세요.' }, 400);
  }

  try {
    const select = table === 'chat_people' ? 'id,name,color,created_at' : 'id,person_id,body,created_at';
    const result = await database(table, { on_conflict: 'room,id', select }, { ...record, id: input.id, room });
    if (result.status === 409) return reply({ error: '같은 이름이 있거나 해당 사람을 선택할 수 없어요.' }, 409);
    if (!result.ok) throw new Error('Write failed');
    const [created] = await result.json();
    if (created) return reply(created);

    const existing = await database(table, { room: `eq.${room}`, id: `eq.${input.id}`, select });
    if (!existing.ok) throw new Error('Read after retry failed');
    const [saved] = await existing.json();
    if (!saved) throw new Error('Saved item was missing');
    return reply(saved);
  } catch {
    return reply({ error: '저장하지 못했어요. 잠시 후 다시 시도해 주세요.' }, 503);
  }
}
