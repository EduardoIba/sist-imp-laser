import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CircleAlert,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  UserRound,
} from 'lucide-react';

export default function LoginScreen({
  onSubmit,
  busy,
  retryAt,
  error,
  checkingProfile,
  onSignOut,
}) {
  const [visible, setVisible] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!retryAt) {
      setSeconds(0);
      return;
    }
    const update = () => setSeconds(Math.max(0, Math.ceil((retryAt - Date.now()) / 1000)));
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, [retryAt]);

  const locked = Boolean(retryAt);
  const submitText = busy ? 'Entrando…' : locked ? 'Aguarde para tentar novamente' : 'Entrar';

  return (
    <main className="grid min-h-screen min-h-dvh place-items-center bg-[radial-gradient(ellipse_at_22%_8%,#e4eeff,transparent_55%),#f2f5fa] p-[clamp(16px,4vw,48px)] text-[#172640]">
      <div className="grid min-h-[450px] w-full max-w-[940px] grid-cols-[minmax(0,5fr)_minmax(0,6fr)] rounded-3xl border border-[#dfe7f1] bg-white shadow-[0_24px_64px_#142b5220,0_4px_12px_#142b5209] max-[680px]:min-h-0 max-[680px]:max-w-[450px] max-[680px]:grid-cols-1 max-[680px]:rounded-[19px]">
        <div className="relative isolate flex flex-col justify-between gap-10 overflow-hidden rounded-l-[23px] bg-[linear-gradient(155deg,#12243e_26%,#102744_65%,#103d7a)] p-[clamp(26px,4vw,48px)] text-white max-[680px]:gap-[14px] max-[680px]:rounded-t-[18px] max-[680px]:rounded-bl-none max-[680px]:p-[19px_22px]">
          <div className="relative z-10 flex items-center gap-3 text-sm font-extrabold tracking-[0.06em]">
            <span
              className="grid size-[45px] place-items-center rounded-xl bg-[#146fe5] text-[17px] tracking-[-0.04em] shadow-[0_8px_16px_#0b1a3960] max-[680px]:size-9 max-[680px]:rounded-[9px] max-[680px]:text-sm"
              aria-hidden="true"
            >
              IL
            </span>
            <span>IMPORT LASER</span>
          </div>
          <div className="relative z-10">
            <p className="m-0 text-[clamp(24px,3.2vw,35px)] font-bold leading-[1.13] tracking-[-0.038em] max-[680px]:text-[19px] max-[680px]:tracking-[-0.025em]">
              Compras e<br className="max-[680px]:hidden" /> Conferência de{' '}
              <span className="whitespace-nowrap">NF-e</span>
            </p>
          </div>
          <div
            className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[radial-gradient(ellipse_at_84%_73%,#147aff62,transparent_50%),repeating-linear-gradient(138deg,transparent_0_19px,#88b9ff20_19px_20px,transparent_20px_33px)] [-webkit-mask-image:linear-gradient(125deg,transparent_20%,#000_73%)] [mask-image:linear-gradient(125deg,transparent_20%,#000_73%)]"
            aria-hidden="true"
          />
        </div>
        <section
          className="grid min-w-0 place-items-center p-[clamp(28px,5vw,64px)] max-[680px]:px-[clamp(17px,6vw,33px)] max-[680px]:py-[25px]"
          aria-labelledby="auth-title"
        >
          <div className="w-full min-w-0 max-w-[370px]">
            <h1
              className="mb-2 mt-0 text-[clamp(25px,3vw,32px)] leading-[1.15] tracking-[-0.04em]"
              id="auth-title"
            >
              {checkingProfile ? 'Acesso ao sistema' : 'Entrar na sua conta'}
            </h1>
            {!checkingProfile && (
              <p className="mb-[26px] text-sm leading-[1.55] text-[#536783] max-[680px]:mb-5">
                Informe seu usuário e sua senha para acessar o sistema.
              </p>
            )}
            {error && (
              <div
                className="mb-[15px] flex items-start gap-[9px] rounded-[9px] border border-[#f1caca] bg-[#fff1f1] px-3 py-[11px] text-[13px] leading-[1.45] text-[#881f2d] [overflow-wrap:anywhere]"
                role="alert"
              >
                <CircleAlert size={18} aria-hidden="true" />
                <div>
                  {error}
                  {locked && seconds > 0 && (
                    <span className="mt-[3px] block" aria-hidden="true">
                      Tente novamente em {seconds} s.
                    </span>
                  )}
                </div>
              </div>
            )}
            {checkingProfile ? (
              <>
                {!error && (
                  <p
                    className="mt-4 flex items-start gap-[9px] rounded-[9px] bg-[#edf4ff] px-3 py-[11px] text-[13px] leading-[1.45] text-[#234f87]"
                    role="status"
                  >
                    <LoaderCircle
                      className="animate-spin motion-reduce:animate-none"
                      size={18}
                      aria-hidden="true"
                    />{' '}
                    Carregando perfil…
                  </p>
                )}
                <button
                  className="mt-[15px] inline-flex min-h-[47px] cursor-pointer items-center justify-center gap-[9px] rounded-[10px] bg-[#f0f5fd] px-[14px] py-[10px] text-sm font-bold text-[#154b8d] hover:bg-[#eaf1fc] hover:text-[#104c9d] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#146fe5]"
                  type="button"
                  onClick={onSignOut}
                >
                  Sair
                </button>
              </>
            ) : (
              <form className="grid gap-4" onSubmit={onSubmit} aria-busy={busy}>
                <div className="grid min-w-0 gap-[7px]">
                  <label className="text-[13px] font-bold text-[#172640]" htmlFor="auth-username">
                    Usuário
                  </label>
                  <div className="flex items-center gap-[10px] rounded-[10px] border border-[#cdd9e9] bg-[#f5f8fc] px-3 text-[#536b8e] transition-[border-color,box-shadow,background] duration-[140ms] focus-within:border-[#146fe5] focus-within:bg-white focus-within:shadow-[0_0_0_3px_#146fe526]">
                    <UserRound size={18} aria-hidden="true" />
                    <input
                      id="auth-username"
                      name="username"
                      placeholder="Seu nome de usuário"
                      required
                      maxLength={64}
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      readOnly={busy}
                      className="h-[47px] min-w-0 flex-1 border-0 bg-transparent p-0 text-base text-[#172640] outline-none placeholder:text-sm placeholder:text-[#5d7190]"
                    />
                  </div>
                </div>
                <div className="grid min-w-0 gap-[7px]">
                  <label className="text-[13px] font-bold text-[#172640]" htmlFor="auth-password">
                    Senha
                  </label>
                  <div className="flex items-center gap-[10px] rounded-[10px] border border-[#cdd9e9] bg-[#f5f8fc] px-3 text-[#536b8e] transition-[border-color,box-shadow,background] duration-[140ms] focus-within:border-[#146fe5] focus-within:bg-white focus-within:shadow-[0_0_0_3px_#146fe526]">
                    <LockKeyhole size={18} aria-hidden="true" />
                    <input
                      id="auth-password"
                      name="password"
                      type={visible ? 'text' : 'password'}
                      placeholder="Sua senha"
                      required
                      autoComplete="current-password"
                      readOnly={busy}
                      className="h-[47px] min-w-0 flex-1 border-0 bg-transparent p-0 text-base text-[#172640] outline-none placeholder:text-sm placeholder:text-[#5d7190]"
                    />
                    <button
                      className="-mr-2 grid size-11 flex-none cursor-pointer place-items-center rounded-[7px] border-0 bg-transparent p-0 text-[#405d85] hover:bg-[#eaf1fc] hover:text-[#104c9d] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#146fe5]"
                      type="button"
                      aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
                      aria-controls="auth-password"
                      onClick={() => setVisible(!visible)}
                    >
                      {visible ? (
                        <EyeOff size={18} aria-hidden="true" />
                      ) : (
                        <Eye size={18} aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
                <button
                  className="mt-[3px] inline-flex min-h-[47px] cursor-pointer items-center justify-center gap-[9px] rounded-[10px] border border-transparent bg-[#1165d3] px-[14px] py-[10px] text-sm font-bold text-white hover:bg-[#0858bd] disabled:cursor-not-allowed disabled:bg-[#e2ebf8] disabled:text-[#39587b] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#146fe5]"
                  type="submit"
                  disabled={busy || locked}
                >
                  {busy && (
                    <LoaderCircle
                      className="animate-spin motion-reduce:animate-none"
                      size={18}
                      aria-hidden="true"
                    />
                  )}
                  {submitText}
                  {!busy && !locked && <ArrowRight size={18} aria-hidden="true" />}
                </button>
              </form>
            )}
            {busy && (
              <span className="sr-only" role="status">
                Verificando credenciais.
              </span>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
