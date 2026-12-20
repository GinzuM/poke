'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Sparkles, LogIn, UserPlus } from 'lucide-react';
import { getSupabase } from '@/lib/supabase/client';
import { AvatarPreviewCanvas } from '@/components/avatar/AvatarPreviewCanvas';
import { DEFAULT_AVATAR } from '@/lib/catalog';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) router.replace('/home');
    });
  }, [router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const supabase = getSupabase();
      if (mode === 'login') {
        const { error: signErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signErr) throw signErr;
        router.replace('/home');
      } else {
        const { data, error: upErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { username: username.trim() } },
        });
        if (upErr) throw upErr;
        if (data.session) {
          router.replace('/home');
        } else {
          setMessage('Conta criada! Confirme o e-mail para entrar.');
        }
      }
    } catch (err: any) {
      setError(err.message || 'Falha na autenticação.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#090914]">
      {/* Palco 3D de fundo */}
      <div className="absolute inset-0">
        <AvatarPreviewCanvas
          config={{
            ...DEFAULT_AVATAR,
            skin: '#ffc9a3',
            hair: 'hair_bob',
            hairColor: 'color_purple',
            top: 'top_bomber',
            bottom: 'bottom_shorts',
            shoes: 'shoe_high_tops',
            accessory: 'acc_headphones',
          }}
          fullStage
          shiftLeft
        />
      </div>

      {/* Overlay de Login */}
      <div className="relative z-10 h-full w-full flex items-center justify-center md:justify-end px-4 md:px-14 overflow-y-auto py-4">
        <div className="bp-login-card w-full max-w-sm max-h-[92dvh] overflow-y-auto overscroll-contain game-scroll arcade-glass rounded-3xl p-5 space-y-4">
          <div className="text-center space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-600/25 border border-violet-400/40 text-[11px] font-black text-violet-200 uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" /> PartyPoke
            </div>
            <h1 className="text-xl font-black tracking-tight">Entre no Palco 3D</h1>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/45">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`py-2 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 transition ${
                mode === 'login' ? 'bg-violet-600 text-white' : 'text-zinc-400'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" /> Entrar
            </button>
            <button
              type="button"
              onClick={() => setMode('signup')}
              className={`py-2 rounded-lg text-xs font-black flex items-center justify-center gap-1.5 transition ${
                mode === 'signup' ? 'bg-violet-600 text-white' : 'text-zinc-400'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" /> Criar Conta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-2.5">
            {mode === 'signup' && (
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Apelido (ex: Ginzu)"
                maxLength={20}
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/10 text-xs font-semibold focus:outline-none focus:border-violet-400"
              />
            )}

            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-mail"
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/10 text-xs font-semibold focus:outline-none focus:border-violet-400"
            />

            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Senha (mín. 6 caracteres)"
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/10 text-xs font-semibold focus:outline-none focus:border-violet-400"
            />

            {error && (
              <div className="p-2 rounded-xl bg-red-950/70 border border-red-500/40 text-[11px] text-red-200">
                {error}
              </div>
            )}
            {message && (
              <div className="p-2 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-[11px] text-emerald-200">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl arcade-btn-gold font-black text-xs uppercase tracking-wider disabled:opacity-50"
            >
              {loading ? 'Conectando...' : mode === 'login' ? 'Jogar' : 'Cadastrar'}
            </button>
          </form>

          <p className="text-center text-[10px] leading-relaxed text-zinc-400">
            🔒 Privacidade: seu e-mail é usado só para login e para salvar seu
            progresso no jogo. Nada de spam, propaganda ou venda dos seus dados.
          </p>
        </div>
      </div>
    </main>
  );
}
