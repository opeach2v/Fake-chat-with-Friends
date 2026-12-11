# 우리끼리

제목으로 채팅방을 만들고, 홈의 채팅방 목록에서 방을 골라 대화할 수 있습니다. 누구든 발신자 목록에서 고른 이름으로 메시지를 보낼 수 있습니다.

## 로컬에서 실행하기

Node.js 20.9 이상에서 실행합니다. Windows PowerShell에서 `npm` 실행이 차단되면 `npm.cmd`를 사용하세요.

```sh
npm ci
npm run dev
```

아래 배포 안내의 Supabase SQL을 실행하고, `.env.local`에 `SUPABASE_URL`과 `SUPABASE_SECRET_KEY`를 설정합니다. 환경 변수를 바꾼 뒤 개발 서버를 재시작하고 `http://localhost:3000`을 엽니다.

- 주황색 **채팅방 추가**를 눌러 제목을 입력합니다. 다른 사람은 홈의 **채팅방 목록**에서 제목을 눌러 입장합니다.
- 목록의 휴지통 버튼으로 방과 대화 내용을 삭제할 수 있습니다. 삭제 키는 방을 만든 브라우저에 저장되며, 기능이 추가된 이후 만든 방부터 버튼이 표시됩니다.
- 입력칸 왼쪽에서 위로 열리는 목록을 눌러 보낼 사람을 고릅니다.
- 보낼 이름은 [`app/people.js`](app/people.js)의 배열에서 수정합니다. 이름은 서로 다르게 입력하고 24자 이내로 지정하세요.
- `Enter`로 보내고 `Shift` + `Enter`로 줄을 바꿉니다. 내가 보낸 메시지도 같은 방식으로 왼쪽에 표시됩니다.
- 채팅방 목록 아래와 채팅 입력칸 위에서 자동으로 정해진 **내 닉네임**을 볼 수 있습니다. 같은 브라우저에서 쿠키를 유지하면 닉네임이 유지됩니다.
- 방을 만든 브라우저에서 **나만 보기**를 켜면 자기 화면에 발신자의 게스트 닉네임이 붙습니다. **모두에게 표시**를 켜면 같은 방에 들어온 모든 사람에게 표시되며, 끄면 다시 숨겨집니다. 두 설정은 기본값이 꺼짐입니다. 기존 메시지는 저장되어 있던 게스트 표시를 유지합니다.

## Vercel에서 친구들과 쓰기

1. Supabase SQL Editor에서 최신 [`supabase/schema.sql`](supabase/schema.sql)을 실행합니다. 이미 기존 채팅 테이블이 있는 프로젝트에도 같은 파일을 실행할 수 있습니다.
2. Vercel에서 이 프로젝트가 들어 있는 Git 저장소를 가져오고 프레임워크로 Next.js를 사용합니다.
3. Vercel 프로젝트의 **Settings → Environment Variables**에서 `SUPABASE_URL`에 프로젝트 URL을, `SUPABASE_SECRET_KEY`에 Supabase의 서버용 Secret key(`sb_secret_...`)를 등록합니다. 로컬에서 공유 모드를 테스트할 때는 [`.env.example`](.env.example)을 참고해 `.env.local`을 작성하고 개발 서버를 다시 켭니다.
4. 환경 변수를 추가한 뒤 배포합니다. 이미 배포한 경우에는 다시 배포하세요. 친구들은 같은 사이트 주소에서 방 목록을 볼 수 있습니다.

Vercel의 Next.js API가 Supabase에 방 제목과 대화를 저장합니다. 홈의 방 목록과 다른 기기의 메시지는 약 2초 간격으로 갱신되며, 방에는 최근 메시지 300개가 표시됩니다. 사이트에 접속한 사람은 누구나 목록의 방에 들어갈 수 있습니다. 이전에 초대 링크로만 공유한 방은 기존 주소로 열 수 있습니다.

[Supabase Data API](https://supabase.com/docs/guides/api) · [Vercel 환경 변수 설정](https://vercel.com/docs/environment-variables/managing-environment-variables)
