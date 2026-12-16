import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { ROLE, ROLE_LABELS, ROLE_VALUES } from '../../../shared/auth/roles.js';

export default function ManagedAccounts({ api, companies, memberships, onChanged }) {
  const [accounts, setAccounts] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [directoryError, setDirectoryError] = useState('');
  const [pendingAccountId, setPendingAccountId] = useState(null);
  const inFlight = useRef(false);

  function report(kind, text, scope) {
    setNotice({ kind, text, scope });
    toast[kind](text);
  }

  useEffect(() => {
    let active = true;
    api.rpc('list_managed_accounts').then(
      (rows) => {
        if (active) setAccounts(rows);
      },
      (error) => {
        if (!active) return;
        setAccounts([]);
        setDirectoryError(error.message);
      },
    );
    return () => {
      active = false;
    };
  }, [api]);

  async function run(action, scope) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const result = await action();
      if (typeof result === 'string') report('success', result, scope);
      else report(result.kind, result.text, scope);
      try {
        const rows = await api.rpc('list_managed_accounts');
        setAccounts(rows);
        await onChanged();
        setDirectoryError('');
      } catch {
        setDirectoryError(
          'A operação terminou, mas a lista não foi atualizada. Recarregue a página para conferir.',
        );
      }
    } catch (error) {
      report('error', error.message || 'Não foi possível concluir a operação.', scope);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function invite(event) {
    event.preventDefault();
    if (inFlight.current || pendingAccountId) return;
    const form = event.currentTarget;
    const input = new FormData(form);
    const selected = input.getAll('companies');
    if (!selected.length) {
      report('error', 'Selecione pelo menos uma empresa ativa.', 'invite');
      return;
    }
    void run(async () => {
      const result = await api.invokeFunction('account-access', {
        action: 'invite',
        fullName: input.get('fullName'),
        username: input.get('username'),
        email: input.get('email'),
        role: input.get('role'),
        companies: selected,
      });
      if (!result?.accountId || typeof result.inviteAccepted !== 'boolean')
        throw new Error(
          'Resposta de cadastro incompleta. Confira a lista antes de tentar novamente.',
        );
      if (!result.inviteAccepted) {
        setPendingAccountId(result.accountId);
        return { kind: 'warning', text: 'Conta criada. ' + result.warning };
      }
      form.reset();
      return 'Conta criada. O Supabase aceitou o envio do convite.';
    }, 'invite');
  }

  function update(event, account) {
    event.preventDefault();
    const fullName = new FormData(event.currentTarget).get('fullName');
    void run(async () => {
      await api.rpc('update_managed_account', {
        target: account.id,
        account_name: fullName,
        active: null,
      });
      return 'Conta atualizada.';
    });
  }

  function changeStatus(account) {
    void run(async () => {
      await api.rpc('update_managed_account', {
        target: account.id,
        account_name: null,
        active: !account.is_active,
      });
      return account.is_active ? 'Conta desativada.' : 'Conta reativada.';
    });
  }

  function resend(id, scope) {
    void run(async () => {
      const result = await api.invokeFunction('account-access', { action: 'resend', id });
      if (result?.inviteAccepted === true) return 'O Supabase aceitou o reenvio do link.';
      return { kind: 'warning', text: result?.warning || 'O Supabase não confirmou o reenvio.' };
    }, scope);
  }

  function addCompanies(event, account) {
    event.preventDefault();
    const form = event.currentTarget;
    const companyIds = new FormData(form).getAll('companies');
    if (!companyIds.length) return;
    void run(async () => {
      await api.rpc('add_managed_memberships', { target: account.id, company_ids: companyIds });
      form.reset();
      return 'Empresas vinculadas.';
    });
  }

  const query = search.trim().toLocaleLowerCase('pt-BR');
  const visible = accounts?.filter((account) => {
    const status = !account.is_active ? 'inactive' : account.invite_pending ? 'pending' : 'active';
    return (
      (!statusFilter || statusFilter === status) &&
      [account.full_name, account.username, account.email].some((value) =>
        value?.toLocaleLowerCase('pt-BR').includes(query),
      )
    );
  });
  const feedback = notice && (
    <p
      className="rounded-md border bg-slate-50 px-3 py-2 text-sm font-medium"
      role={notice.kind === 'success' ? 'status' : 'alert'}
    >
      {notice.text}
    </p>
  );

  return (
    <section className="col-span-full grid min-w-0 gap-4 rounded-[14px] border border-[#e1e8f2] bg-white p-4">
      <h2>Contas e convites</h2>
      {notice?.scope !== 'invite' && feedback}
      {directoryError && <p role="alert">{directoryError}</p>}
      <details>
        <summary className="cursor-pointer font-semibold">Criar conta</summary>
        <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={invite} aria-busy={busy}>
          <label>
            Nome completo
            <Input name="fullName" maxLength={160} required />
          </label>
          <label>
            Nome de usuário
            <Input name="username" minLength={2} maxLength={64} required />
            <small>
              Use letras sem acento ou números. Pode incluir ponto, hífen e sublinhado entre eles.
            </small>
          </label>
          <label>
            E-mail
            <Input type="email" name="email" maxLength={254} required />
          </label>
          <label>
            Perfil
            <select
              className="block w-full rounded-md border p-2"
              name="role"
              defaultValue={ROLE.SELLER}
            >
              {ROLE_VALUES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="grid gap-2 sm:col-span-2">
            <legend>Empresas autorizadas</legend>
            {companies
              .filter((company) => company.is_active)
              .map((company) => (
                <label key={company.company_id} className="flex items-center gap-2">
                  <input type="checkbox" name="companies" value={company.company_id} />
                  {company.legal_name}
                </label>
              ))}
          </fieldset>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button disabled={busy || Boolean(pendingAccountId)} type="submit">
              {busy && !pendingAccountId ? 'Processando…' : 'Criar e enviar convite'}
            </Button>
            {pendingAccountId && (
              <>
                <Button
                  disabled={busy}
                  type="button"
                  variant="outline"
                  onClick={() => resend(pendingAccountId, 'invite')}
                >
                  Reenviar link desta conta
                </Button>
                <Button
                  disabled={busy}
                  type="reset"
                  variant="outline"
                  onClick={() => {
                    setPendingAccountId(null);
                    setNotice(null);
                  }}
                >
                  Novo cadastro
                </Button>
              </>
            )}
          </div>
          {notice?.scope === 'invite' && <div className="sm:col-span-2">{feedback}</div>}
        </form>
      </details>
      <div className="grid gap-2 sm:grid-cols-2">
        <label>
          Buscar por nome, usuário ou e-mail
          <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
        <label>
          Situação
          <select
            className="block w-full rounded-md border p-2"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="">Todas</option>
            <option value="active">Ativas</option>
            <option value="pending">Convite pendente</option>
            <option value="inactive">Desativadas</option>
          </select>
        </label>
      </div>
      {!accounts && <p role="status">Carregando contas…</p>}
      {visible?.length === 0 && !directoryError && <p>Nenhuma conta encontrada.</p>}
      <ul className="grid gap-2">
        {visible?.map((account) => (
          <li key={account.id} className="break-words rounded-md border p-3">
            <details>
              <summary className="cursor-pointer">
                {account.full_name} · {ROLE_LABELS[account.role]} ·{' '}
                {account.is_active
                  ? account.invite_pending
                    ? 'Convite pendente'
                    : 'Ativa'
                  : 'Desativada'}
              </summary>
              <p>{[account.username, account.email].filter(Boolean).join(' · ')}</p>
              <p>
                Empresas vinculadas{' '}
                {memberships
                  .filter((row) => row.user_id === account.id && row.company_id)
                  .map(
                    (row) =>
                      companies.find((company) => company.company_id === row.company_id)
                        ?.legal_name,
                  )
                  .filter(Boolean)
                  .join(', ') || 'Nenhuma'}
              </p>
              <form className="mt-3 grid gap-2" onSubmit={(event) => update(event, account)}>
                <label>
                  Nome completo
                  <Input
                    name="fullName"
                    defaultValue={account.full_name}
                    maxLength={160}
                    required
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button disabled={busy} type="submit">
                    Salvar nome
                  </Button>
                  <Button
                    disabled={busy}
                    type="button"
                    variant="outline"
                    onClick={() => changeStatus(account)}
                  >
                    {account.is_active ? 'Desativar conta' : 'Reativar conta'}
                  </Button>
                  {account.email && account.is_active && account.invite_pending && (
                    <Button
                      disabled={busy}
                      type="button"
                      variant="outline"
                      onClick={() => resend(account.id)}
                    >
                      Reenviar link
                    </Button>
                  )}
                </div>
              </form>
              {account.is_active && (
                <form
                  className="mt-3 grid gap-2"
                  onSubmit={(event) => addCompanies(event, account)}
                >
                  <fieldset className="grid gap-2">
                    <legend>Vincular outras empresas</legend>
                    {companies
                      .filter(
                        (company) =>
                          company.is_active &&
                          !memberships.some(
                            (row) =>
                              row.user_id === account.id && row.company_id === company.company_id,
                          ),
                      )
                      .map((company) => (
                        <label key={company.company_id} className="flex items-center gap-2">
                          <input type="checkbox" name="companies" value={company.company_id} />
                          {company.legal_name}
                        </label>
                      ))}
                  </fieldset>
                  <Button disabled={busy} type="submit" variant="outline">
                    Vincular empresas
                  </Button>
                </form>
              )}
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
