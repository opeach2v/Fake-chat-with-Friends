import Chat from './chat';

export const dynamic = 'force-dynamic';

export default function Home() {
  const online = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
  return <Chat online={online} />;
}
