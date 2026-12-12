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
          options: {
            data: {
              username: username.trim(),
            },
          },
        });
        if (upErr) throw upErr;
        if (data.session) {
          router.replace('/home');
        } else {
          setMessage(
            'Conta criada! Verifique seu e-mail para confirmar (ou desative confirmação de e-mail no Supabase para testes).'
          );
        }
      }
    } catch (err: any) {
      setError(err.message || 'Falha na autenticação.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-[100dvh] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        {/* Showcase 3D */}
        <div className="space-y-3 text-center md:text-left">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-950/70 border border-brand-accent/40 text-xs text-violet-300 font-semibold">
            <Sparkles className="w-3.5 h-3.5" /> BuddyPoke Party MVP
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
            Crie seu Avatar 3D, mande Pokes e dispute o Top 3.
          </h1>
          <p className="text-sm text-zinc-400">
            Lobbies para 4 a 6 jogadores, badges por minigame, loja com moedas virtuais e controles
            nativos para PC e Celular.
          </p>
          <AvatarPreviewCanvas
            config={{ ...DEFAULT_AVATAR, outfit: 'outfit_hoodie', accessory: 'acc_headphones' }}
            heightClass="h-60"
          />
        </div>

        {/* Formulario Auth */}
        <div className="bg-brand-panel border border-brand-border rounded-2xl p-6 space-y-4 shadow-2xl">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-900">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                mode === 'login' ? 'bg-brand-accent text-white' : 'text-zinc-400'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" /> Entrar
            </button>
            <button
              type="button"
              onClick={() => setMode('signup')}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                mode === 'signup' ? 'bg-brand-accent text-white' : 'text-zinc-400'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" /> Criar Conta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'signup' && (
              <div>
                <label className="text-xs text-zinc-400">Apelido inicial (opcional — pode mudar na Home)</label>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Ex: Ginzu"
                  maxLength={20}
                  className="w-full mt-1 px-3 py-2.5 rounded-lg bg-zinc-900 border border-brand-border text-sm focus:outline-none focus:border-brand-accent"
                />
              </div>
            )}

            <div>
              <label className="text-xs text-zinc-400">E-mail</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@email.com"
                className="w-full mt-1 px-3 py-2.5 rounded-lg bg-zinc-900 border border-brand-border text-sm focus:outline-none focus:border-brand-accent"
              />
            </div>

            <div>
              <label className="text-xs text-zinc-400">Senha</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full mt-1 px-3 py-2.5 rounded-lg bg-zinc-900 border border-brand-border text-sm focus:outline-none focus:border-brand-accent"
              />
            </div>

            {error && (
              <div className="p-2.5 rounded-lg bg-red-950/60 border border-red-700 text-xs text-red-200">
                {error}
              </div>
            )}
            {message && (
              <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-700 text-xs text-emerald-200">
                {message}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-brand-accent hover:bg-violet-500 disabled:opacity-50 font-bold text-sm transition"
            >
              {loading
                ? 'Processando...'
                : mode === 'login'
                ? 'Entrar no Hub'
                : 'Cadastrar e Jogar'}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
