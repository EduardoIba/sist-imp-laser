import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, UserRound } from 'lucide-react';
import { Link } from 'react-router';
import { useLoginScreen } from './hooks/use-login-screen.js';
import {
  HOMOLOGATION_ACCOUNTS,
  isHomologationMasterUsername,
} from '../../shared/auth/homologationAccounts.js';

export default function LoginScreen({
  onSubmit,
  busy,
  retryAt,
  error,
  checkingProfile,
  onSignOut,
  showHomologationAccounts,
  showRecovery,
}) {
  const [username, setUsername] = useState('');
  const { visible, togglePasswordVisibility, locked, submitText } = useLoginScreen({
    busy,
    retryAt,
  });

  return (
    <main className="grid min-h-dvh place-items-center bg-linear-to-b from-[#0195E4] via-[#063c8b] to-[#0195E4] p-4 text-[#172640] sm:p-8 lg:p-12">
      <div className="grid min-h-112.5 w-full max-w-235 grid-cols-[minmax(0,5fr)_minmax(0,6fr)] rounded-3xl bg-white shadow-[0_24px_64px_#142b5220,0_4px_12px_#142b5209] max-[680px]:min-h-0 max-[680px]:max-w-112.5 max-[680px]:grid-cols-1 max-[680px]:rounded-[19px]">
        <div className="relative isolate flex flex-col justify-between gap-10 rounded-l-[23px] bg-[linear-gradient(155deg,#12243e_26%,#102744_65%,#103d7a)] p-7 text-white lg:p-12 max-[680px]:gap-3.5 max-[680px]:rounded-t-[18px] max-[680px]:rounded-b-none max-[680px]:px-5.5 max-[680px]:py-4.75">
          <div className="relative z-10 flex items-center gap-3 text-sm font-extrabold tracking-[0.06em]">
            <span>IMPORT LASER</span>
          </div>
          <div className="relative z-10">
            <p className="m-0 text-2xl leading-[1.13] font-[750] tracking-[-0.038em] lg:text-[35px] max-[680px]:text-[19px] max-[680px]:tracking-tight">
              Compras e<br className="max-[680px]:hidden" /> Conferência de{' '}
              <span className="whitespace-nowrap">NF-e</span>
            </p>
          </div>
          <div
            className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[radial-gradient(ellipse_at_84%_73%,#147aff62,transparent_50%),repeating-linear-gradient(138deg,transparent_0_19px,#88b9ff20_19px_20px,transparent_20px_33px)] mask-[linear-gradient(125deg,transparent_20%,#000_73%)]"
            aria-hidden="true"
          />
        </div>
        <section
          className="grid min-w-0 place-items-center p-7 sm:p-10 lg:p-16 max-[680px]:px-5 max-[680px]:py-6.25"
          aria-labelledby="auth-title"
        >
          <div className="w-full max-w-92.5 min-w-0">
            <h1
              id="auth-title"
              className="mb-2 text-3xl font-semibold leading-[1.15] tracking-[-0.04em]"
            >
              {checkingProfile ? 'Acesso ao sistema' : 'Entrar na sua conta'}
            </h1>
            {!checkingProfile && (
              <p className="mb-6.5 text-sm leading-[1.55] text-[#536783] max-[680px]:mb-5">
                Informe seu usuário e sua senha para acessar o sistema.
              </p>
            )}
            {error && <SonnerAlert message={error} />}
            {checkingProfile ? (
              <>
                {!error && (
                  <p
                    className="mt-4 flex items-start gap-2.25 rounded-[9px] bg-[#edf4ff] px-3 py-2.75 text-[13px] leading-[1.45] text-[#234f87] wrap-anywhere"
                    role="status"
                  >
                    <LoaderCircle
                      size={18}
                      className="shrink-0 animate-spin motion-reduce:animate-none"
                      aria-hidden="true"
                    />{' '}
                    Carregando perfil…
                  </p>
                )}
                <Button
                  className="mt-[15px] min-h-[47px] gap-[9px] rounded-[10px] border border-transparent bg-[#f0f5fd]! px-[14px] py-2.5 text-sm font-[750] text-[#154b8d]! hover:bg-[#eaf1fc]! hover:text-[#104c9d]! focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#146fe5]"
                  type="button"
                  onClick={onSignOut}
                >
                  Sair
                </Button>
              </>
            ) : (
              <form className="grid gap-4" onSubmit={onSubmit} aria-busy={busy}>
                <div className="grid min-w-0 gap-[7px]">
                  <label className="text-[13px] font-bold" htmlFor="auth-username">
                    Usuário
                  </label>
                  <div className="flex items-center gap-2.5 rounded-[10px] border border-[#cdd9e9] bg-[#f5f8fc] px-3 text-[#536b8e] transition-[border-color,box-shadow,background] duration-[140ms] focus-within:border-[#146fe5] focus-within:bg-white focus-within:shadow-[0_0_0_3px_#146fe526] motion-reduce:transition-none">
                    <UserRound size={18} className="shrink-0" aria-hidden="true" />
                    <Input
                      className="h-[47px] min-h-0! flex-1 rounded-none! border-0! bg-transparent! p-0! text-base text-[#172640]! shadow-none! outline-none placeholder:text-sm placeholder:text-[#5d7190] focus-visible:border-0 focus-visible:ring-0 md:text-base"
                      id="auth-username"
                      name="username"
                      placeholder="Seu nome de usuário"
                      required
                      maxLength={64}
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      readOnly={busy}
                      onChange={(event) => setUsername(event.target.value)}
                    />
                  </div>
                </div>
                {showHomologationAccounts && isHomologationMasterUsername(username) && (
                  <div className="grid min-w-0 gap-[7px]">
                    <label className="text-[13px] font-bold" htmlFor="auth-sector">
                      Setor
                    </label>
                    <select
                      className="min-h-[47px] w-full min-w-0 rounded-[10px] border border-[#cdd9e9] bg-[#f5f8fc] px-3 text-base text-[#172640] transition-[border-color,box-shadow,background] duration-[140ms] focus:border-[#146fe5] focus:bg-white focus:shadow-[0_0_0_3px_#146fe526] focus:outline-none motion-reduce:transition-none"
                      id="auth-sector"
                      name="sector"
                      defaultValue="master"
                      disabled={busy}
                    >
                      {HOMOLOGATION_ACCOUNTS.map(({ sector, label }) => (
                        <option key={sector} value={sector}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="grid min-w-0 gap-[7px]">
                  <label className="text-[13px] font-bold" htmlFor="auth-password">
                    Senha
                  </label>
                  <div className="flex items-center gap-2.5 rounded-[10px] border border-[#cdd9e9] bg-[#f5f8fc] px-3 text-[#536b8e] transition-[border-color,box-shadow,background] duration-[140ms] focus-within:border-[#146fe5] focus-within:bg-white focus-within:shadow-[0_0_0_3px_#146fe526] motion-reduce:transition-none">
                    <LockKeyhole size={18} className="shrink-0" aria-hidden="true" />
                    <Input
                      className="h-[47px] min-h-0! flex-1 rounded-none! border-0! bg-transparent! p-0! text-base text-[#172640]! shadow-none! outline-none placeholder:text-sm placeholder:text-[#5d7190] focus-visible:border-0 focus-visible:ring-0 md:text-base"
                      id="auth-password"
                      name="password"
                      type={visible ? 'text' : 'password'}
                      placeholder="Sua senha"
                      required
                      autoComplete="current-password"
                      readOnly={busy}
                    />
                    <Button
                      className="mr-[-8px] h-11 w-11 flex-none rounded-[7px] border-0 bg-transparent! p-0 text-[#405d85]! hover:bg-[#eaf1fc]! hover:text-[#104c9d]! focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#146fe5]"
                      type="button"
                      aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
                      aria-controls="auth-password"
                      onClick={togglePasswordVisibility}
                    >
                      {visible ? (
                        <EyeOff size={18} aria-hidden="true" />
                      ) : (
                        <Eye size={18} aria-hidden="true" />
                      )}
                    </Button>
                  </div>
                </div>
                <Button
                  className="mt-[3px] min-h-[47px] gap-[9px] rounded-[10px] border border-transparent bg-[#1165d3]! px-[14px] py-2.5 text-sm font-[750] text-white! hover:bg-[#0858bd]! disabled:cursor-not-allowed disabled:bg-[#e2ebf8]! disabled:text-[#39587b]! disabled:opacity-100 focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#146fe5]"
                  type="submit"
                  disabled={busy || locked}
                >
                  {busy && (
                    <LoaderCircle
                      size={18}
                      className="animate-spin motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                  )}
                  {submitText}
                  {!busy && !locked && <ArrowRight size={18} aria-hidden="true" />}
                </Button>
                {showRecovery && <Link to="/senha">Esqueci minha senha</Link>}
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
