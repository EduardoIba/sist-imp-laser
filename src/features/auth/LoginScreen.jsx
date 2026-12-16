import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { SonnerAlert } from '@/components/ui/sonner-alert.jsx';
import React, { useState } from 'react';
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole, UserRound } from 'lucide-react';
import './auth.css';
import { Link } from 'react-router';
import { useLoginScreen } from './hooks/use-login-screen.js';
import {
  HOMOLOGATION_ACCOUNTS,
  isHomologationUsername,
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
  const { visible, togglePasswordVisibility, seconds, locked, submitText } = useLoginScreen({
    busy,
    retryAt,
  });

  return (
    <main className="auth-page">
      <div className="auth-frame">
        <div className="auth-brand">
          <div className="auth-wordmark">
            <span>IMPORT LASER</span>
          </div>
          <div className="auth-brand-copy">
            <p>
              Compras e<br className="auth-break" /> Conferência de <span>NF-e</span>
            </p>
          </div>
          <div className="auth-pattern" aria-hidden="true" />
        </div>
        <section className="auth-card" aria-labelledby="auth-title">
          <div className="auth-card-content">
            <h1 id="auth-title">{checkingProfile ? 'Acesso ao sistema' : 'Entrar na sua conta'}</h1>
            {!checkingProfile && (
              <p className="auth-intro">Informe seu usuário e sua senha para acessar o sistema.</p>
            )}
            {error && <SonnerAlert message={error} />}
            {checkingProfile ? (
              <>
                {!error && (
                  <p className="auth-progress" role="status">
                    <LoaderCircle size={18} aria-hidden="true" /> Carregando perfil…
                  </p>
                )}
                <Button className="auth-cancel" type="button" onClick={onSignOut}>
                  Sair
                </Button>
              </>
            ) : (
              <form className="auth-form" onSubmit={onSubmit} aria-busy={busy}>
                <div className="auth-field">
                  <label htmlFor="auth-username">Usuário</label>
                  <div className="auth-input">
                    <UserRound size={18} aria-hidden="true" />
                    <Input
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
                {showHomologationAccounts && isHomologationUsername(username) && (
                  <div className="auth-field">
                    <label htmlFor="auth-sector">Setor</label>
                    <select
                      className="auth-input auth-sector"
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
                <div className="auth-field">
                  <label htmlFor="auth-password">Senha</label>
                  <div className="auth-input">
                    <LockKeyhole size={18} aria-hidden="true" />
                    <Input
                      id="auth-password"
                      name="password"
                      type={visible ? 'text' : 'password'}
                      placeholder="Sua senha"
                      required
                      autoComplete="current-password"
                      readOnly={busy}
                    />
                    <Button
                      className="auth-toggle"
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
                <Button className="auth-submit" type="submit" disabled={busy || locked}>
                  {busy && <LoaderCircle size={18} aria-hidden="true" />}
                  {submitText}
                  {!busy && !locked && <ArrowRight size={18} aria-hidden="true" />}
                </Button>
                {showRecovery && <Link to="/senha">Esqueci minha senha</Link>}
              </form>
            )}
            {busy && (
              <span className="auth-sr-only" role="status">
                Verificando credenciais.
              </span>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
