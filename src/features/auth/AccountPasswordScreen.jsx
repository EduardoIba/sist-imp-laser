import React, { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { ROUTE_PATH } from '../navigation/screens.js';

export default function AccountPasswordScreen({ api }) {
  const [link] = useState(() => {
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    const type = fragment.get('type');
    const firstAccess = type === 'invite' || type === 'magiclink';
    return {
      firstAccess,
      token: firstAccess || type === 'recovery' ? fragment.get('access_token') : null,
      invalid: Boolean(
        fragment.get('error_code') ||
        query.get('error_code') ||
        fragment.get('error') ||
        query.get('error'),
      ),
    };
  });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState(
    link.invalid
      ? 'Link inválido ou expirado. Se for seu primeiro acesso, peça outro convite ao Master. Para recuperar sua senha, use o formulário abaixo.'
      : '',
  );
  useEffect(() => {
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    try {
      if (link.token) {
        if (fields.get('password') !== fields.get('confirmation')) {
          setMessage('As senhas precisam ser iguais.');
          return;
        }
        await api.setPassword(fields.get('password'), link.token);
        setMessage('Senha definida. Entre com seu nome de usuário.');
        setDone(true);
      } else {
        await api.recoverPassword(fields.get('email'));
        setMessage('Se houver uma conta associada ao e-mail, você receberá um link.');
      }
    } catch (failure) {
      setMessage(
        link.token && failure.status === 401
          ? 'Link expirado. Abra novamente a página para pedir outro link.'
          : failure.message,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_22%_8%,#e4eeff,transparent_55%)] bg-[#f2f5fa] p-4 text-[#172640] sm:p-8 lg:p-12">
      <section
        className="grid min-w-0 place-items-center p-7 sm:p-10 lg:p-16 max-[680px]:px-5 max-[680px]:py-6.25"
        aria-labelledby="password-title"
      >
        <div className="w-full max-w-[370px] min-w-0">
          <h1
            id="password-title"
            className="mb-2 text-[25px] leading-[1.15] tracking-[-0.04em] sm:text-[32px]"
          >
            {link.token ? 'Definir senha' : 'Recuperar acesso'}
          </h1>
          {message && <p role="status">{message}</p>}
          {!done && (
            <form className="grid gap-4" onSubmit={submit}>
              {link.token ? (
                <>
                  <label>
                    Nova senha
                    <Input
                      autoComplete="new-password"
                      name="password"
                      type="password"
                      minLength={8}
                      required
                    />
                  </label>
                  <label>
                    Confirme a senha
                    <Input
                      autoComplete="new-password"
                      name="confirmation"
                      type="password"
                      minLength={8}
                      required
                    />
                  </label>
                </>
              ) : (
                <label>
                  E-mail da conta
                  <Input autoComplete="email" name="email" type="email" required />
                </label>
              )}
              <Button
                className="mt-[3px] min-h-[47px] gap-[9px] rounded-[10px] border border-transparent bg-[#1165d3]! px-[14px] py-2.5 text-sm font-[750] text-white! hover:bg-[#0858bd]! disabled:cursor-not-allowed disabled:bg-[#e2ebf8]! disabled:text-[#39587b]! disabled:opacity-100 focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#146fe5]"
                disabled={busy}
                type="submit"
              >
                {link.token
                  ? link.firstAccess
                    ? 'Ativar meu acesso'
                    : 'Salvar senha'
                  : 'Solicitar link'}
              </Button>
            </form>
          )}
          <Link to={ROUTE_PATH.LOGIN}>Voltar ao login</Link>
        </div>
      </section>
    </main>
  );
}
