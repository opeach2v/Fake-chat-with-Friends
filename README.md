# 우리끼리

등록한 사람의 이름으로 메시지를 보내는 작은 대화방입니다. 한 사람이 여러 이름을 번갈아 쓸 수 있고, 같은 초대 링크를 연 친구들은 등록한 사람과 대화 내용을 함께 봅니다.

## 내 브라우저에서 체험하기

Node.js 20.9 이상에서 실행합니다. Windows PowerShell에서 `npm` 실행이 차단되면 `npm.cmd`를 사용하세요.

```sh
npm ci
npm run dev
```

브라우저에서 `http://localhost:3000`을 엽니다. Supabase 환경 변수를 설정하기 전에는 예시 대화가 있는 체험 모드로 열리고, 추가한 사람과 메시지는 그 브라우저에 저장됩니다.

- 주황색 **사람 추가**를 눌러 이름을 등록합니다.
- 입력칸 왼쪽에서 위로 열리는 목록을 눌러 보낼 사람을 고릅니다.
- `Enter`로 보내고 `Shift` + `Enter`로 줄을 바꿉니다. 보낸 메시지도 선택한 사람의 이름과 아바타로 표시됩니다.

## Vercel에서 친구들과 쓰기

1. Supabase 프로젝트를 만들고 SQL Editor에서 [`supabase/schema.sql`](supabase/schema.sql)을 실행합니다.
2. Vercel에서 이 프로젝트가 들어 있는 Git 저장소를 가져오고 프레임워크로 Next.js를 사용합니다.
3. Vercel 프로젝트의 **Settings → Environment Variables**에서 `SUPABASE_URL`에 프로젝트 URL을, `SUPABASE_SECRET_KEY`에 Supabase의 서버용 Secret key(`sb_secret_...`)를 등록합니다. 로컬에서 공유 모드를 테스트할 때는 [`.env.example`](.env.example)을 참고해 `.env.local`을 작성하고 개발 서버를 다시 켭니다.
4. 환경 변수를 추가한 뒤 배포합니다. 이미 배포한 경우에는 다시 배포하세요. 배포 주소를 열면 새 방이 만들어집니다. **친구 초대**로 복사한 링크를 친구에게 보내고, 다시 입장할 때도 같은 전체 링크를 사용하세요.

별도의 서버를 직접 운영할 필요 없이 Vercel의 Next.js API가 Supabase에 대화를 저장합니다. 방에는 최근 메시지 300개가 표시되며, 다른 기기의 메시지와 사람 목록은 약 2초 간격으로 갱신됩니다. 링크를 가진 사람은 로그인 없이 대화를 보고 등록된 모든 이름으로 보낼 수 있습니다.

[Supabase Data API](https://supabase.com/docs/guides/api) · [Vercel 환경 변수 설정](https://vercel.com/docs/environment-variables/managing-environment-variables)
