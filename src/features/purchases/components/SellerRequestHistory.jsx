import { useSectorFilter } from '@/features/navigation/use-sector-filter.js';
import { Button } from '@/components/ui/button.jsx';
import { Input } from '@/components/ui/input.jsx';
import { normalizeProductText } from '@/shared/domain/productIdentity.js';
import { History } from 'lucide-react';
import React, { useState } from 'react';
import {
  canCancelSubmission,
  editableSellerItem,
  formatSellerMoney,
  recentSellerRequests,
} from '../domain/sellerSubmissions.js';

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const quantityFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 });
const pageSize = 8;

function requestStatus(row) {
  if (row.status === 'cancelled') return 'Cancelada';
  if (!row.supplier_id) return 'Aguardando classificação por Compras';
  if (row.batch_status === 'confirmed') return 'Lote fechado';
  if (row.batch_status === 'open') return 'No lote aberto';
  return row.status;
}

function ItemDetails({ row, busy, onCancel }) {
  return (
    <li className="grid min-w-0 gap-2 rounded-lg bg-[#f4f7fb] p-3 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="min-w-0 font-semibold">{row.description}</h3>
        <span className="rounded-md bg-white px-2 py-1 text-xs text-[#435b7c]">
          {requestStatus(row)}
        </span>
      </div>
      {row.author_name && <span>Autor: {row.author_name}</span>}
      <dl className="grid min-w-0 gap-2 text-xs sm:grid-cols-2">
        <div>
          <dt>Quantidade</dt>
          <dd>{quantityFormat.format(row.quantity)}</dd>
        </div>
        <div>
          <dt>Fornecedor sugerido</dt>
          <dd>{row.suggested_supplier_name || 'Sem fornecedor definido'}</dd>
        </div>
        {row.supplier_name && (
          <div>
            <dt>Fornecedor definido por Compras</dt>
            <dd>{row.supplier_name}</dd>
          </div>
        )}
        {row.quoted_unit_price != null && (
          <>
            <div>
              <dt>Valor unitário</dt>
              <dd>{formatSellerMoney(row.quoted_unit_price)}</dd>
            </div>
            <div>
              <dt>Total do item</dt>
              <dd>{formatSellerMoney(row.quantity * row.quoted_unit_price)}</dd>
            </div>
          </>
        )}
        <div>
          <dt>Criada em</dt>
          <dd>
            <time dateTime={row.created_at}>{dateFormat.format(new Date(row.created_at))}</time>
          </dd>
        </div>
      </dl>
      {editableSellerItem(row) && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="justify-self-start"
          disabled={busy}
          onClick={() => onCancel(row.id)}
        >
          Cancelar produto
        </Button>
      )}
    </li>
  );
}

export default function SellerRequestHistory({
  requests,
  loading,
  loaded,
  busy,
  onEdit,
  onCancel,
  onCancelGroup,
}) {
  const [search, setSearch] = useSectorFilter(`sales.history.search`, '');
  const [status, setStatus] = useSectorFilter(`sales.history.status`, '');
  const [page, setPage] = useState(1);
  const query = normalizeProductText(search);
  const groups = recentSellerRequests(requests).filter((group) =>
    group.rows.some(
      (row) =>
        (!status || requestStatus(row) === status) &&
        normalizeProductText(
          [group.customer, row.description, row.supplier_name, row.suggested_supplier_name].join(
            ' ',
          ),
        ).includes(query),
    ),
  );
  const pages = Math.max(1, Math.ceil(groups.length / pageSize));
  const current = Math.min(page, pages);
  return (
    <section
      className="min-w-0 rounded-[14px] border border-[#e1e8f2] bg-white p-6 max-[640px]:p-4"
      aria-labelledby="seller-history-title"
      aria-busy={loading}
    >
      <h2
        id="seller-history-title"
        className="mb-4 flex items-center gap-2 text-base font-semibold"
      >
        <History className="size-5 text-[#146fe5]" aria-hidden="true" /> Histórico
      </h2>
      {!!requests.length && (
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5">
            Pesquisar
            <Input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Cliente, produto ou fornecedor"
            />
          </label>
          <label className="grid gap-1.5">
            Situação
            <select
              className="h-9 min-w-0 rounded-md border px-3"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas</option>
              {[
                'Aguardando classificação por Compras',
                'No lote aberto',
                'Lote fechado',
                'Cancelada',
              ].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      {loading ? (
        <p role="status" className="text-[#586e8d]">
          Carregando solicitações…
        </p>
      ) : !loaded ? (
        <p className="text-[#586e8d]">Histórico indisponível no momento.</p>
      ) : !requests.length ? (
        <p className="rounded-lg border border-dashed border-[#d6deeb] bg-[#f8fafd] px-4 py-5 text-[#586e8d]">
          Nenhuma solicitação cadastrada.
        </p>
      ) : !groups.length ? (
        <p>Nenhuma solicitação encontrada com estes filtros.</p>
      ) : (
        <div className="grid gap-3">
          {groups.slice((current - 1) * pageSize, current * pageSize).map((group) => (
            <details key={group.id} className="min-w-0 rounded-lg border border-[#e1e8f2] p-4">
              <summary className="cursor-pointer font-semibold [overflow-wrap:anywhere]">
                {group.customer} · {group.rows.length}{' '}
                {group.rows.length === 1 ? 'produto' : 'produtos'}
              </summary>
              <ul className="mt-3 grid list-none gap-2 p-0">
                {group.rows.map((row) => (
                  <ItemDetails key={row.id} row={row} busy={busy} onCancel={onCancel} />
                ))}
              </ul>
              {group.rows.some(editableSellerItem) && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  disabled={busy}
                  onClick={() => onEdit(group)}
                >
                  Editar solicitação
                </Button>
              )}
              {onCancelGroup &&
                group.rows[0]?.submission_id &&
                group.rows.some((row) => row.status === 'open') && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3 ml-2"
                    disabled={busy || !canCancelSubmission(group)}
                    onClick={() => onCancelGroup(group)}
                  >
                    Cancelar solicitação
                  </Button>
                )}
            </details>
          ))}
          {pages > 1 && (
            <nav
              aria-label="Paginação de solicitações"
              className="flex flex-wrap items-center gap-2"
            >
              <Button
                type="button"
                variant="outline"
                disabled={current === 1}
                onClick={() => setPage(current - 1)}
              >
                Anterior
              </Button>
              <span aria-live="polite">
                Página {current} de {pages}
              </span>
              <Button
                type="button"
                variant="outline"
                disabled={current === pages}
                onClick={() => setPage(current + 1)}
              >
                Próxima
              </Button>
            </nav>
          )}
        </div>
      )}
    </section>
  );
}
