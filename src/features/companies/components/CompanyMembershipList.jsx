import { Button } from '@/components/ui/button.jsx';
import React from 'react';

const cardClassName =
  'min-w-0 rounded-[14px] border border-[#e1e8f2] bg-white p-[22px] shadow-[0_8px_24px_#18345b0a] max-[640px]:p-4';
const secondaryButtonClassName =
  'min-h-[42px] justify-self-start rounded-lg border border-[#d6deeb] bg-white px-[14px] py-2.5 font-semibold text-[#34445b] hover:bg-[#f5f8fc]';

export default function CompanyMembershipList({
  profiles,
  companies,
  profilesLoading,
  busy,
  removeMembership,
}) {
  const memberships = profiles.filter((row) => row.company_id);

  return (
    <section className={`${cardClassName} col-span-7 w-full self-start max-[1023px]:col-span-1`}>
      <div className="mb-2.5 flex min-w-0 items-center gap-3">
        <span className="grid size-[30px] shrink-0 place-items-center rounded-[9px] bg-[#eaf2ff] text-[11px] font-bold text-[#146fe5]">
          03
        </span>
        <div>
          <h2 className="mb-1.5 text-base tracking-[-0.015em] text-[#172640]">
            Acessos concedidos
          </h2>
          <p className="text-xs leading-6 text-[#65758d]">Perfis autorizados e empresa vinculada.</p>
        </div>
        {!profilesLoading && (
          <span className="ml-auto grid h-[30px] min-w-[30px] place-items-center rounded-full bg-[#f1f5fa] px-2 text-xs font-bold text-[#435b7c]">
            {memberships.length}
          </span>
        )}
      </div>
      {profilesLoading ? (
        <p className="m-0 rounded-[9px] border border-dashed border-[#cbd6e4] bg-[#f9fbfe] p-[14px] text-[13px] text-[#65758d]">
          Carregando acessos…
        </p>
      ) : memberships.length ? (
        <ul className="m-0 grid list-none gap-2 p-0">
          {memberships.map((row) => (
            <li
              key={`${row.user_id}:${row.company_id}`}
              className="flex min-w-0 items-center justify-between gap-4 rounded-[9px] border border-[#edf1f6] bg-[#fbfcfe] p-3 max-[640px]:items-start max-[640px]:flex-col max-[640px]:gap-2.5"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-[7px] break-words">
                <strong className="text-[13px] text-[#172640]">{row.full_name}</strong>
                <span className="rounded-full bg-[#edf2f8] px-2 py-1 text-[10px] font-bold text-[#52647e]">
                  {row.role}
                </span>
                <span className="basis-full text-xs text-[#65758d]">
                  {companies.find((item) => item.company_id === row.company_id)?.legal_name ||
                    row.company_id}
                </span>
                {row.is_default && (
                  <span className="rounded-full bg-[#eaf2ff] px-2 py-1 text-[10px] font-bold text-[#125bb4]">
                    Empresa padrão
                  </span>
                )}
              </div>
              <Button
                type="button"
                className={`${secondaryButtonClassName} max-[640px]:self-start`}
                disabled={busy}
                onClick={() => removeMembership(row)}
              >
                Revogar
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 rounded-[9px] border border-dashed border-[#cbd6e4] bg-[#f9fbfe] p-[14px] text-[13px] text-[#65758d]">
          Nenhum acesso concedido ainda.
        </p>
      )}
    </section>
  );
}
