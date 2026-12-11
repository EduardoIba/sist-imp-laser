import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog.jsx';
import { Textarea } from '@/components/ui/textarea.jsx';
import { normalizeProductText } from '@/shared/domain/productIdentity.js';
import {
  filterSuppliers,
  formatCnpj,
  normalizeCnpj,
  supplierName,
  validSupplierCnpj,
} from '../domain/supplierCatalog.js';

const pageSize = 12;
const loadSize = 200;
const selectClass = 'min-h-9 w-full rounded-md border bg-white px-3 text-sm';

async function loadCatalog(api) {
  const result = [];
  for (let offset = 0; ; offset += loadSize) {
    const rows = await api.rpc('list_supplier_catalog', { page_offset: offset });
    result.push(...rows);
    if (rows.length < loadSize) return result;
  }
}

export default function SupplierCatalog({ api }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null);
  const [revision, setRevision] = useState(0);
  const trigger = useRef(null);

  useEffect(() => {
    let active = true;
    setError('');
    loadCatalog(api).then(
      (result) => {
        if (active) setRows(result);
      },
      (failure) => {
        if (active) setError(failure.message);
      },
    );
    return () => {
      active = false;
    };
  }, [api, revision]);

  function open(event, mode, row = null) {
    trigger.current = event.currentTarget;
    setDialog({ mode, row });
  }

  const filtered = filterSuppliers(rows || [], search, status);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * pageSize, current * pageSize);
  return (
    <section className="panel grid min-w-0 gap-4">
      <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto]">
        <label className="grid min-w-0 gap-1">
          Buscar por nome ou CNPJ
          <Input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <label className="grid gap-1">
          Situação
          <select
            className={selectClass}
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">Todos</option>
            <option value="active">Ativos</option>
            <option value="inactive">Inativos</option>
          </select>
        </label>
        <Button type="button" onClick={(event) => open(event, 'edit')}>
          Adicionar fornecedor
        </Button>
      </div>
      {error && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert">Não foi possível carregar o catálogo. {error}</p>
          <Button variant="outline" type="button" onClick={() => setRevision((value) => value + 1)}>
            Tentar novamente
          </Button>
        </div>
      )}
      {!rows && !error && <p role="status">Carregando fornecedores…</p>}
      {rows && !visible.length && <p>Nenhum fornecedor encontrado.</p>}
      {visible.length > 0 && (
        <ul className="m-0 grid list-none gap-2 p-0" aria-label="Fornecedores">
          {visible.map((row) => (
            <li
              key={row.id}
              className="grid min-w-0 gap-3 rounded-lg border border-[#dce5f2] p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <div className="min-w-0 break-words">
                <strong>{supplierName(row)}</strong>
                <p className="text-sm text-slate-600">
                  {row.cnpj ? formatCnpj(row.cnpj) : 'CNPJ não cadastrado'} ·{' '}
                  {row.is_active ? 'Ativo' : 'Inativo'}
                </p>
                {(row.phone || row.contact_name) && (
                  <p className="text-sm">
                    {[row.phone, row.contact_name].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={'Visualizar ' + supplierName(row)}
                  onClick={(event) => open(event, 'view', row)}
                >
                  Visualizar
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={'Editar ' + supplierName(row)}
                  onClick={(event) => open(event, 'edit', row)}
                >
                  Editar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Paginação de fornecedores" className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            type="button"
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
          >
            Anterior
          </Button>
          <span aria-live="polite">
            Página {current} de {pages}
          </span>
          <Button
            variant="outline"
            type="button"
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
          >
            Próxima
          </Button>
        </nav>
      )}
      {dialog && (
        <SupplierDialog
          api={api}
          rows={rows || []}
          dialog={dialog}
          onClose={() => setDialog(null)}
          returnFocus={() => {
            if (trigger.current?.isConnected) trigger.current.focus();
          }}
          onSaved={() => {
            setDialog(null);
            setRevision((value) => value + 1);
          }}
        />
      )}
    </section>
  );
}

function SupplierDialog({ api, rows, dialog, onClose, returnFocus, onSaved }) {
  const { row, mode } = dialog;
  const [name, setName] = useState(row ? supplierName(row) : '');
  const [cnpj, setCnpj] = useState(row?.cnpj ? formatCnpj(row.cnpj) : '');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState(false);
  const pending = useRef(false);
  const normalized = normalizeProductText(name);
  const similar =
    normalized.length >= 3 &&
    rows.find((item) => {
      if (item.id === row?.id) return false;
      const existing = normalizeProductText(supplierName(item));
      return (
        existing.length >= 3 && (existing.includes(normalized) || normalized.includes(existing))
      );
    });

  async function run(action, message) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await action();
      toast.success(message);
      onSaved();
    } catch (failure) {
      const details = failure.message || 'Não foi possível salvar o fornecedor.';
      const field = /suppliers_cnpj_key/i.test(details)
        ? 'cnpj'
        : /suppliers_legal_name_key/i.test(details)
          ? 'name'
          : 'form';
      const text =
        field === 'cnpj'
          ? 'Já existe um fornecedor com este CNPJ.'
          : field === 'name'
            ? 'Já existe um fornecedor com este nome.'
            : details;
      setErrors({ [field]: text });
      toast.error(text);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function save(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const document = normalizeCnpj(cnpj);
    const next = {};
    if (!name.trim()) next.name = 'Informe o nome do fornecedor.';
    if ((document !== (row?.cnpj || '') && !validSupplierCnpj(document)) || (!row && !document)) {
      next.cnpj = 'Informe um CNPJ válido.';
    } else if (document && rows.some((item) => item.id !== row?.id && item.cnpj === document)) {
      next.cnpj = 'Já existe um fornecedor com este CNPJ.';
    }
    const email = fields.get('email').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      next.email = 'Informe um e-mail válido.';
    setErrors(next);
    if (Object.keys(next).length) return;
    void run(
      () =>
        api.rpc('save_supplier', {
          target: row?.id ?? null,
          supplier_name: name,
          document,
          phone_number: fields.get('phone'),
          email_address: email,
          contact: fields.get('contact'),
          notes: fields.get('notes'),
        }),
      'Fornecedor salvo.',
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending.current) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto"
        showCloseButton={false}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          returnFocus();
        }}
      >
        <DialogTitle>
          {mode === 'view' ? supplierName(row) : row ? 'Editar fornecedor' : 'Adicionar fornecedor'}
        </DialogTitle>
        <DialogDescription>
          {mode === 'view'
            ? row.is_active
              ? 'Fornecedor ativo'
              : 'Fornecedor inativo'
            : row && !row.cnpj
              ? 'Cadastro antigo. Você pode completar o CNPJ depois.'
              : 'Nome e CNPJ são obrigatórios.'}
        </DialogDescription>
        {errors.form && (
          <p role="alert" className="text-sm text-red-700">
            {errors.form}
          </p>
        )}
        {mode === 'view' ? (
          <>
            <dl className="grid gap-2 break-words">
              <div>
                <dt>CNPJ</dt>
                <dd>{row.cnpj ? formatCnpj(row.cnpj) : 'Não cadastrado'}</dd>
              </div>
              <div>
                <dt>Telefone / WhatsApp</dt>
                <dd>{row.phone || 'Não informado'}</dd>
              </div>
              <div>
                <dt>E-mail</dt>
                <dd>{row.email || 'Não informado'}</dd>
              </div>
              <div>
                <dt>Contato responsável</dt>
                <dd>{row.contact_name || 'Não informado'}</dd>
              </div>
              <div>
                <dt>Observações comerciais</dt>
                <dd className="whitespace-pre-wrap">{row.commercial_notes || 'Nenhuma'}</dd>
              </div>
            </dl>
            {confirmStatus && (
              <p role="status">
                Fornecedores inativos saem dos seletores de novas operações. O histórico permanece
                disponível.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (row.is_active && !confirmStatus) {
                    setConfirmStatus(true);
                    return;
                  }
                  setErrors({});
                  void run(
                    () =>
                      api.rpc('set_supplier_active', { target: row.id, active: !row.is_active }),
                    row.is_active ? 'Fornecedor inativado.' : 'Fornecedor reativado.',
                  );
                }}
              >
                {row.is_active
                  ? confirmStatus
                    ? 'Confirmar inativação'
                    : 'Inativar fornecedor'
                  : 'Reativar fornecedor'}
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
                Fechar
              </Button>
            </div>
          </>
        ) : (
          <form className="grid gap-3" onSubmit={save} noValidate aria-busy={busy}>
            <label className="grid gap-1">
              Nome do fornecedor
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
                required
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? 'supplier-name-error' : undefined}
              />
              {errors.name && (
                <small role="alert" id="supplier-name-error">
                  {errors.name}
                </small>
              )}
              {similar && (
                <small role="status">Nome semelhante no catálogo: {supplierName(similar)}.</small>
              )}
            </label>
            <label className="grid gap-1">
              CNPJ
              <Input
                value={cnpj}
                onChange={(event) => setCnpj(formatCnpj(event.target.value))}
                autoCapitalize="characters"
                maxLength={18}
                required={!row || Boolean(row.cnpj)}
                aria-invalid={Boolean(errors.cnpj)}
                aria-describedby={errors.cnpj ? 'supplier-cnpj-error' : undefined}
              />
              {errors.cnpj && (
                <small role="alert" id="supplier-cnpj-error">
                  {errors.cnpj}
                </small>
              )}
            </label>
            <label className="grid gap-1">
              Telefone / WhatsApp
              <Input name="phone" type="tel" maxLength={40} defaultValue={row?.phone} />
            </label>
            <label className="grid gap-1">
              E-mail
              <Input
                name="email"
                type="email"
                maxLength={254}
                defaultValue={row?.email}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'supplier-email-error' : undefined}
              />
              {errors.email && (
                <small role="alert" id="supplier-email-error">
                  {errors.email}
                </small>
              )}
            </label>
            <label className="grid gap-1">
              Contato responsável
              <Input name="contact" maxLength={120} defaultValue={row?.contact_name} />
            </label>
            <label className="grid gap-1">
              Observações comerciais
              <Textarea
                name="notes"
                maxLength={2000}
                rows={3}
                defaultValue={row?.commercial_notes}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <Button disabled={busy} type="submit">
                Salvar fornecedor
              </Button>
              <Button disabled={busy} type="button" variant="outline" onClick={onClose}>
                Cancelar
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
